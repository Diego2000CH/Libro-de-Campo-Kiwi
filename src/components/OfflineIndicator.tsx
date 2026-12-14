import React, { useMemo, useState } from 'react';
import { WifiOff, RefreshCw, ChevronUp, ChevronDown, CheckCircle2, CloudUpload } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PendingSyncChange } from '../utils/offlineSyncMerge';

interface OfflineIndicatorProps {
  hasPendingSync?: boolean;
  pendingChanges?: PendingSyncChange[];
  syncState?: 'idle' | 'loading' | 'saving' | 'synced' | 'error' | 'offline';
  onRetrySync?: () => void;
}

const ACCION_LABEL: Record<PendingSyncChange['accion'], string> = {
  alta: 'Nuevo',
  edicion: 'Editado',
  baja: 'Eliminado',
};

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  hasPendingSync = false,
  pendingChanges = [],
  syncState = 'idle',
  onRetrySync,
}) => {
  const isOnline = useOnlineStatus();
  const [expanded, setExpanded] = useState(false);

  const totalPending = pendingChanges.length;
  const shouldShow = !isOnline || hasPendingSync || totalPending > 0;

  const groupedByModule = useMemo(() => {
    const groups = new Map<string, PendingSyncChange[]>();
    for (const ch of pendingChanges) {
      const list = groups.get(ch.modulo) || [];
      list.push(ch);
      groups.set(ch.modulo, list);
    }
    return Array.from(groups.entries());
  }, [pendingChanges]);

  if (!shouldShow) return null;

  const isOfflineMode = !isOnline || syncState === 'offline';

  return (
    <div className="no-print fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] sm:right-auto sm:max-w-md z-50 space-y-2">
      {expanded && totalPending > 0 && (
        <div className="rounded-xl bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 shadow-2xl overflow-hidden text-xs">
          <div className="px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800/80 border-b border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2">
            <div className="font-bold flex items-center gap-1.5">
              <CloudUpload className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Cola de Cambios en Terreno</span>
              <span className="font-mono tabular-nums text-stone-500 dark:text-stone-400">
                ({totalPending})
              </span>
            </div>
            <span className="text-[10px] text-stone-500 dark:text-stone-400">
              Fusión por registro sin sobrescritura
            </span>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
            {groupedByModule.map(([modulo, items]) => (
              <div key={modulo} className="px-3.5 py-2 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center justify-between">
                  <span>{modulo}</span>
                  <span className="font-mono tabular-nums">{items.length}</span>
                </div>
                {items.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="truncate text-stone-800 dark:text-stone-200">
                      {item.descripcion}
                    </span>
                    <span
                      className={`shrink-0 font-bold text-[10px] ${
                        item.accion === 'alta'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.accion === 'baja'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {ACCION_LABEL[item.accion]}
                    </span>
                  </div>
                ))}
                {items.length > 6 && (
                  <div className="text-[10px] text-stone-400 italic">
                    + {items.length - 6} registro(s) adicional(es)...
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white shadow-lg border ${
          isOfflineMode
            ? 'bg-amber-700 border-amber-400/50'
            : syncState === 'error'
            ? 'bg-rose-800 border-rose-400/50'
            : 'bg-emerald-800 border-emerald-500/40'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isOfflineMode ? (
            <WifiOff className="w-4 h-4 shrink-0" />
          ) : syncState === 'saving' ? (
            <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span className="truncate">
            {isOfflineMode
              ? totalPending > 0
                ? `Modo Terreno Offline · ${totalPending} cambio(s) en cola`
                : 'Modo Terreno Offline · Cambios locales protegidos'
              : syncState === 'error'
              ? `Pendiente de nube (${totalPending} cambio(s))`
              : `Sincronizando ${totalPending > 0 ? `${totalPending} cambio(s)` : 'registros'} sin sobrescribir...`}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {totalPending > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="px-2 py-0.5 rounded bg-black/20 hover:bg-black/30 text-white text-[11px] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{expanded ? 'Ocultar' : 'Cola'}</span>
              {expanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronUp className="w-3 h-3" />
              )}
            </button>
          )}
          {!isOfflineMode && onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="underline text-emerald-100 hover:text-white cursor-pointer text-[11px]"
            >
              Sincronizar
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
