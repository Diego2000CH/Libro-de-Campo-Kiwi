import {
  AppStateData,
  InsumoInventario,
  LoteInsumoBodega,
  PlanillaAuditoriaBPA,
} from '../types/campo';
import { roundAgroDecimal } from './numberPrecision';
import { sincronizarResumenLotesInsumo } from './fefoInventario';

export const OFFLINE_BASE_STATE_KEY = 'fundo_offline_base_state_v1';
export const OFFLINE_PENDING_QUEUE_KEY = 'fundo_offline_pending_queue_v1';

export interface PendingSyncChange {
  id: string;
  coleccionKey: string;
  modulo: string;
  accion: 'alta' | 'edicion' | 'baja';
  registroId: string;
  descripcion: string;
  timestamp: string;
  usuario?: string;
}

const MODULE_DESCRIPTORS: Array<{
  key: keyof AppStateData;
  modulo: string;
  labelOf: (item: Record<string, unknown>) => string;
}> = [
  {
    key: 'inventario',
    modulo: 'Bodega Fitosanitarios & Riego',
    labelOf: (x) => String(x.nombreComercial || 'Insumo'),
  },
  {
    key: 'ordenesTrabajo',
    modulo: 'Órdenes de Trabajo',
    labelOf: (x) =>
      `${String(x.codigoReceta || 'OT')} · ${String(
        (Array.isArray(x.parcelasNombres) && x.parcelasNombres[0]) ||
          x.nombreSectorNoKiwi ||
          x.nombreInsumo ||
          'Orden'
      )}`,
  },
  {
    key: 'labores',
    modulo: 'Cuaderno de Labores',
    labelOf: (x) =>
      `${String(x.tipoLabor || 'Labor')} · ${String(x.parcelaNombre || x.fecha || '')}`,
  },
  {
    key: 'sectoresRiego',
    modulo: 'Sectores de Riego',
    labelOf: (x) => `${String(x.nombre || `Sector ${x.id ?? ''}`)} (${String(x.ha ?? 0)} ha)`,
  },
  {
    key: 'turnosRiego',
    modulo: 'Turnos de Riego',
    labelOf: (x) => `${String(x.sectorNombre || 'Riego')} (${String(x.fecha || '')})`,
  },
  {
    key: 'registrosPozo',
    modulo: 'Control Pozo DGA',
    labelOf: (x) =>
      `${String(x.fecha || '')} · ${String(
        x.metrosCubicosExtraidos ?? x.lecturaFinalM3 ?? x.lecturaInicialM3 ?? ''
      )} m³`,
  },
  {
    key: 'parcelas',
    modulo: 'Cuarteles & Mapa',
    labelOf: (x) => String(x.nombre || 'Cuartel'),
  },
  {
    key: 'maquinarias',
    modulo: 'Maquinaria',
    labelOf: (x) => String(x.nombre || 'Equipo'),
  },
  {
    key: 'registrosMantencion',
    modulo: 'Mantenciones',
    labelOf: (x) => `${String(x.maquinariaNombre || 'Equipo')} (${String(x.fecha || '')})`,
  },
  {
    key: 'controlesHelada',
    modulo: 'Control de Heladas',
    labelOf: (x) => `${String(x.fecha || '')} · ${String(x.tipoHelada || 'Helada')}`,
  },
  {
    key: 'eventualidades',
    modulo: 'Eventualidades Climáticas',
    labelOf: (x) => `${String(x.fecha || '')} · ${String(x.tipo || 'Evento')}`,
  },
  {
    key: 'registrosTermicos',
    modulo: 'Horas Frío & GDD',
    labelOf: (x) => String(x.fechaInicio || 'Registro térmico'),
  },
  {
    key: 'fenologia',
    modulo: 'Fenología BBCH',
    labelOf: (x) => `${String(x.parcelaNombre || '')} · ${String(x.nombreEtapa || 'Etapa')}`,
  },
  {
    key: 'muestreosMadurez',
    modulo: 'Muestreos Madurez',
    labelOf: (x) => `${String(x.parcelaNombre || 'Cuartel')} (${String(x.fecha || '')})`,
  },
  {
    key: 'cosechasLote',
    modulo: 'Cosecha & Despacho',
    labelOf: (x) =>
      `${String(x.numeroGuiaDespacho || 'Guía')} · ${String(
        x.parcelaNombre || x.packingDestino || ''
      )}`,
  },
  {
    key: 'liquidacionesPacking',
    modulo: 'Liquidación Packing',
    labelOf: (x) =>
      String(x.numeroGuiaDespacho || x.packingExportadora || 'Liquidación'),
  },
  {
    key: 'analisisLaboratorio',
    modulo: 'Laboratorio',
    labelOf: (x) => `${String(x.tipo || 'Análisis')} · ${String(x.codigoInforme || '')}`,
  },
  {
    key: 'registrosEnvases',
    modulo: 'Triple Lavado Envases',
    labelOf: (x) => `${String(x.productoNombre || 'Envase')} (${String(x.fecha || '')})`,
  },
  {
    key: 'calibracionesEquipo',
    modulo: 'Calibraciones Equipos',
    labelOf: (x) => `${String(x.equipoNombre || 'Equipo')} (${String(x.fechaCalibracion || '')})`,
  },
  {
    key: 'tareasHuerto',
    modulo: 'Planificación & Tareas',
    labelOf: (x) => String(x.titulo || 'Tarea'),
  },
  {
    key: 'polinizacion',
    modulo: 'Polinización',
    labelOf: (x) => `${String(x.parcelaNombre || '')} (${String(x.fecha || '')})`,
  },
  {
    key: 'muestreosBrotacion',
    modulo: 'Brotación',
    labelOf: (x) => `${String(x.parcelaNombre || '')} (${String(x.fecha || '')})`,
  },
  {
    key: 'conteosBotones',
    modulo: 'Conteo Botones',
    labelOf: (x) => `${String(x.parcelaNombre || '')} (${String(x.fecha || '')})`,
  },
  {
    key: 'sincroniasFlorales',
    modulo: 'Sincronía Floral',
    labelOf: (x) => `${String(x.parcelaNombre || '')} (${String(x.fecha || '')})`,
  },
  {
    key: 'aplicacionesPolen',
    modulo: 'Polen Asistido',
    labelOf: (x) =>
      `${String(
        (Array.isArray(x.parcelasNombres) && x.parcelasNombres[0]) || 'Aplicación polen'
      )} (${String(x.fecha || '')})`,
  },
  {
    key: 'planesCargaRaleo',
    modulo: 'Carga & Raleo',
    labelOf: (x) =>
      `${String(x.parcelaNombre || '')} (${String(x.fechaPlanificacion || '')})`,
  },
  {
    key: 'evaluacionesCuajaSemillas',
    modulo: 'Cuaja & Semillas',
    labelOf: (x) => `${String(x.parcelaNombre || '')} (${String(x.fecha || '')})`,
  },
  {
    key: 'resumenesTemporada',
    modulo: 'Historial Temporadas',
    labelOf: (x) => String(x.temporada || 'Temporada'),
  },
  {
    key: 'lugares',
    modulo: 'Lugares del Predio',
    labelOf: (x) => String(x.nombre || 'Lugar'),
  },
  {
    key: 'estadosFenologicosPersonalizados',
    modulo: 'Catálogo Fenológico',
    labelOf: (x) => String(x.nombre || 'Estado'),
  },
  {
    key: 'usuarios',
    modulo: 'Equipo & Accesos',
    labelOf: (x) => String(x.nombre || 'Usuario'),
  },
];

