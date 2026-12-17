import { ClimaCondiciones } from '../types/campo';
import {
  HoraVentanaPulverizacion,
  parseOpenMeteoHourlyPulverizacion,
} from './pulverizacionHelper';
import {
  parseUvForecastResponse,
  PronosticoUvGeorreferenciado,
} from './uvAlertas';

export interface DiaPronosticoLive {
  fecha: string;
  tempMin: number;
  tempMax: number;
  precipitacionMm: number;
  probabilidadLluvia: number;
  eto: number;
  uvMax?: number;
  codigoClima: number;
  descripcion: string;
}

export interface LiveOrchardWeatherResult {
  clima: ClimaCondiciones;
  uvForecast: PronosticoUvGeorreferenciado;
  pronostico7Dias: DiaPronosticoLive[];
  hourlyPulv: HoraVentanaPulverizacion[];
}

export function getDireccionVientoCardinal(deg: number): string {
  const direcciones = [
    'Norte (N)',
    'Nor-Este (NE)',
    'Este (E)',
    'Sur-Este (SE)',
    'Sur (S)',
    'Sur-Poniente (SW)',
    'Poniente (W)',
    'Nor-Poniente (NW)',
  ];
  const normalized = ((Number.isFinite(deg) ? deg : 180) % 360 + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return direcciones[idx] || 'Sur (S)';
}

export function interpretarCodigoWmoClima(codigo: number): {
  descripcion: string;
  estadoCielo: ClimaCondiciones['estadoCielo'];
} {
  if (codigo === 0) return { descripcion: 'Despejado / Soleado', estadoCielo: 'Soleado' };
  if (codigo === 1 || codigo === 2) {
    return { descripcion: 'Parcialmente Nublado', estadoCielo: 'Parcialmente Nublado' };
  }
  if (codigo === 3) return { descripcion: 'Nublado', estadoCielo: 'Nublado' };
  if (codigo === 45 || codigo === 48) {
    return { descripcion: 'Niebla / Neblina matinal', estadoCielo: 'Nublado' };
  }
  if (codigo >= 51 && codigo <= 55) {
    return { descripcion: 'Llovizna leve', estadoCielo: 'Lluvia Moderada' };
  }
  if (codigo >= 61 && codigo <= 67) {
    return { descripcion: 'Lluvia Moderada / Intensa', estadoCielo: 'Lluvia Moderada' };
  }
  if (codigo >= 80 && codigo <= 82) {
    return { descripcion: 'Chubascos', estadoCielo: 'Lluvia Moderada' };
  }
  if (codigo >= 95) {
    return { descripcion: 'Tormenta Eléctrica', estadoCielo: 'Lluvia Moderada' };
  }
  return { descripcion: 'Despejado', estadoCielo: 'Soleado' };
}

export function parseLiveOrchardWeatherResponse(
  data: any,
  existingClima?: Partial<ClimaCondiciones>
): LiveOrchardWeatherResult {
  const current = data?.current;
  const daily = data?.daily;
  if (!current || !daily) {
    throw new Error('Datos climáticos incompletos recibidos');
  }

  const uvParsed = parseUvForecastResponse(data);
  const hourlyPulv = parseOpenMeteoHourlyPulverizacion(data);

  const dailyTimes: string[] = Array.isArray(daily.time) ? daily.time : [];
  const matchedIdx = dailyTimes.indexOf(uvParsed.fechaLocal);
  const todayIdx = matchedIdx >= 0 ? matchedIdx : 0;

  const rawTempActual = Number(current.temperature_2m);
  const tempActual = Number.isFinite(rawTempActual)
    ? Math.round(rawTempActual * 10) / 10
    : existingClima?.temperaturaActual ?? 15;

  const rawDailyMin = Number(daily.temperature_2m_min?.[todayIdx]);
  const rawDailyMax = Number(daily.temperature_2m_max?.[todayIdx]);

  // Asegurar consistencia física: tempMin <= tempActual <= tempMax
  const tempMin = Number.isFinite(rawDailyMin)
    ? Math.round(Math.min(rawDailyMin, tempActual) * 10) / 10
    : tempActual;
  const tempMax = Number.isFinite(rawDailyMax)
    ? Math.round(Math.max(rawDailyMax, tempActual) * 10) / 10
    : tempActual;

  const rawHr = Number(current.relative_humidity_2m);
  const humedad = Number.isFinite(rawHr)
    ? Math.max(0, Math.min(100, Math.round(rawHr)))
    : existingClima?.humedadRelativa ?? 60;

  const rawWind = Number(current.wind_speed_10m);
  const vientoKmH = Number.isFinite(rawWind)
    ? Math.max(0, Math.round(rawWind * 10) / 10)
    : existingClima?.velocidadVientoKmH ?? 0;

  const direccionViento = getDireccionVientoCardinal(Number(current.wind_direction_10m ?? 180));
  const precipitacionActual = Number.isFinite(Number(current.precipitation))
    ? Math.max(0, Number(current.precipitation))
    : 0;
  const probLluvia = Number.isFinite(Number(daily.precipitation_probability_max?.[todayIdx]))
    ? Math.max(0, Math.min(100, Math.round(Number(daily.precipitation_probability_max[todayIdx]))))
    : 0;
  const rawEto = Number(daily.et0_fao_evapotranspiration?.[todayIdx]);
  const eto = Number.isFinite(rawEto) ? Math.max(0, Math.round(rawEto * 10) / 10) : 0;
  const weatherCode = Number(current.weather_code ?? 0);
  const { estadoCielo } = interpretarCodigoWmoClima(weatherCode);

  // Modelos Fitosanitarios para Kiwi Hayward
  let riesgoPsa: ClimaCondiciones['riesgoPsa'] = 'Bajo';
  if (
    tempActual >= 9 &&
    tempActual <= 22 &&
    (precipitacionActual > 0.5 || probLluvia >= 60 || humedad >= 85)
  ) {
    riesgoPsa = precipitacionActual > 2 ? 'Crítico' : 'Alto';
  } else if (
    tempActual >= 9 &&
    tempActual <= 22 &&
    (humedad >= 70 || probLluvia >= 30)
  ) {
    riesgoPsa = 'Medio';
  }

  let riesgoBotrytis: ClimaCondiciones['riesgoBotrytis'] = 'Bajo';
  if (humedad >= 85 && tempActual >= 13) {
    riesgoBotrytis = 'Alto';
  } else if (humedad >= 75) {
    riesgoBotrytis = 'Medio';
  }

  const rawRad = Number(current.shortwave_radiation);
  const radiacionSolarWm2 = Number.isFinite(rawRad) ? Math.max(0, Math.round(rawRad)) : undefined;

  const clima: ClimaCondiciones = {
    temperaturaActual: tempActual,
    tempMinima: tempMin,
    tempMaxima: tempMax,
    humedadRelativa: humedad,
    velocidadVientoKmH: vientoKmH,
    direccionViento,
    probabilidadLluvia: probLluvia,
    alertaHelada: tempMin <= 1.5 || tempActual <= 1.5,
    riesgoPsa,
    riesgoBotrytis,
    evapotranspiracionEtoMmDia: eto,
    kcCultivo: existingClima?.kcCultivo,
    kcEstacionLabel: existingClima?.kcEstacionLabel,
    estadoCielo,
    indiceUvActual: uvParsed.uvActual,
    indiceUvMaximo: uvParsed.uvMaximoDia,
    nivelRiesgoUv: uvParsed.nivelRiesgo,
    horaPicoUv: uvParsed.horaPicoUv,
    fuenteDatos: 'Open-Meteo Satelital',
    estacionUltimaLecturaIso: new Date().toISOString(),
    precipitacionDiaMm: Number(
      Math.max(0, Number(daily.precipitation_sum?.[todayIdx] ?? precipitacionActual ?? 0)).toFixed(1)
    ),
    ...(radiacionSolarWm2 !== undefined ? { radiacionSolarWm2 } : {}),
    ...(existingClima?.lluviaAnualManualPorAnio
      ? { lluviaAnualManualPorAnio: existingClima.lluviaAnualManualPorAnio }
      : {}),
  };

  const pronostico7Dias: DiaPronosticoLive[] = [];
  for (let i = todayIdx; i < Math.min(dailyTimes.length, todayIdx + 7); i++) {
    const wCode = daily.weather_code?.[i] ?? 0;
    const { descripcion } = interpretarCodigoWmoClima(wCode);
    pronostico7Dias.push({
      fecha: dailyTimes[i],
      tempMin: Math.round(Number(daily.temperature_2m_min?.[i] ?? 0) * 10) / 10,
      tempMax: Math.round(Number(daily.temperature_2m_max?.[i] ?? 0) * 10) / 10,
      precipitacionMm: Math.round(Math.max(0, Number(daily.precipitation_sum?.[i] ?? 0)) * 10) / 10,
      probabilidadLluvia: Math.round(Number(daily.precipitation_probability_max?.[i] ?? 0)),
      eto: Math.round(Math.max(0, Number(daily.et0_fao_evapotranspiration?.[i] ?? 0)) * 10) / 10,
      uvMax:
        typeof daily.uv_index_max?.[i] === 'number'
          ? Math.max(0, Math.round(daily.uv_index_max[i] * 10) / 10)
          : undefined,
      codigoClima: wCode,
      descripcion,
    });
  }

  return {
    clima,
    uvForecast: uvParsed,
    pronostico7Dias,
    hourlyPulv,
  };
}

export async function fetchLiveOrchardWeather(params: {
  lat: number;
  lng: number;
  existingClima?: Partial<ClimaCondiciones>;
  signal?: AbortSignal;
}): Promise<LiveOrchardWeatherResult> {
  const { lat, lng, existingClima, signal } = params;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    lat.toFixed(6)
  )}&longitude=${encodeURIComponent(
    lng.toFixed(6)
  )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,uv_index,shortwave_radiation&hourly=uv_index,temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m&daily=temperature_2m_max,temperature_2m_min,et0_fao_evapotranspiration,precipitation_sum,precipitation_probability_max,uv_index_max,weather_code&forecast_days=7&timezone=auto`;

  const res = await fetch(url, { cache: 'no-store', signal });
  if (!res.ok) {
    throw new Error(`Error en servidor meteorológico (${res.status})`);
  }
  const data = await res.json();
  return parseLiveOrchardWeatherResponse(data, existingClima);
}
