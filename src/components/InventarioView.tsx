import React, { useEffect, useRef, useState } from 'react';
import { InsumoInventario, CategoriaInventario, EstadoAutorizacionKiwi } from '../types/campo';
import { 
  Package, 
  Search, 
  Filter, 
  Plus, 
  AlertTriangle, 
  CheckCircle2, 
  Trash2, 
  Edit3, 
  Wrench,
  Grid,
  Droplets,
  Layers,
  Shield,
  Scissors,
  Check,
  BellOff,
  RotateCcw,
  Wand2
} from 'lucide-react';
import { isInsumoStockBajoActivo } from '../utils/alertasHuerto';
import { useAutoIngredienteActivo } from '../hooks/useAutoIngredienteActivo';
import {
  evaluateAutorizacionKiwiPorTexto,
  isManualKiwiDetalle,
  lookupCatalogoAgroquimico,
  MANUAL_KIWI_PREFIX,
  matchesInventorySearch,
  searchSagOfficialProducts,
  type SagProductoOficial,
} from '../utils/agroquimicosCatalogo';
import { SagAutocompleteList } from './SagAutocompleteList';
import {
  diasHastaVencimientoProducto,
  formatProductDateLabel,
  getCurrentYearMonth,
  isCategoriaSinVencimientoDefault,
  isFullDayDate,
  isProductoSinElaboracion,
  isProductoSinVencimiento,
  resolveFechaElaboracionProducto,
  toDayValue,
  toMonthValue,
} from '../utils/productDates';
import { sincronizarStockTotalConLotes } from '../utils/fefoInventario';
import { roundAgroDecimal } from '../utils/numberPrecision';

interface InventarioViewProps {
  inventario: InsumoInventario[];
  onAddInsumo: (insumo: InsumoInventario) => void;
  onUpdateInsumo: (insumo: InsumoInventario) => void;
  onDeleteInsumo: (id: string) => void;
}

const CATEGORIAS_CONFIG: { id: string; label: string; icon: string; countBadge?: number }[] = [
  { id: 'todos', label: 'Todos los Productos', icon: '📦' },
  { id: 'fitosanitario', label: 'Fitosanitarios', icon: '🧪' },
  { id: 'fertilizante', label: 'Fertilizantes', icon: '🌱' },
  { id: 'insumo_riego', label: 'Insumos de Riego', icon: '💧' },
  { id: 'alambre_estructura', label: 'Alambres & Estructura', icon: '⛓️' },
  { id: 'polin_madera', label: 'Polines & Maderas', icon: '🪵' },
  { id: 'malla_cobertor', label: 'Mallas & Cobertores', icon: '🕸️' },
  { id: 'herramienta_equipo', label: 'Herramientas & Equipos', icon: '✂️' },
  { id: 'epp_seguridad', label: 'EPP & Seguridad', icon: '🦺' },
  { id: 'otro', label: 'Otros Insumos', icon: '📋' }
];

