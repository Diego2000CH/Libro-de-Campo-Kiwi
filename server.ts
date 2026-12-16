import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { type AuthRequest, requireAuth } from './src/middleware/auth.ts';
import {
  getOrchardSnapshotByUid,
  getSqlSummaryByUid,
  saveOrchardSnapshotByUid,
} from './src/db/orchardRepo.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isBootstrappedAdminEmail,
  normalizeEmail,
  SHARED_ORCHARD_SQL_UID,
} from './src/lib/sharedAccess.ts';
import { getNivelAcceso } from './src/utils/permissions.ts';
import type { UsuarioPredio } from './src/types/campo.ts';
import {
  dispatchUvPushToSubscriptions,
  getMemorySubscriptionsForUid,
  getPublicVapidKey,
  registerPushSubscriptionInMemory,
  startDailyUvPushScheduler,
  unregisterPushSubscriptionInMemory,
} from './src/lib/pushServer.ts';
import {
  identificarProductoPorFotoWithGemini,
  isDailyQuotaExceededError,
  isPermissionOrKeyError,
  isQuotaOrRateLimitError,
  lookupIngredienteActivoWithGemini,
  resolveQrAgroWithGemini,
  type ServerQrResolveResult,
} from './src/lib/agroquimicoLookupServer.ts';
import {
  identificarProductoPorOcrFallback,
  matchCatalogoChileFromOcr,
  prewarmOcrWorker,
} from './src/lib/ocrAgroFallbackServer.ts';
import {
  ensureSagRegistryLoaded,
  findBestSagMatch,
  findBestSagMatchFromOcrText,
  inferAutorizacionKiwiChile,
  searchSagProducts,
  syncSagRegistry,
} from './src/lib/sagRegistryServer.ts';
import { lookupDosisRecomendadaChile } from './src/utils/agroquimicosCatalogo.ts';
import fs from 'fs';
import dns from 'node:dns/promises';
import net from 'node:net';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_STARTED_AT_ISO = new Date().toISOString();
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
if (!IS_PRODUCTION && !process.env.APP_RUNTIME_BUILD_ID) {
  const devBuildId = `dev-${Date.now().toString(36)}`;
  process.env.APP_RUNTIME_BUILD_ID = devBuildId;
  process.env.VITE_APP_BUILD_ID = devBuildId;
}

function setNoStoreHeaders(res: express.Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
}

