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
  Search,
  Check,
  ChevronRight,
  Recycle,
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

type NavGroupId = 'operacion' | 'riego_clima' | 'fenologia' | 'bodegas' | 'informes';

interface NavItemConfig {
  id: ActiveTab;
  label: string;
  description: string;
  group: NavGroupId;
  icon: React.ComponentType<{ className?: string }>;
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
  { id: 'riego_clima', label: 'Riego & Clima', shortLabel: 'Riego & Clima', icon: Droplet },
  { id: 'fenologia', label: 'Fenología & Cosecha', shortLabel: 'Fenología', icon: Flower2 },
  { id: 'bodegas', label: 'Bodegas & Equipos', shortLabel: 'Bodegas', icon: FlaskConical },
  { id: 'informes', label: 'Informes & BPA', shortLabel: 'Informes', icon: ShieldCheck },
];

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
  const [openDesktopGroup, setOpenDesktopGroup] = useState<NavGroupId | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');

  const nivelAcceso = getNivelAcceso(activeUser);
  const nivelMeta = getNivelAccesoMeta(nivelAcceso, activeUser);
  const editableTabs = getPestanasEditables(activeUser);
  const canEditCurrentTab = activeUser ? canEditTab(activeUser, activeTab) : canEdit;
  const canEditLabores = activeUser ? canEditTab(activeUser, 'labores') : canEdit;

  const navItems: NavItemConfig[] = useMemo(
    () => [
      // 1. Campo Diario
      { id: 'dashboard', label: 'Resumen', description: 'Vista general del huerto', group: 'operacion', icon: LayoutDashboard },
      { id: 'parcelas', label: 'Cuarteles & Mapa', description: 'Mapa satelital y plano de riego', group: 'operacion', icon: Compass },
      { id: 'labores', label: 'Cuaderno Labores', description: 'Registro diario de faenas', group: 'operacion', icon: Sprout },
      { id: 'ordenes', label: 'Órdenes & Recetas', description: 'Aplicaciones fitosanitarias', group: 'operacion', icon: FileCheck2 },
      {
        id: 'planificacion',
        label: 'Temporadas & Tareas',
        description: 'Plan anual y vencimientos',
        group: 'operacion',
        icon: CalendarClock,
        badgeCount: alertasProactivasCount,
      },

      // 2. Riego & Clima
      { id: 'riego', label: 'Control Riego', description: 'Turnos, sectores y caudal', group: 'riego_clima', icon: Droplet },
      { id: 'pozo', label: 'Control Pozo DGA', description: 'Extracciones y horómetro', group: 'riego_clima', icon: Gauge },
      { id: 'clima', label: 'Clima', description: 'Estación, lluvia y ETo', group: 'riego_clima', icon: CloudSun },
      {
        id: 'heladas',
        label: 'Control Heladas',
        description: 'Umbrales y alertas críticas',
        group: 'riego_clima',
        icon: ThermometerSnowflake,
        badgeText: alertaHeladaActiva ? 'ALERTA' : undefined,
      },
      { id: 'monitoreo', label: 'Plagas & Psa', description: 'Monitoreo sanitario', group: 'riego_clima', icon: Bug },

      // 3. Fenología & Cosecha (orden cronológico del ciclo del kiwi)
      { id: 'fenologia', label: 'Frío, GDD & Fenología', description: 'Horas frío y grados día', group: 'fenologia', icon: Snowflake },
      { id: 'brotacion', label: '% Brotación', description: 'Yemas brotadas y florales', group: 'fenologia', icon: Sprout },
      { id: 'botones', label: 'Botones Florales', description: 'Conteo pre-floración', group: 'fenologia', icon: Flower2 },
      { id: 'polinizacion', label: 'Polinización & Colmenas', description: 'Floración y sincronía', group: 'fenologia', icon: Bug },
      { id: 'cuaja_semillas', label: 'Cuaja & Semillas', description: 'Evaluación post-floración', group: 'fenologia', icon: CircleDot },
      { id: 'carga_raleo', label: 'Carga & Raleo', description: 'Ajuste de frutos por m²', group: 'fenologia', icon: Scissors },
      { id: 'cosecha', label: 'Cosecha & °Brix', description: 'Madurez y lotes SAG', group: 'fenologia', icon: Apple, badgeText: 'SAG' },

      // 4. Bodegas & Equipos
      {
        id: 'fitosanitarios',
        label: 'Bodega Fitosanitarios',
        description: 'Agroquímicos y fertilizantes',
        group: 'bodegas',
        icon: FlaskConical,
        badgeCount: lowStockFitoCount,
      },
      {
        id: 'triple_lavado',
        label: 'Triple Lavado',
        description: 'Envases y destino en bodega',
        group: 'bodegas',
        icon: Recycle,
      },
      {
        id: 'materiales',
        label: 'Materiales & Riego',
        description: 'Repuestos, alambres y polines',
        group: 'bodegas',
        icon: Wrench,
        badgeCount: lowStockMaterialesCount,
      },
      { id: 'maquinarias', label: 'Maquinarias', description: 'Equipos y mantenciones', group: 'bodegas', icon: Tractor },
      { id: 'calculadora', label: 'Calculadora', description: 'Dosis y mojamiento', group: 'bodegas', icon: Calculator },

      // 5. Informes & BPA
      { id: 'laboratorio', label: 'Laboratorio', description: 'Análisis de suelo, agua y foliar', group: 'informes', icon: FlaskConical },
      { id: 'auditoria', label: 'Auditoría & BPA', description: 'Cumplimiento SAG / GlobalGAP', group: 'informes', icon: ShieldCheck },
      { id: 'informe', label: 'Informes & PDF', description: 'Reportes oficiales exportables', group: 'informes', icon: FileText },
      {
        id: 'usuarios',
        label: isAdmin ? 'Equipo & Claves' : 'Mi Cuenta',
        description: isAdmin ? 'Usuarios y permisos' : 'Perfil y clave de acceso',
        group: 'informes',
        icon: Users,
      },
    ],
    [alertasProactivasCount, lowStockFitoCount, lowStockMaterialesCount, alertaHeladaActiva, isAdmin]
  );

  const activeItem = navItems.find((n) => n.id === activeTab) || navItems[0];
  const activeGroup = NAV_GROUPS.find((g) => g.id === activeItem.group) || NAV_GROUPS[0];

  const desktopNavRef = useRef<HTMLElement | null>(null);
  const userDropdownRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    } else {
      setMenuSearch('');
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        setOpenDesktopGroup(null);
        setUserDropdownOpen(false);
        return;
      }
      if (e.key === 'Escape') {
        setOpenDesktopGroup(null);
        setMobileMenuOpen(false);
        setUserDropdownOpen(false);
        setSearchOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (openDesktopGroup && desktopNavRef.current && !desktopNavRef.current.contains(target)) {
        setOpenDesktopGroup(null);
      }
      if (userDropdownOpen && userDropdownRef.current && !userDropdownRef.current.contains(target)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [openDesktopGroup, userDropdownOpen]);

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setOpenDesktopGroup(null);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setMenuSearch('');
  };

  const getGroupAlertMeta = (groupId: NavGroupId) => {
    const items = navItems.filter((n) => n.group === groupId);
    const totalCount = items.reduce((acc, it) => acc + (it.badgeCount || 0), 0);
    const hasFrostAlert = items.some((it) => it.badgeText === 'ALERTA');
    return { items, totalCount, hasFrostAlert };
  };

  const filteredSearchItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter((item) => {
      const grpLabel = NAV_GROUPS.find((g) => g.id === item.group)?.label.toLowerCase() || '';
      return (
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        grpLabel.includes(q)
      );
    });
  }, [menuSearch, navItems]);

  return (
    <>
      <header className="no-print bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 sticky top-0 z-40 transition-colors">
        {/* Fila 1: Identidad del fundo, ubicación actual, tema y cuenta */}
        <div className="bg-emerald-950 text-white px-safe pt-safe-bar pb-1.5 sm:pb-2 border-b border-emerald-900/60">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => handleSelectTab('dashboard')}
                className="w-7 h-7 rounded-lg bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-600/40 flex items-center justify-center text-emerald-100 shrink-0 cursor-pointer transition-colors"
                title="Ir a Resumen"
                aria-label="Ir a Resumen"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 20c4.5-2.2 7-6.2 7-11a14 14 0 0 0-7-4 14 14 0 0 0-7 4c0 4.8 2.5 8.8 7 11Z" />
                  <path d="M12 20V9" />
                  <path d="M12 13l3-2" />
                  <path d="M12 15l-3-2" />
                </svg>
              </button>
              <div className="min-w-0 flex items-center gap-1.5">
                <span className="font-bold tracking-tight text-xs sm:text-sm text-white truncate whitespace-nowrap">
                  {fundoNombre}
                </span>
                <span className="hidden lg:inline-flex items-center gap-1.5 text-emerald-200/70 text-[11px] whitespace-nowrap">
                  <ChevronRight className="w-3 h-3 opacity-50 shrink-0" />
                  <span>{activeGroup.label}</span>
                  <ChevronRight className="w-3 h-3 opacity-50 shrink-0" />
                  <span className="text-emerald-50 font-medium">{activeItem.label}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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

              {/* Selector de usuario */}
              <div className="relative" ref={userDropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    setUserDropdownOpen(!userDropdownOpen);
                    setOpenDesktopGroup(null);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Usuario activo y nivel de acceso"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="max-w-[82px] sm:max-w-[140px] truncate text-[11px] font-semibold">
                    {activeUser ? activeUser.nombre.split(' ')[0] : 'Sesión'}
                  </span>
                  <span className="hidden sm:inline text-emerald-200/60" aria-hidden="true">·</span>
                  <span className="hidden sm:inline text-[11px] text-emerald-100/85 font-normal">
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

        {/* Fila 2: Navegación única, limpia y ordenada (sin barras duplicadas) */}
        <div className="max-w-7xl mx-auto px-safe">
          <div className="flex items-center justify-between h-14 lg:h-12 gap-3">
            {/* Desktop: 5 menús desplegables limpios con indicador inferior */}
            <nav
              ref={desktopNavRef}
              aria-label="Navegación principal"
              className="hidden lg:flex items-center h-full gap-1 text-[13px]"
            >
              {NAV_GROUPS.map((grp) => {
                const { items, totalCount, hasFrostAlert } = getGroupAlertMeta(grp.id);
                const isActiveGroup = activeGroup.id === grp.id;
                const isOpen = openDesktopGroup === grp.id;

                return (
                  <div key={grp.id} className="relative h-full flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenDesktopGroup(isOpen ? null : grp.id);
                        setUserDropdownOpen(false);
                      }}
                      aria-expanded={isOpen}
                      className={`h-full px-3 flex items-center gap-1.5 whitespace-nowrap cursor-pointer border-b-2 transition-colors duration-150 ${
                        isActiveGroup
                          ? 'border-emerald-700 dark:border-emerald-400 text-emerald-950 dark:text-emerald-100 font-semibold'
                          : isOpen
                          ? 'border-stone-300 dark:border-stone-600 text-stone-900 dark:text-stone-100 font-medium'
                          : 'border-transparent text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 hover:border-stone-300 dark:hover:border-stone-700 font-medium'
                      }`}
                    >
                      <span>{grp.label}</span>
                      {hasFrostAlert && (
                        <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400" title="Alerta de helada activa">
                          !
                        </span>
                      )}
                      {totalCount > 0 && (
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          {totalCount}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 opacity-50 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 opacity-100' : ''
                        }`}
                      />
                    </button>

                    {/* Panel desplegable ordenado */}
                    {isOpen && (
                      <div className="absolute left-0 top-full mt-1 w-72 bg-white dark:bg-stone-900 rounded-xl shadow-lg border border-stone-200 dark:border-stone-800 p-1.5 z-50">
                        <div className="px-2.5 pt-1.5 pb-2 border-b border-stone-100 dark:border-stone-800 mb-1 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                          <span className="font-semibold text-stone-700 dark:text-stone-200">
                            {grp.label}
                          </span>
                          <span className="font-mono tabular-nums">
                            {items.length} módulos
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {items.map((item) => {
                            const Icon = item.icon;
                            const isCurrent = activeTab === item.id;
                            const isSelectiveEditable =
                              nivelAcceso === 'editor_selectivo' &&
                              activeUser &&
                              canEditTab(activeUser, item.id);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleSelectTab(item.id)}
                                className={`w-full px-2.5 py-2 rounded-lg text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                                  isCurrent
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                                    : 'text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800/80'
                                }`}
                              >
                                <Icon
                                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                                    isCurrent
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-stone-400 dark:text-stone-500'
                                  }`}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-xs truncate ${isCurrent ? 'font-bold' : 'font-semibold'}`}>
                                      {item.label}
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {isSelectiveEditable && (
                                        <Pencil className="w-3 h-3 text-sky-600 dark:text-sky-400" />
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
                                      {isCurrent && (
                                        <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                      )}
                                    </div>
                                  </div>
                                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-tight mt-0.5 truncate">
                                    {item.description}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            {/* Móvil / Tablet: botón Menú limpio + módulo actual */}
            <div className="lg:hidden flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-expanded={mobileMenuOpen}
                aria-label="Abrir menú de navegación"
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100 border border-stone-200 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Menu className="w-4 h-4 shrink-0" />
                <span>Menú</span>
              </button>
              <div className="min-w-0 leading-tight">
                <div className="text-[10px] font-medium text-stone-500 dark:text-stone-400 truncate">
                  {activeGroup.label}
                </div>
                <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200 truncate">
                  {activeItem.label}
                </div>
              </div>
            </div>

            {/* Acciones globales: Buscar, Alertas, Nueva Labor */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(true);
                  setOpenDesktopGroup(null);
                  setUserDropdownOpen(false);
                }}
                className="min-h-[44px] lg:min-h-[34px] min-w-[44px] lg:min-w-0 px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                title="Buscar módulo (Ctrl+K)"
                aria-label="Buscar módulo"
              >
                <Search className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" />
                <span className="hidden lg:inline text-[11px] font-medium">Buscar</span>
                <kbd className="hidden xl:inline text-[10px] font-mono text-stone-400 dark:text-stone-500 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded px-1">
                  Ctrl K
                </kbd>
              </button>

              <button
                type="button"
                onClick={onOpenAlertsModal}
                className={`min-h-[44px] lg:min-h-[34px] min-w-[44px] lg:min-w-[34px] px-2 rounded-lg border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                  lowStockCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700/80 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'bg-stone-50 dark:bg-stone-800/80 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
                title={lowStockCount > 0 ? `${lowStockCount} insumos bajo stock mínimo` : 'Sin alertas críticas'}
                aria-label={lowStockCount > 0 ? `${lowStockCount} insumos bajo stock mínimo` : 'Sin alertas críticas'}
              >
                <Bell className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" />
                {lowStockCount > 0 && (
                  <span className="px-1 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold leading-none">
                    {lowStockCount}
                  </span>
                )}
              </button>

              {canEditLabores && (
                <button
                  type="button"
                  onClick={onOpenNewLabor}
                  className="min-h-[44px] lg:min-h-[34px] px-3 sm:px-3.5 bg-emerald-800 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold text-xs rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
                  <span className="hidden sm:inline">Nueva Labor</span>
                  <span className="sm:hidden">Labor</span>
                </button>
              )}

              {!canEditCurrentTab ? (
                <span
                  className="hidden md:flex px-2 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-bold text-[11px] rounded-lg items-center gap-1 whitespace-nowrap shrink-0"
                  title="Modo Solo Lectura en esta pestaña"
                >
                  <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>Lectura</span>
                </span>
              ) : (
                nivelAcceso === 'editor_selectivo' && (
                  <span
                    className="hidden md:flex px-2 py-1.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-700/70 text-sky-900 dark:text-sky-200 font-bold text-[11px] rounded-lg items-center gap-1 whitespace-nowrap shrink-0"
                    title="Tienes permiso de edición habilitado en esta pestaña"
                  >
                    <Pencil className="w-3 h-3 text-sky-700 dark:text-sky-400 shrink-0" />
                    <span>Edición</span>
                  </span>
                )
              )}
            </div>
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
                <strong>Modo Solo Lectura activo:</strong> Puedes consultar mapas, calculadoras y reportes, pero no modificar datos.
              </span>
            )}
          </div>
        )}
      </header>

      {/* Drawer móvil lateral limpio con los 5 grupos ordenados */}
      {mobileMenuOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menú del huerto"
        >
          <div
            className="fixed inset-0 bg-stone-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[86vw] max-w-sm bg-white dark:bg-stone-900 h-full shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 bg-emerald-950 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="font-extrabold text-sm truncate">{fundoNombre}</div>
                <div className="text-[11px] text-emerald-300">Menú de módulos</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
                className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 border-b border-stone-100 dark:border-stone-800 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Ir a un módulo..."
                  className="w-full min-h-[44px] pl-9 pr-9 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {menuSearch && (
                  <button
                    type="button"
                    onClick={() => setMenuSearch('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-stone-400 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
              {menuSearch.trim() ? (
                filteredSearchItems.length === 0 ? (
                  <p className="text-center text-xs text-stone-500 dark:text-stone-400 py-8">
                    No encontramos módulos para "{menuSearch}".
                  </p>
                ) : (
                  <div className="space-y-1">
                    {filteredSearchItems.map((item) => {
                      const Icon = item.icon;
                      const isCurrent = activeTab === item.id;
                      const grpName = NAV_GROUPS.find((g) => g.id === item.group)?.shortLabel;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectTab(item.id)}
                          className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-emerald-800 text-white font-bold'
                              : 'text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 font-medium'
                          }`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'}`} />
                          <span className="text-xs truncate flex-1">{item.label}</span>
                          <span className={`text-[10px] whitespace-nowrap ${isCurrent ? 'text-emerald-200' : 'text-stone-400'}`}>
                            {grpName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )
              ) : (
                NAV_GROUPS.map((grp) => {
                  const items = navItems.filter((n) => n.group === grp.id);
                  return (
                    <section key={grp.id} className="space-y-1">
                      <h3 className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                        {grp.label}
                      </h3>
                      <div className="space-y-0.5">
                        {items.map((item) => {
                          const Icon = item.icon;
                          const isCurrent = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectTab(item.id)}
                              className={`w-full min-h-[44px] px-2.5 py-2 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-bold'
                                  : 'text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800/80 font-medium'
                              }`}
                            >
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isCurrent ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-400 dark:text-stone-500'
                                }`}
                              />
                              <span className="text-xs truncate flex-1">{item.label}</span>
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
                              {isCurrent && (
                                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              )}
            </div>

            <div className="p-3 border-t border-stone-100 dark:border-stone-800 space-y-1 shrink-0 pb-safe">
              <PWAInstallButton variant="menu" onAction={() => setMobileMenuOpen(false)} />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  window.dispatchEvent(new CustomEvent('pwa-check-update'));
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Buscar actualización</span>
                </span>
                {CLIENT_APP_BUILD_ID && (
                  <span className="text-[10px] font-mono text-stone-400">
                    {CLIENT_APP_BUILD_ID.slice(-6)}
                  </span>
                )}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Paleta de búsqueda rápida (Ctrl+K o botón Buscar) */}
      {searchOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Buscar módulo"
        >
          <div
            className="fixed inset-0 bg-stone-950/50 backdrop-blur-[2px]"
            onClick={() => setSearchOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-stone-100 dark:border-stone-800">
              <Search className="w-4 h-4 text-stone-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Buscar módulo (ej. riego, mapa, orden, brix, pozo)..."
                className="flex-1 bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Cerrar búsqueda"
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-0.5">
              {filteredSearchItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-stone-500 dark:text-stone-400">
                  No encontramos módulos con "{menuSearch}".
                </div>
              ) : (
                filteredSearchItems.map((item) => {
                  const Icon = item.icon;
                  const isCurrent = activeTab === item.id;
                  const grpLabel = NAV_GROUPS.find((g) => g.id === item.group)?.label;
                  return (
                    <button
                      key={`cmd-${item.id}`}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100'
                          : 'hover:bg-stone-50 dark:hover:bg-stone-800/80 text-stone-800 dark:text-stone-100'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isCurrent ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-400 dark:text-stone-500'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{item.label}</div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                          {item.description}
                        </div>
                      </div>
                      <span className="text-[10px] font-medium text-stone-400 dark:text-stone-500 whitespace-nowrap shrink-0">
                        {grpLabel}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
