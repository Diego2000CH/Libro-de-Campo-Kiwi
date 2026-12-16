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
const CACHE_FILE = path.join(os.tmpdir(), 'cuaderno-campo-sag-vigentes-v2.json');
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

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasKeywordToken(normalizedHaystack: string, rawKeyword: string): boolean {
  const kw = normalizeText(rawKeyword);
  if (!kw || !normalizedHaystack) return false;
  const rx = new RegExp(`(?:^|\\s)${escapeRegex(kw)}(?:\\s|$)`);
  return rx.test(normalizedHaystack);
}

const KIWI_PROHIBIDOS_O_CANCELADOS_SAG: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: ['clorpirifos', 'chlorpyrifos', 'clorpirifos metil', 'lorsban', 'pyrinex', 'troya'],
    detalle: 'Prohibido por SAG Chile (Res. Ex. 4149) y sin LMR para exportación de kiwi.',
  },
  {
    keywords: ['carbendazim', 'carbendazima', 'benomilo', 'benomyl', 'bavistin', 'benlate'],
    detalle: 'Uso cancelado/restringido SAG y rechazado en LMR de kiwi de exportación.',
  },
  {
    keywords: [
      'metamidofos',
      'monocrotofos',
      'endosulfan',
      'azinfos',
      'carbofurano',
      'furadan',
      'aldicarb',
      'lindano',
      'paraquat',
      'gramoxone',
      'dicofol',
      'propargite',
      'omite',
      'metidation',
      'diazinon',
      'fention',
      'triclorfon',
      'pentaclorofenol',
      'bromuro de metilo',
      'clordano',
    ],
    detalle: 'Plaguicida prohibido o cancelado en Chile por SAG; no autorizado en Kiwi.',
  },
  {
    keywords: ['mancozeb', 'dithane', 'manzate', 'penncozeb', 'metiram', 'polyram', 'propineb', 'antracol'],
    detalle: 'Ditiocarbamato sin aprobación/LMR vigente en UE y restringido en kiwi de exportación.',
  },
  {
    keywords: ['iprodiona', 'iprodione', 'rovral'],
    detalle: 'Iprodiona con LMR cancelado/restringido en UE y rechazada en programas de kiwi de exportación.',
  },
  {
    keywords: ['clorotalonil', 'clorotalonilo', 'bravo', 'daconil'],
    detalle: 'Clorotalonilo sin LMR vigente en mercados de exportación de kiwi.',
  },
  {
    keywords: ['tiametoxam', 'thiamethoxam', 'actara', 'imidacloprid', 'confidor', 'clotianidina', 'cruiser', 'engeo'],
    detalle: 'Neonicotinoide restringido/sin LMR UE y altamente tóxico para polinizadores en kiwi.',
  },
  {
    keywords: ['nonilfenol', 'octilfenol', 'agral'],
    detalle: 'Coadyuvante con alquilfenol etoxilado restringido/rechazado en mercados de exportación.',
  },
  {
    keywords: ['2 4 d', 'mcpa', 'picloram', 'tordon', 'dicamba', 'triclopyr', 'garlon', 'diuron', 'simazina', 'atrazina', 'terbutilazina'],
    detalle: 'Herbicida hormonal o residual de alto riesgo fitotóxico en huerto de kiwi.',
  },
  {
    keywords: ['promalin', '6 benciladenina', 'benciladenina', 'etefon', 'ethephon', 'ethrel', 'paclobutrazol', 'cultar'],
    detalle: 'Fitorregulador de otros cultivos no autorizado ni recomendado para uso en kiwi.',
  },
];

