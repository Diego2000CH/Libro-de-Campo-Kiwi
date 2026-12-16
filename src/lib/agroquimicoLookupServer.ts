import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface ServerIngredienteLookupResult {
  ingredienteActivo: string;
  composicionFertilizante?: string;
  categoriaSugerida?: string;
  fabricanteSugerido?: string;
  dosisSugerida?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';
  autorizadoKiwiDetalle?: string;
}

const lookupCache = new Map<string, ServerIngredienteLookupResult>();

type GeminiRouteKind = 'developer' | 'vertex_express';

let cachedDevClient: GoogleGenAI | null = null;
let cachedVertexClient: GoogleGenAI | null = null;
let aiClientKey = '';
let preferredRouteForKey: GeminiRouteKind | null = null;
let googleSearchCooldownUntilMs = 0;
const dailyQuotaCooldownUntilByModel = new Map<string, number>();

function getConfiguredApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

function resetClientStateIfKeyChanged(apiKey: string): void {
  if (aiClientKey !== apiKey) {
    aiClientKey = apiKey;
    cachedDevClient = null;
    cachedVertexClient = null;
    preferredRouteForKey = null;
    dailyQuotaCooldownUntilByModel.clear();
    googleSearchCooldownUntilMs = 0;
  }
}

function getClientForRoute(apiKey: string, route: GeminiRouteKind): GoogleGenAI {
  resetClientStateIfKeyChanged(apiKey);
  if (route === 'vertex_express') {
    if (!cachedVertexClient) {
      cachedVertexClient = new GoogleGenAI({
        vertexai: true,
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return cachedVertexClient;
  }
  if (!cachedDevClient) {
    cachedDevClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedDevClient;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err || 'Unknown error');
  }
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = getErrorMessage(err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  );
}

export function isDailyQuotaExceededError(err: unknown): boolean {
  const msg = getErrorMessage(err).toLowerCase();
  if (!isQuotaOrRateLimitError(err)) return false;
  return (
    msg.includes('generaterequestsperday') ||
    msg.includes('per day') ||
    msg.includes('freetier') ||
    msg.includes('free_tier') ||
    msg.includes('quota exceeded for metric') ||
    msg.includes('exceeded your current quota') ||
    msg.includes('check your plan and billing')
  );
}

export function isPermissionOrKeyError(err: unknown): boolean {
  const msg = getErrorMessage(err).toLowerCase();
  return (
    msg.includes('permission_denied') ||
    msg.includes('access_denied') ||
    msg.includes('api_key_invalid') ||
    msg.includes('api_key_service_blocked') ||
    msg.includes('api key not valid') ||
    msg.includes('"code":403') ||
    msg.includes('status: 403') ||
    msg.includes('"code":401')
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = getErrorMessage(err).toLowerCase();
  return msg.includes('not_found') || msg.includes('"code":404') || msg.includes('status: 404');
}

export function isTransientModelBusyError(err: unknown): boolean {
  const msg = getErrorMessage(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('deadline_exceeded') ||
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed') ||
    msg.includes('500')
  );
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withAttemptTimeout<T>(promise: Promise<T>, timeoutMs = 10000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('DEADLINE_EXCEEDED: MODEL_ATTEMPT_TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const GEMINI_MODEL_PRIORITY = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;
const VERTEX_EXPRESS_MODEL_PRIORITY = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'] as const;

function fastThinkingForModel(model: string) {
  if (model.startsWith('gemini-3.')) {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } };
  }
  if (model === 'gemini-4-hydrogen' || model === 'gemini-4-neon') {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
}

async function generateWithBackoff(
  fn: (client: GoogleGenAI, model: string) => Promise<{ text?: string }>
): Promise<string> {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }
  resetClientStateIfKeyChanged(apiKey);

  const routesToTry: GeminiRouteKind[] = preferredRouteForKey
    ? [preferredRouteForKey]
    : apiKey.startsWith('AQ.')
    ? ['developer', 'vertex_express']
    : ['developer'];

  let lastErr: unknown;
  let dailyQuotaErr: unknown;

  for (let rIdx = 0; rIdx < routesToTry.length; rIdx += 1) {
    const route = routesToTry[rIdx];
    const hasMoreRoutes = rIdx < routesToTry.length - 1;
    const client = getClientForRoute(apiKey, route);
    const defaultModels =
      route === 'vertex_express' ? VERTEX_EXPRESS_MODEL_PRIORITY : GEMINI_MODEL_PRIORITY;

    const now = Date.now();
    const eligible = defaultModels.filter(
      (m) => (dailyQuotaCooldownUntilByModel.get(`${route}:${m}`) ?? 0) <= now
    );
    const candidates = eligible.length > 0 ? eligible : [...defaultModels];

    let routePermOrNotFound = false;
    for (let mIdx = 0; mIdx < candidates.length; mIdx += 1) {
      const model = candidates[mIdx];
      const maxAttempts = mIdx === candidates.length - 1 ? 2 : 1;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const res = await withAttemptTimeout(fn(client, model), 10000);
          preferredRouteForKey = route;
          return (res.text ?? '{}').trim();
        } catch (err) {
          lastErr = err;
          if (isPermissionOrKeyError(err)) {
            routePermOrNotFound = true;
            if (hasMoreRoutes) break;
            throw err;
          }
          if (isModelNotFoundError(err)) {
            routePermOrNotFound = true;
            break;
          }
          // Si es cuota diaria agotada (429 FreeTier/RPD), marcar cooldown 15 min y pasar al siguiente modelo
          if (isDailyQuotaExceededError(err)) {
            dailyQuotaErr = err;
            dailyQuotaCooldownUntilByModel.set(`${route}:${model}`, Date.now() + 15 * 60 * 1000);
            break;
          }
          const shouldRetrySameModel =
            (isTransientModelBusyError(err) || isQuotaOrRateLimitError(err)) &&
            attempt < maxAttempts;
          if (shouldRetrySameModel) {
            await sleep(650);
            continue;
          }
          break;
        }
      }
      if (routePermOrNotFound && hasMoreRoutes && isPermissionOrKeyError(lastErr)) {
        break;
      }
    }

    // Solo intentar vertex_express si developer falló específicamente por permisos o 404 (nunca por 429/503)
    if (
      hasMoreRoutes &&
      !isPermissionOrKeyError(lastErr) &&
      !isModelNotFoundError(lastErr)
    ) {
      break;
    }
  }

  throw lastErr ?? dailyQuotaErr;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      return JSON.parse(fenced[1].trim()) as Record<string, unknown>;
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('INVALID_JSON_RESPONSE');
  }
}

export async function lookupIngredienteActivoWithGemini(params: {
  nombreComercial: string;
  categoria?: string;
  ingredienteConocido?: string;
}): Promise<ServerIngredienteLookupResult> {
  const cleanName = params.nombreComercial.trim();
  const cleanCat = (params.categoria || '').trim();
  const cleanIng = (params.ingredienteConocido || '').trim();
  const cacheKey = `v2::${cleanName.toLowerCase()}::${cleanCat.toLowerCase()}::${cleanIng.toLowerCase()}`;

  const cached = lookupCache.get(cacheKey);
  if (cached) return cached;

  if (!getConfiguredApiKey()) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const prompt = `Eres un ingeniero agrónomo especialista en registro fitosanitario oficial del SAG (Servicio Agrícola y Ganadero de Chile), LMR de exportación de fruta chilena (Comité del Kiwi / Frutas de Chile), enmiendas y fertilizantes.

Producto comercial ingresado: "${cleanName}"
${cleanCat ? `Categoría seleccionada en bodega: "${cleanCat}"` : ''}
${cleanIng ? `Ingrediente activo registrado en SAG Chile: "${cleanIng}"` : ''}

Consulta información oficial vigente en Chile (etiqueta SAG en sag.gob.cl o fichas técnicas oficiales de fabricantes en Chile) y devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "ingredienteActivo": "string",
  "composicionFertilizante": "string",
  "categoriaSugerida": "herbicida | fungicida | acaricida | insecticida | coadyuvante | bactericida | bioestimulante | fitorregulador | fungicida_bactericida | elicitor_psa | enmienda | fertilizante | desinfectante | protector_poda | otro_kiwi | ''",
  "fabricanteSugerido": "string",
  "dosisSugerida": "string (dosis recomendada oficial de etiqueta en Chile, ej. '0.8 - 1.0 kg/ha', '1.5 - 2.0 L/ha', '50 - 100 cc/hL')",
  "carenciaDias": number,
  "reingresoHoras": number,
  "autorizadoKiwi": boolean,
  "estadoAutorizacionKiwi": "autorizado | no_autorizado | revisar_etiqueta | exento",
  "autorizadoKiwiDetalle": "string"
}

REGLAS CRÍTICAS ANTI-FALSOS-POSITIVOS (MUY ESTRICTAS):
1. Responde en español técnico agronómico. Si el texto no corresponde a un producto agrícola real o es demasiado ambiguo, devuelve "" en textos y -1 en carenciaDias/reingresoHoras (no inventes ni adivines).
2. En "estadoAutorizacionKiwi":
   - Usa "autorizado" (y "autorizadoKiwi": true) ÚNICAMENTE si confirmas explícitamente que la etiqueta oficial SAG vigente en Chile de ESTE producto comercial incluye el cultivo "Kiwi" (Actinidia deliciosa / chinensis) sin prohibición ni cancelación LMR.
   - Usa "no_autorizado" (y "autorizadoKiwi": false) si:
     a) Está prohibido o cancelado por el SAG en Chile (ej. clorpirifos, paraquat, carbendazima, metamidofos, carbofurano), O
     b) Tiene LMR rechazado/cancelado para kiwi de exportación (ej. mancozeb, iprodiona, clorotalonilo, tiametoxam, imidacloprid, nonilfenol), O
     c) La etiqueta SAG de este producto comercial solo autoriza otros cultivos (ej. manzano, vides, cerezo, hortalizas, cereales, praderas) y NO incluye kiwi. En "autorizadoKiwiDetalle" indica claramente para qué cultivos sí está autorizado o por qué no aplica en kiwi.
   - Usa "exento" (y "autorizadoKiwi": true) SOLO para fertilizantes minerales o enmiendas nutricionales puras sin plaguicidas restringidos. NUNCA marques coadyuvantes ni bioestimulantes como "exento" automáticamente (para ellos usa "revisar_etiqueta" o "no_autorizado" si contiene nonilfenol).
   - Usa "revisar_etiqueta" (y "autorizadoKiwi": false) si no existe certeza verificable de que el cultivo "Kiwi" figure en su etiqueta SAG vigente en Chile. NUNCA adivines "autorizado" por tratarse de frutales genéricos o productos orgánicos.
3. Para fertilizantes, coloca la fórmula N-P-K/nutrientes en "composicionFertilizante".
4. En "dosisSugerida", indica la dosis exacta de etiqueta recomendada para este producto en frutales/kiwi (no uses dosis genéricas por defecto).`;

  let rawText = '{}';
  try {
    rawText = await generateWithBackoff((client, model) =>
      client.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...fastThinkingForModel(model),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ingredienteActivo: { type: Type.STRING },
              composicionFertilizante: { type: Type.STRING },
              categoriaSugerida: { type: Type.STRING },
              fabricanteSugerido: { type: Type.STRING },
              dosisSugerida: { type: Type.STRING },
              carenciaDias: { type: Type.INTEGER },
              reingresoHoras: { type: Type.INTEGER },
              autorizadoKiwi: { type: Type.BOOLEAN },
              estadoAutorizacionKiwi: { type: Type.STRING },
              autorizadoKiwiDetalle: { type: Type.STRING },
            },
            required: [
              'ingredienteActivo',
              'composicionFertilizante',
              'categoriaSugerida',
              'fabricanteSugerido',
              'estadoAutorizacionKiwi',
              'autorizadoKiwi',
            ],
          },
        },
      })
    );
  } catch (err) {
    if (isPermissionOrKeyError(err) || isDailyQuotaExceededError(err)) {
      throw err;
    }
    if (Date.now() >= googleSearchCooldownUntilMs) {
      try {
        rawText = await generateWithBackoff((client, model) =>
          client.models.generateContent({
            model,
            contents: prompt,
            config: {
              tools: [{ googleSearch: {} }],
            },
          })
        );
      } catch (searchErr) {
        if (isQuotaOrRateLimitError(searchErr)) {
          googleSearchCooldownUntilMs = Date.now() + 30 * 60 * 1000;
        }
        throw err;
      }
    } else {
      throw err;
    }
  }

  let parsed: Partial<ServerIngredienteLookupResult> = {};
  try {
    parsed = extractJsonObject(rawText) as Partial<ServerIngredienteLookupResult>;
  } catch {
    parsed = {};
  }

  const carenciaNum = typeof parsed.carenciaDias === 'number' ? parsed.carenciaDias : -1;
  const reingresoNum = typeof parsed.reingresoHoras === 'number' ? parsed.reingresoHoras : -1;
  const validStates = ['autorizado', 'no_autorizado', 'revisar_etiqueta', 'exento'] as const;
  const estadoAuth = validStates.includes(parsed.estadoAutorizacionKiwi as any)
    ? (parsed.estadoAutorizacionKiwi as ServerIngredienteLookupResult['estadoAutorizacionKiwi'])
    : undefined;

  const isAuthBoolean =
    estadoAuth === 'autorizado' || estadoAuth === 'exento'
      ? true
      : estadoAuth === 'no_autorizado' || estadoAuth === 'revisar_etiqueta'
      ? false
      : typeof parsed.autorizadoKiwi === 'boolean'
      ? parsed.autorizadoKiwi
      : undefined;

  const result: ServerIngredienteLookupResult = {
    ingredienteActivo: String(parsed.ingredienteActivo || cleanIng || '').trim(),
    composicionFertilizante: parsed.composicionFertilizante
      ? String(parsed.composicionFertilizante).trim()
      : undefined,
    categoriaSugerida: parsed.categoriaSugerida
      ? String(parsed.categoriaSugerida).trim()
      : undefined,
    fabricanteSugerido: parsed.fabricanteSugerido
      ? String(parsed.fabricanteSugerido).trim()
      : undefined,
    dosisSugerida: parsed.dosisSugerida
      ? String(parsed.dosisSugerida).trim()
      : undefined,
    carenciaDias: Number.isFinite(carenciaNum) && carenciaNum >= 0 ? carenciaNum : undefined,
    reingresoHoras: Number.isFinite(reingresoNum) && reingresoNum >= 0 ? reingresoNum : undefined,
    autorizadoKiwi: isAuthBoolean,
    estadoAutorizacionKiwi: estadoAuth,
    autorizadoKiwiDetalle: parsed.autorizadoKiwiDetalle
      ? String(parsed.autorizadoKiwiDetalle).trim()
      : undefined,
  };

  if (result.ingredienteActivo || result.composicionFertilizante || result.estadoAutorizacionKiwi) {
    lookupCache.set(cacheKey, result);
  }

  return result;
}

