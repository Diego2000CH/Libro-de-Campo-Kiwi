import { ClimaCondiciones } from '../types/campo';

export type EstadoVentanaPulverizacion = 'Optima' | 'Precaucion' | 'No Apta';

export interface FactorPulverizacion {
  parametro:
    | 'Viento / Deriva'
    | 'Humedad Relativa'
    | 'Temperatura'
    | 'Delta-T (Evap.)'
    | 'Lluvia / Lavado';
  valorTexto: string;
  estado: EstadoVentanaPulverizacion;
  detalle: string;
}

export interface EvaluacionVentanaPulverizacion {
  estado: EstadoVentanaPulverizacion;
  titulo: string;
  resumen: string;
  recomendacion: string;
  badgeClass: string;
  cardClass: string;
  textClass: string;
  deltaT: number;
  deltaTEstado: EstadoVentanaPulverizacion;
  factores: FactorPulverizacion[];
}

export interface HoraVentanaPulverizacion {
  timeIso: string;
  horaLabel: string;
  tempC: number;
  humedadRelativa: number;
  vientoKmH: number;
  rachasKmH: number;
  lluviaMm: number;
  probLluvia: number;
  deltaT: number;
  estado: EstadoVentanaPulverizacion;
  motivoPrincipal: string;
}

export interface EvaluacionLavadoLluvia {
  lluvia6hMm: number;
  probMax6h: number;
  lluvia12hMm: number;
  probMax12h: number;
  riesgoLavado: 'Seguro' | 'Precaucion' | 'Lavado Probable';
  detalle: string;
}

export interface EvaluacionVentanaPulverizacionDetallada {
  actual: EvaluacionVentanaPulverizacion;
  deltaT: number;
  lavado: EvaluacionLavadoLluvia;
  horasProximas: HoraVentanaPulverizacion[];
  mejorVentanaProxima: {
    inicioHora: string;
    finHora: string;
    duracionHoras: number;
    estado: EstadoVentanaPulverizacion;
  } | null;
}

/**
 * Calcula Delta-T agronómico (T seca - T bulbo húmedo) mediante aproximación de Stull (2011).
 * Rango óptimo pulverización agrícola: 2.0°C a 8.0°C.
 */
export function calcularDeltaT(tempC: number, rh: number): number {
  const t = Number.isFinite(tempC) ? tempC : 18;
  const rhClamped = Math.max(5, Math.min(100, Number.isFinite(rh) ? rh : 60));
  const tw =
    t * Math.atan(0.151977 * Math.sqrt(rhClamped + 8.313659)) +
    Math.atan(t + rhClamped) -
    Math.atan(rhClamped - 1.676331) +
    0.00391838 * Math.pow(rhClamped, 1.5) * Math.atan(0.023101 * rhClamped) -
    4.686035;
  return Number(Math.max(0, t - tw).toFixed(1));
}

export function clasificarDeltaT(deltaT: number): {
  estado: EstadoVentanaPulverizacion;
  detalle: string;
} {
  if (deltaT < 1.0) {
    return {
      estado: 'No Apta',
      detalle: 'Delta-T < 1.0°C: inversión térmica / rocío persistente; riesgo de deriva y escurrimiento.',
    };
  }
  if (deltaT > 10.0) {
    return {
      estado: 'No Apta',
      detalle: 'Delta-T > 10.0°C: evaporación rápida de gotas antes de depositarse en follaje.',
    };
  }
  if (deltaT < 2.0) {
    return {
      estado: 'Precaucion',
      detalle: 'Delta-T bajo (1.0–1.9°C): secado lento en hoja; vigilar inversión térmica matinal.',
    };
  }
  if (deltaT > 8.0) {
    return {
      estado: 'Precaucion',
      detalle: 'Delta-T alto (8.1–10.0°C): usar gota media-gruesa / antievaporante para reducir pérdida.',
    };
  }
  return {
    estado: 'Optima',
    detalle: 'Delta-T óptimo (2.0–8.0°C): excelente vida de gota, cobertura y secado en follaje.',
  };
}

