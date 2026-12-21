import React, { useState, useRef } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  X,
  CheckCircle2,
  AlertTriangle,
  Map as MapIcon,
  Download,
} from 'lucide-react';
import { Parcela, SectorRiego } from '../types/campo';
import {
  PLANO_RIEGO_NOTAS,
  PLANO_RIEGO_REAL_URL,
  PLANO_RIEGO_TOTAL_HA,
  SECTORES_RIEGO_PLANO_REAL,
  coincideConPlanoReal,
  mergeSectoresConPlanoReal,
} from '../utils/sectoresPlanoReal';

interface PlanoRiegoRealPanelProps {
  variant?: 'embedded' | 'card';
  sectoresActuales: SectorRiego[];
  parcelas: Parcela[];
  canEdit?: boolean;
  onApplySectores: (next: SectorRiego[]) => void;
  onOpenGoogleMap?: () => void;
}

const getCuartelesDeSector = (parcelas: Parcela[], sectorId: number | string) =>
  parcelas.filter(
    (p) =>
      (Array.isArray(p.sectoresRiego) &&
        p.sectoresRiego.some((s) => String(s) === String(sectorId))) ||
      String(p.sectorRiegoNumero) === String(sectorId)
  );

const ZoomablePlanoImage: React.FC<{
  className?: string;
  initialZoom?: number;
}> = ({ className = 'h-[520px]', initialZoom = 1 }) => {
  const [zoom, setZoom] = useState(initialZoom);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; ox: number; oy: number }>({
    active: false,
    startX: 0,
    startY: 0,
    ox: 0,
    oy: 0,
  });

  const handleZoomIn = () => setZoom((z) => Math.min(4, Number((z + 0.35).toFixed(2))));
  const handleZoomOut = () =>
    setZoom((z) => {
      const next = Math.max(1, Number((z - 0.35).toFixed(2)));
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setOffset({
      x: dragRef.current.ox + (e.clientX - dragRef.current.startX),
      y: dragRef.current.oy + (e.clientY - dragRef.current.startY),
    });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  return (
    <div className={`relative w-full overflow-hidden bg-white select-none ${className}`}>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey || zoom > 1) {
            e.preventDefault();
            if (e.deltaY < 0) handleZoomIn();
            else handleZoomOut();
          }
        }}
        className={`w-full h-full flex items-center justify-center touch-none ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
        }`}
        onDoubleClick={() => (zoom > 1 ? handleReset() : setZoom(2))}
      >
        <img
          src={PLANO_RIEGO_REAL_URL}
          alt="Plano real de riego microaspersión Fundo La Cabaña (4 sectores, 13.95 ha)"
          draggable={false}
          className="max-w-full max-h-full object-contain transition-transform duration-150 ease-out"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
          }}
        />
      </div>

      {/* Controles flotantes de zoom */}
      <div className="absolute top-3 right-3 flex items-center gap-1 bg-stone-900/85 backdrop-blur-xs text-white p-1 rounded-xl border border-stone-700 shadow-lg z-10">
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={zoom <= 1}
          title="Alejar"
          aria-label="Alejar plano"
          className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="px-1.5 text-[11px] font-mono tabular-nums font-bold min-w-[44px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={handleZoomIn}
          disabled={zoom >= 4}
          title="Acercar"
          aria-label="Acercar plano"
          className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          title="Restablecer vista"
          aria-label="Restablecer vista del plano"
          className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer border-l border-stone-700 ml-0.5 pl-2"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {zoom > 1 && (
        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-stone-900/75 text-white text-[10px] font-medium pointer-events-none">
          Arrastra para mover · Doble clic para restablecer
        </div>
      )}
    </div>
  );
};

