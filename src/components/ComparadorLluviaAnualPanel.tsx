import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CloudRain,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ClimaCondiciones } from '../types/campo';
import {
  buildComparacionLluviaAnual,
  exportarLluviaAnualExcel,
  fetchDailyPrecipitationMultiYear,
  MESES_CORTOS_ES,
  MESES_LARGOS_ES,
  type ComparacionLluviaAnualResult,
  type LluviaFuenteMeta,
} from '../utils/lluviaAnualHistorica';

interface ComparadorLluviaAnualPanelProps {
  lat: number;
  lng: number;
  ubicacionNombre: string;
  clima: ClimaCondiciones;
  canEdit?: boolean;
  onUpdateClima?: (nextClima: ClimaCondiciones) => void;
  onSummaryLoaded?: (info: {
    currentYear: number;
    totalAnioMm: number;
    prevYear: number | null;
    prevYearMismaFechaMm: number | null;
    promedioMismaFechaMm: number;
  }) => void;
}

type ModoCorte = 'misma_fecha' | 'anio_completo';
type ModoGrafico = 'anual' | 'acumulada' | 'mensual';

const SERIES_COLORS = [
  '#0284c7', // sky-600 (Año principal)
  '#4f46e5', // indigo-600 (Año referencia)
  '#0d9488', // teal-600
  '#d97706', // amber-600
  '#64748b', // slate-500
  '#7c3aed', // violet-600
  '#db2777', // pink-600
  '#059669', // emerald-600
  '#78716c', // stone-500
];