// Únicamente marcas/formulaciones con autorización explícita verificada para Kiwi en etiquetas SAG Chile
const KIWI_AUTORIZADO_PRODUCTOS_VERIFICADOS: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: ['switch'],
    detalle: 'Botriticida autorizado en Kiwi Chile según etiqueta oficial SAG (Cyprodinil + Fludioxonil).',
  },
  {
    keywords: ['teldor'],
    detalle: 'Botriticida autorizado en Kiwi Chile según etiqueta oficial SAG (Fenhexamida).',
  },
  {
    keywords: ['moon privilege'],
    detalle: 'Fungicida con extensión/autorización SAG vigente para Kiwi en Chile (Fluopyram).',
  },
  {
    keywords: ['botector'],
    detalle: 'Fungicida biológico autorizado en Kiwi Chile según etiqueta SAG (Aureobasidium pullulans).',
  },
  {
    keywords: ['serenade'],
    detalle: 'Bactericida/fungicida biológico autorizado en programa oficial Psa/Botrytis en Kiwi Chile.',
  },
  {
    keywords: ['nordox'],
    detalle: 'Bactericida cúprico autorizado en programa sanitario Psa de Kiwi en Chile (Óxido cuproso).',
  },
  {
    keywords: ['fungicup'],
    detalle: 'Bactericida cúprico a base de oxicloruro de cobre autorizado en programa oficial SAG (Res. 3200) para Kiwi Chile.',
  },
  {
    keywords: ['kocide'],
    detalle: 'Bactericida cúprico autorizado en manejo preventivo de Kiwi en Chile (Hidróxido de cobre).',
  },
  {
    keywords: ['phyton', 'phyton 27'],
    detalle: 'Bactericida cúprico autorizado en control oficial Psa de Kiwi en Chile.',
  },
  {
    keywords: ['kasumin'],
    detalle: 'Bactericida autorizado en control integrado de bacteriosis/Psa en Kiwi Chile (Kasugamicina).',
  },
  {
    keywords: ['bion'],
    detalle: 'Elicitor SAR autorizado en manejo preventivo de Psa en Kiwi Chile (Acibenzolar-S-metil).',
  },
  {
    keywords: ['vacciplant'],
    detalle: 'Elicitor biológico autorizado en Kiwi Chile según etiqueta oficial SAG (Laminarina).',
  },
  {
    keywords: ['envidor'],
    detalle: 'Acaricida autorizado explícitamente en Kiwi Chile según etiqueta SAG (Espirodiclofeno).',
  },
  {
    keywords: ['dormex'],
    detalle: 'Fitorregulador rompedor de dormancia autorizado en Kiwi Chile según etiqueta SAG (Cianamida hidrogenada).',
  },
  {
    keywords: ['sitofex'],
    detalle: 'Fitorregulador autorizado en Kiwi Chile según etiqueta SAG para calibre (Forclorfenurón / CPPU).',
  },
];

const KIWI_ADVERTENCIA_REVISAR: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: ['aceite mineral', 'aceite parafinico', 'citroliv'],
    detalle: 'Riesgo de fitotoxicidad/necrosis en yemas y hojas de kiwi; verificar etiqueta SAG y estado fenológico.',
  },
  {
    keywords: ['giberelico', 'giberelinas', 'progibb'],
    detalle: 'Ácido giberélico no es de uso universal en Kiwi Hayward; verificar etiqueta SAG y variedad antes de aplicar.',
  },
  {
    keywords: ['captan', 'merpan', 'orthocide'],
    detalle: 'Captan requiere confirmar si su etiqueta SAG vigente incluye Kiwi y tolerancia LMR del recibidor.',
  },
];

