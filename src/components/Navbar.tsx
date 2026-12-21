import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Compass,
  Apple,
  FileCheck2,
  Snowflake,
  Sprout,
  Droplet,
  Gauge,
  Tractor,
  CloudSun,
  Bug,
  Calculator,
  FileText,
  Users,
  Plus,
  Bell,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  UserCheck,
  LogOut,
  Key,
  FlaskConical,
  Wrench,
  RotateCcw,
  Flower2,
  Scissors,
  CircleDot,
  KeyRound,
  Lock,
  ShieldCheck,
  CalendarClock,
  ThermometerSnowflake,
  Sun,
  Moon,
  Pencil,
  RefreshCw,
  Pin,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { ModuloPestanaId, UsuarioPredio } from '../types/campo';
import { SyncStatusBadge } from './SyncStatusBadge';
import type { StorageCompressionStats } from '../services/cloudSync';
import { PWAInstallButton } from './PWAInstallButton';
import { CLIENT_APP_BUILD_ID } from './PWAUpdatePrompt';
import {
  canEditTab,
  getNivelAcceso,
  getNivelAccesoMeta,
  getPestanasEditables,
  getRolLabel,
  getTabLabel,
} from '../utils/permissions';
import { AppTheme } from '../hooks/useTheme';

export type ActiveTab = ModuloPestanaId;

type NavGroupId = 'operacion' | 'fenologia' | 'bodegas' | 'riego_clima' | 'informes';

interface NavItemConfig {
  id: ActiveTab;
  label: string;
  shortLabel?: string;
  group: NavGroupId;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
  badgeText?: string;
  badgeCount?: number;
}

interface NavGroupConfig {
  id: NavGroupId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: NavGroupConfig[] = [
  { id: 'operacion', label: 'Campo Diario', shortLabel: 'Campo', icon: LayoutDashboard },
  { id: 'fenologia', label: 'Fenología & Cosecha', shortLabel: 'Fenología', icon: Flower2 },
  { id: 'bodegas', label: 'Bodegas & Equipos', shortLabel: 'Bodegas', icon: FlaskConical },
  { id: 'riego_clima', label: 'Riego, Clima & Plagas', shortLabel: 'Riego & Clima', icon: Droplet },
  { id: 'informes', label: 'Informes & BPA', shortLabel: 'Informes', icon: ShieldCheck },
];

const DEFAULT_PINNED_TABS: ActiveTab[] = [
  'dashboard',
  'parcelas',
  'ordenes',
  'labores',
  'riego',
  'clima',
];

const PINNED_TABS_STORAGE_PREFIX = 'huerto_pinned_tabs_v1_';

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenNewLabor: () => void;
  fundoNombre: string;
  lowStockCount: number;
  lowStockFitoCount?: number;
  lowStockMaterialesCount?: number;
  onOpenAlertsModal: () => void;
  activeUser?: UsuarioPredio;
  canEdit: boolean;
  isAdmin: boolean;
  onRequestSwitchUser: () => void;
  onLogout?: () => void;
  syncState: 'idle' | 'loading' | 'saving' | 'synced' | 'error' | 'offline';
  lastSyncTime: string | null;
  onForceSync: () => Promise<void>;
  getStorageStats?: () => StorageCompressionStats;
  isGoogleCloudConnected?: boolean;
  googleUserEmail?: string | null;
  onConnectGoogle?: () => Promise<{ ok: boolean; error?: string }>;
  onOpenResetModal?: () => void;
  alertasProactivasCount?: number;
  alertaHeladaActiva?: boolean;
  theme?: AppTheme;
  onToggleTheme?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenNewLabor,
  fundoNombre,
  lowStockCount,
  lowStockFitoCount = 0,
  lowStockMaterialesCount = 0,
  onOpenAlertsModal,
  activeUser,
  canEdit,
  isAdmin,
  onRequestSwitchUser,
  onLogout,
  syncState,
  lastSyncTime,
  onForceSync,
  getStorageStats,
  isGoogleCloudConnected = false,
  googleUserEmail = null,
  onConnectGoogle,
  onOpenResetModal,
  alertasProactivasCount = 0,
  alertaHeladaActiva = false,
  theme = 'light',
  onToggleTheme,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [pinManagerOpen, setPinManagerOpen] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');

  const pinStorageKey = `${PINNED_TABS_STORAGE_PREFIX}${activeUser?.id || 'default'}`;

