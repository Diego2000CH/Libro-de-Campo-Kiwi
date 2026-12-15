import type { CategoriaFitosanitario, InsumoInventario } from '../types/campo';
import { lookupCatalogoAgroquimico } from './agroquimicosCatalogo';

export type FitoUnidad = 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';

export interface ParsedAgroQrData {
  rawText: string;
  codigoQR: string;
  formatoCodigo?: string;
  nombreComercial?: string;
  numeroRegistroSAG?: string;
  lote?: string;
  fechaElaboracion?: string;
  fechaVencimiento?: string;
  fabricante?: string;
  ingredienteActivo?: string;
  composicionFertilizante?: string;
  categoriaSugerida?: CategoriaFitosanitario;
  dosisRecomendadaHa?: string;
  unidadSugerida?: FitoUnidad;
  cantidadSugerida?: number;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';
  autorizadoKiwiDetalle?: string;
  gtin?: string;
  url?: string;
  matchedInsumo?: InsumoInventario;
  matchReason?: 'codigo_qr' | 'registro_sag' | 'nombre_comercial' | 'lote';
  resolvedBy?: 'bodega_local' | 'catalogo_local' | 'sag_oficial' | 'web_ia' | 'no_identificado';
  needsServerLookup?: boolean;
}

function normalizeToken(value?: string): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractSagNumber(text: string): string | undefined {
  // Matches SAG 1682, SAG N° 1682, Reg. SAG 1682-2, SAG F-123, etc.
  const explicitMatch = text.match(
    /(?:reg(?:istro)?\.?\s*sag|sag)\s*(?:n[°ºo.]?|#|:|-)?\s*([fF]-?\s*\d{2,6}|\d{3,5}(?:-\d{1,3})?)/i
  );
  if (explicitMatch && explicitMatch[1]) {
    return `SAG ${explicitMatch[1].replace(/\s+/g, '').toUpperCase()}`;
  }
  // Bare Chilean SAG pesticide format like "1682-2" or standalone 3-5 digits when <= 6 chars
  const trimmed = text.trim();
  if (/^(?:[fF]-?\d{2,5}|\d{3,5}(?:-\d{1,2})?)$/.test(trimmed)) {
    return `SAG ${trimmed.toUpperCase()}`;
  }
  return undefined;
}

function normalizeSagDigits(sag?: string): string {
  if (!sag) return '';
  const m = sag.match(/\d{3,6}/);
  return m ? m[0] : '';
}

function parseDateCandidate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const clean = raw.trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = clean.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = clean.match(/\b(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})\b/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  // YYYY-MM
  const ym = clean.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])\b/);
  if (ym) {
    return `${ym[1]}-${ym[2].padStart(2, '0')}`;
  }

  // MM/YYYY or MM-YYYY
  const my = clean.match(/\b(0?[1-9]|1[0-2])[-/](20\d{2})\b/);
  if (my) {
    return `${my[2]}-${my[1].padStart(2, '0')}`;
  }

  // GS1 YYMMDD
  const gs1 = clean.match(/^(\d{2})(0[1-9]|1[0-2])(0[0-9]|[12]\d|3[01])$/);
  if (gs1) {
    const year = `20${gs1[1]}`;
    const month = gs1[2];
    const day = gs1[3] === '00' ? '' : `-${gs1[3]}`;
    return `${year}-${month}${day}`;
  }

  return undefined;
}

