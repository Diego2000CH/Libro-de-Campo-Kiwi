import { gzipSync, gunzipSync, strFromU8, strToU8 } from 'fflate';
import { AppStateData, RegistroTermicoHuerto } from '../types/campo';
import {
  isIndexedDbAvailable,
  loadStateFromIndexedDb,
  saveStateToIndexedDb,
} from '../utils/indexedDbStorage';

// Credenciales oficiales provistas por el usuario
export const DEFAULT_BIN_ID = '6ad7b16dffd5d160537cefc6';
export const DEFAULT_MASTER_KEY = '$2a$10$g/sLJaV5/DFNZaxvcx30vOOjHCH2Zt/2zWfsJ34Apx959RD8Tug3W';

const LOCAL_STORAGE_KEY = 'fundo_la_cabana_app_data_v2';
const SYNC_CONFIG_KEY = 'fundo_la_cabana_cloud_config';
const JSONBIN_SAFE_MAX_BYTES = 96_000;
const AUTO_TERMICA_PREFIX = 'auto-om-';
const GZIP_ENVELOPE_FORMAT = 'flc_gz_v1';

interface JsonBinGzipEnvelope {
  __format: typeof GZIP_ENVELOPE_FORMAT;
  explotacion: {
    id: string;
    nombreFundo: string;
  };
  ultimaActualizacion?: string;
  rawBytes?: number;
  gzB64: string;
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function compressJsonToGzipB64(jsonStr: string): string {
  const compressed = gzipSync(strToU8(jsonStr), { level: 9 });
  return uint8ToBase64(compressed);
}

export function decompressJsonFromGzipB64(gzB64: string): string {
  const bytes = base64ToUint8(gzB64);
  return strFromU8(gunzipSync(bytes));
}

function encodeFuenteCode(fuente?: RegistroTermicoHuerto['fuenteDato']): string {
  if (fuente === 'Estación Predial') return 'E';
  if (fuente === 'Manual') return 'M';
  return 'O';
}

function decodeFuenteCode(code?: string): RegistroTermicoHuerto['fuenteDato'] {
  if (code === 'E') return 'Estación Predial';
  if (code === 'M') return 'Manual';
  return 'Open-Meteo';
}

function encodeAutoRow(r: RegistroTermicoHuerto): string {
  const tMin = typeof r.tempMinC === 'number' && Number.isFinite(r.tempMinC) ? r.tempMinC : '';
  const tMax = typeof r.tempMaxC === 'number' && Number.isFinite(r.tempMaxC) ? r.tempMaxC : '';
  const hf = Number.isFinite(r.horasFrioPeriodo) ? r.horasFrioPeriodo : 0;
  const gd = Number.isFinite(r.gradosDiaPeriodo) ? r.gradosDiaPeriodo : 0;
  const tBase = typeof r.tempBaseGddC === 'number' && Number.isFinite(r.tempBaseGddC) ? r.tempBaseGddC : 10;
  return `${r.fechaInicio}|${tMin}|${tMax}|${hf}|${gd}|${tBase}|${encodeFuenteCode(r.fuenteDato)}`;
}

function decodeAutoRows(compact: string): RegistroTermicoHuerto[] {
  if (!compact || typeof compact !== 'string') return [];
  const rows: RegistroTermicoHuerto[] = [];
  for (const raw of compact.split(';')) {
    if (!raw) continue;
    const parts = raw.split('|');
    const fechaInicio = (parts[0] || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaInicio)) continue;
    const tMin = parts[1] !== '' && parts[1] !== undefined ? Number(parts[1]) : undefined;
    const tMax = parts[2] !== '' && parts[2] !== undefined ? Number(parts[2]) : undefined;
    const hf = Number(parts[3]) || 0;
    const gd = Number(parts[4]) || 0;
    const tBase = parts[5] !== '' && parts[5] !== undefined ? Number(parts[5]) : 10;
    const fuente = decodeFuenteCode(parts[6]);

    rows.push({
      id: `${AUTO_TERMICA_PREFIX}${fechaInicio}`,
      periodicidad: 'diario',
      fechaInicio,
      fechaFin: fechaInicio,
      ...(typeof tMin === 'number' && Number.isFinite(tMin) ? { tempMinC: tMin } : {}),
      ...(typeof tMax === 'number' && Number.isFinite(tMax) ? { tempMaxC: tMax } : {}),
      tempBaseGddC: Number.isFinite(tBase) ? tBase : 10,
      diasPeriodo: 1,
      horasFrioPeriodo: hf,
      gradosDiaPeriodo: gd,
      fuenteDato: fuente,
    });
  }
  return rows;
}

export function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