export function evaluarVentanaPulverizacion(
  clima?: Partial<ClimaCondiciones> | null
): EvaluacionVentanaPulverizacion {
  const viento = Number(clima?.velocidadVientoKmH ?? 10);
  const humedad = Number(clima?.humedadRelativa ?? 60);
  const temp = Number(clima?.temperaturaActual ?? 18);
  const probLluvia = Number(clima?.probabilidadLluvia ?? 0);
  const lluviaMm = Number(clima?.precipitacionDiaMm ?? 0);
  const cielo = clima?.estadoCielo || 'Despejado';

  const deltaT = calcularDeltaT(temp, humedad);
  const deltaTEval = clasificarDeltaT(deltaT);

  const factores: FactorPulverizacion[] = [];

  // 1. Viento y riesgo de deriva (normativa BPA / SAG)
  if (viento > 15) {
    factores.push({
      parametro: 'Viento / Deriva',
      valorTexto: `${viento.toFixed(1)} km/h`,
      estado: 'No Apta',
      detalle: 'Riesgo alto de deriva (> 15 km/h). Suspender pulverización.',
    });
  } else if (viento > 10) {
    factores.push({
      parametro: 'Viento / Deriva',
      valorTexto: `${viento.toFixed(1)} km/h`,
      estado: 'Precaucion',
      detalle: 'Deriva moderada (10–15 km/h). Usar boquillas antideriva y reducir presión.',
    });
  } else {
    factores.push({
      parametro: 'Viento / Deriva',
      valorTexto: `${viento.toFixed(1)} km/h`,
      estado: 'Optima',
      detalle: 'Sin viento limitante (<= 10 km/h). Depósito uniforme en follaje.',
    });
  }

  // 2. Delta-T (T - Tw)
  factores.push({
    parametro: 'Delta-T (Evap.)',
    valorTexto: `${deltaT.toFixed(1)}°C`,
    estado: deltaTEval.estado,
    detalle: deltaTEval.detalle,
  });

  // 3. Humedad Relativa
  if (humedad < 35) {
    factores.push({
      parametro: 'Humedad Relativa',
      valorTexto: `${Math.round(humedad)}%`,
      estado: 'No Apta',
      detalle: 'HR crítica (< 35%). Evaporación rápida de gotas antes de llegar al objetivo.',
    });
  } else if (humedad > 92) {
    factores.push({
      parametro: 'Humedad Relativa',
      valorTexto: `${Math.round(humedad)}%`,
      estado: 'Precaucion',
      detalle: 'HR muy alta (> 92%). Riesgo de escurrimiento en hoja mojada.',
    });
  } else if (humedad < 45 || humedad > 82) {
    factores.push({
      parametro: 'Humedad Relativa',
      valorTexto: `${Math.round(humedad)}%`,
      estado: 'Precaucion',
      detalle:
        humedad < 45
          ? 'HR baja (35–44%). Incorporar coadyuvante humectante/antievaporante.'
          : 'HR elevada (83–92%). Ajustar volumen de mojamiento para evitar chorreo.',
    });
  } else {
    factores.push({
      parametro: 'Humedad Relativa',
      valorTexto: `${Math.round(humedad)}%`,
      estado: 'Optima',
      detalle: 'Rango óptimo (45–82%) para absorción y cobertura foliar.',
    });
  }

  // 4. Temperatura ambiente
  if (temp > 28 || temp < 4) {
    factores.push({
      parametro: 'Temperatura',
      valorTexto: `${temp.toFixed(1)}°C`,
      estado: 'No Apta',
      detalle:
        temp > 28
          ? 'Temperatura excesiva (> 28°C). Riesgo de fitotoxicidad y volatilización.'
          : 'Temperatura muy baja (< 4°C). Riesgo de escarcha / mala absorción.',
    });
  } else if (temp > 25 || temp < 8) {
    factores.push({
      parametro: 'Temperatura',
      valorTexto: `${temp.toFixed(1)}°C`,
      estado: 'Precaucion',
      detalle:
        temp > 25
          ? 'Calor moderado (25–28°C). Preferir aplicación temprana o al atardecer.'
          : 'Ambiente frío (4–8°C). Verificar ausencia de rocío congelado.',
    });
  } else {
    factores.push({
      parametro: 'Temperatura',
      valorTexto: `${temp.toFixed(1)}°C`,
      estado: 'Optima',
      detalle: 'Rango térmico seguro (8–25°C) para caldo fitosanitario.',
    });
  }

  // 5. Lluvia / Lavado
  if (cielo === 'Lluvia Moderada' || probLluvia >= 60 || lluviaMm >= 1.0) {
    factores.push({
      parametro: 'Lluvia / Lavado',
      valorTexto: lluviaMm > 0 ? `${lluviaMm.toFixed(1)} mm (${probLluvia}%)` : `${probLluvia}% prob.`,
      estado: 'No Apta',
      detalle: 'Alta probabilidad de lavado por lluvia. Postergar aplicación.',
    });
  } else if (probLluvia >= 35 || lluviaMm > 0.1) {
    factores.push({
      parametro: 'Lluvia / Lavado',
      valorTexto: `${probLluvia}% prob.`,
      estado: 'Precaucion',
      detalle: 'Posibilidad de llovizna (35–59%). Usar adherente y vigilar ventana seca (2–4 hrs).',
    });
  } else {
    factores.push({
      parametro: 'Lluvia / Lavado',
      valorTexto: `${probLluvia}% prob.`,
      estado: 'Optima',
      detalle: 'Sin riesgo inmediato de lavado por precipitación.',
    });
  }

  const hayNoApto = factores.some((f) => f.estado === 'No Apta');
  const hayPrecaucion = factores.some((f) => f.estado === 'Precaucion');

  if (hayNoApto) {
    const bloqueantes = factores
      .filter((f) => f.estado === 'No Apta')
      .map((f) => `${f.parametro} (${f.valorTexto})`)
      .join(', ');
    return {
      estado: 'No Apta',
      titulo: 'NO APTO PARA PULVERIZAR (Deriva / Delta-T / Lavado)',
      resumen: `Condiciones fuera de rango en: ${bloqueantes}.`,
      recomendacion:
        'Suspende o reprograma la aplicación fitosanitaria para evitar deriva hacia deslindes, evaporación extrema o lavado del producto.',
      badgeClass:
        'bg-rose-100 dark:bg-rose-900/50 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-700/80',
      cardClass: 'bg-rose-50/75 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700/80',
      textClass: 'text-rose-900 dark:text-rose-200',
      deltaT,
      deltaTEstado: deltaTEval.estado,
      factores,
    };
  }

  if (hayPrecaucion) {
    const alertas = factores
      .filter((f) => f.estado === 'Precaucion')
      .map((f) => `${f.parametro} (${f.valorTexto})`)
      .join(', ');
    return {
      estado: 'Precaucion',
      titulo: 'VENTANA CON PRECAUCIÓN',
      resumen: `Vigilar parámetros ajustados: ${alertas}.`,
      recomendacion:
        'Aplica solo con boquillas de baja deriva/baja presión, ajusta velocidad del tractor y evalúa agregar coadyuvante antideriva/adherente.',
      badgeClass:
        'bg-amber-100 dark:bg-amber-900/50 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-700/80',
      cardClass: 'bg-amber-50/70 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700/80',
      textClass: 'text-amber-900 dark:text-amber-200',
      deltaT,
      deltaTEstado: deltaTEval.estado,
      factores,
    };
  }

  return {
    estado: 'Optima',
    titulo: 'VENTANA ÓPTIMA DE PULVERIZACIÓN',
    resumen: `Viento ${viento.toFixed(1)} km/h · Delta-T ${deltaT.toFixed(1)}°C · HR ${Math.round(humedad)}% · ${temp.toFixed(1)}°C.`,
    recomendacion:
      'Condiciones ideales para pulverización uniforme con mínima deriva, gota estable y excelente adherencia foliar.',
    badgeClass:
      'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700/80',
    cardClass: 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70',
    textClass: 'text-emerald-900 dark:text-emerald-200',
    deltaT,
    deltaTEstado: deltaTEval.estado,
    factores,
  };
}