export interface ServerQrResolveResult {
  identificado: boolean;
  nombreComercial?: string;
  numeroRegistroSAG?: string;
  ingredienteActivo?: string;
  composicionFertilizante?: string;
  categoriaSugerida?: string;
  fabricanteSugerido?: string;
  dosisRecomendadaHa?: string;
  unidadSugerida?: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
  cantidadSugerida?: number;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';
  autorizadoKiwiDetalle?: string;
  lote?: string;
  fechaElaboracion?: string;
  fechaVencimiento?: string;
  busy?: boolean;
}

const qrResolveCache = new Map<string, ServerQrResolveResult>();

function normalizeUnidadSugerida(raw?: string): ServerQrResolveResult['unidadSugerida'] | undefined {
  if (!raw) return undefined;
  const low = raw.trim().toLowerCase();
  if (low === 'kg' || low.includes('kilo')) return 'Kg';
  if (low === 'l' || low === 'lt' || low === 'lts' || low.includes('litro')) return 'Litros';
  if (low === 'cc') return 'cc';
  if (low === 'ml' || low.includes('mililitro')) return 'ml';
  if (low === 'g' || low === 'gr' || low.includes('gramo')) return 'gramos';
  return undefined;
}

function cleanNombreComercialCandidate(raw: unknown): string {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (
    low === 'desconocido' ||
    low === 'no identificado' ||
    low === 'sin nombre' ||
    low === 'n/a' ||
    low === 'na' ||
    low === 'none' ||
    low === 'null'
  ) {
    return '';
  }
  return s;
}

