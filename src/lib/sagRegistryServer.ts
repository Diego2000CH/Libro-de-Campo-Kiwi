import fs from 'fs';
import os from 'os';
import path from 'path';
import * as XLSX from 'xlsx';

export type EstadoAutorizacionKiwi = 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';

export interface SagProductoOficial {
  registroSag: string;
  numeroRegistroFormateado: string;
  nombreComercial: string;
  titular: string;
  sustanciasActivas: string;
  concentracion: string;
  ingredienteActivoFormateado: string;
  anioPrimeraAutorizacion?: number;
  anioVencimiento?: number;
  esOrganico: boolean;
  categoriaSugerida?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
}

export interface SagRegistryStatus {
  loaded: boolean;
  loading: boolean;
  totalProductos: number;
  sourceUrl: string;
  archivoSag: string;
  syncedAtIso: string | null;
  fromCache: boolean;
  lastError: string | null;
}

const SAG_PORTAL_URL =
  'https://www.sag.gob.cl/ambitos-de-accion/listado-de-plaguicidas-autorizados-prohibidos-restringidos-y-cancelados-etiquetas-y-hds';
const CACHE_FILE = path.join(os.tmpdir(), 'cuaderno-campo-sag-vigentes-v1.json');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

interface CachedSagData {
  sourceUrl: string;
  archivoSag: string;
  syncedAtIso: string;
  productos: SagProductoOficial[];
}

interface NormalizedSagEntry {
  raw: SagProductoOficial;
  normNombre: string;
  strippedNombre: string;
  normRegistro: string;
  normSustancias: string;
}

let memoryEntries: NormalizedSagEntry[] = [];
let currentStatus: SagRegistryStatus = {
  loaded: false,
  loading: false,
  totalProductos: 0,
  sourceUrl: SAG_PORTAL_URL,
  archivoSag: '',
  syncedAtIso: null,
  fromCache: false,
  lastError: null,
};
let inFlightSync: Promise<SagRegistryStatus> | null = null;
let initializedFromDisk = false;

function normalizeText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_/.,()+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripFormulationTokens(normalized: string): string {
  return normalized
    .replace(/\b(\d+(?:\.\d+)?%?)\b/g, ' ')
    .replace(
      /\b(wg|wp|sc|sl|ec|ew|od|sp|df|sg|cs|me|fs|gr|l|kg|ml|g|plus|ultra|pro|max|extra|forte|super|gold|com|aso|opti)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function titleCaseSubstancePart(part: string): string {
  const trimmed = part.trim();
  if (!trimmed) return '';

  // Mantener nombres científicos latinos o fórmulas mixtas si ya mezclan mayúsculas y minúsculas
  if (/[a-z]/.test(trimmed) && /[A-Z]/.test(trimmed)) {
    return trimmed;
  }

  const lowerWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'o', 'en', 'con', 'var.', 'cepa', 'ssp.']);
  return trimmed
    .split(/\s+/)
    .map((word, idx) => {
      const wLower = word.toLowerCase();
      if (idx > 0 && lowerWords.has(wLower)) return wLower;
      if (/^(ga3|ga4|cppu|edta|eddha|npk|uv)$/i.test(word)) return word.toUpperCase();
      if (/^[a-z]-/i.test(word)) {
        return word.charAt(0).toLowerCase() + '-' + word.slice(2, 3).toUpperCase() + word.slice(3).toLowerCase();
      }
      return wLower.charAt(0).toUpperCase() + wLower.slice(1);
    })
    .join(' ');
}

function formatIngredienteActivo(sustanciasRaw: string, concentracionRaw: string): string {
  const subs = sustanciasRaw
    .split('/')
    .map(titleCaseSubstancePart)
    .filter(Boolean);
  const subsFormatted = subs.length > 0 ? subs.join(' + ') : sustanciasRaw.trim();
  const concClean = concentracionRaw.replace(/\s+/g, ' ').trim();

  if (!subsFormatted) return concClean;
  if (!concClean) return subsFormatted;
  return `${subsFormatted} (${concClean})`;
}