function evaluarHoraSingle(params: {
  timeIso: string;
  tempC: number;
  humedadRelativa: number;
  vientoKmH: number;
  rachasKmH: number;
  lluviaMm: number;
  probLluvia: number;
}): HoraVentanaPulverizacion {
  const deltaT = calcularDeltaT(params.tempC, params.humedadRelativa);
  const dtEval = clasificarDeltaT(deltaT);

  const razonesNoApta: string[] = [];
  const razonesPrecaucion: string[] = [];

  if (params.vientoKmH > 15 || params.rachasKmH > 24) {
    razonesNoApta.push(`Viento ${params.vientoKmH.toFixed(0)} km/h`);
  } else if (params.vientoKmH > 10) {
    razonesPrecaucion.push(`Viento ${params.vientoKmH.toFixed(0)} km/h`);
  }

  if (params.lluviaMm >= 0.4 || params.probLluvia >= 60) {
    razonesNoApta.push(
      params.lluviaMm > 0
        ? `Lluvia ${params.lluviaMm.toFixed(1)} mm`
        : `Lluvia ${params.probLluvia}%`
    );
  } else if (params.probLluvia >= 35 || params.lluviaMm > 0.05) {
    razonesPrecaucion.push(`Prob. lluvia ${params.probLluvia}%`);
  }

  if (dtEval.estado === 'No Apta') {
    razonesNoApta.push(`Delta-T ${deltaT.toFixed(1)}°C`);
  } else if (dtEval.estado === 'Precaucion') {
    razonesPrecaucion.push(`Delta-T ${deltaT.toFixed(1)}°C`);
  }

  if (params.tempC > 28 || params.tempC < 4) {
    razonesNoApta.push(`T° ${params.tempC.toFixed(0)}°C`);
  } else if (params.tempC > 25 || params.tempC < 8) {
    razonesPrecaucion.push(`T° ${params.tempC.toFixed(0)}°C`);
  }

  const estado: EstadoVentanaPulverizacion =
    razonesNoApta.length > 0
      ? 'No Apta'
      : razonesPrecaucion.length > 0
      ? 'Precaucion'
      : 'Optima';

  const horaPart = params.timeIso.split('T')[1]?.slice(0, 5) || params.timeIso;

  return {
    timeIso: params.timeIso,
    horaLabel: horaPart,
    tempC: Number(params.tempC.toFixed(1)),
    humedadRelativa: Math.round(params.humedadRelativa),
    vientoKmH: Number(params.vientoKmH.toFixed(1)),
    rachasKmH: Number(params.rachasKmH.toFixed(1)),
    lluviaMm: Number(params.lluviaMm.toFixed(1)),
    probLluvia: Math.round(params.probLluvia),
    deltaT,
    estado,
    motivoPrincipal:
      razonesNoApta[0] || razonesPrecaucion[0] || `Delta-T ${deltaT.toFixed(1)}°C · OK`,
  };
}