let cachedProdVersion: { buildId: string; builtAt: string } | null = null;
function getServerAppVersion(): { buildId: string; builtAt: string; env: string } {
  if (!IS_PRODUCTION) {
    return {
      buildId: process.env.APP_RUNTIME_BUILD_ID || `dev-${Date.now().toString(36)}`,
      builtAt: SERVER_STARTED_AT_ISO,
      env: 'development',
    };
  }

  if (!cachedProdVersion) {
    try {
      const versionPath = path.join(__dirname, 'dist', 'version.json');
      if (fs.existsSync(versionPath)) {
        const parsed = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
        if (parsed && typeof parsed.buildId === 'string' && parsed.buildId.trim()) {
          cachedProdVersion = {
            buildId: parsed.buildId.trim(),
            builtAt: typeof parsed.builtAt === 'string' ? parsed.builtAt : SERVER_STARTED_AT_ISO,
          };
        }
      }
    } catch {
      // Fallback below
    }
    if (!cachedProdVersion) {
      cachedProdVersion = {
        buildId: `prod-${Date.now().toString(36)}`,
        builtAt: SERVER_STARTED_AT_ISO,
      };
    }
  }

  return {
    ...cachedProdVersion,
    env: 'production',
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/app-version', (_req, res) => {
    setNoStoreHeaders(res);
    res.json({
      ok: true,
      ...getServerAppVersion(),
    });
  });

  app.get('/api/maps-client-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_KEY ||
      process.env.MAPS_API_KEY ||
      ''
    ).trim();
    res.json({ apiKey, configured: Boolean(apiKey) });
  });

  async function authorizeSharedOrchardCaller(decodedUser: AuthRequest['user']) {
    const emailNorm = normalizeEmail(decodedUser?.email);
    if (!decodedUser?.email_verified || !emailNorm) {
      return {
        authorized: false as const,
        status: 403,
        unauthorized: true,
        error: 'Se requiere una cuenta Google con correo verificado para acceder al huerto compartido.',
      };
    }

    let snapshot = await getOrchardSnapshotByUid(
      SHARED_ORCHARD_SQL_UID,
      BOOTSTRAPPED_ADMIN_EMAIL,
      'Fundo La Cabaña (Compartido)'
    );

    if (isBootstrappedAdminEmail(emailNorm)) {
      if (!snapshot?.stateJson && decodedUser.uid) {
        const legacyPersonal = await getOrchardSnapshotByUid(
          decodedUser.uid,
          emailNorm,
          typeof decodedUser.name === 'string' ? decodedUser.name : undefined
        );
        if (legacyPersonal?.stateJson) {
          snapshot = legacyPersonal;
        }
      }
      return {
        authorized: true as const,
        canWrite: true,
        canManageUsers: true,
        role: 'administrador',
        email: emailNorm,
        snapshot,
      };
    }

    const stateJson = (snapshot?.stateJson || {}) as Record<string, unknown>;
    const usuarios = Array.isArray(stateJson.usuarios)
      ? (stateJson.usuarios as UsuarioPredio[])
      : [];
    const matched = usuarios.find((u) => normalizeEmail(u.email) === emailNorm);
    if (!matched) {
      return {
        authorized: false as const,
        status: 403,
        unauthorized: true,
        error: `El correo ${emailNorm} no está autorizado en este fundo. Solicita acceso al Administrador.`,
      };
    }

    const nivel = getNivelAcceso(matched);
    return {
      authorized: true as const,
      canWrite: nivel !== 'solo_lectura',
      canManageUsers: nivel === 'admin',
      role: nivel,
      email: emailNorm,
      snapshot,
    };
  }

  // Cloud SQL: Cargar estado compartido del huerto para integrantes Google autorizados
  app.get('/api/orchard/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const authCheck = await authorizeSharedOrchardCaller(req.user);
      if (!authCheck.authorized) {
        return res.status(authCheck.status).json({
          error: authCheck.error,
          unauthorized: authCheck.unauthorized,
        });
      }

      const summary = await getSqlSummaryByUid(SHARED_ORCHARD_SQL_UID);

      res.json({
        snapshot: authCheck.snapshot ? authCheck.snapshot.stateJson : null,
        updatedAt: authCheck.snapshot ? authCheck.snapshot.updatedAt : null,
        summary,
        access: {
          authorized: true,
          role: authCheck.role,
          canWrite: authCheck.canWrite,
          email: authCheck.email,
        },
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to fetch orchard state';
      console.error('Failed to fetch orchard state from Cloud SQL:', error);
      res.status(500).json({ error: message });
    }
  });

  // Cloud SQL: Guardar estado compartido del huerto y sincronizar tablas relacionales
  app.put('/api/orchard/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const authCheck = await authorizeSharedOrchardCaller(req.user);
      if (!authCheck.authorized) {
        return res.status(authCheck.status).json({
          error: authCheck.error,
          unauthorized: authCheck.unauthorized,
        });
      }
      if (!authCheck.canWrite) {
        return res.status(403).json({
          error: 'Tu perfil es de Solo Lectura y no puede guardar cambios en la base compartida.',
        });
      }

      const stateData = req.body?.stateData;
      if (!stateData || typeof stateData !== 'object' || Array.isArray(stateData)) {
        return res.status(400).json({ error: 'Invalid stateData payload' });
      }

      const incomingPayload = { ...(stateData as Record<string, unknown>) };
      // Defensa en servidor: solo administradores pueden modificar la lista de usuarios/permisos
      if (!authCheck.canManageUsers && authCheck.snapshot?.stateJson) {
        const existingState = authCheck.snapshot.stateJson as Record<string, unknown>;
        if (Array.isArray(existingState.usuarios)) {
          incomingPayload.usuarios = existingState.usuarios;
        }
      }

      const saved = await saveOrchardSnapshotByUid(
        SHARED_ORCHARD_SQL_UID,
        BOOTSTRAPPED_ADMIN_EMAIL,
        'Fundo La Cabaña (Compartido)',
        incomingPayload
      );
      const summary = await getSqlSummaryByUid(SHARED_ORCHARD_SQL_UID);

      res.json({
        ok: true,
        updatedAt: saved ? saved.updatedAt : new Date().toISOString(),
        summary,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to save orchard state';
      console.error('Failed to save orchard state to Cloud SQL:', error);
      res.status(500).json({ error: message });
    }
  });

  // Web Push VAPID public key para suscripción móvil
  app.get('/api/push/vapid-public-key', (_req, res) => {
    try {
      const publicKey = getPublicVapidKey();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ publicKey });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to read VAPID key';
      res.status(500).json({ error: message });
    }
  });

  // Suscribir dispositivo móvil / navegador a alertas UV diarias 08:00 AM
  app.post('/api/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || 'usuario@huerto.cl';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const { subscription, lat, lng, ubicacionNombre, fundoNombre, horaEnvio, umbralMinimoUv } =
        req.body || {};

      if (
        !subscription ||
        typeof subscription.endpoint !== 'string' ||
        !subscription.keys?.p256dh ||
        !subscription.keys?.auth
      ) {
        return res.status(400).json({ error: 'Invalid push subscription payload' });
      }

      registerPushSubscriptionInMemory({
        uid,
        subscription,
        lat: Number(lat),
        lng: Number(lng),
        ubicacionNombre: String(ubicacionNombre || 'Predio Georreferenciado'),
        fundoNombre: String(fundoNombre || 'Mi Huerto de Kiwis'),
        horaEnvio: typeof horaEnvio === 'string' ? horaEnvio : '08:00',
        umbralMinimoUv: Number(umbralMinimoUv) || 0,
      });

      // Persistir también dentro del snapshot compartido en Cloud SQL si existe
      try {
        const snapshot = await getOrchardSnapshotByUid(
          SHARED_ORCHARD_SQL_UID,
          BOOTSTRAPPED_ADMIN_EMAIL,
          'Fundo La Cabaña (Compartido)'
        );
        if (snapshot?.stateJson) {
          const stateJson = snapshot.stateJson as Record<string, any>;
          const prevCfg = stateJson.alertaUvConfig || {};
          const prevSubs = Array.isArray(prevCfg.pushSubscriptions)
            ? prevCfg.pushSubscriptions
            : [];
          const nextSubs = [
            ...prevSubs.filter((s: any) => s.endpoint !== subscription.endpoint),
            subscription,
          ].slice(-10);

          await saveOrchardSnapshotByUid(
            SHARED_ORCHARD_SQL_UID,
            BOOTSTRAPPED_ADMIN_EMAIL,
            'Fundo La Cabaña (Compartido)',
            {
              ...stateJson,
              alertaUvConfig: {
                ...prevCfg,
                habilitada: prevCfg.habilitada !== false,
                horaEnvio: typeof horaEnvio === 'string' ? horaEnvio : prevCfg.horaEnvio || '08:00',
                pushCelularHabilitado: true,
                pushSubscriptions: nextSubs,
              },
            }
          );
        }
      } catch (sqlErr) {
        console.warn('Persistencia SQL de suscripción Push diferida:', sqlErr);
      }

      res.json({ ok: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to subscribe push';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/push/unsubscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const endpoint = req.body?.endpoint;
      if (typeof endpoint === 'string' && endpoint) {
        unregisterPushSubscriptionInMemory(uid, endpoint);
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to unsubscribe push';
      res.status(500).json({ error: message });
    }
  });

  // Enviar notificación Push UV de prueba inmediata al celular
  app.post('/api/push/test-uv', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || 'usuario@huerto.cl';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const { lat, lng, ubicacionNombre, fundoNombre } = req.body || {};

      let subs = getMemorySubscriptionsForUid(uid);
      if (subs.length === 0) {
        try {
          const snapshot = await getOrchardSnapshotByUid(uid, email, displayName);
          const uvCfg = (snapshot?.stateJson as any)?.alertaUvConfig;
          if (Array.isArray(uvCfg?.pushSubscriptions)) {
            subs = uvCfg.pushSubscriptions;
          }
        } catch {
          // Ignorar si SQL no disponible
        }
      }

      if (subs.length === 0) {
        return res.json({ sentCount: 0, message: 'No hay dispositivos Push suscritos aún.' });
      }

      const result = await dispatchUvPushToSubscriptions({
        subscriptions: subs,
        lat: Number.isFinite(Number(lat)) ? Number(lat) : -39.628593,
        lng: Number.isFinite(Number(lng)) ? Number(lng) : -72.461085,
        ubicacionNombre: String(ubicacionNombre || 'Predio Georreferenciado'),
        fundoNombre: String(fundoNombre || 'Mi Huerto de Kiwis'),
        horaProgramada: '08:00',
        isTest: true,
      });

      res.json({ ok: true, sentCount: result.sentCount, uvMaximoDia: result.uvMaximoDia });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to send test UV push';
      res.status(500).json({ error: message });
    }
  });

  // ==================== REGISTRO OFICIAL SAG CHILE (PLAGUICIDAS AUTORIZADOS EN VIVO) ====================

  app.get('/api/sag/status', async (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const status = await ensureSagRegistryLoaded();
      res.json({ ok: true, status });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error verificando estado SAG';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/sag/sync', async (_req, res) => {
    try {
      const status = await syncSagRegistry(true);
      res.json({ ok: !status.lastError, status });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error sincronizando listado oficial SAG';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/sag/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const limit = Number(req.query.limit) || 12;
      const result = await searchSagProducts(q, limit);
      res.json({ ok: true, status: result.status, items: result.items });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error buscando en registro oficial SAG';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // ==================== BÚSQUEDA INTELIGENTE DE INGREDIENTE ACTIVO (SAG / AGROQUÍMICOS) ====================

  const reconcileKiwiStatus = (
    ingrediente: string,
    nombreComercial: string,
    esOrganico: boolean,
    cat: string | undefined,
    aiResult?: {
      autorizadoKiwi?: boolean;
      estadoAutorizacionKiwi?: 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';
      autorizadoKiwiDetalle?: string;
    }
  ) => {
    const rule = inferAutorizacionKiwiChile(ingrediente, nombreComercial, esOrganico, cat);
    // Reglas deterministas estrictas (prohibido/cancelado, verificado Kiwi, fertilizante/enmienda exento) siempre mandan
    if (
      rule.estadoAutorizacionKiwi === 'no_autorizado' ||
      rule.estadoAutorizacionKiwi === 'autorizado' ||
      rule.estadoAutorizacionKiwi === 'exento'
    ) {
      return rule;
    }

    // Si la regla determinista dice "revisar_etiqueta", aceptar verificación con Google Search Grounding (salvo "exento" en no-fertilizantes)
    if (aiResult?.estadoAutorizacionKiwi) {
      const catNorm = (cat || '').toLowerCase();
      if (
        aiResult.estadoAutorizacionKiwi === 'exento' &&
        catNorm !== 'fertilizante' &&
        catNorm !== 'enmienda'
      ) {
        return {
          autorizadoKiwi: false,
          estadoAutorizacionKiwi: 'revisar_etiqueta' as const,
          autorizadoKiwiDetalle: aiResult.autorizadoKiwiDetalle || rule.autorizadoKiwiDetalle,
        };
      }
      return {
        autorizadoKiwi:
          aiResult.estadoAutorizacionKiwi === 'autorizado' ||
          aiResult.estadoAutorizacionKiwi === 'exento',
        estadoAutorizacionKiwi: aiResult.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: aiResult.autorizadoKiwiDetalle || rule.autorizadoKiwiDetalle,
      };
    }

    return rule;
  };

  app.post('/api/agroquimicos/lookup-ingrediente', async (req, res) => {
    try {
      const nombreComercial =
        typeof req.body?.nombreComercial === 'string' ? req.body.nombreComercial.trim() : '';
      const categoria =
        typeof req.body?.categoria === 'string' ? req.body.categoria.trim() : undefined;
      const numeroRegistroSAG =
        typeof req.body?.numeroRegistroSAG === 'string'
          ? req.body.numeroRegistroSAG.trim()
          : undefined;

      if (nombreComercial.length < 2 || nombreComercial.length > 140) {
        return res.status(400).json({
          ok: false,
          error: 'Ingresa entre 2 y 140 caracteres para el nombre del producto.',
        });
      }

      // 1. Consultar primero en el listado oficial vigente publicado por el SAG Chile (si no es fertilizante)
      if (categoria !== 'fertilizante') {
        const sagMatch = await findBestSagMatch(nombreComercial, numeroRegistroSAG);
        if (sagMatch) {
          let kiwiFinal = {
            autorizadoKiwi: sagMatch.autorizadoKiwi,
            estadoAutorizacionKiwi: sagMatch.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: sagMatch.autorizadoKiwiDetalle,
          };

          // Si la planilla SAG (que no incluye cultivos) dejó el producto en "revisar_etiqueta" y hay Gemini + Search Grounding, verificar etiqueta chilena para Kiwi
          if (
            sagMatch.estadoAutorizacionKiwi === 'revisar_etiqueta' &&
            (process.env.GEMINI_API_KEY || '').trim()
          ) {
            try {
              const aiCheck = await lookupIngredienteActivoWithGemini({
                nombreComercial: sagMatch.nombreComercial,
                categoria: sagMatch.categoriaSugerida || categoria,
                ingredienteConocido: sagMatch.ingredienteActivoFormateado,
              });
              kiwiFinal = reconcileKiwiStatus(
                sagMatch.sustanciasActivas,
                sagMatch.nombreComercial,
                sagMatch.esOrganico,
                sagMatch.categoriaSugerida || categoria,
                aiCheck
              );
            } catch {
              // Mantener "revisar_etiqueta" si no se pudo consultar etiqueta web
            }
          }

          return res.json({
            ok: true,
            fuente: 'sag_oficial',
            ingredienteActivo: sagMatch.ingredienteActivoFormateado,
            sustanciasActivas: sagMatch.sustanciasActivas,
            concentracion: sagMatch.concentracion,
            nombreComercialOficial: sagMatch.nombreComercial,
            numeroRegistroSAG: sagMatch.numeroRegistroFormateado,
            fabricanteSugerido: sagMatch.titular,
            categoriaSugerida: sagMatch.categoriaSugerida,
            dosisSugerida: lookupDosisRecomendadaChile(
              sagMatch.nombreComercial,
              sagMatch.ingredienteActivoFormateado,
              sagMatch.categoriaSugerida || categoria
            ),
            anioVencimiento: sagMatch.anioVencimiento,
            esOrganico: sagMatch.esOrganico,
            carenciaDias: sagMatch.carenciaDias,
            reingresoHoras: sagMatch.reingresoHoras,
            autorizadoKiwi: kiwiFinal.autorizadoKiwi,
            estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
          });
        }
      }

      // 2. Respaldo IA Gemini (+ Google Search Grounding) para fertilizantes, enmiendas, bioestimulantes o productos no listados en plaguicidas SAG
      const result = await lookupIngredienteActivoWithGemini({
        nombreComercial,
        categoria,
      });

      const kiwiFinal = reconcileKiwiStatus(
        result.ingredienteActivo || '',
        nombreComercial,
        false,
        result.categoriaSugerida || categoria,
        result
      );

      res.json({
        ok: true,
        fuente: 'gemini_ai',
        ...result,
        dosisSugerida:
          result.dosisSugerida ||
          lookupDosisRecomendadaChile(
            nombreComercial,
            result.ingredienteActivo || result.composicionFertilizante,
            result.categoriaSugerida || categoria
          ),
        autorizadoKiwi: kiwiFinal.autorizadoKiwi,
        estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error consultando ingrediente activo';
      if (isPermissionOrKeyError(error)) {
        return res.status(403).json({
          ok: false,
          permissionDenied: true,
          error: 'GEMINI_PERMISSION_DENIED',
          details: message,
        });
      }
      if (isQuotaOrRateLimitError(error)) {
        return res.json({
          ok: false,
          quotaExceeded: true,
          fallback: true,
          error: message,
        });
      }
      if (
        message === 'GEMINI_API_KEY_NOT_CONFIGURED' ||
        message.includes('503') ||
        message.includes('UNAVAILABLE')
      ) {
        return res.json({ ok: false, fallback: true, error: message });
      }
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/agroquimicos/enrich-batch', async (req, res) => {
    try {
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      if (rawItems.length === 0) {
        return res.json({ ok: true, results: {}, sagLoaded: false });
      }

      const sagStatus = await ensureSagRegistryLoaded();
      const itemsToProcess = rawItems.slice(0, 120) as Array<{
        key: string;
        nombreComercial: string;
        categoria?: string;
        numeroRegistroSAG?: string;
        currentIngrediente?: string;
        needsIngrediente?: boolean;
      }>;

      const results: Record<
        string,
        {
          ingredienteActivo?: string;
          composicionFertilizante?: string;
          categoriaSugerida?: string;
          fabricanteSugerido?: string;
          numeroRegistroSAG?: string;
          nombreComercialOficial?: string;
          dosisSugerida?: string;
          carenciaDias?: number;
          reingresoHoras?: number;
          autorizadoKiwi?: boolean;
          estadoAutorizacionKiwi?: string;
          autorizadoKiwiDetalle?: string;
          fuente: string;
        }
      > = {};

      const geminiQueue: typeof itemsToProcess = [];

      for (const item of itemsToProcess) {
        const key = String(item?.key || '').trim();
        const nombreComercial = String(item?.nombreComercial || '').trim();
        const categoria =
          typeof item?.categoria === 'string' ? item.categoria.trim() : undefined;
        const numeroRegistroSAG =
          typeof item?.numeroRegistroSAG === 'string' ? item.numeroRegistroSAG.trim() : undefined;
        const currentIngrediente =
          typeof item?.currentIngrediente === 'string' ? item.currentIngrediente.trim() : '';

        if (!key || nombreComercial.length < 2) continue;

        if (categoria !== 'fertilizante') {
          const sagMatch = await findBestSagMatch(nombreComercial, numeroRegistroSAG);
          if (sagMatch) {
            results[key] = {
              ingredienteActivo: sagMatch.ingredienteActivoFormateado,
              categoriaSugerida: sagMatch.categoriaSugerida,
              fabricanteSugerido: sagMatch.titular,
              numeroRegistroSAG: sagMatch.numeroRegistroFormateado,
              nombreComercialOficial: sagMatch.nombreComercial,
              dosisSugerida: lookupDosisRecomendadaChile(
                sagMatch.nombreComercial,
                sagMatch.ingredienteActivoFormateado,
                sagMatch.categoriaSugerida || categoria
              ),
              carenciaDias: sagMatch.carenciaDias,
              reingresoHoras: sagMatch.reingresoHoras,
              autorizadoKiwi: sagMatch.autorizadoKiwi,
              estadoAutorizacionKiwi: sagMatch.estadoAutorizacionKiwi,
              autorizadoKiwiDetalle: sagMatch.autorizadoKiwiDetalle,
              fuente: 'sag_oficial',
            };
            continue;
          }
        }

        // Si ya tiene ingrediente activo conocido (o es fertilizante), calcular etiqueta Kiwi estricta
        if (currentIngrediente && !item.needsIngrediente) {
          const kiwiRule = inferAutorizacionKiwiChile(
            currentIngrediente,
            nombreComercial,
            false,
            categoria
          );
          results[key] = {
            dosisSugerida: lookupDosisRecomendadaChile(
              nombreComercial,
              currentIngrediente,
              categoria
            ),
            autorizadoKiwi: kiwiRule.autorizadoKiwi,
            estadoAutorizacionKiwi: kiwiRule.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: kiwiRule.autorizadoKiwiDetalle,
            fuente: 'regla_sag_kiwi',
          };
          continue;
        }

        if (item.needsIngrediente && geminiQueue.length < 15) {
          geminiQueue.push(item);
        } else {
          const kiwiRule = inferAutorizacionKiwiChile(
            currentIngrediente,
            nombreComercial,
            false,
            categoria
          );
          results[key] = {
            dosisSugerida: lookupDosisRecomendadaChile(
              nombreComercial,
              currentIngrediente,
              categoria
            ),
            autorizadoKiwi: kiwiRule.autorizadoKiwi,
            estadoAutorizacionKiwi: kiwiRule.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: kiwiRule.autorizadoKiwiDetalle,
            fuente: 'regla_sag_kiwi',
          };
        }
      }

      const allowGeminiBatch = req.body?.allowGemini === true;
      if (allowGeminiBatch && geminiQueue.length > 0 && (process.env.GEMINI_API_KEY || '').trim()) {
        const limitedQueue = geminiQueue.slice(0, 3);
        const concurrency = 2;
        for (let i = 0; i < limitedQueue.length; i += concurrency) {
          const slice = limitedQueue.slice(i, i + concurrency);
          await Promise.all(
            slice.map(async (item) => {
              const key = String(item.key).trim();
              const nombreComercial = String(item.nombreComercial).trim();
              const categoria =
                typeof item.categoria === 'string' ? item.categoria.trim() : undefined;
              try {
                const gem = await lookupIngredienteActivoWithGemini({
                  nombreComercial,
                  categoria,
                });
                const kiwiFinal = reconcileKiwiStatus(
                  gem.ingredienteActivo || '',
                  nombreComercial,
                  false,
                  gem.categoriaSugerida || categoria,
                  gem
                );
                results[key] = {
                  ingredienteActivo: gem.ingredienteActivo || undefined,
                  composicionFertilizante: gem.composicionFertilizante,
                  categoriaSugerida: gem.categoriaSugerida,
                  fabricanteSugerido: gem.fabricanteSugerido,
                  dosisSugerida:
                    gem.dosisSugerida ||
                    lookupDosisRecomendadaChile(
                      nombreComercial,
                      gem.ingredienteActivo || gem.composicionFertilizante,
                      gem.categoriaSugerida || categoria
                    ),
                  carenciaDias: gem.carenciaDias,
                  reingresoHoras: gem.reingresoHoras,
                  autorizadoKiwi: kiwiFinal.autorizadoKiwi,
                  estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
                  autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
                  fuente: 'gemini_ai',
                };
              } catch {
                const kiwiRule = inferAutorizacionKiwiChile(
                  item.currentIngrediente || '',
                  nombreComercial,
                  false,
                  categoria
                );
                results[key] = {
                  dosisSugerida: lookupDosisRecomendadaChile(
                    nombreComercial,
                    item.currentIngrediente || '',
                    categoria
                  ),
                  autorizadoKiwi: kiwiRule.autorizadoKiwi,
                  estadoAutorizacionKiwi: kiwiRule.estadoAutorizacionKiwi,
                  autorizadoKiwiDetalle: kiwiRule.autorizadoKiwiDetalle,
                  fuente: 'regla_sag_kiwi',
                };
              }
            })
          );
        }
      }

      res.json({
        ok: true,
        sagLoaded: sagStatus.loaded,
        totalProductosSag: sagStatus.totalProductos,
        results,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error ejecutando enriquecimiento masivo SAG';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // ==================== RESOLUCIÓN UNIVERSAL DE QR / CÓDIGOS DE BARRAS AGROQUÍMICOS ====================

  const isPrivateOrDisallowedIp = (ipRaw: string): boolean => {
    const ip = ipRaw.trim().toLowerCase();
    if (!ip) return true;

    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
    if (ip.startsWith('::ffff:')) {
      return isPrivateOrDisallowedIp(ip.slice(7));
    }

    const v4 = net.isIPv4(ip);
    if (v4) {
      const parts = ip.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return true;
      }
      const [a, b] = parts;
      if (a === 0) return true; // 0.0.0.0/8
      if (a === 10) return true; // 10.0.0.0/8
      if (a === 127) return true; // 127.0.0.0/8 loopback
      if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
      if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
      if (a === 192 && b === 168) return true; // 192.168.0.0/16
      if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
      if (a >= 224) return true; // multicast / reserved
      return false;
    }

    if (net.isIPv6(ip)) {
      if (ip === '::' || ip === '::1') return true;
      if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
      if (/^fe[89ab]/.test(ip)) return true; // Link-local fe80::/10
      if (ip.startsWith('ff')) return true; // Multicast
      return false;
    }

    return true;
  };

  const assertSafePublicUrl = async (rawUrl: string): Promise<URL | null> => {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      if (u.username || u.password) return null;
      const host = u.hostname.trim().toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        host === 'metadata.google.internal'
      ) {
        return null;
      }
      if (net.isIP(host)) {
        return isPrivateOrDisallowedIp(host) ? null : u;
      }
      const resolved = await dns.lookup(host, { all: true, verbatim: true });
      if (!Array.isArray(resolved) || resolved.length === 0) return null;
      if (resolved.some((entry) => isPrivateOrDisallowedIp(entry.address))) {
        return null;
      }
      return u;
    } catch {
      return null;
    }
  };

  const decodeHtmlEntities = (s: string): string =>
    s
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&nbsp;/gi, ' ');

  const peekPublicUrlMetadata = async (
    rawUrl: string
  ): Promise<{ pageTitle?: string; pageSnippet?: string; finalUrl?: string }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      let currentUrlStr = rawUrl;
      let resp: Response | null = null;
      for (let hop = 0; hop < 4; hop += 1) {
        const safeUrl = await assertSafePublicUrl(currentUrlStr);
        if (!safeUrl) return {};
        const r = await fetch(safeUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'FundoLaCabanaBot/1.0 (+https://sag.gob.cl)',
            Accept: 'text/html,application/xhtml+xml,text/plain;q=0.8',
          },
        });
        if (r.status >= 300 && r.status < 400) {
          const loc = r.headers.get('location');
          if (!loc) return {};
          currentUrlStr = new URL(loc, safeUrl).toString();
          continue;
        }
        resp = r;
        break;
      }
      if (!resp || !resp.ok) return {};
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html') && !ct.includes('text/plain') && !ct.includes('application/xhtml')) {
        return { finalUrl: currentUrlStr };
      }
      const reader = resp.body?.getReader();
      if (!reader) return { finalUrl: currentUrlStr };
      const chunks: Uint8Array[] = [];
      let total = 0;
      const MAX_BYTES = 200 * 1024;
      while (total < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.byteLength;
        }
      }
      try {
        await reader.cancel();
      } catch {
        // Ignore stream cancel errors
      }
      const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
      const ogTitleM = html.match(
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{2,200})["']/i
      );
      const titleM = html.match(/<title[^>]*>([\s\S]{2,200}?)<\/title>/i);
      const h1M = html.match(/<h1[^>]*>([\s\S]{2,160}?)<\/h1>/i);
      const descM =
        html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{4,400})["']/i) ||
        html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{4,400})["']/i);

      const pageTitle = decodeHtmlEntities(
        (ogTitleM?.[1] || titleM?.[1] || (h1M?.[1] ? h1M[1].replace(/<[^>]+>/g, ' ') : '') || '')
          .replace(/\s+/g, ' ')
          .trim()
      );
      const descText = decodeHtmlEntities((descM?.[1] || '').replace(/\s+/g, ' ').trim());
      const h1Text = decodeHtmlEntities(
        (h1M?.[1] ? h1M[1].replace(/<[^>]+>/g, ' ') : '').replace(/\s+/g, ' ').trim()
      );
      const bodyText = decodeHtmlEntities(
        html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      ).slice(0, 900);

      const combinedSnippet = [h1Text, descText, bodyText].filter(Boolean).join(' · ').slice(0, 1100);
      return {
        pageTitle: pageTitle || h1Text || undefined,
        pageSnippet: combinedSnippet || undefined,
        finalUrl: currentUrlStr,
      };
    } catch {
      return {};
    } finally {
      clearTimeout(timer);
    }
  };

  const GENERIC_AGRO_TOKENS = new Set([
    'fungicida',
    'insecticida',
    'herbicida',
    'acaricida',
    'bactericida',
    'coadyuvante',
    'bioestimulante',
    'fertilizante',
    'fitorregulador',
    'ficha',
    'tecnica',
    'etiqueta',
    'producto',
    'productos',
    'chile',
    'syngenta',
    'bayer',
    'basf',
    'anasac',
    'copeval',
    'upl',
    'fmc',
    'corteva',
    'adama',
    'agroconn',
    'agricola',
    'sag',
  ]);

  const findSagMatchFlexible = async (nombreRaw: string, numeroRegistroSAG?: string) => {
    const direct = await findBestSagMatch(nombreRaw, numeroRegistroSAG);
    if (direct) return direct;

    const cleanWords = nombreRaw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9.,]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !GENERIC_AGRO_TOKENS.has(w) && !/^\d+(?:[.,]\d+)?$/.test(w));

    if (cleanWords.length === 0) return null;
    for (const candidate of [cleanWords.slice(0, 2).join(' '), cleanWords[0]]) {
      if (candidate.length < 3) continue;
      const best = await findBestSagMatch(candidate);
      if (best) return best;
    }
    return null;
  };

  app.post('/api/agroquimicos/resolve-qr', async (req, res) => {
    try {
      const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
      if (rawText.length < 1 || rawText.length > 1500) {
        return res.status(400).json({
          ok: false,
          error: 'El código leído debe tener entre 1 y 1500 caracteres.',
        });
      }

      const formatHint =
        typeof req.body?.formatHint === 'string' ? req.body.formatHint.trim().slice(0, 48) : undefined;
      const gtin = typeof req.body?.gtin === 'string' ? req.body.gtin.trim().slice(0, 32) : undefined;
      const numeroRegistroSAG =
        typeof req.body?.numeroRegistroSAG === 'string'
          ? req.body.numeroRegistroSAG.trim().slice(0, 48)
          : undefined;
      const nombreHint =
        typeof req.body?.nombreHint === 'string' ? req.body.nombreHint.trim().slice(0, 140) : undefined;
      const rawUrl =
        typeof req.body?.url === 'string' && /^https?:\/\//i.test(req.body.url.trim())
          ? req.body.url.trim().slice(0, 1000)
          : /^https?:\/\//i.test(rawText)
          ? rawText.slice(0, 1000)
          : undefined;

      // 1. Verificar primero en el registro oficial SAG por N° SAG, nombre candidato o texto bruto del código
      let sagMatch = await findSagMatchFlexible(nombreHint || '', numeroRegistroSAG);
      if (!sagMatch) {
        sagMatch = await findBestSagMatchFromOcrText(rawText);
      }

      // 2. Si el código contiene URL pública segura, seguir redirecciones públicas y extraer título/metadatos + slug de URL
      let pageMeta: { pageTitle?: string; pageSnippet?: string; finalUrl?: string } = {};
      if (rawUrl && !sagMatch) {
        pageMeta = await peekPublicUrlMetadata(rawUrl);
        if (pageMeta.pageTitle) {
          sagMatch = await findSagMatchFlexible(pageMeta.pageTitle, numeroRegistroSAG);
        }
        if (!sagMatch && (pageMeta.pageTitle || pageMeta.pageSnippet)) {
          sagMatch = await findBestSagMatchFromOcrText(
            `${pageMeta.pageTitle || ''} ${pageMeta.pageSnippet || ''}`
          );
        }
        if (!sagMatch) {
          try {
            const parsedUrlObj = new URL(pageMeta.finalUrl || rawUrl);
            const pathParts = parsedUrlObj.pathname
              .split('/')
              .map((s) => decodeURIComponent(s).trim())
              .filter(Boolean);
            const lastSlug = (pathParts[pathParts.length - 1] || '')
              .replace(/\.(html?|php|aspx|pdf)$/i, '')
              .replace(/[-_]+/g, ' ');
            if (lastSlug.length >= 3) {
              sagMatch = await findSagMatchFlexible(lastSlug, numeroRegistroSAG);
            }
          } catch {
            // URL no parseable como slug
          }
        }
      }

      // Si encontramos el producto directamente en SAG oficial y ya trae todo su perfil:
      if (sagMatch) {
        return res.json({
          ok: true,
          resolved: true,
          fuente: 'sag_oficial',
          nombreComercial: sagMatch.nombreComercial,
          numeroRegistroSAG: sagMatch.numeroRegistroFormateado,
          ingredienteActivo: sagMatch.ingredienteActivoFormateado,
          categoriaSugerida: sagMatch.categoriaSugerida,
          fabricanteSugerido: sagMatch.titular,
          dosisRecomendadaHa: lookupDosisRecomendadaChile(
            sagMatch.nombreComercial,
            sagMatch.ingredienteActivoFormateado,
            sagMatch.categoriaSugerida
          ),
          carenciaDias: sagMatch.carenciaDias,
          reingresoHoras: sagMatch.reingresoHoras,
          autorizadoKiwi: sagMatch.autorizadoKiwi,
          estadoAutorizacionKiwi: sagMatch.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: sagMatch.autorizadoKiwiDetalle,
          gtin,
        });
      }

      // 2b. Verificar coincidencia directa en Catálogo Agronómico Chile (fertilizantes, enmiendas, coadyuvantes)
      const localCat = matchCatalogoChileFromOcr(
        [nombreHint, pageMeta.pageTitle, rawText].filter(Boolean).join(' ')
      );
      if (localCat) {
        const c = localCat.entry;
        const displayNombre = c.aliases[0].replace(/\b\w/g, (ch) => ch.toUpperCase());
        const kiwiCat = reconcileKiwiStatus(
          c.ingredienteActivo || c.composicionFertilizante || '',
          displayNombre,
          false,
          c.categoria,
          {
            autorizadoKiwi: c.autorizadoKiwi,
            estadoAutorizacionKiwi: c.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: c.autorizadoKiwiDetalle,
          }
        );
        return res.json({
          ok: true,
          resolved: true,
          fuente: 'catalogo_local',
          nombreComercial: displayNombre,
          ingredienteActivo: c.ingredienteActivo,
          composicionFertilizante: c.composicionFertilizante,
          categoriaSugerida: c.categoria,
          fabricanteSugerido: c.fabricante,
          dosisRecomendadaHa:
            c.dosisSugerida ||
            lookupDosisRecomendadaChile(
              displayNombre,
              c.ingredienteActivo || c.composicionFertilizante,
              c.categoria
            ),
          carenciaDias: c.carenciaDias,
          reingresoHoras: c.reingresoHoras,
          autorizadoKiwi: kiwiCat.autorizadoKiwi,
          estadoAutorizacionKiwi: kiwiCat.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: kiwiCat.autorizadoKiwiDetalle,
          gtin,
        });
      }

      // 3. Consultar búsqueda web Gemini Grounding para códigos EAN/GTIN numéricos, DataMatrix o URLs externas
      const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
      if (!hasGemini) {
        return res.json({
          ok: true,
          resolved: false,
          fuente: 'no_identificado',
          nombreComercial: pageMeta.pageTitle || nombreHint || undefined,
          gtin,
          numeroRegistroSAG,
        });
      }

      const aiRes = await resolveQrAgroWithGemini({
        rawText,
        formatHint,
        url: pageMeta.finalUrl || rawUrl,
        gtin,
        numeroRegistroSAG,
        nombreHint: nombreHint || pageMeta.pageTitle,
        pageTitle: pageMeta.pageTitle,
        pageSnippet: pageMeta.pageSnippet,
      });

      if (!aiRes.identificado || !aiRes.nombreComercial) {
        return res.json({
          ok: true,
          resolved: false,
          busy: Boolean(aiRes.busy),
          fuente: 'no_identificado',
          nombreComercial: pageMeta.pageTitle || undefined,
          gtin,
          numeroRegistroSAG: aiRes.numeroRegistroSAG || numeroRegistroSAG,
          lote: aiRes.lote,
          fechaElaboracion: aiRes.fechaElaboracion,
          fechaVencimiento: aiRes.fechaVencimiento,
        });
      }

      // 4. Reconciliar el nombre resuelto desde EAN/URL contra el listado oficial vigente del SAG Chile
      const sagPostMatch = await findSagMatchFlexible(
        aiRes.nombreComercial,
        aiRes.numeroRegistroSAG || numeroRegistroSAG
      );

      if (sagPostMatch) {
        const kiwiFinal = reconcileKiwiStatus(
          sagPostMatch.sustanciasActivas,
          sagPostMatch.nombreComercial,
          sagPostMatch.esOrganico,
          sagPostMatch.categoriaSugerida || aiRes.categoriaSugerida,
          aiRes
        );
        return res.json({
          ok: true,
          resolved: true,
          fuente: 'sag_oficial',
          nombreComercial: sagPostMatch.nombreComercial,
          numeroRegistroSAG: sagPostMatch.numeroRegistroFormateado,
          ingredienteActivo: sagPostMatch.ingredienteActivoFormateado,
          composicionFertilizante: aiRes.composicionFertilizante,
          categoriaSugerida: sagPostMatch.categoriaSugerida || aiRes.categoriaSugerida,
          fabricanteSugerido: sagPostMatch.titular || aiRes.fabricanteSugerido,
          dosisRecomendadaHa:
            aiRes.dosisRecomendadaHa ||
            lookupDosisRecomendadaChile(
              sagPostMatch.nombreComercial,
              sagPostMatch.ingredienteActivoFormateado,
              sagPostMatch.categoriaSugerida || aiRes.categoriaSugerida
            ),
          unidadSugerida: aiRes.unidadSugerida,
          cantidadSugerida: aiRes.cantidadSugerida,
          carenciaDias: sagPostMatch.carenciaDias ?? aiRes.carenciaDias,
          reingresoHoras: sagPostMatch.reingresoHoras ?? aiRes.reingresoHoras,
          autorizadoKiwi: kiwiFinal.autorizadoKiwi,
          estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
          lote: aiRes.lote,
          fechaElaboracion: aiRes.fechaElaboracion,
          fechaVencimiento: aiRes.fechaVencimiento,
          gtin,
        });
      }

      const kiwiFinal = reconcileKiwiStatus(
        aiRes.ingredienteActivo || aiRes.composicionFertilizante || '',
        aiRes.nombreComercial,
        false,
        aiRes.categoriaSugerida,
        aiRes
      );

      return res.json({
        ok: true,
        resolved: true,
        fuente: 'web_ia',
        nombreComercial: aiRes.nombreComercial,
        numeroRegistroSAG: aiRes.numeroRegistroSAG || numeroRegistroSAG,
        ingredienteActivo: aiRes.ingredienteActivo,
        composicionFertilizante: aiRes.composicionFertilizante,
        categoriaSugerida: aiRes.categoriaSugerida,
        fabricanteSugerido: aiRes.fabricanteSugerido,
        dosisRecomendadaHa:
          aiRes.dosisRecomendadaHa ||
          lookupDosisRecomendadaChile(
            aiRes.nombreComercial,
            aiRes.ingredienteActivo || aiRes.composicionFertilizante,
            aiRes.categoriaSugerida
          ),
        unidadSugerida: aiRes.unidadSugerida,
        cantidadSugerida: aiRes.cantidadSugerida,
        carenciaDias: aiRes.carenciaDias,
        reingresoHoras: aiRes.reingresoHoras,
        autorizadoKiwi: kiwiFinal.autorizadoKiwi,
        estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
        lote: aiRes.lote,
        fechaElaboracion: aiRes.fechaElaboracion,
        fechaVencimiento: aiRes.fechaVencimiento,
        gtin,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error resolviendo código QR';
      if (isPermissionOrKeyError(error)) {
        return res.status(403).json({
          ok: false,
          permissionDenied: true,
          error: 'GEMINI_PERMISSION_DENIED',
          details: message,
        });
      }
      if (isQuotaOrRateLimitError(error)) {
        return res.json({
          ok: true,
          resolved: false,
          quotaExceeded: true,
          fuente: 'no_identificado',
          details: message,
        });
      }
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/agroquimicos/identificar-foto', async (req, res) => {
    try {
      const rawDataUrl =
        typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';

      const headerMatch = rawDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([\s\S]+)$/i);
      if (!headerMatch) {
        return res.status(400).json({
          ok: false,
          error: 'Envía una fotografía válida en formato JPEG, PNG o WebP.',
        });
      }

      const rawMime = headerMatch[1].toLowerCase();
      const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
        rawMime === 'image/png'
          ? 'image/png'
          : rawMime === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';
      const base64Data = headerMatch[2].replace(/\s+/g, '');

      if (!/^[A-Za-z0-9+/=]+$/.test(base64Data) || base64Data.length < 100 || base64Data.length > 8_500_000) {
        return res.status(400).json({
          ok: false,
          error: 'La imagen está dañada o excede el tamaño máximo permitido (6 MB).',
        });
      }

      const rawAuxList = Array.isArray(req.body?.ocrAuxDataUrls) ? req.body.ocrAuxDataUrls.slice(0, 2) : [];
      const auxBase64Images: string[] = [];
      for (const auxItem of rawAuxList) {
        if (typeof auxItem !== 'string') continue;
        const mAux = auxItem.trim().match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([\s\S]+)$/i);
        if (!mAux) continue;
        const bAux = mAux[1].replace(/\s+/g, '');
        if (/^[A-Za-z0-9+/=]+$/.test(bAux) && bAux.length >= 100 && bAux.length <= 3_000_000) {
          auxBase64Images.push(bAux);
        }
      }

      const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
      // Iniciar OCR local + SAG en paralelo para no bloquear si Gemini tiene 429/503 o tarda demasiado
      const ocrPromise = identificarProductoPorOcrFallback({
        base64Data,
        mimeType,
        auxBase64Images,
      }).catch(() => null);

      let aiPhoto: ServerQrResolveResult | null = null;
      let geminiError: unknown = null;

      if (hasGeminiKey) {
        let earlyAbortTimer: ReturnType<typeof setTimeout> | null = null;
        try {
          const geminiPromise = identificarProductoPorFotoWithGemini({
            base64Data,
            mimeType,
          });
          const earlyAbortOnOcr = new Promise<null>((resolve) => {
            void ocrPromise.then((ocrRes) => {
              if (!ocrRes?.identificado) return;
              earlyAbortTimer = setTimeout(() => resolve(null), 5500);
            });
          });
          aiPhoto = await Promise.race([geminiPromise, earlyAbortOnOcr]);
          if (aiPhoto === null) {
            void geminiPromise.catch(() => undefined);
          }
        } catch (err) {
          geminiError = err;
        } finally {
          if (earlyAbortTimer) clearTimeout(earlyAbortTimer);
        }
      }

      if (aiPhoto?.identificado && aiPhoto.nombreComercial) {
        // Reconciliar contra el listado oficial vigente del SAG Chile
        const sagMatch = await findSagMatchFlexible(
          aiPhoto.nombreComercial,
          aiPhoto.numeroRegistroSAG
        );

        if (sagMatch) {
          const kiwiFinal = reconcileKiwiStatus(
            sagMatch.sustanciasActivas,
            sagMatch.nombreComercial,
            sagMatch.esOrganico,
            sagMatch.categoriaSugerida || aiPhoto.categoriaSugerida,
            aiPhoto
          );

          return res.json({
            ok: true,
            resolved: true,
            fuente: 'sag_oficial',
            nombreComercial: sagMatch.nombreComercial,
            numeroRegistroSAG: sagMatch.numeroRegistroFormateado,
            ingredienteActivo: sagMatch.ingredienteActivoFormateado,
            composicionFertilizante: aiPhoto.composicionFertilizante,
            categoriaSugerida: sagMatch.categoriaSugerida || aiPhoto.categoriaSugerida,
            fabricanteSugerido: sagMatch.titular || aiPhoto.fabricanteSugerido,
            dosisRecomendadaHa:
              aiPhoto.dosisRecomendadaHa ||
              lookupDosisRecomendadaChile(
                sagMatch.nombreComercial,
                sagMatch.ingredienteActivoFormateado,
                sagMatch.categoriaSugerida || aiPhoto.categoriaSugerida
              ),
            unidadSugerida: aiPhoto.unidadSugerida,
            cantidadSugerida: aiPhoto.cantidadSugerida,
            carenciaDias: sagMatch.carenciaDias ?? aiPhoto.carenciaDias,
            reingresoHoras: sagMatch.reingresoHoras ?? aiPhoto.reingresoHoras,
            autorizadoKiwi: kiwiFinal.autorizadoKiwi,
            estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
            lote: aiPhoto.lote,
            fechaElaboracion: aiPhoto.fechaElaboracion,
            fechaVencimiento: aiPhoto.fechaVencimiento,
          });
        }

        const kiwiFinal = reconcileKiwiStatus(
          aiPhoto.ingredienteActivo || aiPhoto.composicionFertilizante || '',
          aiPhoto.nombreComercial,
          false,
          aiPhoto.categoriaSugerida,
          aiPhoto
        );

        return res.json({
          ok: true,
          resolved: true,
          fuente: 'foto_ia',
          nombreComercial: aiPhoto.nombreComercial,
          numeroRegistroSAG: aiPhoto.numeroRegistroSAG,
          ingredienteActivo: aiPhoto.ingredienteActivo,
          composicionFertilizante: aiPhoto.composicionFertilizante,
          categoriaSugerida: aiPhoto.categoriaSugerida,
          fabricanteSugerido: aiPhoto.fabricanteSugerido,
          dosisRecomendadaHa:
            aiPhoto.dosisRecomendadaHa ||
            lookupDosisRecomendadaChile(
              aiPhoto.nombreComercial,
              aiPhoto.ingredienteActivo || aiPhoto.composicionFertilizante,
              aiPhoto.categoriaSugerida
            ),
          unidadSugerida: aiPhoto.unidadSugerida,
          cantidadSugerida: aiPhoto.cantidadSugerida,
          carenciaDias: aiPhoto.carenciaDias,
          reingresoHoras: aiPhoto.reingresoHoras,
          autorizadoKiwi: kiwiFinal.autorizadoKiwi,
          estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
          lote: aiPhoto.lote,
          fechaElaboracion: aiPhoto.fechaElaboracion,
          fechaVencimiento: aiPhoto.fechaVencimiento,
        });
      }

      // Respaldo OCR local + Registro Oficial SAG Chile / Catálogo Chile cuando IA no está disponible, tardó o falló
      try {
        const ocrFallback = await ocrPromise;

        if (ocrFallback?.identificado && ocrFallback.sagMatch) {
          const s = ocrFallback.sagMatch;
          return res.json({
            ok: true,
            resolved: true,
            fuente: 'ocr_sag',
            nombreComercial: s.nombreComercial,
            numeroRegistroSAG: s.numeroRegistroFormateado,
            ingredienteActivo: s.ingredienteActivoFormateado,
            categoriaSugerida: s.categoriaSugerida,
            fabricanteSugerido: s.titular,
            dosisRecomendadaHa: lookupDosisRecomendadaChile(
              s.nombreComercial,
              s.ingredienteActivoFormateado,
              s.categoriaSugerida
            ),
            unidadSugerida: ocrFallback.packaging.unidadSugerida,
            cantidadSugerida: ocrFallback.packaging.cantidadSugerida,
            carenciaDias: s.carenciaDias,
            reingresoHoras: s.reingresoHoras,
            autorizadoKiwi: s.autorizadoKiwi,
            estadoAutorizacionKiwi: s.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: s.autorizadoKiwiDetalle,
            lote: ocrFallback.lotExp.lote,
            fechaElaboracion: ocrFallback.lotExp.fechaElaboracion,
            fechaVencimiento: ocrFallback.lotExp.fechaVencimiento,
          });
        }

        if (ocrFallback?.identificado && ocrFallback.catalogoMatch) {
          const c = ocrFallback.catalogoMatch.entry;
          const displayNombre = c.aliases[0].replace(/\b\w/g, (ch) => ch.toUpperCase());
          const kiwiCat = reconcileKiwiStatus(
            c.ingredienteActivo || c.composicionFertilizante || '',
            displayNombre,
            false,
            c.categoria,
            {
              autorizadoKiwi: c.autorizadoKiwi,
              estadoAutorizacionKiwi: c.estadoAutorizacionKiwi,
              autorizadoKiwiDetalle: c.autorizadoKiwiDetalle,
            }
          );
          return res.json({
            ok: true,
            resolved: true,
            fuente: 'ocr_catalogo',
            nombreComercial: displayNombre,
            ingredienteActivo: c.ingredienteActivo,
            composicionFertilizante: c.composicionFertilizante,
            categoriaSugerida: c.categoria,
            fabricanteSugerido: c.fabricante,
            dosisRecomendadaHa:
              c.dosisSugerida ||
              lookupDosisRecomendadaChile(
                displayNombre,
                c.ingredienteActivo || c.composicionFertilizante,
                c.categoria
              ),
            unidadSugerida: ocrFallback.packaging.unidadSugerida,
            cantidadSugerida: ocrFallback.packaging.cantidadSugerida,
            carenciaDias: c.carenciaDias,
            reingresoHoras: c.reingresoHoras,
            autorizadoKiwi: kiwiCat.autorizadoKiwi,
            estadoAutorizacionKiwi: kiwiCat.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: kiwiCat.autorizadoKiwiDetalle,
            lote: ocrFallback.lotExp.lote,
            fechaElaboracion: ocrFallback.lotExp.fechaElaboracion,
            fechaVencimiento: ocrFallback.lotExp.fechaVencimiento,
          });
        }
      } catch (ocrErr) {
        console.warn('OCR local fallback error:', ocrErr);
      }

      if (!hasGeminiKey) {
        return res.json({
          ok: false,
          missingKey: true,
          fallback: true,
          error: 'GEMINI_API_KEY_NOT_CONFIGURED',
        });
      }

      if (geminiError) {
        throw geminiError;
      }

      return res.json({
        ok: true,
        resolved: false,
        fuente: 'no_identificado',
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error analizando foto del producto';
      if (message === 'GEMINI_API_KEY_NOT_CONFIGURED') {
        return res.json({ ok: false, missingKey: true, fallback: true, error: message });
      }
      if (isPermissionOrKeyError(error)) {
        return res.status(403).json({
          ok: false,
          permissionDenied: true,
          error: 'GEMINI_PERMISSION_DENIED',
          details: message,
        });
      }
      if (isQuotaOrRateLimitError(error)) {
        return res.json({
          ok: false,
          quotaExceeded: true,
          retryable: isDailyQuotaExceededError(error) ? false : true,
          error: message,
        });
      }
      if (
        message.includes('503') ||
        message.includes('UNAVAILABLE')
      ) {
        return res.json({ ok: false, busy: true, retryable: true, error: message });
      }
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/firebase-runtime-config.js', (_req, res) => {
    setNoStoreHeaders(res);
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    const clean = (v: string | undefined) => (v || '').trim().replace(/^["']|["']$/g, '');
    const projectId = clean(process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID);
    const apiKey = clean(process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY);
    if (projectId && apiKey) {
      const cfg = {
        projectId,
        apiKey,
        authDomain:
          clean(process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN) ||
          `${projectId}.firebaseapp.com`,
        storageBucket:
          clean(process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET) ||
          `${projectId}.firebasestorage.app`,
        messagingSenderId: clean(
          process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID
        ),
        appId: clean(process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID),
        firestoreDatabaseId:
          clean(process.env.VITE_FIREBASE_DATABASE_ID || process.env.FIREBASE_DATABASE_ID) || '(default)',
      };
      return res.send(`window.__FIREBASE_RUNTIME_CONFIG__ = ${JSON.stringify(cfg)};`);
    }
    res.send('window.__FIREBASE_RUNTIME_CONFIG__ = null;');
  });

  const noStoreAppShellPaths = new Set([
    '/',
    '/index.html',
    '/sw.js',
    '/dev-sw.js',
    '/registerSW.js',
    '/manifest.webmanifest',
    '/sw-push.js',
    '/version.json',
    '/firebase-runtime-config.js',
  ]);

  app.use((req, res, next) => {
    const cleanPath = req.path || '/';
    if (
      noStoreAppShellPaths.has(cleanPath) ||
      cleanPath.startsWith('/workbox-') ||
      cleanPath.endsWith('.webmanifest')
    ) {
      setNoStoreHeaders(res);
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/registerSW.js') ||
            normalized.endsWith('/manifest.webmanifest') ||
            normalized.endsWith('/sw-push.js') ||
            normalized.endsWith('/version.json') ||
            /\/workbox-[^/]+\.js$/i.test(normalized)
          ) {
            setNoStoreHeaders(res);
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      setNoStoreHeaders(res);
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    startDailyUvPushScheduler();
    void ensureSagRegistryLoaded().then((st) => {
      if (st.loaded) {
        console.log(`SAG Registry ready: ${st.totalProductos} productos vigentes (${st.archivoSag})`);
      }
    });
    void prewarmOcrWorker();
  });
}

startServer();