function stripLargePhotoDataUrls(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripLargePhotoDataUrls);
  }
  if (value !== null && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (
        (k === 'fotoEvidenciaDataUrl' || k === 'evidenciaFotoDataUrl') &&
        typeof v === 'string' &&
        v.length > 2000
      ) {
        continue;
      }
      copy[k] = stripLargePhotoDataUrls(v);
    }
    return copy;
  }
  return value;
}

export function compactStateForJsonBin(
  data: AppStateData,
  options?: { keepAutoCount?: number; stripPushSubs?: boolean; stripPhotos?: boolean }
): Record<string, unknown> {
  const regs = Array.isArray(data.registrosTermicos) ? data.registrosTermicos : [];
  const manualRegs: RegistroTermicoHuerto[] = [];
  const autoRegs: RegistroTermicoHuerto[] = [];

  for (const r of regs) {
    if (r && typeof r.id === 'string' && r.id.startsWith(AUTO_TERMICA_PREFIX)) {
      autoRegs.push(r);
    } else if (r) {
      manualRegs.push(r);
    }
  }

  autoRegs.sort((a, b) => (b.fechaInicio || '').localeCompare(a.fechaInicio || ''));

  const subset =
    typeof options?.keepAutoCount === 'number'
      ? autoRegs.slice(0, options.keepAutoCount)
      : autoRegs;
  const compactStr = subset.map(encodeAutoRow).join(';');

  const nextHorasFrio = data.horasFrio
    ? {
        ...data.horasFrio,
        ...(compactStr ? { __autoTermicaCompact: compactStr } : {}),
      }
    : data.horasFrio;

  const nextAlertaUv =
    options?.stripPushSubs && data.alertaUvConfig
      ? { ...data.alertaUvConfig, pushSubscriptions: undefined }
      : data.alertaUvConfig;

  const basePayload: Record<string, unknown> = {
    ...data,
    horasFrio: nextHorasFrio,
    registrosTermicos: manualRegs,
    ...(nextAlertaUv ? { alertaUvConfig: nextAlertaUv } : {}),
    ultimaActualizacion: data.ultimaActualizacion || new Date().toISOString(),
  };

  return options?.stripPhotos
    ? (stripLargePhotoDataUrls(basePayload) as Record<string, unknown>)
    : basePayload;
}

export function packJsonBinEnvelope(data: AppStateData): Record<string, unknown> {
  const makeEnvelope = (candidate: Record<string, unknown>): JsonBinGzipEnvelope => {
    const json = JSON.stringify(candidate);
    const rawBytes = getUtf8ByteLength(json);
    const gzB64 = compressJsonToGzipB64(json);
    return {
      __format: GZIP_ENVELOPE_FORMAT,
      explotacion: {
        id: data.explotacion?.id || 'exp-huerto-real',
        nombreFundo: data.explotacion?.nombreFundo || 'Mi Huerto de Kiwis',
      },
      ultimaActualizacion:
        typeof candidate.ultimaActualizacion === 'string'
          ? candidate.ultimaActualizacion
          : new Date().toISOString(),
      rawBytes,
      gzB64,
    };
  };

  // Nivel 1: 100% de los datos sin pérdida comprimidos con Gzip (nivel 9)
  const fullCompact = compactStateForJsonBin(data);
  let envelope = makeEnvelope(fullCompact);
  if (getUtf8ByteLength(JSON.stringify(envelope)) <= JSONBIN_SAFE_MAX_BYTES) {
    return envelope as unknown as Record<string, unknown>;
  }

  // Nivel 2: Conservar todo salvo recortar caché Open-Meteo antigua si supera 96KB incluso comprimido
  for (const keepCount of [180, 90, 30, 0]) {
    envelope = makeEnvelope(
      compactStateForJsonBin(data, { keepAutoCount: keepCount, stripPushSubs: true })
    );
    if (getUtf8ByteLength(JSON.stringify(envelope)) <= JSONBIN_SAFE_MAX_BYTES) {
      return envelope as unknown as Record<string, unknown>;
    }
  }

  // Nivel 3: Último recurso solo para el espejo JSONBin (IndexedDB/Cloud SQL/Firestore conservan fotos)
  envelope = makeEnvelope(
    compactStateForJsonBin(data, { keepAutoCount: 0, stripPushSubs: true, stripPhotos: true })
  );
  return envelope as unknown as Record<string, unknown>;
}

export function unpackJsonBinRecord(rawRecord: unknown): AppStateData | null {
  if (!rawRecord || typeof rawRecord !== 'object') return null;
  const obj = rawRecord as Record<string, unknown>;

  if (obj.__format === GZIP_ENVELOPE_FORMAT && typeof obj.gzB64 === 'string') {
    const jsonStr = decompressJsonFromGzipB64(obj.gzB64);
    const parsed = JSON.parse(jsonStr) as AppStateData;
    return expandStateFromJsonBin(parsed);
  }

  if (obj.explotacion) {
    return expandStateFromJsonBin(obj as unknown as AppStateData);
  }

  return null;
}