function formatTitular(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const suffixes: Record<string, string> = {
    's.a.': 'S.A.',
    'ltda.': 'Ltda.',
    ltda: 'Ltda.',
    spa: 'SpA',
    'sp.a.': 'SpA',
    's.p.a.': 'SpA',
    ag: 'AG',
    chile: 'Chile',
  };
  return clean
    .split(/\s+/)
    .map((w) => {
      const lw = w.toLowerCase();
      if (suffixes[lw]) return suffixes[lw];
      if (['de', 'del', 'y', 'e'].includes(lw)) return lw;
      if (/^(upl|fmc|basf|ap)$/i.test(w)) return w.toUpperCase();
      return lw.charAt(0).toUpperCase() + lw.slice(1);
    })
    .join(' ');
}

function inferCategoriaFromSag(registroSag: string, sustanciasRaw: string): string | undefined {
  const normSub = normalizeText(sustanciasRaw);
  if (
    normSub.includes('acibenzolar') ||
    normSub.includes('laminarina') ||
    normSub.includes('quitosano') ||
    normSub.includes('fosfito')
  ) {
    return 'elicitor_psa';
  }
  if (normSub.includes('cobre') || normSub.includes('cuproso') || normSub.includes('kasugamicina') || normSub.includes('estreptomicina') || normSub.includes('oxitetraciclina')) {
    return normSub.includes('kasugamicina') || normSub.includes('estreptomicina') || normSub.includes('oxitetraciclina')
      ? 'bactericida'
      : 'fungicida_bactericida';
  }
  if (
    normSub.includes('abamectina') ||
    normSub.includes('espirodiclofeno') ||
    normSub.includes('spirodiclofen') ||
    normSub.includes('etoxazol') ||
    normSub.includes('fenpiroximato') ||
    normSub.includes('spiromesifen') ||
    normSub.includes('bifenazato') ||
    normSub.includes('hexitiazox')
  ) {
    return 'acaricida';
  }

  const digits = registroSag.replace(/\D/g, '');
  if (digits.startsWith('1')) return 'insecticida';
  if (digits.startsWith('2')) return 'fungicida';
  if (digits.startsWith('3')) return 'herbicida';
  if (digits.startsWith('4')) return 'fitorregulador';
  return undefined;
}

