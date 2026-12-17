import React, { useState, useEffect, useRef } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { ParcelasView } from './components/ParcelasView';
import { CosechaMadurezView } from './components/CosechaMadurezView';
import { OrdenesTrabajoView } from './components/OrdenesTrabajoView';
import { HorasFrioFenologiaView } from './components/HorasFrioFenologiaView';
import { LaboresView } from './components/LaboresView';
import { InventarioView } from './components/InventarioView';
import { FitosanitariosView } from './components/FitosanitariosView';
import { MaterialesRiegoView } from './components/MaterialesRiegoView';
import { PozoView } from './components/PozoView';
import { RiegoView } from './components/RiegoView';
import { MaquinariasView } from './components/MaquinariasView';
import { ClimaView } from './components/ClimaView';
import { ControlHeladasView } from './components/ControlHeladasView';
import { MonitoreoView } from './components/MonitoreoView';
import { CalculadoraView } from './components/CalculadoraView';
import { resolveClimaKc } from './utils/evapotranspiracion';
import { InformeOficialView } from './components/InformeOficialView';
import { UsuariosView } from './components/UsuariosView';
import { LoginView } from './components/LoginView';
import { ModalLabor } from './components/ModalLabor';
import { ModalExplotacion } from './components/ModalExplotacion';
import { AlertasStockModal } from './components/AlertasStockModal';
import { PolinizacionFloracionView } from './components/PolinizacionFloracionView';
import { LaboratorioView } from './components/LaboratorioView';
import { CumplimientoAuditoriaView } from './components/CumplimientoAuditoriaView';
import { PlanificacionTemporadasView } from './components/PlanificacionTemporadasView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  generarAlertasProactivasHuerto,
  isInsumoStockBajoActivo,
  getStockMinimoEnUnidadPrincipal,
} from './utils/alertasHuerto';