export function inferAutorizacionKiwiChile(
  sustanciasRaw: string,
  nombreComercial: string,
  _esOrganico: boolean,
  categoriaSugerida?: string
): {
  autorizadoKiwi: boolean;
  estadoAutorizacionKiwi: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle: string;
} {
  const normProd = normalizeText(nombreComercial);
  const normSubs = normalizeText(sustanciasRaw);
  const normAll = normalizeText(`${sustanciasRaw} ${nombreComercial}`);

  for (const prohibido of KIWI_PROHIBIDOS_O_CANCELADOS_SAG) {
    if (prohibido.keywords.some((kw) => hasKeywordToken(normAll, kw))) {
      return {
        autorizadoKiwi: false,
        estadoAutorizacionKiwi: 'no_autorizado',
        autorizadoKiwiDetalle: prohibido.detalle,
      };
    }
  }

  // Fertilizantes minerales, enmiendas y desinfectantes/pastas de poda (sin activos restringidos) son aptos/exentos
  if (categoriaSugerida === 'fertilizante' || categoriaSugerida === 'enmienda') {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'exento',
      autorizadoKiwiDetalle: 'Fertilizante o enmienda nutricional apto para programa de Kiwi (sin carencia SAG).',
    };
  }

  if (
    categoriaSugerida === 'desinfectante' ||
    categoriaSugerida === 'protector_poda' ||
    categoriaSugerida === 'otro_kiwi'
  ) {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'exento',
      autorizadoKiwiDetalle:
        'Desinfectante de herramientas / protector de cortes de poda o insumo auxiliar de manejo en kiwi (0 días de carencia SAG).',
    };
  }

  // Coadyuvantes y bioestimulantes no se aprueban a ciegas porque su registro/compatibilidad LMR varía
  if (categoriaSugerida === 'coadyuvante' || categoriaSugerida === 'bioestimulante') {
    return {
      autorizadoKiwi: false,
      estadoAutorizacionKiwi: 'revisar_etiqueta',
      autorizadoKiwiDetalle:
        'Coadyuvante/bioestimulante: verificar en etiqueta tolerancia en Kiwi, compatibilidad y LMR de exportadora antes de mezclar.',
    };
  }

  for (const advertencia of KIWI_ADVERTENCIA_REVISAR) {
    if (advertencia.keywords.some((kw) => hasKeywordToken(normAll, kw))) {
      return {
        autorizadoKiwi: false,
        estadoAutorizacionKiwi: 'revisar_etiqueta',
        autorizadoKiwiDetalle: advertencia.detalle,
      };
    }
  }

  // Verificar por nombre comercial confirmado en Kiwi Chile (evitando falsos positivos por ingrediente activo genérico)
  for (const autorizado of KIWI_AUTORIZADO_PRODUCTOS_VERIFICADOS) {
    if (autorizado.keywords.some((kw) => hasKeywordToken(normProd, kw))) {
      return {
        autorizadoKiwi: true,
        estadoAutorizacionKiwi: 'autorizado',
        autorizadoKiwiDetalle: autorizado.detalle,
      };
    }
  }

  // Nota: La planilla general del SAG no publica columna de cultivos autorizados; muchos productos
  // (orgánicos o convencionales) solo están autorizados para otros frutales, vides u hortalizas.
  if (normSubs) {
    return {
      autorizadoKiwi: false,
      estadoAutorizacionKiwi: 'revisar_etiqueta',
      autorizadoKiwiDetalle:
        'Producto registrado en SAG Chile sin confirmación automática para cultivo Kiwi; verifica que la etiqueta vigente liste "Kiwi" y revisa LMR antes de aplicar.',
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
  const kiwiInfo = inferAutorizacionKiwiChile(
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
        signal: AbortSignal.timeout(15000),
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
        signal: AbortSignal.timeout(20000),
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
  const qWords = normQ.split(' ').filter((t) => t.length >= 2);
  const qBrandWords = (strippedQ || normQ)
    .split(' ')
    .filter((t) => t.length >= 4 && !/^\d+$/.test(t));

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
    } else if (qBrandWords.length > 0) {
      const entryTokens = entry.normNombre.split(' ').filter((t) => t.length >= 2);
      const entryBrandTokens = (entry.strippedNombre || entry.normNombre)
        .split(' ')
        .filter((t) => t.length >= 4 && !/^\d+$/.test(t));

      if (entryBrandTokens.length > 0) {
        let brandMatched = 0;
        let totalDist = 0;
        for (const qw of qBrandWords) {
          let bestDist = 99;
          for (const et of entryBrandTokens) {
            if (et.startsWith(qw) || qw.startsWith(et)) {
              bestDist = 0;
              break;
            }
            const maxD = qw.length >= 7 ? 2 : qw.length >= 5 ? 1 : 0;
            if (maxD > 0) {
              const d = levenshteinBounded(qw, et, maxD);
              if (d <= maxD && (d <= 1 || qw[0] === et[0]) && d < bestDist) {
                bestDist = d;
              }
            }
          }
          if (bestDist <= 2) {
            brandMatched += 1;
            totalDist += bestDist;
          }
        }

        if (brandMatched === qBrandWords.length) {
          const extraHits = qWords.filter(
            (qw) => !qBrandWords.includes(qw) && entryTokens.includes(qw)
          ).length;
          score = 380 - totalDist * 45 + extraHits * 45;
        }
      }
    }

    if (score === 0) {
      const stopWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'o', 'en', 'con', 'para']);
      const meaningfulTokens = qWords.filter((w) => !stopWords.has(w));
      const tokensToMatch = meaningfulTokens.length > 0 ? meaningfulTokens : qWords;
      if (tokensToMatch.length >= 2) {
        const fullHaystack = `${entry.normNombre} ${entry.normSustancias}`;
        if (tokensToMatch.every((tw) => fullHaystack.includes(tw))) {
          score = 260 + tokensToMatch.length * 25;
        }
      }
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

  // 4. Tolerancia tipográfica / transposición Damerau-Levenshtein (ej. "vermitec 018 EC" -> "VERTIMEC 018 EC")
  if (strippedInput.length >= 5) {
    const inputTokens = normInput.split(' ').filter((t) => t.length >= 2);
    const maxD = strippedInput.length >= 7 ? 2 : 1;
    const fuzzyMatches = memoryEntries
      .map((e) => {
        if (!e.strippedNombre || e.strippedNombre.length < 5) return null;
        const dist = levenshteinBounded(strippedInput, e.strippedNombre, maxD);
        if (dist > maxD || (dist > 1 && strippedInput[0] !== e.strippedNombre[0])) return null;
        const eTokens = e.normNombre.split(' ');
        const extraHits = inputTokens.filter((t) => eTokens.includes(t)).length;
        return {
          entry: e,
          score: (maxD + 1 - dist) * 100 + extraHits * 35 - Math.abs(e.normNombre.length - normInput.length),
        };
      })
      .filter((x): x is { entry: NormalizedSagEntry; score: number } => Boolean(x));

    if (fuzzyMatches.length > 0) {
      fuzzyMatches.sort((a, b) => b.score - a.score);
      return fuzzyMatches[0].entry.raw;
    }
  }

  return null;
}

