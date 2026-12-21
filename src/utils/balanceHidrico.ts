import {
  ClimaCondiciones,
  EventualidadHuerto,
  Parcela,
  SectorRiego,
  TurnoRiego,
} from '../types/campo';
import { calcularETc, resolveClimaKc } from './evapotranspiracion';

export interface SectorBalanceHidrico {
  sector: SectorRiego;
  superficieHa: number;
  cuartelesAsignados: Parcela[];
  turnosPeriodo: TurnoRiego[];
  laminaBrutaMm: number;
  laminaNetaMm: number;
  volumenM3: number;
  demandaEtcMm: number;
  lluviaEfectivaMm: number;
  aporteTotalMm: number;
  balanceMm: number;
  coberturaPct: number;
  deficitM3Estimado: number;
  estado: 'deficit' | 'equilibrado' | 'holgura' | 'sin_demanda';
  diasSinRiego: number | null;
  ultimoRiegoFecha: string | null;
}

export interface ResumenBalanceHidrico {
  periodoDias: number;
  fechaInicio: string;
  fechaFin: string;
  etoMmDia: number;
  kcAplicado: number;
  kcEtiqueta: string;
  etcMmDia: number;
  demandaPeriodoMm: number;
  lluviaRegistradaMm: number;
  lluviaEfectivaMm: number;
  factorLluviaEfectiva: number;
  sectores: SectorBalanceHidrico[];
  totalDeficitM3: number;
  sectoresEnDeficit: number;
}

const FACTOR_LLUVIA_EFECTIVA = 0.8;

function toISODateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysAgoISO(days: number, refDate: Date = new Date()): string {
  const copy = new Date(refDate);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - Math.max(0, days - 1));
  return toISODateLocal(copy);
}