import { 
  getStoredExplotacion, 
  getStoredParcelas, 
  getStoredLabores, 
  getStoredInventario, 
  getStoredRegistrosPozo, 
  getStoredMaquinarias,
  getStoredRegistrosMantencion,
  getStoredLugares, 
  getStoredUsuarios, 
  getStoredActiveUserId, 
  getStoredMuestreosMadurez, 
  getStoredCosechasLote, 
  getStoredOrdenesTrabajo, 
  getStoredCondicionHorasFrio, 
  getStoredRegistrosTermicos,
  getStoredFenologia, 
  getStoredEstadosFenologicosPersonalizados,
  getStoredPolinizacion, 
  getStoredTurnosRiego,
  getStoredEventualidades,
  getStoredControlesHelada,
  getStoredConfigControlHeladas,
  getDefaultConfigControlHeladas,
  normalizeConfigControlHeladas,
  getStoredConfigAlertaUv,
  getDefaultConfigAlertaUv,
  normalizeConfigAlertaUv,
  getStoredMuestreosBrotacion,
  getStoredConteosBotones,
  getStoredSincroniasFlorales,
  getStoredAplicacionesPolen,
  getStoredPlanesCargaRaleo,
  getStoredEvaluacionesCuajaSemillas,
  getStoredLiquidacionesPacking,
  getStoredAnalisisLaboratorio,
  getStoredRegistrosEnvases,
  getStoredCalibracionesEquipo,
  getStoredAuditoriaManual,
  getStoredPlanillaBpa,
  createBlankPlanillaBpa,
  normalizePlanillaBpa,
  getStoredTareasHuerto,
  getStoredResumenesTemporada,
  resetStorageToDefaults,
  resetStorageToRealOrchard,
  stripDemoRecords,
  getBlankClima,
  cleanDemoSectoresRiego,
  saveStoredSectoresRiego
} from './utils/storage';
import { 
  loadDataFromCloud, 
  loadDataFromDeviceStorage,
  loadDataFromLocalStorage,
  measureStorageStats,
  saveDataToCloud,
  saveDataToLocalStorage
} from './services/cloudSync';
import { roundAgroDecimal } from './utils/numberPrecision';
import { normalizarCondicionHorasFrio } from './utils/agroClimaCalculos';
import {
  getChileTodayISO,
  isAutoRegistroTermico,
  syncTermicaDiariaAutomatica,
} from './utils/autoTermicaHuerto';
import {
  enrichRecordsOfflineDeterministic,
  enrichRecordsViaServerBatch,
  RetroactiveEnrichResult,
} from './utils/agroquimicosCatalogo';
import {
  clearPendingOfflineQueue,
  detectStateDiffChanges,
  loadOfflineBaseState,
  loadPendingSyncQueue,
  mergeStatesThreeWay,
  PendingSyncChange,
  saveOfflineBaseState,
  savePendingSyncQueue,
} from './utils/offlineSyncMerge';
import {
  aplicarDeduccionFefoInventario,
  construirPlanesDeduccionFefo,
  revertirDeduccionFefoInventario,
} from './utils/fefoInventario';
import { 
  ExplotacionAgricola, 
  Parcela, 
  RegistroLabor, 
  TipoLabor, 
  InsumoInventario, 
  RegistroExtraccionPozo,
  MaquinariaEquipo,
  RegistroMantencionMaquinaria,
  ClimaCondiciones,
  LugarPredio,
  UsuarioPredio,
  MuestreoMadurez,
  RegistroCosechaLote,
  OrdenTrabajoFitosanitaria,
  CondicionHorasFrio,
  RegistroTermicoHuerto,
  SeguimientoFenologico,
  EstadoFenologicoCatalogo,
  RegistroPolinizacion,
  MuestreoBrotacion,
  ConteoBotonesFlorales,
  SincroniaFloral,
  AplicacionPolenAsistido,
  PlanCargaRaleo,
  EvaluacionCuajaSemillas,
  TurnoRiego,
  EventualidadHuerto,
  ControlHeladaRegistro,
  ConfigControlHeladas,
  ConfigAlertaUv,
  NotificacionUv,
  LiquidacionPacking,
  AnalisisLaboratorio,
  RegistroEnvaseLimpio,
  CalibracionEquipo,
  TareaAgronomica,
  ResumenTemporada,
  PlanillaAuditoriaBPA,
  ModuloPestanaId,
  AppStateData
} from './types/campo';
import {
  browserSessionPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  activeFirebaseProjectId,
  auth,
  authPersistenceReady,
  googleAuthProvider,
} from './lib/firebase';
import {
  checkSharedMemberAccessFromFirestore,
  loadOrchardFromFirestore,
  loadSharedOrchardFromFirestore,
  saveSharedOrchardToFirestore,
  subscribeToSharedOrchard,
  syncSharedMembersToFirestore,
  syncUserProfileToFirestore,
} from './lib/firestoreSync';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  clearStoredSession,
  isBootstrappedAdminEmail,
  isValidEmailAddress,
  normalizeEmail,
  readStoredSession,
  resolveGoogleUserPredio,
  sanitizeSessionUser,
  setGlobalAuthInProgress,
  writeStoredSession,
} from './lib/sharedAccess';
import {
  canEditAppData,
  canEditTab,
  getEditableTabLabels,
  getNivelAcceso,
  getNivelAccesoMeta,
  getRolLabel,
  getTabLabel,
  isAdminUser,
} from './utils/permissions';
import { useTheme } from './hooks/useTheme';
import {
  HELADAS_CONFIG,
  buildNotificacionHelada,
  evaluarRiesgoSensorHelada,
  shouldDispatchAutoFrostNotification,
} from './config/heladasConfig';
import {
  broadcastFrostNotification,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserFrostNotification,
  subscribeFrostBroadcast,
} from './utils/notificacionesHelada';
import {
  CLIMA_LOCATION_EVENT,
  buildNotificacionUv,
  fetchGeoreferencedUvForecast,
  resolveOrchardGeoLocation,
  sendMobileUvNotification,
  sendServerTestUvPush,
  shouldTriggerDailyUvAlert,
  subscribeDeviceToWebPush,
} from './utils/uvAlertas';
import { fetchLiveOrchardWeather } from './utils/liveWeather';
import { BellRing, Check, KeyRound, Lock, RotateCcw, ShieldAlert, Snowflake, Sun, X } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const { theme, toggleTheme } = useTheme();

  // Estado Principal de Datos
  const [explotacion, setExplotacion] = useState<ExplotacionAgricola>(getStoredExplotacion);
  const [parcelas, setParcelas] = useState<Parcela[]>(getStoredParcelas);
  const [labores, setLabores] = useState<RegistroLabor[]>(getStoredLabores);
  const [inventario, setInventario] = useState<InsumoInventario[]>(getStoredInventario);
  const [registrosPozo, setRegistrosPozo] = useState<RegistroExtraccionPozo[]>(getStoredRegistrosPozo);
  const [maquinarias, setMaquinarias] = useState<MaquinariaEquipo[]>(getStoredMaquinarias);
  const [registrosMantencion, setRegistrosMantencion] = useState<RegistroMantencionMaquinaria[]>(getStoredRegistrosMantencion);
  const [lugares, setLugares] = useState<LugarPredio[]>(getStoredLugares);
  const [usuarios, setUsuarios] = useState<UsuarioPredio[]>(getStoredUsuarios);
  const [activeUserId, setActiveUserId] = useState<string>(getStoredActiveUserId);
  const [clima, setClima] = useState<ClimaCondiciones>(getBlankClima);

  const [muestreosMadurez, setMuestreosMadurez] = useState<MuestreoMadurez[]>(getStoredMuestreosMadurez);
  const [cosechasLote, setCosechasLote] = useState<RegistroCosechaLote[]>(getStoredCosechasLote);
  const [ordenesTrabajo, setOrdenesTrabajo] = useState<OrdenTrabajoFitosanitaria[]>(getStoredOrdenesTrabajo);
  const [horasFrio, setHorasFrio] = useState<CondicionHorasFrio>(getStoredCondicionHorasFrio);
  const [registrosTermicos, setRegistrosTermicos] = useState<RegistroTermicoHuerto[]>(getStoredRegistrosTermicos);
  const [fenologia, setFenologia] = useState<SeguimientoFenologico[]>(getStoredFenologia);
  const [estadosFenologicosCustom, setEstadosFenologicosCustom] = useState<EstadoFenologicoCatalogo[]>(
    getStoredEstadosFenologicosPersonalizados
  );
  const [polinizacion, setPolinizacion] = useState<RegistroPolinizacion[]>(getStoredPolinizacion);
  const [turnosRiego, setTurnosRiego] = useState<TurnoRiego[]>(getStoredTurnosRiego);
  const [eventualidades, setEventualidades] = useState<EventualidadHuerto[]>(getStoredEventualidades);
  const [controlesHelada, setControlesHelada] = useState<ControlHeladaRegistro[]>(getStoredControlesHelada);
  const [configControlHeladas, setConfigControlHeladas] = useState<ConfigControlHeladas>(
    getStoredConfigControlHeladas
  );
  const [alertaUvConfig, setAlertaUvConfig] = useState<ConfigAlertaUv>(
    getStoredConfigAlertaUv
  );
  const [muestreosBrotacion, setMuestreosBrotacion] = useState<MuestreoBrotacion[]>(getStoredMuestreosBrotacion);
  const [conteosBotones, setConteosBotones] = useState<ConteoBotonesFlorales[]>(getStoredConteosBotones);
  const [sincroniasFlorales, setSincroniasFlorales] = useState<SincroniaFloral[]>(getStoredSincroniasFlorales);
  const [aplicacionesPolen, setAplicacionesPolen] = useState<AplicacionPolenAsistido[]>(getStoredAplicacionesPolen);
  const [planesCargaRaleo, setPlanesCargaRaleo] = useState<PlanCargaRaleo[]>(getStoredPlanesCargaRaleo);
  const [evaluacionesCuajaSemillas, setEvaluacionesCuajaSemillas] = useState<EvaluacionCuajaSemillas[]>(getStoredEvaluacionesCuajaSemillas);
  const [liquidacionesPacking, setLiquidacionesPacking] = useState<LiquidacionPacking[]>(getStoredLiquidacionesPacking);
  const [analisisLaboratorio, setAnalisisLaboratorio] = useState<AnalisisLaboratorio[]>(getStoredAnalisisLaboratorio);
  const [registrosEnvases, setRegistrosEnvases] = useState<RegistroEnvaseLimpio[]>(getStoredRegistrosEnvases);
  const [calibracionesEquipo, setCalibracionesEquipo] = useState<CalibracionEquipo[]>(getStoredCalibracionesEquipo);
  const [auditoriaManual, setAuditoriaManual] = useState<Record<string, boolean>>(getStoredAuditoriaManual);
  const [planillaBpa, setPlanillaBpa] = useState<PlanillaAuditoriaBPA>(getStoredPlanillaBpa);
  const [tareasHuerto, setTareasHuerto] = useState<TareaAgronomica[]>(getStoredTareasHuerto);
  const [resumenesTemporada, setResumenesTemporada] = useState<ResumenTemporada[]>(getStoredResumenesTemporada);
  const [pendingOfflineQueue, setPendingOfflineQueue] = useState<PendingSyncChange[]>(() =>
    loadPendingSyncQueue()
  );
  const [pendingOfflineSync, setPendingOfflineSync] = useState<boolean>(
    () => loadPendingSyncQueue().length > 0
  );
  const pendingOfflineQueueRef = useRef<PendingSyncChange[]>(pendingOfflineQueue);
  pendingOfflineQueueRef.current = pendingOfflineQueue;
  const offlineBaseStateRef = useRef<AppStateData | null>(loadOfflineBaseState());

  // Estado de Sesión / Autenticación de Usuario
  const [currentUser, setCurrentUser] = useState<UsuarioPredio | null>(() => {
    const stored = readStoredSession();
    return stored ? stored.user : null;
  });

  // Estado de Autenticación Firebase & Cuota de Google Maps
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [unauthorizedGoogleEmail, setUnauthorizedGoogleEmail] = useState<string | null>(null);
  const googleLoginInFlightRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const unsubscribeFirestoreRef = useRef<(() => void) | null>(null);
  const pendingFirebaseProcessRef = useRef<{
    uid: string;
    explicit: boolean;
    promise: Promise<{ ok: boolean; error?: string }>;
  } | null>(null);
  const processFirebaseUserRef = useRef<
    (user: FirebaseUser, options?: { isExplicitLogin?: boolean }) => Promise<{ ok: boolean; error?: string }>
  >(async () => ({ ok: false }));
  const currentUserRef = useRef<UsuarioPredio | null>(currentUser);
  currentUserRef.current = currentUser;
  const usuariosRef = useRef<UsuarioPredio[]>(usuarios);
  usuariosRef.current = usuarios;
  const prevSyncedMemberEmailsRef = useRef<Set<string>>(new Set());
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [mapsKeyLoading, setMapsKeyLoading] = useState<boolean>(
    () => !import.meta.env.VITE_GOOGLE_MAPS_API_KEY
  );
  const [mapsKeyError, setMapsKeyError] = useState<string | null>(null);

  // Estado de Sincronización en la Nube
  const [syncState, setSyncState] = useState<'idle' | 'loading' | 'saving' | 'synced' | 'error' | 'offline'>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'loading'
  );
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [isLoadedInitially, setIsLoadedInitially] = useState(false);
  const isLoadedInitiallyRef = useRef<boolean>(false);
  isLoadedInitiallyRef.current = isLoadedInitially;
  const lastSyncedPayloadRef = useRef<string>('');
  const lastSyncedComparableRef = useRef<string>('');
  const skipNextRemoteSaveRef = useRef<boolean>(false);
  const firebaseSessionActiveRef = useRef<boolean>(false);
  const remoteHydratedRef = useRef<boolean>(false);

  const PARTIAL_CLOUD_DIRTY_KEY = 'fundo_partial_cloud_dirty_v1';
  const lastDomainComparableRef = useRef<string>('');
  const domainUpdatedAtRef = useRef<string>(
    loadDataFromLocalStorage()?.ultimaActualizacion || ''
  );

  const toComparableStateJson = (data: Partial<AppStateData>): string => {
    try {
      const { ultimaActualizacion: _ignored, ...rest } = data as Record<string, unknown>;
      return JSON.stringify(rest);
    } catch {
      return '';
    }
  };

  const toDomainComparableJson = (data: Partial<AppStateData>): string => {
    try {
      const {
        ultimaActualizacion: _u,
        clima: cRaw,
        activeUserId: _a,
        ...rest
      } = data as Record<string, unknown>;
      const climaObj = cRaw as ClimaCondiciones | undefined;
      return JSON.stringify({
        ...rest,
        climaConfigDomain: climaObj
          ? {
              kcCultivo: climaObj.kcCultivo,
              lluviaAnualManualPorAnio: climaObj.lluviaAnualManualPorAnio,
            }
          : undefined,
      });
    } catch {
      return '';
    }
  };
  const recordsSnapshotRef = useRef({ inventario, labores, ordenesTrabajo });
  recordsSnapshotRef.current = { inventario, labores, ordenesTrabajo };
  const autoEnrichedFingerprintRef = useRef<string>('');
  const autoEnrichRunningRef = useRef<boolean>(false);

  const termicaSnapshotRef = useRef({
    horasFrio,
    registrosTermicos,
    explotacion,
    parcelas,
    clima,
  });
  termicaSnapshotRef.current = {
    horasFrio,
    registrosTermicos,
    explotacion,
    parcelas,
    clima,
  };
  const autoTermicaRunningRef = useRef<boolean>(false);
  const lastAutoTermicaSigRef = useRef<string>('');
  const [isAutoSyncingTermica, setIsAutoSyncingTermica] = useState(false);
  const [termicaTickDay, setTermicaTickDay] = useState<string>(() => getChileTodayISO());
  const [climaGeoTick, setClimaGeoTick] = useState<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onGeoChanged = () => setClimaGeoTick((n) => n + 1);
    window.addEventListener(CLIMA_LOCATION_EVENT, onGeoChanged);
    return () => window.removeEventListener(CLIMA_LOCATION_EVENT, onGeoChanged);
  }, []);

  // Estados de Modales
  const [isLaborModalOpen, setIsLaborModalOpen] = useState(false);
  const [isAlertsModalOpen, setIsAlertsModalOpen] = useState(false);
  const [editingLabor, setEditingLabor] = useState<RegistroLabor | null>(null);
  const [defaultParcelaId, setDefaultParcelaId] = useState<string | undefined>(undefined);
  const [defaultTipoLabor, setDefaultTipoLabor] = useState<TipoLabor | undefined>(undefined);
  const [isExplotacionModalOpen, setIsExplotacionModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  // Modal de cambio de cuenta (siempre exige contraseña, nunca acceso directo)
  const [isSwitchUserModalOpen, setIsSwitchUserModalOpen] = useState(false);
  const [switchTargetUser, setSwitchTargetUser] = useState<UsuarioPredio | null>(null);
  const [switchIdentifier, setSwitchIdentifier] = useState('');
  const [switchPassword, setSwitchPassword] = useState('');
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [permissionErrorToast, setPermissionErrorToast] = useState<string | null>(null);

  const buildFullStateData = (): AppStateData => {
    const coreState: Omit<AppStateData, 'ultimaActualizacion'> = {
      explotacion,
      parcelas,
      labores,
      inventario,
      registrosPozo,
      maquinarias,
      registrosMantencion,
      lugares,
      usuarios,
      activeUserId,
      muestreosMadurez,
      cosechasLote,
      ordenesTrabajo,
      horasFrio: normalizarCondicionHorasFrio(horasFrio, registrosTermicos),
      registrosTermicos,
      fenologia,
      estadosFenologicosPersonalizados: estadosFenologicosCustom,
      polinizacion,
      muestreosBrotacion,
      conteosBotones,
      sincroniasFlorales,
      aplicacionesPolen,
      planesCargaRaleo,
      evaluacionesCuajaSemillas,
      turnosRiego,
      clima,
      eventualidades,
      controlesHelada,
      configControlHeladas,
      alertaUvConfig,
      liquidacionesPacking,
      analisisLaboratorio,
      registrosEnvases,
      calibracionesEquipo,
      auditoriaManual,
      planillaBpa,
      tareasHuerto,
      resumenesTemporada,
    };
    const domainJson = toDomainComparableJson(coreState);
    if (!lastDomainComparableRef.current) {
      lastDomainComparableRef.current = domainJson;
      if (!domainUpdatedAtRef.current) {
        domainUpdatedAtRef.current = new Date().toISOString();
      }
    } else if (domainJson && domainJson !== lastDomainComparableRef.current) {
      lastDomainComparableRef.current = domainJson;
      domainUpdatedAtRef.current = new Date().toISOString();
    }
    return {
      ...coreState,
      ultimaActualizacion: domainUpdatedAtRef.current || new Date().toISOString(),
    };
  };

  const applyHydratedState = (d: Partial<AppStateData>) => {
    if (d.explotacion) setExplotacion(d.explotacion);
    if (Array.isArray(d.parcelas)) setParcelas(d.parcelas);
    if (Array.isArray(d.labores)) setLabores(d.labores);
    if (Array.isArray(d.inventario)) setInventario(d.inventario);
    if (Array.isArray(d.registrosPozo)) setRegistrosPozo(d.registrosPozo);
    if (Array.isArray(d.maquinarias)) setMaquinarias(d.maquinarias);
    if (Array.isArray(d.registrosMantencion)) setRegistrosMantencion(d.registrosMantencion);
    if (Array.isArray(d.lugares)) setLugares(d.lugares);
    if (d.usuarios?.length) setUsuarios(d.usuarios);
    if (d.activeUserId) setActiveUserId(d.activeUserId);
    if (Array.isArray(d.muestreosMadurez)) setMuestreosMadurez(d.muestreosMadurez);
    if (Array.isArray(d.cosechasLote)) setCosechasLote(d.cosechasLote);
    if (Array.isArray(d.ordenesTrabajo)) setOrdenesTrabajo(d.ordenesTrabajo);
    const hydratedRegs = Array.isArray(d.registrosTermicos) ? d.registrosTermicos : registrosTermicos;
    if (Array.isArray(d.registrosTermicos)) setRegistrosTermicos(d.registrosTermicos);
    const normalizedHf = d.horasFrio ? normalizarCondicionHorasFrio(d.horasFrio, hydratedRegs) : undefined;
    if (normalizedHf) setHorasFrio(normalizedHf);
    if (Array.isArray(d.fenologia)) setFenologia(d.fenologia);
    if (Array.isArray(d.estadosFenologicosPersonalizados)) setEstadosFenologicosCustom(d.estadosFenologicosPersonalizados);
    if (Array.isArray(d.polinizacion)) setPolinizacion(d.polinizacion);
    if (Array.isArray(d.muestreosBrotacion)) setMuestreosBrotacion(d.muestreosBrotacion);
    if (Array.isArray(d.conteosBotones)) setConteosBotones(d.conteosBotones);
    if (Array.isArray(d.sincroniasFlorales)) setSincroniasFlorales(d.sincroniasFlorales);
    if (Array.isArray(d.aplicacionesPolen)) setAplicacionesPolen(d.aplicacionesPolen);
    if (Array.isArray(d.planesCargaRaleo)) setPlanesCargaRaleo(d.planesCargaRaleo);
    if (Array.isArray(d.evaluacionesCuajaSemillas)) setEvaluacionesCuajaSemillas(d.evaluacionesCuajaSemillas);
    if (Array.isArray(d.turnosRiego)) setTurnosRiego(d.turnosRiego);
    if (d.clima) setClima(d.clima);
    if (Array.isArray(d.eventualidades)) setEventualidades(d.eventualidades);
    if (Array.isArray(d.controlesHelada)) setControlesHelada(d.controlesHelada);
    if (d.configControlHeladas && typeof d.configControlHeladas === 'object') {
      setConfigControlHeladas(normalizeConfigControlHeladas(d.configControlHeladas));
    }
    if (d.alertaUvConfig && typeof d.alertaUvConfig === 'object') {
      setAlertaUvConfig(normalizeConfigAlertaUv(d.alertaUvConfig));
    }
    if (Array.isArray(d.liquidacionesPacking)) setLiquidacionesPacking(d.liquidacionesPacking);
    if (Array.isArray(d.analisisLaboratorio)) setAnalisisLaboratorio(d.analisisLaboratorio);
    if (Array.isArray(d.registrosEnvases)) setRegistrosEnvases(d.registrosEnvases);
    if (Array.isArray(d.calibracionesEquipo)) setCalibracionesEquipo(d.calibracionesEquipo);
    if (d.auditoriaManual && typeof d.auditoriaManual === 'object') setAuditoriaManual(d.auditoriaManual);
    if (d.planillaBpa && typeof d.planillaBpa === 'object') setPlanillaBpa(normalizePlanillaBpa(d.planillaBpa));
    if (Array.isArray(d.tareasHuerto)) setTareasHuerto(d.tareasHuerto);
    if (Array.isArray(d.resumenesTemporada)) setResumenesTemporada(d.resumenesTemporada);

    if (d.ultimaActualizacion) {
      domainUpdatedAtRef.current = d.ultimaActualizacion;
    }
    const hydratedDomainJson = toDomainComparableJson({
      ...buildFullStateFnRef.current(),
      ...d,
      ...(normalizedHf ? { horasFrio: normalizedHf } : {}),
    });
    if (hydratedDomainJson) {
      lastDomainComparableRef.current = hydratedDomainJson;
    }
  };

  const buildFullStateFnRef = useRef(buildFullStateData);
  buildFullStateFnRef.current = buildFullStateData;

  const refreshPendingQueue = (localSnapshot: AppStateData): PendingSyncChange[] => {
    if (!offlineBaseStateRef.current) {
      offlineBaseStateRef.current = localSnapshot;
      saveOfflineBaseState(localSnapshot);
      setPendingOfflineQueue([]);
      clearPendingOfflineQueue();
      setPendingOfflineSync(false);
      return [];
    }
    const queue = detectStateDiffChanges(
      offlineBaseStateRef.current,
      localSnapshot,
      currentUserRef.current?.nombre
    );
    pendingOfflineQueueRef.current = queue;
    setPendingOfflineQueue(queue);
    savePendingSyncQueue(queue);
    setPendingOfflineSync(queue.length > 0);
    return queue;
  };

  const markCloudSyncedBase = (syncedState: AppStateData) => {
    offlineBaseStateRef.current = syncedState;
    saveOfflineBaseState(syncedState);
    pendingOfflineQueueRef.current = [];
    setPendingOfflineQueue([]);
    clearPendingOfflineQueue();
    setPendingOfflineSync(false);
  };

  const fetchLatestRemoteState = async (): Promise<AppStateData | null> => {
    const currentFbUser = auth.currentUser || firebaseUser;
    if (currentFbUser) {
      try {
        const token = await currentFbUser.getIdToken();
        const [sharedFirestoreState, sqlRes] = await Promise.all([
          loadSharedOrchardFromFirestore().catch(() => null),
          fetch('/api/orchard/state', {
            headers: { Authorization: `Bearer ${token}` },
          })
            .then(async (r) => (r.ok ? r.json().catch(() => null) : null))
            .catch(() => null),
        ]);
        const sqlState =
          sqlRes?.snapshot && typeof sqlRes.snapshot === 'object'
            ? (sqlRes.snapshot as AppStateData)
            : null;
        return pickNewestState(sharedFirestoreState, sqlState);
      } catch {
        return null;
      }
    }
    const cloudRes = await loadDataFromCloud().catch(() => ({ data: null }));
    return cloudRes?.data && cloudRes.data.explotacion ? cloudRes.data : null;
  };

  const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(fallback), timeoutMs);
      promise
        .then((val) => {
          clearTimeout(timer);
          resolve(val);
        })
        .catch(() => {
          clearTimeout(timer);
          resolve(fallback);
        });
    });

  const fetchWithTimeout = async (
    url: string,
    init: RequestInit,
    timeoutMs = 6500
  ): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        ...init,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  const translateFirebaseAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return host
        ? `El dominio "${host}" aún no está autorizado en el proyecto Firebase activo ("${activeFirebaseProjectId}"). Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
        : `Este dominio aún no está autorizado en el proyecto Firebase activo ("${activeFirebaseProjectId}").`;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Se cerró la ventana de Google antes de completar el ingreso.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Tu navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes e intenta nuevamente.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'El inicio de sesión con Google no está habilitado en este proyecto Firebase.';
    }
    if (code === 'auth/user-disabled') {
      return 'Esta cuenta de Google fue deshabilitada en el sistema de acceso.';
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'Ya existe una cuenta registrada con este correo usando otro método de acceso.';
    }
    if (code === 'auth/web-storage-unsupported') {
      return 'Tu navegador bloqueó el almacenamiento de sesión requerido para iniciar con Google.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Sin conexión a internet para verificar tu cuenta Google.';
    }
    if (code === 'auth/internal-error') {
      return 'Error temporal de autenticación con Google. Intenta nuevamente en unos segundos.';
    }
    return err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
  };

  const handleGoogleLogin = async (): Promise<{ ok: boolean; error?: string }> => {
    if (googleLoginInFlightRef.current) {
      return { ok: false, error: 'Ya hay un inicio de sesión con Google en curso.' };
    }
    googleLoginInFlightRef.current = true;
    setGlobalAuthInProgress(true);
    setGoogleAuthLoading(true);
    setUnauthorizedGoogleEmail(null);
    try {
      await authPersistenceReady.catch(() => {});
      await setPersistence(auth, browserSessionPersistence).catch((err) => {
        console.warn('No se pudo activar persistencia por sesión:', err);
      });
      const credential = await signInWithPopup(auth, googleAuthProvider);
      if (!credential?.user) {
        return { ok: false, error: 'Google no devolvió datos de la cuenta. Intenta nuevamente.' };
      }
      firebaseSessionActiveRef.current = true;
      setFirebaseUser(credential.user);
      const authResult = await processFirebaseUserRef.current(credential.user, {
        isExplicitLogin: true,
      });
      return authResult;
    } catch (err) {
      return { ok: false, error: translateFirebaseAuthError(err) };
    } finally {
      googleLoginInFlightRef.current = false;
      setGlobalAuthInProgress(false);
      setGoogleAuthLoading(false);
    }
  };

  // Defensa de Cuota Google Maps + Resolución resiliente de API Key del cliente
  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const mapsFetchInFlightRef = useRef<Promise<void> | null>(null);

  const fetchMapsClientConfig = async (retries = 5) => {
    if (mapsFetchInFlightRef.current) {
      return mapsFetchInFlightRef.current;
    }

    const run = async () => {
      const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
      if (envKey) {
        setMapsApiKey(envKey);
        setMapsKeyLoading(false);
        setMapsKeyError(null);
        return;
      }

      setMapsKeyLoading(true);
      setMapsKeyError(null);

      const delays = [0, 800, 1800, 3500, 5000];
      let serverRespondedWithoutKey = false;

      for (let attempt = 0; attempt < retries; attempt++) {
        const waitMs = delays[Math.min(attempt, delays.length - 1)];
        if (waitMs > 0) {
          await new Promise((r) => setTimeout(r, waitMs));
        }
        try {
          const res = await fetch(`/api/maps-client-config?_t=${Date.now()}`, {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const contentType = res.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) {
            throw new Error('Respuesta no JSON desde /api/maps-client-config');
          }
          const data = await res.json();
          if (data?.apiKey && typeof data.apiKey === 'string' && data.apiKey.trim()) {
            setMapsApiKey(data.apiKey.trim());
            setMapsKeyLoading(false);
            setMapsKeyError(null);
            return;
          }
          serverRespondedWithoutKey = true;
          break;
        } catch (err) {
          console.warn(`Intento ${attempt + 1} al obtener clave Google Maps falló:`, err);
        }
      }

      setMapsKeyLoading(false);
      setMapsKeyError(
        serverRespondedWithoutKey
          ? 'El servidor aún no tiene configurada GOOGLE_MAPS_API_KEY o VITE_GOOGLE_MAPS_API_KEY.'
          : 'No se pudo obtener la clave de Google Maps desde el servidor.'
      );
    };

    const promise = run().finally(() => {
      mapsFetchInFlightRef.current = null;
    });
    mapsFetchInFlightRef.current = promise;
    return promise;
  };

  useEffect(() => {
    if (!mapsApiKey) {
      void fetchMapsClientConfig(5);
    } else {
      setMapsKeyLoading(false);
    }
  }, []);

  // Reintento automático al abrir Cuarteles & Mapa si la clave aún no se cargó
  useEffect(() => {
    if (activeTab === 'parcelas' && !mapsApiKey && !mapsKeyLoading) {
      void fetchMapsClientConfig(4);
    }
  }, [activeTab, mapsApiKey]);

  // Monitoreo de red del navegador (Offline / Online) con auto-sincronización al volver la señal
  useEffect(() => {
    const onOffline = () => setSyncState('offline');
    const onOnline = () => {
      setSyncState((prev) => (prev === 'offline' ? 'idle' : prev));
      if (!mapsApiKey) {
        void fetchMapsClientConfig(4);
      }
      if (pendingOfflineSync || pendingOfflineQueueRef.current.length > 0) {
        void handleForceSync();
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [mapsApiKey, pendingOfflineSync]);

  const parseTimestampMs = (iso?: string): number => {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  };

  const pickNewestState = (
    a: AppStateData | null,
    b: AppStateData | null
  ): AppStateData | null => {
    if (a && !b) return a;
    if (b && !a) return b;
    if (!a && !b) return null;
    const tsA = parseTimestampMs(a?.ultimaActualizacion);
    const tsB = parseTimestampMs(b?.ultimaActualizacion);
    return tsB > tsA ? b : a;
  };

  // Reconciliación temprana con IndexedDB por si localStorage alcanzó su límite de cuota o quedó atrás
  useEffect(() => {
    let active = true;
    void loadDataFromDeviceStorage()
      .then((deviceData) => {
        if (!active || !deviceData || !deviceData.explotacion || remoteHydratedRef.current) {
          return;
        }
        const lsData = loadDataFromLocalStorage();
        const tsDevice = parseTimestampMs(deviceData.ultimaActualizacion);
        const tsLs = parseTimestampMs(lsData?.ultimaActualizacion);
        const currentLocal = buildFullStateFnRef.current();
        const deviceDiffers =
          toDomainComparableJson(deviceData) !== toDomainComparableJson(currentLocal);

        if ((!lsData && deviceDiffers) || tsDevice > tsLs) {
          if (isLoadedInitiallyRef.current) {
            skipNextRemoteSaveRef.current = true;
          }
          applyHydratedState(deviceData);
          refreshPendingQueue(deviceData);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  processFirebaseUserRef.current = async (
    user: FirebaseUser,
    options?: { isExplicitLogin?: boolean }
  ): Promise<{ ok: boolean; error?: string }> => {
    const isExplicit = Boolean(options?.isExplicitLogin);
    const existingPending = pendingFirebaseProcessRef.current;
    if (existingPending && existingPending.uid === user.uid && (!isExplicit || existingPending.explicit)) {
      return existingPending.promise;
    }

    const run = async (): Promise<{ ok: boolean; error?: string }> => {
      if (!isMountedRef.current) return { ok: false };

      if (unsubscribeFirestoreRef.current) {
        unsubscribeFirestoreRef.current();
        unsubscribeFirestoreRef.current = null;
      }

      const existingSession = readStoredSession();
      const allowSessionEntry =
        isExplicit ||
        googleLoginInFlightRef.current ||
        existingSession?.method === 'google';

      if (!allowSessionEntry) {
        // Nunca entrar automáticamente por sesión residual tras recarga, nueva pestaña o actualización
        firebaseSessionActiveRef.current = false;
        setFirebaseUser(null);
        setUnauthorizedGoogleEmail(null);
        if (!existingSession) {
          setCurrentUser(null);
        }
        await signOut(auth).catch(() => {});
        if (isMountedRef.current) {
          setSyncState('idle');
          setIsLoadedInitially(true);
        }
        return { ok: false };
      }

      const userEmailNorm = normalizeEmail(user.email);
      if (!user.emailVerified || !userEmailNorm) {
        const displayErr =
          'Tu cuenta Google debe tener el correo verificado para acceder al huerto.';
        setUnauthorizedGoogleEmail(userEmailNorm || 'correo-no-verificado');
        setCurrentUser(null);
        clearStoredSession();
        setIsLoadedInitially(true);
        await signOut(auth).catch(() => {});
        return { ok: false, error: displayErr };
      }

      const isBootAdmin = isBootstrappedAdminEmail(userEmailNorm);

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const offlineResolution = resolveGoogleUserPredio({
          uid: user.uid,
          email: userEmailNorm,
          displayName: user.displayName,
          usuarios: usuariosRef.current,
        });
        if (offlineResolution.authorized) {
          const safeUser = sanitizeSessionUser(offlineResolution.user);
          setUnauthorizedGoogleEmail(null);
          setCurrentUser(safeUser);
          setActiveUserId(safeUser.id);
          writeStoredSession(safeUser, 'google');
          setSyncState('offline');
          setIsLoadedInitially(true);
          return { ok: true };
        }
        setUnauthorizedGoogleEmail(userEmailNorm);
        setCurrentUser(null);
        clearStoredSession();
        setSyncState('offline');
        setIsLoadedInitially(true);
        return {
          ok: false,
          error: 'Sin conexión a internet para verificar permisos de esta cuenta Google.',
        };
      }

      setSyncState('loading');
      try {
        void syncUserProfileToFirestore(user).catch((err) => {
          console.warn('Perfil de usuario Firestore diferido:', err);
        });

        const token = await withTimeout(user.getIdToken(), 8000, '');
        if (!token) {
          throw new Error('Tiempo de espera agotado al validar tu credencial con Google.');
        }

        const [memberAccess, sqlRes] = await Promise.all([
          isBootAdmin
            ? Promise.resolve({ activo: true, role: 'administrador' as const })
            : withTimeout(
                checkSharedMemberAccessFromFirestore(userEmailNorm).catch(() => null),
                6500,
                null
              ),
          fetchWithTimeout(
            '/api/orchard/state',
            {
              headers: { Authorization: `Bearer ${token}` },
            },
            6500
          )
            .then(async (r) => {
              const body = await r.json().catch(() => null);
              return { status: r.status, ok: r.ok, body };
            })
            .catch(() => null),
        ]);

        if (!isMountedRef.current) return { ok: false };

        const cloudSqlAuthorized = Boolean(sqlRes?.ok && sqlRes?.body?.access?.authorized);
        const firestoreMemberAllowed = Boolean(memberAccess && memberAccess.activo);
        const localMemberMatch = usuariosRef.current.some(
          (u) => normalizeEmail(u.email) === userEmailNorm
        );

        if (!isBootAdmin && !firestoreMemberAllowed && !cloudSqlAuthorized && !localMemberMatch) {
          setUnauthorizedGoogleEmail(userEmailNorm);
          setCurrentUser(null);
          clearStoredSession();
          setSyncState('idle');
          setIsLoadedInitially(true);
          return {
            ok: false,
            error: `El correo ${userEmailNorm} aún no está autorizado en Equipo & Claves.`,
          };
        }

        const sqlState =
          sqlRes?.ok && sqlRes?.body?.snapshot && typeof sqlRes.body.snapshot === 'object'
            ? (sqlRes.body.snapshot as AppStateData)
            : null;

        const sharedFirestoreState = await withTimeout(
          loadSharedOrchardFromFirestore().catch((err) => {
            console.warn('No se pudo leer huerto compartido Firestore:', err);
            return null;
          }),
          7000,
          null
        );

        let legacyFirestoreState: AppStateData | null = null;
        let jsonBinRes: { data: AppStateData | null; offline?: boolean } = { data: null };
        if (!sharedFirestoreState && !sqlState && isBootAdmin) {
          [legacyFirestoreState, jsonBinRes] = await Promise.all([
            withTimeout(loadOrchardFromFirestore(user.uid).catch(() => null), 4500, null),
            withTimeout(
              loadDataFromCloud().catch(() => ({ data: null, offline: false })),
              4500,
              { data: null, offline: false }
            ),
          ]);
        }

        if (!isMountedRef.current) return { ok: false };

        const jsonBinState =
          jsonBinRes?.data && typeof jsonBinRes.data === 'object'
            ? (jsonBinRes.data as AppStateData)
            : null;

        let remoteState = pickNewestState(sharedFirestoreState, sqlState);
        if (!remoteState && isBootAdmin) {
          remoteState = pickNewestState(legacyFirestoreState, jsonBinState);
        }

        const effectiveUsuarios =
          remoteState?.usuarios && remoteState.usuarios.length > 0
            ? remoteState.usuarios
            : usuariosRef.current;

        const accessResolution = resolveGoogleUserPredio({
          uid: user.uid,
          email: userEmailNorm,
          displayName: user.displayName,
          usuarios: effectiveUsuarios,
          firestoreMemberRole: memberAccess?.activo ? memberAccess.role : null,
        });

        if (!accessResolution.authorized) {
          setUnauthorizedGoogleEmail(userEmailNorm);
          setCurrentUser(null);
          clearStoredSession();
          setSyncState('idle');
          setIsLoadedInitially(true);
          return {
            ok: false,
            error: `El correo ${userEmailNorm} no tiene acceso habilitado en este fundo.`,
          };
        }

        const safeSessionUser = sanitizeSessionUser(accessResolution.user);
        setUnauthorizedGoogleEmail(null);
        setCurrentUser(safeSessionUser);
        setActiveUserId(safeSessionUser.id);
        setUsuarios((prev) => {
          const base = effectiveUsuarios.length > 0 ? effectiveUsuarios : prev;
          if (base.some((u) => normalizeEmail(u.email) === userEmailNorm)) return base;
          return [accessResolution.user, ...base];
        });
        writeStoredSession(safeSessionUser, 'google');

        const userCanWriteShared = canEditAppData(accessResolution.user);

        if (remoteState && remoteState.explotacion) {
          let cloudCleanNeeded = false;
          try {
            cloudCleanNeeded = localStorage.getItem('huerto_real_cloud_cleaned_v2') !== 'true';
          } catch {}

          const cleanRemoteState = cloudCleanNeeded ? stripDemoRecords(remoteState) : remoteState;
          if (cloudCleanNeeded && userCanWriteShared) {
            cleanDemoSectoresRiego();
            try {
              localStorage.setItem('huerto_real_cloud_cleaned_v2', 'true');
            } catch {}
          }

          if (isAdminUser(accessResolution.user)) {
            void syncSharedMembersToFirestore(
              user,
              cleanRemoteState.usuarios || usuariosRef.current
            ).catch((err) => console.warn('Sincronización inicial de miembros diferida:', err));
          }

          if ((!sharedFirestoreState && isBootAdmin) || (cloudCleanNeeded && userCanWriteShared)) {
            void Promise.allSettled([
              saveSharedOrchardToFirestore(user, cleanRemoteState),
              fetchWithTimeout(
                '/api/orchard/state',
                {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({ stateData: cleanRemoteState }),
                },
                7000
              ),
            ]);
          }

          let stateToApply = cleanRemoteState;
          let hadPendingOfflineChanges = false;
          const backendsDiverged =
            Boolean(sharedFirestoreState && sqlState) &&
            toDomainComparableJson(sharedFirestoreState!) !== toDomainComparableJson(sqlState!);

          if (userCanWriteShared) {
            const localPendingSnapshot = await loadDataFromDeviceStorage().catch(() => null);
            const hasQueuedLocal = pendingOfflineQueueRef.current.length > 0;
            const hasDiffFromBase = Boolean(
              localPendingSnapshot?.explotacion &&
                offlineBaseStateRef.current &&
                detectStateDiffChanges(offlineBaseStateRef.current, localPendingSnapshot).length > 0
            );
            const hasNewerLocalTs = Boolean(
              localPendingSnapshot?.explotacion &&
                parseTimestampMs(localPendingSnapshot.ultimaActualizacion) >
                  parseTimestampMs(cleanRemoteState.ultimaActualizacion)
            );
            const hasPartialDirty = (() => {
              try {
                return localStorage.getItem(PARTIAL_CLOUD_DIRTY_KEY) === 'true';
              } catch {
                return false;
              }
            })();

            if (
              localPendingSnapshot?.explotacion &&
              (hasQueuedLocal || hasDiffFromBase || hasNewerLocalTs || hasPartialDirty)
            ) {
              stateToApply = mergeStatesThreeWay(
                offlineBaseStateRef.current || cleanRemoteState,
                localPendingSnapshot,
                cleanRemoteState,
                { canManageUsers: isAdminUser(accessResolution.user) }
              );
              hadPendingOfflineChanges =
                toDomainComparableJson(stateToApply) !== toDomainComparableJson(cleanRemoteState);
            }
          }

          if (hadPendingOfflineChanges || (backendsDiverged && userCanWriteShared)) {
            const syncResults = await Promise.allSettled([
              saveSharedOrchardToFirestore(user, stateToApply),
              fetchWithTimeout(
                '/api/orchard/state',
                {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({ stateData: stateToApply }),
                },
                7000
              ).then((r) => {
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
              }),
            ]);
            const allTargetsHealed = syncResults.every((r) => r.status === 'fulfilled');
            try {
              if (allTargetsHealed) {
                localStorage.removeItem(PARTIAL_CLOUD_DIRTY_KEY);
              } else {
                localStorage.setItem(PARTIAL_CLOUD_DIRTY_KEY, 'true');
              }
            } catch {}
          }

          remoteHydratedRef.current = true;
          const serialized = JSON.stringify(stateToApply);
          lastSyncedPayloadRef.current = serialized;
          lastSyncedComparableRef.current = toComparableStateJson(stateToApply);
          if (isLoadedInitiallyRef.current) {
            skipNextRemoteSaveRef.current = true;
          }
          applyHydratedState(stateToApply);
          saveDataToLocalStorage(stateToApply);
          markCloudSyncedBase(stateToApply);
          setSyncState('synced');
          setLastSyncTime(
            new Date().toLocaleTimeString('es-CL', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        } else if (isBootAdmin) {
          const seedState = buildFullStateData();
          void syncSharedMembersToFirestore(user, seedState.usuarios || usuariosRef.current).catch(
            (err) => console.warn('Error inicializando lista de miembros:', err)
          );
          remoteHydratedRef.current = true;
          lastSyncedPayloadRef.current = JSON.stringify(seedState);
          lastSyncedComparableRef.current = toComparableStateJson(seedState);
          await Promise.allSettled([
            saveSharedOrchardToFirestore(user, seedState),
            fetchWithTimeout(
              '/api/orchard/state',
              {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ stateData: seedState }),
              },
              7000
            ),
          ]);
          markCloudSyncedBase(seedState);
          setSyncState('synced');
        } else {
          setSyncState('synced');
        }

        unsubscribeFirestoreRef.current = subscribeToSharedOrchard(
          (incomingState) => {
            if (!isMountedRef.current) return;
            const incomingSerialized = JSON.stringify(incomingState);
            const incomingComparable = toComparableStateJson(incomingState);
            if (
              incomingSerialized === lastSyncedPayloadRef.current ||
              (incomingComparable !== '' && incomingComparable === lastSyncedComparableRef.current)
            ) {
              return;
            }

            const currentLocal = buildFullStateFnRef.current();
            const localChanges = offlineBaseStateRef.current
              ? detectStateDiffChanges(
                  offlineBaseStateRef.current,
                  currentLocal,
                  currentUserRef.current?.nombre
                )
              : pendingOfflineQueueRef.current;

            const hasLocalUnpushed =
              (localChanges.length > 0 || pendingOfflineQueueRef.current.length > 0) &&
              canEditAppData(currentUserRef.current);

            if (hasLocalUnpushed) {
              const merged = mergeStatesThreeWay(
                offlineBaseStateRef.current,
                currentLocal,
                incomingState,
                { canManageUsers: isAdminUser(currentUserRef.current) }
              );
              offlineBaseStateRef.current = incomingState;
              saveOfflineBaseState(incomingState);

              if (toComparableStateJson(merged) !== toComparableStateJson(currentLocal)) {
                if (isLoadedInitiallyRef.current) {
                  skipNextRemoteSaveRef.current = true;
                }
                applyHydratedState(merged);
              }
              saveDataToLocalStorage(merged);
              const nextQueue = refreshPendingQueue(merged);

              if (typeof navigator === 'undefined' || navigator.onLine !== false) {
                void persistAllTargets(merged).then((status) => {
                  if (!isMountedRef.current) return;
                  if (status === 'synced') {
                    markCloudSyncedBase(merged);
                    setSyncState('synced');
                    setLastSyncTime(
                      new Date().toLocaleTimeString('es-CL', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })
                    );
                  } else {
                    setSyncState(status);
                    if (nextQueue.length > 0) {
                      setPendingOfflineSync(true);
                    }
                  }
                });
              } else {
                setSyncState('offline');
              }
              return;
            }

            remoteHydratedRef.current = true;
            lastSyncedPayloadRef.current = incomingSerialized;
            lastSyncedComparableRef.current = incomingComparable;
            if (isLoadedInitiallyRef.current) {
              skipNextRemoteSaveRef.current = true;
            }
            applyHydratedState(incomingState);
            saveDataToLocalStorage(incomingState);
            markCloudSyncedBase(incomingState);
            setSyncState('synced');
            setLastSyncTime(
              new Date().toLocaleTimeString('es-CL', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
          },
          (err) => {
            console.warn('Error en suscripción en vivo Firestore:', err.message);
            if (isMountedRef.current) {
              setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
            }
          }
        );

        return { ok: true };
      } catch (err) {
        console.warn('Error sincronizando usuario Firebase:', err);
        if (isMountedRef.current) {
          setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
        }
        return { ok: false, error: translateFirebaseAuthError(err) };
      } finally {
        if (isMountedRef.current) setIsLoadedInitially(true);
      }
    };

    const promise = run().finally(() => {
      if (pendingFirebaseProcessRef.current?.promise === promise) {
        pendingFirebaseProcessRef.current = null;
      }
    });
    pendingFirebaseProcessRef.current = { uid: user.uid, explicit: isExplicit, promise };
    return promise;
  };

  // Autenticación Firebase + Sincronización Compartida con Firestore y Cloud SQL
  useEffect(() => {
    isMountedRef.current = true;
    let unsubscribeAuth: (() => void) | null = null;
    let cancelled = false;

    void authPersistenceReady.finally(() => {
      if (cancelled || !isMountedRef.current) return;
      unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
        if (!isMountedRef.current) return;
        if (!user) {
          if (unsubscribeFirestoreRef.current) {
            unsubscribeFirestoreRef.current();
            unsubscribeFirestoreRef.current = null;
          }
          firebaseSessionActiveRef.current = false;
          setFirebaseUser(null);
          setUnauthorizedGoogleEmail(null);
          const stored = readStoredSession();
          if (stored?.method === 'google' && !googleLoginInFlightRef.current) {
            setCurrentUser(null);
            clearStoredSession();
          }
          setIsLoadedInitially(true);
          return;
        }

        firebaseSessionActiveRef.current = true;
        setFirebaseUser(user);
        await processFirebaseUserRef.current(user, {
          isExplicitLogin: googleLoginInFlightRef.current,
        });
      });
    });

    return () => {
      cancelled = true;
      isMountedRef.current = false;
      if (unsubscribeAuth) unsubscribeAuth();
      if (unsubscribeFirestoreRef.current) {
        unsubscribeFirestoreRef.current();
        unsubscribeFirestoreRef.current = null;
      }
    };
  }, []);

  // Sincronización automática de la lista blanca de correos Google cuando el Admin edita Equipo & Claves
  useEffect(() => {
    const currentFbUser = auth.currentUser || firebaseUser;
    if (!currentFbUser || !isLoadedInitially || !isAdminUser(currentUser)) return;

    const nextEmailSet = new Set<string>([BOOTSTRAPPED_ADMIN_EMAIL]);
    for (const u of usuarios) {
      const norm = normalizeEmail(u.email);
      if (isValidEmailAddress(norm)) {
        nextEmailSet.add(norm);
      }
    }

    const revoked: string[] = [];
    for (const prevEmail of prevSyncedMemberEmailsRef.current) {
      if (!nextEmailSet.has(prevEmail)) {
        revoked.push(prevEmail);
      }
    }
    prevSyncedMemberEmailsRef.current = nextEmailSet;

    void syncSharedMembersToFirestore(currentFbUser, usuarios, revoked).catch((err) => {
      console.warn('No se pudo actualizar lista de miembros Google:', err);
    });
  }, [usuarios, firebaseUser, currentUser, isLoadedInitially]);

  // 1. CARGA INICIAL DESDE LA NUBE (JSONBin.io cuando no hay sesión Firebase hidratada)
  useEffect(() => {
    let isMounted = true;
    async function inicializarNube() {
      await auth.authStateReady().catch(() => {});
      if (!isMounted || firebaseSessionActiveRef.current || remoteHydratedRef.current || auth.currentUser) {
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const offlineDeviceData = await loadDataFromDeviceStorage();
        if (isMounted && offlineDeviceData && offlineDeviceData.explotacion && !remoteHydratedRef.current) {
          applyHydratedState(offlineDeviceData);
        }
        if (isMounted) {
          setSyncState('offline');
          setIsLoadedInitially(true);
        }
        return;
      }

      if (!firebaseSessionActiveRef.current) {
        setSyncState('loading');
      }

      try {
        const result = await loadDataFromCloud();
        if (!isMounted) return;

        // No sobrescribir si Firebase/Cloud SQL ya hidrató el huerto del usuario
        if (firebaseSessionActiveRef.current || remoteHydratedRef.current || auth.currentUser) {
          return;
        }

        if (result.offline) {
          setSyncState('offline');
          return;
        }

        if (result.data && result.data.explotacion) {
          let cloudCleanNeeded = false;
          try {
            cloudCleanNeeded = localStorage.getItem('huerto_real_cloud_cleaned_v2') !== 'true';
          } catch (e) {}

          const d = cloudCleanNeeded ? stripDemoRecords(result.data) : result.data;
          let finalJsonBinState = d;
          let shouldPushMergedToJsonBin = false;
          if (result.source === 'cloud') {
            const localSnap = await loadDataFromDeviceStorage().catch(() => null);
            const hasQueuedLocal = pendingOfflineQueueRef.current.length > 0;
            const hasDiffFromBase = Boolean(
              localSnap?.explotacion &&
                offlineBaseStateRef.current &&
                detectStateDiffChanges(offlineBaseStateRef.current, localSnap).length > 0
            );
            const hasNewerLocalTs = Boolean(
              localSnap?.explotacion &&
                parseTimestampMs(localSnap.ultimaActualizacion) >
                  parseTimestampMs(d.ultimaActualizacion)
            );
            if (localSnap?.explotacion && (hasQueuedLocal || hasDiffFromBase || hasNewerLocalTs)) {
              finalJsonBinState = mergeStatesThreeWay(
                offlineBaseStateRef.current || d,
                localSnap,
                d,
                { canManageUsers: isAdminUser(currentUserRef.current) }
              );
              shouldPushMergedToJsonBin =
                toDomainComparableJson(finalJsonBinState) !== toDomainComparableJson(d);
            }
          }

          lastSyncedPayloadRef.current = JSON.stringify(finalJsonBinState);
          lastSyncedComparableRef.current = toComparableStateJson(finalJsonBinState);
          if (isLoadedInitiallyRef.current) {
            skipNextRemoteSaveRef.current = true;
          }
          applyHydratedState(finalJsonBinState);
          saveDataToLocalStorage(finalJsonBinState);
          if (result.source === 'cloud') {
            markCloudSyncedBase(finalJsonBinState);
            if (shouldPushMergedToJsonBin) {
              void saveDataToCloud(finalJsonBinState);
            }
          }

          if (cloudCleanNeeded) {
            cleanDemoSectoresRiego();
            try {
              localStorage.setItem('huerto_real_cloud_cleaned_v2', 'true');
            } catch (e) {}
            void saveDataToCloud(finalJsonBinState);
          }

          setSyncState(result.source === 'cloud' ? 'synced' : result.error ? 'error' : 'synced');
          const time = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          setLastSyncTime(time);
        } else {
          setSyncState('synced');
        }
      } catch (err) {
        console.warn('Error inicializando nube:', err);
        if (!firebaseSessionActiveRef.current) {
          setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
        }
      } finally {
        if (isMounted) setIsLoadedInitially(true);
      }
    }

    inicializarNube();
    return () => { isMounted = false; };
  }, []);

  const persistAllTargets = async (fullData: AppStateData): Promise<'synced' | 'offline' | 'error'> => {
    const serialized = JSON.stringify(fullData);
    lastSyncedPayloadRef.current = serialized;
    lastSyncedComparableRef.current = toComparableStateJson(fullData);
    saveDataToLocalStorage(fullData);

    // Usuarios en modo Solo Lectura no sobrescriben la nube compartida
    if (currentUserRef.current && !canEditAppData(currentUserRef.current)) {
      return 'synced';
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      refreshPendingQueue(fullData);
      setPendingOfflineSync(true);
      return 'offline';
    }

    const currentFbUser = auth.currentUser || firebaseUser;
    if (currentFbUser) {
      const sharedTasks: Promise<boolean>[] = [
        saveSharedOrchardToFirestore(currentFbUser, fullData)
          .then(() => true)
          .catch((err) => {
            console.warn('Error guardando en Firestore compartido:', err);
            return false;
          }),
        currentFbUser
          .getIdToken()
          .then((token) =>
            fetch('/api/orchard/state', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ stateData: fullData }),
            })
          )
          .then((r) => r.ok)
          .catch((err) => {
            console.warn('Error guardando en Cloud SQL compartido:', err);
            return false;
          }),
      ];

      // Espejo opcional comprimido a JSONBin para compatibilidad con acceso local offline
      void saveDataToCloud(fullData).catch(() => false);

      const results = await Promise.all(sharedTasks);
      const anyOk = results.some(Boolean);
      const allOk = results.every(Boolean);
      try {
        if (allOk) {
          localStorage.removeItem(PARTIAL_CLOUD_DIRTY_KEY);
        } else {
          localStorage.setItem(PARTIAL_CLOUD_DIRTY_KEY, 'true');
        }
      } catch {}
      if (!anyOk) {
        refreshPendingQueue(fullData);
      }
      return anyOk ? 'synced' : 'error';
    }

    const jsonBinOk = await saveDataToCloud(fullData)
      .then((r) => r.success)
      .catch(() => false);
    if (!jsonBinOk) {
      refreshPendingQueue(fullData);
    }
    return jsonBinOk ? 'synced' : 'error';
  };

  // Respaldo inmediato al cerrar pestaña o recargar antes del debounce
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushLocalImmediately = () => {
      if (!isLoadedInitiallyRef.current || skipNextRemoteSaveRef.current) return;
      const snap = buildFullStateFnRef.current();
      saveDataToLocalStorage(snap);
      refreshPendingQueue(snap);
    };
    window.addEventListener('beforeunload', flushLocalImmediately);
    window.addEventListener('pagehide', flushLocalImmediately);
    return () => {
      window.removeEventListener('beforeunload', flushLocalImmediately);
      window.removeEventListener('pagehide', flushLocalImmediately);
    };
  }, []);

  // 2. GUARDADO AUTOMÁTICO (Inmediato en dispositivo + Nube con debounce de 800ms)
  const isFirstSyncRef = useRef(true);
  useEffect(() => {
    if (!isLoadedInitially) return;
    if (isFirstSyncRef.current) {
      isFirstSyncRef.current = false;
      skipNextRemoteSaveRef.current = false;
      if (!offlineBaseStateRef.current) {
        const initialSnap = buildFullStateFnRef.current();
        offlineBaseStateRef.current = initialSnap;
        saveOfflineBaseState(initialSnap);
      }
      return;
    }
    if (skipNextRemoteSaveRef.current) {
      skipNextRemoteSaveRef.current = false;
      return;
    }

    // Guardar en localStorage + IndexedDB y actualizar cola pendiente de forma INMEDIATA
    const immediateSnapshot = buildFullStateData();
    saveDataToLocalStorage(immediateSnapshot);
    refreshPendingQueue(immediateSnapshot);

    setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saving');
    const timer = setTimeout(async () => {
      const fullData = buildFullStateData();
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        refreshPendingQueue(fullData);
        saveDataToLocalStorage(fullData);
        setPendingOfflineSync(true);
        setSyncState('offline');
        return;
      }

      if (pendingOfflineQueueRef.current.length > 0) {
        await handleForceSync();
        return;
      }

      const status = await persistAllTargets(fullData);
      setSyncState(status);
      if (status === 'synced') {
        markCloudSyncedBase(fullData);
        setLastSyncTime(new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [
    isLoadedInitially,
    explotacion,
    parcelas,
    labores,
    inventario,
    registrosPozo,
    maquinarias,
    registrosMantencion,
    lugares,
    usuarios,
    activeUserId,
    muestreosMadurez,
    cosechasLote,
    ordenesTrabajo,
    horasFrio,
    registrosTermicos,
    fenologia,
    estadosFenologicosCustom,
    polinizacion,
    muestreosBrotacion,
    conteosBotones,
    sincroniasFlorales,
    aplicacionesPolen,
    planesCargaRaleo,
    evaluacionesCuajaSemillas,
    turnosRiego,
    clima,
    eventualidades,
    controlesHelada,
    configControlHeladas,
    alertaUvConfig,
    liquidacionesPacking,
    analisisLaboratorio,
    registrosEnvases,
    calibracionesEquipo,
    auditoriaManual,
    planillaBpa,
    tareasHuerto,
    resumenesTemporada
  ]);

  const computeEnrichFingerprint = (
    inv: InsumoInventario[],
    labs: RegistroLabor[],
    ords: OrdenTrabajoFitosanitaria[]
  ): string => {
    const invSig = inv
      .filter(
        (i) =>
          i.categoriaBodega !== 'material_riego' &&
          (i.categoriaBodega === 'fitosanitario' ||
            i.categoria === 'fitosanitario' ||
            i.categoria === 'fertilizante')
      )
      .map(
        (i) =>
          `${i.id}:${i.nombreComercial}:${i.ingredienteActivo || i.composicionFertilizante || ''}:${i.estadoAutorizacionKiwi || ''}:${i.dosisRecomendadaHa || ''}:${i.ubicacionBodega || ''}`
      )
      .join('|');
    const labSig = labs
      .filter((l) => l.tipoLabor === 'fitosanitario' || l.tipoLabor === 'fertilizacion')
      .map(
        (l) =>
          `${l.id}:${l.nombreInsumo || ''}:${l.ingredienteActivo || l.composicionQuimica || ''}:${l.estadoAutorizacionKiwi || ''}`
      )
      .join('|');
    const ordSig = ords
      .filter((o) => o.tipoOrden !== 'entrega_material_riego')
      .map(
        (o) =>
          `${o.id}:${o.nombreInsumo || ''}:${o.ingredienteActivo || ''}:${(o.productos || [])
            .map(
              (p) =>
                `${p.nombreInsumo}=${p.ingredienteActivoOComposicion || ''}=${p.estadoAutorizacionKiwi || ''}`
            )
            .join(',')}`
      )
      .join('|');
    return `${invSig}##${labSig}##${ordSig}`;
  };

  const runRetroactiveEnrichment = async (
    forceAll = false
  ): Promise<RetroactiveEnrichResult> => {
    if (autoEnrichRunningRef.current) {
      const snap = recordsSnapshotRef.current;
      return enrichRecordsOfflineDeterministic(snap);
    }
    autoEnrichRunningRef.current = true;
    try {
      const current = recordsSnapshotRef.current;
      const result = await enrichRecordsViaServerBatch(current, forceAll);
      autoEnrichedFingerprintRef.current = computeEnrichFingerprint(
        result.inventario,
        result.labores,
        result.ordenesTrabajo
      );
      if (result.changedInventoryCount > 0) {
        setInventario(result.inventario);
      }
      if (result.changedLaboresCount > 0) {
        setLabores(result.labores);
      }
      if (result.changedOrdenesCount > 0) {
        setOrdenesTrabajo(result.ordenesTrabajo);
      }
      return result;
    } finally {
      autoEnrichRunningRef.current = false;
    }
  };

  // 2b. ENRIQUECIMIENTO AUTOMÁTICO RETROACTIVO (Etiqueta Kiwi + Ingredientes Activos SAG)
  const isMountedEnrichRef = useRef<boolean>(true);
  useEffect(() => {
    isMountedEnrichRef.current = true;
    return () => {
      isMountedEnrichRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoadedInitially || autoEnrichRunningRef.current) return;
    const fp = computeEnrichFingerprint(inventario, labores, ordenesTrabajo);
    if (!fp || fp === '####' || fp === autoEnrichedFingerprintRef.current) return;

    const offlineRes = enrichRecordsOfflineDeterministic({
      inventario,
      labores,
      ordenesTrabajo,
    });
    const postOfflineFp = computeEnrichFingerprint(
      offlineRes.inventario,
      offlineRes.labores,
      offlineRes.ordenesTrabajo
    );
    autoEnrichedFingerprintRef.current = postOfflineFp;

    if (offlineRes.changedInventoryCount > 0) {
      setInventario(offlineRes.inventario);
    }
    if (offlineRes.changedLaboresCount > 0) {
      setLabores(offlineRes.labores);
    }
    if (offlineRes.changedOrdenesCount > 0) {
      setOrdenesTrabajo(offlineRes.ordenesTrabajo);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }

    autoEnrichRunningRef.current = true;
    void enrichRecordsViaServerBatch(offlineRes, false)
      .then((serverRes) => {
        if (!isMountedEnrichRef.current) return;
        autoEnrichedFingerprintRef.current = computeEnrichFingerprint(
          serverRes.inventario,
          serverRes.labores,
          serverRes.ordenesTrabajo
        );
        if (serverRes.changedInventoryCount > offlineRes.changedInventoryCount) {
          setInventario(serverRes.inventario);
        }
        if (serverRes.changedLaboresCount > offlineRes.changedLaboresCount) {
          setLabores(serverRes.labores);
        }
        if (serverRes.changedOrdenesCount > offlineRes.changedOrdenesCount) {
          setOrdenesTrabajo(serverRes.ordenesTrabajo);
        }
      })
      .finally(() => {
        autoEnrichRunningRef.current = false;
      });
  }, [isLoadedInitially, inventario, labores, ordenesTrabajo]);

  // 2c. ACTUALIZACIÓN AUTOMÁTICA DÍA A DÍA DE HORAS FRÍO & GRADOS DÍA (°D)
  const computeAutoTermicaSig = (
    dayISO: string,
    hf: CondicionHorasFrio,
    regs: RegistroTermicoHuerto[],
    exp: ExplotacionAgricola,
    parcs: Parcela[],
    cl: ClimaCondiciones
  ): string => {
    const geo = resolveOrchardGeoLocation(exp, parcs);
    const nonAutoSig = regs
      .filter((r) => !isAutoRegistroTermico(r))
      .map((r) => `${r.id}:${r.fechaInicio}:${r.fechaFin}:${r.horasFrioPeriodo}:${r.gradosDiaPeriodo}`)
      .join('|');
    const hasTodayAuto = regs.some((r) => r.id === `auto-om-${dayISO}`);
    const stationSig =
      cl?.estacionUltimaLecturaIso?.startsWith(dayISO) &&
      cl.fuenteDatos &&
      cl.fuenteDatos !== 'Open-Meteo Satelital'
        ? `${cl.tempMinima}/${cl.tempMaxima}`
        : '';
    return [
      dayISO,
      `${geo.lat.toFixed(4)},${geo.lng.toFixed(4)}`,
      hf.fechaInicioHF || '',
      hf.fechaFinHF || '',
      hf.fechaInicioGD || '',
      hf.fechaFinGD || '',
      hf.tempBaseGddC ?? 10,
      hf.tempTechoGddC ?? 30,
      hf.modeloCalculo || 'Weinberger (< 7.2°C)',
      hf.autoActualizarDiario ?? true,
      hf.sincronizarDesdeRegistros ?? true,
      hf.calibracionEstacionActiva ? 'cal1' : 'cal0',
      hf.calibracionFechaCorte || '',
      hf.calibracionBaseHF ?? '',
      hf.calibracionBaseGD ?? '',
      hasTodayAuto ? 'today1' : 'today0',
      stationSig,
      nonAutoSig,
    ].join('#');
  };

  const runAutoTermicaSync = async (forceRefetch = false): Promise<void> => {
    if (autoTermicaRunningRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    autoTermicaRunningRef.current = true;
    setIsAutoSyncingTermica(true);
    try {
      const snap = termicaSnapshotRef.current;
      const result = await syncTermicaDiariaAutomatica({
        horasFrio: snap.horasFrio,
        registrosTermicos: snap.registrosTermicos,
        explotacion: snap.explotacion,
        parcelas: snap.parcelas,
        clima: snap.clima,
        forceRefetch,
        getLatestSnapshot: () => ({
          horasFrio: termicaSnapshotRef.current.horasFrio,
          registrosTermicos: termicaSnapshotRef.current.registrosTermicos,
          clima: termicaSnapshotRef.current.clima,
        }),
      });

      const dayNow = getChileTodayISO();
      lastAutoTermicaSigRef.current = computeAutoTermicaSig(
        dayNow,
        result.horasFrio,
        result.registrosTermicos,
        termicaSnapshotRef.current.explotacion,
        termicaSnapshotRef.current.parcelas,
        termicaSnapshotRef.current.clima
      );

      if (result.changed) {
        setRegistrosTermicos(result.registrosTermicos);
        setHorasFrio(result.horasFrio);
      }
    } catch (err) {
      console.warn('Error en sincronización térmica automática:', err);
    } finally {
      autoTermicaRunningRef.current = false;
      setIsAutoSyncingTermica(false);
    }
  };

  useEffect(() => {
    if (!isLoadedInitially) return;
    if (horasFrio.autoActualizarDiario === false) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const currentSig = computeAutoTermicaSig(
      termicaTickDay,
      horasFrio,
      registrosTermicos,
      explotacion,
      parcelas,
      clima
    );
    if (currentSig === lastAutoTermicaSigRef.current) return;
    lastAutoTermicaSigRef.current = currentSig;
    void runAutoTermicaSync(false);
  }, [
    isLoadedInitially,
    termicaTickDay,
    climaGeoTick,
    horasFrio.fechaInicioHF,
    horasFrio.fechaFinHF,
    horasFrio.fechaInicioGD,
    horasFrio.fechaFinGD,
    horasFrio.tempBaseGddC,
    horasFrio.tempTechoGddC,
    horasFrio.modeloCalculo,
    horasFrio.autoActualizarDiario,
    horasFrio.sincronizarDesdeRegistros,
    horasFrio.calibracionEstacionActiva,
    horasFrio.calibracionFechaCorte,
    horasFrio.calibracionBaseHF,
    horasFrio.calibracionBaseGD,
    explotacion.latitud,
    explotacion.longitud,
    parcelas,
    registrosTermicos,
    clima.estacionUltimaLecturaIso,
    clima.tempMinima,
    clima.tempMaxima,
  ]);

  useEffect(() => {
    if (!isLoadedInitially) return;

    const checkDayRolloverAndSync = () => {
      const todayNow = getChileTodayISO();
      setTermicaTickDay((prev) => {
        if (prev !== todayNow) {
          lastAutoTermicaSigRef.current = '';
          return todayNow;
        }
        return prev;
      });
      const snap = termicaSnapshotRef.current;
      const faltaHoy =
        snap.horasFrio.autoActualizarDiario !== false &&
        !snap.registrosTermicos.some((r) => r.id === `auto-om-${todayNow}`);
      if (faltaHoy) {
        lastAutoTermicaSigRef.current = '';
        void runAutoTermicaSync(false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDayRolloverAndSync();
      }
    };
    const onOnline = () => {
      checkDayRolloverAndSync();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    const intervalId = window.setInterval(checkDayRolloverAndSync, 30 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.clearInterval(intervalId);
    };
  }, [isLoadedInitially]);

  // Forzar sincronización manual con fusión granular en 3 vías (sin sobrescribir otros usuarios)
  const handleForceSync = async () => {
    const localSnapshot = buildFullStateFnRef.current();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      refreshPendingQueue(localSnapshot);
      saveDataToLocalStorage(localSnapshot);
      setSyncState('offline');
      return;
    }

    setSyncState('saving');
    let targetState = localSnapshot;
    const hadPending =
      pendingOfflineQueueRef.current.length > 0 || pendingOfflineSync;

    if (hadPending && canEditAppData(currentUserRef.current)) {
      const latestRemote = await fetchLatestRemoteState();
      if (latestRemote && latestRemote.explotacion) {
        const merged = mergeStatesThreeWay(
          offlineBaseStateRef.current,
          localSnapshot,
          latestRemote,
          { canManageUsers: isAdminUser(currentUserRef.current) }
        );
        if (toComparableStateJson(merged) !== toComparableStateJson(localSnapshot)) {
          skipNextRemoteSaveRef.current = true;
          applyHydratedState(merged);
        }
        targetState = merged;
      }
    }

    const status = await persistAllTargets(targetState);
    setSyncState(status);
    if (status === 'synced') {
      markCloudSyncedBase(targetState);
      setLastSyncTime(new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } else {
      refreshPendingQueue(targetState);
    }
  };

  // Usuario Activo y Permisos (nunca hereda usuarios[0] si no hay sesión verificada)
  const matchedActiveUsuario = currentUser
    ? usuarios.find(
        (u) =>
          u.id === currentUser.id ||
          (Boolean(normalizeEmail(currentUser.email)) &&
            normalizeEmail(u.email) === normalizeEmail(currentUser.email))
      )
    : undefined;
  const activeUser: UsuarioPredio | undefined = currentUser
    ? matchedActiveUsuario || currentUser
    : undefined;
  const isAdmin = isAdminUser(activeUser);
  const canEdit = canEditAppData(activeUser);

  const notifyPermissionDenied = (required: 'edit' | 'admin', tab?: ModuloPestanaId) => {
    if (required === 'admin') {
      setPermissionErrorToast(
        'Acción restringida: solo el Administrador del Huerto puede realizar esta operación.'
      );
      return;
    }

    const nivel = getNivelAcceso(activeUser);
    if (nivel === 'editor_selectivo') {
      const editableLabels = getEditableTabLabels(activeUser);
      const tabNombre = tab ? getTabLabel(tab) : 'esta pestaña';
      setPermissionErrorToast(
        editableLabels.length > 0
          ? `Solo Lectura en «${tabNombre}»: tu cuenta solo tiene permiso de edición en ${editableLabels.join(', ')}.`
          : 'Solo Lectura: aún no tienes pestañas habilitadas para editar. Consulta al Administrador.'
      );
      return;
    }

    setPermissionErrorToast(
      'Modo Solo Lectura: puedes explorar mapas, filtros y simuladores, pero no agregar, editar ni eliminar datos.'
    );
  };

  const guardTabEdit = <T extends unknown[]>(
    tab: ModuloPestanaId,
    fn: (...args: T) => void
  ) => (...args: T) => {
    if (!canEditTab(activeUser, tab)) {
      notifyPermissionDenied('edit', tab);
      return;
    }
    fn(...args);
  };

  const guardAdmin = <T extends unknown[]>(fn: (...args: T) => void) => (...args: T) => {
    if (!isAdmin) {
      notifyPermissionDenied('admin');
      return;
    }
    fn(...args);
  };

  const handleAddEstadoFenologicoCustom = (item: EstadoFenologicoCatalogo) => {
    const canModifyFenCatalog =
      canEditTab(activeUser, activeTab) ||
      canEditTab(activeUser, 'fenologia') ||
      canEditTab(activeUser, 'parcelas');
    if (!canModifyFenCatalog) {
      notifyPermissionDenied('edit', activeTab);
      return;
    }
    setEstadosFenologicosCustom((prev) => {
      const dup = prev.some(
        (e) =>
          e.nombre.trim().toLowerCase() === item.nombre.trim().toLowerCase() &&
          e.code.trim().toLowerCase() === item.code.trim().toLowerCase()
      );
      return dup ? prev : [...prev, item];
    });
  };

  const handleDeleteEstadoFenologicoCustom = (id: string) => {
    const canModifyFenCatalog =
      canEditTab(activeUser, activeTab) ||
      canEditTab(activeUser, 'fenologia');
    if (!canModifyFenCatalog) {
      notifyPermissionDenied('edit', activeTab);
      return;
    }
    setEstadosFenologicosCustom((prev) => prev.filter((item) => item.id !== id));
  };

  const openSwitchUserModal = (target?: UsuarioPredio) => {
    setSwitchTargetUser(target || null);
    setSwitchIdentifier(
      target ? (target.rut && target.rut !== 'Google Auth' ? target.rut : target.email) : ''
    );
    setSwitchPassword('');
    setSwitchError(null);
    setIsSwitchUserModalOpen(true);
  };

  const handleConfirmSwitchUser = (e: React.FormEvent) => {
    e.preventDefault();
    setSwitchError(null);

    const normalizeRut = (str: string) => str.replace(/[\.\s]/g, '').toLowerCase();
    const idNorm = switchIdentifier.trim().toLowerCase();
    const rutNorm = normalizeRut(switchIdentifier);

    const matched = switchTargetUser
      ? usuarios.find((u) => u.id === switchTargetUser.id)
      : usuarios.find((u) => {
          const uRut = normalizeRut(u.rut || '');
          const uEmail = (u.email || '').toLowerCase();
          return (uRut !== '' && uRut === rutNorm) || (uEmail !== '' && uEmail === idNorm);
        });

    if (!matched) {
      setSwitchError('No se encontró ningún usuario con ese RUT o correo.');
      return;
    }

    const storedPassword = (matched.password || '').trim();
    if (!storedPassword) {
      setSwitchError('Esta cuenta no tiene clave asignada. Solicita una clave al Administrador.');
      return;
    }

    if (storedPassword !== switchPassword.trim()) {
      setSwitchError('Clave incorrecta. Se requiere la contraseña personal de esa cuenta.');
      return;
    }

    const sanitizedMatched = sanitizeSessionUser(matched);
    setActiveUserId(sanitizedMatched.id);
    setCurrentUser(sanitizedMatched);
    setPermissionErrorToast(null);
    writeStoredSession(sanitizedMatched, 'local');
    setIsSwitchUserModalOpen(false);
    setSwitchTargetUser(null);
    setSwitchPassword('');
  };

  const handleLoginSuccess = (user: UsuarioPredio) => {
    const sanitizedUser = sanitizeSessionUser(user);
    setCurrentUser(sanitizedUser);
    setActiveUserId(sanitizedUser.id);
    setPermissionErrorToast(null);
    writeStoredSession(sanitizedUser, 'local');
  };

  const handleLogout = async () => {
    setCurrentUser(null);
    setFirebaseUser(null);
    setUnauthorizedGoogleEmail(null);
    setPermissionErrorToast(null);
    setIsSwitchUserModalOpen(false);
    firebaseSessionActiveRef.current = false;
    clearStoredSession();
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Error cerrando sesión Firebase:', e);
    }
  };

  // Verificar continuamente que una sesión activa siga correspondiendo a un integrante autorizado
  useEffect(() => {
    if (!currentUser) return;
    const stored = readStoredSession();
    if (!stored) {
      void handleLogout();
      return;
    }
    if (stored.method === 'local' && !usuarios.some((u) => u.id === currentUser.id)) {
      void handleLogout();
      return;
    }
    if (
      stored.method === 'google' &&
      remoteHydratedRef.current &&
      usuarios.length > 0 &&
      !isBootstrappedAdminEmail(currentUser.email) &&
      !usuarios.some((u) => normalizeEmail(u.email) === normalizeEmail(currentUser.email))
    ) {
      void handleLogout();
    }
  }, [currentUser, usuarios]);

  // Manejo de Órdenes (Fitosanitarias y Entregas Bodega Riego/Materiales) con DESCUENTO AUTOMÁTICO FEFO DE BODEGA
  const handleAddOrden = (nuevaOrden: OrdenTrabajoFitosanitaria) => {
    const reqs: Array<{ insumoId: string; cantidad: number }> = [];

    if (nuevaOrden.productos && nuevaOrden.productos.length > 0) {
      for (const prod of nuevaOrden.productos) {
        if (prod.insumoId && prod.totalProductoRequerido > 0) {
          reqs.push({
            insumoId: prod.insumoId,
            cantidad: roundAgroDecimal(prod.totalProductoRequerido, 4),
          });
        }
      }
    } else if (nuevaOrden.insumoId && nuevaOrden.totalProductoRequerido > 0) {
      reqs.push({
        insumoId: nuevaOrden.insumoId,
        cantidad: roundAgroDecimal(nuevaOrden.totalProductoRequerido, 4),
      });
    }

    let lotesAplicados =
      nuevaOrden.lotesConsumidos && nuevaOrden.lotesConsumidos.length > 0
        ? nuevaOrden.lotesConsumidos
        : undefined;

    if (!lotesAplicados && reqs.length > 0) {
      const plan = construirPlanesDeduccionFefo(inventario, reqs);
      if (plan.lotesConsumidosTotales.length > 0) {
        lotesAplicados = plan.lotesConsumidosTotales;
      }
    }

    if (lotesAplicados && lotesAplicados.length > 0) {
      const refs = lotesAplicados;
      setInventario((prev) => aplicarDeduccionFefoInventario(prev, refs));
    } else if (reqs.length > 0) {
      const cantidadesPorInsumo = new Map<string, number>();
      for (const r of reqs) {
        cantidadesPorInsumo.set(
          r.insumoId,
          roundAgroDecimal((cantidadesPorInsumo.get(r.insumoId) || 0) + r.cantidad, 4)
        );
      }
      setInventario((prev) =>
        prev.map((item) => {
          const cantidad = cantidadesPorInsumo.get(item.id);
          if (cantidad && cantidad > 0) {
            const nuevoStock = Math.max(0, roundAgroDecimal(item.stockActual - cantidad, 4));
            return {
              ...item,
              stockActual: nuevoStock,
              consumoHistoricoAcumulado: roundAgroDecimal((item.consumoHistoricoAcumulado || 0) + cantidad, 4)
            };
          }
          return item;
        })
      );
    }

    const tieneDescuento = reqs.length > 0 || Boolean(lotesAplicados && lotesAplicados.length > 0);
    const ordenConDescuento: OrdenTrabajoFitosanitaria = {
      ...nuevaOrden,
      descontadoInventario: tieneDescuento,
      fechaDescuentoBodega: tieneDescuento ? new Date().toISOString().split('T')[0] : undefined,
      lotesConsumidos: lotesAplicados,
    };

    setOrdenesTrabajo((prev) => [ordenConDescuento, ...prev]);
  };

  const handleDeleteOrden = (id: string) => {
    const target = ordenesTrabajo.find((o) => o.id === id);
    if (target && target.descontadoInventario) {
      if (target.lotesConsumidos && target.lotesConsumidos.length > 0) {
        const refs = target.lotesConsumidos;
        setInventario((prev) => revertirDeduccionFefoInventario(prev, refs));
      } else {
        const cantidadesAReponer = new Map<string, number>();
        if (target.productos && target.productos.length > 0) {
          for (const prod of target.productos) {
            if (prod.insumoId && prod.totalProductoRequerido > 0) {
              cantidadesAReponer.set(
                prod.insumoId,
                roundAgroDecimal((cantidadesAReponer.get(prod.insumoId) || 0) + prod.totalProductoRequerido, 4)
              );
            }
          }
        } else if (target.insumoId && target.totalProductoRequerido > 0) {
          cantidadesAReponer.set(
            target.insumoId,
            roundAgroDecimal(target.totalProductoRequerido, 4)
          );
        }

        if (cantidadesAReponer.size > 0) {
          setInventario((prev) =>
            prev.map((item) => {
              const restoreAmount = cantidadesAReponer.get(item.id);
              if (restoreAmount && restoreAmount > 0) {
                const nuevoStock = roundAgroDecimal(item.stockActual + restoreAmount, 4);
                return {
                  ...item,
                  stockActual: nuevoStock,
                  alertaStockOculta:
                    getStockMinimoEnUnidadPrincipal(item) > 0 &&
                    nuevoStock > getStockMinimoEnUnidadPrincipal(item)
                      ? false
                      : item.alertaStockOculta,
                  consumoHistoricoAcumulado: Math.max(
                    0,
                    roundAgroDecimal((item.consumoHistoricoAcumulado || 0) - restoreAmount, 4)
                  )
                };
              }
              return item;
            })
          );
        }
      }
    }
    setOrdenesTrabajo((prev) => prev.filter((o) => o.id !== id));
  };

  const handleUpdateOrden = (ordenActualizada: OrdenTrabajoFitosanitaria) => {
    if (!canEditTab(activeUser, 'ordenes')) {
      notifyPermissionDenied('edit', 'ordenes');
      return;
    }
    const prevOrden = ordenesTrabajo.find((o) => o.id === ordenActualizada.id);
    let ordenFinal = ordenActualizada;

    // Si se cancela mediante edición una orden que ya había descontado Bodega, reponer los lotes FEFO consumidos
    if (prevOrden && prevOrden.descontadoInventario && ordenActualizada.estado === 'cancelada') {
      if (prevOrden.lotesConsumidos && prevOrden.lotesConsumidos.length > 0) {
        const refs = prevOrden.lotesConsumidos;
        setInventario((prev) => revertirDeduccionFefoInventario(prev, refs));
      } else {
        const cantidadesAReponer = new Map<string, number>();
        if (prevOrden.productos && prevOrden.productos.length > 0) {
          for (const prod of prevOrden.productos) {
            if (prod.insumoId && prod.totalProductoRequerido > 0) {
              cantidadesAReponer.set(
                prod.insumoId,
                roundAgroDecimal((cantidadesAReponer.get(prod.insumoId) || 0) + prod.totalProductoRequerido, 4)
              );
            }
          }
        } else if (prevOrden.insumoId && prevOrden.totalProductoRequerido > 0) {
          cantidadesAReponer.set(
            prevOrden.insumoId,
            roundAgroDecimal(prevOrden.totalProductoRequerido, 4)
          );
        }
        if (cantidadesAReponer.size > 0) {
          setInventario((prev) =>
            prev.map((item) => {
              const restoreAmount = cantidadesAReponer.get(item.id);
              if (restoreAmount && restoreAmount > 0) {
                const nuevoStock = roundAgroDecimal(item.stockActual + restoreAmount, 4);
                return {
                  ...item,
                  stockActual: nuevoStock,
                  consumoHistoricoAcumulado: Math.max(
                    0,
                    roundAgroDecimal((item.consumoHistoricoAcumulado || 0) - restoreAmount, 4)
                  ),
                };
              }
              return item;
            })
          );
        }
      }
      ordenFinal = {
        ...ordenActualizada,
        descontadoInventario: false,
        fechaDescuentoBodega: undefined,
        lotesConsumidos: undefined,
      };
    }

    setOrdenesTrabajo((prev) => prev.map((o) => (o.id === ordenFinal.id ? ordenFinal : o)));
  };

  const handleOpenNewLabor = () => {
    if (!canEditTab(activeUser, 'labores')) {
      notifyPermissionDenied('edit', 'labores');
      return;
    }
    setEditingLabor(null);
    setDefaultParcelaId(undefined);
    setDefaultTipoLabor(undefined);
    setIsLaborModalOpen(true);
  };

  const handleOpenNewLaborWithDefaults = (parcelaId?: string, tipoLabor?: TipoLabor) => {
    const allowedFromMonitoreo =
      tipoLabor === 'monitoreo' && canEditTab(activeUser, 'monitoreo');
    if (!canEditTab(activeUser, 'labores') && !allowedFromMonitoreo) {
      notifyPermissionDenied('edit', tipoLabor === 'monitoreo' ? 'monitoreo' : 'labores');
      return;
    }
    setEditingLabor(null);
    setDefaultParcelaId(parcelaId);
    setDefaultTipoLabor(tipoLabor);
    setIsLaborModalOpen(true);
  };

  const handleEditLabor = (labor: RegistroLabor) => {
    if (!canEditTab(activeUser, 'labores')) {
      notifyPermissionDenied('edit', 'labores');
      return;
    }
    setEditingLabor(labor);
    setDefaultParcelaId(undefined);
    setDefaultTipoLabor(undefined);
    setIsLaborModalOpen(true);
  };

  const handleSaveLabor = (laborToSave: RegistroLabor) => {
    const allowedFromMonitoreo =
      laborToSave.tipoLabor === 'monitoreo' && canEditTab(activeUser, 'monitoreo');
    if (!canEditTab(activeUser, 'labores') && !allowedFromMonitoreo) {
      notifyPermissionDenied('edit', laborToSave.tipoLabor === 'monitoreo' ? 'monitoreo' : 'labores');
      return;
    }
    const existingLabor = labores.find((l) => l.id === laborToSave.id);

    let laborFinalToSave = laborToSave;

    // Revertir deducción anterior (si es edición) y descontar lotes FEFO de forma atómica
    if (
      (existingLabor && existingLabor.insumoId && existingLabor.totalInsumoUtilizado) ||
      (laborToSave.insumoId && laborToSave.totalInsumoUtilizado)
    ) {
      let invPreview = inventario;
      if (existingLabor) {
        if (existingLabor.lotesConsumidos && existingLabor.lotesConsumidos.length > 0) {
          invPreview = revertirDeduccionFefoInventario(invPreview, existingLabor.lotesConsumidos);
        } else if (existingLabor.insumoId && existingLabor.totalInsumoUtilizado) {
          const restoreAmt = Number(existingLabor.totalInsumoUtilizado);
          invPreview = invPreview.map((item) =>
            item.id === existingLabor.insumoId
              ? {
                  ...item,
                  stockActual: roundAgroDecimal(item.stockActual + restoreAmt, 4),
                  consumoHistoricoAcumulado: Math.max(
                    0,
                    roundAgroDecimal((item.consumoHistoricoAcumulado || 0) - restoreAmt, 4)
                  ),
                }
              : item
          );
        }
      }

      if (laborToSave.insumoId && laborToSave.totalInsumoUtilizado) {
        const cantidad = Number(laborToSave.totalInsumoUtilizado);
        const refsToDeduct =
          laborToSave.lotesConsumidos && laborToSave.lotesConsumidos.length > 0
            ? laborToSave.lotesConsumidos
            : construirPlanesDeduccionFefo(invPreview, [{ insumoId: laborToSave.insumoId, cantidad }])
                .lotesConsumidosTotales;
        if (refsToDeduct.length > 0) {
          laborFinalToSave = {
            ...laborToSave,
            lotesConsumidos: refsToDeduct,
            loteAsignado: laborToSave.loteAsignado || refsToDeduct[0].codigoLote,
          };
        }
      }

      setInventario((prev) => {
        let next = prev;
        if (existingLabor) {
          if (existingLabor.lotesConsumidos && existingLabor.lotesConsumidos.length > 0) {
            next = revertirDeduccionFefoInventario(next, existingLabor.lotesConsumidos);
          } else if (existingLabor.insumoId && existingLabor.totalInsumoUtilizado) {
            const restoreAmt = Number(existingLabor.totalInsumoUtilizado);
            next = next.map((item) =>
              item.id === existingLabor.insumoId
                ? {
                    ...item,
                    stockActual: roundAgroDecimal(item.stockActual + restoreAmt, 4),
                    consumoHistoricoAcumulado: Math.max(
                      0,
                      roundAgroDecimal((item.consumoHistoricoAcumulado || 0) - restoreAmt, 4)
                    ),
                  }
                : item
            );
          }
        }

        if (laborFinalToSave.insumoId && laborFinalToSave.totalInsumoUtilizado) {
          const cantidad = Number(laborFinalToSave.totalInsumoUtilizado);
          const refsToDeduct =
            laborFinalToSave.lotesConsumidos && laborFinalToSave.lotesConsumidos.length > 0
              ? laborFinalToSave.lotesConsumidos
              : construirPlanesDeduccionFefo(next, [{ insumoId: laborFinalToSave.insumoId, cantidad }])
                  .lotesConsumidosTotales;
          if (refsToDeduct.length > 0) {
            next = aplicarDeduccionFefoInventario(next, refsToDeduct);
          } else {
            next = next.map((item) =>
              item.id === laborFinalToSave.insumoId
                ? {
                    ...item,
                    stockActual: Math.max(0, roundAgroDecimal(item.stockActual - cantidad, 4)),
                    consumoHistoricoAcumulado: roundAgroDecimal(
                      (item.consumoHistoricoAcumulado || 0) + cantidad,
                      4
                    ),
                  }
                : item
            );
          }
        }
        return next;
      });
    }

    setLabores((prev) => {
      const idx = prev.findIndex((l) => l.id === laborFinalToSave.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = laborFinalToSave;
        return copy;
      }
      return [laborFinalToSave, ...prev];
    });

    setEditingLabor(null);
    setIsLaborModalOpen(false);
  };

  const handleDeleteLabor = (id: string) => {
    const labor = labores.find((l) => l.id === id);
    const allowedFromMonitoreo =
      labor?.tipoLabor === 'monitoreo' && canEditTab(activeUser, 'monitoreo');
    if (!canEditTab(activeUser, 'labores') && !allowedFromMonitoreo) {
      notifyPermissionDenied('edit', labor?.tipoLabor === 'monitoreo' ? 'monitoreo' : 'labores');
      return;
    }
    if (labor) {
      if (labor.lotesConsumidos && labor.lotesConsumidos.length > 0) {
        const refs = labor.lotesConsumidos;
        setInventario((prev) => revertirDeduccionFefoInventario(prev, refs));
      } else if (labor.insumoId && labor.totalInsumoUtilizado) {
        const restoreAmount = Number(labor.totalInsumoUtilizado);
        setInventario((prev) => 
          prev.map((item) => {
            if (item.id === labor.insumoId) {
              return {
                ...item,
                stockActual: roundAgroDecimal(item.stockActual + restoreAmount, 4),
                consumoHistoricoAcumulado: Math.max(0, roundAgroDecimal((item.consumoHistoricoAcumulado || 0) - restoreAmount, 4))
              };
            }
            return item;
          })
        );
      }
      if (labor.registroPozoId) {
        setRegistrosPozo((prev) => prev.filter((r) => r.id !== labor.registroPozoId));
      }
    }
    setLabores((prev) => prev.filter((l) => l.id !== id));
  };

  const handleExecuteReset = () => {
    if (!isAdmin) {
      notifyPermissionDenied('admin');
      return;
    }
    const defaults = resetStorageToDefaults();
    setExplotacion(defaults.explotacion);
    setParcelas(defaults.parcelas);
    setLabores(defaults.labores);
    setInventario(defaults.inventario);
    setRegistrosPozo(defaults.registrosPozo);
    setMaquinarias(defaults.maquinarias);
    setRegistrosMantencion(defaults.registrosMantencion);
    setLugares(defaults.lugares);
    setUsuarios(defaults.usuarios);
    setMuestreosMadurez(defaults.muestreosMadurez);
    setCosechasLote(defaults.cosechasLote);
    setOrdenesTrabajo(defaults.ordenesTrabajo);
    setHorasFrio(defaults.horasFrio);
    setRegistrosTermicos(defaults.registrosTermicos || []);
    setFenologia(defaults.fenologia);
    setEstadosFenologicosCustom([]);
    setPolinizacion(defaults.polinizacion);
    setMuestreosBrotacion(defaults.muestreosBrotacion || []);
    setConteosBotones(defaults.conteosBotones || []);
    setSincroniasFlorales(defaults.sincroniasFlorales || []);
    setAplicacionesPolen(defaults.aplicacionesPolen || []);
    setPlanesCargaRaleo(defaults.planesCargaRaleo || []);
    setEvaluacionesCuajaSemillas(defaults.evaluacionesCuajaSemillas || []);
    setTurnosRiego(defaults.turnosRiego || []);
    setEventualidades([]);
    setControlesHelada([]);
    setConfigControlHeladas(getDefaultConfigControlHeladas());
    setAlertaUvConfig(getDefaultConfigAlertaUv());
    setLiquidacionesPacking([]);
    setAnalisisLaboratorio([]);
    setRegistrosEnvases([]);
    setCalibracionesEquipo([]);
    setAuditoriaManual({});
    setPlanillaBpa(createBlankPlanillaBpa());
    setTareasHuerto([]);
    setResumenesTemporada([]);
    setIsResetConfirmOpen(false);
  };

  const handleVaciarDatosMuestra = () => {
    if (!isAdmin) {
      notifyPermissionDenied('admin');
      return;
    }
    // Deja el huerto 100% en blanco para ingresar datos reales (local y en la nube)
    const blank = resetStorageToRealOrchard(explotacion, usuarios);
    setExplotacion(blank.explotacion);
    setParcelas([]);
    setLabores([]);
    setLugares([]);
    setMaquinarias([]);
    setCosechasLote([]);
    setMuestreosMadurez([]);
    setOrdenesTrabajo([]);
    setRegistrosPozo([]);
    setTurnosRiego([]);
    setEventualidades([]);
    setControlesHelada([]);
    setConfigControlHeladas(getDefaultConfigControlHeladas());
    setAlertaUvConfig(getDefaultConfigAlertaUv());
    setHorasFrio(blank.horasFrio);
    setRegistrosTermicos([]);
    setFenologia([]);
    setEstadosFenologicosCustom([]);
    setPolinizacion([]);
    setMuestreosBrotacion([]);
    setConteosBotones([]);
    setSincroniasFlorales([]);
    setAplicacionesPolen([]);
    setPlanesCargaRaleo([]);
    setEvaluacionesCuajaSemillas([]);
    setRegistrosMantencion([]);
    setInventario([]); // Limpia la bodega para que no haya alertas de productos no ingresados
    setLiquidacionesPacking([]);
    setAnalisisLaboratorio([]);
    setRegistrosEnvases([]);
    setCalibracionesEquipo([]);
    setAuditoriaManual({});
    setPlanillaBpa(createBlankPlanillaBpa());
    setTareasHuerto([]);
    setResumenesTemporada([]);
    saveStoredSectoresRiego([]);
    try {
      localStorage.setItem('huerto_real_cloud_cleaned_v2', 'true');
    } catch (e) {}
    void persistAllTargets(blank);
    setIsResetConfirmOpen(false);
  };

  const handleUpdateUsuarioSafe = (u: UsuarioPredio) => {
    if (!isAdmin) {
      if (!activeUser || u.id !== activeUser.id) {
        notifyPermissionDenied('admin');
        return;
      }
      // Un usuario no-admin solo puede editar su propia clave/datos, nunca su rol, nivelAcceso ni pestanasEditables
      const safeUser: UsuarioPredio = {
        ...u,
        rol: activeUser.rol,
        nivelAcceso: activeUser.nivelAcceso,
        pestanasEditables: activeUser.pestanasEditables,
      };
      const sanitizedSafeUser = sanitizeSessionUser(safeUser);
      setUsuarios((prev) => prev.map((item) => (item.id === safeUser.id ? safeUser : item)));
      setCurrentUser(sanitizedSafeUser);
      writeStoredSession(sanitizedSafeUser, readStoredSession()?.method || 'local');
      return;
    }

    setUsuarios((prev) => prev.map((item) => (item.id === u.id ? u : item)));
    if (activeUser && activeUser.id === u.id) {
      const sanitizedAdminUser = sanitizeSessionUser(u);
      setCurrentUser(sanitizedAdminUser);
      writeStoredSession(sanitizedAdminUser, readStoredSession()?.method || 'local');
    }
  };

  const resolveBodegaTabForInsumo = (insumo?: InsumoInventario): 'fitosanitarios' | 'materiales' => {
    if (!insumo) return 'fitosanitarios';
    const isMat =
      insumo.categoriaBodega === 'material_riego' ||
      (insumo.categoria && insumo.categoria !== 'fitosanitario' && insumo.categoria !== 'fertilizante');
    return isMat ? 'materiales' : 'fitosanitarios';
  };

  const handleUpdateInsumoSafe = (updated: InsumoInventario) => {
    const bodegaTab = resolveBodegaTabForInsumo(updated);
    if (!canEditTab(activeUser, bodegaTab)) {
      notifyPermissionDenied('edit', bodegaTab);
      return;
    }
    const minPrincipal = getStockMinimoEnUnidadPrincipal(updated);
    const normalized: InsumoInventario =
      minPrincipal > 0 && (updated.stockActual || 0) > minPrincipal
        ? { ...updated, alertaStockOculta: false }
        : updated;
    setInventario((prev) => prev.map((i) => (i.id === normalized.id ? normalized : i)));
  };

  const handleDismissLowStockAlert = (insumoId: string) => {
    const target = inventario.find((i) => i.id === insumoId);
    const bodegaTab = resolveBodegaTabForInsumo(target);
    if (!canEditTab(activeUser, bodegaTab)) {
      notifyPermissionDenied('edit', bodegaTab);
      return;
    }
    setInventario((prev) =>
      prev.map((i) => (i.id === insumoId ? { ...i, alertaStockOculta: true } : i))
    );
  };

  const handleDismissAllLowStockAlerts = (insumoIds: string[]) => {
    const canFito = canEditTab(activeUser, 'fitosanitarios');
    const canMat = canEditTab(activeUser, 'materiales');
    if (!canFito && !canMat) {
      notifyPermissionDenied('edit', 'fitosanitarios');
      return;
    }
    const idSet = new Set(insumoIds);
    setInventario((prev) =>
      prev.map((i) => {
        if (!idSet.has(i.id)) return i;
        const tab = resolveBodegaTabForInsumo(i);
        return canEditTab(activeUser, tab) ? { ...i, alertaStockOculta: true } : i;
      })
    );
  };

  const handleRestoreLowStockAlert = (insumoId: string) => {
    const target = inventario.find((i) => i.id === insumoId);
    const bodegaTab = resolveBodegaTabForInsumo(target);
    if (!canEditTab(activeUser, bodegaTab)) {
      notifyPermissionDenied('edit', bodegaTab);
      return;
    }
    setInventario((prev) =>
      prev.map((i) => (i.id === insumoId ? { ...i, alertaStockOculta: false } : i))
    );
  };

  const handleRestoreAllLowStockAlerts = () => {
    const canFito = canEditTab(activeUser, 'fitosanitarios');
    const canMat = canEditTab(activeUser, 'materiales');
    if (!canFito && !canMat) {
      notifyPermissionDenied('edit', 'fitosanitarios');
      return;
    }
    setInventario((prev) =>
      prev.map((i) => {
        if (!i.alertaStockOculta) return i;
        const tab = resolveBodegaTabForInsumo(i);
        return canEditTab(activeUser, tab) ? { ...i, alertaStockOculta: false } : i;
      })
    );
  };

  const lowStockCount = inventario.filter(isInsumoStockBajoActivo).length;

  const lowStockFitoCount = inventario.filter((i) => {
    if (i.categoriaBodega === 'material_riego') return false;
    const isFito =
      i.categoriaBodega === 'fitosanitario' ||
      i.categoria === 'fitosanitario' ||
      i.categoria === 'fertilizante';
    return isFito && isInsumoStockBajoActivo(i);
  }).length;

  const lowStockMaterialesCount = inventario.filter((i) => {
    if (i.categoriaBodega === 'fitosanitario') return false;
    const isMat =
      i.categoriaBodega === 'material_riego' ||
      (i.categoria && i.categoria !== 'fitosanitario' && i.categoria !== 'fertilizante');
    return Boolean(isMat) && isInsumoStockBajoActivo(i);
  }).length;

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 dark:text-amber-200 hover:text-amber-800 dark:hover:text-amber-100"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  const alertasProactivas = React.useMemo(
    () =>
      generarAlertasProactivasHuerto({
        inventario,
        usuarios,
        maquinarias,
        calibracionesEquipo,
        analisisLaboratorio,
        parcelas,
        tareasHuerto,
      }),
    [inventario, usuarios, maquinarias, calibracionesEquipo, analisisLaboratorio, parcelas, tareasHuerto]
  );

  const evalSensorGlobal = React.useMemo(
    () => evaluarRiesgoSensorHelada(clima, configControlHeladas),
    [clima, configControlHeladas]
  );

  const lastAutoFrostDispatchRef = useRef<string>('');
  const [liveBroadcastAlert, setLiveBroadcastAlert] = useState<string | null>(null);

  useEffect(() => {
    return subscribeFrostBroadcast((notif) => {
      setLiveBroadcastAlert(notif.titulo);
    });
  }, []);

  useEffect(() => {
    if (!isLoadedInitially) return;
    if (!shouldDispatchAutoFrostNotification(evalSensorGlobal, configControlHeladas)) return;

    const triggerKey = `${evalSensorGlobal.disparadoPor}-${evalSensorGlobal.tempSensorC.toFixed(1)}-${evalSensorGlobal.umbralCriticoC.toFixed(1)}`;
    if (lastAutoFrostDispatchRef.current === triggerKey) return;
    lastAutoFrostDispatchRef.current = triggerKey;

    const notifCfg = configControlHeladas.notificacionesProactivas || HELADAS_CONFIG.notificacionesProactivas;
    const canales: string[] = ['Panel Huerto & Nube', 'Canal Multi-Pestaña'];
    if (notifCfg.pushNavegadorHabilitado && getBrowserNotificationPermission() === 'granted') {
      canales.push('Push Navegador');
    }

    const nuevaNotif = buildNotificacionHelada({
      tipo:
        evalSensorGlobal.disparadoPor === 'bulbo_humedo'
          ? 'umbral_bulbo_humedo'
          : 'umbral_critico_sensor',
      evalSensor: evalSensorGlobal,
      clima,
      config: configControlHeladas,
      usuarios,
      emitidoPor: 'Monitor Automático Sensor Heladas',
      canales,
    });

    setConfigControlHeladas((prev) => ({
      ...prev,
      historialNotificaciones: [nuevaNotif, ...(prev.historialNotificaciones || [])].slice(0, 40),
    }));

    broadcastFrostNotification(nuevaNotif);
    if (notifCfg.pushNavegadorHabilitado) {
      void sendBrowserFrostNotification(nuevaNotif, explotacion.nombreFundo);
    }
  }, [isLoadedInitially, evalSensorGlobal, clima, configControlHeladas, usuarios, explotacion.nombreFundo]);

  const handleAcknowledgeNotificacionHelada = (notificacionId: string) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    setConfigControlHeladas((prev) => ({
      ...prev,
      historialNotificaciones: (prev.historialNotificaciones || []).map((notif) =>
        notif.id !== notificacionId
          ? notif
          : {
              ...notif,
              destinatarios: notif.destinatarios.map((d) =>
                d.usuarioId === activeUser.id
                  ? { ...d, estadoEntrega: 'leida', fechaLecturaIso: nowIso }
                  : d
              ),
            }
      ),
    }));
  };

  const unreadFrostNotifForUser = React.useMemo(() => {
    if (!activeUser) return null;
    const hist = configControlHeladas.historialNotificaciones || [];
    return (
      hist.find((n) =>
        n.destinatarios.some((d) => d.usuarioId === activeUser.id && d.estadoEntrega !== 'leida')
      ) || null
    );
  }, [configControlHeladas.historialNotificaciones, activeUser]);

  // Monitor Diario 08:00 AM de Radiación UV Georreferenciada
  const uvDispatchLockRef = useRef<string>('');
  const [unreadUvNotif, setUnreadUvNotif] = useState<NotificacionUv | null>(null);

  useEffect(() => {
    const todayIso = getChileTodayISO();
    const pendingToday = (alertaUvConfig.historialUv || []).find(
      (n) => n.fechaLocal === todayIso && !n.leida
    );
    if (pendingToday) {
      setUnreadUvNotif(pendingToday);
    }
  }, [alertaUvConfig.historialUv]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel('fundo_uv_alerts');
    channel.onmessage = (event) => {
      if (event.data && event.data.id) {
        setUnreadUvNotif(event.data as NotificacionUv);
      }
    };
    return () => channel.close();
  }, []);

  // Sincronización automática en vivo de Temperatura, Mín/Máx, HR, Viento, ETo y UV al iniciar y al cambiar ubicación
  useEffect(() => {
    if (!isLoadedInitially) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    let cancelled = false;
    const controller = new AbortController();

    const syncLiveWeatherAndUv = async () => {
      try {
        const ubicacion = resolveOrchardGeoLocation(explotacion, parcelas, alertaUvConfig);
        const live = await fetchLiveOrchardWeather({
          lat: ubicacion.lat,
          lng: ubicacion.lng,
          existingClima: termicaSnapshotRef.current.clima,
          signal: controller.signal,
        });
        if (cancelled) return;

        const todayIso = getChileTodayISO();
        setClima((prev) => {
          const hasLocalStationToday = Boolean(
            prev.estacionUltimaLecturaIso?.startsWith(todayIso) &&
              prev.fuenteDatos &&
              prev.fuenteDatos !== 'Open-Meteo Satelital'
          );
          if (hasLocalStationToday) {
            return {
              ...prev,
              indiceUvActual: live.uvForecast.uvActual,
              indiceUvMaximo: live.uvForecast.uvMaximoDia,
              nivelRiesgoUv: live.uvForecast.nivelRiesgo,
              horaPicoUv: live.uvForecast.horaPicoUv,
            };
          }
          return {
            ...live.clima,
            kcCultivo: prev.kcCultivo,
            kcEstacionLabel: prev.kcEstacionLabel,
          };
        });
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          console.warn('Error actualizando clima y UV en vivo:', err);
        }
      }
    };

    void syncLiveWeatherAndUv();
    const weatherInterval = window.setInterval(() => {
      void syncLiveWeatherAndUv();
    }, 15 * 60 * 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncLiveWeatherAndUv();
      }
    };
    const onOnline = () => {
      void syncLiveWeatherAndUv();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(weatherInterval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [
    isLoadedInitially,
    climaGeoTick,
    alertaUvConfig.usarUbicacionClima,
    alertaUvConfig.latitudPersonalizada,
    alertaUvConfig.longitudPersonalizada,
    explotacion.latitud,
    explotacion.longitud,
    parcelas,
  ]);

  useEffect(() => {
    if (!isLoadedInitially || !alertaUvConfig.habilitada) return;
    if (alertaUvConfig.notificarTodosUsuarios === false && !isAdmin) return;

    let cancelled = false;

    const checkAndDispatchUvAlert = async () => {
      try {
        const ubicacion = resolveOrchardGeoLocation(explotacion, parcelas, alertaUvConfig);
        const forecast = await fetchGeoreferencedUvForecast(ubicacion.lat, ubicacion.lng);
        if (cancelled) return;

        setClima((prev) => {
          if (
            prev.indiceUvActual === forecast.uvActual &&
            prev.indiceUvMaximo === forecast.uvMaximoDia &&
            prev.nivelRiesgoUv === forecast.nivelRiesgo &&
            prev.horaPicoUv === forecast.horaPicoUv
          ) {
            return prev;
          }
          return {
            ...prev,
            indiceUvActual: forecast.uvActual,
            indiceUvMaximo: forecast.uvMaximoDia,
            nivelRiesgoUv: forecast.nivelRiesgo,
            horaPicoUv: forecast.horaPicoUv,
          };
        });

        if (
          !shouldTriggerDailyUvAlert(
            alertaUvConfig,
            forecast.fechaLocal,
            forecast.horaLocalActual,
            forecast.uvMaximoDia
          )
        ) {
          return;
        }

        if (uvDispatchLockRef.current === forecast.fechaLocal) return;
        uvDispatchLockRef.current = forecast.fechaLocal;

        const canales: string[] = ['Panel Huerto & Nube'];
        if (
          alertaUvConfig.pushCelularHabilitado !== false &&
          getBrowserNotificationPermission() === 'granted'
        ) {
          canales.push('Notificación Celular');
        }
        if ((alertaUvConfig.pushSubscriptions || []).length > 0) {
          canales.push('Web Push Segundo Plano');
        }

        const notif = buildNotificacionUv({
          forecast,
          ubicacion,
          horaProgramada: alertaUvConfig.horaEnvio || '08:00',
          canales,
        });

        setAlertaUvConfig((prev) => {
          if (prev.ultimaAlertaFecha === forecast.fechaLocal) return prev;
          return {
            ...prev,
            ultimaAlertaFecha: forecast.fechaLocal,
            ultimaAlertaIso: new Date().toISOString(),
            historialUv: [notif, ...(prev.historialUv || [])].slice(0, 30),
          };
        });

        setUnreadUvNotif(notif);
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          try {
            const ch = new BroadcastChannel('fundo_uv_alerts');
            ch.postMessage(notif);
            ch.close();
          } catch {
            // Ignorar error de BroadcastChannel
          }
        }

        if (alertaUvConfig.pushCelularHabilitado !== false) {
          await sendMobileUvNotification(notif, explotacion.nombreFundo);
        }
      } catch (err) {
        console.warn('Error verificando radiación UV diaria:', err);
      }
    };

    void checkAndDispatchUvAlert();
    const interval = window.setInterval(() => {
      void checkAndDispatchUvAlert();
    }, 5 * 60 * 1000);

    // Programación exacta a la hora configurada (08:00 AM por defecto) si la pestaña queda abierta
    const [targetHourStr, targetMinStr] = (alertaUvConfig.horaEnvio || '08:00').split(':');
    const targetH = Number.parseInt(targetHourStr || '8', 10);
    const targetM = Number.parseInt(targetMinStr || '0', 10);
    const now = new Date();
    const nextRun = new Date();
    nextRun.setHours(Number.isFinite(targetH) ? targetH : 8, Number.isFinite(targetM) ? targetM : 0, 5, 0);
    if (nextRun.getTime() <= now.getTime()) {
      nextRun.setDate(nextRun.getDate() + 1);
    }
    const msUntilExact = Math.max(1000, nextRun.getTime() - now.getTime());
    const exactTimer = window.setTimeout(() => {
      void checkAndDispatchUvAlert();
    }, msUntilExact);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkAndDispatchUvAlert();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.clearTimeout(exactTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    isLoadedInitially,
    isAdmin,
    climaGeoTick,
    alertaUvConfig.habilitada,
    alertaUvConfig.horaEnvio,
    alertaUvConfig.umbralMinimoUv,
    alertaUvConfig.ultimaAlertaFecha,
    alertaUvConfig.usarUbicacionClima,
    alertaUvConfig.latitudPersonalizada,
    alertaUvConfig.longitudPersonalizada,
    alertaUvConfig.notificarTodosUsuarios,
    alertaUvConfig.pushCelularHabilitado,
    explotacion.nombreFundo,
    explotacion.latitud,
    explotacion.longitud,
    parcelas,
  ]);

  const handleAcknowledgeUvNotif = (notifId: string) => {
    setUnreadUvNotif(null);
    setAlertaUvConfig((prev) => ({
      ...prev,
      historialUv: (prev.historialUv || []).map((item) =>
        item.id === notifId ? { ...item, leida: true } : item
      ),
    }));
  };

  const handleActivateMobileUvPush = async (opts: {
    lat: number;
    lng: number;
    nombre: string;
  }): Promise<{ ok: boolean; message: string }> => {
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'denied') {
      return {
        ok: false,
        message:
          'Permiso bloqueado en tu celular/navegador. Habilita las notificaciones del sitio en la configuración del navegador.',
      };
    }
    if (perm !== 'granted') {
      return {
        ok: false,
        message: 'Debes aceptar el permiso de notificaciones para recibir alertas UV en el celular.',
      };
    }

    try {
      const fbUser = auth.currentUser || firebaseUser;
      const token = fbUser ? await fbUser.getIdToken() : null;
      const { subscription, serverSynced } = await subscribeDeviceToWebPush({
        token,
        ubicacion: {
          lat: opts.lat,
          lng: opts.lng,
          nombre: opts.nombre,
          fuente: 'personalizada',
        },
        fundoNombre: explotacion.nombreFundo,
        horaEnvio: alertaUvConfig.horaEnvio || '08:00',
        umbralMinimoUv: alertaUvConfig.umbralMinimoUv ?? 0,
        usuarioId: activeUser?.id,
      });

      setAlertaUvConfig((prev) => {
        const existingSubs = prev.pushSubscriptions || [];
        const nextSubs = subscription
          ? [
              ...existingSubs.filter((s) => s.endpoint !== subscription.endpoint),
              subscription,
            ]
          : existingSubs;
        return {
          ...prev,
          habilitada: true,
          pushCelularHabilitado: true,
          ubicacionNombre: opts.nombre,
          pushSubscriptions: nextSubs,
        };
      });

      return {
        ok: true,
        message: serverSynced
          ? `Celular vinculado con Web Push. Recibirás la alerta UV diaria a las ${alertaUvConfig.horaEnvio || '08:00'} hrs según (${opts.lat.toFixed(4)}°, ${opts.lng.toFixed(4)}°).`
          : `Notificaciones locales activadas para este dispositivo a las ${alertaUvConfig.horaEnvio || '08:00'} hrs. Inicia sesión con Google para sincronizar Push en segundo plano.`,
      };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.message || 'No se pudo completar la vinculación Push del dispositivo.',
      };
    }
  };

  const handleTriggerTestUvAlert = async (opts: {
    lat: number;
    lng: number;
    nombre: string;
  }): Promise<{ ok: boolean; message: string }> => {
    try {
      const forecast = await fetchGeoreferencedUvForecast(opts.lat, opts.lng);
      setClima((prev) => ({
        ...prev,
        indiceUvActual: forecast.uvActual,
        indiceUvMaximo: forecast.uvMaximoDia,
        nivelRiesgoUv: forecast.nivelRiesgo,
        horaPicoUv: forecast.horaPicoUv,
      }));

      const notif = buildNotificacionUv({
        forecast,
        ubicacion: {
          lat: opts.lat,
          lng: opts.lng,
          nombre: opts.nombre,
          fuente: 'personalizada',
        },
        horaProgramada: alertaUvConfig.horaEnvio || '08:00',
        canales: ['Prueba Manual', 'Notificación Celular'],
      });

      setAlertaUvConfig((prev) => ({
        ...prev,
        historialUv: [notif, ...(prev.historialUv || [])].slice(0, 30),
      }));
      setUnreadUvNotif(notif);

      const localSent = await sendMobileUvNotification(notif, explotacion.nombreFundo);

      let serverSentCount = 0;
      const fbUser = auth.currentUser || firebaseUser;
      if (fbUser) {
        try {
          const token = await fbUser.getIdToken();
          const res = await sendServerTestUvPush({
            token,
            lat: opts.lat,
            lng: opts.lng,
            ubicacionNombre: opts.nombre,
            fundoNombre: explotacion.nombreFundo,
          });
          serverSentCount = res.sentCount || 0;
        } catch (err) {
          console.warn('Envío Push servidor opcional omitido:', err);
        }
      }

      return {
        ok: true,
        message:
          serverSentCount > 0
            ? `Alerta UV de prueba enviada a ${serverSentCount} celular(es) vinculado(s) (UV Máx ${forecast.uvMaximoDia.toFixed(1)} · ${forecast.nivelRiesgo}).`
            : localSent
            ? `Notificación UV enviada a este dispositivo (UV Máx ${forecast.uvMaximoDia.toFixed(1)} · ${forecast.nivelRiesgo}).`
            : `Alerta UV generada en pantalla (UV Máx ${forecast.uvMaximoDia.toFixed(1)} · ${forecast.nivelRiesgo}). Activa el permiso del navegador para recibirla en el celular.`,
      };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.message || 'Error consultando el índice UV para la ubicación georreferenciada.',
      };
    }
  };

  // Si no hay usuario logueado en la sesión, renderizar pantalla de Login obligatoria
  if (!currentUser) {
    return (
      <>
        {quotaBanner}
        <LoginView
          usuarios={usuarios}
          onLoginSuccess={handleLoginSuccess}
          onGoogleLogin={handleGoogleLogin}
          onGoogleLogout={handleLogout}
          unauthorizedGoogleEmail={unauthorizedGoogleEmail}
          googleLoading={googleAuthLoading}
          fundoNombre={explotacion.nombreFundo}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        <OfflineIndicator
          hasPendingSync={pendingOfflineSync}
          pendingChanges={pendingOfflineQueue}
          syncState={syncState}
          onRetrySync={handleForceSync}
        />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-stone-50 dark:bg-stone-950 flex flex-col font-sans text-stone-900 dark:text-stone-100 selection:bg-emerald-200 dark:selection:bg-emerald-800 selection:text-emerald-950 dark:selection:text-emerald-50 transition-colors">
      {quotaBanner}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenNewLabor={handleOpenNewLabor}
        fundoNombre={explotacion.nombreFundo}
        lowStockCount={lowStockCount}
        lowStockFitoCount={lowStockFitoCount}
        lowStockMaterialesCount={lowStockMaterialesCount}
        onOpenAlertsModal={() => setIsAlertsModalOpen(true)}
        activeUser={activeUser}
        canEdit={canEdit}
        isAdmin={isAdmin}
        onRequestSwitchUser={() => openSwitchUserModal()}
        onLogout={handleLogout}
        syncState={syncState}
        lastSyncTime={lastSyncTime}
        onForceSync={handleForceSync}
        getStorageStats={() => measureStorageStats(buildFullStateData())}
        isGoogleCloudConnected={Boolean(auth.currentUser || firebaseUser)}
        googleUserEmail={(auth.currentUser || firebaseUser)?.email || null}
        onConnectGoogle={handleGoogleLogin}
        onOpenResetModal={guardAdmin(() => setIsResetConfirmOpen(true))}
        alertasProactivasCount={alertasProactivas.length}
        alertaHeladaActiva={Boolean(
          clima?.alertaHelada ||
            evalSensorGlobal.bajoUmbralCritico ||
            Boolean(unreadFrostNotifForUser) ||
            (evalSensorGlobal.sensorActivo && clima.tempMinima <= configControlHeladas.umbralAlertaC)
        )}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {permissionErrorToast && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3">
          <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-900 dark:text-rose-100 text-xs flex items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
              <span>{permissionErrorToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setPermissionErrorToast(null)}
              className="text-rose-700 dark:text-rose-300 hover:text-rose-950 dark:hover:text-white p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {(unreadFrostNotifForUser || evalSensorGlobal.bajoUmbralCritico || liveBroadcastAlert) && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3">
          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-xl text-rose-950 dark:text-rose-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <BellRing className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="font-black text-rose-900 dark:text-rose-100">
                  {unreadFrostNotifForUser?.titulo ||
                    liveBroadcastAlert ||
                    `ALERTA CRÍTICA DE HELADA: Sensor ${evalSensorGlobal.tempSensorC.toFixed(1)}°C (< ${evalSensorGlobal.umbralCriticoC.toFixed(1)}°C)`}
                </div>
                <p className="text-[11px] text-rose-900 dark:text-rose-200 leading-snug">
                  {unreadFrostNotifForUser?.mensaje ||
                    `Temperatura bajo umbral crítico (${evalSensorGlobal.umbralCriticoC.toFixed(1)}°C). Notificación dirigida al Administrador y a todo el equipo.`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeTab !== 'heladas' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('heladas')}
                  className="px-3 py-1.5 bg-white dark:bg-stone-800 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-900 dark:text-rose-100 border border-rose-300 dark:border-rose-700 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Snowflake className="w-3.5 h-3.5 text-cyan-800 dark:text-cyan-400" />
                  <span>Ir a Control Heladas</span>
                </button>
              )}
              {unreadFrostNotifForUser && (
                <button
                  type="button"
                  onClick={() => {
                    handleAcknowledgeNotificacionHelada(unreadFrostNotifForUser.id);
                    setLiveBroadcastAlert(null);
                  }}
                  className="px-3 py-1.5 bg-rose-800 hover:bg-rose-900 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirmar Lectura</span>
                </button>
              )}
              {!unreadFrostNotifForUser && liveBroadcastAlert && (
                <button
                  type="button"
                  onClick={() => setLiveBroadcastAlert(null)}
                  className="p-1 text-rose-700 dark:text-rose-300 hover:text-rose-950 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {unreadUvNotif && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3">
          <div className="p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded-xl text-amber-950 dark:text-amber-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <Sun className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="font-black text-amber-950 dark:text-amber-100">
                  Alerta Diaria Radiación UV ({unreadUvNotif.horaProgramada} hrs) · Máx {unreadUvNotif.uvMaximoDia.toFixed(1)} ({unreadUvNotif.nivelRiesgo})
                </div>
                <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                  <span className="font-semibold">{unreadUvNotif.ubicacionNombre}</span> ({unreadUvNotif.latitud.toFixed(4)}°, {unreadUvNotif.longitud.toFixed(4)}°) · Pico a las {unreadUvNotif.horaPicoUv}. {unreadUvNotif.recomendacion}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeTab !== 'clima' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('clima')}
                  className="px-3 py-1.5 bg-white dark:bg-stone-800 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-700 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sun className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Ver Clima y UV</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleAcknowledgeUvNotif(unreadUvNotif.id)}
                className="px-3 py-1.5 bg-amber-800 hover:bg-amber-900 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Entendido</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ErrorBoundary fallbackTab={() => setActiveTab('dashboard')}>
        <main className="flex-1 max-w-7xl w-full mx-auto px-safe sm:px-6 lg:px-8 pt-5 pb-safe-main sm:py-6">
        {activeTab === 'dashboard' && (
          <DashboardView
            explotacion={explotacion}
            parcelas={parcelas}
            labores={labores}
            inventario={inventario}
            registrosPozo={registrosPozo}
            clima={clima}
            horasFrio={normalizarCondicionHorasFrio(horasFrio, registrosTermicos)}
            registrosTermicos={registrosTermicos}
            usuarios={usuarios}
            activeUserId={activeUser?.id || activeUserId}
            canEdit={canEditTab(activeUser, 'labores')}
            canEditTabFn={(tab) => canEditTab(activeUser, tab)}
            isAdmin={isAdmin}
            onOpenNewLaborWithDefaults={handleOpenNewLaborWithDefaults}
            onNavigateTab={setActiveTab}
            onEditExplotacion={guardAdmin(() => setIsExplotacionModalOpen(true))}
            onOpenAlertsModal={() => setIsAlertsModalOpen(true)}
            onEditLabor={handleEditLabor}
            onDeleteLabor={handleDeleteLabor}
            alertasProactivas={alertasProactivas}
            onDismissLowStockAlert={handleDismissLowStockAlert}
            fenologia={fenologia}
            ordenesTrabajo={ordenesTrabajo}
            focosPsa={planillaBpa.focosPsa || []}
            bioseguridadLogs={planillaBpa.bioseguridadLogs || []}
          />
        )}

        {activeTab === 'parcelas' && (
          <ParcelasView
            parcelas={parcelas}
            lugares={lugares}
            mapsApiKey={mapsApiKey}
            mapsKeyLoading={mapsKeyLoading}
            mapsKeyError={mapsKeyError}
            onRetryMapsKey={() => void fetchMapsClientConfig(3)}
            defaultCenter={{
              lat: explotacion.latitud ?? -39.628593,
              lng: explotacion.longitud ?? -72.461085,
            }}
            canEdit={canEditTab(activeUser, 'parcelas')}
            onAddParcela={guardTabEdit('parcelas', (p) => setParcelas((prev) => [...prev, p]))}
            onUpdateParcela={guardTabEdit('parcelas', (p) => setParcelas((prev) => prev.map((item) => item.id === p.id ? p : item)))}
            onDeleteParcela={guardTabEdit('parcelas', (id) => setParcelas((prev) => prev.filter((item) => item.id !== id)))}
            onAddLugar={guardTabEdit('parcelas', (l) => setLugares((prev) => [...prev, l]))}
            onUpdateLugar={guardTabEdit('parcelas', (l) => setLugares((prev) => prev.map((item) => item.id === l.id ? l : item)))}
            onDeleteLugar={guardTabEdit('parcelas', (id) => setLugares((prev) => prev.filter((item) => item.id !== id)))}
            onRegisterLaborForParcela={(pId) => handleOpenNewLaborWithDefaults(pId, undefined)}
            estadosFenologicosPersonalizados={estadosFenologicosCustom}
            onAddEstadoFenologicoCustom={handleAddEstadoFenologicoCustom}
          />
        )}

        {activeTab === 'cosecha' && (
          <CosechaMadurezView
            fundoNombre={explotacion.nombreFundo}
            parcelas={parcelas}
            muestreos={muestreosMadurez}
            onAddMuestreo={guardTabEdit('cosecha', (m) => setMuestreosMadurez((prev) => [m, ...prev]))}
            onDeleteMuestreo={guardTabEdit('cosecha', (id) => setMuestreosMadurez((prev) => prev.filter((m) => m.id !== id)))}
            cosechas={cosechasLote}
            onAddCosecha={guardTabEdit('cosecha', (c) => setCosechasLote((prev) => [c, ...prev]))}
            onDeleteCosecha={guardTabEdit('cosecha', (id) => setCosechasLote((prev) => prev.filter((c) => c.id !== id)))}
            liquidaciones={liquidacionesPacking}
            onAddLiquidacion={guardTabEdit('cosecha', (l) => setLiquidacionesPacking((prev) => [l, ...prev]))}
            onDeleteLiquidacion={guardTabEdit('cosecha', (id) => setLiquidacionesPacking((prev) => prev.filter((l) => l.id !== id)))}
            labores={labores}
            ordenesTrabajo={ordenesTrabajo}
            activeUserName={activeUser?.nombre}
            canEdit={canEditTab(activeUser, 'cosecha')}
          />
        )}

        {activeTab === 'ordenes' && (
          <OrdenesTrabajoView
            ordenes={ordenesTrabajo}
            parcelas={parcelas}
            inventario={inventario}
            maquinarias={maquinarias}
            usuarios={usuarios}
            activeUser={activeUser}
            explotacion={explotacion}
            clima={clima}
            canEdit={canEditTab(activeUser, 'ordenes')}
            onAddOrden={guardTabEdit('ordenes', handleAddOrden)}
            onUpdateOrden={handleUpdateOrden}
            onExecuteOrden={guardTabEdit('ordenes', (ordenId, aplicadorNombre, firma) => {
              setOrdenesTrabajo((prev) =>
                prev.map((o) => o.id === ordenId ? { 
                  ...o, 
                  estado: 'completada', 
                  aplicadorFirma: firma, 
                  aplicadorNombre,
                  destinatarioEntrega: o.tipoOrden === 'entrega_material_riego' ? aplicadorNombre : o.destinatarioEntrega,
                  recibidoPorFirma: o.tipoOrden === 'entrega_material_riego' ? firma : o.recibidoPorFirma,
                  fechaEjecucion: new Date().toISOString().split('T')[0] 
                } : o)
              );
            })}
            onDeleteOrden={guardTabEdit('ordenes', handleDeleteOrden)}
            onNavigateMateriales={() => setActiveTab('materiales')}
            tareasHuerto={tareasHuerto}
            onAddTarea={guardTabEdit('ordenes', (t) => setTareasHuerto((prev) => [t, ...prev]))}
            onUpdateTarea={guardTabEdit('ordenes', (t) => setTareasHuerto((prev) => prev.map((item) => (item.id === t.id ? t : item))))}
            onDeleteTarea={guardTabEdit('ordenes', (id) => setTareasHuerto((prev) => prev.filter((t) => t.id !== id)))}
          />
        )}

        {(activeTab === 'fitosanitarios' || activeTab === 'inventario') && (
          <FitosanitariosView
            inventario={inventario}
            explotacion={explotacion}
            canEdit={canEditTab(activeUser, 'fitosanitarios')}
            onAddInsumo={guardTabEdit('fitosanitarios', (i) => setInventario((prev) => [...prev, i]))}
            onUpdateInsumo={handleUpdateInsumoSafe}
            onDeleteInsumo={guardTabEdit('fitosanitarios', (id) => setInventario((prev) => prev.filter((item) => item.id !== id)))}
            onOpenAlertsModal={() => setIsAlertsModalOpen(true)}
            onRetroactiveEnrich={runRetroactiveEnrichment}
          />
        )}

        {activeTab === 'materiales' && (
          <MaterialesRiegoView
            inventario={inventario}
            explotacion={explotacion}
            canEdit={canEditTab(activeUser, 'materiales')}
            onAddInsumo={guardTabEdit('materiales', (i) => setInventario((prev) => [...prev, i]))}
            onUpdateInsumo={handleUpdateInsumoSafe}
            onDeleteInsumo={guardTabEdit('materiales', (id) => setInventario((prev) => prev.filter((item) => item.id !== id)))}
            onOpenAlertsModal={() => setIsAlertsModalOpen(true)}
          />
        )}

        {activeTab === 'pozo' && (
          <PozoView
            registrosPozo={registrosPozo}
            explotacion={explotacion}
            canEdit={canEditTab(activeUser, 'pozo')}
            onAddRegistroPozo={guardTabEdit('pozo', (r) => setRegistrosPozo((prev) => [r, ...prev]))}
            onUpdateRegistroPozo={guardTabEdit('pozo', (r) => setRegistrosPozo((prev) => prev.map((item) => item.id === r.id ? r : item)))}
            onDeleteRegistroPozo={guardTabEdit('pozo', (id) => setRegistrosPozo((prev) => prev.filter((p) => p.id !== id)))}
          />
        )}

        {activeTab === 'riego' && (
          <RiegoView
            turnosRiego={turnosRiego}
            onAddTurnoRiego={guardTabEdit('riego', (t) => setTurnosRiego((prev) => [t, ...prev]))}
            onUpdateTurnoRiego={guardTabEdit('riego', (t) => setTurnosRiego((prev) => prev.map((item) => item.id === t.id ? t : item)))}
            onDeleteTurnoRiego={guardTabEdit('riego', (id) => setTurnosRiego((prev) => prev.filter((t) => t.id !== id)))}
            parcelas={parcelas}
            clima={clima}
            explotacion={explotacion}
            canEdit={canEditTab(activeUser, 'riego')}
          />
        )}

        {activeTab === 'maquinarias' && (
          <MaquinariasView
            maquinarias={maquinarias}
            registrosMantencion={registrosMantencion}
            explotacion={explotacion}
            canEdit={canEditTab(activeUser, 'maquinarias')}
            onAddMaquinaria={guardTabEdit('maquinarias', (m) => setMaquinarias((prev) => [m, ...prev]))}
            onUpdateMaquinaria={guardTabEdit('maquinarias', (m) => setMaquinarias((prev) => prev.map((item) => item.id === m.id ? m : item)))}
            onDeleteMaquinaria={guardTabEdit('maquinarias', (id) => setMaquinarias((prev) => prev.filter((item) => item.id !== id)))}
            onAddMantencion={guardTabEdit('maquinarias', (reg) => setRegistrosMantencion((prev) => [reg, ...prev]))}
            onDeleteMantencion={guardTabEdit('maquinarias', (id) => setRegistrosMantencion((prev) => prev.filter((item) => item.id !== id)))}
          />
        )}

        {activeTab === 'fenologia' && (
          <HorasFrioFenologiaView
            parcelas={parcelas}
            onUpdateParcela={guardTabEdit('fenologia', (p) => setParcelas((prev) => prev.map((item) => (item.id === p.id ? p : item))))}
            horasFrio={horasFrio}
            onUpdateHorasFrio={guardTabEdit('fenologia', setHorasFrio)}
            registrosTermicos={registrosTermicos}
            onAddRegistroTermico={guardTabEdit('fenologia', (r) => setRegistrosTermicos((prev) => [r, ...prev]))}
            onUpdateRegistroTermico={guardTabEdit('fenologia', (r) =>
              setRegistrosTermicos((prev) => prev.map((item) => (item.id === r.id ? r : item)))
            )}
            onDeleteRegistroTermico={guardTabEdit('fenologia', (id) =>
              setRegistrosTermicos((prev) => prev.filter((item) => item.id !== id))
            )}
            onReplaceRegistrosTermicos={guardTabEdit('fenologia', setRegistrosTermicos)}
            onAutoSyncTermica={runAutoTermicaSync}
            isAutoSyncingTermica={isAutoSyncingTermica}
            clima={clima}
            fenologia={fenologia}
            onAddFenologia={guardTabEdit('fenologia', (f) => setFenologia((prev) => [f, ...prev]))}
            onUpdateFenologia={guardTabEdit('fenologia', (f) => setFenologia((prev) => prev.map((item) => item.id === f.id ? f : item)))}
            onDeleteFenologia={guardTabEdit('fenologia', (id) => setFenologia((prev) => prev.filter((f) => f.id !== id)))}
            onReplaceFenologia={guardTabEdit('fenologia', setFenologia)}
            polinizacion={polinizacion}
            onAddPolinizacion={guardTabEdit('fenologia', (p) => setPolinizacion((prev) => [p, ...prev]))}
            onUpdatePolinizacion={guardTabEdit('fenologia', (p) => setPolinizacion((prev) => prev.map((item) => item.id === p.id ? p : item)))}
            onDeletePolinizacion={guardTabEdit('fenologia', (id) => setPolinizacion((prev) => prev.filter((p) => p.id !== id)))}
            estadosFenologicosPersonalizados={estadosFenologicosCustom}
            onAddEstadoFenologicoCustom={handleAddEstadoFenologicoCustom}
            onDeleteEstadoFenologicoCustom={handleDeleteEstadoFenologicoCustom}
            activeUserName={activeUser?.nombre}
            canEdit={canEditTab(activeUser, 'fenologia')}
            explotacion={explotacion}
          />
        )}

        {(activeTab === 'brotacion' || activeTab === 'botones' || activeTab === 'polinizacion' || activeTab === 'carga_raleo' || activeTab === 'cuaja_semillas') && (
          <PolinizacionFloracionView
            initialTab={
              activeTab === 'brotacion'
                ? 'brotacion'
                : activeTab === 'botones'
                ? 'botones'
                : activeTab === 'carga_raleo'
                ? 'carga_raleo'
                : activeTab === 'cuaja_semillas'
                ? 'cuaja_semillas'
                : 'colmenas'
            }
            parcelas={parcelas}
            muestreosBrotacion={muestreosBrotacion}
            onAddMuestreoBrotacion={guardTabEdit('brotacion', (m) => setMuestreosBrotacion((prev) => [m, ...prev]))}
            onUpdateMuestreoBrotacion={guardTabEdit('brotacion', (m) => setMuestreosBrotacion((prev) => prev.map((item) => (item.id === m.id ? m : item))))}
            onDeleteMuestreoBrotacion={guardTabEdit('brotacion', (id) => setMuestreosBrotacion((prev) => prev.filter((m) => m.id !== id)))}
            conteosBotones={conteosBotones}
            onAddConteoBotones={guardTabEdit('botones', (c) => setConteosBotones((prev) => [c, ...prev]))}
            onUpdateConteoBotones={guardTabEdit('botones', (c) => setConteosBotones((prev) => prev.map((item) => (item.id === c.id ? c : item))))}
            onDeleteConteoBotones={guardTabEdit('botones', (id) => setConteosBotones((prev) => prev.filter((c) => c.id !== id)))}
            sincroniasFlorales={sincroniasFlorales}
            onAddSincroniaFloral={guardTabEdit('polinizacion', (s) => setSincroniasFlorales((prev) => [s, ...prev]))}
            onUpdateSincroniaFloral={guardTabEdit('polinizacion', (s) => setSincroniasFlorales((prev) => prev.map((item) => (item.id === s.id ? s : item))))}
            onDeleteSincroniaFloral={guardTabEdit('polinizacion', (id) => setSincroniasFlorales((prev) => prev.filter((s) => s.id !== id)))}
            aplicacionesPolen={aplicacionesPolen}
            onAddAplicacionPolen={guardTabEdit('polinizacion', (a) => setAplicacionesPolen((prev) => [a, ...prev]))}
            onUpdateAplicacionPolen={guardTabEdit('polinizacion', (a) => setAplicacionesPolen((prev) => prev.map((item) => (item.id === a.id ? a : item))))}
            onDeleteAplicacionPolen={guardTabEdit('polinizacion', (id) => setAplicacionesPolen((prev) => prev.filter((a) => a.id !== id)))}
            planesCargaRaleo={planesCargaRaleo}
            onAddPlanCargaRaleo={guardTabEdit('carga_raleo', (p) => setPlanesCargaRaleo((prev) => [p, ...prev]))}
            onUpdatePlanCargaRaleo={guardTabEdit('carga_raleo', (p) => setPlanesCargaRaleo((prev) => prev.map((item) => (item.id === p.id ? p : item))))}
            onDeletePlanCargaRaleo={guardTabEdit('carga_raleo', (id) => setPlanesCargaRaleo((prev) => prev.filter((p) => p.id !== id)))}
            evaluacionesCuajaSemillas={evaluacionesCuajaSemillas}
            onAddEvaluacionCuajaSemillas={guardTabEdit('cuaja_semillas', (e) => setEvaluacionesCuajaSemillas((prev) => [e, ...prev]))}
            onUpdateEvaluacionCuajaSemillas={guardTabEdit('cuaja_semillas', (e) => setEvaluacionesCuajaSemillas((prev) => prev.map((item) => (item.id === e.id ? e : item))))}
            onDeleteEvaluacionCuajaSemillas={guardTabEdit('cuaja_semillas', (id) => setEvaluacionesCuajaSemillas((prev) => prev.filter((e) => e.id !== id)))}
            onUpdateParcela={(p) => {
              const targetTab =
                canEditTab(activeUser, activeTab)
                  ? activeTab
                  : canEditTab(activeUser, 'parcelas')
                  ? 'parcelas'
                  : activeTab;
              if (!canEditTab(activeUser, targetTab)) {
                notifyPermissionDenied('edit', activeTab);
                return;
              }
              setParcelas((prev) => prev.map((item) => (item.id === p.id ? p : item)));
            }}
            fenologia={fenologia}
            onAddFenologia={(f) => {
              if (!canEditTab(activeUser, activeTab) && !canEditTab(activeUser, 'fenologia')) {
                notifyPermissionDenied('edit', activeTab);
                return;
              }
              setFenologia((prev) => [f, ...prev]);
            }}
            onUpdateFenologia={(f) => {
              if (!canEditTab(activeUser, activeTab) && !canEditTab(activeUser, 'fenologia')) {
                notifyPermissionDenied('edit', activeTab);
                return;
              }
              setFenologia((prev) => prev.map((item) => (item.id === f.id ? f : item)));
            }}
            estadosFenologicosPersonalizados={estadosFenologicosCustom}
            onAddEstadoFenologicoCustom={handleAddEstadoFenologicoCustom}
            activeUserName={activeUser?.nombre}
            canEdit={canEditTab(activeUser, activeTab)}
            canEditByTab={(tab) => canEditTab(activeUser, tab)}
          />
        )}

        {activeTab === 'labores' && (
          <LaboresView
            labores={labores}
            parcelas={parcelas}
            explotacion={explotacion}
            canEdit={canEditTab(activeUser, 'labores')}
            onOpenNewLabor={handleOpenNewLabor}
            onOpenNewFertilizacion={() => handleOpenNewLaborWithDefaults(undefined, 'fertilizacion')}
            onEditLabor={handleEditLabor}
            onDeleteLabor={handleDeleteLabor}
          />
        )}

        {activeTab === 'clima' && (
          <ClimaView
            clima={clima}
            onUpdateClima={guardTabEdit('clima', setClima)}
            alertaUvConfig={alertaUvConfig}
            onUpdateAlertaUvConfig={guardTabEdit('clima', setAlertaUvConfig)}
            onActivateMobileUvPush={handleActivateMobileUvPush}
            onTriggerTestUvAlert={handleTriggerTestUvAlert}
            eventualidades={eventualidades}
            parcelas={parcelas}
            explotacion={explotacion}
            onUpdateExplotacion={guardTabEdit('clima', setExplotacion)}
            activeUserName={activeUser?.nombre}
            onAddEventualidad={guardTabEdit('clima', (ev) => setEventualidades((prev) => [ev, ...prev]))}
            onUpdateEventualidad={guardTabEdit('clima', (ev) =>
              setEventualidades((prev) => prev.map((item) => (item.id === ev.id ? ev : item)))
            )}
            onDeleteEventualidad={guardTabEdit('clima', (id) =>
              setEventualidades((prev) => prev.filter((item) => item.id !== id))
            )}
            canEdit={canEditTab(activeUser, 'clima')}
            onNavigateControlHeladas={() => setActiveTab('heladas')}
            horasFrio={normalizarCondicionHorasFrio(horasFrio, registrosTermicos)}
            registrosTermicos={registrosTermicos}
          />
        )}

        {activeTab === 'heladas' && (
          <ControlHeladasView
            controles={controlesHelada}
            onAddControl={guardTabEdit('heladas', (c) => setControlesHelada((prev) => [c, ...prev]))}
            onUpdateControl={guardTabEdit('heladas', (c) =>
              setControlesHelada((prev) => prev.map((item) => (item.id === c.id ? c : item)))
            )}
            onDeleteControl={guardTabEdit('heladas', (id) =>
              setControlesHelada((prev) => prev.filter((item) => item.id !== id))
            )}
            config={configControlHeladas}
            onUpdateConfig={guardTabEdit('heladas', setConfigControlHeladas)}
            clima={clima}
            onUpdateClima={guardTabEdit('heladas', setClima)}
            parcelas={parcelas}
            explotacion={explotacion}
            eventualidades={eventualidades}
            fenologia={fenologia}
            estadosFenologicosPersonalizados={estadosFenologicosCustom}
            usuarios={usuarios}
            activeUser={activeUser}
            activeUserName={activeUser?.nombre}
            canEdit={canEditTab(activeUser, 'heladas')}
            onAcknowledgeNotificacion={handleAcknowledgeNotificacionHelada}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'monitoreo' && (
          <MonitoreoView
            labores={labores}
            parcelas={parcelas}
            explotacion={explotacion}
            canEdit={canEditTab(activeUser, 'monitoreo')}
            onOpenNewLaborWithDefaults={handleOpenNewLaborWithDefaults}
            onSaveQuickObservation={handleSaveLabor}
            onDeleteObservation={handleDeleteLabor}
            focosPsa={planillaBpa.focosPsa || []}
            bioseguridadLogs={planillaBpa.bioseguridadLogs || []}
            onSaveFocoPsa={guardTabEdit('monitoreo', (foco) =>
              setPlanillaBpa((prev) => {
                const norm = normalizePlanillaBpa(prev);
                const list = norm.focosPsa || [];
                const exists = list.some((item) => item.id === foco.id);
                return {
                  ...norm,
                  focosPsa: exists
                    ? list.map((item) => (item.id === foco.id ? foco : item))
                    : [foco, ...list],
                };
              })
            )}
            onDeleteFocoPsa={guardTabEdit('monitoreo', (id) =>
              setPlanillaBpa((prev) => {
                const norm = normalizePlanillaBpa(prev);
                return {
                  ...norm,
                  focosPsa: (norm.focosPsa || []).filter((item) => item.id !== id),
                };
              })
            )}
            onAddBioseguridadLog={guardTabEdit('monitoreo', (log) =>
              setPlanillaBpa((prev) => {
                const norm = normalizePlanillaBpa(prev);
                return {
                  ...norm,
                  bioseguridadLogs: [log, ...(norm.bioseguridadLogs || [])],
                };
              })
            )}
            onDeleteBioseguridadLog={guardTabEdit('monitoreo', (id) =>
              setPlanillaBpa((prev) => {
                const norm = normalizePlanillaBpa(prev);
                return {
                  ...norm,
                  bioseguridadLogs: (norm.bioseguridadLogs || []).filter((item) => item.id !== id),
                };
              })
            )}
            inventario={inventario}
            onDeductInsumoStock={guardTabEdit('monitoreo', (insumoId, cantidad) => {
              if (!insumoId || !Number.isFinite(cantidad) || cantidad <= 0) return;
              setInventario((prev) => {
                const plan = construirPlanesDeduccionFefo(prev, [{ insumoId, cantidad }]);
                if (plan.lotesConsumidosTotales.length > 0) {
                  return aplicarDeduccionFefoInventario(prev, plan.lotesConsumidosTotales);
                }
                return prev.map((item) =>
                  item.id === insumoId
                    ? {
                        ...item,
                        stockActual: Math.max(0, roundAgroDecimal(item.stockActual - cantidad, 4)),
                        consumoHistoricoAcumulado: roundAgroDecimal(
                          (item.consumoHistoricoAcumulado || 0) + cantidad,
                          4
                        ),
                      }
                    : item
                );
              });
            })}
            clima={clima}
            eventualidades={eventualidades}
            activeUserName={activeUser?.nombre}
          />
        )}

        {activeTab === 'calculadora' && (
          <CalculadoraView
            etoClimaActual={clima?.evapotranspiracionEtoMmDia}
            kcClimaActual={resolveClimaKc(clima).kc}
            horasFrio={normalizarCondicionHorasFrio(horasFrio, registrosTermicos)}
            tempMinActual={clima?.tempMinima}
            tempMaxActual={clima?.tempMaxima}
          />
        )}

        {activeTab === 'laboratorio' && (
          <LaboratorioView
            analisis={analisisLaboratorio}
            parcelas={parcelas}
            onAddAnalisis={guardTabEdit('laboratorio', (a) => setAnalisisLaboratorio((prev) => [a, ...prev]))}
            onDeleteAnalisis={guardTabEdit('laboratorio', (id) => setAnalisisLaboratorio((prev) => prev.filter((a) => a.id !== id)))}
            canEdit={canEditTab(activeUser, 'laboratorio')}
          />
        )}

        {activeTab === 'auditoria' && (
          <CumplimientoAuditoriaView
            usuarios={usuarios}
            inventario={inventario}
            analisisLaboratorio={analisisLaboratorio}
            registrosPozo={registrosPozo}
            cosechasLote={cosechasLote}
            muestreosMadurez={muestreosMadurez}
            parcelas={parcelas}
            registrosEnvases={registrosEnvases}
            onAddEnvase={guardTabEdit('auditoria', (r) => setRegistrosEnvases((prev) => [r, ...prev]))}
            onDeleteEnvase={guardTabEdit('auditoria', (id) => setRegistrosEnvases((prev) => prev.filter((e) => e.id !== id)))}
            calibracionesEquipo={calibracionesEquipo}
            onAddCalibracion={guardTabEdit('auditoria', (c) => setCalibracionesEquipo((prev) => [c, ...prev]))}
            onDeleteCalibracion={guardTabEdit('auditoria', (id) => setCalibracionesEquipo((prev) => prev.filter((c) => c.id !== id)))}
            auditoriaManual={auditoriaManual}
            onToggleAuditoriaManual={guardTabEdit('auditoria', (key) =>
              setAuditoriaManual((prev) => ({ ...prev, [key]: !prev[key] }))
            )}
            planillaBpa={planillaBpa}
            onUpdatePlanillaBpa={guardTabEdit('auditoria', (nextPlanilla) => setPlanillaBpa(nextPlanilla))}
            fundoNombre={explotacion.nombreFundo}
            activeUserName={activeUser?.nombre}
            canEdit={canEditTab(activeUser, 'auditoria')}
          />
        )}

        {activeTab === 'planificacion' && (
          <PlanificacionTemporadasView
            parcelas={parcelas}
            usuarios={usuarios}
            horasFrio={normalizarCondicionHorasFrio(horasFrio, registrosTermicos)}
            turnosRiego={turnosRiego}
            registrosPozo={registrosPozo}
            cosechasLote={cosechasLote}
            liquidacionesPacking={liquidacionesPacking}
            evaluacionesCuaja={evaluacionesCuajaSemillas}
            tareasHuerto={tareasHuerto}
            onAddTarea={guardTabEdit('planificacion', (t) => setTareasHuerto((prev) => [t, ...prev]))}
            onUpdateTarea={guardTabEdit('planificacion', (t) => setTareasHuerto((prev) => prev.map((item) => (item.id === t.id ? t : item))))}
            onDeleteTarea={guardTabEdit('planificacion', (id) => setTareasHuerto((prev) => prev.filter((t) => t.id !== id)))}
            resumenesTemporada={resumenesTemporada}
            onAddResumenTemporada={guardTabEdit('planificacion', (r) => setResumenesTemporada((prev) => [r, ...prev]))}
            onDeleteResumenTemporada={guardTabEdit('planificacion', (id) => setResumenesTemporada((prev) => prev.filter((r) => r.id !== id)))}
            alertasProactivas={alertasProactivas}
            onDismissLowStockAlert={handleDismissLowStockAlert}
            onNavigateTab={setActiveTab}
            fenologia={fenologia}
            onAddFenologia={guardTabEdit('planificacion', (f) => setFenologia((prev) => [f, ...prev]))}
            onUpdateFenologia={guardTabEdit('planificacion', (f) => setFenologia((prev) => prev.map((item) => (item.id === f.id ? f : item))))}
            onDeleteFenologia={guardTabEdit('planificacion', (id) => setFenologia((prev) => prev.filter((f) => f.id !== id)))}
            onReplaceFenologia={guardTabEdit('planificacion', setFenologia)}
            onUpdateParcela={guardTabEdit('planificacion', (p) => setParcelas((prev) => prev.map((item) => (item.id === p.id ? p : item))))}
            estadosFenologicosPersonalizados={estadosFenologicosCustom}
            onAddEstadoFenologicoCustom={handleAddEstadoFenologicoCustom}
            onDeleteEstadoFenologicoCustom={handleDeleteEstadoFenologicoCustom}
            canEdit={canEditTab(activeUser, 'planificacion')}
          />
        )}

        {activeTab === 'informe' && (
          <InformeOficialView
            explotacion={explotacion}
            parcelas={parcelas}
            labores={labores}
            horasFrio={normalizarCondicionHorasFrio(horasFrio, registrosTermicos)}
            fenologia={fenologia}
            fullData={buildFullStateData()}
            isAdmin={isAdmin}
            onImportJSON={guardAdmin((e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                  try {
                    const parsed = JSON.parse(event.target?.result as string);
                    if (parsed.explotacion) setExplotacion(parsed.explotacion);
                    if (parsed.parcelas) setParcelas(parsed.parcelas);
                    if (parsed.labores) setLabores(parsed.labores);
                    if (parsed.inventario) setInventario(parsed.inventario);
                    if (parsed.registrosPozo) setRegistrosPozo(parsed.registrosPozo);
                    if (parsed.maquinarias) setMaquinarias(parsed.maquinarias);
                    if (parsed.registrosMantencion) setRegistrosMantencion(parsed.registrosMantencion);
                    if (parsed.lugares) setLugares(parsed.lugares);
                    if (parsed.usuarios) setUsuarios(parsed.usuarios);
                    if (parsed.muestreosMadurez) setMuestreosMadurez(parsed.muestreosMadurez);
                    if (parsed.cosechasLote) setCosechasLote(parsed.cosechasLote);
                    if (parsed.ordenesTrabajo) setOrdenesTrabajo(parsed.ordenesTrabajo);
                    const importedRegs = Array.isArray(parsed.registrosTermicos) ? parsed.registrosTermicos : registrosTermicos;
                    if (Array.isArray(parsed.registrosTermicos)) setRegistrosTermicos(parsed.registrosTermicos);
                    if (parsed.horasFrio) setHorasFrio(normalizarCondicionHorasFrio(parsed.horasFrio, importedRegs));
                    if (parsed.fenologia) setFenologia(parsed.fenologia);
                    if (Array.isArray(parsed.estadosFenologicosPersonalizados)) setEstadosFenologicosCustom(parsed.estadosFenologicosPersonalizados);
                    if (parsed.polinizacion) setPolinizacion(parsed.polinizacion);
                    if (Array.isArray(parsed.turnosRiego)) setTurnosRiego(parsed.turnosRiego);
                    if (Array.isArray(parsed.eventualidades)) setEventualidades(parsed.eventualidades);
                    if (Array.isArray(parsed.controlesHelada)) setControlesHelada(parsed.controlesHelada);
                    if (parsed.configControlHeladas && typeof parsed.configControlHeladas === 'object') {
                      setConfigControlHeladas(normalizeConfigControlHeladas(parsed.configControlHeladas));
                    }
                    if (parsed.alertaUvConfig && typeof parsed.alertaUvConfig === 'object') {
                      setAlertaUvConfig(normalizeConfigAlertaUv(parsed.alertaUvConfig));
                    }
                    if (Array.isArray(parsed.liquidacionesPacking)) setLiquidacionesPacking(parsed.liquidacionesPacking);
                    if (Array.isArray(parsed.analisisLaboratorio)) setAnalisisLaboratorio(parsed.analisisLaboratorio);
                    if (Array.isArray(parsed.registrosEnvases)) setRegistrosEnvases(parsed.registrosEnvases);
                    if (Array.isArray(parsed.calibracionesEquipo)) setCalibracionesEquipo(parsed.calibracionesEquipo);
                    if (parsed.auditoriaManual && typeof parsed.auditoriaManual === 'object') setAuditoriaManual(parsed.auditoriaManual);
                    if (parsed.planillaBpa && typeof parsed.planillaBpa === 'object') setPlanillaBpa(normalizePlanillaBpa(parsed.planillaBpa));
                    if (Array.isArray(parsed.tareasHuerto)) setTareasHuerto(parsed.tareasHuerto);
                    if (Array.isArray(parsed.resumenesTemporada)) setResumenesTemporada(parsed.resumenesTemporada);
                  } catch (err) {
                    console.error('Error importando', err);
                  }
                };
                reader.readAsText(file);
              }
            })}
          />
        )}

        {activeTab === 'usuarios' && (
          <UsuariosView
            usuarios={usuarios}
            currentUser={activeUser || currentUser}
            activeUserId={(activeUser || currentUser).id}
            fundoNombre={explotacion.nombreFundo}
            isGoogleCloudConnected={Boolean(auth.currentUser || firebaseUser)}
            googleUserEmail={(auth.currentUser || firebaseUser)?.email || null}
            onConnectGoogle={handleGoogleLogin}
            onRequestSwitchUser={openSwitchUserModal}
            onAddUsuario={guardAdmin((u) => setUsuarios((prev) => [...prev, u]))}
            onUpdateUsuario={handleUpdateUsuarioSafe}
            onDeleteUsuario={guardAdmin((id) => setUsuarios((prev) => prev.filter((item) => item.id !== id)))}
          />
        )}
      </main>
      </ErrorBoundary>

      {/* Modales Globales */}
      {(canEditTab(activeUser, 'labores') || (activeTab === 'monitoreo' && canEditTab(activeUser, 'monitoreo'))) && (
        <ModalLabor
          isOpen={isLaborModalOpen}
          onClose={() => {
            setIsLaborModalOpen(false);
            setEditingLabor(null);
          }}
          onSave={handleSaveLabor}
          parcelas={parcelas}
          inventario={inventario}
          climaActual={clima}
          usuarios={usuarios}
          activeUserId={activeUser?.id || activeUserId}
          initialLabor={editingLabor}
          defaultParcelaId={defaultParcelaId}
          defaultTipoLabor={defaultTipoLabor}
        />
      )}

      {isAdmin && (
        <ModalExplotacion
          isOpen={isExplotacionModalOpen}
          onClose={() => setIsExplotacionModalOpen(false)}
          explotacion={explotacion}
          onSave={guardAdmin(setExplotacion)}
        />
      )}

      <AlertasStockModal
        isOpen={isAlertsModalOpen}
        onClose={() => setIsAlertsModalOpen(false)}
        inventario={inventario}
        canEdit={canEditTab(activeUser, 'fitosanitarios') || canEditTab(activeUser, 'materiales')}
        canEditItem={(item) => canEditTab(activeUser, resolveBodegaTabForInsumo(item))}
        isAdmin={isAdmin}
        onUpdateInsumo={handleUpdateInsumoSafe}
        onDismissAlert={handleDismissLowStockAlert}
        onDismissAllAlerts={handleDismissAllLowStockAlerts}
        onRestoreAlert={handleRestoreLowStockAlert}
        onRestoreAllAlerts={handleRestoreAllLowStockAlerts}
        onDeleteInsumo={(id) => {
          const target = inventario.find((i) => i.id === id);
          const tab = resolveBodegaTabForInsumo(target);
          if (!canEditTab(activeUser, tab)) {
            notifyPermissionDenied('edit', tab);
            return;
          }
          setInventario((prev) => prev.filter((i) => i.id !== id));
        }}
        onClearInventario={guardAdmin(() => {
          setInventario([]);
        })}
        onNavigateToInventario={() => {
          setIsAlertsModalOpen(false);
          setActiveTab('fitosanitarios');
        }}
      />

      {/* Modal Seguro de Cambio de Cuenta (Exige Contraseña Obligatoria) */}
      {isSwitchUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/70 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-md border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-emerald-950 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold text-sm">Cambiar de Usuario (Verificación de Clave)</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSwitchUserModalOpen(false);
                  setSwitchTargetUser(null);
                  setSwitchPassword('');
                  setSwitchError(null);
                }}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSwitchUser} className="p-5 space-y-3.5 text-xs">
              {switchTargetUser ? (
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400">Cuenta Seleccionada</div>
                  <div className="font-bold text-sm text-stone-900 dark:text-stone-100">{switchTargetUser.nombre}</div>
                  <div className="text-[11px] text-stone-600 dark:text-stone-300 flex items-center gap-2 flex-wrap">
                    <span>{getRolLabel(switchTargetUser.rol)}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getNivelAccesoMeta(getNivelAcceso(switchTargetUser), switchTargetUser).badgeClass}`}>
                      {getNivelAccesoMeta(getNivelAcceso(switchTargetUser), switchTargetUser).shortLabel}
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-200 mb-1">RUT o Correo del Usuario:</label>
                  <input
                    type="text"
                    value={switchIdentifier}
                    onChange={(e) => setSwitchIdentifier(e.target.value)}
                    placeholder="Ej. 12.845.219-4 o correo@gmail.com"
                    className="w-full p-2.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-medium text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-200 mb-1 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>Código o Clave Personal Obligatoria:</span>
                </label>
                <input
                  type="password"
                  value={switchPassword}
                  onChange={(e) => setSwitchPassword(e.target.value)}
                  placeholder="Ingresa la contraseña de la cuenta..."
                  className="w-full p-2.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-mono text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                  autoFocus
                />
              </div>

              {switchError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-800 dark:text-rose-200 font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>{switchError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsSwitchUserModalOpen(false);
                    setSwitchTargetUser(null);
                    setSwitchPassword('');
                    setSwitchError(null);
                  }}
                  className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer shadow-xs"
                >
                  Verificar e Ingresar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Opciones de Reinicio / Huerto en Blanco (Solo Administrador) */}
      {isAdmin && isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-stone-900 dark:bg-stone-950 text-white p-4 flex items-center justify-between border-b border-stone-800">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-400" />
                <h3 className="font-bold text-sm">Gestión de Datos del Huerto</h3>
              </div>
              <button onClick={() => setIsResetConfirmOpen(false)} className="text-stone-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-600 dark:text-stone-300">
                Selecciona cómo deseas configurar la base de datos de tu huerto:
              </p>

              {/* Opción 1: Iniciar Huerto en Blanco (Sin datos ficticios) */}
              <div className="p-4 rounded-xl border-2 border-emerald-500/40 dark:border-emerald-600/50 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-950 dark:text-emerald-200 text-sm flex items-center gap-1.5">
                    🌱 Iniciar Huerto en Blanco (100% Real)
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-700 text-white font-bold">
                    Recomendado
                  </span>
                </div>
                <p className="text-emerald-900 dark:text-emerald-200/80 text-[11px] leading-relaxed">
                  Elimina todos los cuarteles, labores, cosechas y órdenes de muestra ficticios. Te permite registrar desde cero tus cuarteles reales, variedades, densidades y faenas.
                </p>
                <button
                  type="button"
                  onClick={handleVaciarDatosMuestra}
                  className="w-full mt-2 py-2 px-3 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs cursor-pointer transition-colors"
                >
                  Vaciar Datos Ficticios e Iniciar Huerto Real
                </button>
              </div>

              {/* Opción 2: Restaurar Valores de Fábrica */}
              <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/70 space-y-1.5">
                <span className="font-bold text-stone-800 dark:text-stone-100 text-xs">
                  🔄 Restaurar Datos de Demostración (Fundo La Cabaña)
                </span>
                <p className="text-stone-500 dark:text-stone-400 text-[11px] leading-relaxed">
                  Recarga los 4 cuarteles de ejemplo, mediciones SAG y recetas demostrativas.
                </p>
                <button
                  type="button"
                  onClick={handleExecuteReset}
                  className="w-full mt-1 py-1.5 px-3 border border-stone-300 dark:border-stone-600 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 font-medium rounded-lg cursor-pointer transition-colors"
                >
                  Cargar Datos de Muestra de Fábrica
                </button>
              </div>

              <div className="flex justify-end pt-2 border-t border-stone-100 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsResetConfirmOpen(false)}
                  className="px-4 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer font-medium"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator
        hasPendingSync={pendingOfflineSync}
        pendingChanges={pendingOfflineQueue}
        syncState={syncState}
        onRetrySync={handleForceSync}
      />
    </div>
  );
}
