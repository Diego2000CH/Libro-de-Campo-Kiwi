import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Table2,
} from 'lucide-react';
import type { CondicionHorasFrio, RegistroTermicoHuerto } from '../types/campo';
import { addDaysISO, getChileTodayISO } from '../utils/autoTermicaHuerto';
import {
  exportarTelemetriaExcel,
  fetchTelemetriaHistoricaClima,
  type TelemetriaHistoricaResult,
} from '../utils/telemetriaHistoricaClima';

interface TablaTelemetriaClimaticaPanelProps {
  lat: number;
  lng: number;
  ubicacionNombre: string;
  horasFrio?: Partial<CondicionHorasFrio>;
  registrosTermicos?: RegistroTermicoHuerto[];
  kcOverride?: number;
  defaultModo?: 'horario' | 'diario';
  defaultPreset?: 'ayer' | 'hoy' | '3d' | '7d' | '14d' | '30d';
  focusDateRequest?: { date: string; ts: number } | null;
  titulo?: string;
  subtitulo?: string;
}

export const TablaTelemetriaClimaticaPanel: React.FC<TablaTelemetriaClimaticaPanelProps> = ({
  lat,
  lng,
  ubicacionNombre,
  horasFrio,
  registrosTermicos = [],
  kcOverride,
  defaultModo = 'horario',
  defaultPreset = '3d',
  focusDateRequest,
  titulo = 'Tabla Histórica & Horaria de Estación Climática',
  subtitulo = 'Consulta días anteriores al día actual con detalle hora a hora o resumen diario: temperatura, humedad, lluvia acumulada, ETo/ETc, viento, radiación solar, horas frío y grados día.',
}) => {
  const hoyChile = getChileTodayISO();

  const resolvePresetRange = (preset: 'ayer' | 'hoy' | '3d' | '7d' | '14d' | '30d') => {
    if (preset === 'ayer') {
      const ayer = addDaysISO(hoyChile, -1);
      return { start: ayer, end: ayer };
    }
    if (preset === 'hoy') {
      return { start: hoyChile, end: hoyChile };
    }
    if (preset === '3d') {
      return { start: addDaysISO(hoyChile, -2), end: hoyChile };
    }
    if (preset === '7d') {
      return { start: addDaysISO(hoyChile, -6), end: hoyChile };
    }
    if (preset === '14d') {
      return { start: addDaysISO(hoyChile, -13), end: hoyChile };
    }
    return { start: addDaysISO(hoyChile, -29), end: hoyChile };
  };

  const initialRange = resolvePresetRange(defaultPreset);
  const [startDate, setStartDate] = useState<string>(initialRange.start);
  const [endDate, setEndDate] = useState<string>(initialRange.end);
  const [modo, setModo] = useState<'horario' | 'diario'>(defaultModo);
  const [ordenDesc, setOrdenDesc] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<TelemetriaHistoricaResult | null>(null);
  const [visibleLimit, setVisibleLimit] = useState<number>(120);

  const loadData = async (sDate: string, eDate: string) => {
    if (!sDate || !eDate) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const cleanStart = sDate <= eDate ? sDate : eDate;
      const cleanEnd = eDate >= sDate ? eDate : sDate;
      const res = await fetchTelemetriaHistoricaClima({
        lat,
        lng,
        startDate: cleanStart,
        endDate: cleanEnd,
        horasFrio,
        registrosTermicos,
        kcOverride,
      });
      setData(res);
      setVisibleLimit(120);
      if (res.horas.length === 0 && res.dias.length === 0) {
        setErrorMsg('No se encontraron registros meteorológicos para el rango de fechas seleccionado.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo cargar la telemetría histórica.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(startDate, endDate);
  }, [lat, lng, startDate, endDate, kcOverride, horasFrio?.modeloCalculo, horasFrio?.tempBaseGddC, horasFrio?.tempTechoGddC]);

  useEffect(() => {
    if (focusDateRequest?.date) {
      setStartDate(focusDateRequest.date);
      setEndDate(focusDateRequest.date);
      setModo('horario');
    }
  }, [focusDateRequest?.ts]);

  const handleApplyPreset = (preset: 'ayer' | 'hoy' | '3d' | '7d' | '14d' | '30d') => {
    const r = resolvePresetRange(preset);
    setStartDate(r.start);
    setEndDate(r.end);
    if (preset === '14d' || preset === '30d') {
      setModo('diario');
    } else if (preset === 'ayer' || preset === 'hoy') {
      setModo('horario');
    }
  };

  const handleShiftDay = (delta: number) => {
    if (startDate === endDate) {
      const next = addDaysISO(startDate, delta);
      if (next > addDaysISO(hoyChile, 7)) return;
      setStartDate(next);
      setEndDate(next);
    } else {
      const nextStart = addDaysISO(startDate, delta);
      const nextEnd = addDaysISO(endDate, delta);
      if (nextEnd > addDaysISO(hoyChile, 7)) return;
      setStartDate(nextStart);
      setEndDate(nextEnd);
    }
  };

  const filasHorarias = useMemo(() => {
    if (!data) return [];
    const list = ordenDesc ? [...data.horas].reverse() : data.horas;
    return list;
  }, [data, ordenDesc]);

  const filasDiarias = useMemo(() => {
    if (!data) return [];
    const list = ordenDesc ? [...data.dias].reverse() : data.dias;
    return list;
  }, [data, ordenDesc]);

  const activeRowsCount = modo === 'horario' ? filasHorarias.length : filasDiarias.length;
  const visibleHorarias = filasHorarias.slice(0, visibleLimit);
  const visibleDiarias = filasDiarias.slice(0, visibleLimit);

  const isPresetActive = (preset: 'ayer' | 'hoy' | '3d' | '7d' | '14d' | '30d') => {
    const r = resolvePresetRange(preset);
    return startDate === r.start && endDate === r.end;
  };

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs overflow-hidden">
      {/* Header & Controles */}
      <div className="p-5 border-b border-stone-200 dark:border-stone-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 mb-0.5">
              <Table2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>Telemetría Histórica &amp; Registro de Estación</span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100 tracking-tight">
              {titulo}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {subtitulo}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Switch Horario / Diario */}
            <div className="inline-flex bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => setModo('horario')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                  modo === 'horario'
                    ? 'bg-blue-800 text-white shadow-2xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Hora a Hora</span>
              </button>
              <button
                type="button"
                onClick={() => setModo('diario')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors ${
                  modo === 'diario'
                    ? 'bg-blue-800 text-white shadow-2xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Resumen Diario</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!data || activeRowsCount === 0}
              onClick={() => {
                if (data) {
                  exportarTelemetriaExcel({ data, modo, ubicacionNombre });
                }
              }}
              className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
              title="Descargar tabla completa en formato Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Exportar a Excel</span>
            </button>
          </div>
        </div>

        {/* Barra de Días Anteriores y Fechas Personalizadas */}
        <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
          {/* Accesos rápidos a días anteriores */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mr-1">
              Días anteriores:
            </span>
            {(
              [
                { id: 'ayer', label: 'Ayer' },
                { id: 'hoy', label: 'Hoy' },
                { id: '3d', label: 'Últimos 3 días' },
                { id: '7d', label: 'Últimos 7 días' },
                { id: '14d', label: 'Últimos 14 días' },
                { id: '30d', label: 'Últimos 30 días' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPreset(p.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  isPresetActive(p.id)
                    ? 'bg-blue-800 text-white border-blue-800 shadow-2xs'
                    : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Selector Desde / Hasta + Navegación día por día */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 overflow-hidden">
              <button
                type="button"
                onClick={() => handleShiftDay(-1)}
                className="px-2 py-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer border-r border-stone-200 dark:border-stone-700 flex items-center gap-0.5 text-[11px] font-bold"
                title="Retroceder 1 día"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Día ant.</span>
              </button>
              <button
                type="button"
                onClick={() => handleShiftDay(1)}
                disabled={endDate >= addDaysISO(hoyChile, 7)}
                className="px-2 py-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 text-stone-700 dark:text-stone-300 cursor-pointer flex items-center gap-0.5 text-[11px] font-bold"
                title="Avanzar 1 día"
              >
                <span>Día sig.</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400">Desde:</label>
              <input
                type="date"
                value={startDate}
                max={addDaysISO(hoyChile, 7)}
                onChange={(e) => {
                  if (e.target.value) setStartDate(e.target.value);
                }}
                className="px-2 py-1 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs text-stone-900 dark:text-stone-100"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400">Hasta:</label>
              <input
                type="date"
                value={endDate}
                max={addDaysISO(hoyChile, 7)}
                onChange={(e) => {
                  if (e.target.value) setEndDate(e.target.value);
                }}
                className="px-2 py-1 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs text-stone-900 dark:text-stone-100"
              />
            </div>

            <button
              type="button"
              onClick={() => setOrdenDesc((v) => !v)}
              className="px-2.5 py-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-[11px] font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              title="Alternar orden cronológico"
            >
              {ordenDesc ? 'Reciente ↓' : 'Cronológico ↑'}
            </button>

            <button
              type="button"
              onClick={() => void loadData(startDate, endDate)}
              disabled={loading}
              className="px-2.5 py-1.5 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg text-[11px] font-bold text-blue-800 dark:text-blue-200 hover:bg-blue-100 cursor-pointer flex items-center gap-1 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Recargar</span>
            </button>
          </div>
        </div>

        {/* Resumen Rápido del Rango Consultado */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800">
              <div className="text-[10px] font-bold uppercase text-stone-400">Temp Mín / Máx</div>
              <div className="font-mono font-black text-stone-900 dark:text-stone-100">
                {data.resumen.tempMinAbsC ?? '—'}° / {data.resumen.tempMaxAbsC ?? '—'}°C
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800">
              <div className="text-[10px] font-bold uppercase text-stone-400">HR Promedio</div>
              <div className="font-mono font-black text-blue-800 dark:text-blue-300">
                {data.resumen.hrPromPct ?? '—'}%
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800">
              <div className="text-[10px] font-bold uppercase text-stone-400">Lluvia Acum.</div>
              <div className="font-mono font-black text-indigo-800 dark:text-indigo-300">
                {data.resumen.lluviaTotalMm.toFixed(2)} mm
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800">
              <div className="text-[10px] font-bold uppercase text-stone-400">ETo / ETc Rango</div>
              <div className="font-mono font-black text-emerald-800 dark:text-emerald-300">
                {data.resumen.etoTotalMm.toFixed(1)} / {data.resumen.etcTotalMm.toFixed(1)} mm
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800">
              <div className="text-[10px] font-bold uppercase text-stone-400">Rad. Solar Máx</div>
              <div className="font-mono font-black text-orange-700 dark:text-orange-300">
                {data.resumen.radiacionMaxWm2 ?? '—'} W/m²
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70">
              <div className="text-[10px] font-bold uppercase text-blue-700 dark:text-blue-300">
                Horas Frío Rango
              </div>
              <div className="font-mono font-black text-blue-900 dark:text-blue-200">
                {data.resumen.horasFrioTotalRango.toFixed(1)} h
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70">
              <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                Grados Día Rango
              </div>
              <div className="font-mono font-black text-amber-900 dark:text-amber-200">
                {data.resumen.gradosDiaTotalRango.toFixed(1)} °D
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Estado de carga / error */}
      {loading && (
        <div className="p-6 flex items-center justify-center gap-2 text-xs font-bold text-blue-800 dark:text-blue-300">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Descargando registros meteorológicos históricos ({startDate} al {endDate})...</span>
        </div>
      )}

      {errorMsg && !loading && (
        <div className="p-4 text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800">
          {errorMsg}
        </div>
      )}

      {/* Tabla estilo DropControl completa (Vista Horaria o Vista Diaria) */}
      {!loading && data && activeRowsCount > 0 && (
        <>
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead className="sticky top-0 z-20 bg-sky-800 text-white font-bold">
                <tr>
                  <th className="sticky left-0 z-30 bg-sky-900 px-3 py-2.5 whitespace-nowrap border-r border-sky-700">
                    {modo === 'horario' ? 'Fecha / Hora' : 'Fecha'}
                  </th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">
                    {modo === 'horario' ? 'Temp' : 'Temp Media'}
                  </th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">Temp Mín</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">Temp Máx</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">Humedad Rel.</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">HR Mín</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">HR Máx</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">Lluvia</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">
                    {modo === 'horario' ? 'Lluvia Acum. Día' : 'Lluvia Acum.'}
                  </th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">ETo</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">ETo Acum.</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right bg-emerald-900/70">ETc</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right bg-emerald-900/70">ETc Acum.</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">Vel. Viento Prom.</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-center">Dir. Viento</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right">Rad. Solar</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right bg-blue-950/60">Horas Frío</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right bg-amber-900/60">Grados Día</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right bg-amber-900/60">
                    Grados Día Acum.
                  </th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-right bg-blue-950/60">
                    Horas Frío Acum.
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800 font-mono tabular-nums">
                {modo === 'horario'
                  ? visibleHorarias.map((h) => (
                      <tr
                        key={h.isoDateTime}
                        className="odd:bg-white even:bg-sky-50/40 dark:odd:bg-stone-900 dark:even:bg-stone-800/40 hover:bg-sky-100/60 dark:hover:bg-stone-800 transition-colors"
                      >
                        <td
                          className="sticky left-0 z-10 bg-stone-100 dark:bg-stone-800 px-3 py-2 font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap border-r border-stone-200 dark:border-stone-700"
                          title={h.isoDateTime}
                        >
                          <span className="text-stone-400 font-normal mr-1">{h.fecha.slice(5)}</span>
                          <span>{h.hora.slice(0, 2)}h</span>
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-900 dark:text-stone-100 font-semibold">
                          {h.tempC.toFixed(2)} °C
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-blue-700 dark:text-blue-300">
                          {h.tempMinC.toFixed(2)} °C
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-amber-700 dark:text-amber-300">
                          {h.tempMaxC.toFixed(2)} °C
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-800 dark:text-stone-200">
                          {h.humedadPct.toFixed(1)} %
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-600 dark:text-stone-400">
                          {h.humedadMinPct.toFixed(1)} %
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-600 dark:text-stone-400">
                          {h.humedadMaxPct.toFixed(1)} %
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-indigo-800 dark:text-indigo-300">
                          {h.lluviaMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap font-bold text-indigo-900 dark:text-indigo-200">
                          {h.lluviaAcumDiaMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-800 dark:text-stone-200">
                          {h.etoMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap font-bold text-stone-900 dark:text-stone-100">
                          {h.etoAcumDiaMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-emerald-800 dark:text-emerald-300">
                          {h.etcMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap font-bold text-emerald-900 dark:text-emerald-200">
                          {h.etcAcumDiaMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-800 dark:text-stone-200">
                          {h.vientoKmH.toFixed(2)} km/h
                        </td>
                        <td className="px-2.5 py-2 text-center whitespace-nowrap font-bold text-stone-700 dark:text-stone-300">
                          {h.vientoDirCardinal}
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-orange-800 dark:text-orange-300">
                          {h.radiacionSolarWm2.toFixed(2)} W/m²
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-blue-800 dark:text-blue-300 font-bold">
                          {h.horasFrioHora.toFixed(2)} h
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-amber-800 dark:text-amber-300 font-bold">
                          {h.gradosDiaHora.toFixed(2)} °D
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-amber-900 dark:text-amber-200 font-black">
                          {h.gradosDiaAcumTemporada.toFixed(2)} °D
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-blue-900 dark:text-blue-200 font-black">
                          {h.horasFrioAcumTemporada.toFixed(2)} h
                        </td>
                      </tr>
                    ))
                  : visibleDiarias.map((d) => (
                      <tr
                        key={d.fecha}
                        onClick={() => {
                          setStartDate(d.fecha);
                          setEndDate(d.fecha);
                          setModo('horario');
                        }}
                        title="Haz clic para ver el detalle hora a hora de este día"
                        className="odd:bg-white even:bg-sky-50/40 dark:odd:bg-stone-900 dark:even:bg-stone-800/40 hover:bg-sky-100/70 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                      >
                        <td className="sticky left-0 z-10 bg-stone-100 dark:bg-stone-800 px-3 py-2 font-bold text-blue-900 dark:text-blue-200 whitespace-nowrap border-r border-stone-200 dark:border-stone-700 underline decoration-dotted">
                          {d.fecha}
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-900 dark:text-stone-100 font-semibold">
                          {d.tempMediaC.toFixed(2)} °C
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-blue-700 dark:text-blue-300">
                          {d.tempMinC.toFixed(2)} °C
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-amber-700 dark:text-amber-300">
                          {d.tempMaxC.toFixed(2)} °C
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-800 dark:text-stone-200">
                          {d.humedadMediaPct.toFixed(1)} %
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-600 dark:text-stone-400">
                          {d.humedadMinPct.toFixed(1)} %
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-600 dark:text-stone-400">
                          {d.humedadMaxPct.toFixed(1)} %
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-indigo-800 dark:text-indigo-300">
                          {d.lluviaDiaMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap font-bold text-indigo-900 dark:text-indigo-200">
                          {d.lluviaAcumRangoMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-800 dark:text-stone-200">
                          {d.etoDiaMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap font-bold text-stone-900 dark:text-stone-100">
                          {d.etoAcumRangoMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-emerald-800 dark:text-emerald-300">
                          {d.etcDiaMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap font-bold text-emerald-900 dark:text-emerald-200">
                          {d.etcAcumRangoMm.toFixed(2)} mm
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-stone-800 dark:text-stone-200">
                          {d.vientoPromKmH.toFixed(2)} km/h
                        </td>
                        <td className="px-2.5 py-2 text-center whitespace-nowrap font-bold text-stone-700 dark:text-stone-300">
                          {d.vientoDirPredominante}
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-orange-800 dark:text-orange-300">
                          {d.radiacionMediaWm2.toFixed(2)} W/m²
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-blue-800 dark:text-blue-300 font-bold">
                          {d.horasFrioDia.toFixed(2)} h
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-amber-800 dark:text-amber-300 font-bold">
                          {d.gradosDiaDia.toFixed(2)} °D
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-amber-900 dark:text-amber-200 font-black">
                          {d.gradosDiaAcumTemporada.toFixed(2)} °D
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap text-blue-900 dark:text-blue-200 font-black">
                          {d.horasFrioAcumTemporada.toFixed(2)} h
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 bg-stone-50 dark:bg-stone-800/60 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
            <span>
              {modo === 'diario'
                ? `Mostrando ${visibleDiarias.length} de ${activeRowsCount} días · Haz clic en cualquier fecha para ver su detalle hora a hora.`
                : `Mostrando ${visibleHorarias.length} de ${activeRowsCount} registros horarios · Modelo Frío: ${data.modeloHF} · Base GDD: ${data.tempBaseGddC}°C.`}
            </span>
            {activeRowsCount > visibleLimit && (
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 240)}
                className="px-3 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-bold hover:bg-stone-100 cursor-pointer"
              >
                Cargar más filas ({activeRowsCount - visibleLimit} restantes)
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