export function expandStateFromJsonBin(raw: AppStateData): AppStateData {
  if (!raw || typeof raw !== 'object') return raw;
  const hfAny = raw.horasFrio as (AppStateData['horasFrio'] & { __autoTermicaCompact?: string }) | undefined;
  if (!hfAny || typeof hfAny.__autoTermicaCompact !== 'string') {
    return raw;
  }

  const compactStr = hfAny.__autoTermicaCompact;
  const { __autoTermicaCompact: _removed, ...cleanHorasFrio } = hfAny;
  const decodedAuto = decodeAutoRows(compactStr);
  const existingRegs = Array.isArray(raw.registrosTermicos) ? raw.registrosTermicos : [];
  const existingIds = new Set(existingRegs.map((r) => r.id));

  const mergedRegs = [...existingRegs];
  for (const r of decodedAuto) {
    if (!existingIds.has(r.id)) {
      mergedRegs.push(r);
    }
  }
  mergedRegs.sort(
    (a, b) =>
      (b.fechaInicio || '').localeCompare(a.fechaInicio || '') ||
      (b.fechaFin || b.fechaInicio || '').localeCompare(a.fechaFin || a.fechaInicio || '')
  );

  return {
    ...raw,
    horasFrio: cleanHorasFrio,
    registrosTermicos: mergedRegs,
  };
}

export interface StorageCompressionStats {
  rawJsonBytes: number;
  compactJsonBytes: number;
  gzipJsonBinBytes: number;
  compressionRatioPct: number;
  jsonBinLimitBytes: number;
  jsonBinUsagePct: number;
  firestoreLimitBytes: number;
  firestoreUsagePct: number;
  indexedDbSupported: boolean;
}

export function measureStorageStats(data: AppStateData): StorageCompressionStats {
  const rawJsonBytes = getUtf8ByteLength(JSON.stringify(data));
  const compactJsonBytes = getUtf8ByteLength(JSON.stringify(compactStateForJsonBin(data)));
  const envelope = packJsonBinEnvelope(data);
  const gzipJsonBinBytes = getUtf8ByteLength(JSON.stringify(envelope));
  const compressionRatioPct =
    rawJsonBytes > 0
      ? Math.max(0, Math.round(((rawJsonBytes - gzipJsonBinBytes) / rawJsonBytes) * 100))
      : 0;

  const jsonBinLimitBytes = 102_400; // 100 KB
  const firestoreLimitBytes = 1_048_576; // 1 MB
  const effectiveFirestoreBytes =
    rawJsonBytes > 850_000 ? compactJsonBytes : rawJsonBytes;

  return {
    rawJsonBytes,
    compactJsonBytes,
    gzipJsonBinBytes,
    compressionRatioPct,
    jsonBinLimitBytes,
    jsonBinUsagePct: Math.min(100, Math.round((gzipJsonBinBytes / jsonBinLimitBytes) * 100)),
    firestoreLimitBytes,
    firestoreUsagePct: Math.min(100, Math.round((effectiveFirestoreBytes / firestoreLimitBytes) * 100)),
    indexedDbSupported: isIndexedDbAvailable(),
  };
}

export interface CloudConfig {
  binId: string;
  masterKey: string;
  autoSync: boolean;
  lastSyncTime: string | null;
  lastSyncStatus: 'success' | 'error' | 'idle';
  lastErrorMsg?: string;
}

export function getCloudConfig(): CloudConfig {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        binId: parsed.binId || DEFAULT_BIN_ID,
        masterKey: parsed.masterKey || DEFAULT_MASTER_KEY,
        autoSync: parsed.autoSync !== false,
        lastSyncTime: parsed.lastSyncTime || null,
        lastSyncStatus: parsed.lastSyncStatus || 'idle',
        lastErrorMsg: parsed.lastErrorMsg
      };
    }
  } catch (e) {
    console.warn('Error leyendo configuración de nube:', e);
  }

  return {
    binId: DEFAULT_BIN_ID,
    masterKey: DEFAULT_MASTER_KEY,
    autoSync: true,
    lastSyncTime: null,
    lastSyncStatus: 'idle'
  };
}

export function saveCloudConfig(config: Partial<CloudConfig>): CloudConfig {
  const current = getCloudConfig();
  const updated: CloudConfig = { ...current, ...config };
  try {
    localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(updated));
  } catch (e) {
    console.warn('Error guardando configuración de nube:', e);
  }
  return updated;
}