export const InventarioView: React.FC<InventarioViewProps> = ({
  inventario,
  onAddInsumo,
  onUpdateInsumo,
  onDeleteInsumo
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('todos');
  
  // Modales
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingInsumo, setEditingInsumo] = useState<InsumoInventario | null>(null);
  const [insumoToDelete, setInsumoToDelete] = useState<InsumoInventario | null>(null);
  const [reponiendoId, setReponiendoId] = useState<string | null>(null);
  const [cantidadReponer, setCantidadReponer] = useState<number>(10);

  const [usarDiaExacto, setUsarDiaExacto] = useState<boolean>(false);
  const [ingredienteManualOverride, setIngredienteManualOverride] = useState<boolean>(false);
  const [carenciaManualOverride, setCarenciaManualOverride] = useState<boolean>(false);
  const [carenciaAutoDetected, setCarenciaAutoDetected] = useState<boolean>(false);
  const [kiwiManualOverride, setKiwiManualOverride] = useState<boolean>(false);
  const [sagSuggestions, setSagSuggestions] = useState<SagProductoOficial[]>([]);
  const [showSagDropdown, setShowSagDropdown] = useState<boolean>(false);
  const [isSearchingSag, setIsSearchingSag] = useState<boolean>(false);
  const sagSuggestionSelectedRef = useRef<boolean>(false);

  // Formulario Base (usado para Crear y Editar)
  const [formData, setFormData] = useState<Partial<InsumoInventario>>({
    nombreComercial: '',
    categoria: 'insumo_riego',
    tipo: 'riego',
    ingredienteActivo: '',
    fabricante: '',
    numeroRegistroSAG: 'N/A',
    stockActual: 10,
    stockMinimo: 5,
    unidad: 'unidades',
    costoUnitarioCLP: 0,
    lote: `LT-${new Date().getFullYear()}`,
    sinElaboracion: true,
    fechaElaboracion: '',
    sinVencimiento: true,
    fechaVencimiento: '',
    periodoCarenciaDias: 0,
    tiempoReingresoHoras: 0,
    dosisRecomendadaHa: '',
    especificacionTecnica: '',
    ubicacionBodega: 'Bodega Principal',
    observaciones: ''
  });

  // Filtrado
  const insumosFiltrados = inventario.filter((item) => {
    // Normalizar categoría o tipo
    const itemCat = item.categoria || (
      item.tipo === 'fungicida' || item.tipo === 'bactericida' || item.tipo === 'insecticida_acaricida' || item.tipo === 'herbicida' || item.tipo === 'rompedor_dormancia'
        ? 'fitosanitario'
        : item.tipo === 'fertilizante_foliar' || item.tipo === 'fertilizante_suelo'
        ? 'fertilizante'
        : item.tipo === 'riego'
        ? 'insumo_riego'
        : item.tipo === 'alambre'
        ? 'alambre_estructura'
        : item.tipo === 'polin'
        ? 'polin_madera'
        : item.tipo === 'malla'
        ? 'malla_cobertor'
        : item.tipo === 'herramienta'
        ? 'herramienta_equipo'
        : item.tipo === 'epp'
        ? 'epp_seguridad'
        : 'otro'
    );

    const matchesCat = selectedCategoria === 'todos' || itemCat === selectedCategoria;
    const textSearch = `${item.nombreComercial} ${item.ingredienteActivo || ''} ${item.especificacionTecnica || ''} ${item.numeroRegistroSAG || ''} ${item.fabricante || ''} ${item.ubicacionBodega || ''}`;
    const matchesText = matchesInventorySearch(textSearch, searchTerm);
    return matchesCat && matchesText;
  });

  const lowStockCount = inventario.filter(isInsumoStockBajoActivo).length;
  const stockOptimoCount = inventario.filter((i) => (i.stockMinimo || 0) === 0 || i.stockActual > (i.stockMinimo || 0)).length;

  const isAgroOrFertCategory =
    formData.categoria === 'fitosanitario' || formData.categoria === 'fertilizante';

  const {
    isLookingUp: isLookingUpIngrediente,
    autoSource: autoIngredienteSource,
    setAutoSource: setAutoIngredienteSource,
    triggerManualLookup: triggerIngredienteLookup,
    resetAutoState: resetAutoIngrediente,
  } = useAutoIngredienteActivo({
    enabled: (isNewModalOpen || isEditModalOpen) && isAgroOrFertCategory,
    nombreComercial: formData.nombreComercial || '',
    categoria: formData.categoria,
    numeroRegistroSAG: formData.numeroRegistroSAG,
    currentValue: formData.especificacionTecnica || formData.ingredienteActivo || '',
    inventario,
    manualOverride: ingredienteManualOverride,
    onDetected: (match) => {
      if (
        !carenciaManualOverride &&
        (typeof match.carenciaDias === 'number' || typeof match.reingresoHoras === 'number')
      ) {
        setCarenciaAutoDetected(true);
      }
      setFormData((prev) => {
        const isFert = prev.categoria === 'fertilizante';
        const val = isFert
          ? match.composicionFertilizante || match.ingredienteActivo
          : match.ingredienteActivo;
        const regClean = (prev.numeroRegistroSAG || '').trim().toLowerCase();
        const canFillReg = !regClean || regClean === 'n/a' || regClean === 'sag';
        return {
          ...prev,
          ingredienteActivo: val || prev.ingredienteActivo,
          especificacionTecnica: val || prev.especificacionTecnica,
          fabricante:
            !(prev.fabricante || '').trim() && match.fabricanteSugerido
              ? match.fabricanteSugerido
              : prev.fabricante,
          numeroRegistroSAG:
            canFillReg && match.numeroRegistroSAG
              ? match.numeroRegistroSAG
              : prev.numeroRegistroSAG,
          ...(!carenciaManualOverride && typeof match.carenciaDias === 'number'
            ? { periodoCarenciaDias: match.carenciaDias }
            : {}),
          ...(!carenciaManualOverride && typeof match.reingresoHoras === 'number'
            ? { tiempoReingresoHoras: match.reingresoHoras }
            : {}),
          ...(!kiwiManualOverride && typeof match.autorizadoKiwi === 'boolean'
            ? {
                autorizadoKiwi: match.autorizadoKiwi,
                estadoAutorizacionKiwi:
                  match.estadoAutorizacionKiwi ||
                  (match.autorizadoKiwi ? 'autorizado' : 'revisar_etiqueta'),
                autorizadoKiwiDetalle:
                  match.autorizadoKiwiDetalle || prev.autorizadoKiwiDetalle,
              }
            : {}),
        };
      });
    },
  });

  useEffect(() => {
    const modalOpen = isNewModalOpen || isEditModalOpen;
    if (!modalOpen || formData.categoria !== 'fitosanitario') {
      setSagSuggestions([]);
      setShowSagDropdown(false);
      setIsSearchingSag(false);
      return;
    }

    if (sagSuggestionSelectedRef.current) {
      sagSuggestionSelectedRef.current = false;
      return;
    }

    const q = (formData.nombreComercial || '').trim();
    if (q.length < 2) {
      setSagSuggestions([]);
      setShowSagDropdown(false);
      setIsSearchingSag(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingSag(true);
      const res = await searchSagOfficialProducts(q, 8, controller.signal);
      if (controller.signal.aborted) return;
      setIsSearchingSag(false);
      setSagSuggestions(res.items);
      setShowSagDropdown(res.items.length > 0);
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [formData.nombreComercial, formData.categoria, isNewModalOpen, isEditModalOpen]);

  const handleSelectSagSuggestion = (item: SagProductoOficial) => {
    sagSuggestionSelectedRef.current = true;
    const isNoSag = item.origenRegistro === 'kiwi_no_sag';
    setIngredienteManualOverride(false);
    setCarenciaManualOverride(false);
    setKiwiManualOverride(false);
    setAutoIngredienteSource(isNoSag ? 'catalogo_sag' : 'sag_oficial');
    setShowSagDropdown(false);
    setSagSuggestions([]);
    if (typeof item.carenciaDias === 'number' || typeof item.reingresoHoras === 'number') {
      setCarenciaAutoDetected(true);
    }

    const kiwiEval =
      typeof item.autorizadoKiwi === 'boolean' && item.estadoAutorizacionKiwi
        ? {
            autorizadoKiwi: item.autorizadoKiwi,
            estadoAutorizacionKiwi: item.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: item.autorizadoKiwiDetalle || '',
          }
        : evaluateAutorizacionKiwiPorTexto(
            item.nombreComercial,
            item.ingredienteActivoFormateado,
            item.categoriaSugerida,
            item.esOrganico
          );

    setFormData((prev) => ({
      ...prev,
      nombreComercial: item.nombreComercial,
      ingredienteActivo: item.ingredienteActivoFormateado,
      especificacionTecnica: item.ingredienteActivoFormateado,
      numeroRegistroSAG:
        isNoSag && (!item.registroSag || item.registroSag === 'NO-SAG')
          ? 'Sin registro (Uso Huerto)'
          : item.numeroRegistroFormateado,
      fabricante: item.titular || prev.fabricante,
      ...(typeof item.carenciaDias === 'number'
        ? { periodoCarenciaDias: item.carenciaDias }
        : {}),
      ...(typeof item.reingresoHoras === 'number'
        ? { tiempoReingresoHoras: item.reingresoHoras }
        : {}),
      autorizadoKiwi: kiwiEval.autorizadoKiwi,
      estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
      autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
    }));
  };

  // Apertura de modal de edición
  const handleOpenEdit = (insumo: InsumoInventario) => {
    setEditingInsumo(insumo);
    const resolvedFab = resolveFechaElaboracionProducto(insumo);
    const hasExactDay = isFullDayDate(resolvedFab) || isFullDayDate(insumo.fechaVencimiento);
    setUsarDiaExacto(hasExactDay);
    const sinVenc = isProductoSinVencimiento(insumo);
    const sinElab = isProductoSinElaboracion(insumo);
    setIngredienteManualOverride(
      Boolean((insumo.especificacionTecnica || insumo.ingredienteActivo || '').trim())
    );
    setCarenciaManualOverride(
      typeof insumo.periodoCarenciaDias === 'number' ||
        typeof insumo.tiempoReingresoHoras === 'number'
    );
    setKiwiManualOverride(isManualKiwiDetalle(insumo.autorizadoKiwiDetalle));
    setCarenciaAutoDetected(false);
    resetAutoIngrediente();
    setFormData({
      ...insumo,
      sinElaboracion: sinElab,
      fechaElaboracion: sinElab ? '' : (hasExactDay ? toDayValue(resolvedFab) : toMonthValue(resolvedFab)),
      sinVencimiento: sinVenc,
      fechaVencimiento: sinVenc ? '' : (hasExactDay ? toDayValue(insumo.fechaVencimiento) : toMonthValue(insumo.fechaVencimiento)),
    });
    setIsEditModalOpen(true);
  };

  // Apertura de modal de creación
  const handleOpenNew = () => {
    const defaultCat = (selectedCategoria !== 'todos' ? selectedCategoria : 'insumo_riego') as CategoriaInventario;
    const sinVencDef = isCategoriaSinVencimientoDefault(defaultCat);
    setUsarDiaExacto(false);
    setIngredienteManualOverride(false);
    setCarenciaManualOverride(false);
    setKiwiManualOverride(false);
    setCarenciaAutoDetected(false);
    resetAutoIngrediente();
    setFormData({
      nombreComercial: '',
      categoria: defaultCat,
      tipo: defaultCat === 'fitosanitario' ? 'fungicida' : defaultCat === 'fertilizante' ? 'fertilizante_suelo' : defaultCat === 'insumo_riego' ? 'riego' : defaultCat === 'alambre_estructura' ? 'alambre' : defaultCat === 'polin_madera' ? 'polin' : defaultCat === 'malla_cobertor' ? 'malla' : defaultCat === 'herramienta_equipo' ? 'herramienta' : defaultCat === 'epp_seguridad' ? 'epp' : 'otro',
      ingredienteActivo: '',
      fabricante: '',
      numeroRegistroSAG: defaultCat === 'fitosanitario' ? 'SAG ' : 'N/A',
      stockActual: 10,
      stockMinimo: 5,
      unidad: defaultCat === 'fitosanitario' || defaultCat === 'fertilizante' ? 'kg' : defaultCat === 'alambre_estructura' ? 'rollos' : defaultCat === 'polin_madera' ? 'unidades' : defaultCat === 'malla_cobertor' ? 'rollos' : defaultCat === 'herramienta_equipo' ? 'unidades' : 'unidades',
      costoUnitarioCLP: 0,
      lote: `LT-${new Date().getFullYear()}`,
      sinElaboracion: sinVencDef,
      fechaElaboracion: sinVencDef ? '' : getCurrentYearMonth(),
      sinVencimiento: sinVencDef,
      fechaVencimiento: '',
      periodoCarenciaDias: 0,
      tiempoReingresoHoras: 0,
      dosisRecomendadaHa: '',
      especificacionTecnica: '',
      ubicacionBodega: 'Bodega de Materiales y Riego',
      observaciones: '',
      autorizadoKiwi: undefined,
      estadoAutorizacionKiwi: undefined,
      autorizadoKiwiDetalle: undefined,
    });
    setIsNewModalOpen(true);
  };

  // Guardar nuevo insumo
  const handleCrearInsumo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nombreComercial) return;

    const cat = formData.categoria || 'otro';
    const tipoMap: Record<string, any> = {
      fitosanitario: 'fungicida',
      fertilizante: 'fertilizante_suelo',
      insumo_riego: 'riego',
      alambre_estructura: 'alambre',
      polin_madera: 'polin',
      malla_cobertor: 'malla',
      herramienta_equipo: 'herramienta',
      epp_seguridad: 'epp',
      otro: 'otro'
    };

    const syncFallback =
      cat === 'fitosanitario' || cat === 'fertilizante'
        ? lookupCatalogoAgroquimico(formData.nombreComercial, cat, inventario)
        : null;
    const resolvedIngrediente =
      (formData.ingredienteActivo || '').trim() ||
      (cat === 'fertilizante'
        ? syncFallback?.composicionFertilizante || syncFallback?.ingredienteActivo
        : syncFallback?.ingredienteActivo) ||
      '';

    const isChem = cat === 'fitosanitario' || cat === 'fertilizante';
    const kiwiEval = isChem
      ? evaluateAutorizacionKiwiPorTexto(
          formData.nombreComercial,
          resolvedIngrediente,
          formData.tipo || cat
        )
      : null;
    const estadoKiwiFinal: EstadoAutorizacionKiwi | undefined = isChem
      ? (kiwiManualOverride && formData.estadoAutorizacionKiwi)
        ? formData.estadoAutorizacionKiwi
        : syncFallback?.estadoAutorizacionKiwi || kiwiEval?.estadoAutorizacionKiwi
      : undefined;
    const autorizadoKiwiFinal: boolean | undefined = isChem
      ? estadoKiwiFinal === 'autorizado' || estadoKiwiFinal === 'exento'
      : undefined;

    const sinVenc = Boolean(formData.sinVencimiento) || !formData.fechaVencimiento?.trim();
    const sinElab = Boolean(formData.sinElaboracion) || !formData.fechaElaboracion?.trim();
    const nuevo: InsumoInventario = {
      id: `ins-${Date.now()}`,
      nombreComercial: formData.nombreComercial,
      categoriaBodega: (cat === 'fitosanitario' || cat === 'fertilizante') ? 'fitosanitario' : 'material_riego',
      categoria: cat,
      tipo: formData.tipo || tipoMap[cat] || 'otro',
      ingredienteActivo: resolvedIngrediente,
      fabricante: formData.fabricante || syncFallback?.fabricanteSugerido || 'Proveedor Agrícola',
      numeroRegistroSAG: formData.numeroRegistroSAG || 'N/A',
      stockActual: Number(formData.stockActual) || 0,
      stockMinimo: Number(formData.stockMinimo) || 0,
      unidad: (formData.unidad as any) || 'unidades',
      costoUnitarioCLP: 0,
      lote: formData.lote || `LT-${Date.now().toString().slice(-4)}`,
      sinElaboracion: sinElab,
      fechaElaboracion: sinElab ? undefined : formData.fechaElaboracion?.trim(),
      sinVencimiento: sinVenc,
      fechaVencimiento: sinVenc ? undefined : formData.fechaVencimiento?.trim(),
      periodoCarenciaDias: Number(formData.periodoCarenciaDias) || 0,
      tiempoReingresoHoras: Number(formData.tiempoReingresoHoras) || 0,
      dosisRecomendadaHa: formData.dosisRecomendadaHa || '',
      especificacionTecnica: formData.especificacionTecnica || '',
      ubicacionBodega: formData.ubicacionBodega || 'Bodega General',
      observaciones: formData.observaciones || '',
      consumoHistoricoAcumulado: 0,
      ...(isChem
        ? {
            autorizadoKiwi: autorizadoKiwiFinal,
            estadoAutorizacionKiwi: estadoKiwiFinal,
            autorizadoKiwiDetalle: kiwiManualOverride
              ? formData.autorizadoKiwiDetalle
              : syncFallback?.autorizadoKiwiDetalle || kiwiEval?.autorizadoKiwiDetalle,
          }
        : {}),
    };

    onAddInsumo(nuevo);
    setIsNewModalOpen(false);
  };

  // Guardar edición
  const handleGuardarEdicion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInsumo || !formData.nombreComercial) return;

    const catEdit = formData.categoria || editingInsumo.categoria || 'otro';
    const isChemEdit = catEdit === 'fitosanitario' || catEdit === 'fertilizante';
    const kiwiEvalEdit = isChemEdit
      ? evaluateAutorizacionKiwiPorTexto(
          formData.nombreComercial,
          formData.ingredienteActivo || formData.especificacionTecnica || '',
          formData.categoriaFito || catEdit
        )
      : null;
    const estadoKiwiEdit = isChemEdit
      ? (kiwiManualOverride && formData.estadoAutorizacionKiwi)
        ? formData.estadoAutorizacionKiwi
        : kiwiEvalEdit?.estadoAutorizacionKiwi
      : undefined;
    const autorizadoKiwiEdit = isChemEdit
      ? estadoKiwiEdit === 'autorizado' || estadoKiwiEdit === 'exento'
      : undefined;

    const sinVenc = Boolean(formData.sinVencimiento) || !formData.fechaVencimiento?.trim();
    const sinElab = Boolean(formData.sinElaboracion) || !formData.fechaElaboracion?.trim();
    const nuevoStockEdit = Math.max(0, roundAgroDecimal(Number(formData.stockActual) || 0, 4));
    const actualizado: InsumoInventario = sincronizarStockTotalConLotes(
      {
        ...editingInsumo,
        ...formData as InsumoInventario,
        sinElaboracion: sinElab,
        fechaElaboracion: sinElab ? undefined : formData.fechaElaboracion?.trim(),
        sinVencimiento: sinVenc,
        fechaVencimiento: sinVenc ? undefined : formData.fechaVencimiento?.trim(),
        stockActual: nuevoStockEdit,
        stockMinimo: Math.max(0, roundAgroDecimal(Number(formData.stockMinimo) || 0, 4)),
        costoUnitarioCLP: 0,
        periodoCarenciaDias: Number(formData.periodoCarenciaDias) || 0,
        tiempoReingresoHoras: Number(formData.tiempoReingresoHoras) || 0,
        ...(isChemEdit
          ? {
              autorizadoKiwi: autorizadoKiwiEdit,
              estadoAutorizacionKiwi: estadoKiwiEdit,
              autorizadoKiwiDetalle: kiwiManualOverride
                ? formData.autorizadoKiwiDetalle
                : kiwiEvalEdit?.autorizadoKiwiDetalle,
            }
          : {}),
      },
      nuevoStockEdit
    );

    onUpdateInsumo(actualizado);
    setIsEditModalOpen(false);
    setEditingInsumo(null);
  };

  // Confirmar reposición rápida
  const handleConfirmarReposicion = (insumoId: string) => {
    const item = inventario.find((i) => i.id === insumoId);
    if (!item) return;

    const nuevoStock = Math.max(
      0,
      roundAgroDecimal((Number(item.stockActual) || 0) + (Number(cantidadReponer) || 0), 4)
    );
    const synced = sincronizarStockTotalConLotes(item, nuevoStock);
    onUpdateInsumo({
      ...synced,
      alertaStockOculta: nuevoStock > (item.stockMinimo || 0) ? false : synced.alertaStockOculta,
    });
    setReponiendoId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider mb-1">
            <Package className="w-3 h-3" />
            Bodega General & Materiales Fundo La Cabaña
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
            Inventario Integral de Insumos & Materiales
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Control de agroquímicos SAG, insumos de riego por goteo, alambres, polines impregnados, mallas sombreadoras y herramientas podadoras.
          </p>
        </div>

        <button
          onClick={handleOpenNew}
          className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-center transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar Nuevo Producto</span>
        </button>
      </div>

      {/* Alerta de Stock Crítico */}
      {lowStockCount > 0 && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-2xl text-rose-950 dark:text-rose-100 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <strong className="font-bold">Alerta de Bodega: {lowStockCount} artículos se encuentran bajo el umbral mínimo.</strong>
              <div className="text-[11px] text-rose-800 dark:text-rose-300 mt-0.5">
                Revise el inventario de materiales críticos antes de cuadrillas de poda, amarraje o floración.
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-rose-200 dark:bg-rose-900/50 text-rose-900 dark:text-rose-200 font-bold text-[10px] uppercase">
            Reposición Necesaria
          </span>
        </div>
      )}

      {/* Tarjetas de Métricas de Bodega */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Total Artículos Registrados</div>
          <div className="text-2xl font-black text-stone-900 dark:text-stone-100 mt-1">{inventario.length}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">En todas las categorías del huerto</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Stock en Nivel Óptimo</div>
          <div className="text-2xl font-black text-emerald-950 dark:text-emerald-100 mt-1 font-mono tabular-nums">{stockOptimoCount}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Productos sobre stock mínimo</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Bajo Stock Mínimo</div>
          <div className={`text-2xl font-black mt-1 ${lowStockCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-800 dark:text-emerald-300'}`}>
            {lowStockCount}
          </div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Alertas automáticas activas</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Categoría Seleccionada</div>
          <div className="text-2xl font-black text-blue-950 dark:text-blue-100 mt-1">{insumosFiltrados.length}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Productos visibles actualmente</div>
        </div>
      </div>

      {/* Pestañas de Categorías */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-2 shadow-2xs overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {CATEGORIAS_CONFIG.map((cat) => {
            const isSelected = selectedCategoria === cat.id;
            const count = cat.id === 'todos' 
              ? inventario.length 
              : inventario.filter((i) => {
                  const itemCat = i.categoria || (
                    i.tipo === 'fungicida' || i.tipo === 'bactericida' || i.tipo === 'insecticida_acaricida' || i.tipo === 'herbicida' || i.tipo === 'rompedor_dormancia' ? 'fitosanitario' :
                    i.tipo === 'fertilizante_foliar' || i.tipo === 'fertilizante_suelo' ? 'fertilizante' :
                    i.tipo === 'riego' ? 'insumo_riego' :
                    i.tipo === 'alambre' ? 'alambre_estructura' :
                    i.tipo === 'polin' ? 'polin_madera' :
                    i.tipo === 'malla' ? 'malla_cobertor' :
                    i.tipo === 'herramienta' ? 'herramienta_equipo' :
                    i.tipo === 'epp' ? 'epp_seguridad' : 'otro'
                  );
                  return itemCat === cat.id;
                }).length;

            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategoria(cat.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-emerald-900 text-white shadow-xs'
                    : 'bg-stone-50 dark:bg-stone-800/70 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isSelected ? 'bg-emerald-800 text-emerald-100' : 'bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-400'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Buscador */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre comercial, especificación técnica, medida, lote o ubicación..."
            className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-700 dark:text-stone-100"
          />
        </div>
        <div className="text-xs text-stone-500 dark:text-stone-400 font-medium">
          Mostrando <strong>{insumosFiltrados.length}</strong> de {inventario.length} productos
        </div>
      </div>

      {/* Grid de Productos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {insumosFiltrados.map((item) => {
          const isStockBajo = (item.stockMinimo || 0) > 0 && item.stockActual <= (item.stockMinimo || 0);
          const isLow = isStockBajo && !item.alertaStockOculta;
          const isQuimico = item.categoria === 'fitosanitario' || item.categoria === 'fertilizante' || 
            ['fungicida', 'bactericida', 'insecticida_acaricida', 'fertilizante_foliar', 'fertilizante_suelo'].includes(item.tipo);

          return (
            <div
              key={item.id}
              className={`bg-white dark:bg-stone-900 rounded-2xl border p-5 shadow-2xs flex flex-col justify-between transition-all ${
                isLow ? 'border-rose-300 dark:border-rose-700 ring-1 ring-rose-200 dark:ring-rose-800/60' : 'border-stone-200 dark:border-stone-800 hover:border-emerald-300 dark:hover:border-emerald-700'
              }`}
            >
              <div>
                {/* Header producto */}
                <div className="flex items-start justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-2.5">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-stone-400 font-bold uppercase">
                        {item.numeroRegistroSAG && item.numeroRegistroSAG !== 'N/A' ? item.numeroRegistroSAG : item.fabricante}
                      </span>
                      {item.ubicacionBodega && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 font-medium">
                          {item.ubicacionBodega}
                        </span>
                      )}
                    </div>
                    <h3 className="font-black text-stone-900 dark:text-stone-100 text-sm mt-0.5">{item.nombreComercial}</h3>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2">
                      {item.especificacionTecnica || item.ingredienteActivo || item.fabricante}
                    </div>
                    {isQuimico && (() => {
                      const kiwiEval =
                        typeof item.autorizadoKiwi === 'boolean' && item.estadoAutorizacionKiwi
                          ? {
                              autorizadoKiwi: item.autorizadoKiwi,
                              estadoAutorizacionKiwi: item.estadoAutorizacionKiwi,
                              autorizadoKiwiDetalle: item.autorizadoKiwiDetalle || '',
                            }
                          : evaluateAutorizacionKiwiPorTexto(
                              item.nombreComercial,
                              item.ingredienteActivo || item.composicionFertilizante || '',
                              item.categoriaFito || item.categoria
                            );
                      const badgeCls =
                        kiwiEval.estadoAutorizacionKiwi === 'autorizado'
                          ? 'bg-lime-100 dark:bg-lime-950/60 text-lime-900 dark:text-lime-200 border border-lime-300 dark:border-lime-700'
                          : kiwiEval.estadoAutorizacionKiwi === 'exento'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                          : kiwiEval.estadoAutorizacionKiwi === 'no_autorizado'
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700'
                          : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700';
                      const label =
                        kiwiEval.estadoAutorizacionKiwi === 'autorizado'
                          ? '🥝 Autorizado en Kiwi'
                          : kiwiEval.estadoAutorizacionKiwi === 'exento'
                          ? '🥝 Apto Kiwi (Exento)'
                          : kiwiEval.estadoAutorizacionKiwi === 'no_autorizado'
                          ? '✕ No Autorizado Kiwi'
                          : '⚠ Revisar etiqueta Kiwi';
                      return (
                        <div className="mt-1.5">
                          <span
                            title={kiwiEval.autorizadoKiwiDetalle}
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeCls}`}
                          >
                            {label}
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      isLow
                        ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                        : isStockBajo
                        ? 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                    }`}>
                      {isLow ? 'STOCK BAJO' : isStockBajo ? 'AVISO OCULTO' : 'OK'}
                    </span>
                    {isLow && (
                      <button
                        type="button"
                        onClick={() => onUpdateInsumo({ ...item, alertaStockOculta: true })}
                        className="p-1 rounded-lg text-stone-400 hover:text-stone-800 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                        title="Eliminar notificación de stock bajo"
                      >
                        <BellOff className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isStockBajo && item.alertaStockOculta && (
                      <button
                        type="button"
                        onClick={() => onUpdateInsumo({ ...item, alertaStockOculta: false })}
                        className="p-1 rounded-lg text-stone-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
                        title="Reactivar notificación de stock bajo"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Stock Actual y Mínimo */}
                <div className="flex items-baseline justify-between p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 mt-3">
                  <div>
                    <span className="text-[10px] text-stone-400 uppercase font-bold block">Stock Disponible</span>
                    <div className={`text-2xl font-black ${isLow ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-950 dark:text-emerald-100'}`}>
                      {item.stockActual} <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">{item.unidad}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-stone-400 uppercase font-bold block">Stock Mínimo</span>
                    <span className="font-mono text-xs font-bold text-stone-600 dark:text-stone-400">{item.stockMinimo} {item.unidad}</span>
                  </div>
                </div>

                {/* Ficha técnica o de aplicación */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-600 dark:text-stone-400 mt-3">
                  {isQuimico ? (
                    <>
                      <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                        <span className="text-stone-400 block text-[10px]">Carencia LMR:</span>
                        <strong className="text-amber-900 dark:text-amber-200">{item.periodoCarenciaDias || 0} días</strong>
                      </div>
                      <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                        <span className="text-stone-400 block text-[10px]">Reingreso REI:</span>
                        <strong className="text-stone-800 dark:text-stone-200">{item.tiempoReingresoHoras || 0} horas</strong>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                        <span className="text-stone-400 block text-[10px]">Categoría:</span>
                        <strong className="text-stone-800 dark:text-stone-200 capitalize">{(item.categoria || item.tipo).replace('_', ' ')}</strong>
                      </div>
                      <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                        <span className="text-stone-400 block text-[10px]">Ubicación:</span>
                        <strong className="text-stone-900 dark:text-stone-100 truncate block">{item.ubicacionBodega || 'Bodega General'}</strong>
                      </div>
                    </>
                  )}
                  <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                    <span className="text-stone-400 block text-[10px]">Fabricación:</span>
                    {(() => {
                      const fab = resolveFechaElaboracionProducto(item);
                      if (fab) {
                        return (
                          <span className="font-mono text-stone-700 dark:text-stone-300 truncate block">
                            {formatProductDateLabel(fab)}
                          </span>
                        );
                      }
                      return (
                        <span className="font-mono text-stone-500 dark:text-stone-400 truncate block">
                          {item.sinElaboracion ? 'No incluye' : 'No registrada'}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                    <span className="text-stone-400 block text-[10px]">Vencimiento:</span>
                    {(() => {
                      if (isProductoSinVencimiento(item)) {
                        return <span className="font-mono text-stone-600 dark:text-stone-400">Sin vencimiento</span>;
                      }
                      const dVenc = diasHastaVencimientoProducto(item);
                      const cls =
                        dVenc !== null && dVenc < 0
                          ? 'text-rose-700 dark:text-rose-400 font-bold'
                          : dVenc !== null && dVenc <= 30
                          ? 'text-amber-800 dark:text-amber-300 font-bold'
                          : 'text-stone-700 dark:text-stone-300';
                      return (
                        <span className={`font-mono ${cls}`}>
                          {formatProductDateLabel(item.fechaVencimiento, 'Sin vencimiento')}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {item.observaciones && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 italic mt-2 bg-stone-50 dark:bg-stone-800/70 p-1.5 rounded-lg border border-stone-100 dark:border-stone-800">
                    "{item.observaciones}"
                  </p>
                )}
              </div>

              {/* Botones de Acción */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-stone-100 dark:border-stone-800 mt-3">
                <button
                  onClick={() => {
                    setReponiendoId(item.id);
                    setCantidadReponer(item.stockMinimo * 2 || 10);
                  }}
                  className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 font-bold rounded-xl text-xs flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Reponer
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenEdit(item)}
                    className="px-2.5 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title="Editar producto"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    onClick={() => setInsumoToDelete(item)}
                    className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-400 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title="Eliminar insumo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL: Reposición Rápida */}
      {reponiendoId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 p-5 space-y-4 text-xs">
            <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">Ingreso de Guía / Factura a Bodega</h3>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Cantidad a Ingresar en Stock:</label>
              <input
                type="number"
                step="0.5"
                value={cantidadReponer}
                onChange={(e) => setCantidadReponer(parseFloat(e.target.value) || 0)}
                className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-base text-emerald-900 dark:text-emerald-200"
                min="0.1"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setReponiendoId(null)}
                className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleConfirmarReposicion(reponiendoId)}
                className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
              >
                Confirmar Ingreso
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Crear Nuevo Producto */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-emerald-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                Agregar Nuevo Producto al Inventario
              </h3>
              <button onClick={() => setIsNewModalOpen(false)} className="text-emerald-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleCrearInsumo} className="p-5 space-y-3.5 text-xs max-h-[85vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Categoría del Producto:</label>
                  <select
                    value={formData.categoria}
                    onChange={(e) => {
                      const nextCat = e.target.value as CategoriaInventario;
                      const sinVencDef = isCategoriaSinVencimientoDefault(nextCat);
                      setFormData({
                        ...formData,
                        categoria: nextCat,
                        sinElaboracion: sinVencDef ? true : formData.sinElaboracion,
                        fechaElaboracion: sinVencDef ? '' : formData.fechaElaboracion,
                        sinVencimiento: sinVencDef,
                        fechaVencimiento: sinVencDef ? '' : formData.fechaVencimiento,
                      });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  >
                    <option value="fitosanitario">Fitosanitarios & Químicos (SAG)</option>
                    <option value="fertilizante">Fertilizantes de Suelo / Foliares</option>
                    <option value="insumo_riego">Insumos de Riego (Goteros, Válvulas, Tuberías)</option>
                    <option value="alambre_estructura">Alambres Acerados & Tensores</option>
                    <option value="polin_madera">Polines & Maderas Impregnadas</option>
                    <option value="malla_cobertor">Mallas Raschel & Cobertores</option>
                    <option value="herramienta_equipo">Herramientas (Tijeras, Penetrómetros)</option>
                    <option value="epp_seguridad">EPP & Seguridad</option>
                    <option value="otro">Otros Materiales</option>
                  </select>
                </div>
                <div className="relative">
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre Comercial / Descripción:</label>
                  <input
                    type="text"
                    value={formData.nombreComercial}
                    onChange={(e) => setFormData({ ...formData, nombreComercial: e.target.value })}
                    onFocus={() => {
                      if (sagSuggestions.length > 0 && formData.categoria === 'fitosanitario') {
                        setShowSagDropdown(true);
                      }
                    }}
                    onBlur={() => setTimeout(() => setShowSagDropdown(false), 180)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    placeholder={
                      formData.categoria === 'fitosanitario'
                        ? 'ej. Switch 62.5 WG o N° SAG'
                        : 'ej. Gotero Autocompensante Netafim 2.0 L/h'
                    }
                    autoComplete="off"
                    required
                  />
                  {formData.categoria === 'fitosanitario' && (
                    <SagAutocompleteList
                      items={sagSuggestions}
                      visible={showSagDropdown}
                      isSearching={isSearchingSag}
                      onSelect={handleSelectSagSuggestion}
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-bold text-stone-700 dark:text-stone-300">Especificación Técnica o Ingrediente:</label>
                    {isAgroOrFertCategory && (
                      <div className="flex items-center gap-1">
                        {isLookingUpIngrediente && (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 animate-pulse">
                            Buscando...
                          </span>
                        )}
                        {!isLookingUpIngrediente && autoIngredienteSource && (
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            {autoIngredienteSource === 'sag_oficial'
                              ? '✓ Registro Oficial SAG'
                              : '✓ Auto'}
                          </span>
                        )}
                        {(formData.nombreComercial || '').trim().length >= 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              setIngredienteManualOverride(false);
                              void triggerIngredienteLookup();
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 cursor-pointer"
                          >
                            <Wand2 className="w-2.5 h-2.5" />
                            Detectar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formData.especificacionTecnica || formData.ingredienteActivo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngredienteManualOverride(val.trim() !== '');
                      setFormData({ ...formData, especificacionTecnica: val, ingredienteActivo: val });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    placeholder={
                      isAgroOrFertCategory
                        ? 'Se completa automáticamente al escribir el producto...'
                        : 'ej. Autocompensante antisucción, paso laberinto'
                    }
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Fabricante o Proveedor:</label>
                  <input
                    type="text"
                    value={formData.fabricante}
                    onChange={(e) => setFormData({ ...formData, fabricante: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    placeholder="ej. Netafim, Inchalam, Syngenta, Felco"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad de Medida:</label>
                  <select
                    value={formData.unidad}
                    onChange={(e) => setFormData({ ...formData, unidad: e.target.value as any })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  >
                    <option value="unidades">Unidades (c/u)</option>
                    <option value="kg">Kilos (kg)</option>
                    <option value="L">Litros (L)</option>
                    <option value="rollos">Rollos</option>
                    <option value="metros">Metros (m)</option>
                    <option value="pares">Pares</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Stock Inicial:</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.stockActual}
                    onChange={(e) => setFormData({ ...formData, stockActual: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Stock Mínimo (Alerta):</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.stockMinimo}
                    onChange={(e) => setFormData({ ...formData, stockMinimo: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Ubicación Bodega:</label>
                  <input
                    type="text"
                    value={formData.ubicacionBodega}
                    onChange={(e) => setFormData({ ...formData, ubicacionBodega: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    placeholder="ej. Pasillo Riego, Estante 3"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">N° Registro SAG / Serie:</label>
                  <input
                    type="text"
                    value={formData.numeroRegistroSAG}
                    onChange={(e) => setFormData({ ...formData, numeroRegistroSAG: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    placeholder="SAG 1234 o N/A"
                  />
                </div>
              </div>

              {/* Fechas de Fabricación y Vencimiento (Mes/Año por defecto + opción No incluye / Sin vencimiento) */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.sinElaboracion)}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            sinElaboracion: e.target.checked,
                            fechaElaboracion: e.target.checked ? '' : formData.fechaElaboracion,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>No incluye fecha de fabricación</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.sinVencimiento)}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            sinVencimiento: e.target.checked,
                            fechaVencimiento: e.target.checked ? '' : formData.fechaVencimiento,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>Sin fecha de vencimiento (ej. martillos, herramientas, materiales)</span>
                    </label>
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usarDiaExacto}
                      onChange={(e) => {
                        const exact = e.target.checked;
                        setUsarDiaExacto(exact);
                        setFormData((prev) => ({
                          ...prev,
                          fechaElaboracion: prev.sinElaboracion
                            ? ''
                            : exact
                              ? toDayValue(prev.fechaElaboracion)
                              : toMonthValue(prev.fechaElaboracion),
                          fechaVencimiento: prev.sinVencimiento
                            ? ''
                            : exact
                              ? toDayValue(prev.fechaVencimiento)
                              : toMonthValue(prev.fechaVencimiento),
                        }));
                      }}
                      className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                    />
                    <span>Incluir día exacto</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha Fabricación {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formData.sinElaboracion ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        No incluye fabricación (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formData.fechaElaboracion || ''}
                        onChange={(e) => setFormData({ ...formData, fechaElaboracion: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha Vencimiento {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formData.sinVencimiento ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        Sin vencimiento (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formData.fechaVencimiento || ''}
                        onChange={(e) => setFormData({ ...formData, fechaVencimiento: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-200"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Si es fitosanitario / fertilizante */}
              {(formData.categoria === 'fitosanitario' || formData.categoria === 'fertilizante') && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/80 space-y-2">
                  {carenciaAutoDetected && (
                    <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ Carencia y REI completados con referencia Kiwi/SAG (editable según etiqueta)
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Carencia DGA/SAG (Días LMR):</label>
                      <input
                        type="number"
                        value={formData.periodoCarenciaDias}
                        onChange={(e) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormData({ ...formData, periodoCarenciaDias: parseInt(e.target.value) || 0 });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-amber-900 dark:text-amber-200"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Reingreso (Horas REI):</label>
                      <input
                        type="number"
                        value={formData.tiempoReingresoHoras}
                        onChange={(e) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormData({ ...formData, tiempoReingresoHoras: parseInt(e.target.value) || 0 });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      />
                    </div>
                  </div>
                  <div className="pt-1 border-t border-amber-200/70 dark:border-amber-800/60">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Autorización para cultivo Kiwi (SAG Chile):
                    </label>
                    <select
                      value={
                        formData.estadoAutorizacionKiwi ||
                        (formData.categoria === 'fertilizante' ? 'exento' : 'revisar_etiqueta')
                      }
                      onChange={(e) => {
                        const est = e.target.value as EstadoAutorizacionKiwi;
                        setKiwiManualOverride(true);
                        setFormData({
                          ...formData,
                          estadoAutorizacionKiwi: est,
                          autorizadoKiwi: est === 'autorizado' || est === 'exento',
                          autorizadoKiwiDetalle: `${MANUAL_KIWI_PREFIX} Clasificación ajustada manualmente en inventario.`,
                        });
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
                    >
                      <option value="autorizado">🥝 Autorizado para uso en Kiwi</option>
                      <option value="exento">🥝 Apto en Kiwi (Fertilizante / Enmienda exenta)</option>
                      <option value="revisar_etiqueta">⚠ Revisar etiqueta oficial SAG (uso no confirmado en Kiwi)</option>
                      <option value="no_autorizado">✕ No autorizado / Prohibido en Kiwi o SAG</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones / Especificaciones:</label>
                <textarea
                  value={formData.observaciones}
                  onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
                  rows={2}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  placeholder="Detalles sobre uso, garantías, compatibilidades, etc."
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  Guardar en Bodega
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Editar Producto (100% Editable) */}
      {isEditModalOpen && editingInsumo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-stone-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" />
                Editar Producto: {editingInsumo.nombreComercial}
              </h3>
              <button onClick={() => setIsEditModalOpen(false)} className="text-stone-300 hover:text-white cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleGuardarEdicion} className="p-5 space-y-3.5 text-xs max-h-[85vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Categoría:</label>
                  <select
                    value={formData.categoria}
                    onChange={(e) => setFormData({ ...formData, categoria: e.target.value as any })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  >
                    <option value="fitosanitario">Fitosanitarios & Químicos (SAG)</option>
                    <option value="fertilizante">Fertilizantes de Suelo / Foliares</option>
                    <option value="insumo_riego">Insumos de Riego</option>
                    <option value="alambre_estructura">Alambres Acerados & Tensores</option>
                    <option value="polin_madera">Polines & Maderas Impregnadas</option>
                    <option value="malla_cobertor">Mallas Raschel & Cobertores</option>
                    <option value="herramienta_equipo">Herramientas & Equipos</option>
                    <option value="epp_seguridad">EPP & Seguridad</option>
                    <option value="otro">Otros Materiales</option>
                  </select>
                </div>
                <div className="relative">
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre Comercial:</label>
                  <input
                    type="text"
                    value={formData.nombreComercial}
                    onChange={(e) => setFormData({ ...formData, nombreComercial: e.target.value })}
                    onFocus={() => {
                      if (sagSuggestions.length > 0 && formData.categoria === 'fitosanitario') {
                        setShowSagDropdown(true);
                      }
                    }}
                    onBlur={() => setTimeout(() => setShowSagDropdown(false), 180)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    autoComplete="off"
                    required
                  />
                  {formData.categoria === 'fitosanitario' && (
                    <SagAutocompleteList
                      items={sagSuggestions}
                      visible={showSagDropdown}
                      isSearching={isSearchingSag}
                      onSelect={handleSelectSagSuggestion}
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-bold text-stone-700 dark:text-stone-300">Especificación / Ingrediente:</label>
                    {isAgroOrFertCategory && (
                      <div className="flex items-center gap-1">
                        {isLookingUpIngrediente && (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 animate-pulse">
                            Buscando...
                          </span>
                        )}
                        {!isLookingUpIngrediente && autoIngredienteSource && (
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            {autoIngredienteSource === 'sag_oficial'
                              ? '✓ Registro Oficial SAG'
                              : '✓ Auto'}
                          </span>
                        )}
                        {(formData.nombreComercial || '').trim().length >= 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              setIngredienteManualOverride(false);
                              void triggerIngredienteLookup();
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 cursor-pointer"
                          >
                            <Wand2 className="w-2.5 h-2.5" />
                            Detectar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formData.especificacionTecnica || formData.ingredienteActivo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngredienteManualOverride(val.trim() !== '');
                      setFormData({ ...formData, especificacionTecnica: val, ingredienteActivo: val });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Fabricante o Proveedor:</label>
                  <input
                    type="text"
                    value={formData.fabricante}
                    onChange={(e) => setFormData({ ...formData, fabricante: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad:</label>
                  <select
                    value={formData.unidad}
                    onChange={(e) => setFormData({ ...formData, unidad: e.target.value as any })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  >
                    <option value="unidades">Unidades (c/u)</option>
                    <option value="kg">Kilos (kg)</option>
                    <option value="L">Litros (L)</option>
                    <option value="rollos">Rollos</option>
                    <option value="metros">Metros (m)</option>
                    <option value="pares">Pares</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Stock Actual:</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.stockActual}
                    onChange={(e) => setFormData({ ...formData, stockActual: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-emerald-950 dark:text-emerald-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Stock Mínimo:</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.stockMinimo}
                    onChange={(e) => setFormData({ ...formData, stockMinimo: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Ubicación Bodega:</label>
                  <input
                    type="text"
                    value={formData.ubicacionBodega}
                    onChange={(e) => setFormData({ ...formData, ubicacionBodega: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Lote / Registro SAG:</label>
                  <input
                    type="text"
                    value={formData.numeroRegistroSAG}
                    onChange={(e) => setFormData({ ...formData, numeroRegistroSAG: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
              </div>

              {/* Fechas de Fabricación y Vencimiento (Mes/Año por defecto + opción No incluye / Sin vencimiento) */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.sinElaboracion)}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            sinElaboracion: e.target.checked,
                            fechaElaboracion: e.target.checked ? '' : formData.fechaElaboracion,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>No incluye fecha de fabricación</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.sinVencimiento)}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            sinVencimiento: e.target.checked,
                            fechaVencimiento: e.target.checked ? '' : formData.fechaVencimiento,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>Sin fecha de vencimiento</span>
                    </label>
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usarDiaExacto}
                      onChange={(e) => {
                        const exact = e.target.checked;
                        setUsarDiaExacto(exact);
                        setFormData((prev) => ({
                          ...prev,
                          fechaElaboracion: prev.sinElaboracion
                            ? ''
                            : exact
                              ? toDayValue(prev.fechaElaboracion)
                              : toMonthValue(prev.fechaElaboracion),
                          fechaVencimiento: prev.sinVencimiento
                            ? ''
                            : exact
                              ? toDayValue(prev.fechaVencimiento)
                              : toMonthValue(prev.fechaVencimiento),
                        }));
                      }}
                      className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                    />
                    <span>Incluir día exacto</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha Fabricación {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formData.sinElaboracion ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        No incluye fabricación (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formData.fechaElaboracion || ''}
                        onChange={(e) => setFormData({ ...formData, fechaElaboracion: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha Vencimiento {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formData.sinVencimiento ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        Sin vencimiento (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formData.fechaVencimiento || ''}
                        onChange={(e) => setFormData({ ...formData, fechaVencimiento: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-200"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Si es agroquímico */}
              {(formData.categoria === 'fitosanitario' || formData.categoria === 'fertilizante') && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/80 space-y-2">
                  {carenciaAutoDetected && (
                    <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ Carencia y REI completados con referencia Kiwi/SAG (editable según etiqueta)
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Carencia (Días LMR):</label>
                      <input
                        type="number"
                        value={formData.periodoCarenciaDias}
                        onChange={(e) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormData({ ...formData, periodoCarenciaDias: parseInt(e.target.value) || 0 });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-amber-900 dark:text-amber-200"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Reingreso (Horas REI):</label>
                      <input
                        type="number"
                        value={formData.tiempoReingresoHoras}
                        onChange={(e) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormData({ ...formData, tiempoReingresoHoras: parseInt(e.target.value) || 0 });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      />
                    </div>
                  </div>
                  <div className="pt-1 border-t border-amber-200/70 dark:border-amber-800/60">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Autorización para cultivo Kiwi (SAG Chile):
                    </label>
                    <select
                      value={
                        formData.estadoAutorizacionKiwi ||
                        (formData.categoria === 'fertilizante' ? 'exento' : 'revisar_etiqueta')
                      }
                      onChange={(e) => {
                        const est = e.target.value as EstadoAutorizacionKiwi;
                        setKiwiManualOverride(true);
                        setFormData({
                          ...formData,
                          estadoAutorizacionKiwi: est,
                          autorizadoKiwi: est === 'autorizado' || est === 'exento',
                          autorizadoKiwiDetalle: `${MANUAL_KIWI_PREFIX} Clasificación ajustada manualmente en inventario.`,
                        });
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
                    >
                      <option value="autorizado">🥝 Autorizado para uso en Kiwi</option>
                      <option value="exento">🥝 Apto en Kiwi (Fertilizante / Enmienda exenta)</option>
                      <option value="revisar_etiqueta">⚠ Revisar etiqueta oficial SAG (uso no confirmado en Kiwi)</option>
                      <option value="no_autorizado">✕ No autorizado / Prohibido en Kiwi o SAG</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones:</label>
                <textarea
                  value={formData.observaciones}
                  onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
                  rows={2}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-stone-900 hover:bg-stone-800 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  Guardar Modificaciones
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Confirmación Eliminación Insumo */}
      {insumoToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">Eliminar del Inventario</h3>
              <button onClick={() => setInsumoToDelete(null)} className="text-rose-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Estás seguro de que deseas eliminar permanentemente <strong>{insumoToDelete.nombreComercial}</strong>?
              </p>
              <div className="p-2.5 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 text-[11px] space-y-1">
                <div><strong>Stock actual:</strong> {insumoToDelete.stockActual} {insumoToDelete.unidad}</div>
                <div><strong>Ubicación:</strong> {insumoToDelete.ubicacionBodega}</div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setInsumoToDelete(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteInsumo(insumoToDelete.id);
                    setInsumoToDelete(null);
                  }}
                  className="px-4 py-1.5 bg-rose-700 hover:bg-rose-600 text-white font-bold rounded-lg shadow-xs cursor-pointer transition-colors"
                >
                  Sí, Eliminar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