function parseGs1Fields(text: string): Partial<ParsedAgroQrData> {
  const out: Partial<ParsedAgroQrData> = {};
  const cleaned = text.replace(/^(\](?:d2|Q3|C1|e0|E0))/, '').trim();

  // 1. Parenthesized GS1: (01)07801234567890(10)ABC123(17)270831
  const gtinM = cleaned.match(/\(01\)\s*(\d{8,14})/);
  if (gtinM) out.gtin = gtinM[1];
  const lotM = cleaned.match(/\(10\)\s*([^\(\r\n\x1d]+)/);
  if (lotM) out.lote = lotM[1].trim();
  const expM = cleaned.match(/\(17\)\s*(\d{6})/);
  if (expM) out.fechaVencimiento = parseDateCandidate(expM[1]);
  const prodM = cleaned.match(/\(11\)\s*(\d{6})/);
  if (prodM) out.fechaElaboracion = parseDateCandidate(prodM[1]);

  if (out.gtin || out.lote || out.fechaVencimiento) {
    return out;
  }

  // 2. Unparenthesized GS1 / DataMatrix / GS1-128 (e.g. 01078012345678901727083110L2409)
  if (/^01\d{14}/.test(cleaned)) {
    out.gtin = cleaned.slice(2, 16);
    let cursor = 16;
    const FNC1 = '\u001d';
    while (cursor < cleaned.length) {
      if (cleaned[cursor] === FNC1) {
        cursor += 1;
        continue;
      }
      const ai2 = cleaned.slice(cursor, cursor + 2);
      if ((ai2 === '17' || ai2 === '15' || ai2 === '11') && /^\d{6}/.test(cleaned.slice(cursor + 2, cursor + 8))) {
        const parsedDate = parseDateCandidate(cleaned.slice(cursor + 2, cursor + 8));
        if (ai2 === '11' && parsedDate) out.fechaElaboracion = parsedDate;
        else if (parsedDate && !out.fechaVencimiento) out.fechaVencimiento = parsedDate;
        cursor += 8;
        continue;
      }
      if (ai2 === '10') {
        const rest = cleaned.slice(cursor + 2);
        const fncIdx = rest.indexOf(FNC1);
        const val = fncIdx >= 0 ? rest.slice(0, fncIdx) : rest;
        if (val.trim()) out.lote = val.trim().slice(0, 24);
        cursor += 2 + (fncIdx >= 0 ? fncIdx + 1 : rest.length);
        continue;
      }
      if (ai2 === '21') {
        const rest = cleaned.slice(cursor + 2);
        const fncIdx = rest.indexOf(FNC1);
        cursor += 2 + (fncIdx >= 0 ? fncIdx + 1 : rest.length);
        continue;
      }
      break;
    }
    return out;
  }

  // 3. Bare EAN-8 / EAN-12 / EAN-13 / GTIN-14
  if (/^\d{8,14}$/.test(cleaned)) {
    out.gtin = cleaned;
  }

  return out;
}

const GENERIC_URL_SEGMENTS = new Set([
  'qr',
  'scan',
  'verify',
  'verificacion',
  'producto',
  'productos',
  'product',
  'products',
  'item',
  'items',
  'detalle',
  'detail',
  'ficha',
  'label',
  'etiqueta',
  'index',
  'home',
  'info',
  'es',
  'cl',
  'en',
  'agro',
]);

function isUsefulProductNameCandidate(seg: string): boolean {
  const norm = seg.trim().toLowerCase();
  if (norm.length < 3 || norm.length > 72) return false;
  if (/^\d+$/.test(norm)) return false;
  if (/^[a-f0-9]{12,}$/i.test(norm)) return false;
  if (GENERIC_URL_SEGMENTS.has(norm)) return false;
  // Require at least 2 letters and not an opaque random alphanumeric ID
  const letters = (norm.match(/[a-z]/g) || []).length;
  if (letters < 3) return false;
  return true;
}