const SAG_CARENCIA_RULES: Array<{
  keywords: string[];
  carenciaDias: number;
  reingresoHoras: number;
}> = [
  { keywords: ['ciprodinilo', 'fludioxonilo', 'fluopyram', 'pirimetanil', 'pyrimethanil', 'boscalid', 'piraclostrobin', 'trifloxistrobin', 'fenpirazamina', 'isofetamida', 'pidiflumetofen', 'iprodiona'], carenciaDias: 7, reingresoHoras: 12 },
  { keywords: ['fenhexamid', 'fenhexamida'], carenciaDias: 3, reingresoHoras: 12 },
  { keywords: ['captan', 'clorotalonil'], carenciaDias: 14, reingresoHoras: 48 },
  { keywords: ['ziram'], carenciaDias: 21, reingresoHoras: 48 },
  { keywords: ['mancozeb', 'metiram', 'metalaxil', 'propineb'], carenciaDias: 21, reingresoHoras: 24 },
  { keywords: ['difenoconazol', 'tebuconazol', 'penconazol', 'miclobutanil', 'kresoxim', 'azoxistrobin', 'fosetil', 'thiram', 'tiram', 'carbendazim'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['sulfato de cobre'], carenciaDias: 7, reingresoHoras: 24 },
  { keywords: ['oxicloruro de cobre', 'hidroxido de cobre', 'oxido cuproso', 'cuprocalcico', 'cobre'], carenciaDias: 14, reingresoHoras: 24 },
  { keywords: ['kasugamicina'], carenciaDias: 21, reingresoHoras: 12 },
  { keywords: ['oxitetraciclina', 'estreptomicina'], carenciaDias: 30, reingresoHoras: 12 },
  { keywords: ['acibenzolar'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['bacillus', 'trichoderma', 'aureobasidium', 'pythium', 'melaleuca', 'laminarina', 'quitosano', 'extracto'], carenciaDias: 0, reingresoHoras: 4 },
  { keywords: ['azufre'], carenciaDias: 0, reingresoHoras: 24 },
  { keywords: ['abamectina', 'espirodiclofeno', 'spirodiclofen', 'spiromesifen', 'espiromesifeno', 'etoxazol', 'fenpiroximato', 'spirotetramat', 'espirotetramat', 'acetamiprid', 'tiacloprid', 'buprofezin', 'piriproxifeno', 'deltametrina'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['clorantraniliprol', 'spinetoram', 'spinosad', 'flupyradifurona'], carenciaDias: 7, reingresoHoras: 4 },
  { keywords: ['imidacloprid', 'tiametoxam', 'thiamethoxam'], carenciaDias: 21, reingresoHoras: 12 },
  { keywords: ['lambda cihalotrina', 'lambdacihalotrina', 'clorpirifos'], carenciaDias: 21, reingresoHoras: 24 },
  { keywords: ['emamectina'], carenciaDias: 7, reingresoHoras: 12 },
  { keywords: ['aceite mineral', 'aceite parafinico'], carenciaDias: 1, reingresoHoras: 12 },
  { keywords: ['glifosato', 'glufosinato', 'carfentrazone'], carenciaDias: 7, reingresoHoras: 12 },
  { keywords: ['paraquat', 'cletodim'], carenciaDias: 14, reingresoHoras: 24 },
  { keywords: ['oxifluorfen', 'oxyfluorfen', 'pendimetalina'], carenciaDias: 14, reingresoHoras: 24 },
  { keywords: ['indaziflam', 'flumioxazin', 'haloxifop', 'saflufenacil'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['simazina', 'diuron'], carenciaDias: 30, reingresoHoras: 12 },
  { keywords: ['mcpa', '2 4 d'], carenciaDias: 14, reingresoHoras: 48 },
  { keywords: ['cianamida'], carenciaDias: 90, reingresoHoras: 48 },
  { keywords: ['forclorfenuron', 'giberelico', 'giberelinas'], carenciaDias: 0, reingresoHoras: 4 },
  { keywords: ['etefon'], carenciaDias: 7, reingresoHoras: 48 },
];

function inferCarenciaReingresoChile(
  sustanciasRaw: string,
  esOrganico: boolean
): { carenciaDias?: number; reingresoHoras?: number } {
  const norm = normalizeText(sustanciasRaw);
  if (norm) {
    for (const rule of SAG_CARENCIA_RULES) {
      if (rule.keywords.some((kw) => norm.includes(kw))) {
        return { carenciaDias: rule.carenciaDias, reingresoHoras: rule.reingresoHoras };
      }
    }
  }
  if (esOrganico) {
    return { carenciaDias: 0, reingresoHoras: 4 };
  }
  return {};
}

const KIWI_PROHIBIDOS_O_CANCELADOS_SAG: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: ['clorpirifos', 'chlorpyrifos', 'lorsban', 'pyrinex', 'troya'],
    detalle: 'Prohibido por SAG Chile (Res. Ex. 4149) y sin LMR para exportación de kiwi.',
  },
  {
    keywords: ['carbendazim', 'benomilo', 'benomyl', 'bavistin'],
    detalle: 'Uso cancelado/restringido SAG y rechazado en LMR de kiwi de exportación.',
  },
  {
    keywords: ['metamidofos', 'monocrotofos', 'endosulfan', 'azinfos', 'carbofurano', 'aldicarb', 'lindano'],
    detalle: 'Plaguicida prohibido/cancelado en Chile por SAG.',
  },
  {
    keywords: ['2 4 d', '2,4-d', 'mcpa', 'picloram', 'dicamba', 'triclopyr', 'diuron', 'simazina'],
    detalle: 'Herbicida hormonal o residual de alto riesgo fitotóxico en huerto de kiwi.',
  },
];

const KIWI_AUTORIZADO_SUSTANCIAS: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: [
      'ciprodinil',
      'ciprodinilo',
      'fludioxonil',
      'fludioxonilo',
      'fluopyram',
      'pirimetanil',
      'pyrimethanil',
      'fenhexamid',
      'fenhexamida',
      'captan',
      'iprodiona',
      'iprodione',
      'boscalid',
      'piraclostrobin',
      'pyraclostrobin',
      'pidiflumetofen',
      'isofetamida',
      'fenpirazamina',
      'azir',
      'ziram',
      'fosetil',
      'fosfito',
      'mancozeb',
    ],
    detalle: 'Fungicida registrado y de uso habitual en programa sanitario de Kiwi en Chile.',
  },
  {
    keywords: [
      'oxicloruro de cobre',
      'oxido cuproso',
      'hidroxido de cobre',
      'sulfato de cobre',
      'cobre',
      'kasugamicina',
      'acibenzolar',
      'laminarina',
      'quitosano',
      'bacillus',
      'aureobasidium',
      'trichoderma',
      'melaleuca',
      'azufre',
    ],
    detalle: 'Autorizado en Kiwi Chile (manejo preventivo Psa, bacteriosis o botritis).',
  },
  {
    keywords: [
      'cianamida',
      'forclorfenuron',
      'giberelico',
      'giberelinas',
      '6 benciladenina',
      'benciladenina',
    ],
    detalle: 'Fitorregulador autorizado en Kiwi Chile (brotación / calibre según estado fenológico).',
  },
  {
    keywords: [
      'espirodiclofeno',
      'spirodiclofen',
      'espiromesifeno',
      'spiromesifen',
      'abamectina',
      'etoxazol',
      'espirotetramat',
      'spirotetramat',
      'acetamiprid',
      'tiametoxam',
      'thiamethoxam',
      'clorantraniliprol',
      'spinetoram',
      'spinosad',
      'buprofezin',
      'piriproxifen',
      'piriproxifeno',
      'aceite mineral',
      'aceite parafinico',
      'azadiractina',
      'bifenazato',
      'hexitiazox',
      'fenpiroximato',
    ],
    detalle: 'Insecticida/acaricida con uso autorizado en Kiwi Chile (Brevipalpus, escamas, eulias o chanchito blanco).',
  },
  {
    keywords: [
      'glifosato',
      'glufosinato',
      'oxifluorfen',
      'oxyfluorfen',
      'indaziflam',
      'flumioxazin',
      'cletodim',
      'haloxifop',
      'carfentrazone',
      'pendimetalina',
      'saflufenacil',
    ],
    detalle: 'Herbicida autorizado bajo hilera en huertos frutales/kiwi (evitar contacto foliar).',
  },
];