export const PlanoRiegoRealPanel: React.FC<PlanoRiegoRealPanelProps> = ({
  variant = 'card',
  sectoresActuales,
  parcelas,
  canEdit = true,
  onApplySectores,
  onOpenGoogleMap,
}) => {
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [justApplied, setJustApplied] = useState(false);

  const yaSincronizado = coincideConPlanoReal(sectoresActuales);

  const handleRequestApply = () => {
    const tieneSectoresPropios = sectoresActuales.length > 0 && !yaSincronizado;
    if (tieneSectoresPropios) {
      setConfirmOverwrite(true);
      return;
    }
    const next = mergeSectoresConPlanoReal(sectoresActuales);
    onApplySectores(next);
    setJustApplied(true);
    setTimeout(() => setJustApplied(false), 3500);
  };

  const handleConfirmApply = () => {
    const next = mergeSectoresConPlanoReal(sectoresActuales);
    onApplySectores(next);
    setConfirmOverwrite(false);
    setJustApplied(true);
    setTimeout(() => setJustApplied(false), 3500);
  };

  const renderFullscreenModal = () => {
    if (!isFullscreenOpen) return null;
    return (
      <div
        className="fixed inset-0 z-50 bg-stone-950/90 backdrop-blur-xs flex flex-col p-3 sm:p-5 gap-3"
        role="dialog"
        aria-modal="true"
        aria-label={PLANO_RIEGO_NOTAS.titulo}
      >
        <div className="flex items-center justify-between gap-3 text-white">
          <div className="min-w-0">
            <h3 className="font-black text-sm sm:text-base truncate">
              {PLANO_RIEGO_NOTAS.titulo}
            </h3>
            <p className="text-[11px] text-stone-300 truncate">
              {PLANO_RIEGO_NOTAS.sistema} · Total: {PLANO_RIEGO_TOTAL_HA.toFixed(2)} ha · 4 sectores
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={PLANO_RIEGO_REAL_URL}
              download="Plano_Riego_Fundo_La_Cabana.jpeg"
              className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Descargar</span>
            </a>
            <button
              type="button"
              onClick={() => setIsFullscreenOpen(false)}
              className="p-2 rounded-lg bg-stone-800 hover:bg-rose-700 border border-stone-600 cursor-pointer"
              aria-label="Cerrar plano"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 rounded-2xl overflow-hidden border border-stone-700 bg-white">
          <ZoomablePlanoImage className="w-full h-full" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-200 bg-stone-900/90 border border-stone-700 rounded-xl px-3 py-2">
          <div className="flex flex-wrap items-center gap-3">
            {SECTORES_RIEGO_PLANO_REAL.map((sec) => (
              <span key={sec.id} className="inline-flex items-center gap-1.5 font-semibold">
                <span
                  className="w-3 h-3 rounded-sm border border-white/60 shrink-0"
                  style={{ backgroundColor: sec.colorHex }}
                />
                <span>
                  {sec.nombre}:{' '}
                  <strong className="font-mono tabular-nums">{(sec.ha || 0).toFixed(2)} ha</strong>
                </span>
              </span>
            ))}
          </div>
          <span className="text-amber-300 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Cuarteles internos del plano solo referenciales</span>
          </span>
        </div>
      </div>
    );
  };

  if (variant === 'embedded') {
    return (
      <>
        <div className="relative w-full h-[520px] flex flex-col bg-stone-100 dark:bg-stone-900">
          <div className="flex-1 min-h-0 relative">
            <ZoomablePlanoImage className="w-full h-full" />

            <button
              type="button"
              onClick={() => setIsFullscreenOpen(true)}
              className="absolute top-3 left-3 z-10 px-2.5 py-1.5 rounded-xl bg-stone-900/85 hover:bg-stone-900 text-white border border-stone-700 shadow-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Pantalla Completa</span>
            </button>

            <div className="absolute bottom-3 right-3 left-3 sm:left-auto max-w-md z-10 bg-stone-900/90 text-white border border-amber-500/50 rounded-xl p-2.5 text-[11px] shadow-lg space-y-1.5">
              <div className="flex items-start gap-1.5 text-amber-200 leading-snug">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Referencia de riego (13.95 ha):</strong> los cuarteles dibujados dentro del plano no están especificados correctamente.
                </span>
              </div>
              {canEdit && !yaSincronizado && (
                <button
                  type="button"
                  onClick={handleRequestApply}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] cursor-pointer transition-colors"
                >
                  Cargar 4 sectores del plano en la app (13.95 ha)
                </button>
              )}
              {(yaSincronizado || justApplied) && (
                <div className="flex items-center gap-1 text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>4 sectores del plano sincronizados (13.95 ha)</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {confirmOverwrite && (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border-t border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-amber-950 dark:text-amber-100">
              Se actualizarán las superficies de los <strong>Sectores 1 al 4</strong> según el plano real (3.30, 3.42, 3.53 y 3.70 ha). Se conservarán los caudales (L/s) que ya hayas cargado.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmOverwrite(false)}
                className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmApply}
                className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
              >
                Confirmar y aplicar
              </button>
            </div>
          </div>
        )}

        {renderFullscreenModal()}
      </>
    );
  }

  return (
    <>
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Miniatura interactiva del plano real */}
          <div className="lg:col-span-5 space-y-2">
            <button
              type="button"
              onClick={() => setIsFullscreenOpen(true)}
              className="group relative block w-full rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-white cursor-pointer"
              title="Ampliar plano real de riego"
            >
              <img
                src={PLANO_RIEGO_REAL_URL}
                alt="Plano real de riego Fundo La Cabaña"
                className="w-full h-56 sm:h-64 object-contain bg-white"
              />
              <div className="absolute inset-0 bg-stone-950/0 group-hover:bg-stone-950/20 transition-colors flex items-end justify-end p-2.5">
                <span className="px-2.5 py-1 rounded-lg bg-stone-900/85 text-white text-[11px] font-bold flex items-center gap-1 shadow-md">
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Ampliar Plano</span>
                </span>
              </div>
            </button>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {PLANO_RIEGO_NOTAS.sistema} · {PLANO_RIEGO_NOTAS.infraestructura}.
            </p>
          </div>

          {/* Resumen de los 4 sectores reales + advertencia sobre cuarteles */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-black text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <MapIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>{PLANO_RIEGO_NOTAS.titulo}</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Superficie total bajo riego:{' '}
                  <strong className="font-mono tabular-nums text-stone-800 dark:text-stone-200">
                    {PLANO_RIEGO_TOTAL_HA.toFixed(2)} ha
                  </strong>{' '}
                  distribuidas en 4 sectores.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {onOpenGoogleMap && (
                  <button
                    type="button"
                    onClick={onOpenGoogleMap}
                    className="px-3 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold cursor-pointer"
                  >
                    Ver en Mapa
                  </button>
                )}
                {canEdit && (
                  yaSincronizado ? (
                    <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Sectores sincronizados</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRequestApply}
                      className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                    >
                      Cargar 4 sectores del plano
                    </button>
                  )
                )}
              </div>
            </div>

            {justApplied && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Se aplicaron los 4 sectores reales de riego (13.95 ha totales).</span>
              </div>
            )}

            {confirmOverwrite && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs space-y-2">
                <p className="text-amber-950 dark:text-amber-100">
                  Esto actualizará las superficies de los <strong>Sectores 1 al 4</strong> a{' '}
                  <strong>3.30, 3.42, 3.53 y 3.70 ha</strong> (13.95 ha totales). Tus caudales (L/s) y cuarteles registrados no se eliminarán.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOverwrite(false)}
                    className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmApply}
                    className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SECTORES_RIEGO_PLANO_REAL.map((sec) => {
                const cuartelesAsignados = getCuartelesDeSector(parcelas, sec.id);
                return (
                  <div
                    key={sec.id}
                    className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 flex items-start gap-2.5 text-xs"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm mt-0.5 shrink-0 border border-black/15"
                      style={{ backgroundColor: sec.colorHex }}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-stone-900 dark:text-stone-100">
                          {sec.nombre}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-stone-800 dark:text-stone-200">
                          {(sec.ha || 0).toFixed(2)} ha
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
                        {sec.id === 4
                          ? '2 sub-bloques separados por camino interior (total 3.70 ha).'
                          : sec.id === 1
                          ? 'Zona norte / noreste (incluye ala noroeste).'
                          : sec.id === 2
                          ? 'Zona sureste junto a línea matriz desde sala de riego.'
                          : 'Franja central NO–SE entre Sectores 1 y 4.'}
                      </p>
                      <div className="text-[10px] font-semibold text-stone-600 dark:text-stone-300 pt-0.5">
                        Cuarteles asignados:{' '}
                        <span className={cuartelesAsignados.length > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {cuartelesAsignados.length > 0
                            ? cuartelesAsignados.map((c) => c.codigoCuartel || c.nombre).join(', ')
                            : 'Por asignar'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/70 flex items-start gap-2 text-[11px] text-amber-950 dark:text-amber-200 leading-snug">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{PLANO_RIEGO_NOTAS.advertenciaCuarteles}</span>
            </div>
          </div>
        </div>
      </div>

      {renderFullscreenModal()}
    </>
  );
};