export const ComparadorLluviaAnualPanel: React.FC<ComparadorLluviaAnualPanelProps> = ({
  lat,
  lng,
  ubicacionNombre,
  clima,
  canEdit = true,
  onUpdateClima,
  onSummaryLoaded,
}) => {
  const currentYear = new Date().getFullYear();
  const [startYear] = useState<number>(currentYear - 8);
  const [dailyByDate, setDailyByDate] = useState<Record<string, number> | null>(null);
  const [fuenteMeta, setFuenteMeta] = useState<LluviaFuenteMeta | null>(null);
  const [hoyChile, setHoyChile] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [endYear, setEndYear] = useState<number>(currentYear);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modoCorte, setModoCorte] = useState<ModoCorte>('misma_fecha');
  const [modoGrafico, setModoGrafico] = useState<ModoGrafico>('anual');
  const [anioPrincipal, setAnioPrincipal] = useState<number>(currentYear);
  const [anioReferencia, setAnioReferencia] = useState<number>(currentYear - 1);
  const [aniosActivos, setAniosActivos] = useState<number[]>(() =>
    Array.from({ length: 6 }, (_, i) => currentYear - i)
  );
  const [hoveredBarYear, setHoveredBarYear] = useState<number | null>(null);
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  // Modal calibración con pluviómetro local
  const [isCalModalOpen, setIsCalModalOpen] = useState(false);
  const [calYear, setCalYear] = useState<number>(currentYear);
  const [calMmInput, setCalMmInput] = useState<string>('');
  const [calCorteInput, setCalCorteInput] = useState<string>('');
  const [calNotaInput, setCalNotaInput] = useState<string>('');

  const loadHistoricalRain = async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchDailyPrecipitationMultiYear({
        lat,
        lng,
        startYear,
        forceRefresh,
      });
      if (Object.keys(res.dailyByDate).length === 0) {
        setErrorMsg('No se pudieron obtener registros históricos de lluvia para estas coordenadas.');
      }
      setDailyByDate(res.dailyByDate);
      setFuenteMeta(res.meta);
      setHoyChile(res.hoyChile);
      setEndYear(res.endYear);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error consultando precipitaciones históricas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistoricalRain(false);
  }, [lat, lng]);

  const comparacion = useMemo<ComparacionLluviaAnualResult | null>(() => {
    if (!dailyByDate) return null;
    return buildComparacionLluviaAnual({
      dailyByDate,
      lat,
      lng,
      hoyChile,
      startYear,
      endYear,
      calibracionPorAnio: clima.lluviaAnualManualPorAnio,
    });
  }, [dailyByDate, lat, lng, hoyChile, startYear, endYear, clima.lluviaAnualManualPorAnio]);

  useEffect(() => {
    if (!comparacion || !onSummaryLoaded) return;
    const actual = comparacion.resumenPorAnio.find((r) => r.anio === endYear);
    const prev = comparacion.resumenPorAnio.find((r) => r.anio === endYear - 1);
    if (actual) {
      onSummaryLoaded({
        currentYear: actual.anio,
        totalAnioMm: actual.totalAnioMm,
        prevYear: prev ? prev.anio : null,
        prevYearMismaFechaMm: prev ? prev.totalMismaFechaMm : null,
        promedioMismaFechaMm: comparacion.promedioHistoricoMismaFechaMm,
      });
    }
  }, [comparacion, endYear]);

  const fechaCorteTexto = useMemo(() => {
    const d = new Date(`${hoyChile}T12:00:00`);
    if (Number.isNaN(d.getTime())) return hoyChile;
    return `1 Ene – ${d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}`;
  }, [hoyChile]);

  const resumenPrincipal = useMemo(
    () => comparacion?.resumenPorAnio.find((r) => r.anio === anioPrincipal) || comparacion?.resumenPorAnio[0] || null,
    [comparacion, anioPrincipal]
  );

  const resumenReferencia = useMemo(
    () =>
      comparacion?.resumenPorAnio.find((r) => r.anio === anioReferencia) ||
      comparacion?.resumenPorAnio.find((r) => r.anio === anioPrincipal - 1) ||
      null,
    [comparacion, anioReferencia, anioPrincipal]
  );

  const aniosGrafico = useMemo(() => {
    if (!comparacion) return [];
    const activeSet = new Set(aniosActivos);
    activeSet.add(anioPrincipal);
    activeSet.add(anioReferencia);
    return comparacion.resumenPorAnio
      .filter((r) => activeSet.has(r.anio))
      .slice()
      .sort((a, b) => a.anio - b.anio);
  }, [comparacion, aniosActivos, anioPrincipal, anioReferencia]);

  const toggleAnioActivo = (yr: number) => {
    setAniosActivos((prev) => {
      if (prev.includes(yr)) {
        if (prev.length <= 2) return prev;
        return prev.filter((y) => y !== yr);
      }
      return [...prev, yr].sort((a, b) => b - a);
    });
  };

  const openCalibracionModal = (yr: number) => {
    const existing = clima.lluviaAnualManualPorAnio?.[String(yr)];
    const autoRow = comparacion?.resumenPorAnio.find((r) => r.anio === yr);
    setCalYear(yr);
    setCalMmInput(
      existing
        ? String(existing.totalMm)
        : autoRow
        ? String(autoRow.totalAnioMm)
        : ''
    );
    setCalCorteInput(
      existing?.fechaCorte ?? (yr === endYear ? hoyChile : '')
    );
    setCalNotaInput(existing?.nota || '');
    setIsCalModalOpen(true);
  };

  const handleSaveCalibracion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateClima) return;
    const val = parseFloat(calMmInput.replace(',', '.'));
    if (!Number.isFinite(val) || val < 0) return;
    const prevMap = { ...(clima.lluviaAnualManualPorAnio || {}) };
    prevMap[String(calYear)] = {
      totalMm: Number(val.toFixed(1)),
      ...(calCorteInput ? { fechaCorte: calCorteInput } : {}),
      ...(calNotaInput.trim() ? { nota: calNotaInput.trim() } : {}),
    };
    onUpdateClima({
      ...clima,
      lluviaAnualManualPorAnio: prevMap,
    });
    setIsCalModalOpen(false);
  };

  const handleRemoveCalibracion = (yr: number) => {
    if (!onUpdateClima || !clima.lluviaAnualManualPorAnio) return;
    const nextMap = { ...clima.lluviaAnualManualPorAnio };
    delete nextMap[String(yr)];
    onUpdateClima({
      ...clima,
      lluviaAnualManualPorAnio: Object.keys(nextMap).length > 0 ? nextMap : undefined,
    });
    setIsCalModalOpen(false);
  };

  const getMetricValue = (r: { totalAnioMm: number; totalMismaFechaMm: number }) =>
    modoCorte === 'misma_fecha' ? r.totalMismaFechaMm : r.totalAnioMm;

  const promedioRefMm = comparacion
    ? modoCorte === 'misma_fecha'
      ? comparacion.promedioHistoricoMismaFechaMm
      : comparacion.promedioHistoricoCompletoMm
    : 0;

  const principalMm = resumenPrincipal ? getMetricValue(resumenPrincipal) : 0;
  const refMm = resumenReferencia ? getMetricValue(resumenReferencia) : 0;
  const diffVsRefMm = Number((principalMm - refMm).toFixed(1));
  const diffVsRefPct = refMm > 0 ? Number((((principalMm - refMm) / refMm) * 100).toFixed(1)) : null;

  const diffVsPromMm = Number((principalMm - promedioRefMm).toFixed(1));
  const diffVsPromPct =
    promedioRefMm > 0 ? Number((((principalMm - promedioRefMm) / promedioRefMm) * 100).toFixed(1)) : null;

  return (
    <section
      id="comparador-lluvia-anual"
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden"
    >
      {/* Encabezado */}
      <div className="p-5 border-b border-stone-200 dark:border-stone-800 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5" />
            <span>Pluviometría Acumulada &amp; Comparativo Interanual</span>
          </div>
          <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100 tracking-tight">
            Precipitaciones Totales del Año y Comparación Histórica (mm)
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>{ubicacionNombre}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {lat.toFixed(4)}°, {lng.toFixed(4)}°
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {modoCorte === 'misma_fecha'
                ? `Comparación equitativa al corte (${fechaCorteTexto})`
                : 'Totales anuales completos (1 Ene – 31 Dic)'}
            </span>
          </p>
          {fuenteMeta && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-semibold text-stone-700 dark:text-stone-300">
                {fuenteMeta.modeloLabel}
              </span>
              {fuenteMeta.celdaLat !== null && fuenteMeta.celdaLng !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Celda {fuenteMeta.celdaLat.toFixed(4)}°, {fuenteMeta.celdaLng.toFixed(4)}°
                  </span>
                </>
              )}
              {fuenteMeta.distanciaKm !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">a {fuenteMeta.distanciaKm} km</span>
                </>
              )}
              {fuenteMeta.celdaElevacionM !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{fuenteMeta.celdaElevacionM} m s.n.m.</span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Switch A igual fecha vs Año completo */}
          <div className="inline-flex bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setModoCorte('misma_fecha')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                modoCorte === 'misma_fecha'
                  ? 'bg-sky-700 text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              A la fecha ({hoyChile.slice(5)})
            </button>
            <button
              type="button"
              onClick={() => setModoCorte('anio_completo')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                modoCorte === 'anio_completo'
                  ? 'bg-sky-700 text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              Año completo
            </button>
          </div>

          {canEdit && onUpdateClima && (
            <button
              type="button"
              onClick={() => openCalibracionModal(anioPrincipal)}
              className="px-3.5 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="Ingresar lectura real de tu pluviómetro o estación local para un año"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
              <span>Pluviómetro Local</span>
            </button>
          )}

          <button
            type="button"
            disabled={!comparacion || loading}
            onClick={() => {
              if (comparacion) exportarLluviaAnualExcel({ comparacion, ubicacionNombre });
            }}
            className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadHistoricalRain(true)}
            className="p-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-700 dark:text-stone-200 cursor-pointer disabled:opacity-50"
            title="Actualizar registros históricos de precipitaciones"
            aria-label="Actualizar lluvias históricas"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Estado de carga */}
      {loading && !comparacion && (
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-24 rounded-xl bg-stone-100 dark:bg-stone-800/70 animate-pulse border border-stone-200 dark:border-stone-800"
              />
            ))}
          </div>
          <div className="h-56 rounded-xl bg-stone-100 dark:bg-stone-800/70 animate-pulse border border-stone-200 dark:border-stone-800 flex items-center justify-center text-xs text-stone-500 dark:text-stone-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
            <span>Descargando serie histórica multi-anual de lluvias (mm)...</span>
          </div>
        </div>
      )}

      {/* Error */}
      {!loading && errorMsg && !comparacion && (
        <div className="p-6 text-center space-y-3">
          <p className="text-sm text-stone-600 dark:text-stone-400">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadHistoricalRain(true)}
            className="px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            Reintentar carga histórica
          </button>
        </div>
      )}

      {/* Contenido principal */}
      {comparacion && resumenPrincipal && (
        <div className="divide-y divide-stone-200 dark:divide-stone-800">
          {/* Tira de 4 KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-stone-200 dark:divide-stone-800 bg-stone-50/50 dark:bg-stone-900">
            <div className="p-4 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Lluvia Total {resumenPrincipal.anio}
                {resumenPrincipal.esAnioActual ? ' (acum.)' : ''}
              </div>
              <div className="text-2xl sm:text-3xl font-black text-sky-700 dark:text-sky-400 font-mono tabular-nums">
                {principalMm.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
                <span className="text-sm font-bold text-stone-500 dark:text-stone-400">mm</span>
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                {modoCorte === 'misma_fecha'
                  ? resumenPrincipal.diasConLluviaMismaFecha
                  : resumenPrincipal.diasConLluvia}{' '}
                días c/ lluvia (≥1 mm)
                {resumenPrincipal.fuente === 'estacion_calibrada' ? ' · Pluviómetro' : ''}
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Vs. Año {resumenReferencia?.anio ?? anioPrincipal - 1} ({refMm.toLocaleString('es-CL', { maximumFractionDigits: 1 })} mm)
              </div>
              <div
                className={`text-2xl sm:text-3xl font-black font-mono tabular-nums ${
                  diffVsRefMm > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : diffVsRefMm < 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-stone-800 dark:text-stone-200'
                }`}
              >
                {diffVsRefMm > 0 ? '+' : ''}
                {diffVsRefMm.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
                <span className="text-sm font-bold">mm</span>
              </div>
              <div className="text-[11px] text-stone-600 dark:text-stone-400">
                {diffVsRefPct !== null ? (
                  <>
                    <strong className="font-mono tabular-nums">
                      {diffVsRefPct > 0 ? '+' : ''}
                      {diffVsRefPct}%
                    </strong>{' '}
                    · {diffVsRefMm >= 0 ? 'Año más lluvioso' : 'Año más seco'}
                  </>
                ) : (
                  'Sin referencia previa'
                )}
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Vs. Promedio Histórico ({promedioRefMm.toLocaleString('es-CL', { maximumFractionDigits: 0 })} mm)
              </div>
              <div
                className={`text-2xl sm:text-3xl font-black font-mono tabular-nums ${
                  diffVsPromMm >= 0
                    ? 'text-sky-700 dark:text-sky-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {diffVsPromMm > 0 ? '+' : ''}
                {diffVsPromMm.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
                <span className="text-sm font-bold">mm</span>
              </div>
              <div className="text-[11px] text-stone-600 dark:text-stone-400">
                {diffVsPromPct !== null ? (
                  <>
                    <strong className="font-mono tabular-nums">
                      {diffVsPromPct > 0 ? '+' : ''}
                      {diffVsPromPct}%
                    </strong>{' '}
                    · {diffVsPromMm >= 0 ? 'Sobre la media' : 'Bajo la media (déficit)'}
                  </>
                ) : (
                  'Calculando promedio'
                )}
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Mes Pico &amp; Máxima 24h ({resumenPrincipal.anio})
              </div>
              <div className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                {MESES_CORTOS_ES[resumenPrincipal.mesMasLluviosoIdx]}:{' '}
                {resumenPrincipal.mesMasLluviosoMm.toLocaleString('es-CL', { maximumFractionDigits: 1 })} mm
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                Máx 24h: {resumenPrincipal.diaMaxMm.toLocaleString('es-CL', { maximumFractionDigits: 1 })} mm
                {resumenPrincipal.diaMaxFecha ? ` (${resumenPrincipal.diaMaxFecha})` : ''}
              </div>
            </div>
          </div>

          {/* Controles de Comparación y Gráficos */}
          <div className="p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Selectores Año Principal vs Año Comparado */}
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="lluvia-anio-principal" className="font-bold text-stone-600 dark:text-stone-300">
                    Año evaluado:
                  </label>
                  <select
                    id="lluvia-anio-principal"
                    value={anioPrincipal}
                    onChange={(e) => setAnioPrincipal(Number(e.target.value))}
                    className="px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-stone-900 dark:text-stone-100"
                  >
                    {comparacion.aniosDisponibles.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <label htmlFor="lluvia-anio-referencia" className="font-bold text-stone-600 dark:text-stone-300">
                    Comparar contra:
                  </label>
                  <select
                    id="lluvia-anio-referencia"
                    value={anioReferencia}
                    onChange={(e) => setAnioReferencia(Number(e.target.value))}
                    className="px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-stone-900 dark:text-stone-100"
                  >
                    {comparacion.aniosDisponibles.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Tipo de Gráfico */}
              <div className="inline-flex bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold self-start">
                <button
                  type="button"
                  onClick={() => setModoGrafico('anual')}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    modoGrafico === 'anual'
                      ? 'bg-white dark:bg-stone-900 text-sky-700 dark:text-sky-400 shadow-2xs'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Total por Año</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModoGrafico('acumulada')}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    modoGrafico === 'acumulada'
                      ? 'bg-white dark:bg-stone-900 text-sky-700 dark:text-sky-400 shadow-2xs'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Curva Acumulada</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModoGrafico('mensual')}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    modoGrafico === 'mensual'
                      ? 'bg-white dark:bg-stone-900 text-sky-700 dark:text-sky-400 shadow-2xs'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                  }`}
                >
                  <CloudRain className="w-3.5 h-3.5" />
                  <span>Mes a Mes</span>
                </button>
              </div>
            </div>

            {/* Selector multi-año visible */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mr-1">
                Años en gráfico:
              </span>
              {comparacion.aniosDisponibles.map((yr) => {
                const isSelected = aniosActivos.includes(yr) || yr === anioPrincipal || yr === anioReferencia;
                const isLocked = yr === anioPrincipal || yr === anioReferencia;
                return (
                  <button
                    key={yr}
                    type="button"
                    disabled={isLocked}
                    onClick={() => toggleAnioActivo(yr)}
                    className={`px-2.5 py-1 rounded-lg font-mono font-bold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? yr === anioPrincipal
                          ? 'bg-sky-700 text-white'
                          : yr === anioReferencia
                          ? 'bg-indigo-600 text-white'
                          : 'bg-stone-800 dark:bg-stone-700 text-white cursor-pointer'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700 cursor-pointer'
                    } ${isLocked ? 'opacity-95 cursor-default' : ''}`}
                    title={isLocked ? 'Año seleccionado como principal o referencia' : 'Activar/ocultar año'}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>

            {/* Gráfico 1: Barras Comparativo Anual */}
            {modoGrafico === 'anual' && (() => {
              const W = 820;
              const H = 260;
              const padL = 56;
              const padR = 24;
              const padT = 26;
              const padB = 38;
              const chartW = W - padL - padR;
              const chartH = H - padT - padB;

              const vals = aniosGrafico.map((r) => Math.max(getMetricValue(r), r.totalAnioMm));
              const maxY = Math.max(100, ...vals, promedioRefMm) * 1.12;
              const stepSlot = chartW / Math.max(1, aniosGrafico.length);
              const barW = Math.min(54, Math.max(22, stepSlot * 0.56));
              const yFor = (v: number) => padT + chartH - (v / maxY) * chartH;
              const avgY = yFor(promedioRefMm);

              const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxY * f));
              const hoveredItem = aniosGrafico.find((r) => r.anio === hoveredBarYear) || null;

              return (
                <div className="relative pt-2">
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-64 select-none overflow-visible"
                    role="img"
                    aria-label="Comparativo anual de precipitaciones en milímetros"
                  >
                    {/* Grid horizontal */}
                    {ticks.map((t) => {
                      const y = yFor(t);
                      return (
                        <g key={t}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={W - padR}
                            y2={y}
                            className="stroke-stone-200 dark:stroke-stone-800"
                            strokeWidth={1}
                          />
                          <text
                            x={padL - 8}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-stone-400 text-[11px] font-mono"
                          >
                            {t}
                          </text>
                        </g>
                      );
                    })}

                    {/* Línea Promedio Histórico */}
                    {promedioRefMm > 0 && (
                      <g>
                        <line
                          x1={padL}
                          y1={avgY}
                          x2={W - padR}
                          y2={avgY}
                          stroke="#d97706"
                          strokeWidth={1.75}
                          strokeDasharray="6 4"
                        />
                        <text
                          x={W - padR}
                          y={avgY - 6}
                          textAnchor="end"
                          className="fill-amber-700 dark:fill-amber-400 text-[10px] font-bold font-mono"
                        >
                          Promedio {promedioRefMm.toLocaleString('es-CL', { maximumFractionDigits: 0 })} mm
                        </text>
                      </g>
                    )}

                    {/* Barras por año */}
                    {aniosGrafico.map((r, idx) => {
                      const val = getMetricValue(r);
                      const fullVal = r.totalAnioMm;
                      const cx = padL + stepSlot * idx + stepSlot / 2;
                      const x = cx - barW / 2;
                      const y = yFor(val);
                      const h = Math.max(2, padT + chartH - y);
                      const fullY = yFor(fullVal);
                      const fullH = Math.max(2, padT + chartH - fullY);

                      const isPrincipal = r.anio === anioPrincipal;
                      const isRef = r.anio === anioReferencia;
                      const barFill = isPrincipal
                        ? '#0284c7'
                        : isRef
                        ? '#4f46e5'
                        : '#94a3b8';

                      return (
                        <g
                          key={r.anio}
                          onMouseEnter={() => setHoveredBarYear(r.anio)}
                          onMouseLeave={() => setHoveredBarYear(null)}
                          className="cursor-pointer"
                        >
                          {/* Sombra del total anual completo cuando se visualiza "A la fecha" */}
                          {modoCorte === 'misma_fecha' && fullVal > val + 1 && (
                            <rect
                              x={x}
                              y={fullY}
                              width={barW}
                              height={fullH}
                              rx={6}
                              className="fill-stone-200/70 dark:fill-stone-800/80 stroke-stone-300 dark:stroke-stone-700"
                              strokeDasharray="3 3"
                              strokeWidth={1}
                            />
                          )}

                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={h}
                            rx={6}
                            fill={barFill}
                            opacity={hoveredBarYear && hoveredBarYear !== r.anio ? 0.65 : 1}
                          />

                          <text
                            x={cx}
                            y={Math.max(14, y - 6)}
                            textAnchor="middle"
                            className={`text-[11px] font-mono font-bold ${
                              isPrincipal
                                ? 'fill-sky-700 dark:fill-sky-400'
                                : 'fill-stone-700 dark:fill-stone-300'
                            }`}
                          >
                            {val.toLocaleString('es-CL', { maximumFractionDigits: 0 })}
                          </text>

                          <text
                            x={cx}
                            y={H - 14}
                            textAnchor="middle"
                            className={`text-[12px] font-mono font-bold ${
                              isPrincipal
                                ? 'fill-sky-700 dark:fill-sky-300'
                                : isRef
                                ? 'fill-indigo-600 dark:fill-indigo-400'
                                : 'fill-stone-600 dark:fill-stone-400'
                            }`}
                          >
                            {r.anio}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  {/* Tooltip flotante */}
                  {hoveredItem && (
                    <div className="mt-2 px-3 py-2 rounded-xl bg-stone-900 dark:bg-stone-800 text-white text-xs flex flex-wrap items-center justify-between gap-3">
                      <div className="font-bold font-mono">
                        Año {hoveredItem.anio}{' '}
                        {hoveredItem.esAnioActual ? '(en curso)' : ''}
                      </div>
                      <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[11px]">
                        <span>
                          A la fecha: <strong>{hoveredItem.totalMismaFechaMm.toFixed(1)} mm</strong>
                        </span>
                        <span>
                          Año completo: <strong>{hoveredItem.totalAnioMm.toFixed(1)} mm</strong>
                        </span>
                        <span>Días lluvia: {hoveredItem.diasConLluvia}</span>
                        <span>Máx 24h: {hoveredItem.diaMaxMm.toFixed(1)} mm</span>
                      </div>
                    </div>
                  )}

                  {modoCorte === 'misma_fecha' && (
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-xs bg-sky-600 inline-block" /> Año evaluado ({anioPrincipal})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" /> Año comparado ({anioReferencia})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-xs border border-dashed border-stone-400 bg-stone-200 dark:bg-stone-800 inline-block" /> Total anual completo (resto del año)
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Gráfico 2: Curva Acumulada Enero -> Diciembre */}
            {modoGrafico === 'acumulada' && (() => {
              const W = 820;
              const H = 260;
              const padL = 56;
              const padR = 28;
              const padT = 20;
              const padB = 34;
              const chartW = W - padL - padR;
              const chartH = H - padT - padB;
              const currentMonthIdx = parseInt(hoyChile.slice(5, 7), 10) - 1;

              const maxY = Math.max(
                100,
                ...aniosGrafico.flatMap((r) => r.acumuladoMesesMm)
              ) * 1.1;

              const xForMonth = (m: number) => padL + (m / 11) * chartW;
              const yFor = (v: number) => padT + chartH - (v / maxY) * chartH;
              const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxY * f));

              return (
                <div className="space-y-3 pt-2">
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-64 select-none overflow-visible"
                    role="img"
                    aria-label="Curva acumulada mensual de lluvia comparada entre años"
                  >
                    {ticks.map((t) => {
                      const y = yFor(t);
                      return (
                        <g key={t}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={W - padR}
                            y2={y}
                            className="stroke-stone-200 dark:stroke-stone-800"
                            strokeWidth={1}
                          />
                          <text
                            x={padL - 8}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-stone-400 text-[11px] font-mono"
                          >
                            {t}
                          </text>
                        </g>
                      );
                    })}

                    {MESES_CORTOS_ES.map((mLabel, mIdx) => {
                      const x = xForMonth(mIdx);
                      return (
                        <g key={mLabel}>
                          <line
                            x1={x}
                            y1={padT}
                            x2={x}
                            y2={padT + chartH}
                            className={
                              hoveredMonthIdx === mIdx
                                ? 'stroke-sky-400/70'
                                : 'stroke-stone-100 dark:stroke-stone-800/60'
                            }
                            strokeWidth={hoveredMonthIdx === mIdx ? 1.5 : 1}
                          />
                          <text
                            x={x}
                            y={H - 10}
                            textAnchor="middle"
                            className="fill-stone-500 dark:fill-stone-400 text-[11px] font-mono"
                          >
                            {mLabel}
                          </text>
                        </g>
                      );
                    })}

                    {/* Líneas por año */}
                    {aniosGrafico.map((r, sIdx) => {
                      const color =
                        r.anio === anioPrincipal
                          ? SERIES_COLORS[0]
                          : r.anio === anioReferencia
                          ? SERIES_COLORS[1]
                          : SERIES_COLORS[(sIdx + 2) % SERIES_COLORS.length];
                      const maxMonth = r.esAnioActual ? currentMonthIdx : 11;
                      const pts = r.acumuladoMesesMm
                        .slice(0, maxMonth + 1)
                        .map((v, m) => `${xForMonth(m)},${yFor(v)}`)
                        .join(' ');
                      const lastX = xForMonth(maxMonth);
                      const lastY = yFor(r.acumuladoMesesMm[maxMonth] || 0);

                      return (
                        <g key={r.anio}>
                          <polyline
                            fill="none"
                            stroke={color}
                            strokeWidth={r.anio === anioPrincipal ? 3 : r.anio === anioReferencia ? 2.5 : 1.75}
                            strokeDasharray={
                              r.anio !== anioPrincipal && r.anio !== anioReferencia ? '4 3' : undefined
                            }
                            points={pts}
                          />
                          <circle cx={lastX} cy={lastY} r={r.anio === anioPrincipal ? 4.5 : 3.5} fill={color} />
                        </g>
                      );
                    })}

                    {/* Zonas invisibles para hover mensual */}
                    {MESES_CORTOS_ES.map((_, mIdx) => {
                      const slotW = chartW / 11;
                      const x = xForMonth(mIdx) - slotW / 2;
                      return (
                        <rect
                          key={`hover-${mIdx}`}
                          x={Math.max(padL, x)}
                          y={padT}
                          width={slotW}
                          height={chartH}
                          fill="transparent"
                          className="cursor-crosshair"
                          onMouseEnter={() => setHoveredMonthIdx(mIdx)}
                          onMouseLeave={() => setHoveredMonthIdx(null)}
                        />
                      );
                    })}
                  </svg>

                  {/* Leyenda + Detalle mensual al pasar el mouse */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      {aniosGrafico.map((r, sIdx) => {
                        const color =
                          r.anio === anioPrincipal
                            ? SERIES_COLORS[0]
                            : r.anio === anioReferencia
                            ? SERIES_COLORS[1]
                            : SERIES_COLORS[(sIdx + 2) % SERIES_COLORS.length];
                        const valShow =
                          hoveredMonthIdx !== null
                            ? r.acumuladoMesesMm[hoveredMonthIdx]
                            : getMetricValue(r);
                        return (
                          <div key={r.anio} className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                            <span
                              className="w-3 h-1.5 rounded-full inline-block"
                              style={{ backgroundColor: color }}
                            />
                            <strong className="text-stone-900 dark:text-stone-100">{r.anio}:</strong>
                            <span className="text-stone-600 dark:text-stone-300 tabular-nums">
                              {valShow.toLocaleString('es-CL', { maximumFractionDigits: 1 })} mm
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    {hoveredMonthIdx !== null && (
                      <div className="text-[11px] font-bold text-sky-700 dark:text-sky-400">
                        Acumulado hasta {MESES_LARGOS_ES[hoveredMonthIdx]}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Gráfico 3: Comparativo Mes a Mes (Año Evaluado vs Referencia vs Promedio) */}
            {modoGrafico === 'mensual' && (() => {
              const W = 820;
              const H = 260;
              const padL = 56;
              const padR = 24;
              const padT = 22;
              const padB = 36;
              const chartW = W - padL - padR;
              const chartH = H - padT - padB;

              const refSeries = resumenReferencia?.totalMesesMm || new Array(12).fill(0);
              const mainSeries = resumenPrincipal.totalMesesMm;
              const avgSeries = comparacion.promedioMensualMm;

              const maxY = Math.max(40, ...mainSeries, ...refSeries, ...avgSeries) * 1.12;
              const yFor = (v: number) => padT + chartH - (v / maxY) * chartH;
              const slotW = chartW / 12;
              const subBarW = Math.min(20, slotW * 0.34);
              const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxY * f));

              const avgLinePts = avgSeries
                .map((v, m) => `${padL + slotW * m + slotW / 2},${yFor(v)}`)
                .join(' ');

              return (
                <div className="space-y-3 pt-2">
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-64 select-none overflow-visible"
                    role="img"
                    aria-label="Comparación mensual de lluvias entre dos años y promedio histórico"
                  >
                    {ticks.map((t) => {
                      const y = yFor(t);
                      return (
                        <g key={t}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={W - padR}
                            y2={y}
                            className="stroke-stone-200 dark:stroke-stone-800"
                            strokeWidth={1}
                          />
                          <text
                            x={padL - 8}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-stone-400 text-[11px] font-mono"
                          >
                            {t}
                          </text>
                        </g>
                      );
                    })}

                    {MESES_CORTOS_ES.map((mLabel, mIdx) => {
                      const cx = padL + slotW * mIdx + slotW / 2;
                      const vMain = mainSeries[mIdx] || 0;
                      const vRef = refSeries[mIdx] || 0;
                      const yMain = yFor(vMain);
                      const yRef = yFor(vRef);
                      const hMain = Math.max(1, padT + chartH - yMain);
                      const hRef = Math.max(1, padT + chartH - yRef);

                      return (
                        <g
                          key={mLabel}
                          onMouseEnter={() => setHoveredMonthIdx(mIdx)}
                          onMouseLeave={() => setHoveredMonthIdx(null)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={cx - subBarW - 2}
                            y={yMain}
                            width={subBarW}
                            height={hMain}
                            rx={4}
                            fill="#0284c7"
                          />
                          <rect
                            x={cx + 2}
                            y={yRef}
                            width={subBarW}
                            height={hRef}
                            rx={4}
                            fill="#6366f1"
                            opacity={0.85}
                          />
                          <text
                            x={cx}
                            y={H - 12}
                            textAnchor="middle"
                            className="fill-stone-600 dark:fill-stone-400 text-[11px] font-mono font-bold"
                          >
                            {mLabel}
                          </text>
                        </g>
                      );
                    })}

                    {/* Línea Promedio Histórico Mensual */}
                    <polyline
                      fill="none"
                      stroke="#d97706"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      points={avgLinePts}
                    />
                  </svg>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-stone-400">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-xs bg-sky-600 inline-block" /> {resumenPrincipal.anio}
                      </span>
                      {resumenReferencia && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-xs bg-indigo-500 inline-block" /> {resumenReferencia.anio}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 border-t-2 border-dashed border-amber-600 inline-block" /> Promedio histórico
                      </span>
                    </div>

                    {hoveredMonthIdx !== null && (
                      <div className="font-mono font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                        {MESES_LARGOS_ES[hoveredMonthIdx]}: {mainSeries[hoveredMonthIdx]?.toFixed(1)} mm vs{' '}
                        {refSeries[hoveredMonthIdx]?.toFixed(1)} mm (Prom. {avgSeries[hoveredMonthIdx]?.toFixed(1)} mm)
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Tabla Resumen Interanual */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 dark:bg-stone-800/70 text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 border-b border-stone-200 dark:border-stone-800">
                  <th className="py-2.5 px-4">Año</th>
                  <th className="py-2.5 px-4 text-right">Acum. a igual fecha ({hoyChile.slice(5)})</th>
                  <th className="py-2.5 px-4 text-right">Total Año Completo</th>
                  <th className="py-2.5 px-4 text-right">Dif. vs Promedio</th>
                  <th className="py-2.5 px-4 text-right">Días ≥1 mm</th>
                  <th className="py-2.5 px-4">Mes Más Lluvioso</th>
                  <th className="py-2.5 px-4 text-right">Máx. 24h</th>
                  <th className="py-2.5 px-4 text-right">Origen / Ajuste</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {comparacion.resumenPorAnio.map((r) => {
                  const val = getMetricValue(r);
                  const dif = Number((val - promedioRefMm).toFixed(1));
                  const isMain = r.anio === anioPrincipal;
                  const isRef = r.anio === anioReferencia;
                  return (
                    <tr
                      key={r.anio}
                      className={`transition-colors ${
                        isMain
                          ? 'bg-sky-50/70 dark:bg-sky-950/30 font-semibold'
                          : isRef
                          ? 'bg-indigo-50/50 dark:bg-indigo-950/20'
                          : 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono font-bold text-stone-900 dark:text-stone-100">
                        {r.anio}
                        {r.esAnioActual ? ' (Actual)' : ''}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-stone-800 dark:text-stone-200">
                        {r.totalMismaFechaMm.toLocaleString('es-CL', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}{' '}
                        mm
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100">
                        {r.totalAnioMm.toLocaleString('es-CL', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}{' '}
                        mm
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                          dif >= 0 ? 'text-sky-700 dark:text-sky-400' : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {dif > 0 ? '+' : ''}
                        {dif.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mm
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-stone-700 dark:text-stone-300">
                        {modoCorte === 'misma_fecha' ? r.diasConLluviaMismaFecha : r.diasConLluvia}
                      </td>
                      <td className="py-2.5 px-4 text-stone-700 dark:text-stone-300 font-mono tabular-nums">
                        {MESES_CORTOS_ES[r.mesMasLluviosoIdx]} ({r.mesMasLluviosoMm.toFixed(1)} mm)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-stone-700 dark:text-stone-300">
                        {r.diaMaxMm.toFixed(1)} mm
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {canEdit && onUpdateClima ? (
                          <button
                            type="button"
                            onClick={() => openCalibracionModal(r.anio)}
                            className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            {r.fuente === 'estacion_calibrada' ? 'Pluviómetro (Editar)' : 'Satélite (Calibrar)'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-stone-500">
                            {r.fuente === 'estacion_calibrada' ? 'Pluviómetro local' : 'Satélite'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Calibración con Pluviómetro Local */}
      {isCalModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div className="flex items-center gap-2">
                <CloudRain className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                  Calibrar Lluvia con Pluviómetro Local
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCalModalOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
                aria-label="Cerrar calibración"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCalibracion} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Año a calibrar:
                </label>
                <select
                  value={calYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setCalYear(y);
                    const ex = clima.lluviaAnualManualPorAnio?.[String(y)];
                    const row = comparacion?.resumenPorAnio.find((r) => r.anio === y);
                    setCalMmInput(ex ? String(ex.totalMm) : row ? String(row.totalAnioMm) : '');
                    setCalCorteInput(ex?.fechaCorte ?? (y === endYear ? hoyChile : ''));
                    setCalNotaInput(ex?.nota || '');
                  }}
                  className="w-full p-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl font-mono font-bold text-stone-900 dark:text-stone-100"
                >
                  {(comparacion?.aniosDisponibles || [currentYear]).map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Lluvia total medida en pluviómetro / estación (mm):
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  required
                  value={calMmInput}
                  onChange={(e) => setCalMmInput(e.target.value)}
                  placeholder="Ej. 1145.5"
                  className="w-full p-2.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl font-mono font-bold text-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Fecha de corte de la lectura (opcional):
                </label>
                <input
                  type="date"
                  value={calCorteInput}
                  onChange={(e) => setCalCorteInput(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl font-mono text-stone-900 dark:text-stone-100"
                />
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                  Si ingresas una fecha de corte (ej. ayer), los días posteriores seguirán sumándose automáticamente desde la estación satelital sobre esta base.
                </p>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Nota / Fuente (opcional):
                </label>
                <input
                  type="text"
                  value={calNotaInput}
                  onChange={(e) => setCalNotaInput(e.target.value)}
                  placeholder="Ej. Pluviómetro Bodega / Estación Davis"
                  className="w-full p-2.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                {clima.lluviaAnualManualPorAnio?.[String(calYear)] ? (
                  <button
                    type="button"
                    onClick={() => handleRemoveCalibracion(calYear)}
                    className="px-3 py-2 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl font-bold cursor-pointer"
                  >
                    Restaurar dato satelital
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCalModalOpen(false)}
                    className="px-3.5 py-2 bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 rounded-xl font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-xl font-bold cursor-pointer"
                  >
                    Guardar Lectura
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
