import React, { useState, useEffect, useMemo } from 'react';
import {
  ClimaCondiciones,
  CondicionHorasFrio,
  EventualidadHuerto,
  ExplotacionAgricola,
  Parcela,
  RegistroTermicoHuerto,
  TipoEventualidad
} from '../types/campo';
import {
  CloudSun,
  Thermometer,
  Droplet,
  Wind,
  AlertTriangle,
  CheckCircle2,
  Sun,
  ShieldAlert,
  Edit3,
  MapPin,
  RefreshCw,
  Search,
  Navigation,
  Calendar,
  Info,
  Plus,
  Trash2,
  Snowflake,
  CheckSquare,
  Square,
  Smartphone,
  BellRing,
  Clock,
  Camera,
  X
} from 'lucide-react';
import { ExportDocButtons } from './ExportDocButtons';
import { calcularGradosDiaPeriodo, getChileTodayISO } from '../utils/agroClimaCalculos';
import { exportEventualidadesPDF } from '../utils/pdfExport';
import { ConfigAlertaUv } from '../types/campo';
import {
  CLIMA_LOCATION_EVENT,
  clasificarRiesgoUv,
  DEFAULT_UV_ALERT_CONFIG,
  PronosticoUvGeorreferenciado,
  resolveOrchardGeoLocation,
  saveOrchardGeoLocation,
} from '../utils/uvAlertas';
import {
  type DiaPronosticoLive,
  fetchLiveOrchardWeather,
} from '../utils/liveWeather';
import { getBrowserNotificationPermission } from '../utils/notificacionesHelada';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { type HoraVentanaPulverizacion } from '../utils/pulverizacionHelper';
import {
  ESTACIONES_KC_KIWI,
  calcularETc,
  findPresetForKc,
  getDefaultSeasonalKc,
  resolveClimaKc,
} from '../utils/evapotranspiracion';
import { TablaTelemetriaClimaticaPanel } from './TablaTelemetriaClimaticaPanel';
import { VentanaPulverizacionPanel } from './VentanaPulverizacionPanel';
import { ComparadorLluviaAnualPanel } from './ComparadorLluviaAnualPanel';

interface ClimaViewProps {
  clima: ClimaCondiciones;
  onUpdateClima: (clima: ClimaCondiciones) => void;
  alertaUvConfig?: ConfigAlertaUv;
  onUpdateAlertaUvConfig?: (cfg: ConfigAlertaUv) => void;
  onActivateMobileUvPush?: (opts: { lat: number; lng: number; nombre: string }) => Promise<{ ok: boolean; message: string }>;
  onTriggerTestUvAlert?: (opts: { lat: number; lng: number; nombre: string }) => Promise<{ ok: boolean; message: string }>;
  eventualidades?: EventualidadHuerto[];
  parcelas?: Parcela[];
  explotacion?: ExplotacionAgricola;
  onUpdateExplotacion?: (explotacion: ExplotacionAgricola) => void;
  activeUserName?: string;
  onAddEventualidad?: (ev: EventualidadHuerto) => void;
  onUpdateEventualidad?: (ev: EventualidadHuerto) => void;
  onDeleteEventualidad?: (id: string) => void;
  canEdit?: boolean;
  onNavigateControlHeladas?: () => void;
  horasFrio?: CondicionHorasFrio;
  registrosTermicos?: RegistroTermicoHuerto[];
}

const TIPOS_EVENTUALIDAD: TipoEventualidad[] = [
  'Helada Radiativa',
  'Helada Advectiva',
  'Granizo',
  'Lluvia Intensa / Temporal',
  'Viento Fuerte',
  'Ola de Calor',
  'Corte Energía / Agua',
  'Otra'
];

const SEVERIDADES_EVENTO: EventualidadHuerto['severidad'][] = [
  'Leve',
  'Moderada',
  'Severa',
  'Crítica'
];

function calcularDuracionEventoHrs(inicio?: string, termino?: string): number | undefined {
  if (!inicio || !termino) return undefined;
  const [hi, mi] = inicio.split(':').map(Number);
  const [ht, mt] = termino.split(':').map(Number);
  if ([hi, mi, ht, mt].some((n) => Number.isNaN(n))) return undefined;
  let mIni = hi * 60 + mi;
  let mFin = ht * 60 + mt;
  if (mFin < mIni) mFin += 24 * 60;
  return Number(((mFin - mIni) / 60).toFixed(1));
}

