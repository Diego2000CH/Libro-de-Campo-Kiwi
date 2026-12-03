import type { CategoriaFitosanitario, InsumoInventario } from '../types/campo';
import { lookupCatalogoAgroquimico } from './agroquimicosCatalogo';

export interface ParsedAgroQrData {
  rawText: string;
  codigoQR: string;
  nombreComercial?: string;
  numeroRegistroSAG?: string;
  lote?: string;
  fechaElaboracion?: string;
  fechaVencimiento?: string;
  fabricante?: string;
  ingredienteActivo?: string;
  dosisRecomendadaHa?: string;
  gtin?: string;
  url?: string;
  matchedInsumo?: InsumoInventario;
  matchReason?: 'codigo_qr' | 'registro_sag' | 'nombre_comercial' | 'lote';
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
  // Parenthesized GS1: (01)07801234567890(10)ABC123(17)270831
  const gtinM = text.match(/\(01\)\s*(\d{8,14})/);
  if (gtinM) out.gtin = gtinM[1];
  const lotM = text.match(/\(10\)\s*([^\(\r\n]+)/);
  if (lotM) out.lote = lotM[1].trim();
  const expM = text.match(/\(17\)\s*(\d{6})/);
  if (expM) out.fechaVencimiento = parseDateCandidate(expM[1]);
  const prodM = text.match(/\(11\)\s*(\d{6})/);
  if (prodM) out.fechaElaboracion = parseDateCandidate(prodM[1]);
  return out;
}

export function parseAgroQrPayload(
  rawTextInput: string,
  inventario: InsumoInventario[]
): ParsedAgroQrData {
  const rawText = rawTextInput.trim();
  const result: ParsedAgroQrData = {
    rawText,
    codigoQR: rawText.slice(0, 240),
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
    } catch {
      // Fallback to text parsers
    }
  }

  // 2. GS1 format
  const gs1 = parseGs1Fields(rawText);
  if (gs1.gtin) result.gtin = gs1.gtin;
  if (gs1.lote && !result.lote) result.lote = gs1.lote;
  if (gs1.fechaVencimiento && !result.fechaVencimiento) result.fechaVencimiento = gs1.fechaVencimiento;
  if (gs1.fechaElaboracion && !result.fechaElaboracion) result.fechaElaboracion = gs1.fechaElaboracion;

  // 3. URL parsing (SAG, fabricante, ficha técnica QR)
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
      if (qProd && !result.nombreComercial) result.nombreComercial = qProd;
      const qLot = getParam('lote', 'lot', 'batch', 'l');
      if (qLot && !result.lote) result.lote = qLot;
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
        if (lastSeg && lastSeg.length >= 3 && !/^\d+$/.test(lastSeg)) {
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

    const expLine = trimmed.match(/^(?:vto|venc(?:imiento)?|exp(?:iry)?|caducidad)\s*[:=-]\s*(.+)$/i);
    if (expLine && !result.fechaVencimiento) {
      result.fechaVencimiento = parseDateCandidate(expLine[1]);
    }

    const fabLine = trimmed.match(/^(?:fabricante|titular|marca|lab(?:oratorio)?)\s*[:=-]\s*(.+)$/i);
    if (fabLine && !result.fabricante) result.fabricante = fabLine[1].trim();

    const ingLine = trimmed.match(/^(?:i\.?a\.?|ingrediente(?:\s+activo)?)\s*[:=-]\s*(.+)$/i);
    if (ingLine && !result.ingredienteActivo) result.ingredienteActivo = ingLine[1].trim();
  }

  // If plain text without URL/JSON/KV looks like a product name or code
  if (
    !result.nombreComercial &&
    !result.url &&
    !rawText.startsWith('{') &&
    !/^\(01\)/.test(rawText) &&
    !/^\d{8,14}$/.test(rawText)
  ) {
    const cleanLine = rawText
      .replace(/^(?:reg(?:istro)?\.?\s*sag|sag)\s*(?:n[°ºo.]?|#|:|-)?\s*\S+/i, '')
      .trim();
    if (cleanLine.length >= 2 && cleanLine.length <= 80) {
      result.nombreComercial = cleanLine;
    }
  }

  // 5. Match against existing bodega fitosanitaria
  const normRaw = normalizeToken(rawText);
  const sagDigits = normalizeSagDigits(result.numeroRegistroSAG);
  const normNombre = normalizeToken(result.nombreComercial);

  const byQr = inventario.find(
    (item) =>
      item.codigoQR &&
      (item.codigoQR.trim() === rawText ||
        (result.gtin && item.codigoQR.includes(result.gtin)))
  );
  if (byQr) {
    result.matchedInsumo = byQr;
    result.matchReason = 'codigo_qr';
  } else if (sagDigits) {
    const bySag = inventario.find(
      (item) => normalizeSagDigits(item.numeroRegistroSAG) === sagDigits
    );
    if (bySag) {
      result.matchedInsumo = bySag;
      result.matchReason = 'registro_sag';
    }
  }

  if (!result.matchedInsumo && (normNombre || normRaw)) {
    const query = normNombre || normRaw;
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
        result.matchedInsumo = byName;
        result.matchReason = 'nombre_comercial';
      }
    }
  }

  if (!result.matchedInsumo && result.lote) {
    const lotLow = result.lote.toLowerCase();
    const byLot = inventario.find(
      (item) => item.lote && item.lote.trim().toLowerCase() === lotLow
    );
    if (byLot) {
      result.matchedInsumo = byLot;
      result.matchReason = 'lote';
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

  return result;
}
