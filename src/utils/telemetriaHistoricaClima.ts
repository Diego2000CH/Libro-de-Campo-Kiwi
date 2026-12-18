import * as XLSX from 'xlsx';
import type { CondicionHorasFrio, RegistroTermicoHuerto } from '../types/campo';
import {
  calcularGradosDiaPeriodo,
  estaEnVentana,
  resolveActiveTemporadaWindows,
  sumarRegistrosTermicos,
} from './agroClimaCalculos';
import { addDaysISO, calcularHorasFrioDiarias, getChileTodayISO } from './autoTermicaHuerto';
import { calcularETc, getDefaultSeasonalKc } from './evapotranspiracion';

export interface HoraTelemetriaClimatica {
  isoDateTime: string; // YYYY-MM-DDTHH:MM
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:00
  etiquetaCorta: string; // "06 15h"
  tempC: number;
  tempMinC: number;
  tempMaxC: number;
  humedadPct: number;
  humedadMinPct: number;
  humedadMaxPct: number;
  lluviaMm: number;
  lluviaAcumDiaMm: number;
  etoMm: number;
  etoAcumDiaMm: number;
  etcMm: number;
  etcAcumDiaMm: number;
  kcAplicado: number;
  vientoKmH: number;
  vientoDirGrados: number;
  vientoDirCardinal: string;
  radiacionSolarWm2: number;
  horasFrioHora: number;
  horasFrioAcumDia: number;
  horasFrioAcumRango: number;
  horasFrioAcumTemporada: number;
  gradosDiaHora: number;
  gradosDiaAcumDia: number;
  gradosDiaAcumRango: number;
  gradosDiaAcumTemporada: number;
}

export interface DiaTelemetriaClimatica {
  fecha: string; // YYYY-MM-DD
  tempMediaC: number;
  tempMinC: number;
  tempMaxC: number;
  humedadMediaPct: number;
  humedadMinPct: number;
  humedadMaxPct: number;
  lluviaDiaMm: number;
  lluviaAcumRangoMm: number;
  etoDiaMm: number;
  etoAcumRangoMm: number;
  etcDiaMm: number;
  etcAcumRangoMm: number;
  kcAplicado: number;
  vientoPromKmH: number;
  vientoMaxKmH: number;
  vientoDirPredominante: string;
  radiacionMediaWm2: number;
  radiacionMaxWm2: number;
  horasFrioDia: number;
  horasFrioAcumRango: number;
  horasFrioAcumTemporada: number;
  gradosDiaDia: number;
  gradosDiaAcumRango: number;
  gradosDiaAcumTemporada: number;
}

export interface TelemetriaHistoricaResult {
  startDate: string;
  endDate: string;
  lat: number;
  lng: number;
  modeloHF: CondicionHorasFrio['modeloCalculo'];
  tempBaseGddC: number;
  tempTechoGddC: number;
  baseTemporadaHF: number;
  baseTemporadaGD: number;
  horas: HoraTelemetriaClimatica[];
  dias: DiaTelemetriaClimatica[];
  resumen: {
    tempMinAbsC: number | null;
    tempMaxAbsC: number | null;
    tempPromC: number | null;
    hrPromPct: number | null;
    lluviaTotalMm: number;
    etoTotalMm: number;
    etcTotalMm: number;
    vientoPromKmH: number | null;
    radiacionMaxWm2: number | null;
    horasFrioTotalRango: number;
    gradosDiaTotalRango: number;
  };
}

const COMPASS_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

export function degToCompass16(deg?: number | null): string {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return '—';
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 22.5) % 16;
  return COMPASS_16[idx] || 'S';
}

