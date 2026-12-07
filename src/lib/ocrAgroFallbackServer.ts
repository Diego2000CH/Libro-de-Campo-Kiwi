import fs from 'fs';
import os from 'os';
import path from 'path';
import { createWorker, type Worker } from 'tesseract.js';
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
      return tok.replace(/0/g, 'o').replace(/1/g, 'i').replace(/5/g, 's');
    })
    .join(' ');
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

function extractLotAndExpFromOcr(raw: string): {
  lote?: string;
  fechaVencimiento?: string;
} {
  const loteM = raw.match(/\b(?:lote|lot|batch|lt)\s*[:=#-]?\s*([A-Za-z0-9._-]{3,20})/i);
  const ymdM = raw.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])(?:[-/](0?[1-9]|[12]\d|3[01]))?\b/);
  const dmyM = raw.match(/\b(?:0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})\b/);
  const myM = raw.match(/\b(0?[1-9]|1[0-2])[-/](20\d{2})\b/);

  let fechaVencimiento: string | undefined;
  if (ymdM) {
    fechaVencimiento = ymdM[3]
      ? `${ymdM[1]}-${ymdM[2].padStart(2, '0')}-${ymdM[3].padStart(2, '0')}`
      : `${ymdM[1]}-${ymdM[2].padStart(2, '0')}`;
  } else if (dmyM) {
    fechaVencimiento = `${dmyM[3]}-${dmyM[2].padStart(2, '0')}`;
  } else if (myM) {
    fechaVencimiento = `${myM[2]}-${myM[1].padStart(2, '0')}`;
  }

  return {
    lote: loteM?.[1]?.trim(),
    fechaVencimiento,
  };
}

export function matchCatalogoChileFromOcr(ocrText: string) {
  const baseNorm = normalizeOcrText(ocrText);
  if (baseNorm.length < 3) return null;
  const norm = ` ${baseNorm} `;
  const normDeconf = ` ${deconfuseOcrText(baseNorm)} `;

  let best: { entry: (typeof CATALOGO_AGROQUIMICOS_CHILE)[number]; alias: string; score: number } | null = null;
  for (const entry of CATALOGO_AGROQUIMICOS_CHILE) {
    for (const aliasRaw of entry.aliases) {
      const alias = normalizeOcrText(aliasRaw);
      if (alias.length < 3) continue;
      const exactHit = norm.includes(` ${alias} `);
      const deconfHit = !exactHit && alias.length >= 4 && normDeconf.includes(` ${alias} `);
      if (exactHit || deconfHit) {
        const sc = (exactHit ? 550 : 480) + alias.length * 15;
        if (!best || sc > best.score) {
          best = { entry, alias: aliasRaw, score: sc };
        }
      }
    }
  }
  return best;
}

async function recognizeSinglePass(imgBuf: Buffer, rotateRadians?: number): Promise<string> {
  return enqueueOcrTask(async () => {
    const worker = await getOcrWorker();
    const timeoutPromise = new Promise<string>((resolve) =>
      setTimeout(() => resolve(''), 12000)
    );
    const recognizePromise = worker
      .recognize(imgBuf, rotateRadians ? { rotateRadians } : undefined)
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

  const evaluateText = async (text: string) => {
    if (!text || text.trim().length < 3) return null;
    if (text.length > bestRawText.length) bestRawText = text;
    const packaging = extractPackagingFromOcr(text);
    const lotExp = extractLotAndExpFromOcr(text);
    const sagMatch = await findBestSagMatchFromOcrText(text);
    if (sagMatch) {
      return {
        identificado: true,
        ocrText: text,
        sagMatch,
        catalogoMatch: null,
        packaging,
        lotExp,
      };
    }
    const catalogoMatch = matchCatalogoChileFromOcr(text);
    if (catalogoMatch) {
      return {
        identificado: true,
        ocrText: text,
        sagMatch: null,
        catalogoMatch,
        packaging,
        lotExp,
      };
    }
    return null;
  };

  // Pase 1: orientación normal (horizontal)
  const uprightText = await recognizeSinglePass(imgBuf);
  const uprightMatch = await evaluateText(uprightText);
  if (uprightMatch) return uprightMatch;

  // Pase 2 y 3: envases verticales o fotografías tomadas de lado (-90° y +90°)
  for (const angle of [-Math.PI / 2, Math.PI / 2]) {
    const rotText = await recognizeSinglePass(imgBuf, angle);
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
