import {
  ClimaCondiciones,
  ControlHeladaRegistro,
  EventualidadHuerto,
  LugarPredio,
  MicroclimaAnualZona,
  Parcela,
  RegistroLabor,
  RegistroTermicoHuerto,
  TurnoRiego,
} from '../types/campo';

export type ModoMapaMicroclima = 'humedad' | 'calor' | 'comparativa';

export interface ZonaMicroclimaEvaluada {
  id: string;
  origen: 'cuartel' | 'zona_demarcada';
  codigo: string;
  nombre: string;
  superficieHa: number;
  anio: number;
  tipoZonaDemarcada?: 'zona_humeda' | 'zona_calurosa';

  // Índices normalizados (0 - 100) para colorimetría y ranking
  indiceHumedad: number | null; // null si no hay datos ni calibración para ese año
  indiceCalor: number | null;

  // Métricas concretas del año
  humedadEstimadaPct: number | null;
  tempMaxMediaC: number | null;
  tempPromedioC: number | null;
  tempMinMediaC: number | null;
  riegoM3Ha: number;
  laminaTotalMm: number;
  eventosLluvia: number;
  eventosHelada: number;
  eventosOlaCalor: number;
  gradosDiaAnio: number;
  horasFrioAnio: number;

  // Clasificaciones y colores
  categoriaHumedad: string;
  categoriaCalor: string;
  categoriaCombinada: string;
  colorHumedadHex: string;
  colorCalorHex: string;
  colorCombinadoHex: string;
  colorActivoHex: string;
  fillOpacity: number;

  // Rankings (1 = más húmeda o más calurosa del año)
  rankHumedad: number | null;
  rankCalor: number | null;

  // Transparencia de fuente
  tieneCalibracionManual: boolean;
  calibracionManual?: MicroclimaAnualZona;
  cantidadSenalesAuto: number;
  fuenteResumen: 'Calibrado + Auto' | 'Datos Automáticos' | 'Calibrado Manual' | 'Sin registros del año';
  razonesHumedad: string[];
  razonesCalor: string[];
}

export interface ComparativaZonaAnual {
  id: string;
  origen: 'cuartel' | 'zona_demarcada';
  codigo: string;
  nombre: string;
  superficieHa: number;
  base: ZonaMicroclimaEvaluada;
  comparado: ZonaMicroclimaEvaluada | null;
  deltaIndiceHumedad: number | null;
  deltaIndiceCalor: number | null;
  deltaHumedadPct: number | null;
  deltaTempMaxC: number | null;
  deltaRiegoM3Ha: number | null;
  tendencia: string;
}

export interface MicroclimaResumenAnual {
  anio: number;
  zonas: ZonaMicroclimaEvaluada[];
  masHumeda: ZonaMicroclimaEvaluada | null;
  masCalurosa: ZonaMicroclimaEvaluada | null;
  promedioHumedadPct: number | null;
  promedioTempMaxC: number | null;
  totalRiegoM3HaPromedio: number;
  zonasConDatos: number;
}

const clamp = (val: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, val));

const extractYearFromDate = (dateStr?: string): number | null => {
  if (!dateStr) return null;
  const match = String(dateStr).trim().match(/^(\d{4})/);
  if (!match) return null;
  const yr = Number(match[1]);
  return Number.isFinite(yr) && yr >= 1990 && yr <= 2100 ? yr : null;
};

export const obtenerAniosMicroclima = (params: {
  parcelas: Parcela[];
  lugares: LugarPredio[];
  turnosRiego?: TurnoRiego[];
  registrosTermicos?: RegistroTermicoHuerto[];
  controlesHelada?: ControlHeladaRegistro[];
  eventualidades?: EventualidadHuerto[];
  labores?: RegistroLabor[];
}): number[] => {
  const currentYear = new Date().getFullYear();
  const years = new Set<number>([currentYear, currentYear - 1, currentYear - 2]);

  params.parcelas.forEach((p) => {
    (p.microclimaAnual || []).forEach((m) => {
      if (Number.isFinite(m.anio)) years.add(m.anio);
    });
  });

  params.lugares.forEach((l) => {
    (l.microclimaAnual || []).forEach((m) => {
      if (Number.isFinite(m.anio)) years.add(m.anio);
    });
  });

  (params.turnosRiego || []).forEach((t) => {
    const y = extractYearFromDate(t.fecha);
    if (y) years.add(y);
  });

  (params.registrosTermicos || []).forEach((r) => {
    const y = extractYearFromDate(r.fechaInicio) || extractYearFromDate(r.fechaFin);
    if (y) years.add(y);
  });

  (params.controlesHelada || []).forEach((c) => {
    const y = Number.isFinite(c.anio) && c.anio > 1990 ? c.anio : extractYearFromDate(c.fecha);
    if (y) years.add(y);
  });

  (params.eventualidades || []).forEach((e) => {
    const y = Number.isFinite(e.anio) && e.anio > 1990 ? e.anio : extractYearFromDate(e.fecha);
    if (y) years.add(y);
  });

  (params.labores || []).forEach((l) => {
    const y = extractYearFromDate(l.fecha);
    if (y) years.add(y);
  });

  return Array.from(years).sort((a, b) => b - a);
};