function daysBetweenISO(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T00:00:00`).getTime();
  const b = new Date(`${toISO}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function getParcelasDeSector(parcelas: Parcela[], sectorId: number | string): Parcela[] {
  return parcelas.filter(
    (p) =>
      (Array.isArray(p.sectoresRiego) &&
        p.sectoresRiego.some((s) => String(s) === String(sectorId))) ||
      String(p.sectorRiegoNumero) === String(sectorId)
  );
}

export function calcularLluviaAutoPeriodoMm(params: {
  periodoDias: number;
  clima?: ClimaCondiciones;
  eventualidades?: EventualidadHuerto[];
  fechaFinISO?: string;
}): number {
  const hoyISO = params.fechaFinISO || toISODateLocal(new Date());
  const inicioISO = daysAgoISO(params.periodoDias, new Date(`${hoyISO}T00:00:00`));

  let lluvia = 0;
  if (
    typeof params.clima?.precipitacionDiaMm === 'number' &&
    Number.isFinite(params.clima.precipitacionDiaMm) &&
    params.clima.precipitacionDiaMm > 0
  ) {
    lluvia += params.clima.precipitacionDiaMm;
  }

  for (const ev of params.eventualidades || []) {
    if (!ev?.fecha || ev.fecha < inicioISO || ev.fecha > hoyISO) continue;
    if (typeof ev.precipitacionMm === 'number' && Number.isFinite(ev.precipitacionMm) && ev.precipitacionMm > 0) {
      lluvia += ev.precipitacionMm;
    }
  }

  return Number(lluvia.toFixed(1));
}

export function calcularBalanceHidricoPorSector(params: {
  sectores: SectorRiego[];
  parcelas: Parcela[];
  turnosRiego: TurnoRiego[];
  clima?: ClimaCondiciones;
  eventualidades?: EventualidadHuerto[];
  periodoDias: number;
  lluviaManualMm?: number | null;
  fechaReferencia?: Date;
}): ResumenBalanceHidrico {
  const refDate = params.fechaReferencia || new Date();
  const fechaFin = toISODateLocal(refDate);
  const fechaInicio = daysAgoISO(params.periodoDias, refDate);

  const etoMmDia =
    typeof params.clima?.evapotranspiracionEtoMmDia === 'number' &&
    Number.isFinite(params.clima.evapotranspiracionEtoMmDia) &&
    params.clima.evapotranspiracionEtoMmDia > 0
      ? params.clima.evapotranspiracionEtoMmDia
      : 0;

  const { kc: kcAplicado, label: kcEtiqueta } = resolveClimaKc(params.clima);
  const etcMmDia = calcularETc(etoMmDia, kcAplicado);
  const demandaPeriodoMm = Number((etcMmDia * params.periodoDias).toFixed(1));

  const lluviaAutoMm = calcularLluviaAutoPeriodoMm({
    periodoDias: params.periodoDias,
    clima: params.clima,
    eventualidades: params.eventualidades,
    fechaFinISO: fechaFin,
  });

  const lluviaRegistradaMm =
    typeof params.lluviaManualMm === 'number' && Number.isFinite(params.lluviaManualMm) && params.lluviaManualMm >= 0
      ? Number(params.lluviaManualMm.toFixed(1))
      : lluviaAutoMm;

  const lluviaEfectivaMm = Number((lluviaRegistradaMm * FACTOR_LLUVIA_EFECTIVA).toFixed(1));

  const sectores: SectorBalanceHidrico[] = params.sectores.map((sector) => {
    const cuartelesAsignados = getParcelasDeSector(params.parcelas, sector.id);
    const haCuarteles = cuartelesAsignados.reduce((acc, c) => acc + (Number(c.superficieHa) || 0), 0);
    const superficieHa = Number(
      ((Number(sector.ha) || 0) > 0 ? Number(sector.ha) : haCuarteles).toFixed(2)
    );

    const turnosSectorTodos = params.turnosRiego
      .filter((t) => String(t.sectorRiegoId) === String(sector.id))
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));

    const ultimoRiegoFecha = turnosSectorTodos[0]?.fecha || null;
    const diasSinRiego = ultimoRiegoFecha ? daysBetweenISO(ultimoRiegoFecha, fechaFin) : null;

    const turnosPeriodo = turnosSectorTodos.filter(
      (t) => Boolean(t.fecha) && t.fecha >= fechaInicio && t.fecha <= fechaFin
    );

    const volumenM3 = Number(
      turnosPeriodo.reduce((acc, t) => acc + (Number(t.volumenM3) || 0), 0).toFixed(1)
    );

    let laminaBrutaMm = 0;
    let laminaNetaMm = 0;

    for (const t of turnosPeriodo) {
      const bruta =
        typeof t.laminaAguaMm === 'number' && t.laminaAguaMm > 0
          ? t.laminaAguaMm
          : superficieHa > 0 && (t.volumenM3 || 0) > 0
          ? Number(t.volumenM3) / (superficieHa * 10)
          : 0;
      const ef =
        typeof t.eficienciaRiegoPct === 'number' && t.eficienciaRiegoPct > 0
          ? t.eficienciaRiegoPct
          : 85; // Microaspersión estándar
      const neta =
        typeof t.laminaNetaMm === 'number' && t.laminaNetaMm > 0
          ? t.laminaNetaMm
          : bruta * (ef / 100);
      laminaBrutaMm += bruta;
      laminaNetaMm += neta;
    }

    laminaBrutaMm = Number(laminaBrutaMm.toFixed(1));
    laminaNetaMm = Number(laminaNetaMm.toFixed(1));

    const aporteTotalMm = Number((laminaNetaMm + lluviaEfectivaMm).toFixed(1));
    const balanceMm = Number((aporteTotalMm - demandaPeriodoMm).toFixed(1));
    const coberturaPct =
      demandaPeriodoMm > 0 ? Math.min(200, Math.round((aporteTotalMm / demandaPeriodoMm) * 100)) : 100;

    let estado: SectorBalanceHidrico['estado'] = 'sin_demanda';
    if (demandaPeriodoMm > 0) {
      const umbral = Math.max(4, demandaPeriodoMm * 0.12);
      if (balanceMm < -umbral) estado = 'deficit';
      else if (balanceMm > umbral) estado = 'holgura';
      else estado = 'equilibrado';
    }

    const deficitM3Estimado =
      balanceMm < 0 && superficieHa > 0
        ? Math.round(Math.abs(balanceMm) * superficieHa * 10)
        : 0;

    return {
      sector,
      superficieHa,
      cuartelesAsignados,
      turnosPeriodo,
      laminaBrutaMm,
      laminaNetaMm,
      volumenM3,
      demandaEtcMm: demandaPeriodoMm,
      lluviaEfectivaMm,
      aporteTotalMm,
      balanceMm,
      coberturaPct,
      deficitM3Estimado,
      estado,
      diasSinRiego,
      ultimoRiegoFecha,
    };
  });

  return {
    periodoDias: params.periodoDias,
    fechaInicio,
    fechaFin,
    etoMmDia,
    kcAplicado,
    kcEtiqueta,
    etcMmDia,
    demandaPeriodoMm,
    lluviaRegistradaMm,
    lluviaEfectivaMm,
    factorLluviaEfectiva: FACTOR_LLUVIA_EFECTIVA,
    sectores,
    totalDeficitM3: sectores.reduce((acc, s) => acc + s.deficitM3Estimado, 0),
    sectoresEnDeficit: sectores.filter((s) => s.estado === 'deficit').length,
  };
}