export function inferAutorizacionKiwiChile(
  sustanciasRaw: string,
  nombreComercial: string,
  esOrganico: boolean,
  categoriaSugerida?: string
): {
  autorizadoKiwi: boolean;
  estadoAutorizacionKiwi: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle: string;
} {
  const norm = normalizeText(`${sustanciasRaw} ${nombreComercial}`);

  for (const prohibido of KIWI_PROHIBIDOS_O_CANCELADOS_SAG) {
    if (prohibido.keywords.some((kw) => norm.includes(normalizeText(kw)))) {
      return {
        autorizadoKiwi: false,
        estadoAutorizacionKiwi: 'no_autorizado',
        autorizadoKiwiDetalle: prohibido.detalle,
      };
    }
  }

  if (norm.includes('paraquat')) {
    return {
      autorizadoKiwi: false,
      estadoAutorizacionKiwi: 'revisar_etiqueta',
      autorizadoKiwiDetalle: 'Paraquat con restricción/cancelación progresiva SAG; verificar vigencia y alternativa.',
    };
  }

  if (
    categoriaSugerida === 'fertilizante' ||
    categoriaSugerida === 'enmienda' ||
    categoriaSugerida === 'coadyuvante' ||
    categoriaSugerida === 'bioestimulante'
  ) {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'exento',
      autorizadoKiwiDetalle: 'Nutrición, bioestimulante o coadyuvante apto para programa de Kiwi.',
    };
  }

  for (const autorizado of KIWI_AUTORIZADO_SUSTANCIAS) {
    if (autorizado.keywords.some((kw) => norm.includes(normalizeText(kw)))) {
      return {
        autorizadoKiwi: true,
        estadoAutorizacionKiwi: 'autorizado',
        autorizadoKiwiDetalle: autorizado.detalle,
      };
    }
  }

  if (esOrganico) {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'autorizado',
      autorizadoKiwiDetalle: 'Insumo biológico/orgánico con registro SAG vigente apto en Kiwi.',
    };
  }

  return {
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle: 'Verificar en etiqueta oficial SAG y LMR de exportadora si incluye cultivo Kiwi.',
  };
}