function getCircularMeanDegrees(degrees: number[]): number {
  if (degrees.length === 0) return 180;
  let sinSum = 0;
  let cosSum = 0;
  for (const d of degrees) {
    const rad = (d * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  const angle = (Math.atan2(sinSum / degrees.length, cosSum / degrees.length) * 180) / Math.PI;
  return ((angle % 360) + 360) % 360;
}

function computeHourlyChillContribution(
  tempC: number,
  modelo: CondicionHorasFrio['modeloCalculo']
): number {
  if (!Number.isFinite(tempC)) return 0;
  if (modelo === 'Utah') {
    if (tempC <= 1.4) return 0;
    if (tempC <= 2.4) return 0.5;
    if (tempC <= 9.1) return 1.0;
    if (tempC <= 12.4) return 0.5;
    if (tempC <= 15.9) return 0;
    if (tempC <= 18.0) return -0.5;
    return -1.0;
  }
  if (modelo === 'Dinámico') {
    if (tempC <= -1.0 || tempC >= 14.0) return 0;
    if (tempC < 2.0) return 0.35;
    if (tempC <= 9.0) return 1.0;
    if (tempC <= 12.0) return 0.5;
    return 0.15;
  }
  return tempC < 7.2 ? 1 : 0;
}

interface RawHourlyBucket {
  isoDateTime: string;
  fecha: string;
  horaNum: number;
  tempC: number;
  humedadPct: number;
  lluviaMm: number;
  etoMm: number;
  vientoKmH: number;
  vientoDirGrados: number;
  radiacionSolarWm2: number;
}

interface RawDailyOverride {
  tempMinC?: number;
  tempMaxC?: number;
  lluviaMm?: number;
  etoMm?: number;
}

interface OpenMeteoTelemetryJson {
  hourly?: {
    time?: string[];
    temperature_2m?: Array<number | null>;
    relative_humidity_2m?: Array<number | null>;
    precipitation?: Array<number | null>;
    et0_fao_evapotranspiration?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    wind_direction_10m?: Array<number | null>;
    shortwave_radiation?: Array<number | null>;
  };
  daily?: {
    time?: string[];
    temperature_2m_min?: Array<number | null>;
    temperature_2m_max?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
    et0_fao_evapotranspiration?: Array<number | null>;
  };
}

function mergeOpenMeteoJson(
  json: OpenMeteoTelemetryJson | null,
  hourlyMap: Map<string, RawHourlyBucket>,
  dailyMap: Map<string, RawDailyOverride>
) {
  if (!json) return;

  const h = json.hourly;
  if (h && Array.isArray(h.time)) {
    for (let i = 0; i < h.time.length; i++) {
      const t = h.time[i];
      if (typeof t !== 'string' || t.length < 13) continue;
      const temp = h.temperature_2m?.[i];
      if (typeof temp !== 'number' || !Number.isFinite(temp)) continue;

      const fecha = t.slice(0, 10);
      const horaNum = parseInt(t.slice(11, 13), 10);
      const rhRaw = h.relative_humidity_2m?.[i];
      const rainRaw = h.precipitation?.[i];
      const etoRaw = h.et0_fao_evapotranspiration?.[i];
      const windRaw = h.wind_speed_10m?.[i];
      const dirRaw = h.wind_direction_10m?.[i];
      const radRaw = h.shortwave_radiation?.[i];

      hourlyMap.set(t.slice(0, 16), {
        isoDateTime: t.slice(0, 16),
        fecha,
        horaNum: Number.isFinite(horaNum) ? horaNum : 0,
        tempC: temp,
        humedadPct: typeof rhRaw === 'number' && Number.isFinite(rhRaw) ? rhRaw : 0,
        lluviaMm: typeof rainRaw === 'number' && Number.isFinite(rainRaw) ? Math.max(0, rainRaw) : 0,
        etoMm: typeof etoRaw === 'number' && Number.isFinite(etoRaw) ? Math.max(0, etoRaw) : 0,
        vientoKmH: typeof windRaw === 'number' && Number.isFinite(windRaw) ? Math.max(0, windRaw) : 0,
        vientoDirGrados: typeof dirRaw === 'number' && Number.isFinite(dirRaw) ? dirRaw : 180,
        radiacionSolarWm2: typeof radRaw === 'number' && Number.isFinite(radRaw) ? Math.max(0, radRaw) : 0,
      });
    }
  }

  const d = json.daily;
  if (d && Array.isArray(d.time)) {
    for (let i = 0; i < d.time.length; i++) {
      const fecha = d.time[i];
      if (typeof fecha !== 'string') continue;
      const tMin = d.temperature_2m_min?.[i];
      const tMax = d.temperature_2m_max?.[i];
      const rain = d.precipitation_sum?.[i];
      const eto = d.et0_fao_evapotranspiration?.[i];
      dailyMap.set(fecha, {
        tempMinC: typeof tMin === 'number' && Number.isFinite(tMin) ? tMin : undefined,
        tempMaxC: typeof tMax === 'number' && Number.isFinite(tMax) ? tMax : undefined,
        lluviaMm: typeof rain === 'number' && Number.isFinite(rain) ? Math.max(0, rain) : undefined,
        etoMm: typeof eto === 'number' && Number.isFinite(eto) ? Math.max(0, eto) : undefined,
      });
    }
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 16000): Promise<OpenMeteoTelemetryJson | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller?.signal });
    if (!res.ok) return null;
    return (await res.json()) as OpenMeteoTelemetryJson;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchTelemetriaHistoricaClima(params: {
  lat: number;
  lng: number;
  startDate: string;
  endDate: string;
  horasFrio?: Partial<CondicionHorasFrio>;
  registrosTermicos?: RegistroTermicoHuerto[];
  kcOverride?: number;
}): Promise<TelemetriaHistoricaResult> {
  const hoyChile = getChileTodayISO();
  const safeStart = params.startDate <= params.endDate ? params.startDate : params.endDate;
  const safeEnd = params.endDate >= params.startDate ? params.endDate : params.startDate;

  const win = resolveActiveTemporadaWindows({
    ...params.horasFrio,
    fechaCorte: params.horasFrio?.fechaCorte || safeEnd || hoyChile,
  });
  const defaults = win.defaults;
  const modeloHF = params.horasFrio?.modeloCalculo || 'Weinberger (< 7.2°C)';
  const tempBaseGddC = params.horasFrio?.tempBaseGddC ?? defaults.tempBaseGddC;
  const tempTechoGddC = params.horasFrio?.tempTechoGddC ?? defaults.tempTechoGddC;
  const iniHF = win.fechaInicioHF;
  const finHF = win.fechaFinHF;
  const iniGD = win.fechaInicioGD;
  const finGD = win.fechaFinGD;
  const calActiva = win.calibracionVigente;
  const corteCal = params.horasFrio?.calibracionFechaCorte || '';
  const baseCalHF = Math.max(0, Number(params.horasFrio?.calibracionBaseHF) || 0);
  const baseCalGD = Math.max(0, Number(params.horasFrio?.calibracionBaseGD) || 0);

  // Calcular línea base estacional previa a safeStart desde registrosTermicos (respetando calibración si corteCal < safeStart)
  const regsAntesSafeStart = Array.isArray(params.registrosTermicos)
    ? params.registrosTermicos.filter((r) => {
        const fFin = r.fechaFin || r.fechaInicio;
        return Boolean(fFin && fFin < safeStart);
      })
    : [];
  const preSumas = sumarRegistrosTermicos(regsAntesSafeStart, {
    ...params.horasFrio,
    fechaInicioHF: iniHF,
    fechaFinHF: finHF,
    fechaInicioGD: iniGD,
    fechaFinGD: finGD,
    calibracionEstacionActiva: calActiva && Boolean(corteCal && corteCal < safeStart),
  });
  const baseTemporadaHF =
    calActiva && corteCal && corteCal < safeStart
      ? preSumas.totalHFConCalibracion
      : preSumas.totalHFVentana;
  const baseTemporadaGD =
    calActiva && corteCal && corteCal < safeStart
      ? preSumas.totalGDConCalibracion
      : preSumas.totalGDVentana;

  const hourlyVars =
    'temperature_2m,relative_humidity_2m,precipitation,et0_fao_evapotranspiration,wind_speed_10m,wind_direction_10m,shortwave_radiation';
  const dailyVars =
    'temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration';

  const hourlyMap = new Map<string, RawHourlyBucket>();
  const dailyMap = new Map<string, RawDailyOverride>();

  const recentWindowStart = addDaysISO(hoyChile, -14);
  const forecastMaxEnd = addDaysISO(hoyChile, 7);
  const requests: Promise<void>[] = [];

  // 1. Archivo histórico Open-Meteo si el rango comienza antes de los últimos 10 días
  if (safeStart < addDaysISO(hoyChile, -10)) {
    const archiveEnd = safeEnd < addDaysISO(hoyChile, -1) ? safeEnd : addDaysISO(hoyChile, -1);
    if (archiveEnd >= safeStart) {
      const archiveUrl = `https://archive-api.open-meteo.com/v1/archive?latitude=${encodeURIComponent(
        params.lat.toFixed(6)
      )}&longitude=${encodeURIComponent(
        params.lng.toFixed(6)
      )}&start_date=${safeStart}&end_date=${archiveEnd}&hourly=${hourlyVars}&daily=${dailyVars}&timezone=America%2FSantiago`;
      requests.push(
        fetchJsonWithTimeout(archiveUrl, 18000).then((json) => {
          mergeOpenMeteoJson(json, hourlyMap, dailyMap);
        })
      );
    }
  }

  // 2. Forecast con past_days=14 si el rango toca los últimos 14 días o hoy/próximos días
  if (safeEnd >= recentWindowStart && safeStart <= forecastMaxEnd) {
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      params.lat.toFixed(6)
    )}&longitude=${encodeURIComponent(
      params.lng.toFixed(6)
    )}&hourly=${hourlyVars}&daily=${dailyVars}&timezone=America%2FSantiago&past_days=14&forecast_days=7`;
    requests.push(
      fetchJsonWithTimeout(forecastUrl, 16000).then((json) => {
        mergeOpenMeteoJson(json, hourlyMap, dailyMap);
      })
    );
  }

  if (requests.length > 0) {
    await Promise.all(requests);
  }

  // Agrupar horas válidas dentro del rango [safeStart, safeEnd]
  const byDay = new Map<string, RawHourlyBucket[]>();
  for (const item of hourlyMap.values()) {
    if (item.fecha < safeStart || item.fecha > safeEnd) continue;
    let arr = byDay.get(item.fecha);
    if (!arr) {
      arr = [];
      byDay.set(item.fecha, arr);
    }
    arr.push(item);
  }

  const sortedDates = Array.from(byDay.keys()).sort((a, b) => a.localeCompare(b));

  const horas: HoraTelemetriaClimatica[] = [];
  const dias: DiaTelemetriaClimatica[] = [];

  let rangoRainAcum = 0;
  let rangoEtoAcum = 0;
  let rangoEtcAcum = 0;
  let rangoHfAcum = 0;
  let rangoGdAcum = 0;

  let tempMinAbsC: number | null = null;
  let tempMaxAbsC: number | null = null;
  let tempSumAll = 0;
  let hrSumAll = 0;
  let windSumAll = 0;
  let radMaxAbs: number | null = null;
  let totalHoursCount = 0;

  // Precalcular aportes diarios del rango para anclar sin saltos si calibracionFechaCorte está dentro [safeStart, safeEnd]
  let rangoHfHastaCorte = 0;
  let rangoGdHastaCorte = 0;
  if (calActiva && corteCal && corteCal >= safeStart) {
    for (const fecha of sortedDates) {
      if (fecha > corteCal) continue;
      const dayHours = (byDay.get(fecha) || []).slice().sort((a, b) => a.horaNum - b.horaNum);
      if (dayHours.length === 0) continue;
      const dOverride = dailyMap.get(fecha);
      const temps = dayHours.map((h) => h.tempC);
      const dayTempMin = Number((dOverride?.tempMinC ?? Math.min(...temps)).toFixed(2));
      const dayTempMax = Number((dOverride?.tempMaxC ?? Math.max(...temps)).toFixed(2));
      const enHF = estaEnVentana(fecha, fecha, iniHF, finHF);
      const enGD = estaEnVentana(fecha, fecha, iniGD, finGD);
      if (enHF) {
        rangoHfHastaCorte += calcularHorasFrioDiarias(temps, modeloHF, dayTempMin, dayTempMax);
      }
      if (enGD) {
        rangoGdHastaCorte += calcularGradosDiaPeriodo(dayTempMin, dayTempMax, tempBaseGddC, tempTechoGddC, 1);
      }
    }
  }
  const calOffsetHF =
    calActiva && corteCal && corteCal >= safeStart ? baseCalHF - rangoHfHastaCorte : baseTemporadaHF;
  const calOffsetGD =
    calActiva && corteCal && corteCal >= safeStart ? baseCalGD - rangoGdHastaCorte : baseTemporadaGD;
  const effectiveBaseHF = Number(Math.max(0, calOffsetHF).toFixed(1));
  const effectiveBaseGD = Number(Math.max(0, calOffsetGD).toFixed(1));

  for (const fecha of sortedDates) {
    const dayHours = (byDay.get(fecha) || []).sort((a, b) => a.horaNum - b.horaNum);
    if (dayHours.length === 0) continue;

    const fechaObj = new Date(`${fecha}T12:00:00`);
    const kcDia =
      typeof params.kcOverride === 'number' && Number.isFinite(params.kcOverride) && params.kcOverride > 0
        ? Number(params.kcOverride.toFixed(2))
        : getDefaultSeasonalKc(fechaObj).kc;

    const dOverride = dailyMap.get(fecha);
    const temps = dayHours.map((h) => h.tempC);
    const rhs = dayHours.map((h) => h.humedadPct);
    const winds = dayHours.map((h) => h.vientoKmH);
    const dirs = dayHours.map((h) => h.vientoDirGrados);
    const rads = dayHours.map((h) => h.radiacionSolarWm2);

    const dayTempMin = Number((dOverride?.tempMinC ?? Math.min(...temps)).toFixed(2));
    const dayTempMax = Number((dOverride?.tempMaxC ?? Math.max(...temps)).toFixed(2));
    const dayTempMean = Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2));

    const dayRhMin = Number(Math.min(...rhs).toFixed(1));
    const dayRhMax = Number(Math.max(...rhs).toFixed(1));
    const dayRhMean = Number((rhs.reduce((a, b) => a + b, 0) / rhs.length).toFixed(1));

    const hourlyRainSum = dayHours.reduce((a, b) => a + b.lluviaMm, 0);
    const dayRain = Number((dOverride?.lluviaMm ?? hourlyRainSum).toFixed(2));

    const hourlyEtoSum = dayHours.reduce((a, b) => a + b.etoMm, 0);
    const dayEto = Number((dOverride?.etoMm ?? hourlyEtoSum).toFixed(2));
    const dayEtc = Number(calcularETc(dayEto, kcDia).toFixed(2));

    const dayWindMean = Number((winds.reduce((a, b) => a + b, 0) / winds.length).toFixed(2));
    const dayWindMax = Number(Math.max(...winds).toFixed(2));
    const dayWindDir = degToCompass16(getCircularMeanDegrees(dirs));

    const dayRadMean = Number((rads.reduce((a, b) => a + b, 0) / rads.length).toFixed(2));
    const dayRadMax = Number(Math.max(...rads).toFixed(2));

    const enVentanaHFDia = estaEnVentana(fecha, fecha, iniHF, finHF);
    const enVentanaGDDia = estaEnVentana(fecha, fecha, iniGD, finGD);
    const dayHf = enVentanaHFDia
      ? calcularHorasFrioDiarias(temps, modeloHF, dayTempMin, dayTempMax)
      : 0;
    const dayGd = enVentanaGDDia
      ? calcularGradosDiaPeriodo(dayTempMin, dayTempMax, tempBaseGddC, tempTechoGddC, 1)
      : 0;

    // Acumulados intra-día para filas horarias
    let diaRainRunning = 0;
    let diaEtoRunning = 0;
    let diaEtcRunning = 0;
    let diaHfRunning = 0;
    let diaGdRawRunning = 0;

    const rawGddWeights = dayHours.map((h) => {
      const eff = Math.min(h.tempC, tempTechoGddC);
      return Math.max(0, eff - tempBaseGddC);
    });
    const rawGddSum = rawGddWeights.reduce((a, b) => a + b, 0);
    const maxHourTemp = Math.max(...temps);
    const maxTempIndices =
      rawGddSum === 0 && dayGd > 0
        ? dayHours.reduce<number[]>((acc, h, i) => {
            if (Math.abs(h.tempC - maxHourTemp) < 0.05) acc.push(i);
            return acc;
          }, [])
        : [];

    const dayShort = fecha.slice(8, 10);

    for (let idx = 0; idx < dayHours.length; idx++) {
      const h = dayHours[idx];
      const nextTemp = idx < dayHours.length - 1 ? dayHours[idx + 1].tempC : h.tempC;
      const prevTemp = idx > 0 ? dayHours[idx - 1].tempC : h.tempC;
      const nextRh = idx < dayHours.length - 1 ? dayHours[idx + 1].humedadPct : h.humedadPct;
      const prevRh = idx > 0 ? dayHours[idx - 1].humedadPct : h.humedadPct;

      // Mín/Máx horario real interpolado entre lectura previa/actual/siguiente o exacto de hora
      const hrTempMin = Number(Math.min(h.tempC, (h.tempC + prevTemp) / 2, (h.tempC + nextTemp) / 2).toFixed(2));
      const hrTempMax = Number(Math.max(h.tempC, (h.tempC + prevTemp) / 2, (h.tempC + nextTemp) / 2).toFixed(2));
      const hrRhMin = Number(Math.min(h.humedadPct, (h.humedadPct + prevRh) / 2, (h.humedadPct + nextRh) / 2).toFixed(1));
      const hrRhMax = Number(Math.max(h.humedadPct, (h.humedadPct + prevRh) / 2, (h.humedadPct + nextRh) / 2).toFixed(1));

      diaRainRunning = Number((diaRainRunning + h.lluviaMm).toFixed(2));
      diaEtoRunning = Number((diaEtoRunning + h.etoMm).toFixed(2));
      const hrEtc = Number(calcularETc(h.etoMm, kcDia).toFixed(2));
      diaEtcRunning = Number((diaEtcRunning + hrEtc).toFixed(2));

      const hfHoraRaw = enVentanaHFDia ? computeHourlyChillContribution(h.tempC, modeloHF) : 0;
      const hfHora = Number(hfHoraRaw.toFixed(2));
      diaHfRunning = Number(Math.max(0, diaHfRunning + hfHoraRaw).toFixed(2));

      // Distribuir el GDD oficial del día proporcionalmente según las horas sobre T° Base (o pico máximo diario si el seno cruza > base entre horas)
      const gdHora =
        dayGd <= 0
          ? 0
          : rawGddSum > 0
          ? Number(((rawGddWeights[idx] / rawGddSum) * dayGd).toFixed(2))
          : maxTempIndices.includes(idx) && maxTempIndices.length > 0
          ? Number((dayGd / maxTempIndices.length).toFixed(2))
          : 0;
      diaGdRawRunning = Number((diaGdRawRunning + gdHora).toFixed(2));

      const horaStr = String(h.horaNum).padStart(2, '0');
      horas.push({
        isoDateTime: h.isoDateTime,
        fecha,
        hora: `${horaStr}:00`,
        etiquetaCorta: `${dayShort} ${horaStr}h`,
        tempC: Number(h.tempC.toFixed(2)),
        tempMinC: hrTempMin,
        tempMaxC: hrTempMax,
        humedadPct: Number(h.humedadPct.toFixed(1)),
        humedadMinPct: hrRhMin,
        humedadMaxPct: hrRhMax,
        lluviaMm: Number(h.lluviaMm.toFixed(2)),
        lluviaAcumDiaMm: diaRainRunning,
        etoMm: Number(h.etoMm.toFixed(2)),
        etoAcumDiaMm: diaEtoRunning,
        etcMm: hrEtc,
        etcAcumDiaMm: diaEtcRunning,
        kcAplicado: kcDia,
        vientoKmH: Number(h.vientoKmH.toFixed(2)),
        vientoDirGrados: Math.round(h.vientoDirGrados),
        vientoDirCardinal: degToCompass16(h.vientoDirGrados),
        radiacionSolarWm2: Number(h.radiacionSolarWm2.toFixed(2)),
        horasFrioHora: hfHora,
        horasFrioAcumDia: diaHfRunning,
        horasFrioAcumRango: Number((rangoHfAcum + diaHfRunning).toFixed(2)),
        horasFrioAcumTemporada: Number((effectiveBaseHF + rangoHfAcum + diaHfRunning).toFixed(1)),
        gradosDiaHora: gdHora,
        gradosDiaAcumDia: diaGdRawRunning,
        gradosDiaAcumRango: Number((rangoGdAcum + diaGdRawRunning).toFixed(2)),
        gradosDiaAcumTemporada: Number((effectiveBaseGD + rangoGdAcum + diaGdRawRunning).toFixed(2)),
      });

      tempMinAbsC = tempMinAbsC === null ? h.tempC : Math.min(tempMinAbsC, h.tempC);
      tempMaxAbsC = tempMaxAbsC === null ? h.tempC : Math.max(tempMaxAbsC, h.tempC);
      tempSumAll += h.tempC;
      hrSumAll += h.humedadPct;
      windSumAll += h.vientoKmH;
      radMaxAbs = radMaxAbs === null ? h.radiacionSolarWm2 : Math.max(radMaxAbs, h.radiacionSolarWm2);
      totalHoursCount += 1;
    }

    rangoRainAcum = Number((rangoRainAcum + dayRain).toFixed(2));
    rangoEtoAcum = Number((rangoEtoAcum + dayEto).toFixed(2));
    rangoEtcAcum = Number((rangoEtcAcum + dayEtc).toFixed(2));
    rangoHfAcum = Number((rangoHfAcum + dayHf).toFixed(1));
    rangoGdAcum = Number((rangoGdAcum + dayGd).toFixed(1));

    dias.push({
      fecha,
      tempMediaC: dayTempMean,
      tempMinC: dayTempMin,
      tempMaxC: dayTempMax,
      humedadMediaPct: dayRhMean,
      humedadMinPct: dayRhMin,
      humedadMaxPct: dayRhMax,
      lluviaDiaMm: dayRain,
      lluviaAcumRangoMm: rangoRainAcum,
      etoDiaMm: dayEto,
      etoAcumRangoMm: rangoEtoAcum,
      etcDiaMm: dayEtc,
      etcAcumRangoMm: rangoEtcAcum,
      kcAplicado: kcDia,
      vientoPromKmH: dayWindMean,
      vientoMaxKmH: dayWindMax,
      vientoDirPredominante: dayWindDir,
      radiacionMediaWm2: dayRadMean,
      radiacionMaxWm2: dayRadMax,
      horasFrioDia: dayHf,
      horasFrioAcumRango: rangoHfAcum,
      horasFrioAcumTemporada: Number((effectiveBaseHF + rangoHfAcum).toFixed(1)),
      gradosDiaDia: dayGd,
      gradosDiaAcumRango: rangoGdAcum,
      gradosDiaAcumTemporada: Number((effectiveBaseGD + rangoGdAcum).toFixed(1)),
    });
  }

  return {
    startDate: safeStart,
    endDate: safeEnd,
    lat: params.lat,
    lng: params.lng,
    modeloHF,
    tempBaseGddC,
    tempTechoGddC,
    baseTemporadaHF,
    baseTemporadaGD,
    horas,
    dias,
    resumen: {
      tempMinAbsC: tempMinAbsC !== null ? Number(tempMinAbsC.toFixed(1)) : null,
      tempMaxAbsC: tempMaxAbsC !== null ? Number(tempMaxAbsC.toFixed(1)) : null,
      tempPromC: totalHoursCount > 0 ? Number((tempSumAll / totalHoursCount).toFixed(1)) : null,
      hrPromPct: totalHoursCount > 0 ? Number((hrSumAll / totalHoursCount).toFixed(1)) : null,
      lluviaTotalMm: rangoRainAcum,
      etoTotalMm: rangoEtoAcum,
      etcTotalMm: rangoEtcAcum,
      vientoPromKmH: totalHoursCount > 0 ? Number((windSumAll / totalHoursCount).toFixed(1)) : null,
      radiacionMaxWm2: radMaxAbs !== null ? Number(radMaxAbs.toFixed(0)) : null,
      horasFrioTotalRango: rangoHfAcum,
      gradosDiaTotalRango: rangoGdAcum,
    },
  };
}

export function exportarTelemetriaExcel(params: {
  data: TelemetriaHistoricaResult;
  modo: 'horario' | 'diario';
  ubicacionNombre: string;
}): void {
  const { data, modo, ubicacionNombre } = params;
  const rows =
    modo === 'horario'
      ? data.horas.map((h) => ({
          'Fecha y Hora': `${h.fecha} ${h.hora}`,
          'Etiqueta': h.etiquetaCorta,
          'Temp (°C)': h.tempC,
          'Temp Mín (°C)': h.tempMinC,
          'Temp Máx (°C)': h.tempMaxC,
          'Humedad Relativa (%)': h.humedadPct,
          'HR Mín (%)': h.humedadMinPct,
          'HR Máx (%)': h.humedadMaxPct,
          'Lluvia (mm)': h.lluviaMm,
          'Lluvia Acum. Día (mm)': h.lluviaAcumDiaMm,
          'ETo (mm)': h.etoMm,
          'ETo Acum. Día (mm)': h.etoAcumDiaMm,
          'Kc Aplicado': h.kcAplicado,
          'ETc (mm)': h.etcMm,
          'ETc Acum. Día (mm)': h.etcAcumDiaMm,
          'Vel. Viento Prom. (km/h)': h.vientoKmH,
          'Dir. Viento': h.vientoDirCardinal,
          'Radiación Solar (W/m²)': h.radiacionSolarWm2,
          'Horas Frío (h)': h.horasFrioHora,
          'Horas Frío Acum. Rango (h)': h.horasFrioAcumRango,
          'Horas Frío Acum. Temporada (h)': h.horasFrioAcumTemporada,
          'Grados Día (°D)': h.gradosDiaHora,
          'Grados Día Acum. Día (°D)': h.gradosDiaAcumDia,
          'Grados Día Acum. Temporada (°D)': h.gradosDiaAcumTemporada,
        }))
      : data.dias.map((d) => ({
          'Fecha': d.fecha,
          'Temp Media (°C)': d.tempMediaC,
          'Temp Mín (°C)': d.tempMinC,
          'Temp Máx (°C)': d.tempMaxC,
          'Humedad Media (%)': d.humedadMediaPct,
          'HR Mín (%)': d.humedadMinPct,
          'HR Máx (%)': d.humedadMaxPct,
          'Lluvia Día (mm)': d.lluviaDiaMm,
          'Lluvia Acum. Rango (mm)': d.lluviaAcumRangoMm,
          'ETo Día (mm)': d.etoDiaMm,
          'ETo Acum. Rango (mm)': d.etoAcumRangoMm,
          'Kc Aplicado': d.kcAplicado,
          'ETc Día (mm)': d.etcDiaMm,
          'ETc Acum. Rango (mm)': d.etcAcumRangoMm,
          'Vel. Viento Prom. (km/h)': d.vientoPromKmH,
          'Vel. Viento Máx. (km/h)': d.vientoMaxKmH,
          'Dir. Viento Predominante': d.vientoDirPredominante,
          'Radiación Solar Prom. (W/m²)': d.radiacionMediaWm2,
          'Radiación Solar Máx. (W/m²)': d.radiacionMaxWm2,
          'Horas Frío Día (h)': d.horasFrioDia,
          'Horas Frío Acum. Rango (h)': d.horasFrioAcumRango,
          'Horas Frío Acum. Temporada (h)': d.horasFrioAcumTemporada,
          'Grados Día (°D)': d.gradosDiaDia,
          'Grados Día Acum. Rango (°D)': d.gradosDiaAcumRango,
          'Grados Día Acum. Temporada (°D)': d.gradosDiaAcumTemporada,
        }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, modo === 'horario' ? 'Datos Horarios' : 'Resumen Diario');

  const metaSheet = XLSX.utils.json_to_sheet([
    {
      Ubicacion: ubicacionNombre,
      Latitud: data.lat,
      Longitud: data.lng,
      Desde: data.startDate,
      Hasta: data.endDate,
      ModeloHorasFrio: data.modeloHF,
      TempBaseGDD: data.tempBaseGddC,
      TempTechoGDD: data.tempTechoGddC,
      ExportadoEn: new Date().toLocaleString('es-CL'),
    },
  ]);
  XLSX.utils.book_append_sheet(wb, metaSheet, 'Estacion');

  const filename = `Telemetria_Clima_${modo}_${data.startDate}_a_${data.endDate}.xlsx`;
  XLSX.writeFile(wb, filename);
}
