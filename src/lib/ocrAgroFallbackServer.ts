import fs from 'fs';
import os from 'os';
import path from 'path';
import { createWorker, PSM, type Worker } from 'tesseract.js';
import type { ServerQrResolveResult } from './agroquimicoLookupServer.ts';
import { findBestSagMatchFromOcrText } from './sagRegistryServer.ts';
import { CATALOGO_AGROQUIMICOS_CHILE } from '../utils/agroquimicosCatalogo.ts';

let sharedWorkerPromise: Promise<Worker> | null = null;
let workerQueue: Promise<unknown> = Promise.resolve();

async function getOcrWorker(): Promise<Worker> {
  if (!sharedWorkerPromise) {
    const cacheDir = path.join(os.tmpdir(), 'tess-cache');
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
    } catch {
      // Ignore mkdir failure if tmpdir is restricted
    }
    sharedWorkerPromise = createWorker('eng', 1, {
      cachePath: cacheDir,
    }).catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

export async function prewarmOcrWorker(): Promise<void> {
  try {
    await getOcrWorker();
  } catch {
    // Non-fatal prewarm failure
  }
}

function enqueueOcrTask<T>(task: () => Promise<T>): Promise<T> {
  const next = workerQueue.then(task, task);
  workerQueue = next.catch(() => undefined);
  return next;
}

function normalizeOcrText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_/.,()+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function deconfuseOcrText(normText: string): string {
  return normText
    .split(' ')
    .map((tok) => {
      if (!tok || /^\d+$/.test(tok)) return tok;
      return tok
        .replace(/0/g, 'o')
        .replace(/1/g, 'i')
        .replace(/5/g, 's')
        .replace(/7/g, 't')
        .replace(/rn/g, 'm');
    })
    .join(' ');
}

function levenshteinBoundedOcr(a: string, b: string, maxDist = 2): number {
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

function extractPackagingFromOcr(raw: string): {
  cantidadSugerida?: number;
  unidadSugerida?: ServerQrResolveResult['unidadSugerida'];
} {
  const m = raw.match(
    /\b(\d+(?:[.,]\d+)?)\s*(kg|kilos?|kilogramos?|litros?|lts?|lt|l|cc|ml|mililitros?|grs?|gramos?|g)\b/i
  );
  if (!m) return {};
  const qty = Number(String(m[1]).replace(',', '.'));
  const unitRaw = m[2].toLowerCase();
  let unidad: ServerQrResolveResult['unidadSugerida'];
  if (unitRaw === 'kg' || unitRaw.startsWith('kilo')) unidad = 'Kg';
  else if (unitRaw === 'l' || unitRaw === 'lt' || unitRaw === 'lts' || unitRaw.startsWith('litro'))
    unidad = 'Litros';
  else if (unitRaw === 'cc') unidad = 'cc';
  else if (unitRaw === 'ml' || unitRaw.startsWith('mililitro')) unidad = 'ml';
  else if (unitRaw === 'g' || unitRaw.startsWith('gr')) unidad = 'gramos';
  return {
    cantidadSugerida: Number.isFinite(qty) && qty > 0 ? qty : undefined,
    unidadSugerida: unidad,
  };
}

function normalizeOcrDateCandidate(raw?: string): { iso: string; sortKey: number } | undefined {
  if (!raw) return undefined;
  const clean = raw.trim();

  const ymd = clean.match(/^(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])$/);
  if (ymd) {
    const y = Number(ymd[1]);
    const m = ymd[2].padStart(2, '0');
    const d = ymd[3].padStart(2, '0');
    return { iso: `${y}-${m}-${d}`, sortKey: y * 10000 + Number(m) * 100 + Number(d) };
  }

  const dmy = clean.match(/^(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})$/);
  if (dmy) {
    const y = Number(dmy[3]);
    const m = dmy[2].padStart(2, '0');
    const d = dmy[1].padStart(2, '0');
    return { iso: `${y}-${m}-${d}`, sortKey: y * 10000 + Number(m) * 100 + Number(d) };
  }

  const ym = clean.match(/^(20\d{2})[-/](0?[1-9]|1[0-2])$/);
  if (ym) {
    const y = Number(ym[1]);
    const m = ym[2].padStart(2, '0');
    return { iso: `${y}-${m}`, sortKey: y * 10000 + Number(m) * 100 + 1 };
  }

  const my = clean.match(/^(0?[1-9]|1[0-2])[-/](20\d{2})$/);
  if (my) {
    const y = Number(my[2]);
    const m = my[1].padStart(2, '0');
    return { iso: `${y}-${m}`, sortKey: y * 10000 + Number(m) * 100 + 1 };
  }

  const my2 = clean.match(/^(0?[1-9]|1[0-2])[-/](\d{2})$/);
  if (my2) {
    const y = Number(`20${my2[2]}`);
    const m = my2[1].padStart(2, '0');
    return { iso: `${y}-${m}`, sortKey: y * 10000 + Number(m) * 100 + 1 };
  }

  return undefined;
}

