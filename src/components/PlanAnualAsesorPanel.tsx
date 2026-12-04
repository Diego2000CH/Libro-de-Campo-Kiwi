import React, { useMemo, useState } from 'react';
import {
  CategoriaTareaHuerto,
  ClimaCondiciones,
  ExplotacionAgricola,
  Parcela,
  TareaAgronomica,
} from '../types/campo';
import { evaluarVentanaPulverizacion } from '../utils/pulverizacionHelper';
import { exportPlanAnualAsesorPDF } from '../utils/pdfExport';
import {
  Calendar,
  CalendarClock,
  CloudRain,
  Download,
  Edit3,
  FlaskConical,
  History,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Wind,
  X,
  CheckCircle2,
  Clock,
  Ban,
} from 'lucide-react';

interface PlanAnualAsesorPanelProps {
  tareasHuerto: TareaAgronomica[];
  parcelas: Parcela[];
  explotacion?: ExplotacionAgricola;
  clima?: ClimaCondiciones;
  canEdit?: boolean;
  onAddTarea: (t: TareaAgronomica) => void;
  onUpdateTarea: (t: TareaAgronomica) => void;
  onDeleteTarea: (id: string) => void;
  onGenerarOrdenDesdePlan?: (tarea: TareaAgronomica) => void;
}

type TratamientoTipo = NonNullable<TareaAgronomica['tratamientoTipo']>;

const TRATAMIENTO_TIPOS: TratamientoTipo[] = [
  'Fitosanitario',
  'Fertilización',
  'Nutrición Foliar',
  'Rompedor / Regulador',
  'Otro',
];

const MOTIVOS_CLIMA_PRESET = [
  'Lluvia o pronóstico de precipitaciones',
  'Viento fuerte (> 15 km/h) / riesgo de deriva',
  'Riesgo de helada o bajas temperaturas',
  'Humedad relativa extrema / rocío persistente',
  'Desfase fenológico (atraso / adelanto brotación)',
  'Ajuste operativo / disponibilidad de equipo',
];

function shiftIsoDate(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate}T12:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return new Date().toISOString().split('T')[0];
  base.setDate(base.getDate() + days);
  return base.toISOString().split('T')[0];
}

function diffDaysBetween(fromIso: string, toIso: string): number {
  const d1 = new Date(`${fromIso}T12:00:00`).getTime();
  const d2 = new Date(`${toIso}T12:00:00`).getTime();
  if (Number.isNaN(d1) || Number.isNaN(d2)) return 0;
  return Math.round((d2 - d1) / 86400000);
}

function mapTipoToCategoria(tipo: TratamientoTipo): CategoriaTareaHuerto {
  if (tipo === 'Fertilización' || tipo === 'Nutrición Foliar') return 'Fertilización';
  return 'Fitosanitario';
}