function enrichSagProducto(p: SagProductoOficial): SagProductoOficial {
  const ref =
    typeof p.carenciaDias === 'number' && typeof p.reingresoHoras === 'number'
      ? { carenciaDias: p.carenciaDias, reingresoHoras: p.reingresoHoras }
      : inferCarenciaReingresoChile(p.sustanciasActivas, p.esOrganico);
  const kiwiInfo =
    typeof p.autorizadoKiwi === 'boolean' && p.estadoAutorizacionKiwi
      ? {
          autorizadoKiwi: p.autorizadoKiwi,
          estadoAutorizacionKiwi: p.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: p.autorizadoKiwiDetalle,
        }
      : inferAutorizacionKiwiChile(
          p.sustanciasActivas,
          p.nombreComercial,
          p.esOrganico,
          p.categoriaSugerida
        );

  return {
    ...p,
    carenciaDias: p.carenciaDias ?? ref.carenciaDias,
    reingresoHoras: p.reingresoHoras ?? ref.reingresoHoras,
    autorizadoKiwi: kiwiInfo.autorizadoKiwi,
    estadoAutorizacionKiwi: kiwiInfo.estadoAutorizacionKiwi,
    autorizadoKiwiDetalle: kiwiInfo.autorizadoKiwiDetalle,
  };
}

function buildNormalizedEntries(productos: SagProductoOficial[]): NormalizedSagEntry[] {
  return productos.map((rawItem) => {
    const p = enrichSagProducto(rawItem);
    return {
      raw: p,
      normNombre: normalizeText(p.nombreComercial),
      strippedNombre: stripFormulationTokens(normalizeText(p.nombreComercial)),
      normRegistro: normalizeText(p.registroSag),
      normSustancias: normalizeText(`${p.sustanciasActivas} ${p.titular}`),
    };
  });
}

function loadDiskCacheIfFresh(): boolean {
  if (initializedFromDisk) return memoryEntries.length > 0;
  initializedFromDisk = true;
  try {
    if (!fs.existsSync(CACHE_FILE)) return false;
    const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as CachedSagData;
    if (!Array.isArray(parsed?.productos) || parsed.productos.length === 0) return false;

    memoryEntries = buildNormalizedEntries(parsed.productos);
    currentStatus = {
      loaded: true,
      loading: false,
      totalProductos: parsed.productos.length,
      sourceUrl: parsed.sourceUrl || SAG_PORTAL_URL,
      archivoSag: parsed.archivoSag || '',
      syncedAtIso: parsed.syncedAtIso || null,
      fromCache: true,
      lastError: null,
    };

    const age = parsed.syncedAtIso ? Date.now() - Date.parse(parsed.syncedAtIso) : Infinity;
    return Number.isFinite(age) && age < CACHE_TTL_MS;
  } catch {
    return false;
  }
}