  const [pinnedTabs, setPinnedTabs] = useState<ActiveTab[]>(() => {
    try {
      const raw = localStorage.getItem(pinStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_PINNED_TABS;
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(pinStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setPinnedTabs(parsed);
          return;
        }
      }
    } catch {}
    setPinnedTabs(DEFAULT_PINNED_TABS);
  }, [pinStorageKey]);

  const savePinnedTabs = (next: ActiveTab[]) => {
    const clean = next.length > 0 ? next : ['dashboard' as ActiveTab];
    setPinnedTabs(clean);
    try {
      localStorage.setItem(pinStorageKey, JSON.stringify(clean));
    } catch {}
  };

  const togglePinnedTab = (tabId: ActiveTab) => {
    if (pinnedTabs.includes(tabId)) {
      if (pinnedTabs.length <= 1) return;
      savePinnedTabs(pinnedTabs.filter((t) => t !== tabId));
    } else {
      savePinnedTabs([...pinnedTabs, tabId]);
    }
  };

  const nivelAcceso = getNivelAcceso(activeUser);
  const nivelMeta = getNivelAccesoMeta(nivelAcceso, activeUser);
  const editableTabs = getPestanasEditables(activeUser);
  const canEditCurrentTab = activeUser ? canEditTab(activeUser, activeTab) : canEdit;
  const canEditLabores = activeUser ? canEditTab(activeUser, 'labores') : canEdit;

  const navItems: NavItemConfig[] = useMemo(
    () => [
      // Grupo 1: Campo Diario
      { id: 'dashboard', label: 'Resumen', shortLabel: 'Resumen', group: 'operacion', icon: LayoutDashboard },
      { id: 'parcelas', label: 'Cuarteles & Mapa', shortLabel: 'Mapa', group: 'operacion', icon: Compass, highlight: true },
      { id: 'labores', label: 'Cuaderno Labores', shortLabel: 'Labores', group: 'operacion', icon: Sprout },
      { id: 'ordenes', label: 'Órdenes & Recetas', shortLabel: 'Órdenes', group: 'operacion', icon: FileCheck2 },
      {
        id: 'planificacion',
        label: 'Temporadas & Tareas',
        shortLabel: 'Tareas',
        group: 'operacion',
        icon: CalendarClock,
        badgeCount: alertasProactivasCount,
      },

      // Grupo 2: Fenología & Cosecha
      { id: 'fenologia', label: 'Frío, GDD & Fenología', shortLabel: 'Frío & GDD', group: 'fenologia', icon: Snowflake },
      { id: 'brotacion', label: '% Brotación', shortLabel: 'Brotación', group: 'fenologia', icon: Sprout },
      { id: 'botones', label: 'Botones Florales', shortLabel: 'Botones', group: 'fenologia', icon: Flower2 },
      { id: 'polinizacion', label: 'Polinización & Colmenas', shortLabel: 'Polinización', group: 'fenologia', icon: Bug },
      { id: 'carga_raleo', label: 'Carga & Raleo', shortLabel: 'Raleo', group: 'fenologia', icon: Scissors },
      { id: 'cuaja_semillas', label: 'Cuaja & Semillas', shortLabel: 'Cuaja', group: 'fenologia', icon: CircleDot },
      { id: 'cosecha', label: 'Cosecha & °Brix', shortLabel: 'Cosecha', group: 'fenologia', icon: Apple, badgeText: 'SAG' },

      // Grupo 3: Bodegas & Equipos
      {
        id: 'fitosanitarios',
        label: 'Bodega Fitosanitarios',
        shortLabel: 'Fitosanitarios',
        group: 'bodegas',
        icon: FlaskConical,
        badgeCount: lowStockFitoCount,
      },
      {
        id: 'materiales',
        label: 'Materiales & Riego',
        shortLabel: 'Materiales',
        group: 'bodegas',
        icon: Wrench,
        badgeCount: lowStockMaterialesCount,
      },
      { id: 'maquinarias', label: 'Maquinarias', shortLabel: 'Maquinarias', group: 'bodegas', icon: Tractor },
      { id: 'calculadora', label: 'Calculadora', shortLabel: 'Calculadora', group: 'bodegas', icon: Calculator },

      // Grupo 4: Riego, Clima & Plagas
      { id: 'riego', label: 'Control Riego', shortLabel: 'Riego', group: 'riego_clima', icon: Droplet },
      { id: 'pozo', label: 'Control Pozo DGA', shortLabel: 'Pozo DGA', group: 'riego_clima', icon: Gauge },
      { id: 'clima', label: 'Clima', shortLabel: 'Clima', group: 'riego_clima', icon: CloudSun },
      {
        id: 'heladas',
        label: 'Control Heladas',
        shortLabel: 'Heladas',
        group: 'riego_clima',
        icon: ThermometerSnowflake,
        badgeText: alertaHeladaActiva ? 'ALERTA' : undefined,
      },
      { id: 'monitoreo', label: 'Plagas & Psa', shortLabel: 'Plagas & Psa', group: 'riego_clima', icon: Bug },

      // Grupo 5: Informes & BPA
      { id: 'laboratorio', label: 'Laboratorio', shortLabel: 'Laboratorio', group: 'informes', icon: FlaskConical },
      { id: 'auditoria', label: 'Auditoría & BPA', shortLabel: 'Auditoría', group: 'informes', icon: ShieldCheck },
      { id: 'informe', label: 'Informes & PDF', shortLabel: 'Informes', group: 'informes', icon: FileText },
      { id: 'usuarios', label: isAdmin ? 'Equipo & Claves' : 'Mi Cuenta', shortLabel: isAdmin ? 'Equipo' : 'Cuenta', group: 'informes', icon: Users },
    ],
    [alertasProactivasCount, lowStockFitoCount, lowStockMaterialesCount, alertaHeladaActiva, isAdmin]
  );

