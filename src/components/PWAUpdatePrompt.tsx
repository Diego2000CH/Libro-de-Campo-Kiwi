import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, Sparkles, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { hasActiveStoredSession, isGlobalAuthInProgress } from '../lib/sharedAccess';

const MIN_AUTO_CHECK_INTERVAL_MS = 8_000;
const PERIODIC_CHECK_INTERVAL_MS = 3 * 60_000;
const AUTO_RELOAD_SESSION_KEY = 'pwa_reloaded_for_build';

export const CLIENT_APP_BUILD_ID = (
  import.meta.env.VITE_APP_BUILD_ID || ''
).trim();

function isUserEditingForm(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return false;
}

function canAutoReloadNow(): boolean {
  if (isUserEditingForm()) return false;
  if (isGlobalAuthInProgress()) return false;
  if (!hasActiveStoredSession()) return false;
  return true;
}

function buildCacheBustedUrl(): string {
  const url = new URL(window.location.href);
  url.searchParams.set('_pwa_v', String(Date.now()));
  return url.toString();
}

export const PWAUpdatePrompt: React.FC = () => {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const swUrlRef = useRef<string>('/sw.js');
  const lastCheckAtRef = useRef<number>(0);
  const reloadingRef = useRef<boolean>(false);

  const [dismissed, setDismissed] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [serverBuildDetected, setServerBuildDetected] = useState<string | null>(null);
  const [manualStatus, setManualStatus] = useState<
    null | { kind: 'checking' | 'uptodate' | 'offline'; text: string }
  >(null);

  // Limpiar parámetro temporal ?_pwa_v=... tras una recarga limpia en iPhone/móvil
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_pwa_v')) {
        url.searchParams.delete('_pwa_v');
        const cleaned = url.pathname + (url.search ? url.search : '') + url.hash;
        window.history.replaceState(null, '', cleaned || '/');
      }
    } catch {
      // Ignorar errores de history API
    }
  }, []);

  const forceCleanUpdateReload = useCallback(async (targetBuildId?: string) => {
    if (reloadingRef.current || isGlobalAuthInProgress()) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setManualStatus({
        kind: 'offline',
        text: 'Necesitas conexión para descargar la actualización.',
      });
      return;
    }

    reloadingRef.current = true;
    setIsUpdating(true);
    setManualStatus({
      kind: 'checking',
      text: 'Instalando última versión en tu dispositivo...',
    });

    if (targetBuildId) {
      try {
        sessionStorage.setItem(AUTO_RELOAD_SESSION_KEY, targetBuildId);
      } catch {
        // Ignorar errores de sessionStorage en modo privado
      }
    }

    const fallbackTimer = setTimeout(() => {
      window.location.replace(buildCacheBustedUrl());
    }, 1800);

    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
        for (const reg of regs) {
          try {
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
            await reg.unregister();
          } catch {
            // Continuar limpiando los demás registros
          }
        }
      }

      // Limpiar únicamente caché de archivos estáticos HTTP/Workbox (sin tocar localStorage ni IndexedDB)
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cacheKeys = await window.caches.keys().catch(() => [] as string[]);
        await Promise.all(
          cacheKeys.map((key) => window.caches.delete(key).catch(() => false))
        );
      }
    } finally {
      clearTimeout(fallbackTimer);
      window.location.replace(buildCacheBustedUrl());
    }
  }, []);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
      swUrlRef.current = swUrl || '/sw.js';

      // Detectar si un Service Worker nuevo entra en instalación mientras la app está abierta
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            if (canAutoReloadNow()) {
              void forceCleanUpdateReload();
            } else {
              setDismissed(false);
              setNeedRefresh(true);
            }
          }
        });
      });
    },
    onRegisterError(error) {
      console.warn('Error registrando Service Worker PWA:', error);
    },
  });

  // Si llega una nueva versión mientras el usuario había ocultado un aviso previo, volver a mostrar
  useEffect(() => {
    if (needRefresh) {
      setDismissed(false);
      setManualStatus(null);
    }
  }, [needRefresh]);

  // En iOS/Safari con autoUpdate, cuando cambia el Service Worker controlador, recargar limpio solo si la sesión está activa y no en login/auth
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (!hadController || reloadingRef.current) return;
      if (canAutoReloadNow()) {
        void forceCleanUpdateReload();
      } else {
        setDismissed(false);
        setNeedRefresh(true);
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, [forceCleanUpdateReload, setNeedRefresh]);

  const fetchServerBuildId = useCallback(async (): Promise<string | null> => {
    try {
      const resp = await fetch(`/api/app-version?t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'cache-control': 'no-cache, no-store, must-revalidate',
          pragma: 'no-cache',
        },
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as { buildId?: string };
      return typeof data?.buildId === 'string' && data.buildId.trim() ? data.buildId.trim() : null;
    } catch {
      return null;
    }
  }, []);

  const checkForUpdate = useCallback(
    async (manual = false, bypassThrottle = false, allowAutoReload = true) => {
      if (reloadingRef.current) return;
      if (!manual && isGlobalAuthInProgress()) return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (manual) {
          setManualStatus({
            kind: 'offline',
            text: 'Sin señal para buscar actualizaciones ahora.',
          });
        }
        return;
      }

      const now = Date.now();
      if (!manual && !bypassThrottle && now - lastCheckAtRef.current < MIN_AUTO_CHECK_INTERVAL_MS) {
        return;
      }
      lastCheckAtRef.current = now;

      if (manual) {
        setManualStatus({
          kind: 'checking',
          text: 'Buscando cambios nuevos en el servidor...',
        });
      }

      // 1. Verificación directa contra /api/app-version (evita caché agresiva de sw.js en iPhone/iOS Safari)
      const remoteBuildId = await fetchServerBuildId();
      if (remoteBuildId && CLIENT_APP_BUILD_ID && remoteBuildId !== CLIENT_APP_BUILD_ID) {
        setServerBuildDetected(remoteBuildId);

        let alreadyAutoReloadedForThisBuild = false;
        try {
          alreadyAutoReloadedForThisBuild =
            sessionStorage.getItem(AUTO_RELOAD_SESSION_KEY) === remoteBuildId;
        } catch {
          alreadyAutoReloadedForThisBuild = false;
        }

        if (manual || (allowAutoReload && !alreadyAutoReloadedForThisBuild && canAutoReloadNow())) {
          await forceCleanUpdateReload(remoteBuildId);
          return;
        }

        setDismissed(false);
        setNeedRefresh(true);
        setManualStatus(null);
        return;
      }

      // 2. Verificar también estado del Service Worker
      let reg = registrationRef.current;
      if (!reg && 'serviceWorker' in navigator) {
        try {
          reg = (await navigator.serviceWorker.getRegistration()) || null;
          if (reg) registrationRef.current = reg;
        } catch {
          reg = null;
        }
      }

      if (!reg) {
        if (manual) {
          setManualStatus({
            kind: 'uptodate',
            text: 'Versión al día.',
          });
        }
        return;
      }

      if (reg.waiting) {
        if (manual || (allowAutoReload && canAutoReloadNow())) {
          await forceCleanUpdateReload(remoteBuildId || undefined);
          return;
        }
        setDismissed(false);
        setNeedRefresh(true);
        setManualStatus(null);
        return;
      }

      try {
        await fetch(swUrlRef.current, {
          cache: 'no-store',
          headers: {
            'cache-control': 'no-cache, no-store, must-revalidate',
            pragma: 'no-cache',
          },
        }).catch(() => null);

        await reg.update();

        // Esperar si se detectó un nuevo worker instalándose
        if (reg.installing) {
          await new Promise<void>((resolve) => {
            const worker = reg!.installing;
            if (!worker) {
              resolve();
              return;
            }
            const timer = setTimeout(resolve, 4000);
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') {
                clearTimeout(timer);
                resolve();
              }
            });
          });
        }

        if (reg.waiting) {
          if (manual || (allowAutoReload && canAutoReloadNow())) {
            await forceCleanUpdateReload(remoteBuildId || undefined);
            return;
          }
          setDismissed(false);
          setNeedRefresh(true);
          setManualStatus(null);
        } else if (manual) {
          setManualStatus({
            kind: 'uptodate',
            text: 'Ya tienes la última versión instalada.',
          });
        }
      } catch {
        if (manual) {
          setManualStatus({
            kind: 'offline',
            text: 'No se pudo comprobar en este momento.',
          });
        }
      }
    },
    [fetchServerBuildId, forceCleanUpdateReload, setNeedRefresh]
  );

  // Limpiar toast informativo manual después de unos segundos
  useEffect(() => {
    if (!manualStatus || isUpdating) return;
    const delay = manualStatus.kind === 'checking' ? 12000 : 5000;
    const t = setTimeout(() => setManualStatus(null), delay);
    return () => clearTimeout(t);
  }, [manualStatus, isUpdating]);

  // Revisar automáticamente al abrir la app, al volver desde suspensión/BFCache en iPhone, al recuperar señal y cada 3 min
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void checkForUpdate(false, true);
    }, 300);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate(false, true, false);
      }
    };
    const handleFocus = () => {
      void checkForUpdate(false, false, false);
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      void checkForUpdate(false, Boolean(event.persisted), false);
    };
    const handleOnline = () => {
      void checkForUpdate(false, true);
    };
    const handleManualCheck = () => {
      void checkForUpdate(true, true);
    };
    const handleForceReload = () => {
      void forceCleanUpdateReload();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pwa-check-update', handleManualCheck);
    window.addEventListener('pwa-force-reload', handleForceReload);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate(false, false);
      }
    }, PERIODIC_CHECK_INTERVAL_MS);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pwa-check-update', handleManualCheck);
      window.removeEventListener('pwa-force-reload', handleForceReload);
    };
  }, [checkForUpdate, forceCleanUpdateReload]);

  const handleApplyUpdate = async () => {
    if (isUpdating) return;
    try {
      await updateServiceWorker(false);
    } catch {
      // Ignorar si no hay waiting SW activo
    }
    await forceCleanUpdateReload(serverBuildDetected || undefined);
  };

  if ((needRefresh || serverBuildDetected) && !dismissed) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="no-print fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-white dark:bg-stone-900 border-2 border-emerald-500/80 dark:border-emerald-500/60 shadow-2xl p-3.5 sm:p-4 text-stone-900 dark:text-stone-100 animate-in fade-in slide-in-from-top-3"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center shrink-0 text-emerald-700 dark:text-emerald-300">
            <Sparkles className="w-4 h-4" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-black text-stone-900 dark:text-stone-100 leading-tight">
                Nueva actualización disponible
              </h4>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                className="p-1 -mr-1 -mt-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0"
                aria-label="Cerrar aviso de actualización"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5 leading-snug">
              Hay mejoras nuevas listas para tu huerto. Actualiza ahora sin perder tus datos guardados.
            </p>

            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => void handleApplyUpdate()}
                disabled={isUpdating}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-70 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                <span>{isUpdating ? 'Actualizando...' : 'Actualizar ahora'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                disabled={isUpdating}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-semibold transition-colors cursor-pointer"
              >
                Más tarde
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (manualStatus) {
    return (
      <div
        role="status"
        className="no-print fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-1.5rem)] max-w-sm rounded-xl bg-stone-900 dark:bg-stone-800 border border-stone-700 text-white shadow-xl px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2 min-w-0">
          {manualStatus.kind === 'checking' && (
            <RefreshCw className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
          )}
          {manualStatus.kind === 'uptodate' && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          {manualStatus.kind === 'offline' && (
            <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          <span className="truncate">{manualStatus.text}</span>
        </div>

        {manualStatus.kind === 'uptodate' && !isUpdating && (
          <button
            type="button"
            onClick={() => void forceCleanUpdateReload()}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold transition-colors cursor-pointer"
          >
            Recargar igual
          </button>
        )}
      </div>
    );
  }

  return null;
};