/**
 * Carga los datos desde la Nube (JSONBin.io con descompresión Gzip automática)
 */
export async function loadDataFromCloud(): Promise<{ data: AppStateData | null; source: 'cloud' | 'local'; offline?: boolean; error?: string }> {
  const config = getCloudConfig();
  const binId = config.binId.trim();
  const masterKey = config.masterKey.trim();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const local = await loadDataFromDeviceStorage();
    return { data: local, source: 'local', offline: true, error: 'Sin conexión a internet (usando respaldo local)' };
  }

  if (!binId) {
    const local = await loadDataFromDeviceStorage();
    return { data: local, source: 'local', error: 'No hay Bin ID configurado' };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000);

    const res = await fetch(`https://api.jsonbin.io/v3/b/${binId}/latest`, {
      method: 'GET',
      headers: {
        'X-Master-Key': masterKey,
        'Content-Type': 'application/json'
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`JSONBin error ${res.status}: ${res.statusText}`);
    }

    const json = await res.json();
    const rawRecord = json.record ? json.record : json;
    const record = unpackJsonBinRecord(rawRecord);

    if (record && record.explotacion) {
      saveCloudConfig({
        lastSyncTime: new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        lastSyncStatus: 'success',
        lastErrorMsg: undefined
      });
      saveDataToLocalStorage(record);
      return { data: record, source: 'cloud' };
    } else {
      const local = await loadDataFromDeviceStorage();
      return { data: local, source: 'local', error: 'El bin en la nube no contiene datos estructurados del fundo' };
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error de conexión';
    console.warn('Fallo al obtener datos de la nube, usando respaldo local:', err);
    saveCloudConfig({
      lastSyncStatus: 'error',
      lastErrorMsg: message
    });
    const local = await loadDataFromDeviceStorage();
    return { data: local, source: 'local', error: message };
  }
}

/**
 * Guarda los datos en la Nube (JSONBin.io comprimido Gzip) y en IndexedDB + LocalStorage
 */
export async function saveDataToCloud(data: AppStateData): Promise<{ success: boolean; offline?: boolean; error?: string }> {
  saveDataToLocalStorage(data);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { success: false, offline: true, error: 'Sin conexión a internet (guardado localmente)' };
  }

  const config = getCloudConfig();
  const binId = config.binId.trim();
  const masterKey = config.masterKey.trim();

  if (!binId || !config.autoSync) {
    return { success: true };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const payload = packJsonBinEnvelope(data);

    const res = await fetch(`https://api.jsonbin.io/v3/b/${binId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Master-Key': masterKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      let detail = res.statusText;
      try {
        const errText = await res.text();
        if (errText) detail = errText;
      } catch {
        // Ignorar
      }
      throw new Error(`HTTP ${res.status}: ${detail}`);
    }

    saveCloudConfig({
      lastSyncTime: new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      lastSyncStatus: 'success',
      lastErrorMsg: undefined
    });

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al sincronizar con la nube';
    console.warn('No se pudo sincronizar respaldo JSONBin (respaldo local activo):', message);
    saveCloudConfig({
      lastSyncStatus: 'error',
      lastErrorMsg: message
    });
    return { success: false, error: message };
  }
}

export function loadDataFromLocalStorage(): AppStateData | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      return unpackJsonBinRecord(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('Error leyendo localStorage:', e);
  }
  return null;
}

export async function loadDataFromDeviceStorage(): Promise<AppStateData | null> {
  const lsData = loadDataFromLocalStorage();
  const idbRaw = await loadStateFromIndexedDb();
  const idbData = idbRaw ? expandStateFromJsonBin(idbRaw) : null;

  if (lsData && !idbData) return lsData;
  if (idbData && !lsData) return idbData;
  if (!lsData && !idbData) return null;

  const tsLs = Date.parse(lsData?.ultimaActualizacion || '') || 0;
  const tsIdb = Date.parse(idbData?.ultimaActualizacion || '') || 0;
  return tsIdb >= tsLs ? idbData : lsData;
}

export function saveDataToLocalStorage(data: AppStateData): void {
  // Siempre persistir en IndexedDB (cientos de MB libres en iPhone/Desktop)
  void saveStateToIndexedDb(data);

  // Espejo rápido en localStorage; si supera el límite (~5MB), guardar versión compacta
  try {
    const json = JSON.stringify(data);
    localStorage.setItem(LOCAL_STORAGE_KEY, json);
  } catch {
    try {
      const compactEnvelope = packJsonBinEnvelope(data);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(compactEnvelope));
    } catch (e) {
      console.warn('localStorage lleno; los datos siguen guardados en IndexedDB y en la nube:', e);
    }
  }
}