const QR_RESOLVE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    identificado: { type: Type.BOOLEAN },
    nombreComercial: { type: Type.STRING },
    numeroRegistroSAG: { type: Type.STRING },
    ingredienteActivo: { type: Type.STRING },
    composicionFertilizante: { type: Type.STRING },
    categoriaSugerida: { type: Type.STRING },
    fabricanteSugerido: { type: Type.STRING },
    dosisRecomendadaHa: { type: Type.STRING },
    unidadSugerida: { type: Type.STRING },
    cantidadSugerida: { type: Type.NUMBER },
    carenciaDias: { type: Type.INTEGER },
    reingresoHoras: { type: Type.INTEGER },
    autorizadoKiwi: { type: Type.BOOLEAN },
    estadoAutorizacionKiwi: { type: Type.STRING },
    autorizadoKiwiDetalle: { type: Type.STRING },
    lote: { type: Type.STRING },
    fechaElaboracion: { type: Type.STRING },
    fechaVencimiento: { type: Type.STRING },
  },
  required: [
    'identificado',
    'nombreComercial',
    'ingredienteActivo',
    'composicionFertilizante',
    'categoriaSugerida',
    'fabricanteSugerido',
    'unidadSugerida',
    'cantidadSugerida',
  ],
};

function parseQrOrPhotoPayload(rawResponse: string): ServerQrResolveResult {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = extractJsonObject(rawResponse);
  } catch {
    parsed = {};
  }

  const nombre = cleanNombreComercialCandidate(parsed.nombreComercial);
  const validStates = ['autorizado', 'no_autorizado', 'revisar_etiqueta', 'exento'] as const;
  const estadoAuth = validStates.includes(parsed.estadoAutorizacionKiwi as any)
    ? (parsed.estadoAutorizacionKiwi as ServerQrResolveResult['estadoAutorizacionKiwi'])
    : undefined;
  const carenciaNum =
    typeof parsed.carenciaDias === 'number'
      ? parsed.carenciaDias
      : Number(parsed.carenciaDias ?? -1);
  const reingresoNum =
    typeof parsed.reingresoHoras === 'number'
      ? parsed.reingresoHoras
      : Number(parsed.reingresoHoras ?? -1);
  const cantNum =
    typeof parsed.cantidadSugerida === 'number'
      ? parsed.cantidadSugerida
      : Number(parsed.cantidadSugerida ?? NaN);

  const identificado = Boolean(
    nombre.length >= 2 && (parsed.identificado === true || parsed.identificado === undefined)
  );

  return {
    identificado,
    nombreComercial: identificado ? nombre : undefined,
    numeroRegistroSAG:
      identificado && parsed.numeroRegistroSAG
        ? String(parsed.numeroRegistroSAG).trim()
        : undefined,
    ingredienteActivo:
      identificado && parsed.ingredienteActivo
        ? String(parsed.ingredienteActivo).trim()
        : undefined,
    composicionFertilizante:
      identificado && parsed.composicionFertilizante
        ? String(parsed.composicionFertilizante).trim()
        : undefined,
    categoriaSugerida:
      identificado && parsed.categoriaSugerida
        ? String(parsed.categoriaSugerida).trim()
        : undefined,
    fabricanteSugerido:
      identificado && parsed.fabricanteSugerido
        ? String(parsed.fabricanteSugerido).trim()
        : undefined,
    dosisRecomendadaHa:
      identificado && parsed.dosisRecomendadaHa
        ? String(parsed.dosisRecomendadaHa).trim()
        : undefined,
    unidadSugerida: identificado
      ? normalizeUnidadSugerida(
          typeof parsed.unidadSugerida === 'string' ? parsed.unidadSugerida : undefined
        )
      : undefined,
    cantidadSugerida:
      identificado && Number.isFinite(cantNum) && cantNum > 0 ? cantNum : undefined,
    carenciaDias: Number.isFinite(carenciaNum) && carenciaNum >= 0 ? carenciaNum : undefined,
    reingresoHoras: Number.isFinite(reingresoNum) && reingresoNum >= 0 ? reingresoNum : undefined,
    autorizadoKiwi:
      estadoAuth === 'autorizado' || estadoAuth === 'exento'
        ? true
        : estadoAuth === 'no_autorizado' || estadoAuth === 'revisar_etiqueta'
        ? false
        : typeof parsed.autorizadoKiwi === 'boolean'
        ? parsed.autorizadoKiwi
        : undefined,
    estadoAutorizacionKiwi: estadoAuth,
    autorizadoKiwiDetalle: parsed.autorizadoKiwiDetalle
      ? String(parsed.autorizadoKiwiDetalle).trim()
      : undefined,
    lote: parsed.lote ? String(parsed.lote).trim() : undefined,
    fechaElaboracion: parsed.fechaElaboracion
      ? String(parsed.fechaElaboracion).trim()
      : undefined,
    fechaVencimiento: parsed.fechaVencimiento
      ? String(parsed.fechaVencimiento).trim()
      : undefined,
  };
}