export const PlanAnualAsesorPanel: React.FC<PlanAnualAsesorPanelProps> = ({
  tareasHuerto,
  parcelas,
  explotacion,
  clima,
  canEdit = true,
  onAddTarea,
  onUpdateTarea,
  onDeleteTarea,
  onGenerarOrdenDesdePlan,
}) => {
  const currentYear = new Date().getFullYear();
  const defaultTemporada = `${currentYear - 1}-${currentYear}`;
  const defaultAsesor = explotacion?.asesorAgronomo || 'Asesor Técnico';

  const planesAsesor = useMemo(() => {
    return tareasHuerto
      .filter((t) => t.esPlanAsesor)
      .sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite));
  }, [tareasHuerto]);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<
    'todos' | 'pendientes' | 'reprogramados' | 'completados' | 'omitidos'
  >('todos');
  const [filtroTipo, setFiltroTipo] = useState<'todos' | TratamientoTipo>('todos');

  // Modal Crear / Editar Tratamiento del Asesor
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [formTitulo, setFormTitulo] = useState('');
  const [formTipo, setFormTipo] = useState<TratamientoTipo>('Fitosanitario');
  const [formFechaOriginal, setFormFechaOriginal] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [formFechaActual, setFormFechaActual] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [formEtapa, setFormEtapa] = useState('');
  const [formParcelaId, setFormParcelaId] = useState('');
  const [formAsesor, setFormAsesor] = useState(defaultAsesor);
  const [formProductos, setFormProductos] = useState('');
  const [formDosis, setFormDosis] = useState('');
  const [formPrioridad, setFormPrioridad] = useState<TareaAgronomica['prioridad']>('Alta');
  const [formObservaciones, setFormObservaciones] = useState('');

  // Modal Reprogramar / Mover Fecha por Clima
  const [rescheduleTarget, setRescheduleTarget] = useState<TareaAgronomica | null>(null);
  const [newFechaInput, setNewFechaInput] = useState('');
  const [motivoInput, setMotivoInput] = useState(MOTIVOS_CLIMA_PRESET[0]);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const evalVentana = useMemo(() => evaluarVentanaPulverizacion(clima), [clima]);

  const stats = useMemo(() => {
    const activos = planesAsesor.filter((p) => !p.omitido);
    const pendientes = activos.filter((p) => p.estado !== 'Completada').length;
    const reprogramados = activos.filter(
      (p) => (p.fechaOriginalAproximada || p.fechaLimite) !== p.fechaLimite
    ).length;
    const completados = activos.filter((p) => p.estado === 'Completada').length;
    return { total: planesAsesor.length, pendientes, reprogramados, completados };
  }, [planesAsesor]);

  const planesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return planesAsesor.filter((p) => {
      const orig = p.fechaOriginalAproximada || p.fechaLimite;
      const fueMovido = orig !== p.fechaLimite;
      if (filtroEstado === 'pendientes' && (p.estado === 'Completada' || p.omitido)) return false;
      if (filtroEstado === 'reprogramados' && (!fueMovido || p.omitido)) return false;
      if (filtroEstado === 'completados' && (p.estado !== 'Completada' || p.omitido)) return false;
      if (filtroEstado === 'omitidos' && !p.omitido) return false;
      if (filtroTipo !== 'todos' && (p.tratamientoTipo || 'Fitosanitario') !== filtroTipo) {
        return false;
      }
      if (!q) return true;
      const hay = [
        p.titulo,
        p.productosSugeridos || '',
        p.etapaFenologicaObjetivo || '',
        p.parcelaNombre || '',
        p.asesorNombre || '',
        p.motivoReprogramacion || '',
        p.observaciones || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [planesAsesor, busqueda, filtroEstado, filtroTipo]);

  const handleOpenNew = () => {
    setEditingPlanId(null);
    const hoy = new Date().toISOString().split('T')[0];
    setFormTitulo('');
    setFormTipo('Fitosanitario');
    setFormFechaOriginal(hoy);
    setFormFechaActual(hoy);
    setFormEtapa('Brotación / Crecimiento activo');
    setFormParcelaId('');
    setFormAsesor(explotacion?.asesorAgronomo || 'Asesor Técnico');
    setFormProductos('');
    setFormDosis('');
    setFormPrioridad('Alta');
    setFormObservaciones('');
    setIsFormOpen(true);
  };

  const handleOpenEdit = (plan: TareaAgronomica) => {
    setEditingPlanId(plan.id);
    setFormTitulo(plan.titulo);
    setFormTipo(plan.tratamientoTipo || 'Fitosanitario');
    setFormFechaOriginal(plan.fechaOriginalAproximada || plan.fechaLimite);
    setFormFechaActual(plan.fechaLimite);
    setFormEtapa(plan.etapaFenologicaObjetivo || '');
    setFormParcelaId(plan.parcelaId || '');
    setFormAsesor(plan.asesorNombre || plan.responsable || defaultAsesor);
    setFormProductos(plan.productosSugeridos || '');
    setFormDosis(plan.dosisSugerencia || '');
    setFormPrioridad(plan.prioridad);
    setFormObservaciones(plan.observaciones || '');
    setIsFormOpen(true);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitulo.trim()) return;
    const parcela = parcelas.find((p) => p.id === formParcelaId);
    const fechaOrig = formFechaOriginal || formFechaActual;
    const fechaVig = formFechaActual || fechaOrig;

    if (editingPlanId) {
      const existing = planesAsesor.find((p) => p.id === editingPlanId);
      if (!existing) return;
      const cambioFecha = existing.fechaLimite !== fechaVig;
      const historial = [...(existing.historialFechas || [])];
      if (cambioFecha) {
        historial.push({
          fechaAnterior: existing.fechaLimite,
          fechaNueva: fechaVig,
          motivo: existing.motivoReprogramacion || 'Edición manual de fecha',
          fechaCambio: new Date().toISOString().split('T')[0],
        });
      }
      onUpdateTarea({
        ...existing,
        titulo: formTitulo.trim(),
        categoria: mapTipoToCategoria(formTipo),
        tratamientoTipo: formTipo,
        fechaOriginalAproximada: fechaOrig,
        fechaLimite: fechaVig,
        etapaFenologicaObjetivo: formEtapa.trim() || undefined,
        parcelaId: parcela?.id || undefined,
        parcelaNombre: parcela?.nombre || 'Todos los Cuarteles',
        asesorNombre: formAsesor.trim() || defaultAsesor,
        responsable: formAsesor.trim() || defaultAsesor,
        productosSugeridos: formProductos.trim() || undefined,
        dosisSugerencia: formDosis.trim() || undefined,
        prioridad: formPrioridad,
        observaciones: formObservaciones.trim() || undefined,
        historialFechas: historial.length > 0 ? historial : undefined,
      });
    } else {
      const nuevo: TareaAgronomica = {
        id: `plan-asesor-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        esPlanAsesor: true,
        titulo: formTitulo.trim(),
        categoria: mapTipoToCategoria(formTipo),
        tratamientoTipo: formTipo,
        fechaOriginalAproximada: fechaOrig,
        fechaLimite: fechaVig,
        temporada: defaultTemporada,
        etapaFenologicaObjetivo: formEtapa.trim() || undefined,
        parcelaId: parcela?.id || undefined,
        parcelaNombre: parcela?.nombre || 'Todos los Cuarteles',
        asesorNombre: formAsesor.trim() || defaultAsesor,
        responsable: formAsesor.trim() || defaultAsesor,
        productosSugeridos: formProductos.trim() || undefined,
        dosisSugerencia: formDosis.trim() || undefined,
        prioridad: formPrioridad,
        estado: 'Pendiente',
        observaciones: formObservaciones.trim() || undefined,
      };
      onAddTarea(nuevo);
    }

    setIsFormOpen(false);
  };

  const handleOpenReschedule = (plan: TareaAgronomica) => {
    setRescheduleTarget(plan);
    setNewFechaInput(plan.fechaLimite);
    setMotivoInput(plan.motivoReprogramacion || MOTIVOS_CLIMA_PRESET[0]);
  };

  const handleConfirmReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !newFechaInput) return;

    const fechaOrig = rescheduleTarget.fechaOriginalAproximada || rescheduleTarget.fechaLimite;
    const historial = [...(rescheduleTarget.historialFechas || [])];
    if (rescheduleTarget.fechaLimite !== newFechaInput) {
      historial.push({
        fechaAnterior: rescheduleTarget.fechaLimite,
        fechaNueva: newFechaInput,
        motivo: motivoInput.trim() || 'Ajuste por condiciones climáticas',
        fechaCambio: new Date().toISOString().split('T')[0],
      });
    }

    onUpdateTarea({
      ...rescheduleTarget,
      fechaOriginalAproximada: fechaOrig,
      fechaLimite: newFechaInput,
      motivoReprogramacion: motivoInput.trim() || 'Ajuste por condiciones climáticas',
      historialFechas: historial.length > 0 ? historial : undefined,
    });
    setRescheduleTarget(null);
  };

  const handleCargarProgramaBaseKiwi = () => {
    const year = currentYear;
    const templates: Array<{
      titulo: string;
      tipo: TratamientoTipo;
      fecha: string;
      etapa: string;
      productos: string;
      dosis: string;
      obs: string;
    }> = [
      {
        titulo: 'Protección de heridas post-cosecha (Cobre preventivo Psa)',
        tipo: 'Fitosanitario',
        fecha: `${year}-05-10`,
        etapa: 'Post-cosecha / Inicio caída de hojas',
        productos: 'Oxicloruro de Cobre 70% SC o Hidróxido de Cobre + Coadyuvante',
        dosis: '2.5 L/ha · Mojamiento 1.000 L/ha',
        obs: 'Aplicar antes de lluvias otoñales para sellado de pedicelos.',
      },
      {
        titulo: 'Control invernal Psa y cancros (Caída total de hojas)',
        tipo: 'Fitosanitario',
        fecha: `${year}-06-25`,
        etapa: 'Receso invernal (BBCH 00)',
        productos: 'Sulfato de Cobre Pentahidratado + Aceite mineral',
        dosis: '1.5 L/ha · Mojamiento 1.200 L/ha',
        obs: 'Evitar días con heladas o lluvia dentro de las 24h posteriores.',
      },
      {
        titulo: 'Rompedor de dormancia (Homogeneización brotación)',
        tipo: 'Rompedor / Regulador',
        fecha: `${year}-08-18`,
        etapa: '45 días previo a brotación estimada',
        productos: 'Cianamida Hidrogenada 50% SL (Dormex) o Bioestimulante alternativo',
        dosis: '30 - 40 L/ha según acumulación Horas Frío',
        obs: 'Mover fecha según acumulación real de Horas Frío y pronóstico sin heladas.',
      },
      {
        titulo: 'Bactericida punta verde / pre-brotación (Control Psa)',
        tipo: 'Fitosanitario',
        fecha: `${year}-09-12`,
        etapa: 'Yema hinchada / Punta verde (BBCH 07-09)',
        productos: 'Cobre quelatado / Kasugamicina + Corrector pH',
        dosis: '1.5 - 2.0 L/ha',
        obs: 'Ventana sensible a viento y lluvias de primavera.',
      },
      {
        titulo: 'Preventivo Botrytis cinerea en pre-floración / floración',
        tipo: 'Fitosanitario',
        fecha: `${year}-11-08`,
        etapa: 'Plena floración / Caída de pétalos (BBCH 65-67)',
        productos: 'Fluopyram + Pyrimethanil (Luna Tranquility) o Fenhexamid',
        dosis: '1.2 L/ha · Mojamiento 1.200 L/ha',
        obs: 'Cuidar abejas/polinizadores; aplicar al atardecer si hay pecoreo.',
      },
      {
        titulo: 'Nutrición foliar Calcio + Boro + Zinc post-cuaja',
        tipo: 'Nutrición Foliar',
        fecha: `${year}-12-05`,
        etapa: 'Fruto recién cuajado (BBCH 71)',
        productos: 'Calcio quelatado + Boro-Zinc foliar + Acondicionador pH',
        dosis: '2.0 - 3.0 L/ha',
        obs: 'Reforzar firmeza de pulpa y potencial de guarda en frío.',
      },
      {
        titulo: 'Control Botrytis cierre de racimo / pre-cosecha (Cuidar LMR)',
        tipo: 'Fitosanitario',
        fecha: `${year + 1}-02-15`,
        etapa: 'Crecimiento de fruto / Pre-cosecha',
        productos: 'Fungicida bajo LMR autorizado Kiwi + Adherente',
        dosis: 'Según etiqueta y carencia >= 14 días a cosecha',
        obs: 'Verificar fecha estimada de cosecha para no superar límite LMR.',
      },
    ];

    templates.forEach((tpl, idx) => {
      onAddTarea({
        id: `plan-asesor-${Date.now()}-${idx}`,
        esPlanAsesor: true,
        titulo: tpl.titulo,
        categoria: mapTipoToCategoria(tpl.tipo),
        tratamientoTipo: tpl.tipo,
        fechaOriginalAproximada: tpl.fecha,
        fechaLimite: tpl.fecha,
        temporada: defaultTemporada,
        etapaFenologicaObjetivo: tpl.etapa,
        parcelaNombre: 'Todos los Cuarteles',
        asesorNombre: defaultAsesor,
        responsable: defaultAsesor,
        productosSugeridos: tpl.productos,
        dosisSugerencia: tpl.dosis,
        prioridad: 'Alta',
        estado: 'Pendiente',
        observaciones: tpl.obs,
      });
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Plan Anual del Asesor */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 text-[10px] font-bold uppercase tracking-wider mb-1">
            <CalendarClock className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
            Programa Anual del Asesor Agronómico
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
            Plan Anual de Aplicaciones & Ajustes por Clima
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Registra las fechas aproximadas entregadas por el asesor y <strong>muévelas con historial</strong> cuando cambien por lluvia, viento, heladas o desfase fenológico.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
          <button
            type="button"
            onClick={() => exportPlanAnualAsesorPDF(tareasHuerto, explotacion)}
            className="px-3.5 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-emerald-800 dark:text-emerald-300" />
            <span>Exportar Plan PDF ({planesAsesor.length})</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={handleOpenNew}
              className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Agregar Tratamiento al Plan</span>
            </button>
          )}
        </div>
      </div>

      {/* Ventana Climática Actual + KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className={`lg:col-span-2 p-3.5 rounded-2xl border space-y-1.5 ${evalVentana.cardClass}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-black flex items-center gap-1.5 ${evalVentana.textClass}`}>
              <Wind className="w-4 h-4" />
              Clima Actual para Pulverizar: {evalVentana.titulo}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${evalVentana.badgeClass}`}>
              {evalVentana.estado}
            </span>
          </div>
          <p className="text-[11px] text-stone-700 dark:text-stone-300">
            {evalVentana.resumen} — {evalVentana.recomendacion}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 text-center">
            <div className="text-[10px] font-bold uppercase text-stone-400">Pendientes</div>
            <div className="text-xl font-black text-amber-700 dark:text-amber-300 font-mono tabular-nums">
              {stats.pendientes}
            </div>
          </div>
          <div className="p-3 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 text-center">
            <div className="text-[10px] font-bold uppercase text-stone-400">Movidos Clima</div>
            <div className="text-xl font-black text-sky-700 dark:text-sky-300 font-mono tabular-nums">
              {stats.reprogramados}
            </div>
          </div>
          <div className="p-3 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 text-center">
            <div className="text-[10px] font-bold uppercase text-stone-400">Aplicados</div>
            <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
              {stats.completados}
            </div>
          </div>
        </div>
      </div>

      {/* Filtros y Buscador */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3.5 shadow-2xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por tratamiento, producto sugerido, etapa fenológica o motivo climático..."
            className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-700 dark:text-stone-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todos', label: `Todos (${planesAsesor.length})` },
              { id: 'pendientes', label: 'Pendientes' },
              { id: 'reprogramados', label: 'Movidos por Clima' },
              { id: 'completados', label: 'Aplicados' },
              { id: 'omitidos', label: 'Omitidos' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroEstado(f.id)}
              className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer transition-colors ${
                filtroEstado === f.id
                  ? 'bg-emerald-900 text-white'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {f.label}
            </button>
          ))}

          <select
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value as 'todos' | TratamientoTipo)}
            className="px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-[11px] dark:text-stone-100"
          >
            <option value="todos">Todos los tipos</option>
            {TRATAMIENTO_TIPOS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Lista de Tratamientos del Plan Anual */}
      {planesFiltrados.length === 0 ? (
        <div className="p-8 bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 text-center space-y-3">
          <CalendarClock className="w-9 h-9 text-emerald-700 dark:text-emerald-400 mx-auto" />
          <div className="text-sm font-bold text-stone-800 dark:text-stone-200">
            {planesAsesor.length === 0
              ? 'Aún no has cargado el Plan Anual del Asesor'
              : 'No hay tratamientos que coincidan con el filtro'}
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-lg mx-auto">
            Agrega las fechas aproximadas enviadas por tu asesor agronómico (o carga una plantilla base de temporada para Kiwis) y ajusta las fechas fácilmente según el clima.
          </p>
          {canEdit && planesAsesor.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCargarProgramaBaseKiwi}
                className="px-3.5 py-2 bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/60 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Cargar Plantilla Anual Base Kiwi (7 etapas)</span>
              </button>
              <button
                type="button"
                onClick={handleOpenNew}
                className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar Tratamiento Manual</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {planesFiltrados.map((plan) => {
            const fechaOrig = plan.fechaOriginalAproximada || plan.fechaLimite;
            const diffDias = diffDaysBetween(fechaOrig, plan.fechaLimite);
            const fueMovido = diffDias !== 0;
            const isCompletado = plan.estado === 'Completada';
            const historial = plan.historialFechas || [];

            return (
              <div
                key={plan.id}
                className={`bg-white dark:bg-stone-900 rounded-2xl border p-4 shadow-2xs space-y-3 transition-all ${
                  plan.omitido
                    ? 'border-stone-200 dark:border-stone-800 opacity-65'
                    : isCompletado
                    ? 'border-emerald-200 dark:border-emerald-800/80'
                    : fueMovido
                    ? 'border-sky-300 dark:border-sky-800 ring-1 ring-sky-200/70 dark:ring-sky-900/60'
                    : 'border-stone-200 dark:border-stone-800'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  {/* Bloque izquierdo: Fechas + Contenido */}
                  <div className="flex flex-col sm:flex-row gap-3.5 flex-1 min-w-0">
                    {/* Caja de Fecha Vigente vs Original */}
                    <div
                      className={`sm:w-44 shrink-0 p-3 rounded-xl border ${
                        fueMovido
                          ? 'bg-sky-50/70 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800'
                          : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800'
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase text-stone-400">
                        {fueMovido ? 'Fecha Reprogramada' : 'Fecha Aprox. Asesor'}
                      </div>
                      <div className="text-base font-black font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
                        {plan.fechaLimite}
                      </div>

                      {fueMovido && (
                        <div className="mt-1 space-y-0.5 text-[10px]">
                          <div className="text-stone-500 dark:text-stone-400 line-through font-mono">
                            Orig. Asesor: {fechaOrig}
                          </div>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/60 text-sky-900 dark:text-sky-200 font-bold">
                            <CloudRain className="w-3 h-3" />
                            Movido {diffDias > 0 ? `+${diffDias}` : diffDias} día(s)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Detalles del Tratamiento */}
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200">
                          {plan.tratamientoTipo || plan.categoria}
                        </span>
                        {plan.etapaFenologicaObjetivo && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                            {plan.etapaFenologicaObjetivo}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                          {plan.parcelaNombre || 'Todos los Cuarteles'}
                        </span>
                        {plan.ordenCodigoRef && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-mono">
                            Orden {plan.ordenCodigoRef}
                          </span>
                        )}
                        {plan.omitido && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 uppercase">
                            Omitido
                          </span>
                        )}
                      </div>

                      <h3
                        className={`font-black text-sm text-stone-900 dark:text-stone-100 ${
                          isCompletado || plan.omitido ? 'line-through text-stone-500 dark:text-stone-400' : ''
                        }`}
                      >
                        {plan.titulo}
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-stone-600 dark:text-stone-400">
                        {plan.productosSugeridos && (
                          <div>
                            <strong className="text-stone-800 dark:text-stone-200">Producto(s) sugeridos:</strong>{' '}
                            {plan.productosSugeridos}
                          </div>
                        )}
                        {plan.dosisSugerencia && (
                          <div>
                            <strong className="text-stone-800 dark:text-stone-200">Dosis ref.:</strong>{' '}
                            {plan.dosisSugerencia}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 dark:text-stone-400">
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                          Asesor: <strong className="text-stone-800 dark:text-stone-200">{plan.asesorNombre || plan.responsable}</strong>
                        </span>
                        {plan.motivoReprogramacion && (
                          <span className="text-sky-800 dark:text-sky-300 font-semibold">
                            Motivo cambio: {plan.motivoReprogramacion}
                          </span>
                        )}
                        {plan.observaciones && <span className="italic">"{plan.observaciones}"</span>}
                      </div>

                      {historial.length > 0 && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistoryId((prev) => (prev === plan.id ? null : plan.id))
                            }
                            className="text-[10px] font-bold text-sky-800 dark:text-sky-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            <span>
                              {expandedHistoryId === plan.id
                                ? 'Ocultar historial de movimientos'
                                : `Ver historial de movimientos (${historial.length})`}
                            </span>
                          </button>

                          {expandedHistoryId === plan.id && (
                            <div className="mt-1.5 p-2 bg-stone-50 dark:bg-stone-800/70 rounded-lg border border-stone-200 dark:border-stone-800 space-y-1 text-[10px]">
                              {historial.map((h, i) => (
                                <div key={i} className="flex flex-wrap items-center gap-2 text-stone-600 dark:text-stone-300">
                                  <span className="font-mono font-bold">
                                    {h.fechaAnterior} → {h.fechaNueva}
                                  </span>
                                  <span>· {h.motivo}</span>
                                  <span className="text-stone-400">({h.fechaCambio})</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canEdit && !plan.omitido && (
                      <button
                        type="button"
                        onClick={() => handleOpenReschedule(plan)}
                        className="px-2.5 py-1.5 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-900 dark:text-sky-200 border border-sky-300 dark:border-sky-700 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Mover o reprogramar fecha por condiciones climáticas"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>Mover Fecha</span>
                      </button>
                    )}

                    {canEdit && onGenerarOrdenDesdePlan && !plan.omitido && (
                      <button
                        type="button"
                        onClick={() => onGenerarOrdenDesdePlan(plan)}
                        className="px-2.5 py-1.5 bg-purple-900 hover:bg-purple-800 text-white rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Abrir emisión de receta para nebulizador con estos datos"
                      >
                        <FlaskConical className="w-3.5 h-3.5" />
                        <span>Emitir Orden</span>
                      </button>
                    )}

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextEstado: Record<TareaAgronomica['estado'], TareaAgronomica['estado']> = {
                            Pendiente: 'En curso',
                            'En curso': 'Completada',
                            Completada: 'Pendiente',
                          };
                          onUpdateTarea({
                            ...plan,
                            omitido: false,
                            estado: nextEstado[plan.estado],
                          });
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                          isCompletado
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                            : plan.estado === 'En curso'
                            ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                        }`}
                        title="Clic para cambiar estado"
                      >
                        {isCompletado ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{plan.estado}</span>
                      </button>
                    )}

                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTarea({
                              ...plan,
                              omitido: !plan.omitido,
                            })
                          }
                          className="p-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 cursor-pointer"
                          title={plan.omitido ? 'Reactivar tratamiento' : 'Marcar como omitido esta temporada'}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEdit(plan)}
                          className="p-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 cursor-pointer"
                          title="Editar tratamiento"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {deleteConfirmId === plan.id ? (
                          <div className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/50 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTarea(plan.id);
                                setDeleteConfirmId(null);
                              }}
                              className="text-[10px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                            >
                              Sí
                            </button>
                            <span className="text-stone-300">/</span>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="text-[10px] text-stone-500 cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(plan.id)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-400 cursor-pointer"
                            title="Eliminar del plan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== MODAL: MOVER / REPROGRAMAR FECHA POR CLIMA ==================== */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-md border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-sky-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-sky-300" />
                Mover Fecha del Plan (Ajuste Climático)
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="text-sky-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReschedule} className="p-5 space-y-3.5 text-xs">
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-1">
                <div className="font-bold text-stone-900 dark:text-stone-100">
                  {rescheduleTarget.titulo}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                  Fecha Orig. Asesor: {rescheduleTarget.fechaOriginalAproximada || rescheduleTarget.fechaLimite} · Fecha actual: {rescheduleTarget.fechaLimite}
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                  Desplazamiento rápido desde fecha actual:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[-3, -1, 1, 2, 3, 5, 7, 10, 14].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setNewFechaInput(shiftIsoDate(rescheduleTarget.fechaLimite, d))}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-900 dark:text-sky-200 border border-sky-200 dark:border-sky-800 font-mono font-bold text-[11px] cursor-pointer"
                    >
                      {d > 0 ? `+${d}d` : `${d}d`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                  Nueva Fecha Programada:
                </label>
                <input
                  type="date"
                  value={newFechaInput}
                  onChange={(e) => setNewFechaInput(e.target.value)}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Motivo Climático o Técnico del Cambio:
                </label>
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {MOTIVOS_CLIMA_PRESET.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMotivoInput(preset)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                        motivoInput === preset
                          ? 'bg-sky-900 text-white border-sky-900'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={motivoInput}
                  onChange={(e) => setMotivoInput(e.target.value)}
                  placeholder="Describe el motivo (ej. Lluvia prevista 18 mm)"
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-sky-900 hover:bg-sky-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Guardar Nueva Fecha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CREAR / EDITAR TRATAMIENTO PLAN ANUAL ==================== */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-emerald-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-emerald-300" />
                {editingPlanId ? 'Editar Tratamiento del Plan Anual' : 'Agregar Tratamiento del Plan Anual'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="p-5 space-y-3.5 text-xs max-h-[85vh] overflow-y-auto">
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Tratamiento / Objetivo del Asesor:
                </label>
                <input
                  type="text"
                  value={formTitulo}
                  onChange={(e) => setFormTitulo(e.target.value)}
                  placeholder="Ej. Aplicación Cobre pre-brotación Psa"
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Tipo de Tratamiento:
                  </label>
                  <select
                    value={formTipo}
                    onChange={(e) => setFormTipo(e.target.value as TratamientoTipo)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  >
                    {TRATAMIENTO_TIPOS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Etapa Fenológica Referencia:
                  </label>
                  <input
                    type="text"
                    value={formEtapa}
                    onChange={(e) => setFormEtapa(e.target.value)}
                    placeholder="Ej. Yema hinchada / Plena flor"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Fecha Aproximada Original (Asesor):
                  </label>
                  <input
                    type="date"
                    value={formFechaOriginal}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormFechaOriginal(val);
                      if (!editingPlanId) setFormFechaActual(val);
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Fecha Vigente Programada:
                  </label>
                  <input
                    type="date"
                    value={formFechaActual}
                    onChange={(e) => setFormFechaActual(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Cuartel / Sector Destino:
                  </label>
                  <select
                    value={formParcelaId}
                    onChange={(e) => setFormParcelaId(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    <option value="">Todos los Cuarteles</option>
                    {parcelas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} ({p.superficieHa} ha)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Nombre del Asesor:
                  </label>
                  <input
                    type="text"
                    value={formAsesor}
                    onChange={(e) => setFormAsesor(e.target.value)}
                    placeholder="Ing. Agrónomo Asesor"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Producto(s) Sugerido(s) por Asesor:
                  </label>
                  <input
                    type="text"
                    value={formProductos}
                    onChange={(e) => setFormProductos(e.target.value)}
                    placeholder="Ej. Cuprocol 70% SC + Adherente"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Dosis / Mojamiento Referencia:
                  </label>
                  <input
                    type="text"
                    value={formDosis}
                    onChange={(e) => setFormDosis(e.target.value)}
                    placeholder="Ej. 2.5 L/ha · 1.000 L agua/ha"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Prioridad:
                  </label>
                  <select
                    value={formPrioridad}
                    onChange={(e) => setFormPrioridad(e.target.value as TareaAgronomica['prioridad'])}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    <option value="Alta">Alta</option>
                    <option value="Media">Media</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Indicaciones Técnicas / Criterio Climático:
                  </label>
                  <input
                    type="text"
                    value={formObservaciones}
                    onChange={(e) => setFormObservaciones(e.target.value)}
                    placeholder="Ej. Aplicar sin viento y sin pronóstico de lluvia 24h"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  {editingPlanId ? 'Guardar Cambios' : 'Agregar al Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
