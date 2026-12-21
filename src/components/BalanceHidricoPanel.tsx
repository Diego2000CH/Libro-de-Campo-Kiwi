import React, { useMemo, useState } from 'react';
import {
  Activity,
  CloudRain,
  Droplet,
  AlertTriangle,
  CheckCircle2,
  Waves,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  ClimaCondiciones,
  EventualidadHuerto,
  Parcela,
  SectorRiego,
  TurnoRiego,
} from '../types/campo';
import {
  calcularBalanceHidricoPorSector,
  calcularLluviaAutoPeriodoMm,
  SectorBalanceHidrico,
} from '../utils/balanceHidrico';
import { getSectorRealColor } from '../utils/sectoresPlanoReal';

interface BalanceHidricoPanelProps {
  sectores: SectorRiego[];
  parcelas: Parcela[];
  turnosRiego: TurnoRiego[];
  clima?: ClimaCondiciones;
  eventualidades?: EventualidadHuerto[];
  canEdit?: boolean;
  onRegarSector?: (sectorId: number | string) => void;
}

const PERIODOS = [7, 14, 30] as const;

function getEstadoMeta(estado: SectorBalanceHidrico['estado']) {
  switch (estado) {
    case 'deficit':
      return {
        label: 'Déficit',
        badge:
          'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800',
        bar: 'bg-rose-500',
        text: 'text-rose-700 dark:text-rose-400',
        Icon: AlertTriangle,
      };
    case 'equilibrado':
      return {
        label: 'Equilibrado',
        badge:
          'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800',
        bar: 'bg-emerald-500',
        text: 'text-emerald-700 dark:text-emerald-400',
        Icon: CheckCircle2,
      };
    case 'holgura':
      return {
        label: 'Holgura',
        badge:
          'bg-cyan-100 dark:bg-cyan-950/70 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800',
        bar: 'bg-cyan-500',
        text: 'text-cyan-700 dark:text-cyan-400',
        Icon: Waves,
      };
    default:
      return {
        label: 'Sin ETo',
        badge:
          'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-700',
        bar: 'bg-stone-400',
        text: 'text-stone-600 dark:text-stone-400',
        Icon: Activity,
      };
  }
}

function formatDiasSinRiego(dias: number | null): string {
  if (dias === null) return 'Sin riegos';
  if (dias === 0) return 'Regado hoy';
  if (dias === 1) return 'Hace 1 día';
  return `Hace ${dias} días`;
}