interface GeoResultado {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

type DiaPronostico = DiaPronosticoLive;

// Ubicación por defecto de respaldo (Entrada Principal)
export const UBICACION_ENTRADA_PRINCIPAL = {
  nombre: 'Entrada Principal (-39.6286, -72.4611)',
  lat: -39.628593,
  lng: -72.461085
};

// Comunas y puntos clave para selección rápida
const COMUNAS_RAPIDAS = [
  { nombre: 'Entrada Principal Fundo', region: 'Mi Predio', lat: -39.628593, lng: -72.461085 },
  { nombre: 'Curicó', region: 'Maule', lat: -34.9828, lng: -71.2394 },
  { nombre: 'Sagrada Familia', region: 'Maule', lat: -35.0342, lng: -71.3853 },
  { nombre: 'Romeral', region: 'Maule', lat: -34.9667, lng: -71.1333 },
  { nombre: 'Molina', region: 'Maule', lat: -35.1147, lng: -71.2828 },
  { nombre: 'Lanco / Panguipulli', region: 'Los Ríos', lat: -39.6000, lng: -72.4600 },
  { nombre: 'San Fernando', region: 'O\'Higgins', lat: -34.5833, lng: -70.9833 },
  { nombre: 'Talca', region: 'Maule', lat: -35.4264, lng: -71.6554 }
];

export const ClimaView: React.FC<ClimaViewProps> = ({
  clima: climaProp,
  onUpdateClima,
  alertaUvConfig = DEFAULT_UV_ALERT_CONFIG,
  onUpdateAlertaUvConfig,
  onActivateMobileUvPush,
  onTriggerTestUvAlert,
  eventualidades = [],
  parcelas = [],
  explotacion,
  onUpdateExplotacion,
  activeUserName = 'Encargado de Huerto',
  onAddEventualidad,
  onUpdateEventualidad,
  onDeleteEventualidad,
  canEdit = true,
  onNavigateControlHeladas,
  horasFrio,
  registrosTermicos = [],
}) => {
  const [localClima, setLocalClima] = useState<ClimaCondiciones>(climaProp);
  useEffect(() => {
    setLocalClima(climaProp);
  }, [climaProp]);
  const clima = canEdit ? climaProp : localClima;
  const { kc: kcActual, label: kcLabel, presetId: kcPresetId } = resolveClimaKc(clima);
  const etcActual = calcularETc(clima.evapotranspiracionEtoMmDia, kcActual);
  const [uvForecastLive, setUvForecastLive] = useState<PronosticoUvGeorreferenciado | null>(null);
  const [uvPushFeedback, setUvPushFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPushBusy, setIsPushBusy] = useState(false);

  const [fotoZoomUrl, setFotoZoomUrl] = useState<string | null>(null);

  // Ubicación seleccionada unificada (localStorage / explotación / UV personalizada)
  const initialGeo = resolveOrchardGeoLocation(explotacion, parcelas, alertaUvConfig);
  const [ubicacionNombre, setUbicacionNombre] = useState<string>(initialGeo.nombre);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialGeo.lat,
    lng: initialGeo.lng,
  });
  const [showCoordEditor, setShowCoordEditor] = useState(false);
  const [manualLatInput, setManualLatInput] = useState<string>(() => initialGeo.lat.toFixed(6));
  const [manualLngInput, setManualLngInput] = useState<string>(() => initialGeo.lng.toFixed(6));

  const [busquedaTexto, setBusquedaTexto] = useState('');
  const [resultadosBusqueda, setResultadosBusqueda] = useState<GeoResultado[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResultados, setShowResultados] = useState(false);
  const [isLoadingClima, setIsLoadingClima] = useState(false);
  const [ultimaSincronizacion, setUltimaSincronizacion] = useState<string>(() => {
    return localStorage.getItem('fundo_clima_ultima_sync') || 'En línea';
  });
  const [pronostico7Dias, setPronostico7Dias] = useState<DiaPronostico[]>([]);
  const [hourlyPulv, setHourlyPulv] = useState<HoraVentanaPulverizacion[]>([]);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);
  const [lluviaAnualSummary, setLluviaAnualSummary] = useState<{
    currentYear: number;
    totalAnioMm: number;
    prevYear: number | null;
    prevYearMismaFechaMm: number | null;
    promedioMismaFechaMm: number;
  } | null>(null);

  // Modal para edición manual de respaldo
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [formData, setFormData] = useState<ClimaCondiciones>({ ...clima });

  // Estado de Bitácora Anual de Eventualidades (Heladas, Granizo, Temporales)
  const currentYear = new Date().getFullYear();
  const [filtroAnio, setFiltroAnio] = useState<string>('todos');
  const [filtroTipoEv, setFiltroTipoEv] = useState<string>('todos');
  const [isEventoModalOpen, setIsEventoModalOpen] = useState(false);
  const [editingEvento, setEditingEvento] = useState<EventualidadHuerto | null>(null);
  const [eventoToDelete, setEventoToDelete] = useState<EventualidadHuerto | null>(null);
  const [eventoForm, setEventoForm] = useState<Partial<EventualidadHuerto>>({
    fecha: getChileTodayISO(),
    horaInicio: '03:00',
    horaTermino: '07:30',
    duracionHoras: 4.5,
    anio: currentYear,
    tipo: 'Helada Radiativa',
    severidad: 'Moderada',
    tempMinimaC: undefined,
    tempMaximaC: undefined,
    precipitacionMm: undefined,
    vientoKmH: undefined,
    parcelasIds: [],
    parcelasNombres: [],
    estadoFenologico: '',
    danioEstimadoPct: 0,
    medidaMitigacion: '',
    registradoPor: activeUserName,
    observaciones: '',
    fotoEvidenciaDataUrl: ''
  });

  const aniosDisponibles = useMemo(() => {
    const years = new Set<number>([currentYear]);
    eventualidades.forEach((ev) => {
      if (ev.anio) years.add(ev.anio);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [eventualidades, currentYear]);

  const eventualidadesFiltradas = useMemo(() => {
    return eventualidades
      .filter((ev) => (filtroAnio === 'todos' ? true : String(ev.anio) === filtroAnio))
      .filter((ev) => (filtroTipoEv === 'todos' ? true : ev.tipo === filtroTipoEv))
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  }, [eventualidades, filtroAnio, filtroTipoEv]);

  const statsEventualidades = useMemo(() => {
    const heladas = eventualidadesFiltradas.filter((ev) =>
      ev.tipo.toLowerCase().includes('helada')
    );
    const tempsMin = eventualidadesFiltradas
      .map((ev) => ev.tempMinimaC)
      .filter((t): t is number => typeof t === 'number' && !Number.isNaN(t));
    const minAbsoluta = tempsMin.length > 0 ? Math.min(...tempsMin) : null;
    const horasTotales = eventualidadesFiltradas.reduce(
      (acc, ev) => acc + (ev.duracionHoras || 0),
      0
    );
    return {
      total: eventualidadesFiltradas.length,
      heladas: heladas.length,
      minAbsoluta,
      horasTotales: Number(horasTotales.toFixed(1))
    };
  }, [eventualidadesFiltradas]);

  // Consulta en vivo a Open-Meteo API
  const fetchClimaEnVivo = async (lat: number, lng: number, nombre?: string) => {
    setIsLoadingClima(true);
    setErrorMensaje(null);
    try {
      const live = await fetchLiveOrchardWeather({
        lat,
        lng,
        existingClima: clima,
      });

      setUvForecastLive(live.uvForecast);
      setHourlyPulv(live.hourlyPulv);
      setPronostico7Dias(live.pronostico7Dias);

      const timestamp = `Hoy a las ${new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })} hrs`;
      setUltimaSincronizacion(timestamp);
      localStorage.setItem('fundo_clima_ultima_sync', timestamp);

      if (nombre) {
        setUbicacionNombre(nombre);
        localStorage.setItem('fundo_clima_nombre', nombre);
      }
      localStorage.setItem('fundo_clima_lat', lat.toString());
      localStorage.setItem('fundo_clima_lng', lng.toString());
      setCoords({ lat, lng });
      setManualLatInput(lat.toFixed(6));
      setManualLngInput(lng.toFixed(6));

      setLocalClima(live.clima);
      if (canEdit) {
        onUpdateClima(live.clima);
      }
    } catch (err: any) {
      console.error('Error al obtener clima en vivo:', err);
      setErrorMensaje(err.message || 'No se pudo conectar a la estación meteorológica');
    } finally {
      setIsLoadingClima(false);
    }
  };

  // Propaga cambio explícito de ubicación del huerto a localStorage, explotación, alertas UV y cálculo térmico
  const applyAndFetchLocation = (lat: number, lng: number, nombre: string) => {
    saveOrchardGeoLocation(lat, lng, nombre);
    setUbicacionNombre(nombre);
    setCoords({ lat, lng });
    setManualLatInput(lat.toFixed(6));
    setManualLngInput(lng.toFixed(6));

    if (canEdit && onUpdateExplotacion && explotacion) {
      const diffLat = Math.abs((explotacion.latitud ?? 0) - lat);
      const diffLng = Math.abs((explotacion.longitud ?? 0) - lng);
      if (diffLat > 0.0001 || diffLng > 0.0001) {
        onUpdateExplotacion({
          ...explotacion,
          latitud: Number(lat.toFixed(6)),
          longitud: Number(lng.toFixed(6)),
        });
      }
    }

    if (canEdit && onUpdateAlertaUvConfig && alertaUvConfig) {
      onUpdateAlertaUvConfig({
        ...alertaUvConfig,
        usarUbicacionClima: true,
        ubicacionNombre: nombre,
      });
    }

    void fetchClimaEnVivo(lat, lng, nombre);
  };

  // Carga automática inicial al montar el componente (clima georreferenciado)
  useEffect(() => {
    void fetchClimaEnVivo(coords.lat, coords.lng, ubicacionNombre);
  }, []);

  // Escuchar cambios externos de coordenadas (ej. desde ModalExplotacion)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onExternalGeo = (ev: Event) => {
      const detail = (ev as CustomEvent<{ lat?: number; lng?: number; nombre?: string }>).detail;
      if (
        detail &&
        typeof detail.lat === 'number' &&
        typeof detail.lng === 'number' &&
        Number.isFinite(detail.lat) &&
        Number.isFinite(detail.lng)
      ) {
        if (Math.abs(detail.lat - coords.lat) > 0.0001 || Math.abs(detail.lng - coords.lng) > 0.0001) {
          void fetchClimaEnVivo(detail.lat, detail.lng, detail.nombre || ubicacionNombre);
        } else if (detail.nombre && detail.nombre !== ubicacionNombre) {
          setUbicacionNombre(detail.nombre);
        }
      }
    };
    window.addEventListener(CLIMA_LOCATION_EVENT, onExternalGeo);
    return () => window.removeEventListener(CLIMA_LOCATION_EVENT, onExternalGeo);
  }, [coords.lat, coords.lng, ubicacionNombre]);

  // Búsqueda de comuna en Open-Meteo Geocoding (prioriza resultados de Chile)
  const handleBuscar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!busquedaTexto.trim()) return;

    setIsSearching(true);
    setErrorMensaje(null);
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(busquedaTexto.trim())}&count=8&language=es&format=json`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.results && data.results.length > 0) {
        const sorted = [...data.results].sort((a: GeoResultado & { country_code?: string }, b: GeoResultado & { country_code?: string }) => {
          const aCl = a.country_code === 'CL' || a.country === 'Chile' ? 1 : 0;
          const bCl = b.country_code === 'CL' || b.country === 'Chile' ? 1 : 0;
          return bCl - aCl;
        });
        setResultadosBusqueda(sorted);
        setShowResultados(true);
      } else {
        setResultadosBusqueda([]);
        setErrorMensaje(`No se encontraron localidades para "${busquedaTexto}". Intenta con otra comuna o ciudad.`);
      }
    } catch (err: any) {
      console.error('Error buscando ubicación:', err);
      setErrorMensaje('Error de red al buscar la ubicación.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSeleccionarUbicacion = (item: GeoResultado) => {
    const nombreCompleto = `${item.name}${item.admin1 ? `, ${item.admin1}` : ''}${item.country ? ` (${item.country})` : ''}`;
    setShowResultados(false);
    setBusquedaTexto('');
    applyAndFetchLocation(item.latitude, item.longitude, nombreCompleto);
  };

  // Obtener GPS del navegador con geocodificación inversa de respaldo
  const handleUsarGps = () => {
    if (!navigator.geolocation) {
      setErrorMensaje('Tu navegador no soporta geolocalización GPS.');
      return;
    }
    setIsLoadingClima(true);
    setErrorMensaje(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        let nombreGps = `GPS Mi Huerto (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`;
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 3500);
          const geoRes = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=es`,
            { signal: ctrl.signal }
          );
          clearTimeout(t);
          if (geoRes.ok) {
            const g = await geoRes.json();
            const loc = g.city || g.locality || g.principalSubdivision;
            if (loc) {
              nombreGps = `GPS ${loc}${g.principalSubdivision && loc !== g.principalSubdivision ? `, ${g.principalSubdivision}` : ''}`;
            }
          }
        } catch {
          // Mantener nombre con coordenadas exactas
        }
        applyAndFetchLocation(lat, lng, nombreGps);
      },
      (err) => {
        setIsLoadingClima(false);
        setErrorMensaje('No se pudo obtener la posición GPS: ' + err.message);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleApplyManualCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number.parseFloat(manualLatInput);
    const lng = Number.parseFloat(manualLngInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setErrorMensaje('Ingresa coordenadas válidas (Latitud entre -90 y 90, Longitud entre -180 y 180).');
      return;
    }
    const label = `${explotacion?.nombreFundo || 'Mi Huerto'} (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`;
    setShowCoordEditor(false);
    applyAndFetchLocation(lat, lng, label);
  };

  // Manejo de guardado manual de emergencia
  const handleOpenEdit = () => {
    const resolvedKc = resolveClimaKc(clima);
    setFormData({
      ...clima,
      kcCultivo: clima.kcCultivo ?? resolvedKc.kc,
      kcEstacionLabel: clima.kcEstacionLabel ?? resolvedKc.label,
    });
    setIsEditOpen(true);
  };

  const handleUpdateKcDirecto = (nextKc: number, nextLabel?: string) => {
    const safeKc = Number.isFinite(nextKc) && nextKc > 0 ? Number(Math.min(2.5, nextKc).toFixed(2)) : 1.2;
    const matched = findPresetForKc(safeKc, nextLabel);
    const updated: ClimaCondiciones = {
      ...clima,
      kcCultivo: safeKc,
      kcEstacionLabel: nextLabel || matched?.etiqueta || `Kc Personalizado (${safeKc.toFixed(2)})`,
    };
    if (canEdit) {
      onUpdateClima(updated);
    } else {
      setLocalClima(updated);
    }
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateClima({
      ...formData,
      ...(clima.lluviaAnualManualPorAnio
        ? { lluviaAnualManualPorAnio: clima.lluviaAnualManualPorAnio }
        : {}),
    });
    setUltimaSincronizacion(`Manual (${new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })})`);
    setIsEditOpen(false);
  };

  // Gestión de Eventualidades Climáticas (Heladas, Granizo, etc.)
  const handleOpenNewEvento = (preset?: Partial<EventualidadHuerto>) => {
    const today = getChileTodayISO();
    const yearFromDate = parseInt(today.split('-')[0], 10) || currentYear;
    setEditingEvento(null);
    setEventoForm({
      fecha: today,
      horaInicio: '03:00',
      horaTermino: '07:30',
      duracionHoras: 4.5,
      anio: yearFromDate,
      tipo: preset?.tipo || 'Helada Radiativa',
      severidad: preset?.severidad || 'Moderada',
      tempMinimaC: preset?.tempMinimaC,
      tempMaximaC: preset?.tempMaximaC,
      precipitacionMm: preset?.precipitacionMm,
      vientoKmH: preset?.vientoKmH,
      parcelasIds: [],
      parcelasNombres: [],
      estadoFenologico: parcelas[0]?.estadoFenologico || '',
      danioEstimadoPct: 0,
      medidaMitigacion: preset?.medidaMitigacion || '',
      registradoPor: activeUserName,
      observaciones: '',
      fotoEvidenciaDataUrl: ''
    });
    setIsEventoModalOpen(true);
  };

  const handleOpenEditEvento = (ev: EventualidadHuerto) => {
    setEditingEvento(ev);
    setEventoForm({ ...ev });
    setIsEventoModalOpen(true);
  };

  const handleToggleParcelaEvento = (p: Parcela) => {
    setEventoForm((prev) => {
      const currentIds = prev.parcelasIds || [];
      const exists = currentIds.includes(p.id);
      const nextIds = exists
        ? currentIds.filter((id) => id !== p.id)
        : [...currentIds, p.id];
      const nextNames = parcelas
        .filter((item) => nextIds.includes(item.id))
        .map((item) => item.nombre);
      return {
        ...prev,
        parcelasIds: nextIds,
        parcelasNombres: nextNames
      };
    });
  };

  const handleEventoHoraChange = (field: 'horaInicio' | 'horaTermino', val: string) => {
    setEventoForm((prev) => {
      const nextIni = field === 'horaInicio' ? val : prev.horaInicio;
      const nextFin = field === 'horaTermino' ? val : prev.horaTermino;
      const dur = calcularDuracionEventoHrs(nextIni, nextFin);
      return {
        ...prev,
        [field]: val,
        duracionHoras: dur !== undefined ? dur : prev.duracionHoras
      };
    });
  };

  const handleSaveEvento = (e: React.FormEvent) => {
    e.preventDefault();
    const fechaStr = eventoForm.fecha || new Date().toISOString().split('T')[0];
    const anioCalculado = parseInt(fechaStr.split('-')[0], 10) || eventoForm.anio || currentYear;
    const payload: EventualidadHuerto = {
      id: editingEvento ? editingEvento.id : `ev-${Date.now()}`,
      fecha: fechaStr,
      horaInicio: eventoForm.horaInicio || undefined,
      horaTermino: eventoForm.horaTermino || undefined,
      duracionHoras: eventoForm.duracionHoras,
      anio: anioCalculado,
      tipo: (eventoForm.tipo as TipoEventualidad) || 'Helada Radiativa',
      severidad: (eventoForm.severidad as EventualidadHuerto['severidad']) || 'Moderada',
      tempMinimaC: eventoForm.tempMinimaC,
      tempMaximaC: eventoForm.tempMaximaC,
      precipitacionMm: eventoForm.precipitacionMm,
      vientoKmH: eventoForm.vientoKmH,
      parcelasIds: eventoForm.parcelasIds || [],
      parcelasNombres: eventoForm.parcelasNombres || [],
      estadoFenologico: eventoForm.estadoFenologico || '',
      danioEstimadoPct: eventoForm.danioEstimadoPct,
      medidaMitigacion: eventoForm.medidaMitigacion || '',
      registradoPor: eventoForm.registradoPor || activeUserName,
      observaciones: eventoForm.observaciones || '',
      fotoEvidenciaDataUrl: eventoForm.fotoEvidenciaDataUrl || undefined
    };

    if (editingEvento) {
      onUpdateEventualidad?.(payload);
    } else {
      onAddEventualidad?.(payload);
    }
    setIsEventoModalOpen(false);
    setEditingEvento(null);
  };

  return (
    <div className="space-y-6">
      {/* Header con Estado de Sincronización */}
      <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 text-[10px] font-bold uppercase tracking-wider mb-1">
              <CloudSun className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 animate-pulse" />
              Clima Agronómico en Vivo Automático (Open-Meteo)
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
              Estación Agro-Climática Kiwis
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Datos meteorológicos en tiempo real, modelo predictivo de Psa, Botrytis y evapotranspiración del cultivo (ETc = ETo × Kc).
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              onClick={() => fetchClimaEnVivo(coords.lat, coords.lng, ubicacionNombre)}
              disabled={isLoadingClima}
              className="px-3 py-2 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 rounded-xl text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
              title="Actualizar datos climáticos en tiempo real"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingClima ? 'animate-spin text-blue-600' : ''}`} />
              <span>{isLoadingClima ? 'Sincronizando...' : 'Actualizar Clima en Vivo'}</span>
            </button>

            {canEdit && (
              <button
                onClick={handleOpenEdit}
                className="px-3 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-semibold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Ajuste manual de parámetros de estación"
              >
                <Edit3 className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
                <span>Ajuste Manual</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de Ubicación & Búsqueda */}
        <div className="p-4 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Ubicación actual */}
            <div className="flex items-center gap-2 text-xs">
              <span className="p-1.5 bg-blue-700 text-white rounded-lg">
                <MapPin className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Ubicación del Huerto:</div>
                <div className="font-extrabold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-2">
                  <span>{ubicacionNombre}</span>
                  <span className="text-[10px] font-mono font-normal text-stone-500 dark:text-stone-400 bg-stone-200 dark:bg-stone-700 px-1.5 py-0.5 rounded">
                    {coords.lat.toFixed(3)}°, {coords.lng.toFixed(3)}°
                  </span>
                </div>
              </div>
            </div>

            {/* Buscador de comuna / GPS */}
            <form onSubmit={handleBuscar} className="flex items-center gap-2 flex-1 max-w-md relative">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={busquedaTexto}
                  onChange={(e) => setBusquedaTexto(e.target.value)}
                  placeholder="Ingresa comuna o ciudad (ej. Sagrada Familia, Curicó)..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-blue-600 font-medium"
                />
              </div>

              <button
                type="submit"
                disabled={isSearching}
                className="px-3 py-1.5 bg-blue-800 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
              >
                {isSearching ? '...' : 'Buscar'}
              </button>

              <button
                type="button"
                onClick={handleUsarGps}
                className="px-2.5 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                title="Detectar mi ubicación actual vía GPS"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mi GPS</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCoordEditor((v) => !v)}
                className="px-2.5 py-1.5 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-100 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                title="Ingresar latitud y longitud exactas del huerto"
              >
                Lat/Lng
              </button>
            </form>
          </div>

          {showCoordEditor && (
            <form onSubmit={handleApplyManualCoords} className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-700 flex flex-wrap items-end gap-2 text-xs">
              <div className="flex-1 min-w-[120px]">
                <label className="block text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400 mb-1">Latitud (°)</label>
                <input
                  type="number"
                  step="0.000001"
                  value={manualLatInput}
                  onChange={(e) => setManualLatInput(e.target.value)}
                  className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-stone-900 dark:text-stone-100"
                  required
                />
              </div>
              <div className="flex-1 min-w-[120px]">
                <label className="block text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400 mb-1">Longitud (°)</label>
                <input
                  type="number"
                  step="0.000001"
                  value={manualLngInput}
                  onChange={(e) => setManualLngInput(e.target.value)}
                  className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-stone-900 dark:text-stone-100"
                  required
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 bg-blue-800 hover:bg-blue-700 text-white rounded-lg font-bold cursor-pointer"
              >
                Aplicar Coordenadas
              </button>
            </form>
          )}

          {/* Menú flotante de resultados de búsqueda */}
          {showResultados && resultadosBusqueda.length > 0 && (
            <div className="p-2 bg-white dark:bg-stone-900 rounded-xl border border-blue-200 dark:border-blue-800/80 shadow-md space-y-1 animate-in fade-in">
              <div className="text-[10px] font-bold text-stone-400 uppercase tracking-wider px-2 py-1">
                Selecciona la localidad correspondiente:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-48 overflow-y-auto">
                {resultadosBusqueda.map((res) => (
                  <button
                    key={res.id}
                    onClick={() => handleSeleccionarUbicacion(res)}
                    className="p-2 text-left hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-lg border border-transparent hover:border-blue-200 transition-colors flex items-center justify-between text-xs cursor-pointer"
                  >
                    <div>
                      <span className="font-bold text-stone-900 dark:text-stone-100">{res.name}</span>
                      <span className="text-stone-500 dark:text-stone-400 text-[11px] ml-1">
                        {res.admin1 ? `· ${res.admin1}` : ''} ({res.country})
                      </span>
                    </div>
                    <span className="text-[10px] text-stone-400 font-mono">
                      {res.latitude.toFixed(2)}°, {res.longitude.toFixed(2)}°
                    </span>
                  </button>
                ))}
              </div>
              <div className="text-right pt-1">
                <button
                  onClick={() => setShowResultados(false)}
                  className="text-[11px] text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-100 px-2 cursor-pointer"
                >
                  Cerrar lista
                </button>
              </div>
            </div>
          )}

          {/* Chips rápidos de comunas kiwistas y ubicación principal */}
          <div className="flex items-center flex-wrap gap-1.5 pt-1 border-t border-stone-200/60 dark:border-stone-800">
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mr-1">Ubicación predial:</span>
            {COMUNAS_RAPIDAS.map((c) => {
              const isSelected = Math.abs(coords.lat - c.lat) < 0.01 && Math.abs(coords.lng - c.lng) < 0.01;
              return (
                <button
                  key={c.nombre}
                  onClick={() => {
                    const label = c.nombre === 'Entrada Principal Fundo'
                      ? 'Entrada Principal (-39.6286, -72.4611)'
                      : `${c.nombre}, Región del ${c.region}`;
                    applyAndFetchLocation(c.lat, c.lng, label);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border flex items-center gap-1 ${
                    c.nombre === 'Entrada Principal Fundo'
                      ? isSelected
                        ? 'bg-emerald-800 text-white border-emerald-800 font-bold shadow-2xs'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 font-bold'
                      : isSelected
                      ? 'bg-blue-700 text-white border-blue-700 font-bold'
                      : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  {c.nombre === 'Entrada Principal Fundo' && <span>⭐</span>}
                  {c.nombre}
                </button>
              );
            })}
          </div>

          {/* Alerta de sincronización o error */}
          {errorMensaje && (
            <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-lg text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{errorMensaje}</span>
            </div>
          )}

          <div className="text-[10px] text-stone-500 dark:text-stone-400 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping inline-block"></span>
              Estado: Sincronización satelital Open-Meteo ({ultimaSincronizacion})
            </span>
            <span>No requiere ingreso manual diario</span>
          </div>
        </div>
      </div>

      {/* Banners Agronómicos de Alerta Crítica (SAG & Fitosanitarios) */}
      {clima.velocidadVientoKmH > 15 && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-700 rounded-2xl text-rose-950 dark:text-rose-100 flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="font-black uppercase tracking-wider text-rose-900 dark:text-rose-200 text-[11px]">
              ⚠️ ALERTA SAG: VIENTO SUPERIOR A 15 KM/H ({clima.velocidadVientoKmH} km/h)
            </div>
            <p className="leading-relaxed">
              La normativa del SAG prohíbe aplicaciones fitosanitarias con viento mayor a 15 km/h debido al riesgo crítico de deriva hacia predios colindantes y pérdida de eficacia del caldo fitosanitario. Se recomienda suspender o reprogramar pulverizaciones.
            </p>
          </div>
        </div>
      )}

      {clima.alertaHelada && (
        <div className="p-4 bg-cyan-50 dark:bg-cyan-950/40 border-2 border-cyan-300 dark:border-cyan-700 rounded-2xl text-cyan-950 dark:text-cyan-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <Thermometer className="w-5 h-5 text-cyan-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-black uppercase tracking-wider text-cyan-900 dark:text-cyan-200 text-[11px]">
                ❄️ ALERTA DE HELADA AGRONÓMICA: MÍNIMA PRONOSTICADA {clima.tempMinima}°C
              </div>
              <p className="leading-relaxed">
                Temperaturas cercanas o bajo cero dañan irreversiblemente los brotes tiernos y racimos florales de Hayward. Activar sistemas de mitigación (aspersión antiheladas sub/sobre copa o torres de viento).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateControlHeladas && (
              <button
                type="button"
                onClick={onNavigateControlHeladas}
                className="px-3.5 py-2 bg-white dark:bg-stone-900 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 text-cyan-950 dark:text-cyan-100 border border-cyan-400 dark:border-cyan-600 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Snowflake className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                <span>Abrir Control de Heladas</span>
              </button>
            )}
            {canEdit && onAddEventualidad && (
              <button
                type="button"
                onClick={() =>
                  handleOpenNewEvento({
                    tipo: 'Helada Radiativa',
                    tempMinimaC: clima.tempMinima,
                    severidad: clima.tempMinima <= -2 ? 'Crítica' : clima.tempMinima <= 0 ? 'Severa' : 'Moderada',
                    medidaMitigacion: 'Aspersión antiheladas / Monitoreo térmico'
                  })
                }
                className="px-3.5 py-2 bg-cyan-900 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Snowflake className="w-3.5 h-3.5" />
                <span>Registrar Helada en Bitácora</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tarjetas Principales de Sensores de Estación */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Temperatura */}
        <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Temperatura Aire</span>
            <Thermometer className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          {(() => {
            const gddBase = horasFrio?.tempBaseGddC ?? 10;
            const gddTecho = horasFrio?.tempTechoGddC ?? 30;
            const hasLiveTemp =
              clima.direccionViento !== 'Sin datos' ||
              clima.tempMinima !== 0 ||
              clima.tempMaxima !== 0;
            const gddHoyVal = hasLiveTemp
              ? calcularGradosDiaPeriodo(clima.tempMinima, clima.tempMaxima, gddBase, gddTecho, 1)
              : 0;
            return (
              <>
                <div className="text-3xl font-black text-stone-900 dark:text-stone-100">
                  {hasLiveTemp ? `${clima.temperaturaActual}°C` : '—'}
                </div>
                <div className="text-[11px] text-stone-600 dark:text-stone-400 flex justify-between font-mono bg-stone-50 dark:bg-stone-800/70 px-2 py-1 rounded">
                  <span>Mín: <strong className="text-blue-700 dark:text-blue-400">{hasLiveTemp ? `${clima.tempMinima}°C` : '—'}</strong></span>
                  <span>Máx: <strong className="text-amber-700 dark:text-amber-400">{hasLiveTemp ? `${clima.tempMaxima}°C` : '—'}</strong></span>
                </div>
                <div className="text-[10px] text-amber-800 dark:text-amber-300 font-bold flex items-center justify-between">
                  <span>GDD hoy (base {gddBase}°C):</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 font-mono">
                    +{gddHoyVal} °D
                  </span>
                </div>
                {horasFrio && (
                  <div className="text-[10px] text-stone-500 dark:text-stone-400 flex items-center justify-between font-mono pt-0.5 border-t border-stone-100 dark:border-stone-800">
                    <span>Temp.: {horasFrio.totalAcumuladoHF ?? 0} HF</span>
                    <span>{horasFrio.totalAcumuladoGD ?? 0} °D acum.</span>
                  </div>
                )}
              </>
            );
          })()}
        </div>

        {/* Humedad & Estado Cielo */}
        <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Humedad Relativa</span>
            <Droplet className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          </div>
          <div className="text-3xl font-black text-stone-900 dark:text-stone-100">
            {clima.humedadRelativa}%
          </div>
          <div className="text-[11px] text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/70 px-2 py-1 rounded flex justify-between">
            <span>Cielo:</span>
            <strong className="text-stone-900 dark:text-stone-100">{clima.estadoCielo}</strong>
          </div>
          <div className="text-[10px] text-stone-400">
            {clima.probabilidadLluvia > 0 ? `Prob. lluvia: ${clima.probabilidadLluvia}%` : 'Sin lluvia prevista'}
          </div>
          {lluviaAnualSummary && (
            <div className="text-[10px] text-sky-800 dark:text-sky-300 flex items-center justify-between font-mono pt-1 border-t border-stone-100 dark:border-stone-800">
              <a href="#comparador-lluvia-anual" className="hover:underline font-bold">
                Lluvia {lluviaAnualSummary.currentYear}: {lluviaAnualSummary.totalAnioMm.toFixed(0)} mm
              </a>
              {lluviaAnualSummary.prevYear !== null && lluviaAnualSummary.prevYearMismaFechaMm !== null && (
                <span className="text-stone-500 dark:text-stone-400">
                  vs {lluviaAnualSummary.prevYearMismaFechaMm.toFixed(0)}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Viento y Deriva SAG */}
        <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Viento & Deriva</span>
            <Wind className="w-4 h-4 text-stone-700 dark:text-stone-300" />
          </div>
          <div className="text-3xl font-black text-stone-900 dark:text-stone-100 flex items-baseline gap-1">
            {clima.velocidadVientoKmH}
            <span className="text-sm font-semibold text-stone-500 dark:text-stone-400">km/h</span>
          </div>
          <div className="text-[11px] text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/70 px-2 py-1 rounded truncate">
            {clima.direccionViento}
          </div>
          <div className="text-[10px]">
            {clima.velocidadVientoKmH <= 15 ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Apto para pulverizar (&lt;15 km/h)
              </span>
            ) : (
              <span className="text-rose-700 dark:text-rose-400 font-bold flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Riesgo de deriva SAG (&gt;15 km/h)
              </span>
            )}
          </div>
        </div>

        {/* Evapotranspiración del Cultivo ETc (ETo × Kc) */}
        <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Demanda Cultivo (ETc)</span>
            <Sun className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-3xl font-black text-emerald-800 dark:text-emerald-300 flex items-baseline gap-1 font-mono tabular-nums">
            {etcActual.toFixed(1)}
            <span className="text-sm font-semibold text-stone-500 dark:text-stone-400">mm/día</span>
          </div>
          <div className="text-[11px] text-stone-700 dark:text-stone-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 px-2 py-1 rounded font-medium">
            ≈ {Math.round(etcActual * 10)} m³ de agua/ha/día
          </div>
          <div className="text-[10px] text-stone-500 dark:text-stone-400 flex items-center justify-between gap-1 font-mono">
            <span>ETo: <strong>{clima.evapotranspiracionEtoMmDia}</strong> mm</span>
            <span>×</span>
            <span>Kc: <strong>{kcActual.toFixed(2)}</strong></span>
          </div>
          <div className="pt-1 border-t border-stone-100 dark:border-stone-800 space-y-1">
            {canEdit ? (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Estación Kc Kiwi"
                  value={kcPresetId}
                  onChange={(e) => {
                    const preset = ESTACIONES_KC_KIWI.find((p) => p.id === e.target.value);
                    if (preset) handleUpdateKcDirecto(preset.kc, preset.etiqueta);
                  }}
                  className="flex-1 min-w-0 px-1.5 py-1 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded text-[10px] font-semibold text-stone-700 dark:text-stone-200 truncate"
                >
                  {ESTACIONES_KC_KIWI.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.estacion} ({p.kc.toFixed(2)})
                    </option>
                  ))}
                  {kcPresetId === 'custom' && (
                    <option value="custom">Personalizado ({kcActual.toFixed(2)})</option>
                  )}
                </select>
                <input
                  type="number"
                  aria-label="Valor numérico Kc"
                  step="0.05"
                  min="0.1"
                  max="2.5"
                  value={kcActual}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val) && val > 0) handleUpdateKcDirecto(val);
                  }}
                  className="w-14 px-1.5 py-1 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded text-[10px] font-mono font-bold text-stone-900 dark:text-stone-100 text-center"
                />
              </div>
            ) : (
              <div className="text-[10px] text-stone-400 truncate" title={kcLabel}>
                {kcLabel}
              </div>
            )}
          </div>
        </div>

        {/* Índice Radiación UV Georreferenciada */}
        {(() => {
          const uvActual = uvForecastLive?.uvActual ?? clima.indiceUvActual ?? 0;
          const uvMax = uvForecastLive?.uvMaximoDia ?? clima.indiceUvMaximo ?? uvActual;
          const picoHora = uvForecastLive?.horaPicoUv ?? clima.horaPicoUv ?? '13:00 hrs';
          const clasifActual = clasificarRiesgoUv(uvActual);
          const clasifMax = clasificarRiesgoUv(uvMax);
          return (
            <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Radiación UV Actual</span>
                <Sun className="w-4 h-4 text-orange-600" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-3xl font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                  {uvActual.toFixed(1)}
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${clasifActual.badgeClass}`}>
                  {clasifActual.nivel}
                </span>
              </div>
              <div className="text-[11px] text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/70 px-2 py-1 rounded flex justify-between font-mono tabular-nums">
                <span>Máx hoy: <strong className={clasifMax.textClass}>{uvMax.toFixed(1)}</strong></span>
                <span>Pico: <strong>{picoHora}</strong></span>
              </div>
              <div className="text-[10px] text-stone-400">
                {uvForecastLive?.horaLocalActual ? `Hora local ${uvForecastLive.horaLocalActual} · ` : ''}Alerta {alertaUvConfig.horaEnvio || '08:00'} hrs
              </div>
            </div>
          );
        })()}
      </div>

      {/* Ventana Óptima de Pulverización, Delta-T y Riesgo de Lavado por Lluvia 6-12h */}
      <VentanaPulverizacionPanel
        clima={clima}
        lat={coords.lat}
        lng={coords.lng}
        horasPreloaded={hourlyPulv}
        variant="full"
      />



      {/* Panel de Alerta Diaria al Celular de Radiación UV (08:00 AM · Georreferenciada) */}
      {(() => {
        const uvActual = uvForecastLive?.uvActual ?? clima.indiceUvActual ?? 0;
        const uvOcho = uvForecastLive?.uvOchoAm ?? uvActual;
        const uvMax = uvForecastLive?.uvMaximoDia ?? clima.indiceUvMaximo ?? uvActual;
        const clasif = clasificarRiesgoUv(uvMax);
        const perm = getBrowserNotificationPermission();
        const subsCount = alertaUvConfig.pushSubscriptions?.length ?? 0;
        const historialUv = alertaUvConfig.historialUv || [];
        const hourlyBlocks = (uvForecastLive?.hourlyToday || []).filter((h) =>
          ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00'].includes(h.hora)
        );

        return (
          <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-3.5">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-800 dark:text-orange-300">
                  <Smartphone className="w-3.5 h-3.5 text-orange-600" />
                  <span>Alerta Diaria al Celular · Radiación UV Georreferenciada</span>
                </div>
                <h3 className="font-black text-base text-stone-900 dark:text-stone-100">
                  Notificación Automática todos los días a las {alertaUvConfig.horaEnvio || '08:00'} AM
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Calculada para <strong>{ubicacionNombre}</strong> ({coords.lat.toFixed(4)}°, {coords.lng.toFixed(4)}°). Incluye el índice UV de las 08:00, el máximo del día, hora pico y medidas de protección solar para cuadrillas (Ley N° 20.096).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onActivateMobileUvPush && (
                  <button
                    type="button"
                    disabled={isPushBusy}
                    onClick={async () => {
                      setIsPushBusy(true);
                      setUvPushFeedback(null);
                      try {
                        const res = await onActivateMobileUvPush({
                          lat: coords.lat,
                          lng: coords.lng,
                          nombre: ubicacionNombre,
                        });
                        setUvPushFeedback({ ok: res.ok, text: res.message });
                      } finally {
                        setIsPushBusy(false);
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      perm === 'granted' && subsCount > 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700'
                        : 'bg-orange-700 hover:bg-orange-800 text-white shadow-xs'
                    }`}
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>
                      {perm === 'granted' && subsCount > 0
                        ? `Celular Vinculado (${subsCount})`
                        : 'Activar Alertas en este Celular'}
                    </span>
                  </button>
                )}

                {onTriggerTestUvAlert && (
                  <button
                    type="button"
                    disabled={isPushBusy}
                    onClick={async () => {
                      setIsPushBusy(true);
                      setUvPushFeedback(null);
                      try {
                        const res = await onTriggerTestUvAlert({
                          lat: coords.lat,
                          lng: coords.lng,
                          nombre: ubicacionNombre,
                        });
                        setUvPushFeedback({ ok: res.ok, text: res.message });
                      } finally {
                        setIsPushBusy(false);
                      }
                    }}
                    className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                    <span>Probar Alerta UV Ahora</span>
                  </button>
                )}
              </div>
            </div>

            {uvPushFeedback && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  uvPushFeedback.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-100'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-100'
                }`}
              >
                <span>{uvPushFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setUvPushFeedback(null)}
                  className="font-bold underline text-[11px] cursor-pointer"
                >
                  Ocultar
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Estado UV Hoy y Curva Horaria */}
              <div className={`p-4 rounded-xl border ${clasif.cardClass} space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                    Pronóstico UV Hoy (Georreferenciado)
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${clasif.badgeClass}`}>
                    Riesgo {clasif.nivel}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center bg-white/80 dark:bg-stone-900/90 rounded-xl p-2.5 border border-stone-200/70 dark:border-stone-800">
                  <div>
                    <div className="text-[10px] text-stone-500 dark:text-stone-400 font-bold uppercase">Ahora</div>
                    <div className="text-lg font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums">{uvActual.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-stone-500 dark:text-stone-400 font-bold uppercase">08:00 AM</div>
                    <div className="text-lg font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums">{uvOcho.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-stone-500 dark:text-stone-400 font-bold uppercase">UV Máx</div>
                    <div className={`text-lg font-black font-mono tabular-nums ${clasif.textClass}`}>
                      {uvMax.toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-stone-500 dark:text-stone-400 font-bold uppercase">Hora Pico</div>
                    <div className="text-xs sm:text-sm font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums mt-0.5">
                      {uvForecastLive?.horaPicoUv || clima.horaPicoUv || '13:00 hrs'}
                    </div>
                  </div>
                </div>
                {hourlyBlocks.length > 0 && (
                  <div className="grid grid-cols-6 gap-1 text-center pt-1">
                    {hourlyBlocks.map((b) => (
                      <div key={b.hora} className="bg-white/75 dark:bg-stone-900/90 rounded-lg py-1 px-0.5 border border-stone-200/60 dark:border-stone-800">
                        <div className="text-[9px] text-stone-500 dark:text-stone-400 font-mono">{b.hora}</div>
                        <div className="text-[11px] font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums">{b.uv.toFixed(1)}</div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-stone-800 dark:text-stone-200 leading-relaxed">{clasif.recomendacion}</p>
              </div>

              {/* Configuración Horaria & Permisos */}
              <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/70 space-y-3 text-xs">
                <div className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-orange-700 dark:text-orange-400" />
                  <span>Programación de Alerta al Celular</span>
                </div>

                <label className="flex items-center justify-between gap-2 bg-white dark:bg-stone-900 p-2.5 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                  <span className="font-semibold text-stone-800 dark:text-stone-200">Enviar alerta diaria UV</span>
                  <input
                    type="checkbox"
                    disabled={!canEdit || !onUpdateAlertaUvConfig}
                    checked={alertaUvConfig.habilitada !== false}
                    onChange={(e) =>
                      onUpdateAlertaUvConfig?.({
                        ...alertaUvConfig,
                        habilitada: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-orange-700"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      Hora diaria:
                    </label>
                    <input
                      type="time"
                      disabled={!canEdit || !onUpdateAlertaUvConfig}
                      value={alertaUvConfig.horaEnvio || '08:00'}
                      onChange={(e) =>
                        onUpdateAlertaUvConfig?.({
                          ...alertaUvConfig,
                          horaEnvio: e.target.value || '08:00',
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      Notificar cuando UV ≥:
                    </label>
                    <select
                      disabled={!canEdit || !onUpdateAlertaUvConfig}
                      value={alertaUvConfig.umbralMinimoUv ?? 0}
                      onChange={(e) =>
                        onUpdateAlertaUvConfig?.({
                          ...alertaUvConfig,
                          umbralMinimoUv: Number(e.target.value),
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                    >
                      <option value={0}>Todos los días (UV ≥ 0)</option>
                      <option value={3}>Moderado+ (UV ≥ 3)</option>
                      <option value={6}>Alto+ (UV ≥ 6)</option>
                      <option value={8}>Muy Alto+ (UV ≥ 8)</option>
                    </select>
                  </div>
                </div>

                <div className="p-2.5 bg-white dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-400 space-y-1">
                  <div className="flex justify-between">
                    <span>Permiso navegador/celular:</span>
                    <strong
                      className={
                        perm === 'granted'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : perm === 'denied'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }
                    >
                      {perm === 'granted'
                        ? 'Permitido'
                        : perm === 'denied'
                        ? 'Bloqueado en ajustes'
                        : perm === 'unsupported'
                        ? 'No soportado'
                        : 'Pendiente activar'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Última alerta enviada:</span>
                    <strong className="font-mono text-stone-800 dark:text-stone-200">
                      {alertaUvConfig.ultimaAlertaFecha || alertaUvConfig.ultimaAlertaPushFecha || 'Pendiente hoy 08:00'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Historial de Alertas UV 08:00 AM */}
              <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/70 space-y-2.5 text-xs">
                <div className="font-bold text-stone-900 dark:text-stone-100 flex items-center justify-between">
                  <span>Bitácora de Alertas UV (08:00 AM)</span>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">{historialUv.length} reg.</span>
                </div>
                {historialUv.length === 0 ? (
                  <div className="p-4 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 text-center text-[11px] text-stone-500 dark:text-stone-400">
                    Aún no se registran envíos diarios. Presiona <strong>"Activar Alertas en este Celular"</strong> para recibir el reporte UV georreferenciado todos los días a las {alertaUvConfig.horaEnvio || '08:00'} AM.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {historialUv.slice(0, 6).map((item) => {
                      const c = clasificarRiesgoUv(item.uvMaximoDia);
                      return (
                        <div key={item.id} className="p-2.5 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[11px] text-stone-800 dark:text-stone-200">
                              {item.fechaLocal} · {item.horaProgramada} hrs
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ${c.badgeClass}`}>
                              Máx {item.uvMaximoDia.toFixed(1)} · {item.nivelRiesgo}
                            </span>
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                            {item.ubicacionNombre} · Pico {item.horaPicoUv}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modelos Fitosanitarios Predictivos para Huerto de Kiwis */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Psa */}
        <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Modelo Predictivo Bacteriosis Psa (SAG)
            </h3>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${
              clima.riesgoPsa === 'Crítico'
                ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
                : clima.riesgoPsa === 'Alto'
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                : clima.riesgoPsa === 'Medio'
                ? 'bg-yellow-100 dark:bg-yellow-950/60 text-yellow-800 dark:text-yellow-300 border border-yellow-300 dark:border-yellow-700'
                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
            }`}>
              Riesgo {clima.riesgoPsa}
            </span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            La bacteria <em>Pseudomonas syringae</em> pv. <em>actinidiae</em> prolifera con temperaturas entre 10°C y 20°C acompañadas de agua libre en hojas (lluvias &gt; 1 mm o rocío prolongado con humedad &gt; 80%).
          </p>
          <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-xs text-stone-700 dark:text-stone-300 space-y-1">
            <div className="font-bold text-stone-900 dark:text-stone-100">Recomendación Técnica Oficial:</div>
            {clima.riesgoPsa === 'Alto' || clima.riesgoPsa === 'Crítico' ? (
              <p className="text-rose-900 dark:text-rose-200">
                ⚠️ Condiciones favorables para ingreso bacteriano por estomas e hidátodos. Aplicar fungicida cúprico preventivo (Cuprocol / Mastercop) antes de lluvia o inmediatamente post poda/granizo.
              </p>
            ) : clima.riesgoPsa === 'Medio' ? (
              <p className="text-amber-900 dark:text-amber-200">
                Mantener monitoreo de cancros y exudados en cargadores. Desinfectar herramientas de poda en cuarteles con antecedentes.
              </p>
            ) : (
              <p className="text-emerald-900 dark:text-emerald-200">
                Condiciones estables sin alta presión bacteriana. Mantener sellado preventivo de cortes sólo en labores de poda verde o desbrote.
              </p>
            )}
          </div>
        </div>

        {/* Botrytis */}
        <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Modelo Predictivo Botrytis cinerea
            </h3>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${
              clima.riesgoBotrytis === 'Alto'
                ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
                : clima.riesgoBotrytis === 'Medio'
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
            }`}>
              Riesgo {clima.riesgoBotrytis}
            </span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            El hongo de <em>Botrytis</em> ataca órganos florales caídos y pedúnculos de kiwi con humedad relativa &gt; 85% sostenida por más de 12 a 14 horas seguidas en floración o precosecha.
          </p>
          <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-xs text-stone-700 dark:text-stone-300 space-y-1">
            <div className="font-bold text-stone-900 dark:text-stone-100">Recomendación Técnica Oficial:</div>
            {clima.riesgoBotrytis === 'Alto' ? (
              <p className="text-rose-900 dark:text-rose-200">
                ⚠️ Alta humedad atmosférica prolongada. Priorizar botriticidas específicos autorizados (Fludioxonil / Luna Tranquility) respetando rigurosamente los días de carencia SAG antes de cosecha.
              </p>
            ) : (
              <p className="text-stone-700 dark:text-stone-300">
                Humedad ambiental en rango seguro. Mantener ventilación en parrón español mediante manejo adecuado de canopia y deschuponado.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Pronóstico Agronómico Extendido a 7 Días */}
      {pronostico7Dias.length > 0 && (
        <div className="p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                Pronóstico Agronómico a 7 Días (Planificación de Riego y Pulverizaciones)
              </h3>
            </div>
            <span className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">
              Datos para {ubicacionNombre}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {pronostico7Dias.map((dia, idx) => {
              const fechaObj = new Date(dia.fecha + 'T12:00:00');
              const diaNombre = idx === 0 ? 'Hoy' : fechaObj.toLocaleDateString('es-CL', { weekday: 'short' });
              const fechaCorta = fechaObj.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
              const tieneHelada = dia.tempMin <= 1.5;
              const tieneLluvia = dia.precipitacionMm > 0.5 || dia.probabilidadLluvia >= 50;

              return (
                <div
                  key={dia.fecha}
                  className={`p-3 rounded-xl border flex flex-col justify-between text-center transition-all ${
                    idx === 0 
                      ? 'bg-blue-50/50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 ring-1 ring-blue-200' 
                      : tieneHelada 
                      ? 'bg-cyan-50/50 dark:bg-cyan-950/40 border-cyan-300 dark:border-cyan-700' 
                      : tieneLluvia 
                      ? 'bg-indigo-50/50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/80'
                      : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800'
                  }`}
                >
                  <div>
                    <div className="font-extrabold text-xs text-stone-900 dark:text-stone-100 uppercase">
                      {diaNombre}
                    </div>
                    <div className="text-[10px] text-stone-400 capitalize mb-1">
                      {fechaCorta}
                    </div>
                    <div className="text-[10px] font-semibold text-stone-700 dark:text-stone-300 h-6 flex items-center justify-center line-clamp-2 px-0.5">
                      {dia.descripcion}
                    </div>
                  </div>

                  <div className="my-2 space-y-1">
                    <div className="text-base font-black text-stone-900 dark:text-stone-100">
                      {dia.tempMax}°
                    </div>
                    <div className={`text-xs font-bold font-mono ${tieneHelada ? 'text-cyan-700 dark:text-cyan-400' : 'text-blue-700 dark:text-blue-400'}`}>
                      {dia.tempMin}°C
                    </div>
                  </div>

                  <div className="text-[10px] text-stone-500 dark:text-stone-400 border-t border-stone-200/80 dark:border-stone-800 pt-1.5 space-y-0.5">
                    <div className="flex justify-between items-center text-[10px]">
                      <span>Lluvia:</span>
                      <strong className={dia.probabilidadLluvia > 40 ? 'text-indigo-700 font-bold' : ''}>
                        {dia.probabilidadLluvia}%
                      </strong>
                    </div>
                    {(() => {
                      const dayKc =
                        typeof clima.kcCultivo === 'number' && clima.kcCultivo > 0
                          ? kcActual
                          : getDefaultSeasonalKc(fechaObj).kc;
                      return (
                        <div className="flex justify-between items-center text-[10px]">
                          <span>ETc (Kc {dayKc.toFixed(2)}):</span>
                          <strong className="text-emerald-700 dark:text-emerald-400 font-bold">
                            {(dia.eto * dayKc).toFixed(1)} mm
                          </strong>
                        </div>
                      );
                    })()}
                    <div className="flex justify-between items-center text-[10px]">
                      <span>ETo ref.:</span>
                      <span className="text-amber-700 dark:text-amber-400 font-semibold">{dia.eto} mm</span>
                    </div>
                    {typeof dia.uvMax === 'number' && (
                      <div className="flex justify-between items-center text-[10px]">
                        <span>UV Máx:</span>
                        <strong
                          className={
                            dia.uvMax >= 8
                              ? 'text-rose-700 dark:text-rose-400 font-bold'
                              : dia.uvMax >= 6
                              ? 'text-orange-700 dark:text-orange-400 font-bold'
                              : 'text-stone-700 dark:text-stone-300 font-bold'
                          }
                        >
                          {dia.uvMax.toFixed(1)}
                        </strong>
                      </div>
                    )}
                  </div>

                  {tieneHelada && (
                    <div className="mt-1.5 bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 text-[9px] font-bold py-0.5 rounded uppercase">
                      Helada
                    </div>
                  )}
                  {dia.precipitacionMm > 2 && (
                    <div className="mt-1.5 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-[9px] font-bold py-0.5 rounded uppercase">
                      {dia.precipitacionMm} mm
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* COMPARATIVO INTERANUAL DE LLUVIAS TOTALES (MM) */}
      <ComparadorLluviaAnualPanel
        lat={coords.lat}
        lng={coords.lng}
        ubicacionNombre={ubicacionNombre}
        clima={clima}
        canEdit={canEdit}
        onUpdateClima={(next) => {
          setLocalClima(next);
          if (canEdit) {
            onUpdateClima(next);
          }
        }}
        onSummaryLoaded={setLluviaAnualSummary}
      />

      {/* TABLA HISTÓRICA DE DÍAS ANTERIORES, TELEMETRÍA HORARIA/DIARIA Y EXPORTACIÓN EXCEL */}
      <TablaTelemetriaClimaticaPanel
        lat={coords.lat}
        lng={coords.lng}
        ubicacionNombre={ubicacionNombre}
        horasFrio={horasFrio}
        registrosTermicos={registrosTermicos}
        kcOverride={kcActual}
        defaultModo="horario"
        defaultPreset="ayer"
        titulo="Tabla de Datos Climáticos y Días Anteriores"
      />

      {/* BITÁCORA ANUAL DE EVENTUALIDADES CLIMÁTICAS (HELADAS, GRANIZO, TEMPORALES) */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300 mb-0.5">
              <Snowflake className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
              <span>Registro Histórico Anual del Predio</span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100 tracking-tight">
              Bitácora Anual de Heladas y Eventualidades Climáticas
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Registra heladas radiativas/advectivas, granizos, lluvias intensas, vientos fuertes u otras eventualidades ocurridas durante el año, su impacto y mitigación.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filtroAnio}
              onChange={(e) => setFiltroAnio(e.target.value)}
              className="px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold text-stone-800 dark:text-stone-200"
              aria-label="Filtrar eventualidades por año"
            >
              <option value="todos">Todos los años ({eventualidades.length})</option>
              {aniosDisponibles.map((yr) => (
                <option key={yr} value={String(yr)}>
                  Año {yr}
                </option>
              ))}
            </select>

            <select
              value={filtroTipoEv}
              onChange={(e) => setFiltroTipoEv(e.target.value)}
              className="px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-semibold text-stone-800 dark:text-stone-200"
              aria-label="Filtrar eventualidades por tipo"
            >
              <option value="todos">Todos los eventos</option>
              {TIPOS_EVENTUALIDAD.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>

            <ExportDocButtons
              count={eventualidadesFiltradas.length}
              accentClassName="text-cyan-800 dark:text-cyan-300"
              onExport={(fmt) =>
                exportEventualidadesPDF(
                  eventualidadesFiltradas,
                  explotacion,
                  filtroAnio === 'todos' ? undefined : `Año ${filtroAnio}`,
                  fmt
                )
              }
            />

            {canEdit && onAddEventualidad && (
              <button
                type="button"
                onClick={() => handleOpenNewEvento()}
                className="px-4 py-2 bg-cyan-900 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Helada / Eventualidad</span>
              </button>
            )}
          </div>
        </div>

        {/* Resumen Anual de Eventualidades */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-stone-50/70 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800">
          <div className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Eventualidades Filtradas
            </div>
            <div className="text-xl font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums mt-0.5">
              {statsEventualidades.total}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">
              {filtroAnio === 'todos' ? 'Histórico total' : `Temporada ${filtroAnio}`}
            </div>
          </div>

          <div className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
              Heladas Registradas
            </div>
            <div className="text-xl font-black text-cyan-900 dark:text-cyan-200 font-mono tabular-nums mt-0.5">
              {statsEventualidades.heladas}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">Radiativas y advectivas</div>
          </div>

          <div className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Mínima Absoluta
            </div>
            <div className="text-xl font-black text-blue-900 dark:text-blue-200 font-mono tabular-nums mt-0.5">
              {statsEventualidades.minAbsoluta !== null ? `${statsEventualidades.minAbsoluta}°C` : '—'}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">Menor temperatura registrada</div>
          </div>

          <div className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Duración Acumulada
            </div>
            <div className="text-xl font-black text-stone-900 dark:text-stone-100 font-mono tabular-nums mt-0.5">
              {statsEventualidades.horasTotales} hrs
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400">Horas bajo eventos críticos</div>
          </div>
        </div>

        {/* Tabla de Eventualidades */}
        {eventualidadesFiltradas.length === 0 ? (
          <div className="p-8 text-center text-stone-400 space-y-2">
            <Snowflake className="w-10 h-10 mx-auto text-stone-300" />
            <p className="font-bold text-sm text-stone-700 dark:text-stone-300">
              No hay eventualidades registradas para este filtro
            </p>
            <p className="text-xs">
              Registra heladas, granizos, temporales o cortes de riego ocurridos en el año para mantener trazabilidad técnica y análisis de daño.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 dark:bg-stone-800/70 text-stone-600 dark:text-stone-400 font-bold border-b border-stone-200 dark:border-stone-800">
                <tr>
                  <th className="p-3">Fecha & Horario</th>
                  <th className="p-3">Eventualidad</th>
                  <th className="p-3">Severidad & Daño</th>
                  <th className="p-3">Mediciones (T° / Lluvia / Viento)</th>
                  <th className="p-3">Cuarteles & Fenología</th>
                  <th className="p-3">Mitigación & Respuesta</th>
                  <th className="p-3">Responsable</th>
                  {canEdit && <th className="p-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
                {eventualidadesFiltradas.map((ev) => (
                  <tr key={ev.id} className="hover:bg-cyan-50/30 dark:hover:bg-cyan-950/60 transition-colors align-top">
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-bold text-stone-900 dark:text-stone-100 font-mono">{ev.fecha}</div>
                      {(ev.horaInicio || ev.duracionHoras) && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                          {ev.horaInicio || ''}
                          {ev.horaTermino ? ` - ${ev.horaTermino}` : ''}
                          {ev.duracionHoras ? ` (${ev.duracionHoras}h)` : ''}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-extrabold text-stone-900 dark:text-stone-100">{ev.tipo}</div>
                      <div className="text-[10px] text-stone-400 font-mono">Año {ev.anio}</div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                          ev.severidad === 'Crítica'
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                            : ev.severidad === 'Severa'
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                            : ev.severidad === 'Moderada'
                            ? 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700'
                            : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                        }`}
                      >
                        {ev.severidad}
                      </span>
                      {ev.danioEstimadoPct !== undefined && ev.danioEstimadoPct > 0 && (
                        <div className="text-[11px] font-mono text-rose-700 dark:text-rose-400 font-bold mt-1">
                          Daño est.: {ev.danioEstimadoPct}%
                        </div>
                      )}
                    </td>
                    <td className="p-3 font-mono text-[11px] tabular-nums whitespace-nowrap">
                      {ev.tempMinimaC !== undefined && (
                        <div className={ev.tempMinimaC <= 0 ? 'text-cyan-800 font-bold' : ''}>
                          T° Mín: {ev.tempMinimaC}°C
                        </div>
                      )}
                      {ev.tempMaximaC !== undefined && <div>T° Máx: {ev.tempMaximaC}°C</div>}
                      {ev.precipitacionMm !== undefined && <div>Lluvia: {ev.precipitacionMm} mm</div>}
                      {ev.vientoKmH !== undefined && <div>Viento: {ev.vientoKmH} km/h</div>}
                      {ev.tempMinimaC === undefined &&
                        ev.tempMaximaC === undefined &&
                        ev.precipitacionMm === undefined &&
                        ev.vientoKmH === undefined && <span className="text-stone-400">—</span>}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-stone-800 dark:text-stone-200">
                        {ev.parcelasNombres?.length
                          ? ev.parcelasNombres.join(', ')
                          : 'Todo el predio'}
                      </div>
                      {ev.estadoFenologico && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">Etapa: {ev.estadoFenologico}</div>
                      )}
                    </td>
                    <td className="p-3 max-w-xs">
                      <div className="text-stone-800 dark:text-stone-200 font-medium">
                        {ev.medidaMitigacion || 'Sin medida registrada'}
                      </div>
                      {ev.observaciones && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{ev.observaciones}</div>
                      )}
                      {ev.fotoEvidenciaDataUrl && (
                        <button
                          type="button"
                          onClick={() => setFotoZoomUrl(ev.fotoEvidenciaDataUrl!)}
                          className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-800 text-[10px] font-bold text-stone-800 dark:text-stone-200 cursor-pointer"
                        >
                          <img
                            src={ev.fotoEvidenciaDataUrl}
                            alt="Evidencia evento"
                            className="w-6 h-6 rounded object-cover border border-stone-300 dark:border-stone-700"
                          />
                          <span>Ver Foto</span>
                        </button>
                      )}
                    </td>
                    <td className="p-3 text-[11px] text-stone-600 dark:text-stone-400 whitespace-nowrap">
                      {ev.registradoPor}
                    </td>
                    {canEdit && (
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditEvento(ev)}
                            className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-cyan-700 dark:hover:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/60 rounded-lg cursor-pointer"
                            title="Editar eventualidad"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEventoToDelete(ev)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg cursor-pointer"
                            title="Eliminar eventualidad"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL REGISTRAR / EDITAR EVENTUALIDAD CLIMÁTICA */}
      {isEventoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-cyan-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Snowflake className="w-4 h-4 text-cyan-300" />
                {editingEvento
                  ? 'Editar Eventualidad Climática'
                  : 'Registrar Helada o Eventualidad Anual'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEventoModalOpen(false)}
                className="text-cyan-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEvento} className="p-5 space-y-3.5 text-xs max-h-[85vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Tipo de Eventualidad:</label>
                  <select
                    value={eventoForm.tipo || 'Helada Radiativa'}
                    onChange={(e) =>
                      setEventoForm({ ...eventoForm, tipo: e.target.value as TipoEventualidad })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    required
                  >
                    {TIPOS_EVENTUALIDAD.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Fecha del Evento:</label>
                  <input
                    type="date"
                    value={eventoForm.fecha || ''}
                    onChange={(e) => setEventoForm({ ...eventoForm, fecha: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Severidad:</label>
                  <select
                    value={eventoForm.severidad || 'Moderada'}
                    onChange={(e) =>
                      setEventoForm({
                        ...eventoForm,
                        severidad: e.target.value as EventualidadHuerto['severidad']
                      })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  >
                    {SEVERIDADES_EVENTO.map((sev) => (
                      <option key={sev} value={sev}>
                        {sev}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Hora Inicio:</label>
                  <input
                    type="time"
                    value={eventoForm.horaInicio || ''}
                    onChange={(e) => handleEventoHoraChange('horaInicio', e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Hora Término:</label>
                  <input
                    type="time"
                    value={eventoForm.horaTermino || ''}
                    onChange={(e) => handleEventoHoraChange('horaTermino', e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Duración (hrs):</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={eventoForm.duracionHoras ?? ''}
                    onChange={(e) =>
                      setEventoForm({
                        ...eventoForm,
                        duracionHoras: e.target.value === '' ? undefined : parseFloat(e.target.value)
                      })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2">
                <div className="font-bold text-stone-800 dark:text-stone-200">Mediciones Registradas en el Evento</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">T° Mínima (°C):</label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="ej. -1.8"
                      value={eventoForm.tempMinimaC ?? ''}
                      onChange={(e) =>
                        setEventoForm({
                          ...eventoForm,
                          tempMinimaC: e.target.value === '' ? undefined : parseFloat(e.target.value)
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">T° Máxima (°C):</label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Opcional"
                      value={eventoForm.tempMaximaC ?? ''}
                      onChange={(e) =>
                        setEventoForm({
                          ...eventoForm,
                          tempMaximaC: e.target.value === '' ? undefined : parseFloat(e.target.value)
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Lluvia (mm):</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="Opcional"
                      value={eventoForm.precipitacionMm ?? ''}
                      onChange={(e) =>
                        setEventoForm({
                          ...eventoForm,
                          precipitacionMm: e.target.value === '' ? undefined : parseFloat(e.target.value)
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Viento (km/h):</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="Opcional"
                      value={eventoForm.vientoKmH ?? ''}
                      onChange={(e) =>
                        setEventoForm({
                          ...eventoForm,
                          vientoKmH: e.target.value === '' ? undefined : parseFloat(e.target.value)
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    />
                  </div>
                </div>
              </div>

              {/* Cuarteles afectados */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-800 dark:text-stone-200">
                    Cuarteles Afectados (vacío = todo el predio)
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400">
                    {eventoForm.parcelasIds?.length || 0} seleccionados
                  </span>
                </div>
                {parcelas.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {parcelas.map((p) => {
                      const checked = (eventoForm.parcelasIds || []).includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleToggleParcelaEvento(p)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                            checked
                              ? 'bg-cyan-900 text-white border-cyan-900'
                              : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          {checked ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                          <span>{p.codigoCuartel ? `${p.codigoCuartel} · ` : ''}{p.nombre}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    No hay cuarteles creados; se registrará para todo el predio.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Estado Fenológico:</label>
                  <input
                    type="text"
                    placeholder="ej. Brotes tiernos / Plena flor"
                    value={eventoForm.estadoFenologico || ''}
                    onChange={(e) =>
                      setEventoForm({ ...eventoForm, estadoFenologico: e.target.value })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Daño Estimado (%):</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={eventoForm.danioEstimadoPct ?? 0}
                    onChange={(e) =>
                      setEventoForm({
                        ...eventoForm,
                        danioEstimadoPct: e.target.value === '' ? 0 : parseInt(e.target.value, 10)
                      })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Registrado Por:</label>
                  <input
                    type="text"
                    value={eventoForm.registradoPor || ''}
                    onChange={(e) =>
                      setEventoForm({ ...eventoForm, registradoPor: e.target.value })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Medida de Mitigación / Acción Realizada:
                </label>
                <input
                  type="text"
                  placeholder="ej. Activación aspersión antiheladas 03:15 hrs / Aplicación cobre post-helada"
                  value={eventoForm.medidaMitigacion || ''}
                  onChange={(e) =>
                    setEventoForm({ ...eventoForm, medidaMitigacion: e.target.value })
                  }
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-400 mb-1">Observaciones:</label>
                <textarea
                  rows={2}
                  placeholder="Detalle de zonas bajas afectadas, daños en yemas/brotes o seguimiento..."
                  value={eventoForm.observaciones || ''}
                  onChange={(e) => setEventoForm({ ...eventoForm, observaciones: e.target.value })}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                />
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2">
                <label className="block font-bold text-stone-700 dark:text-stone-300">
                  Evidencia Fotográfica desde Celular / Terreno (se incluye en PDF):
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="px-3 py-2 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-bold text-stone-800 dark:text-stone-200 inline-flex items-center gap-1.5 cursor-pointer">
                    <Camera className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
                    <span>{eventoForm.fotoEvidenciaDataUrl ? 'Cambiar Foto' : 'Tomar / Subir Foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageToDataUrl(file, 600, 0.55);
                          setEventoForm((prev) => ({ ...prev, fotoEvidenciaDataUrl: dataUrl }));
                        } catch {
                          // ignorar error de lectura
                        }
                      }}
                    />
                  </label>
                  {eventoForm.fotoEvidenciaDataUrl && (
                    <div className="flex items-center gap-2">
                      <img
                        src={eventoForm.fotoEvidenciaDataUrl}
                        alt="Previsualización evidencia"
                        className="w-14 h-14 rounded-lg object-cover border border-stone-300 dark:border-stone-700 cursor-pointer"
                        onClick={() => setFotoZoomUrl(eventoForm.fotoEvidenciaDataUrl!)}
                      />
                      <button
                        type="button"
                        onClick={() => setEventoForm((prev) => ({ ...prev, fotoEvidenciaDataUrl: '' }))}
                        className="px-2 py-1 text-[11px] text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded font-bold cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsEventoModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-cyan-900 hover:bg-cyan-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  {editingEvento ? 'Guardar Cambios' : 'Registrar Eventualidad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR ELIMINAR EVENTUALIDAD */}
      {eventoToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 p-5 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">¿Eliminar Eventualidad?</h3>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Se eliminará el registro de <strong>{eventoToDelete.tipo}</strong> del{' '}
              <strong>{eventoToDelete.fecha}</strong>.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setEventoToDelete(null)}
                className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteEventualidad?.(eventoToDelete.id);
                  setEventoToDelete(null);
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITAR CLIMA (MANUAL DE RESPALDO) */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-blue-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <CloudSun className="w-4 h-4 text-blue-300" />
                Ajuste Manual de Parámetros Meteorológicos
              </h3>
              <button onClick={() => setIsEditOpen(false)} className="text-blue-200 hover:text-white cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleSaveManual} className="p-5 space-y-3 text-xs max-h-[85vh] overflow-y-auto">
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-lg text-amber-900 dark:text-amber-200 text-[11px] flex items-center gap-2">
                <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>
                  Nota: El clima se actualiza automáticamente con satélite según tu comuna. Usa este formulario sólo para forzar lecturas de estación física Davis local.
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Temp Actual (°C):</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.temperaturaActual}
                    onChange={(e) => setFormData({ ...formData, temperaturaActual: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Mínima (°C):</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.tempMinima}
                    onChange={(e) => setFormData({ ...formData, tempMinima: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Máxima (°C):</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.tempMaxima}
                    onChange={(e) => setFormData({ ...formData, tempMaxima: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Humedad Relativa (%):</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.humedadRelativa}
                    onChange={(e) => setFormData({ ...formData, humedadRelativa: parseInt(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Velocidad Viento (km/h):</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.velocidadVientoKmH}
                    onChange={(e) => setFormData({ ...formData, velocidadVientoKmH: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Dirección Viento:</label>
                  <input
                    type="text"
                    value={formData.direccionViento}
                    onChange={(e) => setFormData({ ...formData, direccionViento: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    placeholder="ej. Sur-Poniente (SW)"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Evapotranspiración ETo (mm/día):</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.evapotranspiracionEtoMmDia}
                    onChange={(e) => setFormData({ ...formData, evapotranspiracionEtoMmDia: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div className="p-2.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-2">
                <div className="grid grid-cols-3 gap-2 items-end">
                  <div className="col-span-2">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Estación / Coeficiente Cultivo (Kc):
                    </label>
                    <select
                      value={
                        findPresetForKc(
                          formData.kcCultivo ?? kcActual,
                          formData.kcEstacionLabel
                        )?.id || 'custom'
                      }
                      onChange={(e) => {
                        const preset = ESTACIONES_KC_KIWI.find((p) => p.id === e.target.value);
                        if (preset) {
                          setFormData({
                            ...formData,
                            kcCultivo: preset.kc,
                            kcEstacionLabel: preset.etiqueta,
                          });
                        }
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-semibold dark:text-stone-100"
                    >
                      {ESTACIONES_KC_KIWI.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.etiqueta} (Kc {p.kc.toFixed(2)})
                        </option>
                      ))}
                      <option value="custom">Personalizado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Kc:</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.1"
                      max="2.5"
                      value={formData.kcCultivo ?? kcActual}
                      onChange={(e) => {
                        const nextVal = parseFloat(e.target.value) || 0;
                        const matched = ESTACIONES_KC_KIWI.find((p) => Math.abs(p.kc - nextVal) < 0.005);
                        setFormData({
                          ...formData,
                          kcCultivo: nextVal,
                          kcEstacionLabel: matched?.etiqueta || `Kc Personalizado (${nextVal.toFixed(2)})`,
                        });
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-emerald-900 dark:text-emerald-200 font-semibold pt-1 border-t border-emerald-200/70 dark:border-emerald-800/60">
                  <span>ETc resultante (ETo × Kc):</span>
                  <span className="font-mono font-black">
                    {calcularETc(formData.evapotranspiracionEtoMmDia, formData.kcCultivo ?? kcActual).toFixed(2)} mm/día (≈{' '}
                    {Math.round(calcularETc(formData.evapotranspiracionEtoMmDia, formData.kcCultivo ?? kcActual) * 10)} m³/ha/día)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Riesgo Psa:</label>
                  <select
                    value={formData.riesgoPsa}
                    onChange={(e) => setFormData({ ...formData, riesgoPsa: e.target.value as any })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  >
                    <option value="Bajo">Bajo</option>
                    <option value="Medio">Medio</option>
                    <option value="Alto">Alto</option>
                    <option value="Crítico">Crítico</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Riesgo Botrytis:</label>
                  <select
                    value={formData.riesgoBotrytis}
                    onChange={(e) => setFormData({ ...formData, riesgoBotrytis: e.target.value as any })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  >
                    <option value="Bajo">Bajo</option>
                    <option value="Medio">Medio</option>
                    <option value="Alto">Alto</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Estado Cielo:</label>
                  <select
                    value={formData.estadoCielo}
                    onChange={(e) => setFormData({ ...formData, estadoCielo: e.target.value as any })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  >
                    <option value="Soleado">Soleado</option>
                    <option value="Parcialmente Nublado">Parcialmente Nublado</option>
                    <option value="Nublado">Nublado</option>
                    <option value="Lluvia Moderada">Lluvia Moderada</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-800 hover:bg-blue-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Guardar Mediciones
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ZOOM EVIDENCIA FOTOGRÁFICA */}
      {fotoZoomUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-xs"
          onClick={() => setFotoZoomUrl(null)}
        >
          <div
            className="bg-white dark:bg-stone-900 rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-stone-200 dark:border-stone-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 bg-stone-900 text-white flex items-center justify-between text-xs font-bold">
              <span>Evidencia Fotográfica de Terreno</span>
              <button
                type="button"
                onClick={() => setFotoZoomUrl(null)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-stone-100 dark:bg-stone-800 flex items-center justify-center">
              <img
                src={fotoZoomUrl}
                alt="Evidencia ampliada"
                className="max-h-[75vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