export const getColorHumedad = (indice: number | null): { hex: string; label: string } => {
  if (indice === null) return { hex: '#64748b', label: 'Sin datos en el año' };
  if (indice >= 80) return { hex: '#1d4ed8', label: 'Muy Húmeda (Riesgo Apozamiento)' };
  if (indice >= 62) return { hex: '#0284c7', label: 'Húmeda' };
  if (indice >= 42) return { hex: '#10b981', label: 'Humedad Equilibrada' };
  if (indice >= 24) return { hex: '#d97706', label: 'Moderada-Seca' };
  return { hex: '#b45309', label: 'Zona Seca / Déficit Hídrico' };
};

export const getColorCalor = (indice: number | null): { hex: string; label: string } => {
  if (indice === null) return { hex: '#64748b', label: 'Sin datos en el año' };
  if (indice >= 80) return { hex: '#dc2626', label: 'Muy Calurosa (Estrés Térmico)' };
  if (indice >= 62) return { hex: '#ea580c', label: 'Calurosa' };
  if (indice >= 42) return { hex: '#eab308', label: 'Templada-Cálida' };
  if (indice >= 24) return { hex: '#10b981', label: 'Templada Óptima' };
  return { hex: '#2563eb', label: 'Zona Fresca / Fría' };
};

export const getColorComparativa = (
  indiceHumedad: number | null,
  indiceCalor: number | null
): { hex: string; label: string } => {
  if (indiceHumedad === null && indiceCalor === null) {
    return { hex: '#64748b', label: 'Sin registros del año' };
  }
  const hum = indiceHumedad ?? 50;
  const cal = indiceCalor ?? 50;

  if (cal >= 60 && hum >= 60) {
    return { hex: '#7c3aed', label: 'Cálida + Húmeda (Alerta Psa/Botrytis)' };
  }
  if (cal >= 60 && hum < 45) {
    return { hex: '#dc2626', label: 'Calurosa + Seca (Estrés Hídrico)' };
  }
  if (cal < 45 && hum >= 60) {
    return { hex: '#0284c7', label: 'Fresca + Húmeda (Riesgo Helada/Drenaje)' };
  }
  if (cal >= 60) {
    return { hex: '#ea580c', label: 'Predominio Caluroso' };
  }
  if (hum >= 60) {
    return { hex: '#0ea5e9', label: 'Predominio Húmedo' };
  }
  return { hex: '#059669', label: 'Microclima Equilibrado' };
};

const turnoAplicaAParcela = (turno: TurnoRiego, parcela: Parcela): boolean => {
  if (Array.isArray(turno.cuartelesIds) && turno.cuartelesIds.includes(parcela.id)) {
    return true;
  }
  const parcelaSectors =
    Array.isArray(parcela.sectoresRiego) && parcela.sectoresRiego.length > 0
      ? parcela.sectoresRiego.map((s) => String(s))
      : parcela.sectorRiegoNumero
      ? [String(parcela.sectorRiegoNumero)]
      : [];
  if (parcelaSectors.includes(String(turno.sectorRiegoId))) {
    return true;
  }
  if (
    Array.isArray(turno.cuartelesInvolucrados) &&
    turno.cuartelesInvolucrados.some(
      (n) =>
        n.toLowerCase() === (parcela.nombre || '').toLowerCase() ||
        n.toLowerCase() === (parcela.codigoCuartel || '').toLowerCase()
    )
  ) {
    return true;
  }
  return false;
};

const eventoAplicaAParcela = (
  parcelasIds: string[] | undefined,
  parcelasNombres: string[] | undefined,
  parcela: Parcela
): boolean => {
  if (Array.isArray(parcelasIds) && parcelasIds.includes(parcela.id)) return true;
  if (
    Array.isArray(parcelasNombres) &&
    parcelasNombres.some(
      (n) =>
        n.toLowerCase() === (parcela.nombre || '').toLowerCase() ||
        n.toLowerCase() === (parcela.codigoCuartel || '').toLowerCase()
    )
  ) {
    return true;
  }
  return false;
};

