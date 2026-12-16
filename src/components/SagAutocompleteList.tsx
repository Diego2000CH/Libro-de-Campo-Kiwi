import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { SagProductoOficial } from '../utils/agroquimicosCatalogo';

interface SagAutocompleteListProps {
  items: SagProductoOficial[];
  visible: boolean;
  isSearching?: boolean;
  onSelect: (item: SagProductoOficial) => void;
}

export const SagAutocompleteList: React.FC<SagAutocompleteListProps> = ({
  items,
  visible,
  isSearching = false,
  onSelect,
}) => {
  if (!visible || (!isSearching && items.length === 0)) {
    return null;
  }

  const hasSag = items.some((i) => i.origenRegistro !== 'kiwi_no_sag');
  const hasKiwiNoSag = items.some((i) => i.origenRegistro === 'kiwi_no_sag');
  const headerLabel =
    hasSag && hasKiwiNoSag
      ? 'Listado Oficial SAG + Catálogo Kiwi (No SAG)'
      : hasKiwiNoSag
      ? 'Catálogo Kiwi (Fuera de Listado Plaguicidas SAG)'
      : 'Listado Oficial SAG Chile (Plaguicidas Vigentes)';

  return (
    <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-stone-900 shadow-xl overflow-hidden">
      <div className="px-2.5 py-1.5 bg-emerald-50/90 dark:bg-emerald-950/60 border-b border-emerald-100 dark:border-emerald-900/70 flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-900 dark:text-emerald-200">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
          {headerLabel}
        </span>
        {isSearching && (
          <span className="animate-pulse text-emerald-700 dark:text-emerald-300">
            Consultando...
          </span>
        )}
      </div>

      {items.length > 0 && (
        <ul className="max-h-56 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
          {items.map((item) => {
            const isNoSag = item.origenRegistro === 'kiwi_no_sag';
            return (
              <li key={`${item.origenRegistro || 'sag'}-${item.registroSag}-${item.nombreComercial}`}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelect(item);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-stone-900 dark:text-stone-100 text-xs">
                      {item.nombreComercial}
                    </span>
                    <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                      {item.estadoAutorizacionKiwi === 'exento' ? (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                          ✓ Exento / Uso Kiwi
                        </span>
                      ) : item.estadoAutorizacionKiwi === 'autorizado' || item.autorizadoKiwi ? (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                          ✓ Autorizado Kiwi
                        </span>
                      ) : item.estadoAutorizacionKiwi === 'no_autorizado' ? (
                        <span className="px-1.5 py-0.2 rounded bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300 font-bold text-[10px]">
                          ✕ Prohibido SAG
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-bold text-[10px]">
                          {isNoSag ? '⚠ Revisar ficha/LMR Kiwi' : '⚠ Revisar etiqueta Kiwi'}
                        </span>
                      )}
                      {item.esOrganico && (
                        <span className="px-1.5 py-0.2 rounded bg-lime-100 dark:bg-lime-950/60 text-lime-800 dark:text-lime-300 font-bold text-[10px]">
                          Orgánico
                        </span>
                      )}
                      <span
                        className={
                          isNoSag
                            ? 'px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 font-semibold text-[10px]'
                            : 'px-1.5 py-0.2 rounded bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-mono font-bold text-[10px]'
                        }
                      >
                        {item.numeroRegistroFormateado}
                      </span>
                      {item.anioVencimiento && (
                        <span className="text-[10px] font-mono text-stone-400">
                          Vig. {item.anioVencimiento}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                    {item.ingredienteActivoFormateado}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-stone-500 dark:text-stone-400">
                    <span className="truncate">
                      {item.titular ? (isNoSag ? item.titular : `Titular: ${item.titular}`) : ''}
                    </span>
                    {typeof item.carenciaDias === 'number' && (
                      <span className="shrink-0 font-mono font-semibold text-amber-800 dark:text-amber-300">
                        Carencia {item.carenciaDias}d · REI {item.reingresoHoras ?? 12}h
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