export function findMatchingInsumoInInventario(
  candidate: Pick<ParsedAgroQrData, 'rawText' | 'gtin' | 'numeroRegistroSAG' | 'nombreComercial' | 'lote'>,
  inventario: InsumoInventario[]
): { insumo: InsumoInventario; reason: ParsedAgroQrData['matchReason'] } | undefined {
  const rawText = candidate.rawText.trim();
  const normRaw = normalizeToken(rawText);
  const sagDigits = normalizeSagDigits(candidate.numeroRegistroSAG);
  const normNombre = normalizeToken(candidate.nombreComercial);

  const byQr = inventario.find((item) => {
    if (!item.codigoQR) return false;
    const storedCodes = item.codigoQR
      .split(/[,\n|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return storedCodes.some(
      (code) =>
        code === rawText ||
        (candidate.gtin && (code === candidate.gtin || code.includes(candidate.gtin) || candidate.gtin.includes(code)))
    );
  });
  if (byQr) {
    return { insumo: byQr, reason: 'codigo_qr' };
  }

  if (sagDigits && sagDigits.length >= 3) {
    const bySag = inventario.find(
      (item) =>
        item.categoriaBodega !== 'material_riego' &&
        normalizeSagDigits(item.numeroRegistroSAG) === sagDigits
    );
    if (bySag) {
      return { insumo: bySag, reason: 'registro_sag' };
    }
  }

  const query = normNombre || (!/^\d+$/.test(rawText) && !/^https?:\/\//i.test(rawText) ? normRaw : '');
  if (query.length >= 3) {
    const byName = inventario.find((item) => {
      if (item.categoriaBodega === 'material_riego') return false;
      const nItem = normalizeToken(item.nombreComercial);
      return (
        nItem === query ||
        (nItem.length >= 4 && query.includes(nItem)) ||
        (query.length >= 4 && nItem.includes(query))
      );
    });
    if (byName) {
      return { insumo: byName, reason: 'nombre_comercial' };
    }
  }

  if (candidate.lote && candidate.lote.trim().length >= 4) {
    const lotLow = candidate.lote.trim().toLowerCase();
    const byLot = inventario.find(
      (item) => item.lote && item.lote.trim().toLowerCase() === lotLow
    );
    if (byLot) {
      return { insumo: byLot, reason: 'lote' };
    }
  }

  return undefined;
}

export function parseAgroQrPayload(
  rawTextInput: string,
  inventario: InsumoInventario[],
  formatHint?: string
): ParsedAgroQrData {
  const rawText = rawTextInput.trim();
  const result: ParsedAgroQrData = {
    rawText,
    codigoQR: rawText.slice(0, 240),
    formatoCodigo: formatHint,
  };

  if (!rawText) return result;

  // 1. JSON payload
  if (rawText.startsWith('{') && rawText.endsWith('}')) {
    try {
      const obj = JSON.parse(rawText) as Record<string, unknown>;
      const pick = (...keys: string[]) => {
        for (const k of keys) {
          const val = obj[k];
          if (typeof val === 'string' && val.trim()) return val.trim();
          if (typeof val === 'number') return String(val);
        }
        return undefined;
      };
      result.nombreComercial = pick('nombre', 'nombreComercial', 'producto', 'product', 'name');
      const sagVal = pick('sag', 'numeroRegistroSAG', 'registroSag', 'registro', 'reg');
      if (sagVal) {
        result.numeroRegistroSAG = /sag/i.test(sagVal) ? sagVal : `SAG ${sagVal}`;
      }
      result.lote = pick('lote', 'lot', 'batch');
      result.fechaVencimiento = parseDateCandidate(pick('vencimiento', 'fechaVencimiento', 'exp', 'expiry'));
      result.fechaElaboracion = parseDateCandidate(pick('elaboracion', 'fechaElaboracion', 'fab', 'mfg'));
      result.fabricante = pick('fabricante', 'titular', 'marca', 'manufacturer', 'brand');
      result.ingredienteActivo = pick('ingredienteActivo', 'ingrediente', 'activeIngredient');
      result.dosisRecomendadaHa = pick('dosis', 'dosisRecomendadaHa', 'dose');
      const cantRaw = pick('cantidad', 'contenido', 'qty');
      if (cantRaw && Number.isFinite(Number(cantRaw))) {
        result.cantidadSugerida = Number(cantRaw);
      }
    } catch {
      // Fallback to text parsers
    }
  }

  // 2. GS1 / DataMatrix / EAN / GTIN format
  const gs1 = parseGs1Fields(rawText);
  if (gs1.gtin) result.gtin = gs1.gtin;
  if (gs1.lote && !result.lote) result.lote = gs1.lote;
  if (gs1.fechaVencimiento && !result.fechaVencimiento) result.fechaVencimiento = gs1.fechaVencimiento;
  if (gs1.fechaElaboracion && !result.fechaElaboracion) result.fechaElaboracion = gs1.fechaElaboracion;

  // 3. URL parsing (SAG, fabricante, ficha técnica QR, GS1 Digital Link)
  if (/^https?:\/\//i.test(rawText)) {
    result.url = rawText;
    try {
      const u = new URL(rawText);
      const qp = u.searchParams;
      const getParam = (...names: string[]) => {
        for (const n of names) {
          const v = qp.get(n);
          if (v && v.trim()) return v.trim();
        }
        return undefined;
      };
      const qSag = getParam('sag', 'reg', 'registro', 'n_reg', 'id_sag');
      if (qSag && !result.numeroRegistroSAG) {
        result.numeroRegistroSAG = /sag/i.test(qSag) ? qSag : `SAG ${qSag}`;
      }
      const qProd = getParam('producto', 'product', 'nombre', 'name', 'p');
      if (qProd && !result.nombreComercial && isUsefulProductNameCandidate(qProd)) {
        result.nombreComercial = qProd;
      }
      const qLot = getParam('lote', 'lot', 'batch', 'l');
      if (qLot && !result.lote) result.lote = qLot;
      const qElab = getParam('elab', 'elaboracion', 'fabricacion', 'fab', 'mfg');
      if (qElab && !result.fechaElaboracion) result.fechaElaboracion = parseDateCandidate(qElab);
      const qExp = getParam('vto', 'vencimiento', 'exp', 'expiry');
      if (qExp && !result.fechaVencimiento) result.fechaVencimiento = parseDateCandidate(qExp);

      const gs1Path = u.pathname.match(/\/01\/(\d{8,14})(?:\/10\/([^\/]+))?/);
      if (gs1Path) {
        result.gtin = gs1Path[1];
        if (gs1Path[2] && !result.lote) result.lote = decodeURIComponent(gs1Path[2]);
      } else if (!result.nombreComercial) {
        const lastSeg = u.pathname
          .split('/')
          .filter(Boolean)
          .pop()
          ?.replace(/\.(html|php|pdf|aspx)$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        if (lastSeg && isUsefulProductNameCandidate(lastSeg)) {
          result.nombreComercial = lastSeg;
        }
      }
    } catch {
      // Ignore malformed URL
    }
  }

  // 4. Key-value / Multi-line label text
  if (!result.numeroRegistroSAG) {
    result.numeroRegistroSAG = extractSagNumber(rawText);
  }
  const kvLines = rawText.split(/[\r\n;|]+/);
  for (const line of kvLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const prodLine = trimmed.match(/^(?:producto|nombre(?:\s+comercial)?|product)\s*[:=-]\s*(.+)$/i);
    if (prodLine && !result.nombreComercial) result.nombreComercial = prodLine[1].trim();

    const lotLine = trimmed.match(/^(?:lote|lot|batch|lt)\s*[:=#-]?\s*([A-Za-z0-9._/-]+)$/i);
    if (lotLine && !result.lote) result.lote = lotLine[1].trim();

    const elabLine = trimmed.match(/^(?:f\.?\s*(?:fab|elab)|elab(?:oraci[oó]n)?|fabricaci[oó]n|mfg|mfd|fecha\s+fab(?:ricaci[oó]n)?)\s*[:=-]\s*(.+)$/i);
    if (elabLine && !result.fechaElaboracion) {
      result.fechaElaboracion = parseDateCandidate(elabLine[1]);
    }

    const expLine = trimmed.match(/^(?:vto|venc(?:imiento)?|exp(?:iry)?|caducidad)\s*[:=-]\s*(.+)$/i);
    if (expLine && !result.fechaVencimiento) {
      result.fechaVencimiento = parseDateCandidate(expLine[1]);
    }

    const fabLine = trimmed.match(/^(?:fabricante|titular|marca|lab(?:oratorio)?)\s*[:=-]\s*(.+)$/i);
    if (fabLine && !result.fabricante) result.fabricante = fabLine[1].trim();

    const ingLine = trimmed.match(/^(?:i\.?a\.?|ingrediente(?:\s+activo)?)\s*[:=-]\s*(.+)$/i);
    if (ingLine && !result.ingredienteActivo) result.ingredienteActivo = ingLine[1].trim();
  }

  // If plain text without URL/JSON/GS1/pure numbers looks like a product name
  if (
    !result.nombreComercial &&
    !result.url &&
    !rawText.startsWith('{') &&
    !/^\(01\)/.test(rawText) &&
    !/^(\](?:d2|Q3|C1|e0))?01\d{14}/.test(rawText) &&
    !/^\d{3,18}$/.test(rawText)
  ) {
    const cleanLine = rawText
      .replace(/^(?:reg(?:istro)?\.?\s*sag|sag)\s*(?:n[°ºo.]?|#|:|-)?\s*\S+/i, '')
      .trim();
    if (cleanLine.length >= 2 && cleanLine.length <= 80 && /[a-zA-Z]{2,}/.test(cleanLine)) {
      result.nombreComercial = cleanLine;
    }
  }

  // 5. Match against existing bodega fitosanitaria
  const matched = findMatchingInsumoInInventario(result, inventario);
  if (matched) {
    result.matchedInsumo = matched.insumo;
    result.matchReason = matched.reason;
    result.resolvedBy = 'bodega_local';
    if (!result.nombreComercial) result.nombreComercial = matched.insumo.nombreComercial;
    if (!result.numeroRegistroSAG && matched.insumo.numeroRegistroSAG) {
      result.numeroRegistroSAG = matched.insumo.numeroRegistroSAG;
    }
    if (!result.ingredienteActivo && matched.insumo.ingredienteActivo) {
      result.ingredienteActivo = matched.insumo.ingredienteActivo;
    }
    if (!result.fabricante && matched.insumo.fabricante) {
      result.fabricante = matched.insumo.fabricante;
    }
  }

  // 6. Enrich missing metadata from local agrochemical catalog
  const lookupName = result.matchedInsumo?.nombreComercial || result.nombreComercial || '';
  if (lookupName) {
    const catMatch = lookupCatalogoAgroquimico(
      lookupName,
      (result.matchedInsumo?.categoriaFito as CategoriaFitosanitario) || 'fungicida',
      inventario
    );
    if (catMatch) {
      if (!result.resolvedBy) result.resolvedBy = 'catalogo_local';
      if (!result.ingredienteActivo && catMatch.ingredienteActivo) {
        result.ingredienteActivo = catMatch.ingredienteActivo;
      }
      if (!result.fabricante && catMatch.fabricanteSugerido) {
        result.fabricante = catMatch.fabricanteSugerido;
      }
      if (!result.numeroRegistroSAG && catMatch.numeroRegistroSAG) {
        result.numeroRegistroSAG = catMatch.numeroRegistroSAG;
      }
    }
  }

  // Need server resolution if product is not matched in local bodega AND
  // (has no nombreComercial, is a URL/GTIN/SAG number, or lacks active ingredient)
  result.needsServerLookup =
    !result.matchedInsumo &&
    (!result.nombreComercial ||
      Boolean(result.gtin) ||
      Boolean(result.url) ||
      Boolean(result.numeroRegistroSAG) ||
      !result.ingredienteActivo);

  return result;
}