const ARRAY_KEYS_SET = new Set<keyof AppStateData>(MODULE_DESCRIPTORS.map((m) => m.key));

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function stableStringify(val: unknown): string {
  if (Array.isArray(val)) {
    return `[${val.map(stableStringify).join(',')}]`;
  }
  if (isPlainObject(val)) {
    const keys = Object.keys(val).sort();
    return `{${keys
      .filter((k) => val[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stableStringify(val[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(val);
}

export function stableEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return a === b;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return a === b;
  return stableStringify(a) === stableStringify(b);
}

function stripTransientFieldsForDiff(state: Partial<AppStateData>): Partial<AppStateData> {
  const { ultimaActualizacion: _u, activeUserId: _a, clima: _c, ...rest } = state;
  return rest;
}

export function loadOfflineBaseState(): AppStateData | null {
  try {
    const raw = localStorage.getItem(OFFLINE_BASE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppStateData;
    return parsed && typeof parsed === 'object' && parsed.explotacion ? parsed : null;
  } catch {
    return null;
  }
}

export function saveOfflineBaseState(state: AppStateData): void {
  try {
    localStorage.setItem(OFFLINE_BASE_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar cuota si localStorage está al límite (respaldo principal sigue en IndexedDB)
  }
}

export function loadPendingSyncQueue(): PendingSyncChange[] {
  try {
    const raw = localStorage.getItem(OFFLINE_PENDING_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSyncChange[]) : [];
  } catch {
    return [];
  }
}

export function savePendingSyncQueue(queue: PendingSyncChange[]): void {
  try {
    if (queue.length === 0) {
      localStorage.removeItem(OFFLINE_PENDING_QUEUE_KEY);
    } else {
      localStorage.setItem(OFFLINE_PENDING_QUEUE_KEY, JSON.stringify(queue));
    }
  } catch {
    // Ignorar error de almacenamiento
  }
}

export function clearPendingOfflineQueue(): void {
  try {
    localStorage.removeItem(OFFLINE_PENDING_QUEUE_KEY);
  } catch {
    // Ignorar
  }
}

function diffIdCollection(
  coleccionKey: string,
  modulo: string,
  baseArr: Array<{ id?: string }>,
  localArr: Array<{ id?: string }>,
  labelOf: (item: Record<string, unknown>) => string,
  nowIso: string,
  usuario?: string
): PendingSyncChange[] {
  const baseMap = new Map<string, Record<string, unknown>>();
  const localMap = new Map<string, Record<string, unknown>>();

  for (const item of baseArr) {
    if (item && typeof item.id === 'string' && item.id) {
      baseMap.set(item.id, item as unknown as Record<string, unknown>);
    }
  }
  for (const item of localArr) {
    if (item && typeof item.id === 'string' && item.id) {
      localMap.set(item.id, item as unknown as Record<string, unknown>);
    }
  }

  const changes: PendingSyncChange[] = [];

  for (const [id, locItem] of localMap.entries()) {
    const baseItem = baseMap.get(id);
    if (!baseItem) {
      changes.push({
        id: `${coleccionKey}:${id}:alta`,
        coleccionKey,
        modulo,
        accion: 'alta',
        registroId: id,
        descripcion: labelOf(locItem),
        timestamp: nowIso,
        usuario,
      });
    } else if (!stableEqual(baseItem, locItem)) {
      changes.push({
        id: `${coleccionKey}:${id}:edicion`,
        coleccionKey,
        modulo,
        accion: 'edicion',
        registroId: id,
        descripcion: labelOf(locItem),
        timestamp: nowIso,
        usuario,
      });
    }
  }

  for (const [id, baseItem] of baseMap.entries()) {
    if (!localMap.has(id)) {
      changes.push({
        id: `${coleccionKey}:${id}:baja`,
        coleccionKey,
        modulo,
        accion: 'baja',
        registroId: id,
        descripcion: labelOf(baseItem),
        timestamp: nowIso,
        usuario,
      });
    }
  }

  return changes;
}

/**
 * Compara la última instantánea confirmada en la nube (`base`) contra el estado local (`local`)
 * para listar exactamente qué registros o módulos cambiaron sin señal.
 */
export function detectStateDiffChanges(
  base: AppStateData | null,
  local: AppStateData,
  usuario?: string
): PendingSyncChange[] {
  if (!base) return [];
  const nowIso = new Date().toISOString();
  const changes: PendingSyncChange[] = [];

  for (const desc of MODULE_DESCRIPTORS) {
    const bArr = Array.isArray(base[desc.key]) ? (base[desc.key] as Array<{ id?: string }>) : [];
    const lArr = Array.isArray(local[desc.key]) ? (local[desc.key] as Array<{ id?: string }>) : [];
    changes.push(
      ...diffIdCollection(
        String(desc.key),
        desc.modulo,
        bArr,
        lArr,
        desc.labelOf,
        nowIso,
        usuario
      )
    );
  }

  // Sub-colecciones dentro de planillaBpa (focos Psa, bioseguridad, ítems BPA)
  const baseBpa = base.planillaBpa;
  const localBpa = local.planillaBpa;
  if (localBpa || baseBpa) {
    changes.push(
      ...diffIdCollection(
        'planillaBpa.focosPsa',
        'Focos Psa',
        (baseBpa?.focosPsa || []) as Array<{ id?: string }>,
        (localBpa?.focosPsa || []) as Array<{ id?: string }>,
        (x) => `${String(x.parcelaNombre || 'Cuartel')} · ${String(x.sintoma || 'Foco Psa')}`,
        nowIso,
        usuario
      )
    );
    changes.push(
      ...diffIdCollection(
        'planillaBpa.bioseguridadLogs',
        'Bioseguridad & Tijeras',
        (baseBpa?.bioseguridadLogs || []) as Array<{ id?: string }>,
        (localBpa?.bioseguridadLogs || []) as Array<{ id?: string }>,
        (x) => `${String(x.elemento || 'Herramienta')} · ${String(x.productoNombre || '')}`,
        nowIso,
        usuario
      )
    );
    changes.push(
      ...diffIdCollection(
        'planillaBpa.items',
        'Auditoría BPA',
        (baseBpa?.items || []) as Array<{ id?: string }>,
        (localBpa?.items || []) as Array<{ id?: string }>,
        (x) => `${String(x.codigo || '')} · ${String(x.requisito || 'Punto BPA').slice(0, 48)}`,
        nowIso,
        usuario
      )
    );
  }

  // Objetos de configuración global
  const scalarModules: Array<{ key: keyof AppStateData; modulo: string; desc: string }> = [
    { key: 'explotacion', modulo: 'Datos del Predio', desc: 'Configuración general del fundo' },
    { key: 'horasFrio', modulo: 'Horas Frío & GDD', desc: 'Parámetros y acumulación térmica' },
    { key: 'configControlHeladas', modulo: 'Control de Heladas', desc: 'Umbrales y configuración de alertas' },
    { key: 'alertaUvConfig', modulo: 'Alertas UV', desc: 'Configuración de alertas radiación UV' },
    { key: 'auditoriaManual', modulo: 'Auditoría Manual', desc: 'Checks manuales BPA' },
  ];

  for (const s of scalarModules) {
    if (!stableEqual(base[s.key], local[s.key])) {
      changes.push({
        id: `${String(s.key)}:config:edicion`,
        coleccionKey: String(s.key),
        modulo: s.modulo,
        accion: 'edicion',
        registroId: String(s.key),
        descripcion: s.desc,
        timestamp: nowIso,
        usuario,
      });
    }
  }

  // Evitar ruido cuando solo difiere clima auto-refrescado o timestamp
  if (
    changes.length === 0 &&
    !stableEqual(stripTransientFieldsForDiff(base), stripTransientFieldsForDiff(local))
  ) {
    changes.push({
      id: 'general:state:edicion',
      coleccionKey: 'general',
      modulo: 'Registros del Predio',
      accion: 'edicion',
      registroId: 'general',
      descripcion: 'Actualización de parámetros de campo',
      timestamp: nowIso,
      usuario,
    });
  }

  return changes;
}

function mergeRecordFields<T extends Record<string, unknown>>(
  base: T,
  local: T,
  remote: T
): T {
  const keys = new Set<string>([
    ...Object.keys(base),
    ...Object.keys(local),
    ...Object.keys(remote),
  ]);
  const out: Record<string, unknown> = {};

  for (const k of keys) {
    const bv = base[k];
    const lv = local[k];
    const rv = remote[k];

    const localChanged = !stableEqual(bv, lv);
    const remoteChanged = !stableEqual(bv, rv);

    if (localChanged && !remoteChanged) {
      if (lv !== undefined) out[k] = lv;
    } else if (!localChanged && remoteChanged) {
      if (rv !== undefined) out[k] = rv;
    } else if (!localChanged && !remoteChanged) {
      if (rv !== undefined) out[k] = rv;
    } else {
      // Ambos modificaron la misma propiedad
      if (isPlainObject(bv) && isPlainObject(lv) && isPlainObject(rv)) {
        out[k] = mergeRecordFields(bv, lv, rv);
      } else if (lv !== undefined) {
        out[k] = lv;
      } else if (rv !== undefined) {
        out[k] = rv;
      }
    }
  }

  return out as T;
}

function mergeLoteInventoryItem(
  baseLote: LoteInsumoBodega,
  localLote: LoteInsumoBodega,
  remoteLote: LoteInsumoBodega
): LoteInsumoBodega {
  const merged = mergeRecordFields(
    baseLote as unknown as Record<string, unknown>,
    localLote as unknown as Record<string, unknown>,
    remoteLote as unknown as Record<string, unknown>
  ) as unknown as LoteInsumoBodega;

  const baseQty = Number(baseLote.stockActual) || 0;
  const localQty = Number(localLote.stockActual) || 0;
  const remoteQty = Number(remoteLote.stockActual) || 0;
  const deltaLocal = localQty - baseQty;
  const deltaRemote = remoteQty - baseQty;

  if (deltaLocal !== 0 && deltaRemote !== 0) {
    merged.stockActual = Math.max(0, roundAgroDecimal(baseQty + deltaLocal + deltaRemote, 4));
  }
  return merged;
}

function mergeInsumoItem(
  base: InsumoInventario,
  local: InsumoInventario,
  remote: InsumoInventario
): InsumoInventario {
  const merged = mergeRecordFields(
    base as unknown as Record<string, unknown>,
    local as unknown as Record<string, unknown>,
    remote as unknown as Record<string, unknown>
  ) as unknown as InsumoInventario;

  // Fusión algebraica de deltas en stock actual y consumo acumulado
  const baseStock = Number(base.stockActual) || 0;
  const localStock = Number(local.stockActual) || 0;
  const remoteStock = Number(remote.stockActual) || 0;
  const deltaStockLocal = localStock - baseStock;
  const deltaStockRemote = remoteStock - baseStock;

  if (deltaStockLocal !== 0 && deltaStockRemote !== 0) {
    merged.stockActual = Math.max(
      0,
      roundAgroDecimal(baseStock + deltaStockLocal + deltaStockRemote, 4)
    );
  }

  const baseCons = Number(base.consumoHistoricoAcumulado) || 0;
  const localCons = Number(local.consumoHistoricoAcumulado) || 0;
  const remoteCons = Number(remote.consumoHistoricoAcumulado) || 0;
  const deltaConsLocal = localCons - baseCons;
  const deltaConsRemote = remoteCons - baseCons;
  if (deltaConsLocal !== 0 && deltaConsRemote !== 0) {
    merged.consumoHistoricoAcumulado = Math.max(
      0,
      roundAgroDecimal(baseCons + deltaConsLocal + deltaConsRemote, 4)
    );
  }

  // Fusión granular por lote si existen lotes
  if (Array.isArray(base.lotes) || Array.isArray(local.lotes) || Array.isArray(remote.lotes)) {
    const mergedLotes = mergeIdArray(
      base.lotes || [],
      local.lotes || [],
      remote.lotes || [],
      mergeLoteInventoryItem
    );
    merged.lotes = mergedLotes;
    if (mergedLotes.length > 0 && (deltaStockLocal !== 0 || deltaStockRemote !== 0)) {
      return sincronizarResumenLotesInsumo(merged);
    }
  }

  return merged;
}

function mergeIdArray<T extends { id: string }>(
  baseArr: T[] = [],
  localArr: T[] = [],
  remoteArr: T[] = [],
  customConflictResolver?: (b: T, l: T, r: T) => T
): T[] {
  const baseMap = new Map<string, T>();
  const localMap = new Map<string, T>();
  const remoteMap = new Map<string, T>();

  for (const it of baseArr) if (it?.id) baseMap.set(it.id, it);
  for (const it of localArr) if (it?.id) localMap.set(it.id, it);
  for (const it of remoteArr) if (it?.id) remoteMap.set(it.id, it);

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const it of localArr) {
    if (it?.id && !seen.has(it.id)) {
      seen.add(it.id);
      orderedIds.push(it.id);
    }
  }
  for (const it of remoteArr) {
    if (it?.id && !seen.has(it.id)) {
      seen.add(it.id);
      orderedIds.push(it.id);
    }
  }

  const out: T[] = [];
  for (const id of orderedIds) {
    const b = baseMap.get(id);
    const l = localMap.get(id);
    const r = remoteMap.get(id);

    if (!b && l && !r) {
      // Alta local offline
      out.push(l);
      continue;
    }
    if (!b && !l && r) {
      // Alta remota de otro usuario
      out.push(r);
      continue;
    }
    if (!b && l && r) {
      out.push(stableEqual(l, r) ? r : l);
      continue;
    }

    if (b && !l && r) {
      // Eliminado localmente: si remoto también lo editó, preservar edición remota; si remoto no lo tocó, respetar baja local
      if (!stableEqual(b, r)) {
        out.push(r);
      }
      continue;
    }

    if (b && l && !r) {
      // Eliminado remotamente: si local lo editó, preservar edición local; si no, respetar baja remota
      if (!stableEqual(b, l)) {
        out.push(l);
      }
      continue;
    }

    if (b && l && r) {
      const localChanged = !stableEqual(b, l);
      const remoteChanged = !stableEqual(b, r);
      if (!localChanged) {
        out.push(r);
      } else if (!remoteChanged) {
        out.push(l);
      } else if (customConflictResolver) {
        out.push(customConflictResolver(b, l, r));
      } else {
        out.push(
          mergeRecordFields(
            b as unknown as Record<string, unknown>,
            l as unknown as Record<string, unknown>,
            r as unknown as Record<string, unknown>
          ) as unknown as T
        );
      }
    }
  }

  return out;
}

function mergePlanillaBpa(
  base: PlanillaAuditoriaBPA | undefined,
  local: PlanillaAuditoriaBPA | undefined,
  remote: PlanillaAuditoriaBPA | undefined
): PlanillaAuditoriaBPA | undefined {
  if (!local && !remote) return base;
  if (!local) return remote;
  if (!remote) return local;
  const b = base || remote;

  const baseHeader = { ...b, items: undefined, focosPsa: undefined, bioseguridadLogs: undefined };
  const localHeader = { ...local, items: undefined, focosPsa: undefined, bioseguridadLogs: undefined };
  const remoteHeader = { ...remote, items: undefined, focosPsa: undefined, bioseguridadLogs: undefined };

  const mergedHeader = mergeRecordFields(
    baseHeader as unknown as Record<string, unknown>,
    localHeader as unknown as Record<string, unknown>,
    remoteHeader as unknown as Record<string, unknown>
  ) as unknown as PlanillaAuditoriaBPA;

  return {
    ...mergedHeader,
    items: mergeIdArray(b.items || [], local.items || [], remote.items || []),
    focosPsa: mergeIdArray(b.focosPsa || [], local.focosPsa || [], remote.focosPsa || []),
    bioseguridadLogs: mergeIdArray(
      b.bioseguridadLogs || [],
      local.bioseguridadLogs || [],
      remote.bioseguridadLogs || []
    ),
  };
}

/**
 * Fusión granular en 3 vías `(base, local, remote)` por registro e ítem de colección:
 * permite que múltiples usuarios editen distintos módulos offline (ej. Bodega vs Riego/Psa)
 * y al reconectarse no se sobrescriban mutuamente.
 */
export function mergeStatesThreeWay(
  base: AppStateData | null,
  local: AppStateData,
  remote: AppStateData,
  options?: { canManageUsers?: boolean }
): AppStateData {
  const effectiveBase = base || remote;
  const merged: Record<string, unknown> = {
    ...remote,
  };

  for (const key of ARRAY_KEYS_SET) {
    const kStr = String(key);
    if (key === 'usuarios' && !options?.canManageUsers) {
      merged[kStr] =
        Array.isArray(remote.usuarios) && remote.usuarios.length > 0
          ? remote.usuarios
          : local.usuarios;
      continue;
    }

    const bArr = Array.isArray(effectiveBase[key]) ? (effectiveBase[key] as Array<{ id: string }>) : [];
    const lArr = Array.isArray(local[key]) ? (local[key] as Array<{ id: string }>) : [];
    const rArr = Array.isArray(remote[key]) ? (remote[key] as Array<{ id: string }>) : [];

    if (key === 'inventario') {
      merged[kStr] = mergeIdArray(
        bArr as unknown as InsumoInventario[],
        lArr as unknown as InsumoInventario[],
        rArr as unknown as InsumoInventario[],
        mergeInsumoItem
      );
    } else {
      merged[kStr] = mergeIdArray(bArr, lArr, rArr);
    }
  }

  merged.planillaBpa = mergePlanillaBpa(
    effectiveBase.planillaBpa,
    local.planillaBpa,
    remote.planillaBpa
  );

  // Objetos escalares de configuración / estado
  const scalarObjectKeys: Array<keyof AppStateData> = [
    'explotacion',
    'horasFrio',
    'clima',
    'configControlHeladas',
    'alertaUvConfig',
    'auditoriaManual',
  ];
  for (const sk of scalarObjectKeys) {
    const bv = effectiveBase[sk];
    const lv = local[sk];
    const rv = remote[sk];
    if (isPlainObject(bv) && isPlainObject(lv) && isPlainObject(rv)) {
      merged[String(sk)] = mergeRecordFields(bv, lv, rv);
    } else if (lv !== undefined && !stableEqual(bv, lv)) {
      merged[String(sk)] = lv;
    } else if (rv !== undefined) {
      merged[String(sk)] = rv;
    }
  }

  merged.activeUserId = local.activeUserId || remote.activeUserId;
  merged.ultimaActualizacion = new Date().toISOString();

  return merged as unknown as AppStateData;
}
