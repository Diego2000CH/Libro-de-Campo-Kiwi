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
  fetchFromConfiguredCloudStation,
  getLatestStationReading,
  getWeatherStationServerCapabilities,
  isValidStationCode,
  normalizeIncomingWeatherPayload,
  type StationReadingRecord,
} from './src/lib/weatherStationServer.ts';
import { lookupIngredienteActivoWithGemini } from './src/lib/agroquimicoLookupServer.ts';
import {
  ensureSagRegistryLoaded,
  findBestSagMatch,
  inferAutorizacionKiwiChile,
  searchSagProducts,
  syncSagRegistry,
} from './src/lib/sagRegistryServer.ts';
import crypto from 'crypto';
import fs from 'fs';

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

  app.use(express.json({ limit: '4mb' }));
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
        updatedAt: saved.updatedAt,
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
        autorizadoKiwi: kiwiFinal.autorizadoKiwi,
        estadoAutorizacionKiwi: kiwiFinal.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: kiwiFinal.autorizadoKiwiDetalle,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error consultando ingrediente activo';
      if (
        message === 'GEMINI_API_KEY_NOT_CONFIGURED' ||
        message.includes('503') ||
        message.includes('UNAVAILABLE') ||
        message.includes('429')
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
            autorizadoKiwi: kiwiRule.autorizadoKiwi,
            estadoAutorizacionKiwi: kiwiRule.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: kiwiRule.autorizadoKiwiDetalle,
            fuente: 'regla_sag_kiwi',
          };
        }
      }

      if (geminiQueue.length > 0 && (process.env.GEMINI_API_KEY || '').trim()) {
        const concurrency = 4;
        for (let i = 0; i < geminiQueue.length; i += concurrency) {
          const slice = geminiQueue.slice(i, i + concurrency);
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

  // ==================== ESTACIÓN METEOROLÓGICA LOCAL (DAVIS / ECOWITT / WEBHOOK IOT) ====================

  const verifyIngestSecretIfConfigured = (req: express.Request): boolean => {
    const expected = (process.env.WEATHER_STATION_INGEST_SECRET || '').trim();
    if (!expected) return true;
    const provided = String(
      req.headers['x-station-secret'] || req.query.secret || req.body?.secret || ''
    ).trim();
    if (!provided) return false;
    const bufA = Buffer.from(expected);
    const bufB = Buffer.from(provided);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  };

  app.all('/api/weather-station/ingest/:stationCode', (req, res) => {
    try {
      const { stationCode } = req.params;
      if (!isValidStationCode(stationCode)) {
        return res.status(400).json({ error: 'Código de estación inválido (usa 3-48 caracteres alfanuméricos o guiones).' });
      }
      if (!verifyIngestSecretIfConfigured(req)) {
        return res.status(401).json({ error: 'Secreto de ingesta inválido.' });
      }
      const payload: Record<string, unknown> = {
        ...(req.query as Record<string, unknown>),
        ...(req.body && typeof req.body === 'object' ? req.body : {}),
      };
      const record = normalizeIncomingWeatherPayload({
        stationCode: stationCode.trim(),
        payload,
      });
      res.json({ ok: true, reading: record });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error procesando trama de estación';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/weather-station/latest/:stationCode', async (req, res) => {
    try {
      const { stationCode } = req.params;
      if (!isValidStationCode(stationCode)) {
        return res.status(400).json({ error: 'Código de estación inválido.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      const capabilities = getWeatherStationServerCapabilities();
      const reading = getLatestStationReading(stationCode.trim());
      res.json({ ok: true, reading, capabilities });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error consultando lectura de estación';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/weather-station/sync', async (req, res) => {
    try {
      const { stationCode, provider, stationName } = req.body || {};
      if (!isValidStationCode(stationCode)) {
        return res.status(400).json({ error: 'Código de estación inválido.' });
      }
      const cleanCode = stationCode.trim();
      const capabilities = getWeatherStationServerCapabilities();
      const validProvider: StationReadingRecord['provider'] | undefined =
        provider === 'dropcontrol_wiseconn' ||
        provider === 'davis_weatherlink' ||
        provider === 'ecowitt_cloud' ||
        provider === 'ecowitt_push' ||
        provider === 'iot_webhook'
          ? provider
          : undefined;

      const cloudReading = await fetchFromConfiguredCloudStation(
        cleanCode,
        validProvider,
        typeof stationName === 'string' ? stationName.trim() : undefined
      );

      if (cloudReading) {
        return res.json({ ok: true, source: 'cloud_api', reading: cloudReading, capabilities });
      }

      const cached = getLatestStationReading(cleanCode);
      if (cached) {
        return res.json({ ok: true, source: 'webhook_cache', reading: cached, capabilities });
      }

      return res.json({
        ok: true,
        source: 'none',
        reading: null,
        capabilities,
        message:
          'Aún no se han recibido tramas HTTP Push ni se encontró WISECONN_API_KEY / credenciales Cloud configuradas en el servidor.',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error sincronizando estación meteorológica';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/weather-station/test-ingest/:stationCode', (req, res) => {
    try {
      const { stationCode } = req.params;
      if (!isValidStationCode(stationCode)) {
        return res.status(400).json({ error: 'Código de estación inválido.' });
      }
      const { provider, stationName, baseTempC, baseHumidity, baseWindKmH } = req.body || {};
      const record = normalizeIncomingWeatherPayload({
        stationCode: stationCode.trim(),
        providerHint:
          provider === 'dropcontrol_wiseconn' ||
          provider === 'davis_weatherlink' ||
          provider === 'ecowitt_cloud' ||
          provider === 'ecowitt_push' ||
          provider === 'iot_webhook'
            ? provider
            : 'dropcontrol_wiseconn',
        stationNameHint: typeof stationName === 'string' ? stationName.trim() : undefined,
        payload: {
          tempC: Number.isFinite(Number(baseTempC)) ? Number(baseTempC) : 14.8,
          humedad: Number.isFinite(Number(baseHumidity)) ? Number(baseHumidity) : 78,
          vientoKmH: Number.isFinite(Number(baseWindKmH)) ? Number(baseWindKmH) : 7.4,
          windDirDeg: 225,
          lluviaMm: 0.4,
          humedadFoliarPct: 45,
          radiacionSolarWm2: 520,
          uv: 5.2,
          stationtype:
            provider === 'dropcontrol_wiseconn'
              ? 'DropControl Wiseconn (Prueba)'
              : provider === 'davis_weatherlink'
              ? 'Davis Vantage Pro2 (Prueba)'
              : 'Ecowitt GW2000 (Prueba)',
        },
      });
      res.json({ ok: true, reading: record });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error generando prueba de estación';
      res.status(500).json({ error: message });
    }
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
  });
}

startServer();