export function parseOpenMeteoHourlyPulverizacion(rawData: any): HoraVentanaPulverizacion[] {
  const hourly = rawData?.hourly;
  const times: string[] = Array.isArray(hourly?.time) ? hourly.time : [];
  if (times.length === 0) return [];

  const temps: number[] = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
  const rhs: number[] = Array.isArray(hourly.relative_humidity_2m) ? hourly.relative_humidity_2m : [];
  const winds: number[] = Array.isArray(hourly.wind_speed_10m) ? hourly.wind_speed_10m : [];
  const gusts: number[] = Array.isArray(hourly.wind_gusts_10m) ? hourly.wind_gusts_10m : [];
  const precs: number[] = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
  const probs: number[] = Array.isArray(hourly.precipitation_probability)
    ? hourly.precipitation_probability
    : [];

  // Open-Meteo devuelve timestamps locales cuando timezone=auto (YYYY-MM-DDTHH:MM)
  const cutoffMs = Date.now() - 45 * 60 * 1000;
  const out: HoraVentanaPulverizacion[] = [];

  for (let i = 0; i < times.length; i++) {
    const tStr = String(times[i] || '');
    const parsedMs = new Date(tStr).getTime();
    if (Number.isFinite(parsedMs) && parsedMs < cutoffMs) continue;
    if (
      typeof temps[i] !== 'number' ||
      typeof rhs[i] !== 'number' ||
      typeof winds[i] !== 'number'
    ) {
      continue;
    }

    out.push(
      evaluarHoraSingle({
        timeIso: tStr,
        tempC: temps[i] ?? 18,
        humedadRelativa: rhs[i] ?? 60,
        vientoKmH: winds[i] ?? 8,
        rachasKmH: gusts[i] ?? (winds[i] ?? 8),
        lluviaMm: precs[i] ?? 0,
        probLluvia: probs[i] ?? 0,
      })
    );
    if (out.length >= 24) break;
  }

  return out;
}

