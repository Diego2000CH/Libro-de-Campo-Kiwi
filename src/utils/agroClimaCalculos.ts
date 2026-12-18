import { CondicionHorasFrio, RegistroTermicoHuerto } from '../types/campo';

export interface EtapaFenologicaKiwiGDD {
  id: string;
  nombre: string;
  bbch: string;
  gddMin: number;
  gddMax: number;
  descripcion: string;
  colorHex: string;
}

export const ETAPAS_GDD_KIWI: EtapaFenologicaKiwiGDD[] = [
  {
    id: 'dormancia',
    nombre: 'Receso Invernal / Acumulación de Frío',
    bbch: 'BBCH 00',
    gddMin: 0,
    gddMax: 150,
    descripcion: 'Acumulación de Horas Frío (<7.2°C) entre mayo y agosto; evaluación de rompedores de dormancia.',
    colorHex: '#3b82f6',
  },
  {
    id: 'brotacion',
    nombre: 'Yema Hinchada & Brotación',
    bbch: 'BBCH 01–15',
    gddMin: 150,
    gddMax: 300,
    descripcion: 'Apertura de yemas y despliegue de primeras hojas; alta sensibilidad a heladas primaverales.',
    colorHex: '#10b981',
  },
  {
    id: 'botones',
    nombre: 'Desarrollo de Brotes & Botón Floral',
    bbch: 'BBCH 51–57',
    gddMin: 300,
    gddMax: 520,
    descripcion: 'Elongación de brotes frutales, diferenciación y raleo temprano de botones laterales/mariposas.',
    colorHex: '#14b8a6',
  },
  {
    id: 'floracion',
    nombre: 'Floración & Polinización Cruzada',
    bbch: 'BBCH 61–69',
    gddMin: 520,
    gddMax: 740,
    descripcion: 'Apertura floral Hayward + machos Tomuri/Chieftain; ingreso de colmenas y aplicación de polen.',
    colorHex: '#f59e0b',
  },
  {
    id: 'cuaja',
    nombre: 'Cuaja & División Celular del Fruto',
    bbch: 'BBCH 71–73',
    gddMin: 740,
    gddMax: 1050,
    descripcion: 'Crecimiento celular rápido (primeras 6 semanas post-flor); alta demanda de calcio, agua y raleo.',
    colorHex: '#8b5cf6',
  },
  {
    id: 'llenado',
    nombre: 'Expansión de Fruto & Llenado',
    bbch: 'BBCH 75–81',
    gddMin: 1050,
    gddMax: 1650,
    descripcion: 'Expansión volumétrica del kiwi, manejo de canopia/poda en verde y ajuste hídrico ETo.',
    colorHex: '#0ea5e9',
  },
  {
    id: 'madurez',
    nombre: 'Maduración & Cosecha (≥ 6.2° Brix)',
    bbch: 'BBCH 85–89',
    gddMin: 1650,
    gddMax: 2200,
    descripcion: 'Acumulación de materia seca (>15.5%) y sólidos solubles para autorización de cosecha SAG.',
    colorHex: '#059669',
  },
];

/**
 * Devuelve la fecha actual en zona horaria America/Santiago en formato YYYY-MM-DD.
 */
export function getChileTodayISO(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().split('T')[0];
  }
}

export function getTemporadaDefaults(refDate?: string): {
  fechaInicioHF: string;
  fechaFinHF: string;
  fechaInicioGD: string;
  fechaFinGD: string;
  tempBaseGddC: number;
  tempTechoGddC: number;
  metaVariedadHF: number;
  metaVariedadGD: number;
} {
  const baseDate = refDate ? new Date(`${refDate}T12:00:00`) : new Date();
  const year = Number.isNaN(baseDate.getTime()) ? new Date().getFullYear() : baseDate.getFullYear();
  const month = Number.isNaN(baseDate.getTime()) ? new Date().getMonth() + 1 : baseDate.getMonth() + 1;

  // En Chile (hemisferio sur), la temporada agrícola comienza en mayo/julio del año N y cosecha en marzo/abril del año N+1
  const seasonStartYear = month <= 4 ? year - 1 : year;

  return {
    fechaInicioHF: `${seasonStartYear}-05-22`,
    fechaFinHF: `${seasonStartYear}-08-31`,
    fechaInicioGD: `${seasonStartYear}-07-01`,
    fechaFinGD: `${seasonStartYear + 1}-04-30`,
    tempBaseGddC: 10,
    tempTechoGddC: 30,
    metaVariedadHF: 850,
    metaVariedadGD: 1850,
  };
}