export async function resolveQrAgroWithGemini(params: {
  rawText: string;
  formatHint?: string;
  url?: string;
  gtin?: string;
  numeroRegistroSAG?: string;
  nombreHint?: string;
  pageTitle?: string;
  pageSnippet?: string;
}): Promise<ServerQrResolveResult> {
  const cleanRaw = params.rawText.trim();
  const cacheKey = `qr_v2::${cleanRaw.toLowerCase()}::${(params.gtin || '').toLowerCase()}::${(params.pageTitle || '').toLowerCase()}`;
  const cached = qrResolveCache.get(cacheKey);
  if (cached && cached.identificado) return cached;

  if (!getConfiguredApiKey()) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const contextLines = [
    `Contenido bruto decodificado: "${cleanRaw}"`,
    params.formatHint ? `Formato de código detectado: ${params.formatHint}` : '',
    params.gtin ? `GTIN / EAN / Código numérico extraído: ${params.gtin}` : '',
    params.numeroRegistroSAG ? `Posible N° Registro SAG detectado: ${params.numeroRegistroSAG}` : '',
    params.url ? `URL contenida en el QR: ${params.url}` : '',
    params.nombreHint ? `Texto/nombre candidato: ${params.nombreHint}` : '',
    params.pageTitle ? `Título de la página web destino: ${params.pageTitle}` : '',
    params.pageSnippet ? `Extracto de la página destino: ${params.pageSnippet.slice(0, 1200)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `Eres un ingeniero agrónomo experto en insumos agrícolas, fitosanitarios, fertilizantes, códigos EAN/GTIN/GS1, etiquetas SAG de Chile (sag.gob.cl) y distribuidores chilenos (Anasac, Bayer, Syngenta, BASF, Copeval, Martínez y Valdivieso, Tattersall, Corteva, FMC, UPL, Adama, Agroconn, SQM, Yara, Compo Expert).

Se escaneó un código QR o código de barras de un envase que llegó a la bodega de un huerto en Chile:
${contextLines}

Tu tarea es identificar qué producto agrícola comercial corresponde a ese código/URL/texto/página web y devolver ÚNICAMENTE un objeto JSON válido con esta estructura:
{
  "identificado": boolean,
  "nombreComercial": "string",
  "numeroRegistroSAG": "string",
  "ingredienteActivo": "string",
  "composicionFertilizante": "string",
  "categoriaSugerida": "herbicida | fungicida | acaricida | insecticida | coadyuvante | bactericida | bioestimulante | fitorregulador | fungicida_bactericida | elicitor_psa | enmienda | fertilizante | desinfectante | protector_poda | otro_kiwi | ''",
  "fabricanteSugerido": "string",
  "dosisRecomendadaHa": "string",
  "unidadSugerida": "Kg | Litros | cc | ml | gramos | ''",
  "cantidadSugerida": number,
  "carenciaDias": number,
  "reingresoHoras": number,
  "autorizadoKiwi": boolean,
  "estadoAutorizacionKiwi": "autorizado | no_autorizado | revisar_etiqueta | exento",
  "autorizadoKiwiDetalle": "string",
  "lote": "string",
  "fechaElaboracion": "YYYY-MM-DD o YYYY-MM o ''",
  "fechaVencimiento": "YYYY-MM-DD o YYYY-MM o ''"
}

REGLAS ESTRICTAS:
1. Si el código contiene una URL, título de página, extracto web, nombre comercial o N° SAG (por ejemplo "switch-625-wg" o título de ficha técnica), extrae el producto comercial exacto y completa su ingrediente activo / composición N-P-K, fabricante, categoría y dosis típica en frutales.
2. Si es un EAN/GTIN numérico puro o un código GS1, busca o verifica si corresponde con certeza a un insumo agrícola conocido. Si es un número interno/opaco sin ninguna referencia verificable ni página web asociada, NO inventes un nombre: devuelve "identificado": false y "nombreComercial": "".
3. En "cantidadSugerida" indica el volumen o peso del envase si se conoce (ej. 1, 5, 0.5, 250) y en "unidadSugerida" elige exactamente una de: "Kg", "Litros", "cc", "ml", "gramos". Si no conoces el formato del envase, usa 1.
4. En "estadoAutorizacionKiwi", usa "autorizado" solo si el cultivo Kiwi está en su etiqueta SAG en Chile, "exento" solo para fertilizantes/enmiendas minerales puras, "no_autorizado" si está prohibido o excluido por LMR de kiwi, o "revisar_etiqueta" si falta confirmación.`;

  let rawResponse = '';

  // 1. Resolución directa rápida con fallback entre modelos Gemini
  try {
    rawResponse = await generateWithBackoff((client, model) =>
      client.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...fastThinkingForModel(model),
          responseMimeType: 'application/json',
          responseSchema: QR_RESOLVE_RESPONSE_SCHEMA,
        },
      })
    );
  } catch (err) {
    if (isQuotaOrRateLimitError(err)) {
      throw err;
    }
    if (isTransientModelBusyError(err)) {
      return { identificado: false, busy: true };
    }
    throw err;
  }

  let resObj = parseQrOrPhotoPayload(rawResponse);

  // 2. Solo si no se pudo identificar (ej. GTIN numérico opaco) y search no está en cooldown, intentar Google Search
  if (!resObj.identificado && Date.now() >= googleSearchCooldownUntilMs) {
    try {
      const groundedText = await generateWithBackoff((client, model) =>
        client.models.generateContent({
          model,
          contents: prompt,
          config: { tools: [{ googleSearch: {} }] },
        })
      );
      if (groundedText) {
        const groundedObj = parseQrOrPhotoPayload(groundedText);
        if (groundedObj.identificado && groundedObj.nombreComercial) {
          resObj = groundedObj;
        }
      }
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        googleSearchCooldownUntilMs = Date.now() + 30 * 60 * 1000;
      }
    }
  }

  if (resObj.identificado && resObj.nombreComercial) {
    qrResolveCache.set(cacheKey, resObj);
  }
  return resObj;
}

export async function identificarProductoPorFotoWithGemini(params: {
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}): Promise<ServerQrResolveResult> {
  if (!getConfiguredApiKey()) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const prompt = `Eres un ingeniero agrónomo especialista en insumos agrícolas, fitosanitarios, desinfectantes de herramientas/campo (ej. Amonio Cuaternario, Hipoclorito, Ácido Peracético, Kilol), fertilizantes, bioestimulantes, enmiendas y etiquetas oficiales del SAG en Chile.

Analiza cuidadosamente esta fotografía de un envase, botella, bidón, caja, saco o etiqueta de un insumo agrícola o desinfectante de huerto.
Lee todo el texto visible (marca comercial principal, nombre químico/genérico del envase como "Amonio Cuaternario" o "Urea", formulación como WG/WP/SC/EC/SL, concentración, ingrediente activo o fórmula N-P-K, N° de registro SAG, fabricante/titular, contenido neto en Kg/Litros/cc/ml/gramos, número de lote, fecha de fabricación/elaboración y fecha de vencimiento si aparecen).

IMPORTANTE:
- Aunque en la cara fotografiada solo aparezca el nombre comercial/genérico o esté sin marca de fantasía (ej. "Amonio Cuaternario 5ta Generación Desinfectante", "Azufre", "Urea"), IDENTIFICA el producto y completa tu conocimiento agronómico verificado (ingrediente activo o fórmula N-P-K, categoría, fabricante si aparece, dosis referencial y estado de autorización para Kiwi en Chile).
- La etiqueta puede estar sobre una botella cilíndrica, levemente inclinada o con brillo plástico: reconstruye y lee con precisión las letras principales del envase.
- Si aparecen fechas como FAB / ELAB / MFG / PROD y VENC / EXP / CAD, extráelas en "fechaElaboracion" y "fechaVencimiento" en formato YYYY-MM-DD o YYYY-MM.

Devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "identificado": boolean,
  "nombreComercial": "string",
  "numeroRegistroSAG": "string",
  "ingredienteActivo": "string",
  "composicionFertilizante": "string",
  "categoriaSugerida": "herbicida | fungicida | acaricida | insecticida | coadyuvante | bactericida | bioestimulante | fitorregulador | fungicida_bactericida | elicitor_psa | enmienda | fertilizante | desinfectante | protector_poda | otro_kiwi | ''",
  "fabricanteSugerido": "string",
  "dosisRecomendadaHa": "string",
  "unidadSugerida": "Kg | Litros | cc | ml | gramos | ''",
  "cantidadSugerida": number,
  "carenciaDias": number,
  "reingresoHoras": number,
  "autorizadoKiwi": boolean,
  "estadoAutorizacionKiwi": "autorizado | no_autorizado | revisar_etiqueta | exento",
  "autorizadoKiwiDetalle": "string",
  "lote": "string",
  "fechaElaboracion": "YYYY-MM-DD o YYYY-MM o ''",
  "fechaVencimiento": "YYYY-MM-DD o YYYY-MM o ''"
}

REGLAS:
1. Usa "identificado": true siempre que en la foto se distinga un producto agrícola, fertilizante, fitosanitario, bioestimulante o envase con marca/nombre comercial legible. Solo usa "identificado": false si la foto no muestra un producto ni texto legible.
2. En "cantidadSugerida" coloca el contenido neto del envase visible (ej. 1, 5, 10, 20, 250, 500) y en "unidadSugerida" elige exactamente una de: "Kg", "Litros", "cc", "ml", "gramos". Si el contenido neto no es visible en esta cara, usa 1.
3. Si aparece N° Registro SAG (ej. "2357", "SAG 1842"), devuélvelo como "SAG XXXX".
4. Si la categoría es "fertilizante", coloca su fórmula N-P-K / nutrientes en "composicionFertilizante".
5. En "estadoAutorizacionKiwi", usa "autorizado" solo si confirmas etiqueta SAG vigente para Kiwi en Chile, "exento" solo para fertilizantes/enmiendas minerales puras, "no_autorizado" si está prohibido/excluido por LMR de kiwi, o "revisar_etiqueta" si falta confirmación.`;

  const imagePart = {
    inlineData: {
      mimeType: params.mimeType,
      data: params.base64Data,
    },
  };
  const textPart = { text: prompt };

  let rawResponse = '{}';
  try {
    rawResponse = await generateWithBackoff((client, model) =>
      client.models.generateContent({
        model,
        contents: { parts: [imagePart, textPart] },
        config: {
          ...fastThinkingForModel(model),
          responseMimeType: 'application/json',
          responseSchema: QR_RESOLVE_RESPONSE_SCHEMA,
        },
      })
    );
  } catch (err) {
    // Si falla el esquema estructurado por formato de respuesta (no por saturación, cuota ni permisos), intentar sin responseSchema
    if (
      !isTransientModelBusyError(err) &&
      !isQuotaOrRateLimitError(err) &&
      !isPermissionOrKeyError(err)
    ) {
      rawResponse = await generateWithBackoff((client, model) =>
        client.models.generateContent({
          model,
          contents: { parts: [imagePart, textPart] },
          config: fastThinkingForModel(model),
        })
      );
    } else {
      throw err;
    }
  }

  return parseQrOrPhotoPayload(rawResponse);
}