const HOURLY_CACHE = new Map<string, { ts: number; horas: HoraVentanaPulverizacion[] }>();
const HOURLY_CACHE_TTL_MS = 10 * 60 * 1000;

export async function fetchVentanaPulverizacionHoraria(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<HoraVentanaPulverizacion[]> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const key = `${lat.toFixed(3)}:${lng.toFixed(3)}`;
  const cached = HOURLY_CACHE.get(key);
  if (cached && Date.now() - cached.ts < HOURLY_CACHE_TTL_MS) {
    return cached.horas;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m&forecast_days=2&timezone=auto`;
    const res = await fetch(url, { signal });
    if (!res.ok) return cached?.horas || [];
    const json = await res.json();
    const horas = parseOpenMeteoHourlyPulverizacion(json);
    if (horas.length > 0) {
      HOURLY_CACHE.set(key, { ts: Date.now(), horas });
    }
    return horas;
  } catch {
    return cached?.horas || [];
  }
}

export function evaluarVentanaPulverizacionDetallada(
  clima?: Partial<ClimaCondiciones> | null,
  horas: HoraVentanaPulverizacion[] = []
): EvaluacionVentanaPulverizacionDetallada {
  const actual = evaluarVentanaPulverizacion(clima);

  let lluvia6hMm = 0;
  let probMax6h = Number(clima?.probabilidadLluvia ?? 0);
  let lluvia12hMm = 0;
  let probMax12h = Number(clima?.probabilidadLluvia ?? 0);

  if (horas.length > 0) {
    const h6 = horas.slice(0, 6);
    const h12 = horas.slice(0, 12);
    lluvia6hMm = Number(h6.reduce((s, h) => s + h.lluviaMm, 0).toFixed(1));
    probMax6h = Math.max(...h6.map((h) => h.probLluvia), 0);
    lluvia12hMm = Number(h12.reduce((s, h) => s + h.lluviaMm, 0).toFixed(1));
    probMax12h = Math.max(...h12.map((h) => h.probLluvia), 0);
  } else {
    const dayRain = Number(clima?.precipitacionDiaMm ?? 0);
    lluvia6hMm = dayRain;
    lluvia12hMm = dayRain;
  }

  let riesgoLavado: EvaluacionLavadoLluvia['riesgoLavado'] = 'Seguro';
  let detalleLavado = 'Sin precipitación relevante esperada en las próximas 12 horas.';

  if (lluvia6hMm >= 1.5 || probMax6h >= 65 || lluvia12hMm >= 3.0 || probMax12h >= 75) {
    riesgoLavado = 'Lavado Probable';
    detalleLavado =
      lluvia6hMm >= 1.5 || probMax6h >= 65
        ? `Lluvia prevista en las próximas 6 h (${lluvia6hMm.toFixed(1)} mm · máx. ${probMax6h}%): alto riesgo de lavado antes del secado.`
        : `Lluvia acumulada en próximas 12 h (${lluvia12hMm.toFixed(1)} mm · máx. ${probMax12h}%): preferir ventana seca o formulado resistente al lavado.`;
  } else if (lluvia6hMm >= 0.3 || probMax6h >= 35 || lluvia12hMm >= 1.0 || probMax12h >= 50) {
    riesgoLavado = 'Precaucion';
    detalleLavado = `Llovizna o lluvia ligera posible en 6–12 h (${lluvia12hMm.toFixed(1)} mm · máx. ${probMax12h}%): incorporar adherente y aplicar con margen seco.`;
  }

  // Buscar mejor ventana continua en próximas 24h (prioridad 'Optima', luego 'Precaucion')
  let mejorVentanaProxima: EvaluacionVentanaPulverizacionDetallada['mejorVentanaProxima'] = null;
  const searchContiguous = (target: EstadoVentanaPulverizacion) => {
    let bestStart = -1;
    let bestLen = 0;
    let curStart = -1;
    let curLen = 0;

    for (let i = 0; i < horas.length; i++) {
      if (horas[i].estado === target) {
        if (curStart === -1) curStart = i;
        curLen++;
        if (curLen > bestLen) {
          bestLen = curLen;
          bestStart = curStart;
        }
      } else {
        curStart = -1;
        curLen = 0;
      }
    }

    if (bestStart !== -1 && bestLen >= 1) {
      const endIdx = bestStart + bestLen - 1;
      return {
        inicioHora: horas[bestStart].horaLabel,
        finHora: horas[endIdx].horaLabel,
        duracionHoras: bestLen,
        estado: target,
      };
    }
    return null;
  };

  if (horas.length > 0) {
    mejorVentanaProxima = searchContiguous('Optima') || searchContiguous('Precaucion');
  }

  return {
    actual,
    deltaT: actual.deltaT,
    lavado: {
      lluvia6hMm,
      probMax6h,
      lluvia12hMm,
      probMax12h,
      riesgoLavado,
      detalle: detalleLavado,
    },
    horasProximas: horas.slice(0, 14),
    mejorVentanaProxima,
  };
}

export interface EvaluacionCarenciaCosecha {
  fechaLiberacionIso: string;
  diasCarencia: number;
  diasHastaCosecha?: number;
  margenDias?: number;
  nivel: 'seguro' | 'estrecho' | 'critico' | 'sin_referencia';
  mensaje: string;
}

export function evaluarCarenciaVsCosecha(params: {
  fechaAplicacion: string;
  carenciaDias: number;
  fechaCosechaEstimada?: string;
}): EvaluacionCarenciaCosecha {
  const carencia = Math.max(0, Math.round(Number(params.carenciaDias) || 0));
  const baseDate = params.fechaAplicacion
    ? new Date(`${params.fechaAplicacion}T12:00:00`)
    : new Date();
  const libDate = new Date(baseDate.getTime() + carencia * 24 * 60 * 60 * 1000);
  const fechaLiberacionIso = libDate.toISOString().split('T')[0];

  if (!params.fechaCosechaEstimada) {
    return {
      fechaLiberacionIso,
      diasCarencia: carencia,
      nivel: 'sin_referencia',
      mensaje:
        carencia > 0
          ? `Carencia SAG ${carencia} días (liberación LMR el ${fechaLiberacionIso}). Ingresa una fecha estimada de cosecha para validar margen.`
          : 'Sin período de carencia restrictivo (0 días).',
    };
  }

  const harvestDate = new Date(`${params.fechaCosechaEstimada}T12:00:00`);
  const diasHastaCosecha = Math.round(
    (harvestDate.getTime() - baseDate.getTime()) / (24 * 60 * 60 * 1000)
  );
  const margenDias = diasHastaCosecha - carencia;

  if (carencia === 0) {
    return {
      fechaLiberacionIso,
      diasCarencia: 0,
      diasHastaCosecha,
      margenDias,
      nivel: 'seguro',
      mensaje: `Producto sin carencia (0 días). Apto antes de cosecha (${params.fechaCosechaEstimada}).`,
    };
  }

  if (margenDias < 0) {
    return {
      fechaLiberacionIso,
      diasCarencia: carencia,
      diasHastaCosecha,
      margenDias,
      nivel: 'critico',
      mensaje: `BLOQUEO LMR: La carencia de ${carencia} días libera recién el ${fechaLiberacionIso} (${Math.abs(margenDias)} día(s) DESPUÉS de la cosecha estimada ${params.fechaCosechaEstimada}).`,
    };
  }

  if (margenDias <= 7) {
    return {
      fechaLiberacionIso,
      diasCarencia: carencia,
      diasHastaCosecha,
      margenDias,
      nivel: 'estrecho',
      mensaje: `MARGEN ESTRECHO: Libera el ${fechaLiberacionIso}, quedando solo ${margenDias} día(s) antes de la cosecha estimada (${params.fechaCosechaEstimada}).`,
    };
  }

  return {
    fechaLiberacionIso,
    diasCarencia: carencia,
    diasHastaCosecha,
    margenDias,
    nivel: 'seguro',
    mensaje: `Cumple LMR: Libera el ${fechaLiberacionIso} (${margenDias} días de holgura antes de cosecha).`,
  };
}
