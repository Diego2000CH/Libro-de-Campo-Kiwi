import { AppStateData, RegistroTermicoHuerto } from '../types/campo';

// Credenciales oficiales provistas por el usuario
export const DEFAULT_BIN_ID = '6ad7b16dffd5d160537cefc6';
export const DEFAULT_MASTER_KEY = '$2a$10$g/sLJaV5/DFNZaxvcx30vOOjHCH2Zt/2zWfsJ34Apx959RD8Tug3W';

const LOCAL_STORAGE_KEY = 'fundo_la_cabana_app_data_v2';
const SYNC_CONFIG_KEY = 'fundo_la_cabana_cloud_config';
const JSONBIN_SAFE_MAX_BYTES = 96_000;
const AUTO_TERMICA_PREFIX = 'auto-om-';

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

function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

export function compactStateForJsonBin(data: AppStateData): Record<string, unknown> {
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

  const buildCandidate = (autoSubset: RegistroTermicoHuerto[], stripPushSubs: boolean): Record<string, unknown> => {
    const compactStr = autoSubset.map(encodeAutoRow).join(';');
    const nextHorasFrio = data.horasFrio
      ? {
          ...data.horasFrio,
          ...(compactStr ? { __autoTermicaCompact: compactStr } : {}),
        }
      : data.horasFrio;

    const nextAlertaUv =
      stripPushSubs && data.alertaUvConfig
        ? { ...data.alertaUvConfig, pushSubscriptions: undefined }
        : data.alertaUvConfig;

    return {
      ...data,
      horasFrio: nextHorasFrio,
      registrosTermicos: manualRegs,
      ...(nextAlertaUv ? { alertaUvConfig: nextAlertaUv } : {}),
      ultimaActualizacion: new Date().toISOString(),
    };
  };

  let candidate = buildCandidate(autoRegs, false);
  if (getUtf8ByteLength(JSON.stringify(candidate)) <= JSONBIN_SAFE_MAX_BYTES) {
    return candidate;
  }

  candidate = buildCandidate(autoRegs, true);
  if (getUtf8ByteLength(JSON.stringify(candidate)) <= JSONBIN_SAFE_MAX_BYTES) {
    return candidate;
  }

  // Si aún supera 96KB por historial muy grande, conservar los últimos N días en JSONBin
  // (Open-Meteo Archive regenera automáticamente los días previos al abrir la app)
  for (const keepCount of [90, 45, 14, 0]) {
    candidate = buildCandidate(autoRegs.slice(0, keepCount), true);
    if (getUtf8ByteLength(JSON.stringify(candidate)) <= JSONBIN_SAFE_MAX_BYTES) {
      return candidate;
    }
  }

  return candidate;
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
 * Carga los datos desde la Nube (JSONBin.io)
 */
export async function loadDataFromCloud(): Promise<{ data: AppStateData | null; source: 'cloud' | 'local'; offline?: boolean; error?: string }> {
  const config = getCloudConfig();
  const binId = config.binId.trim();
  const masterKey = config.masterKey.trim();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const local = loadDataFromLocalStorage();
    return { data: local, source: 'local', offline: true, error: 'Sin conexión a internet (usando respaldo local)' };
  }

  if (!binId) {
    const local = loadDataFromLocalStorage();
    return { data: local, source: 'local', error: 'No hay Bin ID configurado' };
  }

  try {
    // Timeout de 9 segundos para terrenos con conectividad móvil lenta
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
    // JSONBin devuelve `{ record: { ... }, metadata: { ... } }`
    const rawRecord = json.record ? json.record : json;

    if (rawRecord && rawRecord.explotacion) {
      const record = expandStateFromJsonBin(rawRecord as AppStateData);
      saveCloudConfig({
        lastSyncTime: new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        lastSyncStatus: 'success',
        lastErrorMsg: undefined
      });
      // Guardar también copia local como respaldo
      saveDataToLocalStorage(record);
      return { data: record, source: 'cloud' };
    } else {
      // El bin existe pero está vacío o con formato previo
      const local = loadDataFromLocalStorage();
      return { data: local, source: 'local', error: 'El bin en la nube no contiene datos estructurados del fundo' };
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error de conexión';
    console.warn('Fallo al obtener datos de la nube, usando respaldo local:', err);
    saveCloudConfig({
      lastSyncStatus: 'error',
      lastErrorMsg: message
    });
    const local = loadDataFromLocalStorage();
    return { data: local, source: 'local', error: message };
  }
}

/**
 * Guarda los datos en la Nube (JSONBin.io) y en LocalStorage
 */
export async function saveDataToCloud(data: AppStateData): Promise<{ success: boolean; offline?: boolean; error?: string }> {
  // Primero guardamos siempre en localStorage de forma instantánea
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

    const payload = compactStateForJsonBin(data);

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
        // Ignorar si no se puede leer el cuerpo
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
      return expandStateFromJsonBin(JSON.parse(raw) as AppStateData);
    }
  } catch (e) {
    console.warn('Error leyendo localStorage:', e);
  }
  return null;
}

export function saveDataToLocalStorage(data: AppStateData): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Error guardando en localStorage:', e);
  }
}
