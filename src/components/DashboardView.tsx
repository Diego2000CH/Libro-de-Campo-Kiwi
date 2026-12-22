import React, { useState } from 'react';
import {
  ExplotacionAgricola,
  Parcela,
  RegistroLabor,
  InsumoInventario,
  RegistroExtraccionPozo,
  ClimaCondiciones,
  UsuarioPredio,
  TipoLabor,
  CondicionHorasFrio,
  RegistroTermicoHuerto,
  SeguimientoFenologico,
  OrdenTrabajoFitosanitaria,
  FocoPsaRegistro,
  RegistroDesinfeccionHuerto,
} from '../types/campo';
import {
  Apple,
  Droplet,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  FileText,
  Wind,
  ArrowUpRight,
  FileCheck2,
  Trash2,
  Edit2,
  FlaskConical,
  ShieldCheck,
  QrCode,
  CalendarClock,
  BellOff,
  Sun,
} from 'lucide-react';
import { ActiveTab } from './Navbar';
import { AlertaProactivaHuerto, isInsumoStockBajoActivo } from '../utils/alertasHuerto';
import {
  calcularGradosDiaPeriodo,
  estimarEtapaKiwiPorFrioYGradosDia,
  normalizarCondicionHorasFrio,
} from '../utils/agroClimaCalculos';
import { obtenerEtapaFenologicaActiva } from '../utils/fenologiaHelper';
import { getChileTodayISO } from '../utils/autoTermicaHuerto';
import { clasificarRiesgoUv } from '../utils/uvAlertas';
import { evaluarVentanaPulverizacion } from '../utils/pulverizacionHelper';
import heroOrchardImg from '../assets/images/fundo_kiwi_hero_1797962311036.jpg';

interface DashboardViewProps {
  explotacion: ExplotacionAgricola;
  parcelas: Parcela[];
  labores: RegistroLabor[];
  inventario: InsumoInventario[];
  registrosPozo: RegistroExtraccionPozo[];
  clima: ClimaCondiciones;
  horasFrio?: CondicionHorasFrio;
  registrosTermicos?: RegistroTermicoHuerto[];
  usuarios: UsuarioPredio[];
  activeUserId: string;
  onOpenNewLaborWithDefaults: (parcelaId?: string, tipoLabor?: TipoLabor) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onEditExplotacion: () => void;
  onOpenAlertsModal: () => void;
  onEditLabor: (labor: RegistroLabor) => void;
  onDeleteLabor: (id: string) => void;
  canEdit?: boolean;
  canEditTabFn?: (tab: ActiveTab) => boolean;
  isAdmin?: boolean;
  alertasProactivas?: AlertaProactivaHuerto[];
  onDismissLowStockAlert?: (insumoId: string) => void;
  fenologia?: SeguimientoFenologico[];
  ordenesTrabajo?: OrdenTrabajoFitosanitaria[];
  focosPsa?: FocoPsaRegistro[];
  bioseguridadLogs?: RegistroDesinfeccionHuerto[];
}

