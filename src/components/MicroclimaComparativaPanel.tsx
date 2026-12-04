import React, { useState } from 'react';
import {
  ComparativaZonaAnual,
  MicroclimaResumenAnual,
  ModoMapaMicroclima,
  ZonaMicroclimaEvaluada,
} from '../utils/microclimaMapa';
import { MicroclimaAnualZona } from '../types/campo';
import {
  ArrowUpDown,
  BarChart3,
  Droplets,
  Eye,
  EyeOff,
  Flame,
  MapPin,
  PenTool,
  Plus,
  SlidersHorizontal,
  ThermometerSun,
  X,
} from 'lucide-react';

interface MicroclimaToolbarProps {
  activa: boolean;
  onToggleActiva: () => void;
  modo: ModoMapaMicroclima;
  onChangeModo: (m: ModoMapaMicroclima) => void;
  anio: number;
  aniosDisponibles: number[];
  onChangeAnio: (yr: number) => void;
  anioComparar: number | null;
  onChangeAnioComparar: (yr: number | null) => void;
  canEdit?: boolean;
  onStartDemarcarZona: (tipo: 'zona_humeda' | 'zona_calurosa') => void;
  onOpenAgregarAnio: () => void;
}

export const MicroclimaToolbar: React.FC<MicroclimaToolbarProps> = ({
  activa,
  onToggleActiva,
  modo,
  onChangeModo,
  anio,
  aniosDisponibles,
  onChangeAnio,
  anioComparar,
  onChangeAnioComparar,
  canEdit = true,
  onStartDemarcarZona,
  onOpenAgregarAnio,
}) => {
  return (
    <div className="px-3.5 py-2.5 bg-stone-950 text-white border-t border-stone-800 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 text-xs">
      {/* Izquierda: Toggle Principal + Selector de Modo */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <button
          type="button"
          onClick={onToggleActiva}
          className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            activa
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-xs'
              : 'bg-stone-800 hover:bg-stone-700 text-stone-200 border-stone-700'
          }`}
          aria-pressed={activa}
        >
          {activa ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{activa ? 'Mapa Húmedo / Caluroso: Activo' : 'Activar Mapa Húmedo / Caluroso'}</span>
        </button>

        {activa && (
          <div className="inline-flex rounded-lg bg-stone-900 p-0.5 border border-stone-700">
            <button
              type="button"
              onClick={() => onChangeModo('humedad')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                modo === 'humedad'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <Droplets className="w-3.5 h-3.5" />
              <span>Zonas Húmedas</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeModo('calor')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                modo === 'calor'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Zonas Calurosas</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeModo('comparativa')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                modo === 'comparativa'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Dual Humedad vs Calor</span>
            </button>
          </div>
        )}
      </div>

      {/* Derecha: Año, Comparación y Trazado de Microzonas */}
      {activa && (
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 bg-stone-900 border border-stone-700 rounded-lg px-2 py-1">
            <span className="text-[11px] text-stone-400 font-semibold">Año:</span>
            <select
              value={anio}
              onChange={(e) => onChangeAnio(Number(e.target.value))}
              className="bg-transparent text-white font-mono font-bold text-xs focus:outline-none cursor-pointer"
            >
              {aniosDisponibles.map((yr) => (
                <option key={yr} value={yr} className="bg-stone-900 text-white">
                  {yr}
                </option>
              ))}
            </select>
            {canEdit && (
              <button
                type="button"
                onClick={onOpenAgregarAnio}
                title="Agregar o calibrar otro año"
                className="text-emerald-400 hover:text-emerald-300 p-0.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-stone-900 border border-stone-700 rounded-lg px-2 py-1">
            <span className="text-[11px] text-stone-400 font-semibold">Comparar vs:</span>
            <select
              value={anioComparar ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                onChangeAnioComparar(v ? Number(v) : null);
              }}
              className="bg-transparent text-white font-mono font-bold text-xs focus:outline-none cursor-pointer"
            >
              <option value="" className="bg-stone-900 text-stone-300">
                Sin comparar
              </option>
              {aniosDisponibles
                .filter((yr) => yr !== anio)
                .map((yr) => (
                  <option key={yr} value={yr} className="bg-stone-900 text-white">
                    {yr}
                  </option>
                ))}
            </select>
          </div>

          {canEdit && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onStartDemarcarZona('zona_humeda')}
                className="px-2.5 py-1.5 bg-sky-700 hover:bg-sky-600 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title="Trazar en el mapa una sub-zona húmeda, vega o apozamiento"
              >
                <PenTool className="w-3 h-3" />
                <span>Demarcar Zona Húmeda</span>
              </button>
              <button
                type="button"
                onClick={() => onStartDemarcarZona('zona_calurosa')}
                className="px-2.5 py-1.5 bg-orange-700 hover:bg-orange-600 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title="Trazar en el mapa una sub-zona calurosa o de alta insolación"
              >
                <PenTool className="w-3 h-3" />
                <span>Demarcar Zona Calurosa</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const MicroclimaMapLegendOverlay: React.FC<{
  modo: ModoMapaMicroclima;
  anio: number;
  anioComparar: number | null;
}> = ({ modo, anio, anioComparar }) => {
  const items =
    modo === 'humedad'
      ? [
          { color: '#1d4ed8', label: 'Muy Húmeda / Apozamiento (80-100)' },
          { color: '#0284c7', label: 'Húmeda (62-79)' },
          { color: '#10b981', label: 'Equilibrada (42-61)' },
          { color: '#d97706', label: 'Moderada-Seca (24-41)' },
          { color: '#b45309', label: 'Seca / Déficit (0-23)' },
        ]
      : modo === 'calor'
      ? [
          { color: '#dc2626', label: 'Muy Calurosa / Estrés (80-100)' },
          { color: '#ea580c', label: 'Calurosa (62-79)' },
          { color: '#eab308', label: 'Templada-Cálida (42-61)' },
          { color: '#10b981', label: 'Templada Óptima (24-41)' },
          { color: '#2563eb', label: 'Fresca / Bolsillo Frío (0-23)' },
        ]
      : [
          { color: '#7c3aed', label: 'Cálida + Húmeda (Alerta Psa/Botrytis)' },
          { color: '#dc2626', label: 'Calurosa + Seca (Estrés Hídrico)' },
          { color: '#0284c7', label: 'Fresca + Húmeda (Helada/Apozamiento)' },
          { color: '#059669', label: 'Equilibrada' },
        ];

  return (
    <div className="bg-stone-950/90 text-white px-3 py-2.5 rounded-xl border border-stone-700/80 shadow-lg backdrop-blur-xs text-[11px] max-w-[260px] pointer-events-auto">
      <div className="font-bold text-stone-100 mb-1.5 flex items-center justify-between gap-2">
        <span>
          {modo === 'humedad'
            ? 'Escala de Humedad'
            : modo === 'calor'
            ? 'Escala de Calor'
            : 'Cruce Humedad / Calor'}
        </span>
        <span className="font-mono text-emerald-400">
          {anio}
          {anioComparar ? ` vs ${anioComparar}` : ''}
        </span>
      </div>
      <div className="space-y-1">
        {items.map((item) => (
          <div key={item.label} className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-xs shrink-0 border border-white/40"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-stone-200 leading-tight">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface MicroclimaComparativaSectionProps {
  resumenBase: MicroclimaResumenAnual;
  resumenComparar: MicroclimaResumenAnual | null;
  comparativas: ComparativaZonaAnual[];
  modo: ModoMapaMicroclima;
  canEdit?: boolean;
  onCalibrarZona: (zona: ZonaMicroclimaEvaluada) => void;
  onVerZonaEnMapa: (zonaId: string, origen: 'cuartel' | 'zona_demarcada') => void;
}

export const MicroclimaComparativaSection: React.FC<MicroclimaComparativaSectionProps> = ({
  resumenBase,
  resumenComparar,
  comparativas,
  modo,
  canEdit = true,
  onCalibrarZona,
  onVerZonaEnMapa,
}) => {
  const [chartMetrica, setChartMetrica] = useState<'humedad' | 'calor'>(
    modo === 'calor' ? 'calor' : 'humedad'
  );

  const deltaPromHum =
    resumenComparar &&
    resumenBase.promedioHumedadPct !== null &&
    resumenComparar.promedioHumedadPct !== null
      ? Number((resumenBase.promedioHumedadPct - resumenComparar.promedioHumedadPct).toFixed(1))
      : null;

  const deltaPromTemp =
    resumenComparar &&
    resumenBase.promedioTempMaxC !== null &&
    resumenComparar.promedioTempMaxC !== null
      ? Number((resumenBase.promedioTempMaxC - resumenComparar.promedioTempMaxC).toFixed(1))
      : null;

  const deltaRiegoProm = resumenComparar
    ? Number((resumenBase.totalRiegoM3HaPromedio - resumenComparar.totalRiegoM3HaPromedio).toFixed(1))
    : null;

  const formatDelta = (val: number | null, suffix = ''): string => {
    if (val === null) return '—';
    if (val === 0) return `0${suffix}`;
    return `${val > 0 ? '+' : ''}${val}${suffix}`;
  };

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-5 space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-3.5">
        <div>
          <h2 className="font-bold text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>
              Comparativa Microclimática {resumenBase.anio}
              {resumenComparar ? ` vs ${resumenComparar.anio}` : ''}
            </span>
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {resumenBase.zonas.length} zonas analizadas · {resumenBase.zonasConDatos} con datos o calibración en {resumenBase.anio} · Cálculo automático desde riegos, heladas, eventualidades y registros manuales
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-stone-100 dark:bg-stone-800 p-1 border border-stone-200 dark:border-stone-700 self-start">
          <button
            type="button"
            onClick={() => setChartMetrica('humedad')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              chartMetrica === 'humedad'
                ? 'bg-white dark:bg-stone-900 text-sky-700 dark:text-sky-400 shadow-2xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            Comparar Humedad
          </button>
          <button
            type="button"
            onClick={() => setChartMetrica('calor')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              chartMetrica === 'calor'
                ? 'bg-white dark:bg-stone-900 text-orange-700 dark:text-orange-400 shadow-2xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            Comparar Calor
          </button>
        </div>
      </div>

      {/* 4 KPIs Principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800">
          <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Zona Más Húmeda ({resumenBase.anio})
          </div>
          <div className="mt-1 font-bold text-sm text-sky-800 dark:text-sky-300 truncate">
            {resumenBase.masHumeda ? `${resumenBase.masHumeda.codigo} · ${resumenBase.masHumeda.nombre}` : 'Sin datos'}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-stone-600 dark:text-stone-300">
            {resumenBase.masHumeda?.indiceHumedad !== null && resumenBase.masHumeda
              ? `Índice ${resumenBase.masHumeda.indiceHumedad}/100 · ${resumenBase.masHumeda.humedadEstimadaPct ?? '—'}%`
              : 'Agrega riegos o calibra'}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800">
          <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Zona Más Calurosa ({resumenBase.anio})
          </div>
          <div className="mt-1 font-bold text-sm text-orange-700 dark:text-orange-300 truncate">
            {resumenBase.masCalurosa ? `${resumenBase.masCalurosa.codigo} · ${resumenBase.masCalurosa.nombre}` : 'Sin datos'}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-stone-600 dark:text-stone-300">
            {resumenBase.masCalurosa?.indiceCalor !== null && resumenBase.masCalurosa
              ? `Índice ${resumenBase.masCalurosa.indiceCalor}/100 · ${
                  resumenBase.masCalurosa.tempMaxMediaC !== null
                    ? `${resumenBase.masCalurosa.tempMaxMediaC}°C máx`
                    : 'Sin T° máx'
                }`
              : 'Agrega registros térmicos'}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800">
          <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Promedio T° Máx &amp; Humedad
          </div>
          <div className="mt-1 font-bold font-mono tabular-nums text-sm text-stone-900 dark:text-stone-100">
            {resumenBase.promedioTempMaxC !== null ? `${resumenBase.promedioTempMaxC}°C` : '—'}
            <span className="mx-1.5 text-stone-400">/</span>
            {resumenBase.promedioHumedadPct !== null ? `${resumenBase.promedioHumedadPct}%` : '—'}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400">
            {resumenComparar
              ? `vs ${resumenComparar.anio}: ${formatDelta(deltaPromTemp, '°C')} · ${formatDelta(deltaPromHum, '%')}`
              : 'Selecciona año a comparar'}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800">
          <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Riego Promedio Cuarteles
          </div>
          <div className="mt-1 font-bold font-mono tabular-nums text-sm text-stone-900 dark:text-stone-100">
            {resumenBase.totalRiegoM3HaPromedio.toLocaleString('es-CL')} m³/ha
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400">
            {resumenComparar
              ? `vs ${resumenComparar.anio}: ${formatDelta(deltaRiegoProm, ' m³/ha')}`
              : `Año ${resumenBase.anio}`}
          </div>
        </div>
      </div>

      {/* Gráfico Comparativo Horizontal por Zona / Cuartel */}
      {comparativas.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400">
            <span className="font-semibold text-stone-800 dark:text-stone-200">
              Comparativa Visual por Cuartel y Zona Demarcada ({chartMetrica === 'humedad' ? 'Índice Humedad 0-100' : 'Índice Calor 0-100'})
            </span>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2.5 h-2.5 rounded-xs ${
                    chartMetrica === 'humedad' ? 'bg-sky-600' : 'bg-orange-600'
                  }`}
                />
                <span>Año {resumenBase.anio}</span>
              </span>
              {resumenComparar && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-stone-400 dark:bg-stone-600" />
                  <span>Año {resumenComparar.anio}</span>
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {comparativas.map((row) => {
              const valBase =
                chartMetrica === 'humedad' ? row.base.indiceHumedad : row.base.indiceCalor;
              const valComp = row.comparado
                ? chartMetrica === 'humedad'
                  ? row.comparado.indiceHumedad
                  : row.comparado.indiceCalor
                : null;
              const barColor =
                chartMetrica === 'humedad'
                  ? row.base.colorHumedadHex
                  : row.base.colorCalorHex;

              return (
                <div key={row.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <div className="col-span-4 sm:col-span-3 truncate">
                    <button
                      type="button"
                      onClick={() => onVerZonaEnMapa(row.id, row.origen)}
                      className="font-bold text-stone-800 dark:text-stone-200 hover:underline text-left truncate block w-full cursor-pointer"
                      title={row.nombre}
                    >
                      {row.codigo} · {row.nombre}
                    </button>
                    <span className="text-[11px] text-stone-400">
                      {row.superficieHa.toFixed(1)} ha
                      {row.origen === 'zona_demarcada' ? ' · Subzona' : ''}
                    </span>
                  </div>

                  <div className="col-span-6 sm:col-span-7 space-y-1">
                    <div className="h-3 bg-stone-100 dark:bg-stone-800 rounded-sm overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all duration-300"
                        style={{
                          width: `${valBase ?? 0}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                    {resumenComparar && (
                      <div className="h-2 bg-stone-100 dark:bg-stone-800 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-stone-400 dark:bg-stone-600 rounded-sm transition-all duration-300"
                          style={{ width: `${valComp ?? 0}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="col-span-2 text-right font-mono tabular-nums text-[11px]">
                    <div className="font-bold text-stone-900 dark:text-stone-100">
                      {valBase !== null ? `${valBase}/100` : '—'}
                    </div>
                    {resumenComparar && (
                      <div className="text-stone-500 dark:text-stone-400">
                        {valComp !== null ? `ant. ${valComp}` : 's/d'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabla Comparativa Completa */}
      <div className="overflow-x-auto border-t border-stone-200 dark:border-stone-800 pt-3">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 dark:border-stone-800 text-[11px] text-stone-500 dark:text-stone-400">
              <th className="py-2 pr-3 font-semibold">Zona / Cuartel</th>
              <th className="py-2 px-2 font-semibold text-right">Humedad {resumenBase.anio}</th>
              <th className="py-2 px-2 font-semibold text-right">Calor / T° Máx</th>
              <th className="py-2 px-2 font-semibold text-right">Riego m³/ha</th>
              {resumenComparar && (
                <th className="py-2 px-2 font-semibold text-right">
                  Var. vs {resumenComparar.anio}
                </th>
              )}
              <th className="py-2 px-2 font-semibold">Diagnóstico</th>
              <th className="py-2 pl-2 font-semibold text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
            {comparativas.map((row) => (
              <tr
                key={row.id}
                className="hover:bg-stone-50 dark:hover:bg-stone-800/40 transition-colors"
              >
                <td className="py-2.5 pr-3 align-top">
                  <div className="font-bold text-stone-900 dark:text-stone-100">
                    {row.codigo} · {row.nombre}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    {row.superficieHa.toFixed(1)} ha · {row.base.fuenteResumen}
                  </div>
                </td>

                <td className="py-2.5 px-2 text-right align-top font-mono tabular-nums">
                  <div className="font-bold text-stone-900 dark:text-stone-100">
                    {row.base.indiceHumedad !== null ? `${row.base.indiceHumedad}/100` : '—'}
                  </div>
                  <div className="text-[11px] text-sky-700 dark:text-sky-400">
                    {row.base.humedadEstimadaPct !== null ? `${row.base.humedadEstimadaPct}%` : 's/d'}
                    {row.base.rankHumedad ? ` · #${row.base.rankHumedad}` : ''}
                  </div>
                </td>

                <td className="py-2.5 px-2 text-right align-top font-mono tabular-nums">
                  <div className="font-bold text-stone-900 dark:text-stone-100">
                    {row.base.indiceCalor !== null ? `${row.base.indiceCalor}/100` : '—'}
                  </div>
                  <div className="text-[11px] text-orange-700 dark:text-orange-400">
                    {row.base.tempMaxMediaC !== null ? `${row.base.tempMaxMediaC}°C` : 's/d'}
                    {row.base.rankCalor ? ` · #${row.base.rankCalor}` : ''}
                  </div>
                </td>

                <td className="py-2.5 px-2 text-right align-top font-mono tabular-nums text-stone-800 dark:text-stone-200">
                  {row.base.origen === 'cuartel'
                    ? `${row.base.riegoM3Ha.toLocaleString('es-CL')}`
                    : '—'}
                </td>

                {resumenComparar && (
                  <td className="py-2.5 px-2 text-right align-top font-mono tabular-nums text-[11px]">
                    <div>
                      Hum: {formatDelta(row.deltaIndiceHumedad)} pts
                    </div>
                    <div>
                      Cal: {formatDelta(row.deltaIndiceCalor)} pts
                      {row.deltaTempMaxC !== null ? ` (${formatDelta(row.deltaTempMaxC, '°C')})` : ''}
                    </div>
                  </td>
                )}

                <td className="py-2.5 px-2 align-top max-w-[230px]">
                  <div className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: row.base.colorActivoHex }}
                    />
                    <span className="truncate">
                      {modo === 'humedad'
                        ? row.base.categoriaHumedad
                        : modo === 'calor'
                        ? row.base.categoriaCalor
                        : row.base.categoriaCombinada}
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2 mt-0.5">
                    {modo === 'calor'
                      ? row.base.razonesCalor[0]
                      : row.base.razonesHumedad[0]}
                  </div>
                </td>

                <td className="py-2.5 pl-2 text-right align-top whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onVerZonaEnMapa(row.id, row.origen)}
                      className="px-2 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md cursor-pointer"
                      title="Centrar en mapa"
                    >
                      <MapPin className="w-3.5 h-3.5 inline" />
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onCalibrarZona(row.base)}
                        className="px-2.5 py-1 text-[11px] font-bold bg-stone-100 dark:bg-stone-800 hover:bg-emerald-700 hover:text-white text-stone-800 dark:text-stone-200 rounded-md cursor-pointer transition-colors"
                      >
                        <SlidersHorizontal className="w-3 h-3 inline mr-1" />
                        Calibrar {resumenBase.anio}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface MicroclimaCalibracionModalProps {
  zona: ZonaMicroclimaEvaluada;
  anioInicial: number;
  onClose: () => void;
  onSave: (zonaId: string, origen: 'cuartel' | 'zona_demarcada', registro: MicroclimaAnualZona) => void;
}

export const MicroclimaCalibracionModal: React.FC<MicroclimaCalibracionModalProps> = ({
  zona,
  anioInicial,
  onClose,
  onSave,
}) => {
  const existing = zona.calibracionManual;
  const [anio, setAnio] = useState<string>(String(existing?.anio ?? anioInicial));
  const [humedadPct, setHumedadPct] = useState<string>(
    existing?.humedadPct !== undefined ? String(existing.humedadPct) : ''
  );
  const [tempMaxMediaC, setTempMaxMediaC] = useState<string>(
    existing?.tempMaxMediaC !== undefined ? String(existing.tempMaxMediaC) : ''
  );
  const [tempPromedioC, setTempPromedioC] = useState<string>(
    existing?.tempPromedioC !== undefined ? String(existing.tempPromedioC) : ''
  );
  const [tempMinMediaC, setTempMinMediaC] = useState<string>(
    existing?.tempMinMediaC !== undefined ? String(existing.tempMinMediaC) : ''
  );
  const [riesgoApozamiento, setRiesgoApozamiento] = useState<'bajo' | 'medio' | 'alto' | ''>(
    existing?.riesgoApozamiento || ''
  );
  const [riesgoEstresTermico, setRiesgoEstresTermico] = useState<'bajo' | 'medio' | 'alto' | ''>(
    existing?.riesgoEstresTermico || ''
  );
  const [notas, setNotas] = useState<string>(existing?.notas || '');

  const parseOptNum = (s: string): number | undefined => {
    const clean = s.trim().replace(',', '.');
    if (!clean) return undefined;
    const n = Number(clean);
    return Number.isFinite(n) ? n : undefined;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Math.round(Number(anio)) || anioInicial;
    onSave(zona.id, zona.origen, {
      anio: yr,
      humedadPct: parseOptNum(humedadPct),
      tempMaxMediaC: parseOptNum(tempMaxMediaC),
      tempPromedioC: parseOptNum(tempPromedioC),
      tempMinMediaC: parseOptNum(tempMinMediaC),
      riesgoApozamiento: riesgoApozamiento || undefined,
      riesgoEstresTermico: riesgoEstresTermico || undefined,
      notas: notas.trim() || undefined,
      fechaRegistro: new Date().toISOString().split('T')[0],
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/65 dark:bg-black/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-2xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden">
        <div className="bg-stone-950 text-white p-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm flex items-center gap-2">
              <ThermometerSun className="w-4 h-4 text-amber-400" />
              <span>Calibrar Microclima Anual: {zona.codigo} · {zona.nombre}</span>
            </h3>
            <p className="text-[11px] text-stone-300 mt-0.5">
              Registra o ajusta mediciones de humedad y temperatura para que la zona quede demarcada en ese año.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-stone-300 hover:text-white cursor-pointer p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                Año del Registro:
              </label>
              <input
                type="number"
                min={2000}
                max={2100}
                value={anio}
                onChange={(e) => setAnio(e.target.value)}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                Humedad Suelo / Ambiente (%):
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ej. 76"
                value={humedadPct}
                onChange={(e) => setHumedadPct(e.target.value)}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                T° Máx Media (°C):
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ej. 30.5"
                value={tempMaxMediaC}
                onChange={(e) => setTempMaxMediaC(e.target.value)}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                T° Promedio (°C):
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ej. 18.2"
                value={tempPromedioC}
                onChange={(e) => setTempPromedioC(e.target.value)}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                T° Mín Media (°C):
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ej. 4.8"
                value={tempMinMediaC}
                onChange={(e) => setTempMinMediaC(e.target.value)}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                Nivel de Humedad / Apozamiento:
              </label>
              <select
                value={riesgoApozamiento}
                onChange={(e) => setRiesgoApozamiento(e.target.value as 'bajo' | 'medio' | 'alto' | '')}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
              >
                <option value="">Automático desde datos</option>
                <option value="bajo">Bajo (Drenaje rápido)</option>
                <option value="medio">Medio (Humedad moderada)</option>
                <option value="alto">Alto (Zona muy húmeda / apozamiento)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                Nivel de Calor / Estrés Térmico:
              </label>
              <select
                value={riesgoEstresTermico}
                onChange={(e) => setRiesgoEstresTermico(e.target.value as 'bajo' | 'medio' | 'alto' | '')}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
              >
                <option value="">Automático desde datos</option>
                <option value="bajo">Bajo (Zona fresca)</option>
                <option value="medio">Medio (Templada-cálida)</option>
                <option value="alto">Alto (Zona muy calurosa / golpe de sol)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
              Observaciones de terreno para este año:
            </label>
            <textarea
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Sector bajo con vertiente activa en invierno, mayor incidencia Psa en primavera..."
              className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-stone-100 dark:border-stone-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl cursor-pointer shadow-xs"
            >
              Guardar Medición Anual
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
