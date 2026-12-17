import * as XLSX from 'xlsx';
import type { ClimaCondiciones } from '../types/campo';
import { addDaysISO, getChileTodayISO } from './autoTermicaHuerto';

export interface LluviaManualAnioConfig {
  totalMm: number;
  fechaCorte?: string;
  nota?: string;
}

export interface ResumenLluviaAnio {
  anio: number;
  esAnioActual: boolean;
  hastaFechaIso: string;
  totalAnioMm: number;
  totalMismaFechaMm: number;
  totalMesesMm: number[]; // 12 elementos (Ene..Dic)
  acumuladoMesesMm: number[]; // 12 elementos acumulados Ene..Dic
  diasConLluvia: number; // días >= 1.0 mm
  diasConLluviaMismaFecha: number;
  diaMaxFecha: string | null;
  diaMaxMm: number;
  mesMasLluviosoIdx: number; // 0..11
  mesMasLluviosoMm: number;
  fuente: 'estacion_calibrada' | 'satelital';
  calibracion?: LluviaManualAnioConfig;
  mmPostCorteSatelite: number;
}

export interface ComparacionLluviaAnualResult {
  lat: number;
  lng: number;
  hoyChile: string;
  aniosDisponibles: number[];
  resumenPorAnio: ResumenLluviaAnio[];
  promedioHistoricoCompletoMm: number;
  promedioHistoricoMismaFechaMm: number;
  promedioMensualMm: number[]; // 12 meses promedio de años históricos cerrados
}

export const MESES_CORTOS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

export const MESES_LARGOS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

interface RawDailyPrecipitationCache {
  cachedDay: string;
  latKey: string;
  lngKey: string;
  startYear: number;
  endYear: number;
  dailyByDate: Record<string, number>;
}

const CACHE_KEY_PREFIX = 'fundo_lluvia_historica_v1';

interface OpenMeteoDailyRainJson {
  daily?: {
    time?: string[];
    precipitation_sum?: Array<number | null>;
  };
}

async function fetchRainJsonWithTimeout(
  url: string,
  timeoutMs = 20000
): Promise<OpenMeteoDailyRainJson | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller?.signal });
    if (!res.ok) return null;
    return (await res.json()) as OpenMeteoDailyRainJson;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function mergeDailyRainIntoMap(
  json: OpenMeteoDailyRainJson | null,
  map: Record<string, number>
) {
  const times = json?.daily?.time;
  const rains = json?.daily?.precipitation_sum;
  if (!Array.isArray(times) || !Array.isArray(rains)) return;
  for (let i = 0; i < times.length; i++) {
    const fecha = times[i];
    const mm = rains[i];
    if (typeof fecha === 'string' && fecha.length >= 10 && typeof mm === 'number' && Number.isFinite(mm)) {
      map[fecha.slice(0, 10)] = Number(Math.max(0, mm).toFixed(2));
    }
  }
}

function readRainCache(latKey: string, lngKey: string, startYear: number, hoyChile: string): Record<string, number> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}_${latKey}_${lngKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RawDailyPrecipitationCache;
    if (
      parsed &&
      parsed.cachedDay === hoyChile &&
      parsed.startYear <= startYear &&
      parsed.dailyByDate &&
      Object.keys(parsed.dailyByDate).length > 0
    ) {
      return parsed.dailyByDate;
    }
  } catch {
    // ignore cache errors
  }
  return null;
}