export async function syncSagRegistry(force = false): Promise<SagRegistryStatus> {
  const freshDisk = loadDiskCacheIfFresh();
  if (!force && freshDisk && memoryEntries.length > 0) {
    return currentStatus;
  }

  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = (async () => {
    currentStatus = { ...currentStatus, loading: true, lastError: null };
    try {
      const portalRes = await fetch(SAG_PORTAL_URL, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AgroCatalogSync/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!portalRes.ok) {
        throw new Error(`No se pudo conectar al portal SAG (HTTP ${portalRes.status})`);
      }

      const html = await portalRes.text();
      const excelLinks = [
        ...html.matchAll(/href="([^"]*\.(?:xlsx?|csv)[^"]*)"/gi),
      ].map((m) => m[1]);

      const chosenLink =
        excelLinks.find(
          (l) => l.toLowerCase().includes('plaguicidas') && l.toLowerCase().includes('vigentes')
        ) || excelLinks[0];

      if (!chosenLink) {
        throw new Error('No se encontró el enlace a la planilla vigente en la página oficial del SAG.');
      }

      const fileUrl = new URL(chosenLink, SAG_PORTAL_URL).toString();
      const archivoSag = decodeURIComponent(path.basename(new URL(fileUrl).pathname));

      const excelRes = await fetch(fileUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AgroCatalogSync/1.0)',
        },
      });
      if (!excelRes.ok) {
        throw new Error(`Error descargando planilla SAG (HTTP ${excelRes.status})`);
      }

      const buf = Buffer.from(await excelRes.arrayBuffer());
      const wb = XLSX.read(buf, { type: 'buffer' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        throw new Error('La planilla oficial del SAG no contiene hojas legibles.');
      }

      const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], {
        header: 1,
        defval: '',
      });

      const headerIdx = rows.findIndex((r) =>
        r.some((c) => normalizeText(String(c)).includes('nombre comercial'))
      );
      const startRow = headerIdx >= 0 ? headerIdx + 1 : 1;

      const headerRow = (headerIdx >= 0 ? rows[headerIdx] : rows[0] || []).map((c) =>
        normalizeText(String(c))
      );
      const colReg = Math.max(0, headerRow.findIndex((h) => h.includes('sag') || h.includes('nº')));
      const colNom = Math.max(1, headerRow.findIndex((h) => h.includes('nombre comercial')));
      const colTit = Math.max(2, headerRow.findIndex((h) => h.includes('titular')));
      const colSub = Math.max(3, headerRow.findIndex((h) => h.includes('sustancia')));
      const colCon = Math.max(4, headerRow.findIndex((h) => h.includes('concentracion')));
      const colIni = headerRow.findIndex((h) => h.includes('primera'));
      const colVen = headerRow.findIndex((h) => h.includes('vencimiento'));

      const productos: SagProductoOficial[] = [];
      for (let i = startRow; i < rows.length; i++) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;

        const registroSag = String(row[colReg] ?? '').trim();
        const nombreComercial = String(row[colNom] ?? '').replace(/\s+/g, ' ').trim();
        const sustanciasActivas = String(row[colSub] ?? '').replace(/\s+/g, ' ').trim();
        if (!nombreComercial || !sustanciasActivas) continue;

        const titularRaw = String(row[colTit] ?? '').trim();
        const concentracion = String(row[colCon] ?? '').replace(/\s+/g, ' ').trim();
        const anioIniRaw = colIni >= 0 ? Number(row[colIni]) : NaN;
        const anioVenRaw = colVen >= 0 ? Number(row[colVen]) : NaN;

        const esOrganico = /-o$/i.test(registroSag);
        const numeroRegistroFormateado = registroSag
          ? `SAG ${registroSag}`
          : 'SAG Vigente';

        const refCarencia = inferCarenciaReingresoChile(sustanciasActivas, esOrganico);
        const categoriaSugerida = inferCategoriaFromSag(registroSag, sustanciasActivas);
        const kiwiAuth = inferAutorizacionKiwiChile(
          sustanciasActivas,
          nombreComercial,
          esOrganico,
          categoriaSugerida
        );

        productos.push({
          registroSag,
          numeroRegistroFormateado,
          nombreComercial,
          titular: formatTitular(titularRaw) || titularRaw,
          sustanciasActivas,
          concentracion,
          ingredienteActivoFormateado: formatIngredienteActivo(sustanciasActivas, concentracion),
          anioPrimeraAutorizacion: Number.isFinite(anioIniRaw) && anioIniRaw > 1900 ? anioIniRaw : undefined,
          anioVencimiento: Number.isFinite(anioVenRaw) && anioVenRaw > 1900 ? anioVenRaw : undefined,
          esOrganico,
          categoriaSugerida,
          carenciaDias: refCarencia.carenciaDias,
          reingresoHoras: refCarencia.reingresoHoras,
          autorizadoKiwi: kiwiAuth.autorizadoKiwi,
          estadoAutorizacionKiwi: kiwiAuth.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: kiwiAuth.autorizadoKiwiDetalle,
        });
      }

      if (productos.length === 0) {
        throw new Error('No se pudieron extraer registros vigentes desde la planilla del SAG.');
      }

      const syncedAtIso = new Date().toISOString();
      memoryEntries = buildNormalizedEntries(productos);
      currentStatus = {
        loaded: true,
        loading: false,
        totalProductos: productos.length,
        sourceUrl: fileUrl,
        archivoSag,
        syncedAtIso,
        fromCache: false,
        lastError: null,
      };

      try {
        const cachePayload: CachedSagData = {
          sourceUrl: fileUrl,
          archivoSag,
          syncedAtIso,
          productos,
        };
        fs.writeFileSync(CACHE_FILE, JSON.stringify(cachePayload), 'utf-8');
      } catch {
        // Ignorar si /tmp es de solo lectura
      }

      return currentStatus;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error sincronizando registro oficial SAG';
      currentStatus = {
        ...currentStatus,
        loading: false,
        lastError: msg,
      };
      return currentStatus;
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}

export async function ensureSagRegistryLoaded(): Promise<SagRegistryStatus> {
  const freshDisk = loadDiskCacheIfFresh();
  if (freshDisk && memoryEntries.length > 0) {
    return currentStatus;
  }
  return syncSagRegistry(false);
}

