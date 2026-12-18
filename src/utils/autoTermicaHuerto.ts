import {
  ClimaCondiciones,
  CondicionHorasFrio,
  ExplotacionAgricola,
  Parcela,
  RegistroTermicoHuerto,
} from '../types/campo';
import {
  buildManualCoveredDatesSet,
  calcularGradosDiaPeriodo,
  GDD_FORMULA_VERSION,
  getChileTodayISO,
  resolveActiveTemporadaWindows,
  sumarRegistrosTermicos,
} from './agroClimaCalculos';
import { resolveOrchardGeoLocation } from './uvAlertas';

export { getChileTodayISO };

export const AUTO_TERMICA_ID_PREFIX = 'auto-om-';

export function isAutoRegistroTermico(reg: Pick<RegistroTermicoHuerto, 'id'>): boolean {
  return typeof reg.id === 'string' && reg.id.startsWith(AUTO_TERMICA_ID_PREFIX);
}

export function addDaysISO(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().split('T')[0];
}

function enumerateDaysISO(startISO: string, endISO: string): string[] {
  if (!startISO || !endISO || endISO < startISO) return [];
  const start = new Date(`${startISO}T12:00:00Z`);
  const end = new Date(`${endISO}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

  const result: string[] = [];
  const cursor = new Date(start.getTime());
  let guard = 0;
  while (cursor.getTime() <= end.getTime() && guard < 450) {
    result.push(cursor.toISOString().split('T')[0]);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return result;
}

function synthesizeHourlyFromMinMax(tMin: number, tMax: number): number[] {
  const safeMin = Number.isFinite(tMin) ? tMin : 0;
  const safeMax = Number.isFinite(tMax) ? Math.max(safeMin, tMax) : safeMin;
  const mean = (safeMin + safeMax) / 2;
  const amp = (safeMax - safeMin) / 2;
  const hours: number[] = [];
  for (let h = 0; h < 24; h++) {
    // Mínima ~05:00, máxima ~15:00
    const rad = ((h - 9) / 24) * Math.PI * 2;
    hours.push(mean + amp * Math.sin(rad));
  }
  return hours;
}

function utahWeight(tempC: number): number {
  if (tempC <= 1.4) return 0;
  if (tempC <= 2.4) return 0.5;
  if (tempC <= 9.1) return 1.0;
  if (tempC <= 12.4) return 0.5;
  if (tempC <= 15.9) return 0;
  if (tempC <= 18.0) return -0.5;
  return -1.0;
}

function dynamicChillHourWeight(tempC: number): number {
  // Curva campana efectiva para acumulación de frío en modelo Dinámico (óptimo 3-9°C)
  if (tempC <= -1.0 || tempC >= 14.0) return 0;
  if (tempC < 2.0) return 0.35;
  if (tempC <= 9.0) return 1.0;
  if (tempC <= 12.0) return 0.5;
  return 0.15;
}

export function calcularHorasFrioDiarias(
  hourlyTemps: number[] | undefined,
  modelo: CondicionHorasFrio['modeloCalculo'] = 'Weinberger (< 7.2°C)',
  fallbackMin?: number,
  fallbackMax?: number
): number {
  const validHours = Array.isArray(hourlyTemps)
    ? hourlyTemps.filter((t): t is number => typeof t === 'number' && Number.isFinite(t))
    : [];

  const hours =
    validHours.length >= 18
      ? validHours
      : typeof fallbackMin === 'number' && typeof fallbackMax === 'number'
      ? synthesizeHourlyFromMinMax(fallbackMin, fallbackMax)
      : validHours;

  if (hours.length === 0) return 0;

  let total = 0;
  if (modelo === 'Utah') {
    for (const t of hours) {
      total += utahWeight(t);
    }
    return Number(Math.max(0, total).toFixed(1));
  }

  if (modelo === 'Dinámico') {
    for (const t of hours) {
      total += dynamicChillHourWeight(t);
    }
    return Number(Math.max(0, total).toFixed(1));
  }

  // Por defecto: Weinberger (< 7.2°C)
  for (const t of hours) {
    if (t < 7.2) total += 1;
  }
  return Number(total.toFixed(1));
}

function deriveEstadoDormancia(
  totalGD: number,
  pctHF: number
): CondicionHorasFrio['estadoDormancia'] {
  if (totalGD >= 150) return 'Yema hinchada';
  if (pctHF >= 85) return 'Salida de receso';
  if (pctHF >= 50) return 'Transición';
  return 'Dormancia profunda';
}

/**
 * Detecta si los registros automáticos almacenados necesitan recálculo local inmediato
 * (p.ej. migración a Seno Simple, cambio de fórmula, traslape con manual o fin de temporada expirada).
 */
export function needsAutoTermicaRecalc(
  registros: RegistroTermicoHuerto[],
  cond?: Partial<CondicionHorasFrio>
): boolean {
  const win = resolveActiveTemporadaWindows(cond);
  if (win.seasonExpired) return true;
  if (!registros.length) return false;

  const autoRegs = registros.filter((r) => isAutoRegistroTermico(r));
  if (autoRegs.length > 0 && cond?.ultimaFormulaAuto !== GDD_FORMULA_VERSION) {
    return true;
  }

  const tempBase = cond?.tempBaseGddC ?? win.defaults.tempBaseGddC;
  const tempTecho = cond?.tempTechoGddC ?? win.defaults.tempTechoGddC;
  const manualCovered = buildManualCoveredDatesSet(registros);

  for (const r of autoRegs) {
    const d = r.fechaInicio;
    if (!d) continue;
    if (manualCovered.has(d)) return true;
    const inGD = d >= win.fechaInicioGD && d <= win.fechaFinGD;
    if (inGD && typeof r.tempMinC === 'number' && typeof r.tempMaxC === 'number') {
      const expectedGD = calcularGradosDiaPeriodo(r.tempMinC, r.tempMaxC, tempBase, tempTecho, 1);
      if (Math.abs((Number(r.gradosDiaPeriodo) || 0) - expectedGD) > 0.05) {
        return true;
      }
      if (r.tempBaseGddC !== tempBase) {
        return true;
      }
    } else if (!inGD && (Number(r.gradosDiaPeriodo) || 0) > 0) {
      return true;
    }
  }

  return false;
}

/**
 * Verifica si existen días dentro de las ventanas HF/GD hasta hoy que aún no tienen
 * registro manual ni registro automático completo (p.ej. tras recorte en la nube).
 */
export function hasMissingAutoTermicaDays(
  registros: RegistroTermicoHuerto[],
  cond?: Partial<CondicionHorasFrio>,
  hoyChile: string = getChileTodayISO()
): boolean {
  const win = resolveActiveTemporadaWindows(cond);
  const globalStart = win.fechaInicioHF < win.fechaInicioGD ? win.fechaInicioHF : win.fechaInicioGD;
  const globalMaxEnd = win.fechaFinHF > win.fechaFinGD ? win.fechaFinHF : win.fechaFinGD;
  const targetEnd = hoyChile < globalMaxEnd ? hoyChile : globalMaxEnd;
  if (!targetEnd || targetEnd < globalStart) return false;

  const tempBase = cond?.tempBaseGddC ?? win.defaults.tempBaseGddC;
  const manualCovered = buildManualCoveredDatesSet(registros);
  const autoMap = new Map<string, RegistroTermicoHuerto>();
  for (const r of registros) {
    if (isAutoRegistroTermico(r) && r.fechaInicio) {
      autoMap.set(r.fechaInicio, r);
    }
  }

  for (const d of enumerateDaysISO(globalStart, targetEnd)) {
    if (manualCovered.has(d)) continue;
    const inHF = d >= win.fechaInicioHF && d <= win.fechaFinHF;
    const inGD = d >= win.fechaInicioGD && d <= win.fechaFinGD;
    if (!inHF && !inGD) continue;
    const existing = autoMap.get(d);
    if (!existing) return true;
    if (typeof existing.tempMinC !== 'number' || typeof existing.tempMaxC !== 'number') {
      return true;
    }
    if (inGD && existing.tempBaseGddC !== undefined && existing.tempBaseGddC !== tempBase) {
      return true;
    }
  }
  return false;
}

/**
 * Recalcula los registros automáticos existentes y los totales acumulados cuando el usuario
 * modifica manualmente ventanas de fechas, T° Base, T° Techo, cambia de fórmula o borra/edita un registro manual.
 */
export function recalcularRegistrosAutoParaVentanas(
  registros: RegistroTermicoHuerto[],
  cond: CondicionHorasFrio
): {
  registrosTermicos: RegistroTermicoHuerto[];
  horasFrio: CondicionHorasFrio;
} {
  const hoyChile = getChileTodayISO();
  const win = resolveActiveTemporadaWindows(cond);
  const defaults = win.defaults;
  const iniHF = win.fechaInicioHF;
  const finHF = win.fechaFinHF;
  const iniGD = win.fechaInicioGD;
  const finGD = win.fechaFinGD;
  const tempBase = cond.tempBaseGddC ?? defaults.tempBaseGddC;
  const tempTecho = cond.tempTechoGddC ?? defaults.tempTechoGddC;
  const modelo = cond.modeloCalculo || 'Weinberger (< 7.2°C)';
  const modeloChanged = Boolean(cond.ultimaModeloAuto && cond.ultimaModeloAuto !== modelo);

  const manualCovered = buildManualCoveredDatesSet(registros);
  const nonAuto = registros.filter((r) => !isAutoRegistroTermico(r));
  const autoUpdated: RegistroTermicoHuerto[] = [];

  for (const r of registros) {
    if (!isAutoRegistroTermico(r)) continue;
    const d = r.fechaInicio;
    if (!d || manualCovered.has(d)) continue;

    const inHF = d >= iniHF && d <= finHF;
    const inGD = d >= iniGD && d <= finGD;
    if (!inHF && !inGD) continue;

    const hasTemps = typeof r.tempMinC === 'number' && typeof r.tempMaxC === 'number';
    const nextGD = inGD
      ? hasTemps
        ? calcularGradosDiaPeriodo(r.tempMinC!, r.tempMaxC!, tempBase, tempTecho, 1)
        : r.gradosDiaPeriodo
      : 0;
    const nextHF = inHF
      ? !modeloChanged && r.horasFrioPeriodo > 0
        ? r.horasFrioPeriodo
        : hasTemps
        ? calcularHorasFrioDiarias(undefined, modelo, r.tempMinC, r.tempMaxC)
        : 0
      : 0;

    autoUpdated.push({
      ...r,
      tempBaseGddC: tempBase,
      horasFrioPeriodo: nextHF,
      gradosDiaPeriodo: nextGD,
    });
  }

  const merged = [...nonAuto, ...autoUpdated].sort(
    (a, b) => b.fechaInicio.localeCompare(a.fechaInicio) || (b.fechaFin || '').localeCompare(a.fechaFin || '')
  );

  const calActiva = win.calibracionVigente;
  const sumas = sumarRegistrosTermicos(merged, {
    ...cond,
    fechaInicioHF: iniHF,
    fechaFinHF: finHF,
    fechaInicioGD: iniGD,
    fechaFinGD: finGD,
    calibracionEstacionActiva: calActiva,
  });

  const metaHF = cond.metaVariedadHF && cond.metaVariedadHF > 0 ? cond.metaVariedadHF : defaults.metaVariedadHF;
  const metaGD = cond.metaVariedadGD && cond.metaVariedadGD > 0 ? cond.metaVariedadGD : defaults.metaVariedadGD;

  const usarRegistros = cond.sincronizarDesdeRegistros !== false;
  const totalHF = calActiva
    ? sumas.totalHFConCalibracion
    : usarRegistros
    ? sumas.totalHFVentana
    : cond.totalAcumuladoHF;
  const totalGD = calActiva
    ? sumas.totalGDConCalibracion
    : usarRegistros
    ? sumas.totalGDVentana
    : (cond.totalAcumuladoGD ?? 0);
  const pctHF = Number(((totalHF / metaHF) * 100).toFixed(1));

  return {
    registrosTermicos: merged,
    horasFrio: {
      ...cond,
      fechaCorte: win.seasonExpired ? hoyChile : cond.fechaCorte || hoyChile,
      fechaInicioHF: iniHF,
      fechaFinHF: finHF,
      fechaInicioGD: iniGD,
      fechaFinGD: finGD,
      tempBaseGddC: tempBase,
      tempTechoGddC: tempTecho,
      metaVariedadHF: metaHF,
      metaVariedadGD: metaGD,
      totalAcumuladoHF: totalHF,
      totalAcumuladoGD: totalGD,
      porcentajeCumplimiento: pctHF,
      estadoDormancia: deriveEstadoDormancia(totalGD, pctHF),
      ultimaFormulaAuto: GDD_FORMULA_VERSION,
      calibracionEstacionActiva: calActiva,
      ...(!calActiva
        ? {
            calibracionFechaCorte: undefined,
            calibracionBaseHF: undefined,
            calibracionBaseGD: undefined,
          }
        : {}),
    },
  };
}

interface OpenMeteoParsedDay {
  date: string;
  tempMinC: number;
  tempMaxC: number;
  hourlyTemps: number[];
}

interface OpenMeteoResponseShape {
  hourly?: {
    time?: string[];
    temperature_2m?: Array<number | null>;
  };
  daily?: {
    time?: string[];
    temperature_2m_min?: Array<number | null>;
    temperature_2m_max?: Array<number | null>;
  };
}

function parseOpenMeteoResponse(json: OpenMeteoResponseShape): Map<string, OpenMeteoParsedDay> {
  const map = new Map<string, OpenMeteoParsedDay>();
  const hourlyByDay = new Map<string, number[]>();

  const hTimes = json?.hourly?.time;
  const hTemps = json?.hourly?.temperature_2m;
  if (Array.isArray(hTimes) && Array.isArray(hTemps)) {
    for (let i = 0; i < hTimes.length; i++) {
      const tStr = hTimes[i];
      const temp = hTemps[i];
      if (typeof tStr !== 'string' || typeof temp !== 'number' || !Number.isFinite(temp)) continue;
      const dateISO = tStr.slice(0, 10);
      let arr = hourlyByDay.get(dateISO);
      if (!arr) {
        arr = [];
        hourlyByDay.set(dateISO, arr);
      }
      arr.push(temp);
    }
  }

  const dTimes = json?.daily?.time;
  const dMin = json?.daily?.temperature_2m_min;
  const dMax = json?.daily?.temperature_2m_max;
  if (Array.isArray(dTimes)) {
    for (let i = 0; i < dTimes.length; i++) {
      const dateISO = dTimes[i];
      if (typeof dateISO !== 'string') continue;
      const hourlyTemps = hourlyByDay.get(dateISO) || [];
      let minVal = Array.isArray(dMin) ? dMin[i] : null;
      let maxVal = Array.isArray(dMax) ? dMax[i] : null;

      if ((typeof minVal !== 'number' || !Number.isFinite(minVal)) && hourlyTemps.length > 0) {
        minVal = Math.min(...hourlyTemps);
      }
      if ((typeof maxVal !== 'number' || !Number.isFinite(maxVal)) && hourlyTemps.length > 0) {
        maxVal = Math.max(...hourlyTemps);
      }

      if (
        typeof minVal === 'number' &&
        Number.isFinite(minVal) &&
        typeof maxVal === 'number' &&
        Number.isFinite(maxVal)
      ) {
        map.set(dateISO, {
          date: dateISO,
          tempMinC: Number(minVal.toFixed(1)),
          tempMaxC: Number(maxVal.toFixed(1)),
          hourlyTemps,
        });
      }
    }
  }

  // Cubrir días que vengan en hourly sin entrada en daily
  for (const [dateISO, hourlyTemps] of hourlyByDay.entries()) {
    if (!map.has(dateISO) && hourlyTemps.length >= 12) {
      map.set(dateISO, {
        date: dateISO,
        tempMinC: Number(Math.min(...hourlyTemps).toFixed(1)),
        tempMaxC: Number(Math.max(...hourlyTemps).toFixed(1)),
        hourlyTemps,
      });
    }
  }

  return map;
}

async function fetchOpenMeteoWithTimeout(url: string, timeoutMs = 15000): Promise<OpenMeteoResponseShape | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as OpenMeteoResponseShape;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface SyncTermicaResult {
  changed: boolean;
  horasFrio: CondicionHorasFrio;
  registrosTermicos: RegistroTermicoHuerto[];
  diasNuevos: number;
  diasActualizados: number;
  error?: string;
}

function areRegistrosEqual(a: RegistroTermicoHuerto[], b: RegistroTermicoHuerto[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.fechaInicio !== y.fechaInicio ||
      x.fechaFin !== y.fechaFin ||
      x.horasFrioPeriodo !== y.horasFrioPeriodo ||
      x.gradosDiaPeriodo !== y.gradosDiaPeriodo ||
      x.tempMinC !== y.tempMinC ||
      x.tempMaxC !== y.tempMaxC ||
      x.tempBaseGddC !== y.tempBaseGddC ||
      x.fuenteDato !== y.fuenteDato
    ) {
      return false;
    }
  }
  return true;
}

function isCondicionEqual(a: CondicionHorasFrio, b: CondicionHorasFrio): boolean {
  return (
    a.fechaCorte === b.fechaCorte &&
    a.totalAcumuladoHF === b.totalAcumuladoHF &&
    a.totalAcumuladoGD === b.totalAcumuladoGD &&
    a.porcentajeCumplimiento === b.porcentajeCumplimiento &&
    a.estadoDormancia === b.estadoDormancia &&
    a.fechaInicioHF === b.fechaInicioHF &&
    a.fechaFinHF === b.fechaFinHF &&
    a.fechaInicioGD === b.fechaInicioGD &&
    a.fechaFinGD === b.fechaFinGD &&
    a.tempBaseGddC === b.tempBaseGddC &&
    a.tempTechoGddC === b.tempTechoGddC &&
    a.sincronizarDesdeRegistros === b.sincronizarDesdeRegistros &&
    a.autoActualizarDiario === b.autoActualizarDiario &&
    a.ultimaCoordAuto === b.ultimaCoordAuto &&
    a.ultimaModeloAuto === b.ultimaModeloAuto &&
    a.ultimaFormulaAuto === b.ultimaFormulaAuto &&
    a.modeloCalculo === b.modeloCalculo &&
    a.calibracionEstacionActiva === b.calibracionEstacionActiva &&
    a.calibracionFechaCorte === b.calibracionFechaCorte &&
    a.calibracionBaseHF === b.calibracionBaseHF &&
    a.calibracionBaseGD === b.calibracionBaseGD
  );
}

/**
 * Sincroniza automáticamente día a día las Horas Frío (22 May – 31 Ago) y
 * Grados Día (1 Jul – 30 Abr) usando Open-Meteo Archive + Forecast (y estación predial si reporta hoy),
 * rellenando cualquier día faltante sin sobrescribir ni duplicar mediciones manuales.
 */
export async function syncTermicaDiariaAutomatica(params: {
  horasFrio: CondicionHorasFrio;
  registrosTermicos: RegistroTermicoHuerto[];
  explotacion: ExplotacionAgricola;
  parcelas: Parcela[];
  clima?: ClimaCondiciones;
  forceRefetch?: boolean;
  getLatestSnapshot?: () => {
    horasFrio: CondicionHorasFrio;
    registrosTermicos: RegistroTermicoHuerto[];
    clima?: ClimaCondiciones;
  };
}): Promise<SyncTermicaResult> {
  const {
    horasFrio,
    registrosTermicos,
    explotacion,
    parcelas,
    clima,
    forceRefetch = false,
    getLatestSnapshot,
  } = params;

  if (horasFrio.autoActualizarDiario === false && !forceRefetch) {
    return {
      changed: false,
      horasFrio,
      registrosTermicos,
      diasNuevos: 0,
      diasActualizados: 0,
    };
  }

  const hoyChile = getChileTodayISO();
  const win = resolveActiveTemporadaWindows(horasFrio);
  const defaults = win.defaults;
  const geo = resolveOrchardGeoLocation(explotacion, parcelas);
  const coordKey = `${geo.lat.toFixed(4)},${geo.lng.toFixed(4)}`;

  const iniHF = win.fechaInicioHF;
  const finHF = win.fechaFinHF;
  const iniGD = win.fechaInicioGD;
  const finGD = win.fechaFinGD;
  const tempBase = horasFrio.tempBaseGddC ?? defaults.tempBaseGddC;
  const tempTecho = horasFrio.tempTechoGddC ?? defaults.tempTechoGddC;
  const modelo = horasFrio.modeloCalculo || 'Weinberger (< 7.2°C)';

  const globalStart = iniHF < iniGD ? iniHF : iniGD;
  const globalMaxEnd = finHF > finGD ? finHF : finGD;
  const targetEnd = hoyChile < globalMaxEnd ? hoyChile : globalMaxEnd;

  if (!targetEnd || targetEnd < globalStart) {
    return {
      changed: false,
      horasFrio,
      registrosTermicos,
      diasNuevos: 0,
      diasActualizados: 0,
    };
  }

  const coordChanged = Boolean(horasFrio.ultimaCoordAuto && horasFrio.ultimaCoordAuto !== coordKey);
  const modeloChanged = Boolean(horasFrio.ultimaModeloAuto && horasFrio.ultimaModeloAuto !== modelo);
  const manualCovered = buildManualCoveredDatesSet(registrosTermicos);
  const existingAutoMap = new Map<string, RegistroTermicoHuerto>();
  if (!coordChanged && !forceRefetch) {
    for (const r of registrosTermicos) {
      if (isAutoRegistroTermico(r) && r.fechaInicio) {
        existingAutoMap.set(r.fechaInicio, r);
      }
    }
  }

  const allSeasonDays = enumerateDaysISO(globalStart, targetEnd).filter((d) => {
    if (manualCovered.has(d)) return false;
    const inHF = d >= iniHF && d <= finHF;
    const inGD = d >= iniGD && d <= finGD;
    return inHF || inGD;
  });

  // Días recientes (~10 días atrás hasta hoy) siempre se actualizan desde Forecast para evitar rezago de Archive
  const recentCutoff = addDaysISO(hoyChile, -10);
  const missingArchiveDays: string[] = [];
  let needsRecentForecast = false;

  for (const d of allSeasonDays) {
    if (d >= recentCutoff) {
      needsRecentForecast = true;
      continue;
    }
    const existing = existingAutoMap.get(d);
    const hasTemps =
      existing && typeof existing.tempMinC === 'number' && typeof existing.tempMaxC === 'number';
    const inHF = d >= iniHF && d <= finHF;
    if (!hasTemps || forceRefetch || coordChanged || (modeloChanged && inHF)) {
      missingArchiveDays.push(d);
    }
  }

  const archiveDays = new Map<string, OpenMeteoParsedDay>();
  const forecastDays = new Map<string, OpenMeteoParsedDay>();
  let anyFetchFailed = false;

  const requests: Promise<void>[] = [];

  if (missingArchiveDays.length > 0) {
    const startArch = missingArchiveDays[0];
    const endArch = missingArchiveDays[missingArchiveDays.length - 1];
    const archiveUrl = `https://archive-api.open-meteo.com/v1/archive?latitude=${encodeURIComponent(
      geo.lat.toFixed(6)
    )}&longitude=${encodeURIComponent(
      geo.lng.toFixed(6)
    )}&start_date=${startArch}&end_date=${endArch}&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;

    requests.push(
      fetchOpenMeteoWithTimeout(archiveUrl, 18000).then((json) => {
        if (!json) {
          anyFetchFailed = true;
          return;
        }
        const parsed = parseOpenMeteoResponse(json);
        for (const [k, v] of parsed.entries()) {
          archiveDays.set(k, v);
        }
      })
    );
  }

  if (needsRecentForecast || forceRefetch || modeloChanged || coordChanged) {
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      geo.lat.toFixed(6)
    )}&longitude=${encodeURIComponent(
      geo.lng.toFixed(6)
    )}&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&past_days=14&forecast_days=1`;

    requests.push(
      fetchOpenMeteoWithTimeout(forecastUrl, 15000).then((json) => {
        if (!json) {
          anyFetchFailed = true;
          return;
        }
        const parsed = parseOpenMeteoResponse(json);
        for (const [k, v] of parsed.entries()) {
          forecastDays.set(k, v);
        }
      })
    );
  }

  if (requests.length > 0) {
    await Promise.all(requests);
  }

  const fetchedDays = new Map<string, OpenMeteoParsedDay>(archiveDays);
  for (const [k, v] of forecastDays.entries()) {
    fetchedDays.set(k, v);
  }

  // Leer el snapshot más reciente tras la red para no pisar ediciones concurrentes del usuario
  const latest = getLatestSnapshot ? getLatestSnapshot() : { horasFrio, registrosTermicos, clima };
  const latestHF = latest.horasFrio;
  const latestRegs = latest.registrosTermicos;
  const latestClima = latest.clima;
  const latestWin = resolveActiveTemporadaWindows(latestHF);

  const latestIniHF = latestWin.fechaInicioHF;
  const latestFinHF = latestWin.fechaFinHF;
  const latestIniGD = latestWin.fechaInicioGD;
  const latestFinGD = latestWin.fechaFinGD;
  const latestBase = latestHF.tempBaseGddC ?? tempBase;
  const latestTecho = latestHF.tempTechoGddC ?? tempTecho;
  const latestModelo = latestHF.modeloCalculo || modelo;

  const latestManualCovered = buildManualCoveredDatesSet(latestRegs);
  const nonAutoRecords = latestRegs.filter((r) => !isAutoRegistroTermico(r));
  const latestAutoMap = new Map<string, RegistroTermicoHuerto>();
  if (!coordChanged) {
    for (const r of latestRegs) {
      if (isAutoRegistroTermico(r) && r.fechaInicio) {
        latestAutoMap.set(r.fechaInicio, r);
      }
    }
  }

  const finalStart = latestIniHF < latestIniGD ? latestIniHF : latestIniGD;
  const finalMaxEnd = latestFinHF > latestFinGD ? latestFinHF : latestFinGD;
  const finalTargetEnd = hoyChile < finalMaxEnd ? hoyChile : finalMaxEnd;

  const stationTodayActive = Boolean(
    latestClima?.estacionUltimaLecturaIso?.startsWith(hoyChile) &&
      latestClima.fuenteDatos &&
      latestClima.fuenteDatos !== 'Open-Meteo Satelital' &&
      Number.isFinite(latestClima.tempMinima) &&
      Number.isFinite(latestClima.tempMaxima) &&
      (latestClima.tempMinima !== 0 || latestClima.tempMaxima !== 0)
  );

  let diasNuevos = 0;
  let diasActualizados = 0;
  const nextAutoRecords: RegistroTermicoHuerto[] = [];

  for (const d of enumerateDaysISO(finalStart, finalTargetEnd)) {
    if (latestManualCovered.has(d)) continue;
    const inHF = d >= latestIniHF && d <= latestFinHF;
    const inGD = d >= latestIniGD && d <= latestFinGD;
    if (!inHF && !inGD) continue;

    const existing = latestAutoMap.get(d);
    const fetched = fetchedDays.get(d);

    let tMin = fetched?.tempMinC ?? existing?.tempMinC;
    let tMax = fetched?.tempMaxC ?? existing?.tempMaxC;
    let fuente: RegistroTermicoHuerto['fuenteDato'] = existing?.fuenteDato || 'Open-Meteo';

    if (d === hoyChile && stationTodayActive && latestClima) {
      tMin = Number(latestClima.tempMinima.toFixed(1));
      tMax = Number(latestClima.tempMaxima.toFixed(1));
      fuente = 'Estación Predial';
    }

    if (typeof tMin !== 'number' || typeof tMax !== 'number') {
      continue;
    }

    const gdDia = inGD
      ? calcularGradosDiaPeriodo(tMin, tMax, latestBase, latestTecho, 1)
      : 0;

    let hfDia = 0;
    const latestModeloChanged =
      modeloChanged ||
      Boolean(latestHF.ultimaModeloAuto && latestHF.ultimaModeloAuto !== latestModelo);
    if (inHF) {
      if (fetched?.hourlyTemps && fetched.hourlyTemps.length >= 18) {
        hfDia = calcularHorasFrioDiarias(fetched.hourlyTemps, latestModelo, tMin, tMax);
      } else if (
        existing &&
        !coordChanged &&
        !latestModeloChanged &&
        !forceRefetch &&
        typeof existing.horasFrioPeriodo === 'number'
      ) {
        hfDia = existing.horasFrioPeriodo;
      } else {
        hfDia = calcularHorasFrioDiarias(undefined, latestModelo, tMin, tMax);
      }
    }

    const record: RegistroTermicoHuerto = {
      id: `${AUTO_TERMICA_ID_PREFIX}${d}`,
      periodicidad: 'diario',
      fechaInicio: d,
      fechaFin: d,
      tempMinC: tMin,
      tempMaxC: tMax,
      tempBaseGddC: latestBase,
      diasPeriodo: 1,
      horasFrioPeriodo: hfDia,
      gradosDiaPeriodo: gdDia,
      fuenteDato: fuente,
    };

    if (!existing) {
      diasNuevos += 1;
    } else if (
      existing.tempMinC !== record.tempMinC ||
      existing.tempMaxC !== record.tempMaxC ||
      existing.horasFrioPeriodo !== record.horasFrioPeriodo ||
      existing.gradosDiaPeriodo !== record.gradosDiaPeriodo ||
      existing.fuenteDato !== record.fuenteDato
    ) {
      diasActualizados += 1;
    }

    nextAutoRecords.push(record);
  }

  const mergedRecords = [...nonAutoRecords, ...nextAutoRecords].sort(
    (a, b) =>
      b.fechaInicio.localeCompare(a.fechaInicio) ||
      (b.fechaFin || '').localeCompare(a.fechaFin || '')
  );

  // Activar sincronización automática desde registros en primera migración si no hubo opt-out manual previo
  const hadAutoBefore = latestRegs.some(isAutoRegistroTermico);
  const shouldAutoSyncTotals =
    latestHF.sincronizarDesdeRegistros === true ||
    (!hadAutoBefore && latestHF.autoActualizarDiario !== false);

  const sumas = sumarRegistrosTermicos(mergedRecords, {
    ...latestHF,
    fechaInicioHF: latestIniHF,
    fechaFinHF: latestFinHF,
    fechaInicioGD: latestIniGD,
    fechaFinGD: latestFinGD,
    fechaCorte: finalTargetEnd,
  });

  const metaHF =
    latestHF.metaVariedadHF && latestHF.metaVariedadHF > 0
      ? latestHF.metaVariedadHF
      : defaults.metaVariedadHF;
  const metaGD =
    latestHF.metaVariedadGD && latestHF.metaVariedadGD > 0
      ? latestHF.metaVariedadGD
      : defaults.metaVariedadGD;

  const calActiva = latestWin.calibracionVigente;
  const totalHF = calActiva
    ? sumas.totalHFConCalibracion
    : shouldAutoSyncTotals
    ? sumas.totalHFVentana
    : latestHF.totalAcumuladoHF;
  const totalGD = calActiva
    ? sumas.totalGDConCalibracion
    : shouldAutoSyncTotals
    ? sumas.totalGDVentana
    : (latestHF.totalAcumuladoGD ?? 0);
  const pctHF = Number(((totalHF / metaHF) * 100).toFixed(1));

  const nextHorasFrio: CondicionHorasFrio = {
    ...latestHF,
    fechaCorte: finalTargetEnd,
    fechaInicioHF: latestIniHF,
    fechaFinHF: latestFinHF,
    fechaInicioGD: latestIniGD,
    fechaFinGD: latestFinGD,
    tempBaseGddC: latestBase,
    tempTechoGddC: latestTecho,
    metaVariedadHF: metaHF,
    metaVariedadGD: metaGD,
    totalAcumuladoHF: totalHF,
    totalAcumuladoGD: totalGD,
    porcentajeCumplimiento: pctHF,
    estadoDormancia: deriveEstadoDormancia(totalGD, pctHF),
    sincronizarDesdeRegistros: shouldAutoSyncTotals,
    autoActualizarDiario: latestHF.autoActualizarDiario ?? true,
    ultimaCoordAuto: coordKey,
    ultimaModeloAuto: latestModelo,
    ultimaFormulaAuto: GDD_FORMULA_VERSION,
    ...(latestHF.calibracionEstacionActiva !== undefined ? { calibracionEstacionActiva: calActiva } : {}),
    ...(!calActiva
      ? {
          calibracionFechaCorte: undefined,
          calibracionBaseHF: undefined,
          calibracionBaseGD: undefined,
        }
      : {}),
  };

  const changed =
    !areRegistrosEqual(latestRegs, mergedRecords) || !isCondicionEqual(latestHF, nextHorasFrio);

  return {
    changed,
    horasFrio: nextHorasFrio,
    registrosTermicos: mergedRecords,
    diasNuevos,
    diasActualizados,
    error:
      anyFetchFailed && fetchedDays.size === 0
        ? 'No se pudo obtener datos meteorológicos en línea en este momento.'
        : undefined,
  };
}