function estadoCuartelClass(estado: string): string {
  if (estado === 'Listo para Cosecha') return 'text-emerald-700 dark:text-emerald-400';
  if (estado === 'En Carencia SAG') return 'text-amber-700 dark:text-amber-400';
  if (estado === 'En Riego') return 'text-sky-700 dark:text-sky-400';
  return 'text-stone-500 dark:text-stone-400';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  explotacion,
  parcelas,
  labores,
  inventario,
  clima,
  horasFrio,
  registrosTermicos = [],
  onOpenNewLaborWithDefaults,
  onNavigateTab,
  onEditExplotacion,
  onOpenAlertsModal,
  onEditLabor,
  onDeleteLabor,
  canEdit = true,
  canEditTabFn,
  isAdmin = true,
  alertasProactivas = [],
  onDismissLowStockAlert,
  fenologia = [],
  ordenesTrabajo = [],
  focosPsa = [],
  bioseguridadLogs = [],
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const canEditFor = (tab: ActiveTab) => (canEditTabFn ? canEditTabFn(tab) : canEdit);
  const canEditLabores = canEditFor('labores');
  const canEditFenologia = canEditFor('fenologia');
  const focosPsaVigentes = focosPsa.filter(
    (f) => f.estado === 'activo' || f.estado === 'en_tratamiento'
  ).length;
  const ultimaBioseguridad = [...bioseguridadLogs].sort((a, b) =>
    (b.fecha || '').localeCompare(a.fecha || '')
  )[0];
  const evalPulvHoy = evaluarVentanaPulverizacion(clima);
  const totalHectareas = parcelas.reduce((acc, p) => acc + p.superficieHa, 0);
  const lowStockItems = inventario.filter(isInsumoStockBajoActivo);
  const parcelasEnCarencia = parcelas.filter((p) => p.estadoActual === 'En Carencia SAG');
  const hfNorm = normalizarCondicionHorasFrio(horasFrio, registrosTermicos);
  const hfAcumuladas = hfNorm.totalAcumuladoHF ?? 0;
  const hfMeta = hfNorm.metaVariedadHF ?? 850;
  const hfPct = hfMeta > 0 ? Math.min(100, (hfAcumuladas / hfMeta) * 100) : 0;
  const gdAcumulados = hfNorm.totalAcumuladoGD ?? 0;
  const gdMeta = hfNorm.metaVariedadGD ?? 1850;
  const gdPct = gdMeta > 0 ? Math.min(100, (gdAcumulados / gdMeta) * 100) : 0;
  const etapaKiwi = estimarEtapaKiwiPorFrioYGradosDia(hfAcumuladas, hfMeta, gdAcumulados, gdMeta);
  const etapaRegistrada = obtenerEtapaFenologicaActiva(fenologia);
  const hoyChileISO = getChileTodayISO();
  const registroHoy = registrosTermicos.find(
    (r) => r.periodicidad === 'diario' && r.fechaInicio === hoyChileISO
  );
  const hasLiveClima =
    clima &&
    (clima.direccionViento !== 'Sin datos' || clima.tempMinima !== 0 || clima.tempMaxima !== 0);
  const gddHoy = hasLiveClima
    ? calcularGradosDiaPeriodo(
        clima.tempMinima,
        clima.tempMaxima,
        hfNorm.tempBaseGddC ?? 10,
        hfNorm.tempTechoGddC ?? 30,
        1
      )
    : registroHoy?.gradosDiaPeriodo ?? 0;

  // Últimas labores ordenadas por fecha
  const ultimasLabores = [...labores]
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
    .slice(0, 6);

  // Resumen Estado Fitosanitario del Huerto (Temporada Actual)
  const temporadaActual = new Date().getFullYear();
  const ordenesFitoTrabajo = ordenesTrabajo.filter((o) => o.tipoOrden !== 'entrega_material_riego');
  const ordenesTemporada = ordenesFitoTrabajo.filter((o) => {
    const fechaRef = o.fechaProgramada || o.fechaEjecucion || o.fechaEmision || '';
    return fechaRef.startsWith(String(temporadaActual));
  });
  const ordenesBase = ordenesTemporada.length > 0 ? ordenesTemporada : ordenesFitoTrabajo;
  const ordenesActivas = ordenesBase.filter(
    (o) => o.estado === 'pendiente' || o.estado === 'en_proceso'
  );
  const ordenesCompletadas = ordenesBase.filter((o) => o.estado === 'completada');
  const ordenesCanceladas = ordenesBase.filter((o) => o.estado === 'cancelada');
  const totalOrdenesValidas = ordenesActivas.length + ordenesCompletadas.length;
  const pctCompletadas =
    totalOrdenesValidas > 0
      ? Math.round((ordenesCompletadas.length / totalOrdenesValidas) * 100)
      : 0;
  const pctActivas = totalOrdenesValidas > 0 ? 100 - pctCompletadas : 0;
  const haActivasOrdenes = ordenesActivas.reduce(
    (sum, o) => sum + (Number(o.superficieTotalHa) || 0),
    0
  );
  const haCompletadasOrdenes = ordenesCompletadas.reduce(
    (sum, o) => sum + (Number(o.superficieTotalHa) || 0),
    0
  );
  const laboresFitoTemporada = labores.filter(
    (l) =>
      l.tipoLabor === 'fitosanitario' &&
      (l.fecha || '').startsWith(String(temporadaActual))
  ).length;
  const ordenesConAlertaLmr = ordenesActivas.filter((o) => o.alertaCarenciaSuperaCosecha).length;
  const proximaOrdenPendiente = [...ordenesActivas].sort((a, b) =>
    (a.fechaProgramada || '').localeCompare(b.fechaProgramada || '')
  )[0];
  const nivelCargaFito =
    ordenesActivas.length === 0
      ? { label: 'Al día', textClass: 'text-emerald-700 dark:text-emerald-400' }
      : ordenesActivas.length >= 3 || ordenesConAlertaLmr > 0
      ? { label: 'Carga alta', textClass: 'text-amber-700 dark:text-amber-400' }
      : {
          label: `${ordenesActivas.length} ${ordenesActivas.length === 1 ? 'activa' : 'activas'}`,
          textClass: 'text-stone-700 dark:text-stone-300',
        };

  const hasUvActual = typeof clima?.indiceUvActual === 'number';
  const hasUvMax = typeof clima?.indiceUvMaximo === 'number';
  const uvShow = hasUvActual ? clima.indiceUvActual! : hasUvMax ? clima.indiceUvMaximo! : 0;
  const clasifUv = clasificarRiesgoUv(uvShow);

  return (
    <div className="space-y-6">
      {/* Encabezado editorial con fotografía real del huerto */}
      <section className="relative overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-gradient-to-br from-emerald-950 via-stone-900 to-emerald-950 text-white min-h-[196px] sm:min-h-[216px] flex items-end">
        {!heroImgFailed && (
          <img
            src={heroOrchardImg}
            alt={`Parrón de Kiwi Hayward en ${explotacion.nombreFundo}`}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/48 to-black/22"
        />

        <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100/90 font-medium">
              <span>{explotacion.comuna || 'Huerto Real'}</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span className="tabular-nums">Temporada {temporadaActual}</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span>Kiwi Hayward</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight text-white">
              {explotacion.nombreFundo}
            </h1>
            <p className="text-xs sm:text-sm text-stone-200/90 leading-relaxed">
              {explotacion.direccion}
              {explotacion.comuna ? `, ${explotacion.comuna}` : ''}
              {explotacion.rut ? ` · RUT ${explotacion.rut}` : ''}
              {explotacion.asesorAgronomo ? ` · Asesor: ${explotacion.asesorAgronomo}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={onEditExplotacion}
                className="px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-xs text-white border border-white/25 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Ficha del Fundo
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Franja de 4 métricas clave (una sola elevación, tipografía tabular, cero ruido) */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-stone-100 dark:divide-stone-800 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigateTab('parcelas')}
          className="p-4 sm:p-5 text-left hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors cursor-pointer group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Superficie activa
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-stone-300 dark:text-stone-600 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors shrink-0" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-[28px] font-bold tracking-tight text-stone-900 dark:text-stone-100 font-mono tabular-nums">
              {totalHectareas.toFixed(1)}
            </span>
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">ha</span>
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
            {parcelas.length} {parcelas.length === 1 ? 'cuartel' : 'cuarteles'} registrados
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('cosecha')}
          className="p-4 sm:p-5 text-left hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors cursor-pointer group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Carencias SAG
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-stone-300 dark:text-stone-600 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors shrink-0" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-2xl sm:text-[28px] font-bold tracking-tight font-mono tabular-nums ${
                parcelasEnCarencia.length > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-stone-900 dark:text-stone-100'
              }`}
            >
              {parcelasEnCarencia.length}
            </span>
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
              {parcelasEnCarencia.length === 1 ? 'cuartel' : 'cuarteles'}
            </span>
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
            {parcelasEnCarencia.length > 0
              ? `${parcelasEnCarencia[0].nombre} · ${parcelasEnCarencia[0].diasCarenciaRestantes}d rest.`
              : 'Sin carencias pendientes'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('fenologia')}
          className="p-4 sm:p-5 text-left hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors cursor-pointer group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Frío y grados día
            </span>
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
              {canEditFenologia ? 'Editar' : 'Ver'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                {hfAcumuladas}
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                /{hfMeta} HF
              </span>
            </div>
            <div className="text-right">
              <span className="text-lg sm:text-xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                {gdAcumulados}
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                /{gdMeta} °D
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                <div className="h-full bg-sky-600 rounded-full" style={{ width: `${hfPct.toFixed(1)}%` }} />
              </div>
              <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                <div className="h-full bg-amber-600 rounded-full" style={{ width: `${gdPct.toFixed(1)}%` }} />
              </div>
            </div>
            <div className="text-xs text-stone-600 dark:text-stone-400 truncate">
              {etapaRegistrada
                ? `${etapaRegistrada.escalaBBCH} · ${etapaRegistrada.nombreEtapa}`
                : `${etapaKiwi.etapaActual.bbch} · ${etapaKiwi.etapaActual.nombre}`}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAlertsModal}
          className="p-4 sm:p-5 text-left hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors cursor-pointer group flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Insumos bajo mínimo
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-stone-300 dark:text-stone-600 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors shrink-0" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-2xl sm:text-[28px] font-bold tracking-tight font-mono tabular-nums ${
                lowStockItems.length > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-stone-900 dark:text-stone-100'
              }`}
            >
              {lowStockItems.length}
            </span>
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
              {lowStockItems.length === 1 ? 'producto' : 'productos'}
            </span>
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
            {lowStockItems.length > 0
              ? lowStockItems.map((i) => i.nombreComercial).slice(0, 2).join(', ')
              : 'Stock en niveles óptimos'}
          </div>
        </button>
      </section>

      {/* Rejilla principal equilibrada 8 / 4 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna principal (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Estado Fitosanitario del Huerto */}
          <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-800">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                    Programa fitosanitario
                  </h2>
                  <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>
                  <span className={`text-xs font-semibold ${nivelCargaFito.textClass}`}>
                    {nivelCargaFito.label}
                  </span>
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Avance de la temporada {temporadaActual} entre órdenes activas y completadas
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('ordenes')}
                className="self-start sm:self-center px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-semibold text-stone-800 dark:text-stone-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <span>Gestionar órdenes</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-stone-400" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-stone-600 dark:text-stone-400">
                    {ordenesCompletadas.length} de {totalOrdenesValidas} órdenes ejecutadas
                    {ordenesCanceladas.length > 0 ? ` · ${ordenesCanceladas.length} canceladas` : ''}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    {totalOrdenesValidas > 0 ? `${pctCompletadas}%` : '—'}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden flex">
                  {ordenesCompletadas.length > 0 && (
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${pctCompletadas}%` }}
                      title={`${ordenesCompletadas.length} completadas (${pctCompletadas}%)`}
                    />
                  )}
                  {ordenesActivas.length > 0 && (
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${pctActivas}%` }}
                      title={`${ordenesActivas.length} activas (${pctActivas}%)`}
                    />
                  )}
                </div>
              </div>

              {/* Estadísticas limpias separadas por líneas finas (sin tarjetas anidadas) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-100 dark:divide-stone-800 border-t border-stone-100 dark:border-stone-800 pt-4">
                <button
                  type="button"
                  onClick={() => onNavigateTab('ordenes')}
                  className="py-2 sm:py-0 sm:pr-4 text-left cursor-pointer hover:opacity-80 transition-opacity"
                >
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">Activas</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
                    {ordenesActivas.length}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                    {haActivasOrdenes.toFixed(1)} ha por aplicar
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('ordenes')}
                  className="py-2 pl-4 sm:py-0 sm:px-4 text-left cursor-pointer hover:opacity-80 transition-opacity"
                >
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">Completadas</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {ordenesCompletadas.length}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                    {haCompletadasOrdenes.toFixed(1)} ha aplicadas
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('labores')}
                  className="py-2 sm:py-0 sm:px-4 text-left cursor-pointer hover:opacity-80 transition-opacity"
                >
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">En cuaderno</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
                    {laboresFitoTemporada}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    labores {temporadaActual}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('monitoreo')}
                  className="py-2 pl-4 sm:py-0 sm:pl-4 text-left cursor-pointer hover:opacity-80 transition-opacity"
                >
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">Sanidad y LMR</div>
                  <div
                    className={`text-sm font-bold mt-1.5 leading-snug ${
                      focosPsaVigentes > 0 || ordenesConAlertaLmr > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {focosPsaVigentes > 0
                      ? `${focosPsaVigentes} foco(s) Psa`
                      : `Psa ${clima?.riesgoPsa ?? 'Bajo'}`}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                    {ordenesConAlertaLmr > 0
                      ? `${ordenesConAlertaLmr} alerta(s) LMR`
                      : ultimaBioseguridad
                      ? `Bioseg.: ${ultimaBioseguridad.fecha}`
                      : `Botrytis ${clima?.riesgoBotrytis ?? 'Bajo'}`}
                  </div>
                </button>
              </div>

              {proximaOrdenPendiente && (
                <div className="pt-4 border-t border-stone-100 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                      <span className="font-mono text-stone-500 dark:text-stone-400 mr-2">
                        {proximaOrdenPendiente.codigoReceta}
                      </span>
                      {proximaOrdenPendiente.objetivoFitosanitario}
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                      <span className="font-mono tabular-nums">
                        {proximaOrdenPendiente.fechaProgramada}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{proximaOrdenPendiente.nombreInsumo}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">
                        {proximaOrdenPendiente.superficieTotalHa} ha
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {(proximaOrdenPendiente.parcelasNombres || []).join(', ') || 'Predio general'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('ordenes')}
                    className="px-3.5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shrink-0 self-start sm:self-center transition-colors whitespace-nowrap"
                  >
                    Abrir receta
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Tabla de Últimas Labores */}
          <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  Últimas labores
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Registros recientes del cuaderno de campo
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('labores')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                Ver todas ({labores.length})
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50/70 dark:bg-stone-800/50 border-b border-stone-100 dark:border-stone-800 text-stone-500 dark:text-stone-400 font-medium">
                  <tr>
                    <th className="px-5 py-2.5">Fecha</th>
                    <th className="px-3 py-2.5">Cuartel</th>
                    <th className="px-3 py-2.5">Labor</th>
                    <th className="px-3 py-2.5">Detalle / dosis</th>
                    <th className="px-3 py-2.5">Responsable</th>
                    {canEditLabores && <th className="px-5 py-2.5 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
                  {ultimasLabores.length === 0 ? (
                    <tr>
                      <td colSpan={canEditLabores ? 6 : 5} className="px-5 py-10 text-center text-stone-500 dark:text-stone-400">
                        Sin labores registradas todavía.
                        {canEditLabores && ' Usa Nueva Labor arriba para ingresar la primera faena.'}
                      </td>
                    </tr>
                  ) : (
                    ultimasLabores.map((l) => (
                      <tr
                        key={l.id}
                        className="hover:bg-stone-50/80 dark:hover:bg-stone-800/40 transition-colors"
                      >
                        <td className="px-5 py-3 font-mono tabular-nums whitespace-nowrap text-stone-800 dark:text-stone-200">
                          {l.fecha}
                          {l.hora && (
                            <span className="text-stone-400 dark:text-stone-500 ml-1.5 text-[11px]">
                              {l.hora}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-medium text-stone-900 dark:text-stone-100 whitespace-nowrap">
                          {l.parcelaNombre}
                        </td>
                        <td className="px-3 py-3 capitalize text-stone-600 dark:text-stone-300 whitespace-nowrap">
                          {l.tipoLabor}
                        </td>
                        <td className="px-3 py-3 max-w-[240px] truncate">
                          {l.nombreInsumo ? (
                            <span className="text-stone-900 dark:text-stone-100">
                              {l.nombreInsumo}
                              <span className="text-stone-500 dark:text-stone-400 font-mono tabular-nums ml-1">
                                ({l.totalInsumoUtilizado} {l.unidadMedida})
                              </span>
                            </span>
                          ) : l.volumenM3 ? (
                            <span className="font-mono tabular-nums text-sky-700 dark:text-sky-400">
                              {l.volumenM3} m³ · {l.duracionRiegoHoras} h
                            </span>
                          ) : (
                            <span className="text-stone-400 dark:text-stone-500">Manual / monitoreo</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-stone-500 dark:text-stone-400 truncate max-w-[140px]">
                          {l.registradoPor}
                        </td>
                        {canEditLabores && (
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditLabor(l)}
                                className="p-1.5 text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-md hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer transition-colors"
                                title="Editar labor"
                                aria-label="Editar labor"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteLabor(l.id)}
                                className="p-1.5 text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                                title="Eliminar labor"
                                aria-label="Eliminar labor"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Cuarteles en lista limpia */}
          <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  Cuarteles ({parcelas.length})
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Estado actual y etapa fenológica por cuartel
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('parcelas')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                Mapa y sectores
              </button>
            </div>

            {parcelas.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  No hay cuarteles registrados todavía en tu huerto real.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('parcelas')}
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                >
                  Agregar primer cuartel
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y divide-stone-100 dark:divide-stone-800">
                {parcelas.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => onNavigateTab('parcelas')}
                    className="px-5 py-3.5 text-left hover:bg-stone-50/80 dark:hover:bg-stone-800/40 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {p.nombre}
                      </div>
                      <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                        <span className="font-mono tabular-nums">{p.superficieHa} ha</span>
                        <span aria-hidden="true"> · </span>
                        <span>{p.sistemaConduccion}</span>
                        {p.estadoFenologico ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-stone-700 dark:text-stone-300">
                              {p.estadoFenologico}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 whitespace-nowrap ${estadoCuartelClass(p.estadoActual)}`}>
                      {p.estadoActual}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Columna lateral (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Estación Meteorológica */}
          <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Clima en huerto
              </h2>
              <span
                className={`text-xs font-medium ${
                  hasLiveClima
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {hasLiveClima ? 'Actualizado' : 'Sincronizando'}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-4xl font-bold tracking-tight text-stone-900 dark:text-stone-100 font-mono tabular-nums leading-none">
                    {hasLiveClima ? `${clima.temperaturaActual}°` : '—'}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 font-mono tabular-nums">
                    Mín {hasLiveClima ? `${clima.tempMinima}°` : '—'} / Máx {hasLiveClima ? `${clima.tempMaxima}°` : '—'} · +{gddHoy} °D
                  </div>
                </div>
                <div className="text-right text-xs text-stone-600 dark:text-stone-300 space-y-0.5">
                  <div className="font-semibold">{clima?.estadoCielo ?? 'Despejado'}</div>
                  <div className="text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                    HR {hasLiveClima ? `${clima.humedadRelativa}%` : '—'}
                  </div>
                </div>
              </div>

              {/* Tabla compacta de lecturas */}
              <div className="divide-y divide-stone-100 dark:divide-stone-800 border-t border-b border-stone-100 dark:border-stone-800 text-xs">
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-stone-500 dark:text-stone-400">Riesgo Psa</span>
                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                    {clima?.riesgoPsa ?? 'Bajo'}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-stone-500 dark:text-stone-400">Botrytis</span>
                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                    {clima?.riesgoBotrytis ?? 'Bajo'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('clima')}
                  className="w-full py-2.5 flex items-center justify-between gap-2 hover:opacity-80 cursor-pointer"
                >
                  <span className="text-stone-500 dark:text-stone-400 inline-flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Índice UV</span>
                  </span>
                  <span
                    className={`font-semibold font-mono tabular-nums ${
                      hasUvActual || hasUvMax
                        ? clasifUv.textClass
                        : 'text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {hasUvActual || hasUvMax
                      ? `${uvShow.toFixed(1)} · ${clasifUv.nivel}`
                      : '08:00 activo'}
                  </span>
                </button>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-stone-500 dark:text-stone-400">Viento</span>
                  <span className="font-medium text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                    {clima?.velocidadVientoKmH ?? 0} km/h · {clima?.direccionViento ?? '—'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('clima')}
                  className="w-full py-2.5 flex items-center justify-between gap-2 hover:opacity-80 cursor-pointer"
                >
                  <span className="text-stone-500 dark:text-stone-400 inline-flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>Pulverización</span>
                  </span>
                  <span className={`font-semibold ${evalPulvHoy.textClass}`}>
                    {evalPulvHoy.estado} · ΔT {evalPulvHoy.deltaT.toFixed(1)}°
                  </span>
                </button>
              </div>

              <div className="flex items-center justify-between text-xs pt-0.5">
                <button
                  type="button"
                  onClick={() => onNavigateTab('heladas')}
                  className={`font-semibold hover:underline cursor-pointer ${
                    clima?.alertaHelada
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {clima?.alertaHelada ? 'Alerta de heladas' : 'Control de heladas'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('clima')}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Ver sensores
                </button>
              </div>
            </div>
          </section>

          {/* Operaciones rápidas (sobrias, sin tarjetas arcoíris) */}
          <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Accesos rápidos
              </h2>
            </div>
            <div className="divide-y divide-stone-100 dark:divide-stone-800 text-sm">
              {[
                {
                  label: canEditLabores ? 'Nueva aplicación fitosanitaria' : 'Bodega fitosanitarios',
                  Icon: FileText,
                  onClick: () =>
                    canEditLabores
                      ? onOpenNewLaborWithDefaults(undefined, 'fitosanitario')
                      : onNavigateTab('fitosanitarios'),
                },
                {
                  label: canEditLabores ? 'Registrar riego de pozo' : 'Control de riego',
                  Icon: Droplet,
                  onClick: () =>
                    canEditLabores
                      ? onOpenNewLaborWithDefaults(undefined, 'riego')
                      : onNavigateTab('riego'),
                },
                {
                  label: 'Medición °Brix y cosecha',
                  Icon: Apple,
                  onClick: () => onNavigateTab('cosecha'),
                },
                {
                  label: 'Receta agronómica',
                  Icon: FileCheck2,
                  onClick: () => onNavigateTab('ordenes'),
                },
                {
                  label: 'Lotes QR y packing',
                  Icon: QrCode,
                  onClick: () => onNavigateTab('cosecha'),
                },
                {
                  label: 'Laboratorio LMR',
                  Icon: FlaskConical,
                  onClick: () => onNavigateTab('laboratorio'),
                },
                {
                  label: 'Auditoría BPA y SAG',
                  Icon: ShieldCheck,
                  onClick: () => onNavigateTab('auditoria'),
                },
                {
                  label: 'Planificación multi-temporada',
                  Icon: CalendarClock,
                  onClick: () => onNavigateTab('planificacion'),
                },
              ].map(({ label, Icon, onClick }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors cursor-pointer group"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-stone-300 dark:text-stone-600 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          </section>

          {/* Alertas Proactivas */}
          <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Alertas ({alertasProactivas.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('planificacion')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Ver todas
              </button>
            </div>

            {alertasProactivas.length === 0 ? (
              <div className="p-5 flex items-center gap-2.5 text-xs text-stone-600 dark:text-stone-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Sin vencimientos críticos de bodega, carnets SAG ni calibraciones.</span>
              </div>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {alertasProactivas.slice(0, 4).map((al) => (
                  <div
                    key={al.id}
                    className="flex items-center justify-between gap-2 pr-3 hover:bg-stone-50/80 dark:hover:bg-stone-800/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigateTab(al.tabDestino)}
                      className="flex-1 text-left px-5 py-3 min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            al.severidad === 'critica'
                              ? 'text-rose-600 dark:text-rose-400'
                              : al.severidad === 'advertencia'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-600 dark:text-sky-400'
                          }`}
                        />
                        <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {al.titulo}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5 pl-5.5">
                        {al.detalle}
                      </p>
                    </button>
                    {al.insumoId && canEditFor(al.tabDestino) && onDismissLowStockAlert && (
                      <button
                        type="button"
                        onClick={() => onDismissLowStockAlert(al.insumoId!)}
                        className="p-1.5 rounded-md text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 dark:hover:text-stone-100 dark:hover:bg-stone-800 shrink-0 cursor-pointer"
                        title="Silenciar alerta de stock bajo"
                        aria-label="Silenciar alerta de stock bajo"
                      >
                        <BellOff className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