  const activeItem = navItems.find((n) => n.id === activeTab) || navItems[0];
  const activeGroupId = activeItem.group;

  // Desktop: grupo visualizado en la sub-barra; se sincroniza con activeTab si cambia externamente
  const [viewedDesktopGroup, setViewedDesktopGroup] = useState<NavGroupId>(activeGroupId);
  // Mobile: bloque desplegable abierto en el menú
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<NavGroupId | null>(activeGroupId);

  useEffect(() => {
    setViewedDesktopGroup(activeGroupId);
    setExpandedMobileGroup(activeGroupId);
  }, [activeGroupId]);

  const userDropdownRef = useRef<HTMLDivElement | null>(null);
  const pinManagerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setUserDropdownOpen(false);
        setPinManagerOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (userDropdownOpen && userDropdownRef.current && !userDropdownRef.current.contains(target)) {
        setUserDropdownOpen(false);
      }
      if (pinManagerOpen && pinManagerRef.current && !pinManagerRef.current.contains(target)) {
        setPinManagerOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [userDropdownOpen, pinManagerOpen]);

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setMenuSearch('');
  };

  const getGroupAlertMeta = (groupId: NavGroupId) => {
    const items = navItems.filter((n) => n.group === groupId);
    const totalCount = items.reduce((acc, it) => acc + (it.badgeCount || 0), 0);
    const hasFrostAlert = items.some((it) => it.badgeText === 'ALERTA');
    return { items, totalCount, hasFrostAlert };
  };

  const pinnedItems = useMemo(() => {
    const valid = pinnedTabs
      .map((id) => navItems.find((n) => n.id === id))
      .filter((item): item is NavItemConfig => Boolean(item));
    return valid.length > 0 ? valid : [navItems[0]];
  }, [pinnedTabs, navItems]);

  const filteredSearchItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return [];
    return navItems.filter((item) => {
      const grpLabel = NAV_GROUPS.find((g) => g.id === item.group)?.label.toLowerCase() || '';
      return (
        item.label.toLowerCase().includes(q) ||
        (item.shortLabel || '').toLowerCase().includes(q) ||
        grpLabel.includes(q)
      );
    });
  }, [menuSearch, navItems]);

  const desktopSubItems = useMemo(
    () => navItems.filter((item) => item.group === viewedDesktopGroup),
    [navItems, viewedDesktopGroup]
  );

  return (
    <>
      <header className="no-print bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 sticky top-0 z-40 shadow-xs transition-colors">
        {/* Barra superior de identificación, tema y sincronización */}
        <div className="bg-gradient-to-r from-emerald-950 via-stone-900 to-emerald-950 text-white px-safe pt-safe-bar pb-1.5 sm:pb-2">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 text-xs">
            {/* Logo y título */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center font-black text-white text-xs shadow-xs shrink-0">
                🥝
              </div>
              <div className="min-w-0 flex items-center gap-2">
                <span className="font-extrabold tracking-wide text-xs sm:text-sm text-emerald-100 truncate">
                  {fundoNombre}
                </span>
                <span className="hidden md:inline text-emerald-400/80 text-[11px] whitespace-nowrap">
                  · Cuaderno Oficial SAG Kiwis Hayward
                </span>
              </div>
            </div>

            {/* Estado de sincronización, tema y usuario */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title={theme === 'dark' ? 'Cambiar a versión clara' : 'Cambiar a versión oscura'}
                  aria-label={theme === 'dark' ? 'Cambiar a versión clara' : 'Cambiar a versión oscura'}
                >
                  {theme === 'dark' ? (
                    <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                  )}
                  <span className="hidden md:inline">{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
                </button>
              )}

              <PWAInstallButton variant="header" />
              <SyncStatusBadge
                syncState={syncState}
                lastSyncTime={lastSyncTime}
                onForceSync={onForceSync}
                getStorageStats={getStorageStats}
                isGoogleCloudConnected={isGoogleCloudConnected}
                googleUserEmail={googleUserEmail}
                onConnectGoogle={onConnectGoogle}
              />

              {/* Selector de Usuario Activo & Perfil */}
              <div className="relative" ref={userDropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Usuario activo y nivel de acceso"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="max-w-[82px] sm:max-w-[140px] truncate text-[11px] font-bold">
                    {activeUser ? activeUser.nombre.split(' ')[0] : 'Sesión'}
                  </span>
                  <span
                    className={`hidden sm:inline-block text-[10px] px-1.5 py-0.5 rounded uppercase font-mono font-bold ${
                      nivelAcceso === 'admin'
                        ? 'bg-purple-700 text-purple-100'
                        : nivelAcceso === 'editor_campo'
                        ? 'bg-emerald-700 text-emerald-100'
                        : nivelAcceso === 'editor_selectivo'
                        ? 'bg-sky-700 text-sky-100'
                        : 'bg-amber-700 text-amber-100'
                    }`}
                  >
                    {nivelMeta.shortLabel}
                  </span>
                  <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-1.5 w-76 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 rounded-xl shadow-xl border border-stone-200 dark:border-stone-800 py-1.5 z-50 text-xs">
                    <div className="px-3.5 py-2.5 border-b border-stone-100 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/70 space-y-1">
                      <div className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Sesión Autenticada</div>
                      <div className="font-bold text-stone-900 dark:text-stone-100 text-sm">{activeUser?.nombre}</div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">RUT: {activeUser?.rut}</div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[10px] text-stone-700 dark:text-stone-300 font-semibold">
                          {getRolLabel(activeUser?.rol || '')}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${nivelMeta.badgeClass}`}>
                          {nivelMeta.shortLabel}
                        </span>
                      </div>
                      <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-snug pt-0.5">
                        {nivelMeta.description}
                      </p>
                    </div>

                    <div className="px-2.5 py-2 space-y-1">
                      {onToggleTheme && (
                        <button
                          type="button"
                          onClick={() => {
                            onToggleTheme();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 text-stone-800 dark:text-stone-200 font-semibold text-[11px] hover:bg-stone-100 dark:hover:bg-stone-800 p-2 rounded-lg cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            {theme === 'dark' ? (
                              <Sun className="w-3.5 h-3.5 text-amber-500" />
                            ) : (
                              <Moon className="w-3.5 h-3.5 text-stone-600" />
                            )}
                            <span>{theme === 'dark' ? 'Cambiar a Versión Clara' : 'Cambiar a Versión Oscura'}</span>
                          </span>
                          <span className="text-[10px] font-mono text-stone-400">
                            {theme === 'dark' ? 'Oscuro' : 'Claro'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onRequestSwitchUser();
                        }}
                        className="w-full text-left flex items-center gap-2 text-stone-800 dark:text-stone-200 font-semibold text-[11px] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-900 dark:hover:text-emerald-200 p-2 rounded-lg cursor-pointer transition-colors"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>Cambiar de Usuario (Requiere Clave)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleSelectTab('usuarios');
                          setUserDropdownOpen(false);
                        }}
                        className="w-full text-left flex items-center gap-2 text-stone-700 dark:text-stone-300 font-medium text-[11px] hover:text-emerald-800 dark:hover:text-emerald-300 p-2 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-800/80 cursor-pointer"
                      >
                        <Key className="w-3.5 h-3.5 text-stone-400" />
                        <span>{isAdmin ? 'Equipo, Permisos & Códigos' : 'Mi Cuenta y Cambiar Mi Clave'}</span>
                      </button>

                      <PWAInstallButton variant="menu" onAction={() => setUserDropdownOpen(false)} />

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          window.dispatchEvent(new CustomEvent('pwa-check-update'));
                        }}
                        className="w-full text-left flex items-center justify-between gap-2 text-stone-700 dark:text-stone-300 font-medium text-[11px] hover:text-emerald-800 dark:hover:text-emerald-300 p-2 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-800/80 cursor-pointer transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshCw className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          <span>Buscar actualización de la app</span>
                        </span>
                        {CLIENT_APP_BUILD_ID && (
                          <span className="text-[10px] font-mono text-stone-400 dark:text-stone-500">
                            {CLIENT_APP_BUILD_ID.slice(-6)}
                          </span>
                        )}
                      </button>

                      {isAdmin && onOpenResetModal && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onOpenResetModal();
                          }}
                          className="w-full text-left flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-[11px] hover:bg-amber-50 dark:hover:bg-amber-950/50 p-2 rounded-lg cursor-pointer transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          <span>Huerto en Blanco / Reiniciar</span>
                        </button>
                      )}

                      {onLogout && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onLogout();
                          }}
                          className="w-full text-left flex items-center gap-2 text-rose-700 dark:text-rose-400 font-bold text-[11px] hover:bg-rose-50 dark:hover:bg-rose-950/50 p-2 rounded-lg cursor-pointer transition-colors border-t border-stone-100 dark:border-stone-800 mt-1 pt-2"
                        >
                          <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          <span>Cerrar Sesión</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Barra principal de navegación (5 bloques en Desktop + Botón Menú en Móvil) */}
        <div className="max-w-7xl mx-auto px-safe">
          <div className="flex items-center justify-between h-12 sm:h-13 gap-2">
            {/* Desktop: 5 Grupos principales sin desbordar */}
            <nav className="hidden lg:flex items-center gap-1.5 text-xs" aria-label="Áreas del huerto">
              {NAV_GROUPS.map((grp) => {
                const GrpIcon = grp.icon;
                const { totalCount, hasFrostAlert, items } = getGroupAlertMeta(grp.id);
                const isViewed = viewedDesktopGroup === grp.id;
                const containsActiveTab = activeGroupId === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => {
                      setViewedDesktopGroup(grp.id);
                      if (activeGroupId !== grp.id && items.length > 0) {
                        setActiveTab(items[0].id);
                      }
                    }}
                    className={`px-3 py-2 rounded-lg font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border ${
                      containsActiveTab
                        ? 'bg-emerald-800 text-white border-emerald-800 shadow-2xs'
                        : isViewed
                        ? 'bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border-stone-300 dark:border-stone-700'
                        : 'bg-transparent text-stone-600 dark:text-stone-300 border-transparent hover:bg-stone-100 dark:hover:bg-stone-800/80 hover:text-stone-900 dark:hover:text-stone-100'
                    }`}
                  >
                    <GrpIcon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        containsActiveTab ? 'text-emerald-100' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    />
                    <span>{grp.label}</span>
                    {hasFrostAlert && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold leading-none">
                        ALERTA
                      </span>
                    )}
                    {totalCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold leading-none ${
                          containsActiveTab
                            ? 'bg-rose-500 text-white'
                            : 'bg-rose-600 text-white'
                        }`}
                      >
                        {totalCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Móvil / Tablet: Trigger de bloques + módulo activo */}
            <div className="lg:hidden flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Cerrar menú de módulos' : 'Abrir menú de módulos'}
                className={`min-h-[44px] px-3 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  mobileMenuOpen
                    ? 'bg-emerald-800 text-white border-emerald-800'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100 border-stone-200 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                {mobileMenuOpen ? <X className="w-4 h-4 shrink-0" /> : <Menu className="w-4 h-4 shrink-0" />}
                <span>Módulos</span>
              </button>
              <div className="min-w-0 flex items-center gap-1.5 text-xs">
                <span className="text-stone-400 dark:text-stone-500 hidden sm:inline whitespace-nowrap">
                  {NAV_GROUPS.find((g) => g.id === activeGroupId)?.shortLabel} /
                </span>
                <span className="font-bold text-emerald-950 dark:text-emerald-200 truncate max-w-[140px] sm:max-w-[210px]">
                  {activeItem.shortLabel || activeItem.label}
                </span>
              </div>
            </div>

            {/* Botones de acción rápida: Alertas, Nueva Labor y Permiso */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenAlertsModal}
                className={`min-h-[44px] lg:min-h-[38px] min-w-[44px] lg:min-w-[38px] px-2.5 py-2 rounded-xl border transition-colors cursor-pointer relative flex items-center justify-center ${
                  lowStockCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700/80 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'
                }`}
                title={lowStockCount > 0 ? `${lowStockCount} insumos bajo stock mínimo` : 'Sin alertas críticas'}
                aria-label={lowStockCount > 0 ? `${lowStockCount} insumos bajo stock mínimo` : 'Sin alertas críticas'}
              >
                <Bell className="w-4 h-4 shrink-0" />
                {lowStockCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold leading-none">
                    {lowStockCount}
                  </span>
                )}
              </button>

              {canEditLabores && (
                <button
                  type="button"
                  onClick={onOpenNewLabor}
                  className="min-h-[44px] lg:min-h-[38px] px-3 sm:px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.75] shrink-0" />
                  <span className="hidden sm:inline">Nueva Labor</span>
                  <span className="sm:hidden">Labor</span>
                </button>
              )}

              {!canEditCurrentTab ? (
                <span
                  className="px-2.5 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-bold text-[11px] rounded-xl flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Modo Solo Lectura en esta pestaña"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span className="hidden md:inline">Solo Lectura</span>
                </span>
              ) : (
                nivelAcceso === 'editor_selectivo' && (
                  <span
                    className="px-2.5 py-1.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-700/70 text-sky-900 dark:text-sky-200 font-bold text-[11px] rounded-xl flex items-center gap-1 whitespace-nowrap shrink-0"
                    title="Tienes permiso de edición habilitado en esta pestaña"
                  >
                    <Pencil className="w-3 h-3 text-sky-700 dark:text-sky-400 shrink-0" />
                    <span className="hidden md:inline">Edición aquí</span>
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        {/* Sub-barra Desktop: Módulos del bloque activo (4–7 módulos limpios sin scroll infinito) */}
        <div className="hidden lg:block border-t border-stone-100 dark:border-stone-800/90 bg-stone-50/70 dark:bg-stone-950/40">
          <div className="max-w-7xl mx-auto px-safe py-1.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 flex-wrap text-xs">
              {desktopSubItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const isSelectiveEditable =
                  nivelAcceso === 'editor_selectivo' &&
                  activeUser &&
                  canEditTab(activeUser, item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-stone-800 text-emerald-900 dark:text-emerald-200 font-bold border border-emerald-300 dark:border-emerald-700 shadow-2xs'
                        : 'text-stone-600 dark:text-stone-300 hover:bg-white/80 dark:hover:bg-stone-800/70 hover:text-stone-900 dark:hover:text-stone-100'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500 dark:text-stone-400'
                      }`}
                    />
                    <span>{item.label}</span>
                    {isSelectiveEditable && (
                      <Pencil className="w-2.5 h-2.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    )}
                    {item.badgeCount !== undefined && item.badgeCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold leading-none">
                        {item.badgeCount}
                      </span>
                    )}
                    {item.badgeText && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                          item.badgeText === 'ALERTA'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {item.badgeText}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => togglePinnedTab(activeTab)}
              title={
                pinnedTabs.includes(activeTab)
                  ? 'Quitar esta pestaña de Accesos Rápidos'
                  : 'Fijar esta pestaña en Accesos Rápidos'
              }
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                pinnedTabs.includes(activeTab)
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                  : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'
              }`}
            >
              <Pin className="w-3 h-3 shrink-0" />
              <span>{pinnedTabs.includes(activeTab) ? 'Fijado' : 'Fijar acceso'}</span>
            </button>
          </div>
        </div>

        {/* Aviso contextual cuando la pestaña actual está en Solo Lectura */}
        {!canEditCurrentTab && (
          <div className="bg-amber-50 dark:bg-amber-950/35 border-t border-amber-200/80 dark:border-amber-800/60 px-3 sm:px-6 py-1.5 text-[11px] text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
            <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
            {nivelAcceso === 'editor_selectivo' && editableTabs.length > 0 ? (
              <>
                <span>
                  <strong>Modo Solo Lectura en esta pestaña.</strong> Tienes edición habilitada en:
                </span>
                <span className="inline-flex flex-wrap items-center justify-center gap-1">
                  {editableTabs.map((tId) => (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => handleSelectTab(tId)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200 font-bold hover:bg-sky-50 dark:hover:bg-sky-950/60 cursor-pointer transition-colors"
                    >
                      {getTabLabel(tId)} →
                    </button>
                  ))}
                </span>
              </>
            ) : (
              <span>
                <strong>Modo Solo Lectura activo:</strong> Puedes navegar, consultar mapas, usar calculadoras y simuladores, pero no puedes agregar, editar ni eliminar información.
              </span>
            )}
          </div>
        )}

        {/* Menú desplegable Móvil / Tablet con buscador + accesos fijados + 5 bloques acordeón */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-safe py-3 pb-safe shadow-xl max-h-[78dvh] overflow-y-auto space-y-3">
            {/* Buscador rápido de módulos */}
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Buscar módulo (ej. riego, brix, orden, pozo)..."
                className="w-full min-h-[44px] pl-9 pr-9 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {menuSearch && (
                <button
                  type="button"
                  onClick={() => setMenuSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {menuSearch.trim() ? (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 px-1">
                  Coincidencias ({filteredSearchItems.length})
                </div>
                {filteredSearchItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-stone-500 dark:text-stone-400 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-800">
                    No encontramos módulos con "{menuSearch}".
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredSearchItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      const isPinned = pinnedTabs.includes(item.id);
                      const grpName = NAV_GROUPS.find((g) => g.id === item.group)?.shortLabel;
                      return (
                        <div key={item.id} className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSelectTab(item.id)}
                            className={`flex-1 min-h-[46px] px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-emerald-800 text-white font-bold'
                                : 'bg-stone-50 dark:bg-stone-800/80 text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                            <span
                              className={`ml-auto text-[10px] whitespace-nowrap shrink-0 ${
                                isActive ? 'text-emerald-200' : 'text-stone-400 dark:text-stone-500'
                              }`}
                            >
                              {grpName}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePinnedTab(item.id)}
                            aria-label={isPinned ? `Quitar ${item.label} de fijados` : `Fijar ${item.label}`}
                            className={`min-w-[44px] min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                              isPinned
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
                            }`}
                          >
                            <Pin className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Accesos Rápidos Fijados */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
                      <Pin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>Accesos Rápidos Fijados</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => savePinnedTabs(DEFAULT_PINNED_TABS)}
                      className="text-[11px] font-medium text-stone-500 dark:text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                    >
                      Restaurar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pinnedItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={`pin-drawer-${item.id}`}
                          type="button"
                          onClick={() => handleSelectTab(item.id)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border ${
                            isActive
                              ? 'bg-emerald-800 text-white border-emerald-800 font-bold'
                              : 'bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100 border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'}`} />
                          <span>{item.shortLabel || item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5 Bloques Desplegables */}
                <div className="space-y-1.5">
                  {NAV_GROUPS.map((grp) => {
                    const GrpIcon = grp.icon;
                    const { items, totalCount, hasFrostAlert } = getGroupAlertMeta(grp.id);
                    const isExpanded = expandedMobileGroup === grp.id;
                    const containsActive = activeGroupId === grp.id;

                    return (
                      <div
                        key={grp.id}
                        className={`rounded-xl border transition-colors overflow-hidden ${
                          containsActive
                            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20'
                            : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-800/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedMobileGroup(isExpanded ? null : grp.id)}
                          aria-expanded={isExpanded}
                          className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <GrpIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                                {grp.label}
                              </div>
                              <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                                {items.length} módulos
                                {containsActive ? ` · ${activeItem.shortLabel || activeItem.label}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {hasFrostAlert && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                                ALERTA
                              </span>
                            )}
                            {totalCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold">
                                {totalCount}
                              </span>
                            )}
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0" />
                            )}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-2 pb-2 pt-1 space-y-1 border-t border-stone-200/70 dark:border-stone-800 bg-white dark:bg-stone-900">
                            {items.map((item) => {
                              const Icon = item.icon;
                              const isActive = activeTab === item.id;
                              const isPinned = pinnedTabs.includes(item.id);
                              const isSelectiveEditable =
                                nivelAcceso === 'editor_selectivo' &&
                                activeUser &&
                                canEditTab(activeUser, item.id);

                              return (
                                <div key={item.id} className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectTab(item.id)}
                                    className={`flex-1 min-h-[46px] px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                                      isActive
                                        ? 'bg-emerald-800 text-white font-bold'
                                        : 'bg-stone-50 dark:bg-stone-800/75 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100'
                                    }`}
                                  >
                                    <Icon
                                      className={`w-4 h-4 shrink-0 ${
                                        isActive ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'
                                      }`}
                                    />
                                    <span className="truncate">{item.label}</span>
                                    <div className="ml-auto flex items-center gap-1.5 shrink-0">
                                      {isSelectiveEditable && (
                                        <Pencil
                                          className={`w-3.5 h-3.5 ${
                                            isActive ? 'text-emerald-200' : 'text-sky-600 dark:text-sky-400'
                                          }`}
                                        />
                                      )}
                                      {item.badgeCount !== undefined && item.badgeCount > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold">
                                          {item.badgeCount}
                                        </span>
                                      )}
                                      {item.badgeText && (
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                            item.badgeText === 'ALERTA'
                                              ? 'bg-rose-600 text-white'
                                              : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                                          }`}
                                        >
                                          {item.badgeText}
                                        </span>
                                      )}
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => togglePinnedTab(item.id)}
                                    title={isPinned ? 'Quitar de accesos fijados' : 'Fijar arriba'}
                                    aria-label={isPinned ? `Quitar ${item.label} de fijados` : `Fijar ${item.label}`}
                                    className={`min-w-[44px] min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                                      isPinned
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
                                    }`}
                                  >
                                    <Pin className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Utilidades PWA en móvil */}
            <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-1">
              <PWAInstallButton variant="menu" onAction={() => setMobileMenuOpen(false)} />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  window.dispatchEvent(new CustomEvent('pwa-check-update'));
                }}
                className="w-full min-h-[44px] text-left flex items-center justify-between gap-2 text-stone-800 dark:text-stone-200 font-semibold text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-900 dark:hover:text-emerald-300 px-3 py-2 rounded-xl cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Actualizar app (iPhone / Móvil)</span>
                </span>
                {CLIENT_APP_BUILD_ID && (
                  <span className="text-[10px] font-mono text-stone-400 dark:text-stone-500">
                    {CLIENT_APP_BUILD_ID.slice(-6)}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Franja de Accesos Rápidos Fijados (en flujo normal para no consumir altura fija en móvil) */}
      <nav
        aria-label="Accesos rápidos fijados"
        className="no-print bg-stone-100/80 dark:bg-stone-900/70 border-b border-stone-200 dark:border-stone-800"
      >
        <div className="max-w-7xl mx-auto px-safe py-1.5 flex items-center gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-1 py-0.5">
            {pinnedItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={`quick-${item.id}`}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-emerald-800 text-white border-emerald-800 font-bold shadow-2xs'
                      : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:bg-emerald-50 dark:hover:bg-stone-700'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  />
                  <span>{item.shortLabel || item.label}</span>
                  {item.badgeCount !== undefined && item.badgeCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold leading-none">
                      {item.badgeCount}
                    </span>
                  )}
                  {item.badgeText === 'ALERTA' && (
                    <span className="px-1 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold leading-none">
                      !
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative shrink-0" ref={pinManagerRef}>
            <button
              type="button"
              onClick={() => setPinManagerOpen(!pinManagerOpen)}
              title="Elegir accesos rápidos fijados"
              aria-label="Elegir accesos rápidos fijados"
              className="min-h-[44px] sm:min-h-[34px] min-w-[44px] sm:min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-50 dark:hover:bg-stone-700 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Fijar</span>
            </button>

            {pinManagerOpen && (
              <div className="absolute right-0 mt-1.5 w-72 sm:w-80 bg-white dark:bg-stone-900 rounded-xl shadow-xl border border-stone-200 dark:border-stone-800 p-3 z-50 text-xs space-y-2.5">
                <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-2">
                  <span className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <Pin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>Accesos Rápidos Fijados</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => savePinnedTabs(DEFAULT_PINNED_TABS)}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Por defecto
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5">
                  {NAV_GROUPS.map((grp) => (
                    <div key={`pm-${grp.id}`} className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500 px-1">
                        {grp.label}
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        {navItems
                          .filter((it) => it.group === grp.id)
                          .map((it) => {
                            const Icon = it.icon;
                            const isPinned = pinnedTabs.includes(it.id);
                            return (
                              <button
                                key={`pm-item-${it.id}`}
                                type="button"
                                onClick={() => togglePinnedTab(it.id)}
                                className={`min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                  isPinned
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100 font-semibold border border-emerald-200 dark:border-emerald-800'
                                    : 'hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 border border-transparent'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <Icon className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                                  <span className="truncate">{it.label}</span>
                                </span>
                                <Pin
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isPinned ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-300 dark:text-stone-600'
                                  }`}
                                />
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </nav>
    </>
  );
};
