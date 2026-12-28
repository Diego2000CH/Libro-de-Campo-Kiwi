import React, { useMemo, useState } from 'react';
import {
  InsumoInventario,
  RegistroEnvaseLimpio,
  ZonaBodegaFitosanitaria,
} from '../types/campo';
import {
  Recycle,
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  Download,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Package,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import {
  DEFAULT_DESTINO_NOMBRE,
  DEFAULT_ZONA_DESTINO,
  TIPOS_ENVASE_OPCIONES,
  TODAS_ZONAS_ENVASES,
  UNIDADES_CAPACIDAD_ENVASE,
  UnidadCapacidadEnvase,
  ZONAS_BODEGA_FITOSANITARIA,
  ZONAS_EXTERNAS_ENVASES,
  buildCentroAcopioSyncText,
  calcTotalCapacidadLabel,
  exportTripleLavadoCsv,
  formatCapacidadUnidad,
  getDestinoDisplayLabel,
  getZonaConfig,
  parseCapacidadUnidad,
  resolveEstadoEnvase,
  resolveZonaEnvase,
} from '../utils/tripleLavado';

interface TripleLavadoViewProps {
  registrosEnvases: RegistroEnvaseLimpio[];
  inventario: InsumoInventario[];
  onAddEnvase: (registro: RegistroEnvaseLimpio) => void;
  onUpdateEnvase: (registro: RegistroEnvaseLimpio) => void;
  onDeleteEnvase: (id: string) => void;
  fundoNombre?: string;
  activeUserName?: string;
  canEdit?: boolean;
}

interface EnvaseFormState {
  fecha: string;
  insumoId: string;
  productoNombre: string;
  tipoEnvase: string;
  cantidadEnvases: number;
  capacidadValor: string;
  capacidadUnidadTipo: UnidadCapacidadEnvase;
  tripleLavadoRealizado: boolean;
  perforadoInutilizado: boolean;
  zonaBodegaDestino: ZonaBodegaFitosanitaria;
  destinoBodegaNombre: string;
  ubicacionDetalle: string;
  estadoEnvase: 'en_bodega' | 'entregado_acopio';
  fechaEntregaAcopio: string;
  centroAcopioExterno: string;
  numeroComprobante: string;
  responsable: string;
  observaciones: string;
}

const todayISO = () => new Date().toISOString().split('T')[0];

function createEmptyForm(activeUserName?: string, defaultZona?: ZonaBodegaFitosanitaria): EnvaseFormState {
  const zona = defaultZona || DEFAULT_ZONA_DESTINO;
  const esAcopio = zona === 'campo_limpio';
  return {
    fecha: todayISO(),
    insumoId: '',
    productoNombre: '',
    tipoEnvase: 'Bidón plástico',
    cantidadEnvases: 1,
    capacidadValor: '',
    capacidadUnidadTipo: 'L',
    tripleLavadoRealizado: true,
    perforadoInutilizado: true,
    zonaBodegaDestino: zona,
    destinoBodegaNombre: esAcopio ? 'Campo Limpio - Centro de Acopio Comunal' : getZonaConfig(zona).label,
    ubicacionDetalle: '',
    estadoEnvase: esAcopio ? 'entregado_acopio' : 'en_bodega',
    fechaEntregaAcopio: todayISO(),
    centroAcopioExterno: 'Campo Limpio - Centro de Acopio Comunal',
    numeroComprobante: '',
    responsable: activeUserName || '',
    observaciones: '',
  };
}

function formFromRegistro(r: RegistroEnvaseLimpio, activeUserName?: string): EnvaseFormState {
  const zona = resolveZonaEnvase(r);
  const estado = resolveEstadoEnvase(r);
  const label = getDestinoDisplayLabel(r);
  const parsedCap = parseCapacidadUnidad(r.capacidadUnidad);
  return {
    fecha: r.fecha || todayISO(),
    insumoId: r.insumoId || '',
    productoNombre: r.productoNombre || '',
    tipoEnvase: r.tipoEnvase || 'Bidón plástico',
    cantidadEnvases: Number(r.cantidadEnvases) || 1,
    capacidadValor: parsedCap.valor,
    capacidadUnidadTipo: parsedCap.unidad,
    tripleLavadoRealizado: Boolean(r.tripleLavadoRealizado),
    perforadoInutilizado: Boolean(r.perforadoInutilizado),
    zonaBodegaDestino: zona,
    destinoBodegaNombre: label || DEFAULT_DESTINO_NOMBRE,
    ubicacionDetalle: r.ubicacionDetalle || '',
    estadoEnvase: estado,
    fechaEntregaAcopio: r.fechaEntregaAcopio || r.fecha || todayISO(),
    centroAcopioExterno:
      estado === 'entregado_acopio' || zona === 'campo_limpio'
        ? r.centroAcopioDestino || label || 'Campo Limpio - Centro de Acopio Comunal'
        : 'Campo Limpio - Centro de Acopio Comunal',
    numeroComprobante: r.numeroComprobante || '',
    responsable: r.responsable || activeUserName || '',
    observaciones: r.observaciones || '',
  };
}

export const TripleLavadoView: React.FC<TripleLavadoViewProps> = ({
  registrosEnvases,
  inventario,
  onAddEnvase,
  onUpdateEnvase,
  onDeleteEnvase,
  fundoNombre = 'Fundo La Cabaña',
  activeUserName = '',
  canEdit = true,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroZona, setFiltroZona] = useState<'todas' | ZonaBodegaFitosanitaria>('todas');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'en_bodega' | 'entregado_acopio'>('todos');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EnvaseFormState>(() => createEmptyForm(activeUserName));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Productos de la bodega fitosanitaria / fertilizantes para seleccionar rápido el envase origen
  const productosBodega = useMemo(() => {
    return [...inventario]
      .filter((i) => i.categoriaBodega !== 'material_riego')
      .sort((a, b) => a.nombreComercial.localeCompare(b.nombreComercial, 'es'));
  }, [inventario]);

  // Resumen por cada sector de la Bodega Fitosanitaria + Campo Limpio
  const stats = useMemo(() => {
    const porZona: Record<ZonaBodegaFitosanitaria, { registros: number; envases: number }> = {
      bodega_fertilizantes: { registros: 0, envases: 0 },
      bodega_fitosanitaria: { registros: 0, envases: 0 },
      vestidor: { registros: 0, envases: 0 },
      bombas_espalda: { registros: 0, envases: 0 },
      espacio_triple_lavado: { registros: 0, envases: 0 },
      campo_limpio: { registros: 0, envases: 0 },
      otro: { registros: 0, envases: 0 },
    };

    let totalEnvases = 0;
    let enBodegaEnvases = 0;
    let entregadosEnvases = 0;
    let lavadosEnvases = 0;
    let perforadosEnvases = 0;

    for (const r of registrosEnvases) {
      const cant = Math.max(0, Number(r.cantidadEnvases) || 0);
      const zona = resolveZonaEnvase(r);
      const estado = resolveEstadoEnvase(r);

      porZona[zona].registros += 1;
      porZona[zona].envases += cant;

      totalEnvases += cant;
      if (estado === 'entregado_acopio') entregadosEnvases += cant;
      else enBodegaEnvases += cant;

      if (r.tripleLavadoRealizado) lavadosEnvases += cant;
      if (r.perforadoInutilizado) perforadosEnvases += cant;
    }

    const pctProtocolo =
      totalEnvases > 0
        ? Math.round((Math.min(lavadosEnvases, perforadosEnvases) / totalEnvases) * 100)
        : 0;

    return {
      porZona,
      totalEnvases,
      enBodegaEnvases,
      entregadosEnvases,
      lavadosEnvases,
      perforadosEnvases,
      pctProtocolo,
    };
  }, [registrosEnvases]);

  const filteredRegistros = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...registrosEnvases]
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
      .filter((r) => {
        const zona = resolveZonaEnvase(r);
        const estado = resolveEstadoEnvase(r);
        if (filtroZona !== 'todas' && zona !== filtroZona) return false;
        if (filtroEstado !== 'todos' && estado !== filtroEstado) return false;
        if (!q) return true;
        const destinoLabel = getDestinoDisplayLabel(r).toLowerCase();
        const zonaLabel = getZonaConfig(zona).label.toLowerCase();
        return (
          (r.productoNombre || '').toLowerCase().includes(q) ||
          (r.tipoEnvase || '').toLowerCase().includes(q) ||
          destinoLabel.includes(q) ||
          zonaLabel.includes(q) ||
          (r.ubicacionDetalle || '').toLowerCase().includes(q) ||
          (r.centroAcopioDestino || '').toLowerCase().includes(q) ||
          (r.numeroComprobante || '').toLowerCase().includes(q) ||
          (r.responsable || '').toLowerCase().includes(q) ||
          (r.observaciones || '').toLowerCase().includes(q)
        );
      });
  }, [registrosEnvases, searchTerm, filtroZona, filtroEstado]);

  const openNewModal = (zonaSugerida?: ZonaBodegaFitosanitaria) => {
    setEditingId(null);
    setForm(createEmptyForm(activeUserName, zonaSugerida || DEFAULT_ZONA_DESTINO));
    setIsModalOpen(true);
  };

  const openEditModal = (r: RegistroEnvaseLimpio) => {
    setEditingId(r.id);
    setForm(formFromRegistro(r, activeUserName));
    setIsModalOpen(true);
  };

  const handleSelectZonaInForm = (zona: ZonaBodegaFitosanitaria) => {
    const cfg = getZonaConfig(zona);
    setForm((prev) => {
      const esAcopio = zona === 'campo_limpio';
      const eraNombreDefault =
        TODAS_ZONAS_ENVASES.some(
          (z) => z.label.toLowerCase() === prev.destinoBodegaNombre.trim().toLowerCase()
        ) || prev.destinoBodegaNombre.trim() === '';
      return {
        ...prev,
        zonaBodegaDestino: zona,
        destinoBodegaNombre:
          zona === 'otro'
            ? eraNombreDefault
              ? ''
              : prev.destinoBodegaNombre
            : esAcopio
            ? 'Campo Limpio - Centro de Acopio Comunal'
            : cfg.label,
        estadoEnvase: esAcopio ? 'entregado_acopio' : 'en_bodega',
      };
    });
  };

  const handleSelectProductoBodega = (insumoId: string) => {
    if (!insumoId) {
      setForm((prev) => ({ ...prev, insumoId: '' }));
      return;
    }
    const found = productosBodega.find((p) => p.id === insumoId);
    if (!found) return;
    const unidadTipoSugerida: UnidadCapacidadEnvase =
      found.unidad === 'Kg' || found.unidad === 'kg'
        ? 'Kg'
        : found.unidad === 'gramos'
        ? 'g'
        : found.unidad === 'cc'
        ? 'cc'
        : found.unidad === 'ml'
        ? 'ml'
        : 'L';
    setForm((prev) => ({
      ...prev,
      insumoId: found.id,
      productoNombre: found.nombreComercial,
      // Solo sugiere la unidad; el usuario especifica libremente el número exacto de capacidad
      capacidadUnidadTipo: prev.capacidadValor.trim() ? prev.capacidadUnidadTipo : unidadTipoSugerida,
      zonaBodegaDestino: prev.zonaBodegaDestino,
      destinoBodegaNombre: prev.destinoBodegaNombre,
    }));
  };

  const handleQuickMoveZona = (r: RegistroEnvaseLimpio, nextZona: ZonaBodegaFitosanitaria) => {
    if (!canEdit) return;
    const cfg = getZonaConfig(nextZona);
    const nextEstado: 'en_bodega' | 'entregado_acopio' =
      nextZona === 'campo_limpio' ? 'entregado_acopio' : 'en_bodega';
    const nextNombre =
      nextZona === 'campo_limpio' ? 'Campo Limpio - Centro de Acopio Comunal' : cfg.label;
    const updated: RegistroEnvaseLimpio = {
      ...r,
      zonaBodegaDestino: nextZona,
      destinoBodegaNombre: nextNombre,
      estadoEnvase: nextEstado,
      fechaEntregaAcopio:
        nextEstado === 'entregado_acopio' ? r.fechaEntregaAcopio || todayISO() : r.fechaEntregaAcopio,
      centroAcopioDestino: buildCentroAcopioSyncText({
        zona: nextZona,
        destinoNombre: nextNombre,
        ubicacionDetalle: nextZona === 'campo_limpio' ? '' : r.ubicacionDetalle,
        estadoEnvase: nextEstado,
        centroAcopioExterno:
          nextEstado === 'entregado_acopio' ? 'Campo Limpio - Centro de Acopio Comunal' : undefined,
      }),
    };
    onUpdateEnvase(updated);
    showNotice(`Destino actualizado a ${cfg.label}.`);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.productoNombre.trim()) return;

    const zonaCfg = getZonaConfig(form.zonaBodegaDestino);
    const destinoNombreFinal =
      form.destinoBodegaNombre.trim() || zonaCfg.label || DEFAULT_DESTINO_NOMBRE;
    const estadoFinal: 'en_bodega' | 'entregado_acopio' =
      form.zonaBodegaDestino === 'campo_limpio' ? 'entregado_acopio' : form.estadoEnvase;

    const capacidadFormateada = formatCapacidadUnidad(form.capacidadValor, form.capacidadUnidadTipo);
    if (!capacidadFormateada) return;

    const payload: RegistroEnvaseLimpio = {
      id: editingId || `env-${Date.now()}`,
      fecha: form.fecha || todayISO(),
      insumoId: form.insumoId || undefined,
      productoNombre: form.productoNombre.trim(),
      tipoEnvase: form.tipoEnvase.trim() || undefined,
      cantidadEnvases: Math.max(1, Number(form.cantidadEnvases) || 1),
      capacidadUnidad: capacidadFormateada,
      tripleLavadoRealizado: form.tripleLavadoRealizado,
      perforadoInutilizado: form.perforadoInutilizado,
      zonaBodegaDestino: form.zonaBodegaDestino,
      destinoBodegaNombre: destinoNombreFinal,
      ubicacionDetalle: form.ubicacionDetalle.trim() || undefined,
      estadoEnvase: estadoFinal,
      fechaEntregaAcopio:
        estadoFinal === 'entregado_acopio' ? form.fechaEntregaAcopio || form.fecha : undefined,
      centroAcopioDestino: buildCentroAcopioSyncText({
        zona: form.zonaBodegaDestino,
        destinoNombre: destinoNombreFinal,
        ubicacionDetalle: form.ubicacionDetalle,
        estadoEnvase: estadoFinal,
        centroAcopioExterno: form.centroAcopioExterno,
      }),
      numeroComprobante: form.numeroComprobante.trim() || undefined,
      responsable: form.responsable.trim() || activeUserName || 'Responsable de Bodega',
      observaciones: form.observaciones.trim() || undefined,
    };

    if (editingId) {
      onUpdateEnvase(payload);
      showNotice('Registro de triple lavado actualizado.');
    } else {
      onAddEnvase(payload);
      showNotice(`Envase registrado en ${destinoNombreFinal}.`);
    }

    setIsModalOpen(false);
    setEditingId(null);
  };

  const hasActiveFilters =
    searchTerm.trim() !== '' || filtroZona !== 'todas' || filtroEstado !== 'todos';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
            <Recycle className="w-4 h-4" />
            <span>Bodegas &amp; Equipos</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100">
            Triple Lavado &amp; Destino de Envases
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
            Registra cada envase lavado, el producto al que se destinó y en qué sector de la bodega fitosanitaria queda guardado. Por defecto va a <strong className="text-stone-800 dark:text-stone-200">Bodega Fitosanitaria</strong> y puedes editar su destino en cualquier momento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={registrosEnvases.length === 0}
            onClick={() => exportTripleLavadoCsv(filteredRegistros, fundoNombre)}
            className="min-h-[40px] px-3.5 py-2 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-50 text-stone-700 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => openNewModal()}
              className="min-h-[40px] px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Envase</span>
            </button>
          )}
        </div>
      </div>

      {/* Aviso transitorio */}
      {notice && (
        <div className="px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPIs sobrios */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
            Total envases
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
              {stats.totalEnvases}
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              en {registrosEnvases.length} reg.
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
            En bodega interna
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-emerald-800 dark:text-emerald-400">
              {stats.enBodegaEnvases}
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              5 sectores
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
            Entregados a acopio
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-indigo-800 dark:text-indigo-400">
              {stats.entregadosEnvases}
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Campo Limpio
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
            Lavado + Perforado
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100">
              {stats.pctProtocolo}%
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              protocolo OK
            </span>
          </div>
        </div>
      </div>

      {/* Distribución física real de la Bodega Fitosanitaria */}
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Distribución de la Bodega Fitosanitaria</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Orden físico de los sectores. Haz clic en un sector para filtrar sus envases o ver el total almacenado.
            </p>
          </div>
          {filtroZona !== 'todas' && (
            <button
              type="button"
              onClick={() => setFiltroZona('todas')}
              className="text-xs font-semibold text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer self-start sm:self-auto"
            >
              Ver todos los sectores
            </button>
          )}
        </div>

        {/* 5 sectores secuenciales */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {ZONAS_BODEGA_FITOSANITARIA.map((zona, idx) => {
            const zStats = stats.porZona[zona.id];
            const isSelected = filtroZona === zona.id;
            return (
              <div key={zona.id} className="relative flex items-stretch gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setFiltroZona((prev) => (prev === zona.id ? 'todas' : zona.id))
                  }
                  className={`flex-1 text-left rounded-xl p-3.5 border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'bg-emerald-950 text-white border-emerald-900 shadow-sm'
                      : `${zona.accentBg} ${zona.accentBorder} hover:border-emerald-500/70 dark:hover:border-emerald-500/60`
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[10px] font-mono font-bold uppercase tracking-wider ${
                          isSelected ? 'text-emerald-300' : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        Sector {zona.orden}
                      </span>
                      {zona.defaultParaNuevo && (
                        <span
                          className={`text-[10px] font-semibold ${
                            isSelected ? 'text-emerald-200' : 'text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          Default
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs font-bold leading-snug ${
                        isSelected ? 'text-white' : zona.accentText
                      }`}
                    >
                      {zona.label}
                    </div>
                    <p
                      className={`text-[11px] leading-snug ${
                        isSelected ? 'text-emerald-100/80' : 'text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      {zona.descripcion}
                    </p>
                  </div>

                  <div className="flex items-baseline justify-between pt-2 border-t border-black/10 dark:border-white/10">
                    <span
                      className={`text-lg font-extrabold font-mono tabular-nums leading-none ${
                        isSelected ? 'text-white' : 'text-stone-900 dark:text-stone-100'
                      }`}
                    >
                      {zStats.envases}
                    </span>
                    <span
                      className={`text-[10px] ${
                        isSelected ? 'text-emerald-200' : 'text-stone-500 dark:text-stone-400'
                      }`}
                    >
                      {zStats.envases === 1 ? 'envase' : 'envases'}
                    </span>
                  </div>
                </button>
                {idx < ZONAS_BODEGA_FITOSANITARIA.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center text-stone-300 dark:text-stone-600 -mr-1.5 z-10 pointer-events-none">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Fila compacta para destinos externos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {ZONAS_EXTERNAS_ENVASES.map((zona) => {
            const zStats = stats.porZona[zona.id];
            const isSelected = filtroZona === zona.id;
            return (
              <button
                key={zona.id}
                type="button"
                onClick={() =>
                  setFiltroZona((prev) => (prev === zona.id ? 'todas' : zona.id))
                }
                className={`text-left rounded-xl px-3.5 py-2.5 border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-emerald-950 text-white border-emerald-900'
                    : `${zona.accentBg} ${zona.accentBorder} hover:border-emerald-500/70`
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-xs font-bold truncate ${
                      isSelected ? 'text-white' : zona.accentText
                    }`}
                  >
                    {zona.label}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isSelected ? 'text-emerald-100/80' : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {zona.descripcion}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-base font-extrabold font-mono tabular-nums leading-none ${
                      isSelected ? 'text-white' : 'text-stone-900 dark:text-stone-100'
                    }`}
                  >
                    {zStats.envases}
                  </div>
                  <div
                    className={`text-[10px] ${
                      isSelected ? 'text-emerald-200' : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    envases
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tabla / Lista de Registros */}
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden">
        {/* Filtros */}
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar producto, envase, destino o comprobante..."
              className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={filtroEstado}
              onChange={(e) =>
                setFiltroEstado(e.target.value as 'todos' | 'en_bodega' | 'entregado_acopio')
              }
              aria-label="Filtrar por estado"
              className="min-h-[38px] px-3 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-100 font-medium cursor-pointer"
            >
              <option value="todos">Todos los estados</option>
              <option value="en_bodega">En bodega interna</option>
              <option value="entregado_acopio">Entregado a acopio</option>
            </select>

            <select
              value={filtroZona}
              onChange={(e) =>
                setFiltroZona(e.target.value as 'todas' | ZonaBodegaFitosanitaria)
              }
              aria-label="Filtrar por sector"
              className="min-h-[38px] px-3 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-100 font-medium cursor-pointer"
            >
              <option value="todas">Todos los sectores</option>
              {ZONAS_BODEGA_FITOSANITARIA.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.orden}. {z.label}
                </option>
              ))}
              {ZONAS_EXTERNAS_ENVASES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setFiltroZona('todas');
                  setFiltroEstado('todos');
                }}
                className="min-h-[38px] px-3 py-1.5 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        </div>

        {filteredRegistros.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Package className="w-8 h-8 text-stone-300 dark:text-stone-600 mx-auto" />
            <div className="text-sm font-bold text-stone-700 dark:text-stone-200">
              {registrosEnvases.length === 0
                ? 'Aún no hay envases de triple lavado registrados'
                : 'No hay registros que coincidan con los filtros'}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
              {registrosEnvases.length === 0
                ? 'Registra el envase utilizado, verifica el triple lavado y elige su sector en la bodega fitosanitaria.'
                : 'Prueba limpiando la búsqueda o seleccionando otro sector.'}
            </p>
            {canEdit && registrosEnvases.length === 0 && (
              <button
                type="button"
                onClick={() => openNewModal()}
                className="mt-1 px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar primer envase</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Tabla Desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400 font-bold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Envase / Producto</th>
                    <th className="px-4 py-3">Cant. &amp; Cap.</th>
                    <th className="px-4 py-3">Protocolo</th>
                    <th className="px-4 py-3">Destino (Editable)</th>
                    <th className="px-4 py-3">Responsable</th>
                    {canEdit && <th className="px-4 py-3 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {filteredRegistros.map((r) => {
                    const zona = resolveZonaEnvase(r);
                    const zonaCfg = getZonaConfig(zona);
                    const estado = resolveEstadoEnvase(r);
                    const destinoLabel = getDestinoDisplayLabel(r);
                    const isConfirmingDelete = confirmDeleteId === r.id;

                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-stone-50/80 dark:hover:bg-stone-800/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono tabular-nums text-stone-700 dark:text-stone-300 whitespace-nowrap align-top">
                          {r.fecha}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="font-bold text-stone-900 dark:text-stone-100">
                            {r.productoNombre}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400">
                            {r.tipoEnvase || 'Envase agroquímico'}
                            {r.observaciones ? ` · ${r.observaciones}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-stone-800 dark:text-stone-200 whitespace-nowrap align-top">
                          <span className="font-bold">{r.cantidadEnvases}</span> u · {r.capacidadUnidad}
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <div className="space-y-0.5 text-[11px] font-semibold">
                            <div
                              className={`flex items-center gap-1 ${
                                r.tripleLavadoRealizado
                                  ? 'text-emerald-800 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {r.tripleLavadoRealizado ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{r.tripleLavadoRealizado ? '3x Lavado OK' : 'Sin 3x lavado'}</span>
                            </div>
                            <div
                              className={
                                r.perforadoInutilizado
                                  ? 'text-stone-600 dark:text-stone-300 pl-4.5'
                                  : 'text-amber-700 dark:text-amber-400 pl-4.5'
                              }
                            >
                              {r.perforadoInutilizado ? 'Perforado' : 'Sin perforar'}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[230px]">
                          {canEdit ? (
                            <select
                              value={zona}
                              onChange={(e) =>
                                handleQuickMoveZona(r, e.target.value as ZonaBodegaFitosanitaria)
                              }
                              aria-label={`Cambiar destino de ${r.productoNombre}`}
                              className={`w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${zonaCfg.accentBg} ${zonaCfg.accentBorder} ${zonaCfg.accentText}`}
                            >
                              <optgroup label="Bodega Fitosanitaria (Interno)">
                                {ZONAS_BODEGA_FITOSANITARIA.map((z) => (
                                  <option key={z.id} value={z.id}>
                                    {z.orden}. {z.label}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label="Externo / Personalizado">
                                {ZONAS_EXTERNAS_ENVASES.map((z) => (
                                  <option key={z.id} value={z.id}>
                                    {z.label}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          ) : (
                            <div className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${zonaCfg.dotColor}`} />
                              <span>{destinoLabel}</span>
                            </div>
                          )}

                          <div className="mt-1 text-[11px] text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-2">
                            {zona === 'otro' && destinoLabel && <span>{destinoLabel}</span>}
                            {r.ubicacionDetalle && <span>{r.ubicacionDetalle}</span>}
                            {estado === 'entregado_acopio' && (
                              <span className="text-indigo-700 dark:text-indigo-400 font-semibold">
                                Entregado
                                {r.fechaEntregaAcopio ? ` (${r.fechaEntregaAcopio})` : ''}
                              </span>
                            )}
                            {r.numeroComprobante && (
                              <span className="font-mono">Comp: {r.numeroComprobante}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-stone-600 dark:text-stone-400 align-top whitespace-nowrap">
                          {r.responsable}
                        </td>
                        {canEdit && (
                          <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                            {isConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteEnvase(r.id);
                                    setConfirmDeleteId(null);
                                    showNotice('Registro eliminado.');
                                  }}
                                  className="px-2 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded-md text-[11px] font-bold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 border border-stone-300 dark:border-stone-700 rounded-md text-[11px] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(r)}
                                  title="Editar registro y destino"
                                  aria-label={`Editar ${r.productoNombre}`}
                                  className="p-1.5 text-stone-500 hover:text-emerald-800 dark:hover:text-emerald-400 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg cursor-pointer transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(r.id)}
                                  title="Eliminar registro"
                                  aria-label={`Eliminar ${r.productoNombre}`}
                                  className="p-1.5 text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tarjetas Móvil */}
            <div className="md:hidden divide-y divide-stone-100 dark:divide-stone-800">
              {filteredRegistros.map((r) => {
                const zona = resolveZonaEnvase(r);
                const zonaCfg = getZonaConfig(zona);
                const destinoLabel = getDestinoDisplayLabel(r);
                const isConfirmingDelete = confirmDeleteId === r.id;

                return (
                  <div key={r.id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-stone-900 dark:text-stone-100 text-sm truncate">
                          {r.productoNombre}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          <span className="font-mono tabular-nums">{r.fecha}</span> ·{' '}
                          <span className="font-mono font-bold text-stone-700 dark:text-stone-200">
                            {r.cantidadEnvases} u ({r.capacidadUnidad})
                          </span>
                          {r.tipoEnvase ? ` · ${r.tipoEnvase}` : ''}
                        </div>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            className="p-2 text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 rounded-lg cursor-pointer"
                            aria-label="Editar registro"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : r.id)}
                            className="p-2 text-stone-500 bg-stone-100 dark:bg-stone-800 rounded-lg cursor-pointer"
                            aria-label="Eliminar registro"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isConfirmingDelete && canEdit && (
                      <div className="flex items-center justify-between gap-2 p-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl">
                        <span className="text-[11px] font-semibold text-rose-800 dark:text-rose-200">
                          ¿Eliminar este registro?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEnvase(r.id);
                              setConfirmDeleteId(null);
                              showNotice('Registro eliminado.');
                            }}
                            className="px-2.5 py-1 bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Sí, eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-[11px] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        Destino actual
                      </label>
                      {canEdit ? (
                        <select
                          value={zona}
                          onChange={(e) =>
                            handleQuickMoveZona(r, e.target.value as ZonaBodegaFitosanitaria)
                          }
                          className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${zonaCfg.accentBg} ${zonaCfg.accentBorder} ${zonaCfg.accentText}`}
                        >
                          <optgroup label="Bodega Fitosanitaria (Interno)">
                            {ZONAS_BODEGA_FITOSANITARIA.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.orden}. {z.label}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Externo / Personalizado">
                            {ZONAS_EXTERNAS_ENVASES.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.label}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      ) : (
                        <div className="font-semibold text-stone-800 dark:text-stone-200">
                          {destinoLabel}
                        </div>
                      )}
                      {r.ubicacionDetalle && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          Detalle: {r.ubicacionDetalle}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-stone-500 dark:text-stone-400">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                        {r.tripleLavadoRealizado ? '3x Lavado OK' : 'Sin 3x lavado'}
                        {r.perforadoInutilizado ? ' · Perforado' : ' · Sin perforar'}
                      </span>
                      <span>{r.responsable}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Modal Crear / Editar Envase */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Editar registro de triple lavado' : 'Registrar envase de triple lavado'}
        >
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-2xl border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-emerald-950 text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-sm">
                  {editingId ? 'Editar Triple Lavado & Destino' : 'Registrar Envase de Triple Lavado'}
                </h3>
                <p className="text-[11px] text-emerald-200/80">
                  Por defecto se destina a Bodega Fitosanitaria. Puedes cambiar el sector cuando lo necesites.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Cerrar modal"
                className="p-1 text-emerald-200 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4 text-xs overflow-y-auto">
              {/* Producto / Envase */}
              <div className="space-y-3 p-3.5 bg-stone-50 dark:bg-stone-800/50 rounded-xl border border-stone-200 dark:border-stone-700/80">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  1. Envase al que se destinó
                </div>

                {productosBodega.length > 0 && (
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Elegir producto desde Bodega (opcional):
                    </label>
                    <select
                      value={form.insumoId}
                      onChange={(e) => handleSelectProductoBodega(e.target.value)}
                      className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 cursor-pointer"
                    >
                      <option value="">— Escribir manualmente o seleccionar de bodega —</option>
                      {productosBodega.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombreComercial}
                          {p.ingredienteActivo ? ` (${p.ingredienteActivo})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Producto / Envase *:
                    </label>
                    <input
                      type="text"
                      value={form.productoNombre}
                      onChange={(e) => setForm({ ...form, productoNombre: e.target.value })}
                      placeholder="Ej. Cobre Nordox, Herbicida, Urea foliar..."
                      className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha *:
                    </label>
                    <input
                      type="date"
                      value={form.fecha}
                      onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                      className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 font-mono"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Tipo de envase:
                    </label>
                    <select
                      value={form.tipoEnvase}
                      onChange={(e) => setForm({ ...form, tipoEnvase: e.target.value })}
                      className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 cursor-pointer"
                    >
                      {TIPOS_ENVASE_OPCIONES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Cantidad de envases *:
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={form.cantidadEnvases}
                      onChange={(e) =>
                        setForm({ ...form, cantidadEnvases: Math.max(1, parseInt(e.target.value, 10) || 1) })
                      }
                      className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono bg-white dark:bg-stone-900 dark:text-stone-100"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Capacidad unitaria *:
                    </label>
                    <div className="flex items-stretch gap-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0.01}
                        value={form.capacidadValor}
                        onChange={(e) => setForm({ ...form, capacidadValor: e.target.value })}
                        placeholder="Ej. 2.5"
                        className="flex-1 min-w-0 min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 font-mono font-bold"
                        required
                      />
                      <select
                        value={form.capacidadUnidadTipo}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            capacidadUnidadTipo: e.target.value as UnidadCapacidadEnvase,
                          })
                        }
                        aria-label="Unidad de capacidad"
                        className="w-20 shrink-0 min-h-[38px] px-2 py-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 font-mono font-semibold cursor-pointer"
                      >
                        {UNIDADES_CAPACIDAD_ENVASE.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {(() => {
                  const totalLabel = calcTotalCapacidadLabel(
                    form.cantidadEnvases,
                    form.capacidadValor,
                    form.capacidadUnidadTipo
                  );
                  if (totalLabel) {
                    return (
                      <p className="text-[11px] font-mono text-emerald-800 dark:text-emerald-400">
                        {totalLabel}
                      </p>
                    );
                  }
                  return (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Ingresa la capacidad exacta de cada envase (ej: 0.5 L, 2.5 L, 4 L, 750 cc, 15 Kg, 25 Kg).
                    </p>
                  );
                })()}
              </div>

              {/* Destino en Bodega Fitosanitaria */}
              <div className="space-y-3 p-3.5 bg-stone-50 dark:bg-stone-800/50 rounded-xl border border-stone-200 dark:border-stone-700/80">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  2. Destino al que va (editable)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ZONAS_BODEGA_FITOSANITARIA.map((z) => {
                    const active = form.zonaBodegaDestino === z.id;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => handleSelectZonaInForm(z.id)}
                        className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-900 text-white border-emerald-900 font-bold'
                            : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-emerald-500'
                        }`}
                      >
                        <div className={`text-[10px] font-mono ${active ? 'text-emerald-200' : 'text-stone-400'}`}>
                          Sector {z.orden}
                          {z.defaultParaNuevo ? ' · General' : ''}
                        </div>
                        <div className="text-xs leading-tight">{z.label}</div>
                      </button>
                    );
                  })}
                  {ZONAS_EXTERNAS_ENVASES.map((z) => {
                    const active = form.zonaBodegaDestino === z.id;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => handleSelectZonaInForm(z.id)}
                        className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-900 text-white border-indigo-900 font-bold'
                            : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-indigo-400'
                        }`}
                      >
                        <div className={`text-[10px] ${active ? 'text-indigo-200' : 'text-stone-400'}`}>
                          {z.id === 'campo_limpio' ? 'Salida externa' : 'Manual'}
                        </div>
                        <div className="text-xs leading-tight">{z.label}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Nombre exacto del destino (editable):
                    </label>
                    <input
                      type="text"
                      value={form.destinoBodegaNombre}
                      onChange={(e) => setForm({ ...form, destinoBodegaNombre: e.target.value })}
                      placeholder="Bodega Fitosanitaria"
                      className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Detalle de ubicación (opcional):
                    </label>
                    <input
                      type="text"
                      value={form.ubicacionDetalle}
                      onChange={(e) => setForm({ ...form, ubicacionDetalle: e.target.value })}
                      placeholder="Ej. Estante 2, jaula lado norte"
                      className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>

                {form.zonaBodegaDestino === 'campo_limpio' ||
                form.estadoEnvase === 'entregado_acopio' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                        Centro de acopio externo:
                      </label>
                      <input
                        type="text"
                        value={form.centroAcopioExterno}
                        onChange={(e) => setForm({ ...form, centroAcopioExterno: e.target.value })}
                        className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                        Fecha entrega:
                      </label>
                      <input
                        type="date"
                        value={form.fechaEntregaAcopio}
                        onChange={(e) => setForm({ ...form, fechaEntregaAcopio: e.target.value })}
                        className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 font-mono"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Protocolo y datos de cierre */}
              <div className="flex flex-wrap gap-5 p-3 bg-emerald-50/80 dark:bg-emerald-950/35 rounded-xl border border-emerald-200 dark:border-emerald-800/70">
                <label className="inline-flex items-center gap-2 font-bold text-emerald-950 dark:text-emerald-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.tripleLavadoRealizado}
                    onChange={(e) =>
                      setForm({ ...form, tripleLavadoRealizado: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  Triple lavado ejecutado
                </label>
                <label className="inline-flex items-center gap-2 font-bold text-emerald-950 dark:text-emerald-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.perforadoInutilizado}
                    onChange={(e) =>
                      setForm({ ...form, perforadoInutilizado: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  Envase perforado e inutilizado
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Responsable:
                  </label>
                  <input
                    type="text"
                    value={form.responsable}
                    onChange={(e) => setForm({ ...form, responsable: e.target.value })}
                    placeholder={activeUserName || 'Nombre responsable'}
                    className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    N° Comprobante / Guía (opcional):
                  </label>
                  <input
                    type="text"
                    value={form.numeroComprobante}
                    onChange={(e) => setForm({ ...form, numeroComprobante: e.target.value })}
                    placeholder="Ej. CL-2026-014"
                    className="w-full min-h-[38px] p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Observaciones (opcional):
                </label>
                <textarea
                  rows={2}
                  value={form.observaciones}
                  onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                  placeholder="Notas sobre el estado del envase, traslado interno o retiro..."
                  className="w-full p-2 border border-stone-300 dark:border-stone-700 rounded-lg bg-white dark:bg-stone-900 dark:text-stone-100 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-xl font-semibold text-stone-700 dark:text-stone-300 cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer transition-colors"
                >
                  {editingId ? 'Guardar cambios' : 'Registrar envase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