const OCR_STOP_WORDS = new Set([
  'fungicida',
  'insecticida',
  'herbicida',
  'acaricida',
  'bactericida',
  'coadyuvante',
  'bioestimulante',
  'fertilizante',
  'fitorregulador',
  'plaguicida',
  'agricola',
  'uso',
  'registro',
  'reg',
  'sag',
  'chile',
  'contenido',
  'neto',
  'litro',
  'litros',
  'kilo',
  'kilos',
  'gramo',
  'gramos',
  'ccs',
  'mls',
  'producto',
  'envase',
  'etiqueta',
  'peligro',
  'cuidado',
  'atencion',
  'precaucion',
  'advertencia',
  'mantener',
  'fuera',
  'alcance',
  'ninos',
  'antes',
  'leer',
  'instrucciones',
  'dosis',
  'lote',
  'vencimiento',
  'elaboracion',
  'fabricado',
  'importado',
  'distribuido',
  'titular',
  'para',
  'con',
  'sin',
  'del',
  'las',
  'los',
  'por',
  'una',
  'uno',
  'que',
  'agua',
  'ingrediente',
  'activo',
  'composicion',
  'formulacion',
  'suspension',
  'concentrada',
  'concentrado',
  'emulsionable',
  'granulos',
  'dispersables',
  'polvo',
  'mojable',
  'solucion',
  'acuosa',
  'syngenta',
  'bayer',
  'basf',
  'anasac',
  'copeval',
  'corteva',
  'adama',
  'upl',
  'fmc',
  'agroconn',
  'dominio',
  'restricciones',
  'restringido',
  'restringida',
  'permiso',
  'denegado',
  'analisis',
  'visual',
  'camara',
  'captura',
  'galeria',
  'bodega',
  'claridad',
  'asegurate',
  'frontal',
  'superior',
  'inferior',
  'anterior',
  'posterior',
  'lateral',
  'reverso',
  'frente',
  'modo',
  'empleo',
  'advertencias',
  'telefono',
  'emergencia',
  'toxicologico',
  'formula',
  'general',
  'liquido',
  'solido',
  'foto',
  'escaner',
  'ingresar',
  'buscar',
  'revisar',
  'siguiente',
  'cerrar',
  'cancelar',
  'guardar',
  'unidad',
  'cantidad',
  'llega',
  'sugerida',
  'oficial',
  'servidor',
  'clave',
  'secrets',
  'settings',
  'http',
  'google',
  'gemini',
  'generativelanguage',
  'desinfectante',
  'sanitizante',
  'herramientas',
  'tijeras',
]);