export function extractLotAndExpFromOcr(raw: string): {
  lote?: string;
  fechaElaboracion?: string;
  fechaVencimiento?: string;
} {
  const loteM = raw.match(/\b(?:lote|lot|batch|lt)\s*[:=#-]?\s*([A-Za-z0-9._-]{3,20})/i);

  const fabLabelM = raw.match(
    /(?:f\.?\s*(?:fab|elab)|fab(?:ricaci[oó]n)?|elab(?:oraci[oó]n)?|mfg|mfd|prod(?:ucci[oó]n)?|fecha\s+de\s+(?:fab(?:ricaci[oó]n)?|elab(?:oraci[oó]n)?))\s*[:.#=-]?\s*([0-9]{1,4}[/-][0-9]{1,4}(?:[/-][0-9]{2,4})?)(?![0-9])/i
  );
  const expLabelM = raw.match(
    /(?:f\.?\s*v(?:enc)?|venc(?:imiento)?|exp(?:ira|iraci[oó]n)?|cad(?:ucidad)?|vto|use\s*by|best\s*before|fecha\s+de\s+venc(?:imiento)?)\s*[:.#=-]?\s*([0-9]{1,4}[/-][0-9]{1,4}(?:[/-][0-9]{2,4})?)(?![0-9])/i
  );

  let fechaElaboracion = normalizeOcrDateCandidate(fabLabelM?.[1])?.iso;
  let fechaVencimiento = normalizeOcrDateCandidate(expLabelM?.[1])?.iso;

  const dateTokenRegex =
    /\b(?:20\d{2}[-/](?:0?[1-9]|1[0-2])(?:[-/](?:0?[1-9]|[12]\d|3[01]))?|(?:0?[1-9]|[12]\d|3[01])[-/](?:0?[1-9]|1[0-2])[-/]20\d{2}|(?:0?[1-9]|1[0-2])[-/]20\d{2})\b/g;

  const allCandidates: { iso: string; sortKey: number }[] = [];
  const seenIso = new Set<string>();
  for (const m of raw.matchAll(dateTokenRegex)) {
    const parsed = normalizeOcrDateCandidate(m[0]);
    if (parsed && !seenIso.has(parsed.iso)) {
      seenIso.add(parsed.iso);
      allCandidates.push(parsed);
    }
  }
  allCandidates.sort((a, b) => a.sortKey - b.sortKey);

  if (allCandidates.length >= 2) {
    const earliest = allCandidates[0];
    const latest = allCandidates[allCandidates.length - 1];
    if (!fechaElaboracion && earliest.iso !== fechaVencimiento) {
      fechaElaboracion = earliest.iso;
    }
    if (!fechaVencimiento && latest.iso !== fechaElaboracion) {
      fechaVencimiento = latest.iso;
    }
  } else if (allCandidates.length === 1) {
    const only = allCandidates[0].iso;
    if (!fechaVencimiento && only !== fechaElaboracion) {
      fechaVencimiento = only;
    }
  }

  return {
    lote: loteM?.[1]?.trim(),
    fechaElaboracion,
    fechaVencimiento,
  };
}

const CONNECTOR_TOKENS = new Set(['de', 'del', 'la', 'el', 'y', 'en', 'con', 'para']);

export function matchCatalogoChileFromOcr(ocrText: string) {
  const baseNorm = normalizeOcrText(ocrText);
  if (baseNorm.length < 3) return null;
  if (
    baseNorm.includes('generativelanguage') ||
    baseNorm.includes('permission denied') ||
    baseNorm.includes('ingreso inteligente') ||
    baseNorm.includes('tomar nueva foto') ||
    baseNorm.includes('switch nordox boronatrocalcita')
  ) {
    return null;
  }
  const deconfText = deconfuseOcrText(baseNorm);
  const norm = ` ${baseNorm} `;
  const normDeconf = ` ${deconfText} `;

  const rawTokens = baseNorm.split(' ').filter((t) => t.length >= 3);
  const deconfTokens = deconfText.split(' ').filter((t) => t.length >= 3);
  const allOcrTokens = Array.from(new Set([...rawTokens, ...deconfTokens]));

  let best: { entry: (typeof CATALOGO_AGROQUIMICOS_CHILE)[number]; alias: string; score: number } | null = null;
  for (const entry of CATALOGO_AGROQUIMICOS_CHILE) {
    for (const aliasRaw of entry.aliases) {
      const alias = normalizeOcrText(aliasRaw);
      if (alias.length < 3) continue;
      const exactHit = norm.includes(` ${alias} `);
      const deconfHit = !exactHit && alias.length >= 4 && normDeconf.includes(` ${alias} `);
      if (exactHit || deconfHit) {
        const sc = (exactHit ? 620 : 540) + alias.length * 15;
        if (!best || sc > best.score) {
          best = { entry, alias: aliasRaw, score: sc };
        }
        continue;
      }

      // Tolerancia difusa por tokens para etiquetas curvas o con reflejo (ej. "amon10 cuaternar1o")
      const sigAliasTokens = alias
        .split(' ')
        .filter((t) => t.length >= 3 && !CONNECTOR_TOKENS.has(t));
      if (sigAliasTokens.length === 0) continue;

      const hasLongToken = sigAliasTokens.some((t) => t.length >= 6);
      if (!hasLongToken) continue;

      let matched = 0;
      let totalDist = 0;
      for (const at of sigAliasTokens) {
        if (allOcrTokens.includes(at)) {
          matched += 1;
          continue;
        }
        if (at.length >= 6) {
          const maxD = at.length >= 7 ? 2 : 1;
          let bestDist = maxD + 1;
          for (const ot of allOcrTokens) {
            const d = levenshteinBoundedOcr(at, ot, maxD);
            if (d === 2 && at[0] !== ot[0]) continue;
            if (d < bestDist) bestDist = d;
            if (bestDist === 0) break;
          }
          if (bestDist <= maxD) {
            matched += 1;
            totalDist += bestDist;
          }
        }
      }

      if (matched === sigAliasTokens.length) {
        const sc = 470 + alias.length * 10 - totalDist * 45;
        if (!best || sc > best.score) {
          best = { entry, alias: aliasRaw, score: sc };
        }
      }
    }
  }
  return best;
}

async function recognizeSinglePass(
  imgBuf: Buffer,
  options?: { rotateRadians?: number; psm?: PSM }
): Promise<string> {
  return enqueueOcrTask(async () => {
    const worker = await getOcrWorker();
    const targetPsm = options?.psm ?? PSM.AUTO;
    try {
      await worker.setParameters({ tessedit_pageseg_mode: targetPsm });
    } catch {
      // Ignore PSM param fallback errors
    }
    const timeoutPromise = new Promise<string>((resolve) =>
      setTimeout(() => resolve(''), 10000)
    );
    const recognizePromise = worker
      .recognize(
        imgBuf,
        options?.rotateRadians ? { rotateRadians: options.rotateRadians } : undefined
      )
      .then((res) => (res?.data?.text || '').trim())
      .catch(() => '');
    return Promise.race([recognizePromise, timeoutPromise]);
  });
}

export async function runLocalOcrTextExtraction(params: {
  base64Data: string;
  mimeType: string;
}): Promise<string> {
  const imgBuf = Buffer.from(params.base64Data, 'base64');
  if (imgBuf.length === 0) return '';
  return recognizeSinglePass(imgBuf);
}

export async function identificarProductoPorOcrFallback(params: {
  base64Data: string;
  mimeType: string;
  auxBase64Images?: string[];
}): Promise<{
  identificado: boolean;
  ocrText: string;
  sagMatch: Awaited<ReturnType<typeof findBestSagMatchFromOcrText>>;
  catalogoMatch: ReturnType<typeof matchCatalogoChileFromOcr>;
  packaging: ReturnType<typeof extractPackagingFromOcr>;
  lotExp: ReturnType<typeof extractLotAndExpFromOcr>;
}> {
  const imgBuf = Buffer.from(params.base64Data, 'base64');
  if (imgBuf.length === 0) {
    return {
      identificado: false,
      ocrText: '',
      sagMatch: null,
      catalogoMatch: null,
      packaging: {},
      lotExp: {},
    };
  }

  let bestRawText = '';
  const allCollectedTexts: string[] = [];

  const evaluateText = async (text: string) => {
    const clean = (text || '').trim();
    if (clean.length < 3) return null;
    allCollectedTexts.push(clean);
    if (clean.length > bestRawText.length) bestRawText = clean;
    const packaging = extractPackagingFromOcr(clean);
    const lotExp = extractLotAndExpFromOcr(clean);
    const sagMatch = await findBestSagMatchFromOcrText(clean);
    if (sagMatch) {
      return {
        identificado: true,
        ocrText: clean,
        sagMatch,
        catalogoMatch: null,
        packaging,
        lotExp,
      };
    }
    const catalogoMatch = matchCatalogoChileFromOcr(clean);
    if (catalogoMatch) {
      return {
        identificado: true,
        ocrText: clean,
        sagMatch: null,
        catalogoMatch,
        packaging,
        lotExp,
      };
    }
    return null;
  };

  // Pase 0: Recorte central / alto contraste y binarizado generado en el dispositivo
  const auxBufs = (params.auxBase64Images || [])
    .slice(0, 3)
    .map((b64) => Buffer.from(b64, 'base64'))
    .filter((b) => b.length > 100);

  for (const auxBuf of auxBufs) {
    const auxAutoText = await recognizeSinglePass(auxBuf, { psm: PSM.AUTO });
    const auxAutoMatch = await evaluateText(auxAutoText);
    if (auxAutoMatch) return auxAutoMatch;

    const auxSparseText = await recognizeSinglePass(auxBuf, { psm: PSM.SPARSE_TEXT });
    const auxSparseMatch = await evaluateText(auxSparseText);
    if (auxSparseMatch) return auxSparseMatch;
  }

  // Pase 1: Fotografía completa orientación normal (AUTO + SPARSE_TEXT para botellas curvas)
  const uprightText = await recognizeSinglePass(imgBuf, { psm: PSM.AUTO });
  const uprightMatch = await evaluateText(uprightText);
  if (uprightMatch) return uprightMatch;

  const sparseText = await recognizeSinglePass(imgBuf, { psm: PSM.SPARSE_TEXT });
  const sparseMatch = await evaluateText(sparseText);
  if (sparseMatch) return sparseMatch;

  // Pase 2: Combinar texto de todos los fragmentos leídos por si palabras o N° SAG salieron en distintos pases
  if (allCollectedTexts.length > 1) {
    const combinedText = Array.from(new Set(allCollectedTexts)).join('\n');
    const combinedSag = await findBestSagMatchFromOcrText(combinedText);
    if (combinedSag) {
      return {
        identificado: true,
        ocrText: combinedText,
        sagMatch: combinedSag,
        catalogoMatch: null,
        packaging: extractPackagingFromOcr(combinedText),
        lotExp: extractLotAndExpFromOcr(combinedText),
      };
    }
    const combinedCat = matchCatalogoChileFromOcr(combinedText);
    if (combinedCat) {
      return {
        identificado: true,
        ocrText: combinedText,
        sagMatch: null,
        catalogoMatch: combinedCat,
        packaging: extractPackagingFromOcr(combinedText),
        lotExp: extractLotAndExpFromOcr(combinedText),
      };
    }
  }

  // Pase 3: envases verticales o fotografías tomadas de lado (-90° y +90°)
  for (const angle of [-Math.PI / 2, Math.PI / 2]) {
    const rotTarget = auxBufs[0] || imgBuf;
    const rotText = await recognizeSinglePass(rotTarget, {
      rotateRadians: angle,
      psm: PSM.SPARSE_TEXT,
    });
    const rotMatch = await evaluateText(rotText);
    if (rotMatch) return rotMatch;
  }

  return {
    identificado: false,
    ocrText: bestRawText,
    sagMatch: null,
    catalogoMatch: null,
    packaging: bestRawText ? extractPackagingFromOcr(bestRawText) : {},
    lotExp: bestRawText ? extractLotAndExpFromOcr(bestRawText) : {},
  };
}