export function getSagStatusSync(): SagRegistryStatus {
  loadDiskCacheIfFresh();
  return currentStatus;
}

export async function searchSagProducts(
  query: string,
  limit = 12
): Promise<{ status: SagRegistryStatus; items: SagProductoOficial[] }> {
  const status = await ensureSagRegistryLoaded();
  const normQ = normalizeText(query);
  if (!normQ) {
    return { status, items: [] };
  }
  const strippedQ = stripFormulationTokens(normQ);

  const scored: Array<{ score: number; item: SagProductoOficial }> = [];
  for (const entry of memoryEntries) {
    let score = 0;

    if (entry.normNombre === normQ) {
      score = 1000;
    } else if (entry.normRegistro && (entry.normRegistro === normQ || `sag ${entry.normRegistro}` === normQ)) {
      score = 980;
    } else if (strippedQ && entry.strippedNombre === strippedQ) {
      score = 900;
    } else if (entry.normNombre.startsWith(normQ)) {
      score = 800 - Math.min(100, entry.normNombre.length - normQ.length);
    } else if (strippedQ.length >= 3 && entry.strippedNombre.startsWith(strippedQ)) {
      score = 700 - Math.min(100, entry.strippedNombre.length - strippedQ.length);
    } else if (entry.normNombre.includes(normQ)) {
      score = 550;
    } else if (entry.normRegistro && entry.normRegistro.includes(normQ)) {
      score = 520;
    } else if (strippedQ.length >= 3 && entry.strippedNombre.includes(strippedQ)) {
      score = 450;
    } else if (normQ.length >= 3 && entry.normSustancias.includes(normQ)) {
      score = 300;
    }

    if (score > 0) {
      scored.push({ score, item: entry.raw });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.nombreComercial.localeCompare(b.item.nombreComercial));
  return {
    status,
    items: scored.slice(0, Math.max(1, Math.min(limit, 30))).map((s) => s.item),
  };
}

export async function findBestSagMatch(
  nombreComercial: string,
  numeroRegistroSAG?: string
): Promise<SagProductoOficial | null> {
  await ensureSagRegistryLoaded();
  if (memoryEntries.length === 0) return null;

  const regDigits = normalizeText((numeroRegistroSAG || '').replace(/^sag\s*/i, ''));
  if (regDigits && regDigits !== 'na' && regDigits !== 'n a' && regDigits.length >= 3) {
    const byReg = memoryEntries.find((e) => e.normRegistro === regDigits);
    if (byReg) return byReg.raw;
  }

  const normInput = normalizeText(nombreComercial);
  if (!normInput || normInput.length < 2) return null;
  const strippedInput = stripFormulationTokens(normInput);

  // 1. Coincidencia exacta por nombre comercial
  const exact = memoryEntries.find((e) => e.normNombre === normInput);
  if (exact) return exact.raw;

  // 2. Coincidencia exacta ignorando concentración/formulación (ej. "Switch 62.5 WG" vs "SWITCH 62,5 WG")
  if (strippedInput.length >= 3) {
    const exactStripped = memoryEntries.find((e) => e.strippedNombre === strippedInput);
    if (exactStripped) return exactStripped.raw;
  }

  // 3. Prefijo único o coincidencia más cercana cuando el nombre comercial contiene el registro exacto
  const startsWithMatches = memoryEntries.filter(
    (e) =>
      e.normNombre.startsWith(normInput) ||
      (normInput.startsWith(e.normNombre) && e.normNombre.length >= 4) ||
      (strippedInput.length >= 4 && e.strippedNombre.startsWith(strippedInput))
  );

  if (startsWithMatches.length === 1) {
    return startsWithMatches[0].raw;
  }

  if (startsWithMatches.length > 1) {
    // Si todos comparten exactamente la misma sustancia activa o si uno es claramente más corto/cercano
    startsWithMatches.sort(
      (a, b) =>
        Math.abs(a.normNombre.length - normInput.length) -
        Math.abs(b.normNombre.length - normInput.length)
    );
    const top = startsWithMatches[0];
    if (
      Math.abs(top.normNombre.length - normInput.length) <= 6 ||
      startsWithMatches.every((m) => m.raw.sustanciasActivas === top.raw.sustanciasActivas)
    ) {
      return top.raw;
    }
  }

  return null;
}