function writeRainCache(
  latKey: string,
  lngKey: string,
  startYear: number,
  endYear: number,
  hoyChile: string,
  dailyByDate: Record<string, number>
) {
  if (typeof window === 'undefined') return;
  try {
    const payload: RawDailyPrecipitationCache = {
      cachedDay: hoyChile,
      latKey,
      lngKey,
      startYear,
      endYear,
      dailyByDate,
    };
    localStorage.setItem(`${CACHE_KEY_PREFIX}_${latKey}_${lngKey}`, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

export async function fetchDailyPrecipitationMultiYear(params: {
  lat: number;
  lng: number;
  startYear?: number;
  forceRefresh?: boolean;
}): Promise<{ dailyByDate: Record<string, number>; hoyChile: string; endYear: number }> {
  const hoyChile = getChileTodayISO();
  const endYear = parseInt(hoyChile.slice(0, 4), 10) || new Date().getFullYear();
  const startYear = Math.min(endYear, params.startYear ?? endYear - 8); // 9 años por defecto (ej. 2018-2026)

  const latKey = params.lat.toFixed(3);
  const lngKey = params.lng.toFixed(3);

  if (!params.forceRefresh) {
    const cached = readRainCache(latKey, lngKey, startYear, hoyChile);
    if (cached) {
      return { dailyByDate: cached, hoyChile, endYear };
    }
  }

  const dailyByDate: Record<string, number> = {};
  const startDate = `${startYear}-01-01`;
  const archiveEnd = addDaysISO(hoyChile, -1);

  const requests: Promise<void>[] = [];

  if (archiveEnd >= startDate) {
    const archiveUrl = `https://archive-api.open-meteo.com/v1/archive?latitude=${encodeURIComponent(
      params.lat.toFixed(6)
    )}&longitude=${encodeURIComponent(
      params.lng.toFixed(6)
    )}&start_date=${startDate}&end_date=${archiveEnd}&daily=precipitation_sum&timezone=America%2FSantiago`;
    requests.push(
      fetchRainJsonWithTimeout(archiveUrl, 22000).then((json) => {
        mergeDailyRainIntoMap(json, dailyByDate);
      })
    );
  }

  const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    params.lat.toFixed(6)
  )}&longitude=${encodeURIComponent(
    params.lng.toFixed(6)
  )}&daily=precipitation_sum&timezone=America%2FSantiago&past_days=14&forecast_days=1`;
  requests.push(
    fetchRainJsonWithTimeout(forecastUrl, 16000).then((json) => {
      mergeDailyRainIntoMap(json, dailyByDate);
    })
  );

  await Promise.all(requests);

  if (Object.keys(dailyByDate).length > 0) {
    writeRainCache(latKey, lngKey, startYear, endYear, hoyChile, dailyByDate);
  }

  return { dailyByDate, hoyChile, endYear };
}

export function buildComparacionLluviaAnual(params: {
  dailyByDate: Record<string, number>;
  lat: number;
  lng: number;
  hoyChile: string;
  startYear: number;
  endYear: number;
  calibracionPorAnio?: ClimaCondiciones['lluviaAnualManualPorAnio'];
}): ComparacionLluviaAnualResult {
  const { dailyByDate, lat, lng, hoyChile, startYear, endYear, calibracionPorAnio } = params;
  const hoyMmDd = hoyChile.slice(5, 10); // 'MM-DD'

  const years: number[] = [];
  for (let y = endYear; y >= startYear; y--) {
    years.push(y);
  }

  const fechasPorAnio = new Map<number, Array<{ fecha: string; mm: number }>>();
  for (const y of years) {
    fechasPorAnio.set(y, []);
  }

  for (const [fecha, rawMm] of Object.entries(dailyByDate)) {
    if (fecha > hoyChile) continue;
    const yr = parseInt(fecha.slice(0, 4), 10);
    const arr = fechasPorAnio.get(yr);
    if (arr) {
      arr.push({ fecha, mm: Math.max(0, Number(rawMm) || 0) });
    }
  }

  const resumenPorAnio: ResumenLluviaAnio[] = years.map((yr) => {
    const esAnioActual = yr === endYear;
    const registros = (fechasPorAnio.get(yr) || []).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const hastaFechaIso = esAnioActual ? hoyChile : `${yr}-12-31`;
    const cutoffMmDd = esAnioActual ? hoyMmDd : hoyMmDd;

    const meses = new Array<number>(12).fill(0);
    let totalSat = 0;
    let totalSatMismaFecha = 0;
    let diasConLluvia = 0;
    let diasConLluviaMismaFecha = 0;
    let diaMaxFecha: string | null = null;
    let diaMaxMm = 0;

    for (const item of registros) {
      const monthIdx = Math.min(11, Math.max(0, parseInt(item.fecha.slice(5, 7), 10) - 1));
      const mmDd = item.fecha.slice(5, 10);
      totalSat += item.mm;
      meses[monthIdx] += item.mm;
      if (item.mm >= 1.0) diasConLluvia += 1;

      if (mmDd <= cutoffMmDd) {
        totalSatMismaFecha += item.mm;
        if (item.mm >= 1.0) diasConLluviaMismaFecha += 1;
      }

      if (item.mm > diaMaxMm) {
        diaMaxMm = item.mm;
        diaMaxFecha = item.fecha;
      }
    }

    const cal = calibracionPorAnio?.[String(yr)];
    let totalAnioMm = Number(totalSat.toFixed(1));
    let totalMismaFechaMm = Number(totalSatMismaFecha.toFixed(1));
    let mmPostCorteSatelite = 0;
    let fuente: ResumenLluviaAnio['fuente'] = 'satelital';
    const mesesAjustados = [...meses];

    if (cal && typeof cal.totalMm === 'number' && Number.isFinite(cal.totalMm) && cal.totalMm >= 0) {
      fuente = 'estacion_calibrada';
      const baseManual = Math.max(0, cal.totalMm);
      const corte = cal.fechaCorte && cal.fechaCorte.startsWith(`${yr}-`) ? cal.fechaCorte : undefined;

      if (corte) {
        let satPre = 0;
        let satPost = 0;
        let satPostMismaFecha = 0;
        for (const item of registros) {
          if (item.fecha <= corte) {
            satPre += item.mm;
          } else {
            satPost += item.mm;
            if (item.fecha.slice(5, 10) <= cutoffMmDd) {
              satPostMismaFecha += item.mm;
            }
          }
        }
        mmPostCorteSatelite = Number(satPost.toFixed(1));
        totalAnioMm = Number((baseManual + satPost).toFixed(1));
        totalMismaFechaMm =
          hoyChile <= corte
            ? Number(baseManual.toFixed(1))
            : Number((baseManual + satPostMismaFecha).toFixed(1));

        if (satPre > 0) {
          const factorPre = baseManual / satPre;
          for (let m = 0; m < 12; m++) {
            const preMes = registros
              .filter((r) => parseInt(r.fecha.slice(5, 7), 10) - 1 === m && r.fecha <= corte)
              .reduce((a, b) => a + b.mm, 0);
            const postMes = registros
              .filter((r) => parseInt(r.fecha.slice(5, 7), 10) - 1 === m && r.fecha > corte)
              .reduce((a, b) => a + b.mm, 0);
            mesesAjustados[m] = preMes * factorPre + postMes;
          }
        }
      } else {
        totalAnioMm = Number(baseManual.toFixed(1));
        if (totalSat > 0) {
          const factor = baseManual / totalSat;
          totalMismaFechaMm = Number((totalSatMismaFecha * factor).toFixed(1));
          for (let m = 0; m < 12; m++) {
            mesesAjustados[m] = meses[m] * factor;
          }
        } else {
          totalMismaFechaMm = Number(baseManual.toFixed(1));
        }
      }
    }

    const totalMesesMm = mesesAjustados.map((v) => Number(v.toFixed(1)));
    const acumuladoMesesMm: number[] = [];
    let running = 0;
    const currentMonthIdx = parseInt(hoyChile.slice(5, 7), 10) - 1;
    for (let m = 0; m < 12; m++) {
      if (esAnioActual && m > currentMonthIdx) {
        acumuladoMesesMm.push(Number(running.toFixed(1)));
      } else {
        running += totalMesesMm[m];
        acumuladoMesesMm.push(Number(running.toFixed(1)));
      }
    }
    if (esAnioActual && totalMesesMm.slice(0, currentMonthIdx + 1).reduce((a, b) => a + b, 0) === 0 && totalAnioMm > 0) {
      acumuladoMesesMm[currentMonthIdx] = totalAnioMm;
    }

    let mesMasLluviosoIdx = 0;
    let mesMasLluviosoMm = 0;
    totalMesesMm.forEach((mm, idx) => {
      if (mm > mesMasLluviosoMm) {
        mesMasLluviosoMm = mm;
        mesMasLluviosoIdx = idx;
      }
    });

    return {
      anio: yr,
      esAnioActual,
      hastaFechaIso,
      totalAnioMm,
      totalMismaFechaMm,
      totalMesesMm,
      acumuladoMesesMm,
      diasConLluvia,
      diasConLluviaMismaFecha,
      diaMaxFecha,
      diaMaxMm: Number(diaMaxMm.toFixed(1)),
      mesMasLluviosoIdx,
      mesMasLluviosoMm: Number(mesMasLluviosoMm.toFixed(1)),
      fuente,
      calibracion: cal,
      mmPostCorteSatelite,
    };
  });

  const cerrados = resumenPorAnio.filter((r) => !r.esAnioActual && (r.totalAnioMm > 0 || r.diasConLluvia > 0));
  const poolPromedio = cerrados.length > 0 ? cerrados : resumenPorAnio;

  const promedioHistoricoCompletoMm =
    poolPromedio.length > 0
      ? Number(
          (
            poolPromedio.reduce((acc, r) => acc + r.totalAnioMm, 0) /
            poolPromedio.length
          ).toFixed(1)
        )
      : 0;

  const promedioHistoricoMismaFechaMm =
    poolPromedio.length > 0
      ? Number(
          (
            poolPromedio.reduce((acc, r) => acc + r.totalMismaFechaMm, 0) /
            poolPromedio.length
          ).toFixed(1)
        )
      : 0;

  const promedioMensualMm = new Array<number>(12).fill(0).map((_, mIdx) => {
    if (poolPromedio.length === 0) return 0;
    const sumM = poolPromedio.reduce((acc, r) => acc + (r.totalMesesMm[mIdx] || 0), 0);
    return Number((sumM / poolPromedio.length).toFixed(1));
  });

  return {
    lat,
    lng,
    hoyChile,
    aniosDisponibles: years,
    resumenPorAnio,
    promedioHistoricoCompletoMm,
    promedioHistoricoMismaFechaMm,
    promedioMensualMm,
  };
}

export function exportarLluviaAnualExcel(params: {
  comparacion: ComparacionLluviaAnualResult;
  ubicacionNombre: string;
}) {
  const { comparacion, ubicacionNombre } = params;
  const wb = XLSX.utils.book_new();

  const resumenRows = comparacion.resumenPorAnio.map((r) => ({
    Año: r.anio,
    'Total Año (mm)': r.totalAnioMm,
    [`Acum. al ${comparacion.hoyChile.slice(5)} (mm)`]: r.totalMismaFechaMm,
    'Dif. vs Prom. Histórico (mm)': Number((r.totalMismaFechaMm - comparacion.promedioHistoricoMismaFechaMm).toFixed(1)),
    'Días c/ Lluvia (≥1 mm)': r.diasConLluvia,
    'Mes Más Lluvioso': `${MESES_LARGOS_ES[r.mesMasLluviosoIdx]} (${r.mesMasLluviosoMm} mm)`,
    'Máx. 24h (mm)': r.diaMaxMm,
    'Fecha Máx. 24h': r.diaMaxFecha || '—',
    Fuente: r.fuente === 'estacion_calibrada' ? 'Pluviómetro Local + Satélite' : 'Open-Meteo Histórico',
  }));

  const mensualRows = MESES_LARGOS_ES.map((mesNombre, idx) => {
    const row: Record<string, string | number> = { Mes: mesNombre };
    for (const r of comparacion.resumenPorAnio) {
      row[`${r.anio} (mm)`] = r.totalMesesMm[idx] ?? 0;
    }
    row['Promedio Histórico (mm)'] = comparacion.promedioMensualMm[idx] ?? 0;
    return row;
  });

  const ws1 = XLSX.utils.json_to_sheet(resumenRows);
  const ws2 = XLSX.utils.json_to_sheet(mensualRows);
  XLSX.utils.book_append_sheet(wb, ws1, 'Resumen Anual');
  XLSX.utils.book_append_sheet(wb, ws2, 'Detalle Mensual');

  const safeLoc = ubicacionNombre.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 24) || 'Predio';
  XLSX.writeFile(wb, `Lluvia_Anual_${safeLoc}_${comparacion.hoyChile}.xlsx`);
}