export const calcularMicroclimaAnual = (params: {
  anio: number;
  modo: ModoMapaMicroclima;
  parcelas: Parcela[];
  lugares: LugarPredio[];
  turnosRiego?: TurnoRiego[];
  registrosTermicos?: RegistroTermicoHuerto[];
  controlesHelada?: ControlHeladaRegistro[];
  eventualidades?: EventualidadHuerto[];
  labores?: RegistroLabor[];
  climaActual?: ClimaCondiciones;
}): MicroclimaResumenAnual => {
  const {
    anio,
    modo,
    parcelas,
    lugares,
    turnosRiego = [],
    registrosTermicos = [],
    controlesHelada = [],
    eventualidades = [],
    labores = [],
    climaActual,
  } = params;

  const currentYear = new Date().getFullYear();

  // Baseline térmico predial para el año desde registrosTermicos
  const termicosAnio = registrosTermicos.filter(
    (r) => extractYearFromDate(r.fechaInicio) === anio || extractYearFromDate(r.fechaFin) === anio
  );
  const gddAnio = termicosAnio.reduce((acc, r) => acc + (Number(r.gradosDiaPeriodo) || 0), 0);
  const hfAnio = termicosAnio.reduce((acc, r) => acc + (Number(r.horasFrioPeriodo) || 0), 0);
  const tempsMaxValidas = termicosAnio
    .map((r) => r.tempMaxC)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const tempsMinValidas = termicosAnio
    .map((r) => r.tempMinC)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const predioTempMaxMedia =
    tempsMaxValidas.length > 0
      ? Number((tempsMaxValidas.reduce((a, b) => a + b, 0) / tempsMaxValidas.length).toFixed(1))
      : anio === currentYear && climaActual && Number.isFinite(climaActual.tempMaxima) && climaActual.tempMaxima !== 0
      ? Number(climaActual.tempMaxima.toFixed(1))
      : null;

  const predioTempMinMedia =
    tempsMinValidas.length > 0
      ? Number((tempsMinValidas.reduce((a, b) => a + b, 0) / tempsMinValidas.length).toFixed(1))
      : anio === currentYear && climaActual && Number.isFinite(climaActual.tempMinima) && climaActual.tempMinima !== 0
      ? Number(climaActual.tempMinima.toFixed(1))
      : null;

  const turnosAnio = turnosRiego.filter((t) => extractYearFromDate(t.fecha) === anio);
  const heladasAnio = controlesHelada.filter(
    (c) => (Number.isFinite(c.anio) && c.anio > 1990 ? c.anio === anio : extractYearFromDate(c.fecha) === anio)
  );
  const eventosAnio = eventualidades.filter(
    (e) => (Number.isFinite(e.anio) && e.anio > 1990 ? e.anio === anio : extractYearFromDate(e.fecha) === anio)
  );
  const laboresAnio = labores.filter((l) => extractYearFromDate(l.fecha) === anio);

  // Precalcular riego m3/ha por parcela para normalización relativa entre cuarteles
  const riegoPorParcelaRaw: Record<string, { m3Ha: number; laminaMm: number; humSuelo: number[]; turnosCount: number }> = {};
  parcelas.forEach((p) => {
    const turnosP = turnosAnio.filter((t) => turnoAplicaAParcela(t, p));
    const sup = Math.max(0.1, Number(p.superficieHa) || 1);
    let m3Total = 0;
    let laminaTotal = 0;
    const humSuelo: number[] = [];

    turnosP.forEach((t) => {
      // Si el turno cubre múltiples cuarteles, prorrateamos por superficie o usamos superficieRegadaHa
      const supTurno = Number(t.superficieRegadaHa) > 0 ? Number(t.superficieRegadaHa) : sup;
      const factor = supTurno > sup ? sup / supTurno : 1;
      m3Total += (Number(t.volumenM3) || 0) * factor;
      laminaTotal += Number(t.laminaNetaMm ?? t.laminaAguaMm) || 0;
      if (typeof t.humedadSueloPct === 'number' && Number.isFinite(t.humedadSueloPct)) {
        humSuelo.push(t.humedadSueloPct);
      }
    });

    // Labores de tipo riego directas en la parcela
    const laboresRiegoP = laboresAnio.filter((l) => l.parcelaId === p.id && l.tipoLabor === 'riego');
    laboresRiegoP.forEach((l) => {
      if (Number(l.volumenM3) > 0) m3Total += Number(l.volumenM3);
    });

    riegoPorParcelaRaw[p.id] = {
      m3Ha: Number((m3Total / sup).toFixed(1)),
      laminaMm: Number(laminaTotal.toFixed(1)),
      humSuelo,
      turnosCount: turnosP.length + laboresRiegoP.length,
    };
  });

  const maxRiegoM3HaPredio = Math.max(
    1,
    ...Object.values(riegoPorParcelaRaw).map((x) => x.m3Ha)
  );
  const hayRiegoEnAnio = Object.values(riegoPorParcelaRaw).some((x) => x.m3Ha > 0 || x.turnosCount > 0);

  const zonasEvaluadas: ZonaMicroclimaEvaluada[] = [];

  // 1. Evaluar cada Cuartel (Parcela)
  parcelas.forEach((p) => {
    const manual = (p.microclimaAnual || []).find((m) => Number(m.anio) === anio);
    const riegoInfo = riegoPorParcelaRaw[p.id] || { m3Ha: 0, laminaMm: 0, humSuelo: [], turnosCount: 0 };
    const sup = Math.max(0.1, Number(p.superficieHa) || 1);

    const heladasP = heladasAnio.filter((c) => eventoAplicaAParcela(c.parcelasIds, c.parcelasNombres, p));
    const eventosP = eventosAnio.filter((e) => eventoAplicaAParcela(e.parcelasIds, e.parcelasNombres, p));
    const laboresP = laboresAnio.filter((l) => l.parcelaId === p.id);

    const lluviasP = eventosP.filter((e) => e.tipo === 'Lluvia Intensa / Temporal' || (Number(e.precipitacionMm) || 0) > 10);
    const olasCalorP = eventosP.filter((e) => e.tipo === 'Ola de Calor');
    const eventosHeladaEvP = eventosP.filter(
      (e) => e.tipo === 'Helada Radiativa' || e.tipo === 'Helada Advectiva'
    );

    // Humedad por aspersión antihelada
    const aguaAntiheladaM3Ha =
      heladasP.reduce((acc, h) => {
        if (h.metodoControl.includes('Aspersión') || h.metodoControl.includes('Riego')) {
          const supProt = Math.max(sup, Number(h.superficieProtegidaHa) || sup);
          return acc + (Number(h.volumenAguaM3) || 0) / supProt;
        }
        return acc;
      }, 0) || 0;

    // Monitoreos / labores mencionando humedad, apozamiento, Psa, Botrytis o calor
    let bonusHumedadLabores = 0;
    let bonusCalorLabores = 0;
    const tempsLabores: number[] = [];
    const humLabores: number[] = [];

    laboresP.forEach((l) => {
      const txt = `${l.descripcion || ''} ${l.objetivoPlagaEnfermedad || ''} ${l.observaciones || ''}`.toLowerCase();
      if (/(apozamiento|encharcamiento|humedad|botrytis|psa|vertiente|drenaje)/.test(txt)) {
        bonusHumedadLabores += 7;
      }
      if (/(golpe de sol|deshidrat|calor|sec[oa]|estr[eé]s h[ií]drico|estres termico)/.test(txt)) {
        bonusCalorLabores += 7;
      }
      if (typeof l.condicionesClimaticas?.temperaturaC === 'number') {
        tempsLabores.push(l.condicionesClimaticas.temperaturaC);
      }
      if (typeof l.condicionesClimaticas?.humedadRelativa === 'number') {
        humLabores.push(l.condicionesClimaticas.humedadRelativa);
      }
    });

    const razonesHumedad: string[] = [];
    const razonesCalor: string[] = [];
    let cantidadSenalesAuto = 0;

    // --- Cálculo Índice de Humedad ---
    let scoreHumedad: number | null = null;
    const partesHumedad: number[] = [];

    if (riegoInfo.turnosCount > 0 || hayRiegoEnAnio) {
      if (riegoInfo.m3Ha > 0) {
        const normRiego = clamp((riegoInfo.m3Ha / maxRiegoM3HaPredio) * 78 + 12, 15, 92);
        partesHumedad.push(normRiego);
        razonesHumedad.push(`Riego acumulado: ${riegoInfo.m3Ha.toLocaleString('es-CL')} m³/ha (${riegoInfo.laminaMm.toFixed(0)} mm)`);
        cantidadSenalesAuto++;
      } else if (hayRiegoEnAnio) {
        partesHumedad.push(25);
        razonesHumedad.push('Sin turnos de riego registrados frente a otros cuarteles regados');
        cantidadSenalesAuto++;
      }
    }

    if (riegoInfo.humSuelo.length > 0) {
      const avgSuelo = riegoInfo.humSuelo.reduce((a, b) => a + b, 0) / riegoInfo.humSuelo.length;
      partesHumedad.push(clamp(avgSuelo, 10, 98));
      razonesHumedad.push(`Sensor/lectura humedad suelo en riego: ${avgSuelo.toFixed(1)}%`);
      cantidadSenalesAuto++;
    }

    if (humLabores.length > 0) {
      const avgHR = humLabores.reduce((a, b) => a + b, 0) / humLabores.length;
      partesHumedad.push(clamp(avgHR, 15, 98));
      razonesHumedad.push(`HR promedio en labores/monitoreos: ${avgHR.toFixed(0)}%`);
      cantidadSenalesAuto++;
    }

    if (lluviasP.length > 0 || aguaAntiheladaM3Ha > 0) {
      const extraAgua = clamp(45 + lluviasP.length * 14 + aguaAntiheladaM3Ha * 0.25, 45, 95);
      partesHumedad.push(extraAgua);
      if (lluviasP.length > 0) {
        razonesHumedad.push(`${lluviasP.length} evento(s) de lluvia intensa / temporal`);
      }
      if (aguaAntiheladaM3Ha > 0) {
        razonesHumedad.push(`Aspersión antihelada: +${aguaAntiheladaM3Ha.toFixed(0)} m³/ha`);
      }
      cantidadSenalesAuto++;
    }

    if (bonusHumedadLabores > 0) {
      partesHumedad.push(clamp(58 + bonusHumedadLabores, 55, 90));
      razonesHumedad.push('Registros de monitoreo con mención de humedad / Psa / Botrytis / drenaje');
      cantidadSenalesAuto++;
    }

    if (manual?.humedadPct !== undefined || manual?.riesgoApozamiento) {
      const manualScore =
        typeof manual.humedadPct === 'number'
          ? clamp(manual.humedadPct, 5, 100)
          : manual.riesgoApozamiento === 'alto'
          ? 88
          : manual.riesgoApozamiento === 'medio'
          ? 64
          : 44;
      // Dar mayor peso a la calibración manual del campo
      partesHumedad.push(manualScore, manualScore);
      if (typeof manual.humedadPct === 'number') {
        razonesHumedad.unshift(`Calibración año ${anio}: ${manual.humedadPct.toFixed(1)}% humedad`);
      } else {
        razonesHumedad.unshift(`Apozamiento clasificado: ${manual.riesgoApozamiento?.toUpperCase()}`);
      }
    }

    if (partesHumedad.length > 0) {
      scoreHumedad = Math.round(
        clamp(partesHumedad.reduce((a, b) => a + b, 0) / partesHumedad.length, 5, 99)
      );
    } else if (anio === currentYear && climaActual && climaActual.humedadRelativa > 0) {
      scoreHumedad = Math.round(clamp(climaActual.humedadRelativa, 15, 95));
      razonesHumedad.push(`Referencia clima predial actual: ${climaActual.humedadRelativa}% HR`);
    }

    // --- Cálculo Índice de Calor ---
    let scoreCalor: number | null = null;
    const partesCalor: number[] = [];

    const totalHeladasZona = heladasP.length + eventosHeladaEvP.length;

    if (predioTempMaxMedia !== null) {
      // Escala agronómica kiwi: 18°C = fresco (~28), 25°C = templado (~52), 30°C+ = caluroso (~78+)
      const baseTempScore = clamp(((predioTempMaxMedia - 12) / 22) * 85 + 10, 12, 94);
      partesCalor.push(baseTempScore);
      razonesCalor.push(`T° máx referencia predial (${anio}): ${predioTempMaxMedia.toFixed(1)}°C`);
      if (termicosAnio.length > 0) cantidadSenalesAuto++;
    }

    if (tempsLabores.length > 0) {
      const avgTempL = tempsLabores.reduce((a, b) => a + b, 0) / tempsLabores.length;
      partesCalor.push(clamp(((avgTempL - 10) / 24) * 85 + 10, 15, 95));
      razonesCalor.push(`Temp. media en aplicaciones/labores: ${avgTempL.toFixed(1)}°C`);
      cantidadSenalesAuto++;
    }

    if (olasCalorP.length > 0) {
      const maxOla = Math.max(
        31,
        ...olasCalorP.map((o) => Number(o.tempMaximaC) || 32)
      );
      partesCalor.push(clamp(70 + olasCalorP.length * 10 + Math.max(0, maxOla - 30) * 2, 72, 98));
      razonesCalor.push(`${olasCalorP.length} evento(s) de Ola de Calor (hasta ${maxOla.toFixed(1)}°C)`);
      cantidadSenalesAuto++;
    }

    if (totalHeladasZona > 0) {
      // Zonas con eventos recurrentes de helada tienden a ser bolsillos fríos
      const frioScore = clamp(36 - totalHeladasZona * 6, 10, 40);
      partesCalor.push(frioScore);
      razonesCalor.push(`${totalHeladasZona} evento(s)/control de helada (bolsillo más frío)`);
      cantidadSenalesAuto++;
    }

    if (bonusCalorLabores > 0) {
      partesCalor.push(clamp(62 + bonusCalorLabores, 60, 92));
      razonesCalor.push('Observaciones de golpe de sol / deshidratación / estrés térmico');
      cantidadSenalesAuto++;
    }

    if (
      manual?.tempMaxMediaC !== undefined ||
      manual?.tempPromedioC !== undefined ||
      manual?.riesgoEstresTermico
    ) {
      let manualCalor = 55;
      if (typeof manual.tempMaxMediaC === 'number') {
        manualCalor = clamp(((manual.tempMaxMediaC - 14) / 20) * 85 + 12, 10, 99);
        razonesCalor.unshift(`T° máx calibrada (${anio}): ${manual.tempMaxMediaC.toFixed(1)}°C`);
      } else if (typeof manual.tempPromedioC === 'number') {
        manualCalor = clamp(((manual.tempPromedioC - 8) / 18) * 85 + 12, 10, 99);
        razonesCalor.unshift(`T° promedio calibrada (${anio}): ${manual.tempPromedioC.toFixed(1)}°C`);
      } else if (manual.riesgoEstresTermico) {
        manualCalor =
          manual.riesgoEstresTermico === 'alto'
            ? 88
            : manual.riesgoEstresTermico === 'medio'
            ? 64
            : 38;
        razonesCalor.unshift(`Estrés térmico clasificado: ${manual.riesgoEstresTermico.toUpperCase()}`);
      }
      partesCalor.push(manualCalor, manualCalor);
    }

    if (partesCalor.length > 0) {
      scoreCalor = Math.round(
        clamp(partesCalor.reduce((a, b) => a + b, 0) / partesCalor.length, 5, 99)
      );
    }

    const humedadDisplayPct =
      typeof manual?.humedadPct === 'number'
        ? Number(manual.humedadPct.toFixed(1))
        : riegoInfo.humSuelo.length > 0
        ? Number((riegoInfo.humSuelo.reduce((a, b) => a + b, 0) / riegoInfo.humSuelo.length).toFixed(1))
        : scoreHumedad;

    const tempMaxDisplayC =
      typeof manual?.tempMaxMediaC === 'number'
        ? Number(manual.tempMaxMediaC.toFixed(1))
        : tempsLabores.length > 0 && predioTempMaxMedia !== null
        ? Number(((predioTempMaxMedia + Math.max(...tempsLabores)) / 2).toFixed(1))
        : predioTempMaxMedia !== null
        ? Number(
            clamp(
              predioTempMaxMedia - totalHeladasZona * 0.6 + olasCalorP.length * 1.4,
              10,
              45
            ).toFixed(1)
          )
        : null;

    const tempPromDisplayC =
      typeof manual?.tempPromedioC === 'number'
        ? Number(manual.tempPromedioC.toFixed(1))
        : tempMaxDisplayC !== null && predioTempMinMedia !== null
        ? Number(((tempMaxDisplayC + predioTempMinMedia) / 2).toFixed(1))
        : null;

    const humMeta = getColorHumedad(scoreHumedad);
    const calMeta = getColorCalor(scoreCalor);
    const combMeta = getColorComparativa(scoreHumedad, scoreCalor);

    const colorActivoHex =
      modo === 'humedad'
        ? humMeta.hex
        : modo === 'calor'
        ? calMeta.hex
        : combMeta.hex;

    const tieneCalibracionManual = Boolean(manual);
    const fuenteResumen: ZonaMicroclimaEvaluada['fuenteResumen'] =
      tieneCalibracionManual && cantidadSenalesAuto > 0
        ? 'Calibrado + Auto'
        : tieneCalibracionManual
        ? 'Calibrado Manual'
        : cantidadSenalesAuto > 0 || scoreHumedad !== null || scoreCalor !== null
        ? 'Datos Automáticos'
        : 'Sin registros del año';

    zonasEvaluadas.push({
      id: p.id,
      origen: 'cuartel',
      codigo: p.codigoCuartel || p.nombre.slice(0, 6),
      nombre: p.nombre,
      superficieHa: Number(p.superficieHa) || 0,
      anio,
      indiceHumedad: scoreHumedad,
      indiceCalor: scoreCalor,
      humedadEstimadaPct: humedadDisplayPct,
      tempMaxMediaC: tempMaxDisplayC,
      tempPromedioC: tempPromDisplayC,
      tempMinMediaC: manual?.tempMinMediaC ?? predioTempMinMedia,
      riegoM3Ha: riegoInfo.m3Ha,
      laminaTotalMm: riegoInfo.laminaMm,
      eventosLluvia: lluviasP.length,
      eventosHelada: totalHeladasZona,
      eventosOlaCalor: olasCalorP.length,
      gradosDiaAnio: Math.round(gddAnio),
      horasFrioAnio: Math.round(hfAnio),
      categoriaHumedad: humMeta.label,
      categoriaCalor: calMeta.label,
      categoriaCombinada: combMeta.label,
      colorHumedadHex: humMeta.hex,
      colorCalorHex: calMeta.hex,
      colorCombinadoHex: combMeta.hex,
      colorActivoHex,
      fillOpacity: scoreHumedad !== null || scoreCalor !== null ? 0.48 : 0.2,
      rankHumedad: null,
      rankCalor: null,
      tieneCalibracionManual,
      calibracionManual: manual,
      cantidadSenalesAuto,
      fuenteResumen,
      razonesHumedad:
        razonesHumedad.length > 0
          ? razonesHumedad
          : ['Sin mediciones hídricas registradas aún para este año.'],
      razonesCalor:
        razonesCalor.length > 0
          ? razonesCalor
          : ['Sin mediciones térmicas registradas aún para este año.'],
    });
  });

  // 2. Evaluar Sub-zonas Demarcadas en el Mapa (LugarPredio tipo zona_humeda / zona_calurosa)
  lugares
    .filter((l) => l.tipo === 'zona_humeda' || l.tipo === 'zona_calurosa')
    .forEach((l, idx) => {
      const manual = (l.microclimaAnual || []).find((m) => Number(m.anio) === anio);
      const isHum = l.tipo === 'zona_humeda';

      const scoreHumedad =
        typeof manual?.humedadPct === 'number'
          ? Math.round(clamp(manual.humedadPct, 5, 99))
          : manual?.riesgoApozamiento === 'alto'
          ? 90
          : manual?.riesgoApozamiento === 'medio'
          ? 70
          : isHum
          ? 84
          : 32;

      const scoreCalor =
        typeof manual?.tempMaxMediaC === 'number'
          ? Math.round(clamp(((manual.tempMaxMediaC - 14) / 20) * 85 + 12, 10, 99))
          : manual?.riesgoEstresTermico === 'alto'
          ? 90
          : manual?.riesgoEstresTermico === 'medio'
          ? 68
          : !isHum
          ? 85
          : 36;

      const humMeta = getColorHumedad(scoreHumedad);
      const calMeta = getColorCalor(scoreCalor);
      const combMeta = getColorComparativa(scoreHumedad, scoreCalor);
      const colorActivoHex =
        modo === 'humedad'
          ? humMeta.hex
          : modo === 'calor'
          ? calMeta.hex
          : combMeta.hex;

      const razonesH: string[] = [];
      const razonesC: string[] = [];
      if (manual?.humedadPct !== undefined) {
        razonesH.push(`Lectura año ${anio}: ${manual.humedadPct.toFixed(1)}% humedad`);
      } else {
        razonesH.push(
          isHum
            ? 'Zona demarcada en mapa como sector húmedo / bajo / vertiente'
            : 'Zona demarcada como exposición seca / calurosa'
        );
      }
      if (manual?.tempMaxMediaC !== undefined) {
        razonesC.push(`T° máx año ${anio}: ${manual.tempMaxMediaC.toFixed(1)}°C`);
      } else {
        razonesC.push(
          !isHum
            ? 'Zona demarcada en mapa como foco caluroso / alta insolación'
            : 'Microzona húmeda de menor temperatura superficial'
        );
      }
      if (manual?.notas) {
        razonesH.push(manual.notas);
      } else if (l.descripcion) {
        razonesH.push(l.descripcion);
      }

      zonasEvaluadas.push({
        id: l.id,
        origen: 'zona_demarcada',
        codigo: isHum ? `ZH${idx + 1}` : `ZC${idx + 1}`,
        nombre: l.nombre,
        superficieHa: Number(l.superficieHa) || 0.5,
        anio,
        tipoZonaDemarcada: l.tipo as 'zona_humeda' | 'zona_calurosa',
        indiceHumedad: scoreHumedad,
        indiceCalor: scoreCalor,
        humedadEstimadaPct: manual?.humedadPct ?? scoreHumedad,
        tempMaxMediaC: manual?.tempMaxMediaC ?? predioTempMaxMedia,
        tempPromedioC: manual?.tempPromedioC ?? null,
        tempMinMediaC: manual?.tempMinMediaC ?? predioTempMinMedia,
        riegoM3Ha: 0,
        laminaTotalMm: 0,
        eventosLluvia: 0,
        eventosHelada: 0,
        eventosOlaCalor: 0,
        gradosDiaAnio: Math.round(gddAnio),
        horasFrioAnio: Math.round(hfAnio),
        categoriaHumedad: humMeta.label,
        categoriaCalor: calMeta.label,
        categoriaCombinada: combMeta.label,
        colorHumedadHex: humMeta.hex,
        colorCalorHex: calMeta.hex,
        colorCombinadoHex: combMeta.hex,
        colorActivoHex,
        fillOpacity: 0.52,
        rankHumedad: null,
        rankCalor: null,
        tieneCalibracionManual: Boolean(manual),
        calibracionManual: manual,
        cantidadSenalesAuto: 0,
        fuenteResumen: manual ? 'Calibrado Manual' : 'Datos Automáticos',
        razonesHumedad: razonesH,
        razonesCalor: razonesC,
      });
    });

  // 3. Calcular Rankings
  const sortedHum = [...zonasEvaluadas]
    .filter((z) => z.indiceHumedad !== null)
    .sort((a, b) => (b.indiceHumedad ?? 0) - (a.indiceHumedad ?? 0));
  sortedHum.forEach((z, idx) => {
    z.rankHumedad = idx + 1;
  });

  const sortedCal = [...zonasEvaluadas]
    .filter((z) => z.indiceCalor !== null)
    .sort((a, b) => (b.indiceCalor ?? 0) - (a.indiceCalor ?? 0));
  sortedCal.forEach((z, idx) => {
    z.rankCalor = idx + 1;
  });

  const humValues = zonasEvaluadas
    .map((z) => z.humedadEstimadaPct)
    .filter((v): v is number => v !== null);
  const tempValues = zonasEvaluadas
    .map((z) => z.tempMaxMediaC)
    .filter((v): v is number => v !== null);
  const cuartelesRiego = zonasEvaluadas.filter((z) => z.origen === 'cuartel');

  return {
    anio,
    zonas: zonasEvaluadas,
    masHumeda: sortedHum[0] || null,
    masCalurosa: sortedCal[0] || null,
    promedioHumedadPct:
      humValues.length > 0
        ? Number((humValues.reduce((a, b) => a + b, 0) / humValues.length).toFixed(1))
        : null,
    promedioTempMaxC:
      tempValues.length > 0
        ? Number((tempValues.reduce((a, b) => a + b, 0) / tempValues.length).toFixed(1))
        : null,
    totalRiegoM3HaPromedio:
      cuartelesRiego.length > 0
        ? Number(
            (
              cuartelesRiego.reduce((a, b) => a + b.riegoM3Ha, 0) / cuartelesRiego.length
            ).toFixed(1)
          )
        : 0,
    zonasConDatos: zonasEvaluadas.filter((z) => z.fuenteResumen !== 'Sin registros del año').length,
  };
};