// Palabras comerciales ambiguas cuando aparecen aisladas como marca de 1 palabra sin respaldo de ingrediente activo ni N° SAG
const GENERIC_SINGLE_BRAND_WORDS = new Set([
  'frontal',
  'solo',
  'total',
  'control',
  'alta',
  'baja',
  'medio',
  'verde',
  'blanco',
  'negro',
  'poder',
  'super',
  'campo',
  'max',
  'punto',
  'fuerte',
  'rapido',
  'seguro',
  'activo',
  'primo',
  'vip',
  'base',
  'oro',
  'plus',
  'duo',
  'star',
  'extra',
  'ultra',
  'mega',
  'delta',
  'alfa',
  'omega',
  'beta',
  'force',
  'action',
  'pro',
  'bio',
  'eco',
  'agro',
  'pack',
  'fix',
  'top',
  'mix',
]);

function levenshteinBounded(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const m = a.length;
  const n = b.length;
  let twoBack = new Array<number>(n + 1).fill(0);
  let oneBack = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i += 1) {
    const curr = new Array<number>(n + 1);
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(oneBack[j] + 1, curr[j - 1] + 1, oneBack[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, twoBack[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    twoBack = oneBack;
    oneBack = curr;
  }
  return oneBack[n];
}

export async function findBestSagMatchFromOcrText(
  ocrText: string
): Promise<SagProductoOficial | null> {
  await ensureSagRegistryLoaded();
  if (memoryEntries.length === 0) return null;

  const raw = String(ocrText || '').trim();
  if (raw.length < 3) return null;

  // 1. Buscar N° de Registro SAG explícito en el texto OCR (ej. "REG. SAG N° 2357", "SAG 2470-O")
  const sagNumMatches = [
    ...raw.matchAll(
      /(?:reg(?:istro)?\.?\s*sag|autorizaci[oó]n\s*sag|sag)\s*(?:n[°ºo.]?|#|:|-)?\s*([fF]-?\s*\d{2,6}|\d{3,5}(?:-[oO0\d]{1,3})?)/gi
    ),
  ];
  for (const m of sagNumMatches) {
    const rawCandidate = (m[1] || '').replace(/\s+/g, '');
    const regCandidate = normalizeText(rawCandidate);
    const regAlt = normalizeText(rawCandidate.replace(/-0$/i, '-o'));
    if (regCandidate.length >= 3) {
      const exactReg = memoryEntries.find(
        (e) => e.normRegistro === regCandidate || e.normRegistro === regAlt
      );
      if (exactReg) return exactReg.raw;
    }
  }

  // 2. Normalizar texto OCR y extraer tokens significativos (incluyendo correcciones comunes 0<->O, 1<->I, 5<->S)
  const normOcr = normalizeText(raw);
  if (!normOcr || normOcr.length < 3) return null;

  // Evitar falsos positivos si alguien sube una captura de pantalla de error de la misma app sin etiqueta legible
  const looksLikeAppErrorScreenshot =
    (normOcr.includes('generativelanguage') ||
      normOcr.includes('permission_denied') ||
      normOcr.includes('ingreso inteligente') ||
      normOcr.includes('tomar nueva foto')) &&
    !sagNumMatches.length;

  const baseTokens = normOcr
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !OCR_STOP_WORDS.has(t) && !/^\d+$/.test(t));

  const deconfuseOcrToken = (t: string): string =>
    t.replace(/0/g, 'o').replace(/1/g, 'i').replace(/5/g, 's');

  const ocrTokens = Array.from(
    new Set([
      ...baseTokens,
      ...baseTokens
        .map(deconfuseOcrToken)
        .filter((t) => t.length >= 4 && !OCR_STOP_WORDS.has(t) && !/^\d+$/.test(t)),
    ])
  );
  if (ocrTokens.length === 0) return null;

  const paddedOcr = ` ${normOcr} `;
  let bestEntry: NormalizedSagEntry | null = null;
  let bestScore = 0;

  for (const entry of memoryEntries) {
    let score = 0;

    const brandTokens = (entry.strippedNombre || entry.normNombre)
      .split(' ')
      .filter((t) => t.length >= 3 && !/^\d+$/.test(t));
    const isSingleGenericBrand =
      brandTokens.length === 1 &&
      (OCR_STOP_WORDS.has(brandTokens[0]) || GENERIC_SINGLE_BRAND_WORDS.has(brandTokens[0]));

    // Calcular coincidencia de ingrediente activo como respaldo de marca
    let substanceHits = 0;
    if (entry.normSustancias) {
      const subTokens = entry.normSustancias
        .split(' ')
        .filter((t) => t.length >= 5 && !OCR_STOP_WORDS.has(t));
      substanceHits = subTokens.filter((st) => ocrTokens.includes(st)).length;
    }

    // Coincidencia exacta de nombre comercial completo en el texto OCR
    if (
      !looksLikeAppErrorScreenshot &&
      entry.normNombre.length >= 4 &&
      !OCR_STOP_WORDS.has(entry.normNombre) &&
      (!isSingleGenericBrand || substanceHits > 0) &&
      paddedOcr.includes(` ${entry.normNombre} `)
    ) {
      score = 1200 + entry.normNombre.length * 10;
    } else if (
      !looksLikeAppErrorScreenshot &&
      entry.strippedNombre.length >= 4 &&
      !OCR_STOP_WORDS.has(entry.strippedNombre) &&
      (!isSingleGenericBrand || substanceHits > 0) &&
      paddedOcr.includes(` ${entry.strippedNombre} `)
    ) {
      score = 950 + entry.strippedNombre.length * 10;
    } else if (brandTokens.length > 0 && !looksLikeAppErrorScreenshot) {
      // Coincidencia por tokens de marca (ej. ["switch"] o ["moon", "privilege"] o ["serenade"])
      const subTokenSet = new Set(
        (entry.normSustancias || '')
          .split(' ')
          .filter((t) => t.length >= 5 && !OCR_STOP_WORDS.has(t))
      );
      let matchedCount = 0;
      let fuzzyPenalty = 0;
      for (const bt of brandTokens) {
        if (ocrTokens.includes(bt)) {
          matchedCount += 1;
        } else if (bt.length >= 5) {
          const maxD = bt.length >= 7 ? 2 : 1;
          let bestDist = maxD + 1;
          let matchedToken = '';
          for (const ot of ocrTokens) {
            const d = levenshteinBounded(bt, ot, maxD);
            if (d === 2 && bt[0] !== ot[0]) continue;
            if (d < bestDist) {
              bestDist = d;
              matchedToken = ot;
            }
            if (bestDist === 1) break;
          }
          if (bestDist <= maxD) {
            matchedCount += 1;
            fuzzyPenalty += bestDist >= 2 ? 150 : 110;
            // Evitar que una marca derivada del ingrediente activo (ej. "ABAMECTIN") robe match por leer "ABAMECTINA"
            if (subTokenSet.has(matchedToken)) {
              fuzzyPenalty += 120;
            }
          }
        }
      }

      if (matchedCount === brandTokens.length) {
        const primaryLen = brandTokens[0].length;
        // Evitar falsos positivos de palabras genéricas cortas o ambiguas (ej. "pro", "bio", "frontal", "total")
        const singleWordOk =
          brandTokens.length >= 2 ||
          (!isSingleGenericBrand && (primaryLen >= 6 || (primaryLen >= 5 && substanceHits > 0)));
        if (singleWordOk) {
          score = 680 + matchedCount * 90 + primaryLen * 12 - fuzzyPenalty;
        }
      } else if (brandTokens.length >= 2 && matchedCount >= 1) {
        const firstMatched =
          ocrTokens.includes(brandTokens[0]) &&
          brandTokens[0].length >= 5 &&
          !OCR_STOP_WORDS.has(brandTokens[0]) &&
          !GENERIC_SINGLE_BRAND_WORDS.has(brandTokens[0]);
        if (firstMatched) {
          score = 520 + brandTokens[0].length * 10;
        }
      }
    }

    // Bonus si también aparece parte de la sustancia activa, formulación (ej. 018, EC) o titular en el texto OCR
    if (score > 0) {
      if (substanceHits > 0) {
        score += Math.min(250, substanceHits * 80);
      }
      const extraNameTokens = entry.normNombre
        .split(' ')
        .filter((t) => t.length >= 2 && !brandTokens.includes(t));
      for (const tok of extraNameTokens) {
        if (paddedOcr.includes(` ${tok} `)) {
          score += 60;
        }
      }
      const normTitular = normalizeText(entry.raw.titular || '');
      if (normTitular) {
        const titularTokens = normTitular
          .split(' ')
          .filter((t) => t.length >= 5 && !OCR_STOP_WORDS.has(t));
        if (titularTokens.some((tt) => ocrTokens.includes(tt))) {
          score += 70;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  return bestScore >= 620 && bestEntry ? bestEntry.raw : null;
}