export function calcularDiasEntreFechas(fechaInicio: string, fechaFin: string): number {
  if (!fechaInicio || !fechaFin) return 1;
  const start = new Date(`${fechaInicio}T12:00:00`).getTime();
  const end = new Date(`${fechaFin}T12:00:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 1;
  const diffDays = Math.round((end - start) / 86400000) + 1;
  return Math.max(1, diffDays);
}

export const GDD_FORMULA_VERSION = 'baskerville_emin_v1';

/**
 * Integral diaria exacta de Baskerville-Emin (1969) (Single-Sine / Seno Simple)
 * sobre un umbral térmico dado, asumiendo ciclo sinusoidal simétrico entre Tmin y Tmax.
 */
function singleSineAreaAbove(tempMinC: number, tempMaxC: number, thresholdC: number): number {
  if (tempMaxC <= tempMinC) {
    return tempMaxC > thresholdC ? tempMaxC - thresholdC : 0;
  }
  if (tempMaxC <= thresholdC) return 0;
  const mean = (tempMaxC + tempMinC) / 2;
  if (tempMinC >= thresholdC) return mean - thresholdC;
  const amp = (tempMaxC - tempMinC) / 2;
  if (amp <= 0) return Math.max(0, mean - thresholdC);
  const ratio = Math.max(-1, Math.min(1, (thresholdC - mean) / amp));
  const theta = Math.asin(ratio);
  const area = ((mean - thresholdC) * (Math.PI / 2 - theta) + amp * Math.cos(theta)) / Math.PI;
  return Math.max(0, area);
}

/**
 * Calcula Grados Día (°D) acumulados para un período usando el método estándar
 * agronómico de Seno Simple (Baskerville-Emin, 1969) con umbral base y corte superior horizontal.
 */
export function calcularGradosDiaPeriodo(
  tempMinC: number,
  tempMaxC: number,
  tempBaseC = 10,
  tempTechoC = 30,
  dias = 1
): number {
  const safeMin = Number.isFinite(tempMinC) ? tempMinC : 0;
  const safeMax = Number.isFinite(tempMaxC) ? Math.max(safeMin, tempMaxC) : safeMin;
  const safeBase = Number.isFinite(tempBaseC) ? tempBaseC : 10;
  const safeTecho = Number.isFinite(tempTechoC) ? Math.max(safeBase, tempTechoC) : Math.max(safeBase, 30);
  const gddDiario = Math.max(
    0,
    singleSineAreaAbove(safeMin, safeMax, safeBase) - singleSineAreaAbove(safeMin, safeMax, safeTecho)
  );
  return Number((gddDiario * Math.max(1, dias)).toFixed(1));
}

export function estaEnVentana(
  fechaInicioReg: string,
  fechaFinReg: string,
  ventanaInicio?: string,
  ventanaFin?: string
): boolean {
  if (!ventanaInicio || !ventanaFin) return true;
  const regIni = fechaInicioReg || fechaFinReg;
  const regFin = fechaFinReg || fechaInicioReg;
  if (!regIni || !regFin) return true;
  return regFin >= ventanaInicio && regIni <= ventanaFin;
}

function enumerateDaysRangeISO(startISO: string, endISO: string): string[] {
  if (!startISO || !endISO || endISO < startISO) return [];
  const start = new Date(`${startISO}T12:00:00Z`);
  const end = new Date(`${endISO}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
  const out: string[] = [];
  const cursor = new Date(start.getTime());
  let guard = 0;
  while (cursor.getTime() <= end.getTime() && guard < 450) {
    out.push(cursor.toISOString().split('T')[0]);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return out;
}

export function buildManualCoveredDatesSet(registros: RegistroTermicoHuerto[]): Set<string> {
  const covered = new Set<string>();
  for (const r of registros) {
    if (typeof r.id === 'string' && r.id.startsWith('auto-om-')) continue;
    const ini = r.fechaInicio;
    const fin = r.fechaFin || r.fechaInicio;
    if (!ini) continue;
    for (const d of enumerateDaysRangeISO(ini, fin)) {
      covered.add(d);
    }
  }
  return covered;
}

export function resolveActiveTemporadaWindows(
  hf?: Partial<CondicionHorasFrio>
): {
  defaults: ReturnType<typeof getTemporadaDefaults>;
  seasonExpired: boolean;
  fechaInicioHF: string;
  fechaFinHF: string;
  fechaInicioGD: string;
  fechaFinGD: string;
  calibracionVigente: boolean;
} {
  const hoyChile = getChileTodayISO();
  const currentDefaults = getTemporadaDefaults(hoyChile);
  const seasonExpired = Boolean(hf?.fechaFinGD && hf.fechaFinGD < currentDefaults.fechaInicioGD);
  const defaults = seasonExpired ? currentDefaults : getTemporadaDefaults(hf?.fechaCorte || hoyChile);

  const fechaInicioHF = seasonExpired ? currentDefaults.fechaInicioHF : hf?.fechaInicioHF || defaults.fechaInicioHF;
  const fechaFinHF = seasonExpired ? currentDefaults.fechaFinHF : hf?.fechaFinHF || defaults.fechaFinHF;
  const fechaInicioGD = seasonExpired ? currentDefaults.fechaInicioGD : hf?.fechaInicioGD || defaults.fechaInicioGD;
  const fechaFinGD = seasonExpired ? currentDefaults.fechaFinGD : hf?.fechaFinGD || defaults.fechaFinGD;

  const calFecha = hf?.calibracionFechaCorte || '';
  const minWindowStart = fechaInicioHF < fechaInicioGD ? fechaInicioHF : fechaInicioGD;
  const calibracionVigente = Boolean(
    hf?.calibracionEstacionActiva &&
      calFecha &&
      (!seasonExpired || calFecha >= minWindowStart)
  );

  return {
    defaults,
    seasonExpired,
    fechaInicioHF,
    fechaFinHF,
    fechaInicioGD,
    fechaFinGD,
    calibracionVigente,
  };
}

export function sumarRegistrosTermicos(
  registros: RegistroTermicoHuerto[],
  condicion: Partial<CondicionHorasFrio>
): {
  totalHFVentana: number;
  totalGDVentana: number;
  totalHFTodos: number;
  totalGDTodos: number;
  totalHFPostCorte: number;
  totalGDPostCorte: number;
  totalHFConCalibracion: number;
  totalGDConCalibracion: number;
  registrosEnVentanaHF: number;
  registrosEnVentanaGD: number;
} {
  const win = resolveActiveTemporadaWindows(condicion);
  const iniHF = win.fechaInicioHF;
  const finHF = win.fechaFinHF;
  const iniGD = win.fechaInicioGD;
  const finGD = win.fechaFinGD;
  const calActiva = win.calibracionVigente;
  const corteCal = condicion.calibracionFechaCorte || '';

  const manualCovered = buildManualCoveredDatesSet(registros);

  let totalHFVentana = 0;
  let totalGDVentana = 0;
  let totalHFTodos = 0;
  let totalGDTodos = 0;
  let totalHFPostCorte = 0;
  let totalGDPostCorte = 0;
  let registrosEnVentanaHF = 0;
  let registrosEnVentanaGD = 0;

  const fraccionPosteriorACorte = (regIni: string, regFin: string, corte: string): number => {
    if (!corte) return 0;
    const i = regIni || regFin;
    const f = regFin || regIni;
    if (!i || !f || f <= corte) return 0;
    if (i > corte) return 1;
    const totalDias = calcularDiasEntreFechas(i, f);
    const diasPost = Math.max(0, calcularDiasEntreFechas(corte, f) - 1);
    return totalDias > 0 ? Math.min(1, Math.max(0, diasPost / totalDias)) : 0;
  };

  for (const r of registros) {
    // Evitar doble conteo si un registro automático aún coexistiera con un registro manual para la misma fecha
    if (typeof r.id === 'string' && r.id.startsWith('auto-om-') && r.fechaInicio && manualCovered.has(r.fechaInicio)) {
      continue;
    }
    const hf = Number(r.horasFrioPeriodo) || 0;
    const gd = Number(r.gradosDiaPeriodo) || 0;
    const regIni = r.fechaInicio || r.fechaFin;
    const regFin = r.fechaFin || r.fechaInicio;
    const postFrac = calActiva ? fraccionPosteriorACorte(regIni, regFin, corteCal) : 0;

    totalHFTodos += hf;
    totalGDTodos += gd;

    if (estaEnVentana(r.fechaInicio, r.fechaFin, iniHF, finHF)) {
      totalHFVentana += hf;
      if (calActiva && postFrac > 0) {
        totalHFPostCorte += hf * postFrac;
      }
      registrosEnVentanaHF += 1;
    }
    if (estaEnVentana(r.fechaInicio, r.fechaFin, iniGD, finGD)) {
      totalGDVentana += gd;
      if (calActiva && postFrac > 0) {
        totalGDPostCorte += gd * postFrac;
      }
      registrosEnVentanaGD += 1;
    }
  }

  const round1 = (n: number) => Number(n.toFixed(1));
  const hfVentanaR = round1(totalHFVentana);
  const gdVentanaR = round1(totalGDVentana);
  const hfPostR = round1(totalHFPostCorte);
  const gdPostR = round1(totalGDPostCorte);

  const totalHFConCalibracion = calActiva
    ? round1(Math.max(0, Number(condicion.calibracionBaseHF) || 0) + hfPostR)
    : hfVentanaR;
  const totalGDConCalibracion = calActiva
    ? round1(Math.max(0, Number(condicion.calibracionBaseGD) || 0) + gdPostR)
    : gdVentanaR;

  return {
    totalHFVentana: hfVentanaR,
    totalGDVentana: gdVentanaR,
    totalHFTodos: round1(totalHFTodos),
    totalGDTodos: round1(totalGDTodos),
    totalHFPostCorte: hfPostR,
    totalGDPostCorte: gdPostR,
    totalHFConCalibracion,
    totalGDConCalibracion,
    registrosEnVentanaHF,
    registrosEnVentanaGD,
  };
}

export function normalizarCondicionHorasFrio(
  hf?: CondicionHorasFrio,
  registrosTermicos: RegistroTermicoHuerto[] = []
): CondicionHorasFrio {
  const win = resolveActiveTemporadaWindows(hf);
  const defaults = win.defaults;
  const calActiva = win.calibracionVigente;

  const sumas = sumarRegistrosTermicos(registrosTermicos, {
    ...hf,
    fechaInicioHF: win.fechaInicioHF,
    fechaFinHF: win.fechaFinHF,
    fechaInicioGD: win.fechaInicioGD,
    fechaFinGD: win.fechaFinGD,
    calibracionEstacionActiva: calActiva,
  });

  const usarRegistros = hf?.sincronizarDesdeRegistros !== false && (registrosTermicos.length > 0 || calActiva);
  const totalHF = calActiva
    ? sumas.totalHFConCalibracion
    : usarRegistros
    ? sumas.totalHFVentana
    : hf?.totalAcumuladoHF ?? (registrosTermicos.length > 0 ? sumas.totalHFVentana : 0);
  const totalGD = calActiva
    ? sumas.totalGDConCalibracion
    : usarRegistros
    ? sumas.totalGDVentana
    : hf?.totalAcumuladoGD ?? (registrosTermicos.length > 0 ? sumas.totalGDVentana : 0);

  const metaHF = hf?.metaVariedadHF && hf.metaVariedadHF > 0 ? hf.metaVariedadHF : defaults.metaVariedadHF;
  const metaGD = hf?.metaVariedadGD && hf.metaVariedadGD > 0 ? hf.metaVariedadGD : defaults.metaVariedadGD;
  const pctHF = Number(((totalHF / metaHF) * 100).toFixed(1));
  const hoyChile = getChileTodayISO();

  return {
    fechaCorte: win.seasonExpired ? hoyChile : hf?.fechaCorte || hoyChile,
    totalAcumuladoHF: totalHF,
    metaVariedadHF: metaHF,
    modeloCalculo: hf?.modeloCalculo || 'Weinberger (< 7.2°C)',
    porcentajeCumplimiento: pctHF,
    estadoDormancia:
      calActiva || usarRegistros
        ? totalGD >= 150
          ? 'Yema hinchada'
          : pctHF >= 85
          ? 'Salida de receso'
          : pctHF >= 50
          ? 'Transición'
          : 'Dormancia profunda'
        : hf?.estadoDormancia ||
          (totalGD >= 150
            ? 'Yema hinchada'
            : pctHF >= 85
            ? 'Salida de receso'
            : pctHF >= 50
            ? 'Transición'
            : 'Dormancia profunda'),
    recomendacionRompedor:
      hf?.recomendacionRompedor ||
      'Evaluar acumulación de Horas Frío (<7.2°C) entre 22 de mayo y 31 de agosto para decidir aplicación de rompedores de dormancia.',
    fechaInicioHF: win.fechaInicioHF,
    fechaFinHF: win.fechaFinHF,
    fechaInicioGD: win.fechaInicioGD,
    fechaFinGD: win.fechaFinGD,
    tempBaseGddC: hf?.tempBaseGddC ?? defaults.tempBaseGddC,
    tempTechoGddC: hf?.tempTechoGddC ?? defaults.tempTechoGddC,
    totalAcumuladoGD: totalGD,
    metaVariedadGD: metaGD,
    sincronizarDesdeRegistros: hf?.sincronizarDesdeRegistros ?? true,
    autoActualizarDiario: hf?.autoActualizarDiario ?? true,
    ...(hf?.ultimaCoordAuto ? { ultimaCoordAuto: hf.ultimaCoordAuto } : {}),
    ...(hf?.ultimaModeloAuto ? { ultimaModeloAuto: hf.ultimaModeloAuto } : {}),
    ...(hf?.ultimaFormulaAuto ? { ultimaFormulaAuto: hf.ultimaFormulaAuto } : {}),
    ...(hf?.calibracionEstacionActiva !== undefined ? { calibracionEstacionActiva: calActiva } : {}),
    ...(hf?.calibracionFechaCorte && calActiva ? { calibracionFechaCorte: hf.calibracionFechaCorte } : {}),
    ...(typeof hf?.calibracionBaseHF === 'number' && calActiva ? { calibracionBaseHF: hf.calibracionBaseHF } : {}),
    ...(typeof hf?.calibracionBaseGD === 'number' && calActiva ? { calibracionBaseGD: hf.calibracionBaseGD } : {}),
  };
}

export function estimarEtapaKiwiPorFrioYGradosDia(
  hfAcum: number,
  hfMeta: number,
  gdAcum: number,
  gdMeta: number
): {
  etapaActual: EtapaFenologicaKiwiGDD;
  siguienteEtapa: EtapaFenologicaKiwiGDD | null;
  gdFaltantesSiguiente: number;
  cumplimientoHFPct: number;
  cumplimientoGDPct: number;
  diagnosticoIntegrado: string;
} {
  const safeMetaHF = Math.max(1, hfMeta || 850);
  const safeMetaGD = Math.max(1, gdMeta || 1850);
  const cumplimientoHFPct = Number(Math.min(100, (hfAcum / safeMetaHF) * 100).toFixed(1));
  const cumplimientoGDPct = Number(Math.min(100, (gdAcum / safeMetaGD) * 100).toFixed(1));

  let idx = ETAPAS_GDD_KIWI.findIndex((e) => gdAcum >= e.gddMin && gdAcum < e.gddMax);
  if (idx === -1) {
    idx = gdAcum >= ETAPAS_GDD_KIWI[ETAPAS_GDD_KIWI.length - 1].gddMax ? ETAPAS_GDD_KIWI.length - 1 : 0;
  }

  const etapaActual = ETAPAS_GDD_KIWI[idx];
  const siguienteEtapa = idx < ETAPAS_GDD_KIWI.length - 1 ? ETAPAS_GDD_KIWI[idx + 1] : null;
  const gdFaltantesSiguiente = siguienteEtapa ? Math.max(0, Number((siguienteEtapa.gddMin - gdAcum).toFixed(1))) : 0;

  let diagnosticoIntegrado = '';
  if (gdAcum < 150) {
    if (hfAcum >= safeMetaHF) {
      diagnosticoIntegrado = `Frío invernal cumplido (${hfAcum}/${safeMetaHF} HF). El huerto está listo para brotación homogénea apenas se acumulen >150 °D desde julio.`;
    } else if (hfAcum >= safeMetaHF * 0.75) {
      diagnosticoIntegrado = `En salida de receso (${hfAcum}/${safeMetaHF} HF). Evaluar rompedor de dormancia (Erger/Cianamida) según ventana de 30-40 días pre-brotación.`;
    } else {
      diagnosticoIntegrado = `Acumulando frío invernal (${hfAcum}/${safeMetaHF} HF). Mantener seguimiento hasta el 31 de agosto para definir estrategia de brotación.`;
    }
  } else if (gdAcum < 520) {
    const calidadBrotacion =
      hfAcum >= safeMetaHF * 0.9
        ? 'brotación uniforme esperada por buen frío invernal'
        : 'posible brotación escalonada por déficit parcial de frío (<90% meta HF)';
    diagnosticoIntegrado = `Fase vegetativa activa (${gdAcum} °D, ${etapaActual.bbch}): ${calidadBrotacion}. Faltan ${gdFaltantesSiguiente} °D para inicio de floración (~520 °D).`;
  } else if (gdAcum < 740) {
    diagnosticoIntegrado = `Ventana crítica de floración y polinización (${gdAcum} °D, ${etapaActual.bbch}). Asegurar sincronía macho/hembra y cobertura de colmenas (8-10 Apis + Bombus/ha).`;
  } else if (gdAcum < 1050) {
    diagnosticoIntegrado = `Etapa de cuaja y división celular (${gdAcum} °D, ${etapaActual.bbch}). Priorizar calcio soluble, raleo temprano de laterales y control hídrico ETo.`;
  } else if (gdAcum < 1650) {
    diagnosticoIntegrado = `Llenado y expansión de fruto (${gdAcum} °D, ${etapaActual.bbch}). Faltan ${gdFaltantesSiguiente} °D para alcanzar umbral de maduración (~1.650 °D).`;
  } else {
    diagnosticoIntegrado = `Madurez fisiológica de cosecha (${gdAcum} °D, ${etapaActual.bbch}). Verificar muestreos semanales de refractometría (≥ 6.2° Brix SAG) y materia seca.`;
  }

  return {
    etapaActual,
    siguienteEtapa,
    gdFaltantesSiguiente,
    cumplimientoHFPct,
    cumplimientoGDPct,
    diagnosticoIntegrado,
  };
}