export const compararAniosMicroclima = (
  resumenBase: MicroclimaResumenAnual,
  resumenComparar: MicroclimaResumenAnual | null
): ComparativaZonaAnual[] => {
  const byIdComparado: Record<string, ZonaMicroclimaEvaluada> = {};
  if (resumenComparar) {
    resumenComparar.zonas.forEach((z) => {
      byIdComparado[z.id] = z;
    });
  }

  return resumenBase.zonas.map((base) => {
    const comp = byIdComparado[base.id] || null;
    const deltaIndiceHumedad =
      comp && base.indiceHumedad !== null && comp.indiceHumedad !== null
        ? base.indiceHumedad - comp.indiceHumedad
        : null;
    const deltaIndiceCalor =
      comp && base.indiceCalor !== null && comp.indiceCalor !== null
        ? base.indiceCalor - comp.indiceCalor
        : null;
    const deltaHumedadPct =
      comp && base.humedadEstimadaPct !== null && comp.humedadEstimadaPct !== null
        ? Number((base.humedadEstimadaPct - comp.humedadEstimadaPct).toFixed(1))
        : null;
    const deltaTempMaxC =
      comp && base.tempMaxMediaC !== null && comp.tempMaxMediaC !== null
        ? Number((base.tempMaxMediaC - comp.tempMaxMediaC).toFixed(1))
        : null;
    const deltaRiegoM3Ha =
      comp && base.origen === 'cuartel'
        ? Number((base.riegoM3Ha - comp.riegoM3Ha).toFixed(1))
        : null;

    let tendencia = 'Estable';
    if (deltaIndiceCalor !== null && deltaIndiceCalor >= 8) {
      tendencia = 'Más calurosa';
    } else if (deltaIndiceCalor !== null && deltaIndiceCalor <= -8) {
      tendencia = 'Más fresca';
    }
    if (deltaIndiceHumedad !== null && deltaIndiceHumedad >= 8) {
      tendencia = tendencia === 'Estable' ? 'Más húmeda' : `${tendencia} y más húmeda`;
    } else if (deltaIndiceHumedad !== null && deltaIndiceHumedad <= -8) {
      tendencia = tendencia === 'Estable' ? 'Más seca' : `${tendencia} y más seca`;
    }

    return {
      id: base.id,
      origen: base.origen,
      codigo: base.codigo,
      nombre: base.nombre,
      superficieHa: base.superficieHa,
      base,
      comparado: comp,
      deltaIndiceHumedad,
      deltaIndiceCalor,
      deltaHumedadPct,
      deltaTempMaxC,
      deltaRiegoM3Ha,
      tendencia,
    };
  });
};