export const BalanceHidricoPanel: React.FC<BalanceHidricoPanelProps> = ({
  sectores,
  parcelas,
  turnosRiego,
  clima,
  eventualidades,
  canEdit = true,
  onRegarSector,
}) => {
  const [periodoDias, setPeriodoDias] = useState<number>(7);
  const [lluviaManualPorPeriodo, setLluviaManualPorPeriodo] = useState<Record<number, string>>({});

  const lluviaAutoMm = useMemo(
    () =>
      calcularLluviaAutoPeriodoMm({
        periodoDias,
        clima,
        eventualidades,
      }),
    [periodoDias, clima, eventualidades]
  );

  const manualRaw = lluviaManualPorPeriodo[periodoDias];
  const parsedManual =
    manualRaw !== undefined && manualRaw.trim() !== '' ? Number(manualRaw) : null;
  const lluviaManualValida =
    parsedManual !== null && Number.isFinite(parsedManual) && parsedManual >= 0
      ? parsedManual
      : null;

  const resumen = useMemo(
    () =>
      calcularBalanceHidricoPorSector({
        sectores,
        parcelas,
        turnosRiego,
        clima,
        eventualidades,
        periodoDias,
        lluviaManualMm: lluviaManualValida,
      }),
    [sectores, parcelas, turnosRiego, clima, eventualidades, periodoDias, lluviaManualValida]
  );

  if (sectores.length === 0) {
    return null;
  }

  return (
    <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs overflow-hidden">
      {/* Encabezado y selector de período */}
      <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 shrink-0">
            <Droplet className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              Balance Hídrico por Sector ({periodoDias} días)
            </h2>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums mt-0.5">
              Período {resumen.fechaInicio} → {resumen.fechaFin} · ETc vs riego neto + lluvia efectiva (80%)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-stone-100 dark:bg-stone-800 p-1 border border-stone-200 dark:border-stone-700">
            {PERIODOS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPeriodoDias(d)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  periodoDias === d
                    ? 'bg-cyan-800 text-white shadow-2xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {d} días
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPIs de referencia del período */}
      <div className="p-4 bg-stone-50/70 dark:bg-stone-800/40 border-b border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
            ETc Diaria Huerto
          </div>
          <div className="text-lg font-black text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">
            {resumen.etcMmDia.toFixed(1)} mm/día
          </div>
          <div className="text-[10px] text-stone-500 dark:text-stone-400 font-mono tabular-nums truncate" title={resumen.kcEtiqueta}>
            ETo {resumen.etoMmDia.toFixed(1)} × Kc {resumen.kcAplicado.toFixed(2)}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
            Demanda del Período
          </div>
          <div className="text-lg font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums">
            {resumen.demandaPeriodoMm.toFixed(1)} mm
          </div>
          <div className="text-[10px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
            ≈ {Math.round(resumen.demandaPeriodoMm * 10).toLocaleString('es-CL')} m³/ha
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 inline-flex items-center gap-1">
              <CloudRain className="w-3 h-3 text-sky-600 dark:text-sky-400" />
              Lluvia Efectiva (80%)
            </span>
            {lluviaManualValida !== null && (
              <button
                type="button"
                onClick={() =>
                  setLluviaManualPorPeriodo((prev) => {
                    const copy = { ...prev };
                    delete copy[periodoDias];
                    return copy;
                  })
                }
                title={`Volver al valor automático (${lluviaAutoMm} mm)`}
                className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400 inline-flex items-center gap-0.5 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                Auto
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="text-lg font-black text-sky-800 dark:text-sky-300 font-mono tabular-nums">
              {resumen.lluviaEfectivaMm.toFixed(1)} mm
            </div>
            <label className="flex items-center gap-1 text-[10px] text-stone-500 dark:text-stone-400">
              <span>Pluv.:</span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={manualRaw !== undefined ? manualRaw : String(lluviaAutoMm)}
                onChange={(e) =>
                  setLluviaManualPorPeriodo((prev) => ({
                    ...prev,
                    [periodoDias]: e.target.value,
                  }))
                }
                aria-label="Lluvia registrada en pluviómetro (mm)"
                className="w-16 px-1.5 py-0.5 rounded-md border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-mono tabular-nums text-right text-[11px]"
              />
              <span>mm</span>
            </label>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
            Reposición Sugerida
          </div>
          <div
            className={`text-lg font-black font-mono tabular-nums ${
              resumen.sectoresEnDeficit > 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {resumen.totalDeficitM3 > 0
              ? `~${resumen.totalDeficitM3.toLocaleString('es-CL')} m³`
              : 'Al día'}
          </div>
          <div className="text-[10px] text-stone-500 dark:text-stone-400">
            {resumen.etoMmDia <= 0
              ? 'Registra ETo en Clima para calcular déficit'
              : resumen.sectoresEnDeficit > 0
              ? `${resumen.sectoresEnDeficit} ${resumen.sectoresEnDeficit === 1 ? 'sector en déficit' : 'sectores en déficit'}`
              : 'Ningún sector en déficit crítico'}
          </div>
        </div>
      </div>

      {/* Tarjetas por sector */}
      <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {resumen.sectores.map((item) => {
          const meta = getEstadoMeta(item.estado);
          const StatusIcon = meta.Icon;
          const color = getSectorRealColor(item.sector);
          const barWidth = Math.min(100, Math.max(0, item.coberturaPct));

          return (
            <div
              key={item.sector.id}
              className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/40 dark:bg-stone-800/40 flex flex-col gap-3"
            >
              {/* Header sector */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 rounded-md text-white text-[10px] font-extrabold shadow-2xs shrink-0"
                      style={{ backgroundColor: color }}
                    >
                      Sector {item.sector.id}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums font-bold text-stone-600 dark:text-stone-300">
                      {item.superficieHa.toFixed(2)} ha
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100 mt-1 truncate">
                    {item.sector.nombre}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${meta.badge}`}
                >
                  <StatusIcon className="w-3 h-3" />
                  {meta.label}
                </span>
              </div>

              {/* Barra de cobertura */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-stone-500 dark:text-stone-400">
                    Cobertura hídrica
                  </span>
                  <span className="font-mono tabular-nums text-stone-800 dark:text-stone-100">
                    {item.demandaEtcMm > 0 ? `${item.coberturaPct}%` : '—'}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${meta.bar}`}
                    style={{ width: `${item.demandaEtcMm > 0 ? barWidth : 0}%` }}
                  />
                </div>
              </div>

              {/* Desglose mm */}
              <div className="p-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-700/80 space-y-1 text-[11px]">
                <div className="flex justify-between text-stone-600 dark:text-stone-400">
                  <span>Demanda ETc:</span>
                  <strong className="font-mono tabular-nums text-stone-900 dark:text-stone-100">
                    {item.demandaEtcMm.toFixed(1)} mm
                  </strong>
                </div>
                <div className="flex justify-between text-stone-600 dark:text-stone-400">
                  <span>Riego neto:</span>
                  <strong className="font-mono tabular-nums text-cyan-800 dark:text-cyan-300">
                    {item.laminaNetaMm.toFixed(1)} mm
                  </strong>
                </div>
                <div className="flex justify-between text-stone-600 dark:text-stone-400">
                  <span>Lluvia ef.:</span>
                  <strong className="font-mono tabular-nums text-sky-700 dark:text-sky-300">
                    {item.lluviaEfectivaMm.toFixed(1)} mm
                  </strong>
                </div>
                <div className="pt-1 mt-1 border-t border-stone-100 dark:border-stone-800 flex justify-between font-bold">
                  <span className="text-stone-700 dark:text-stone-200">Balance:</span>
                  <span className={`font-mono tabular-nums ${meta.text}`}>
                    {item.balanceMm > 0 ? '+' : ''}
                    {item.balanceMm.toFixed(1)} mm
                  </span>
                </div>
              </div>

              {/* Metadata turnos y reposición */}
              <div className="text-[10px] text-stone-500 dark:text-stone-400 space-y-0.5 mt-auto">
                <div className="flex justify-between gap-2">
                  <span>{item.turnosPeriodo.length} turnos ({item.volumenM3.toLocaleString('es-CL')} m³)</span>
                  <span className="font-semibold text-stone-600 dark:text-stone-300">
                    {formatDiasSinRiego(item.diasSinRiego)}
                  </span>
                </div>
                {item.estado === 'deficit' && item.deficitM3Estimado > 0 && (
                  <div className="font-bold text-rose-700 dark:text-rose-400 font-mono tabular-nums">
                    Faltante est.: ~{item.deficitM3Estimado.toLocaleString('es-CL')} m³
                  </div>
                )}
              </div>

              {canEdit && onRegarSector && (
                <button
                  type="button"
                  onClick={() => onRegarSector(item.sector.id)}
                  className={`w-full py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    item.estado === 'deficit'
                      ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                      : 'bg-white dark:bg-stone-900 hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-cyan-900 dark:text-cyan-200 border-cyan-200 dark:border-cyan-800'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{item.estado === 'deficit' ? 'Reponer riego' : 'Regar sector'}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Nota metodológica compacta */}
      <div className="px-4 py-2.5 bg-stone-50/70 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 text-[10px] text-stone-500 dark:text-stone-400">
        Lluvia automática desde Clima de hoy + eventualidades de lluvia del período (ajustable manualmente con pluviómetro arriba). Eficiencia por defecto: 85% (microaspersión) cuando el turno no especifica eficiencia.
      </div>
    </section>
  );
};
