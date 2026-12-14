import React, { useEffect, useState } from 'react';
import { ClimaCondiciones } from '../types/campo';
import {
  evaluarVentanaPulverizacionDetallada,
  fetchVentanaPulverizacionHoraria,
  type HoraVentanaPulverizacion,
} from '../utils/pulverizacionHelper';
import { CloudRain, Clock, ThermometerSun, Wind } from 'lucide-react';

interface VentanaPulverizacionPanelProps {
  clima?: Partial<ClimaCondiciones> | null;
  lat?: number;
  lng?: number;
  horasPreloaded?: HoraVentanaPulverizacion[];
  variant?: 'full' | 'compact';
}

export const VentanaPulverizacionPanel: React.FC<VentanaPulverizacionPanelProps> = ({
  clima,
  lat,
  lng,
  horasPreloaded,
  variant = 'full',
}) => {
  const [horasHorarias, setHorasHorarias] = useState<HoraVentanaPulverizacion[]>(
    horasPreloaded || []
  );
  const [isLoadingHoras, setIsLoadingHoras] = useState(false);

  useEffect(() => {
    if (horasPreloaded && horasPreloaded.length > 0) {
      setHorasHorarias(horasPreloaded);
      return;
    }
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return;
    }
    let active = true;
    const controller = new AbortController();
    setIsLoadingHoras(true);
    void fetchVentanaPulverizacionHoraria(lat, lng, controller.signal).then((res) => {
      if (active) {
        if (res.length > 0) setHorasHorarias(res);
        setIsLoadingHoras(false);
      }
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [lat, lng, horasPreloaded]);

  const detalle = evaluarVentanaPulverizacionDetallada(clima, horasHorarias);
  const { actual, lavado, horasProximas, mejorVentanaProxima } = detalle;

  const lavadoToneClass =
    lavado.riesgoLavado === 'Lavado Probable'
      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
      : lavado.riesgoLavado === 'Precaucion'
      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
      : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200';

  if (variant === 'compact') {
    return (
      <div className={`p-3 rounded-xl border space-y-2.5 ${actual.cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`font-black text-xs flex items-center gap-1.5 ${actual.textClass}`}>
            <Wind className="w-4 h-4 shrink-0" />
            <span>{actual.titulo}</span>
          </span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${actual.badgeClass}`}>
            {actual.estado}
          </span>
        </div>

        <p className="text-[11px] text-stone-700 dark:text-stone-300 leading-snug">
          {actual.resumen} — {actual.recomendacion}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {actual.factores.map((f) => (
            <div
              key={f.parametro}
              className="bg-white/90 dark:bg-stone-900/90 px-2 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 text-[10px]"
            >
              <div className="text-stone-500 dark:text-stone-400 font-bold uppercase truncate">
                {f.parametro}
              </div>
              <div className="font-mono font-black text-stone-900 dark:text-stone-100 tabular-nums">
                {f.valorTexto}
              </div>
            </div>
          ))}
        </div>

        <div className={`p-2 rounded-lg border text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 ${lavadoToneClass}`}>
          <div className="flex items-center gap-1.5 font-semibold">
            <CloudRain className="w-3.5 h-3.5 shrink-0" />
            <span>
              <strong>Lavado 6–12 h: {lavado.riesgoLavado}</strong> · {lavado.lluvia6hMm.toFixed(1)} mm (6h) /{' '}
              {lavado.lluvia12hMm.toFixed(1)} mm (12h) · máx. {lavado.probMax12h}%
            </span>
          </div>
          {mejorVentanaProxima && (
            <span className="font-mono font-bold text-[10px] shrink-0">
              Próx. ventana {mejorVentanaProxima.estado === 'Optima' ? 'óptima' : 'viable'}:{' '}
              {mejorVentanaProxima.inicioHora}–{mejorVentanaProxima.finHora} ({mejorVentanaProxima.duracionHoras}h)
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`p-5 rounded-2xl border shadow-2xs space-y-4 ${actual.cardClass}`}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
            <Wind className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Ventana Óptima de Pulverización, Delta-T &amp; Riesgo de Lavado SAG</span>
          </div>
          <h3 className={`text-base font-black ${actual.textClass}`}>{actual.titulo}</h3>
          <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
            {actual.resumen} — {actual.recomendacion}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-center shrink-0">
          <div className="px-3 py-1 rounded-lg bg-white/90 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-mono font-black text-stone-900 dark:text-stone-100 tabular-nums">
            Delta-T: {actual.deltaT.toFixed(1)}°C
          </div>
          <span className={`px-3 py-1 rounded-lg text-xs font-black uppercase ${actual.badgeClass}`}>
            {actual.estado}
          </span>
        </div>
      </div>

      {/* 5 factores instantáneos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {actual.factores.map((f) => (
          <div
            key={f.parametro}
            className="p-3 bg-white/90 dark:bg-stone-900/90 rounded-xl border border-stone-200 dark:border-stone-800 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400">
                {f.parametro}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                  f.estado === 'No Apta'
                    ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                    : f.estado === 'Precaucion'
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                    : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {f.estado}
              </span>
            </div>
            <div className="text-sm font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums">
              {f.valorTexto}
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-snug">{f.detalle}</p>
          </div>
        ))}
      </div>

      {/* Riesgo de Lavado 6h / 12h + Mejor Ventana Próxima */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className={`p-3.5 rounded-xl border space-y-1.5 ${lavadoToneClass}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5">
              <CloudRain className="w-4 h-4 shrink-0" />
              Riesgo de Lavado por Lluvia (6 h y 12 h)
            </span>
            <span className="font-mono text-[11px] font-black uppercase">{lavado.riesgoLavado}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
            <div className="p-2 rounded-lg bg-white/75 dark:bg-stone-900/75 border border-stone-200/70 dark:border-stone-800">
              <div className="text-[10px] font-sans font-bold uppercase text-stone-500 dark:text-stone-400">
                Próx. 6 horas
              </div>
              <div className="font-black text-stone-900 dark:text-stone-100">
                {lavado.lluvia6hMm.toFixed(1)} mm · máx. {lavado.probMax6h}%
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/75 dark:bg-stone-900/75 border border-stone-200/70 dark:border-stone-800">
              <div className="text-[10px] font-sans font-bold uppercase text-stone-500 dark:text-stone-400">
                Próx. 12 horas
              </div>
              <div className="font-black text-stone-900 dark:text-stone-100">
                {lavado.lluvia12hMm.toFixed(1)} mm · máx. {lavado.probMax12h}%
              </div>
            </div>
          </div>
          <p className="text-[11px] leading-snug">{lavado.detalle}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-white/90 dark:bg-stone-900/90 border border-stone-200 dark:border-stone-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              Mejor Ventana Programada (24 h)
            </span>
            <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400 flex items-center gap-1">
              <ThermometerSun className="w-3 h-3" />
              Meta Delta-T: 2–8°C
            </span>
          </div>

          {mejorVentanaProxima ? (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black text-emerald-950 dark:text-emerald-100 font-mono tabular-nums">
                  {mejorVentanaProxima.inicioHora} – {mejorVentanaProxima.finHora} hrs ({mejorVentanaProxima.duracionHoras}{' '}
                  {mejorVentanaProxima.duracionHoras === 1 ? 'hora' : 'horas'})
                </div>
                <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                  {mejorVentanaProxima.estado === 'Optima'
                    ? 'Tramo continuo óptimo por viento <= 10 km/h, Delta-T 2–8°C y sin lluvia.'
                    : 'Tramo continuo viable con precaución (sin lluvia ni viento bloqueante).'}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-800 text-white text-[10px] font-black uppercase shrink-0">
                {mejorVentanaProxima.estado}
              </span>
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 text-[11px] text-stone-600 dark:text-stone-400">
              {isLoadingHoras
                ? 'Calculando ventana horaria para las próximas 24 horas...'
                : 'Sin tramo continuo favorable en las próximas horas; revisar pronóstico diario o esperar calma vespertina.'}
            </div>
          )}

          {/* Tira horaria compacta próximas 14 horas */}
          {horasProximas.length > 0 && (
            <div className="overflow-x-auto pt-1">
              <div className="flex items-stretch gap-1.5 min-w-max">
                {horasProximas.map((h) => {
                  const slotCls =
                    h.estado === 'Optima'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                      : h.estado === 'Precaucion'
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200';
                  return (
                    <div
                      key={h.timeIso}
                      title={`${h.horaLabel}: ${h.motivoPrincipal} · Viento ${h.vientoKmH} km/h · Delta-T ${h.deltaT}°C · Lluvia ${h.lluviaMm} mm (${h.probLluvia}%)`}
                      className={`px-2 py-1.5 rounded-lg border text-center min-w-[58px] font-mono tabular-nums ${slotCls}`}
                    >
                      <div className="text-[10px] font-black">{h.horaLabel}</div>
                      <div className="text-[10px] font-bold">ΔT {h.deltaT}°</div>
                      <div className="text-[9px]">{h.vientoKmH}k/h</div>
                      <div className="text-[9px] opacity-85">
                        {h.lluviaMm > 0 ? `${h.lluviaMm}mm` : `${h.probLluvia}%ll`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
