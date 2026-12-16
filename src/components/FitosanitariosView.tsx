import React, { useEffect, useRef, useState } from 'react';
import {
  InsumoInventario,
  CategoriaFitosanitario,
  DestinoProducto,
  EstadoFertilizante,
  SolubilidadFertilizante,
  ExplotacionAgricola,
  LoteInsumoBodega,
} from '../types/campo';
import { exportBodegaFitosanitariosPDF } from '../utils/pdfExport';
import {
  diasHastaVencimientoProducto,
  formatProductDateLabel,
  getCurrentYearMonth,
  isFullDayDate,
  isProductoSinElaboracion,
  isProductoSinVencimiento,
  resolveFechaElaboracionProducto,
  toDayValue,
  toMonthValue,
} from '../utils/productDates';
import {
  agregarNuevoLoteAInsumo,
  evaluarFefoProducto,
  getLotesEfectivosInsumo,
  ordenarLotesFefo,
  sincronizarResumenLotesInsumo,
} from '../utils/fefoInventario';
import { 
  FlaskConical, 
  Search, 
  Plus, 
  AlertTriangle, 
  CheckCircle2, 
  Trash2, 
  Edit3, 
  ShieldCheck, 
  Clock, 
  Calendar,
  Sparkles,
  Droplet,
  Tag,
  Info,
  Layers,
  Leaf,
  BellOff,
  RotateCcw,
  Wand2,
  RefreshCw,
  QrCode,
  Camera
} from 'lucide-react';
import { ExportDocButtons } from './ExportDocButtons';
import {
  convertirCantidadInsumo,
  getStockMinimoEnUnidadPrincipal,
  getUnidadStockMinimo,
  isInsumoStockBajoActivo,
} from '../utils/alertasHuerto';
import { NumericInput } from './NumericInput';
import {
  QrScannerModal,
  type QrAutoCreateResult,
  type QrAutoReplenishResult,
} from './QrScannerModal';
import type { FitoUnidad, ParsedAgroQrData } from '../utils/qrAgroParser';
import { roundAgroDecimal } from '../utils/numberPrecision';
import { useAutoIngredienteActivo } from '../hooks/useAutoIngredienteActivo';
import type { EstadoAutorizacionKiwi } from '../types/campo';
import {
  evaluateAutorizacionKiwiPorTexto,
  fetchSagStatus,
  isGenericLegacyDosis,
  isManualKiwiDetalle,
  lookupCatalogoAgroquimico,
  lookupDosisRecomendadaChile,
  MANUAL_KIWI_PREFIX,
  matchesInventorySearch,
  normalizeUbicacionBodegaFito,
  searchSagOfficialProducts,
  syncSagOfficialRegistry,
  type SagProductoOficial,
  type SagRegistryStatus,
} from '../utils/agroquimicosCatalogo';
import { SagAutocompleteList } from './SagAutocompleteList';

interface FitosanitariosViewProps {
  inventario: InsumoInventario[];
  onAddInsumo: (insumo: InsumoInventario) => void;
  onUpdateInsumo: (insumo: InsumoInventario) => void;
  onDeleteInsumo: (id: string) => void;
  onOpenAlertsModal?: () => void;
  onRetroactiveEnrich?: (forceAll?: boolean) => Promise<{
    changedInventoryCount: number;
    changedLaboresCount: number;
    changedOrdenesCount: number;
  } | null>;
  explotacion?: ExplotacionAgricola;
  canEdit?: boolean;
}

const CATEGORIAS_FITOSANITARIOS: { id: string; label: string; icon: string }[] = [
  { id: 'todos', label: 'Todos los Agroquímicos', icon: '🧪' },
  { id: 'herbicida', label: 'Herbicida', icon: '🌾' },
  { id: 'fungicida', label: 'Fungicida', icon: '🍄' },
  { id: 'acaricida', label: 'Acaricida', icon: '🕷️' },
  { id: 'insecticida', label: 'Insecticida', icon: '🐛' },
  { id: 'coadyuvante', label: 'Coadyuvante', icon: '💧' },
  { id: 'bactericida', label: 'Bactericida', icon: '🦠' },
  { id: 'bioestimulante', label: 'Bioestimulante', icon: '🌿' },
  { id: 'fitorregulador', label: 'Fitorregulador', icon: '⚡' },
  { id: 'fungicida_bactericida', label: 'Fungicida + Bactericida', icon: '🛡️' },
  { id: 'elicitor_psa', label: 'Elicitor PSA', icon: '🚨' },
  { id: 'desinfectante', label: 'Desinfectante (Tijeras/Equipos)', icon: '🧴' },
  { id: 'protector_poda', label: 'Protector / Pasta Poda', icon: '🩹' },
  { id: 'enmienda', label: 'Enmienda', icon: '🪨' },
  { id: 'fertilizante', label: 'Fertilizante', icon: '🌱' },
  { id: 'otro_kiwi', label: 'Otros Productos Kiwi', icon: '🥝' }
];

const DESTINOS_CONFIG: { id: DestinoProducto; label: string; icon: string }[] = [
  { id: 'kiwi', label: 'Kiwi Hayward', icon: '🥝' },
  { id: 'quinta_frutal', label: 'Quinta Frutal', icon: '🍎' },
  { id: 'vivero', label: 'Vivero', icon: '🌱' },
  { id: 'casa_patronal', label: 'Casa Patronal', icon: '🏡' },
  { id: 'fundo_los_castanos', label: 'Fundo Los Castaños', icon: '🌰' }
];

export const FitosanitariosView: React.FC<FitosanitariosViewProps> = ({
  inventario,
  onAddInsumo,
  onUpdateInsumo,
  onDeleteInsumo,
  onOpenAlertsModal,
  onRetroactiveEnrich,
  explotacion,
  canEdit = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('todos');
  const [selectedDestino, setSelectedDestino] = useState<string>('todos');
  const [kiwiFilter, setKiwiFilter] = useState<'todos' | 'autorizados' | 'por_revisar'>('todos');
  const [isUpdatingRecords, setIsUpdatingRecords] = useState<boolean>(false);
  const [retroUpdateMessage, setRetroUpdateMessage] = useState<string | null>(null);

  // Modales
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingInsumo, setEditingInsumo] = useState<InsumoInventario | null>(null);
  const [insumoToDelete, setInsumoToDelete] = useState<InsumoInventario | null>(null);
  const [reponiendoId, setReponiendoId] = useState<string | null>(null);
  const [cantidadReponer, setCantidadReponer] = useState<number | ''>(10);
  const [reponerModo, setReponerModo] = useState<'nuevo_lote' | 'sumar_lote'>('nuevo_lote');
  const [reponerLoteCodigo, setReponerLoteCodigo] = useState('');
  const [reponerSinElaboracion, setReponerSinElaboracion] = useState(false);
  const [reponerFechaElaboracion, setReponerFechaElaboracion] = useState(getCurrentYearMonth());
  const [reponerFechaVencimiento, setReponerFechaVencimiento] = useState('');
  const [reponerSinVencimiento, setReponerSinVencimiento] = useState(false);
  const [editingLotes, setEditingLotes] = useState<LoteInsumoBodega[]>([]);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrModalMode, setQrModalMode] = useState<'qr' | 'photo'>('qr');

  const [usarDiaExacto, setUsarDiaExacto] = useState<boolean>(false);
  const [ingredienteManualOverride, setIngredienteManualOverride] = useState<boolean>(false);
  const [carenciaManualOverride, setCarenciaManualOverride] = useState<boolean>(false);
  const [carenciaAutoDetected, setCarenciaAutoDetected] = useState<boolean>(false);
  const [kiwiManualOverride, setKiwiManualOverride] = useState<boolean>(false);
  const [unidadMinManualOverride, setUnidadMinManualOverride] = useState<boolean>(false);
  const [dosisManualOverride, setDosisManualOverride] = useState<boolean>(false);

  // Registro oficial SAG Chile en vivo
  const [sagStatus, setSagStatus] = useState<SagRegistryStatus | null>(null);
  const [isSyncingSag, setIsSyncingSag] = useState<boolean>(false);
  const [sagSuggestions, setSagSuggestions] = useState<SagProductoOficial[]>([]);
  const [showSagDropdown, setShowSagDropdown] = useState<boolean>(false);
  const [isSearchingSag, setIsSearchingSag] = useState<boolean>(false);
  const sagSuggestionSelectedRef = useRef<boolean>(false);

  // Formulario Fitosanitario / Fertilizante
  const [formFito, setFormFito] = useState<{
    nombreComercial: string;
    categoriaFito: CategoriaFitosanitario;
    ingredienteActivo: string;
    estadoFertilizante: EstadoFertilizante;
    solubilidadFertilizante: SolubilidadFertilizante;
    composicionFertilizante: string;
    sinElaboracion: boolean;
    fechaElaboracion: string;
    sinVencimiento: boolean;
    fechaVencimiento: string;
    destinosUso: DestinoProducto[];
    autorizadoKiwi: boolean;
    estadoAutorizacionKiwi: EstadoAutorizacionKiwi;
    autorizadoKiwiDetalle: string;
    fabricante: string;
    numeroRegistroSAG: string;
    stockActual: number | '';
    stockMinimo: number | '';
    unidadStockMinimo: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
    unidad: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
    costoUnitarioCLP: number;
    lote: string;
    tieneCarencia: boolean;
    periodoCarenciaDias: number | '';
    tiempoReingresoHoras: number | '';
    dosisRecomendadaHa: string;
    ubicacionBodega: string;
    observaciones: string;
    codigoQR: string;
  }>({
    nombreComercial: '',
    categoriaFito: 'fungicida',
    ingredienteActivo: '',
    estadoFertilizante: 'granulado',
    solubilidadFertilizante: 'soluble',
    composicionFertilizante: '',
    sinElaboracion: false,
    fechaElaboracion: getCurrentYearMonth(),
    sinVencimiento: false,
    fechaVencimiento: '',
    destinosUso: ['kiwi'],
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle: '',
    fabricante: '',
    numeroRegistroSAG: 'SAG ',
    stockActual: 10,
    stockMinimo: 5,
    unidadStockMinimo: 'Kg',
    unidad: 'Kg',
    costoUnitarioCLP: 0,
    lote: `LT-${new Date().getFullYear()}`,
    tieneCarencia: true,
    periodoCarenciaDias: 7,
    tiempoReingresoHoras: 12,
    dosisRecomendadaHa: '',
    ubicacionBodega: 'Bodega Fitosanitaria',
    observaciones: '',
    codigoQR: ''
  });

  // Filtrar solo los productos de Bodega Fitosanitarios
  const fitosanitarios = inventario.filter((item) => {
    if (item.categoriaBodega === 'material_riego') return false;
    if (item.categoriaBodega === 'fitosanitario') return true;
    // Fallback para items existentes
    const fitoTypes = [
      'fungicida',
      'bactericida',
      'insecticida_acaricida',
      'insecticida',
      'acaricida',
      'fungicida_bactericida',
      'elicitor_psa',
      'bioestimulante',
      'fitorregulador',
      'fertilizante_foliar',
      'fertilizante_suelo',
      'herbicida',
      'coadyuvante',
      'rompedor_dormancia',
      'enmienda',
      'desinfectante',
      'protector_poda',
      'otro_kiwi',
    ];
    return fitoTypes.includes(item.tipo) || item.categoria === 'fitosanitario' || item.categoria === 'fertilizante';
  });

  const getKiwiStatusForItem = (item: InsumoInventario) => {
    if (typeof item.autorizadoKiwi === 'boolean' && item.estadoAutorizacionKiwi) {
      return {
        autorizadoKiwi: item.autorizadoKiwi,
        estadoAutorizacionKiwi: item.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: item.autorizadoKiwiDetalle || '',
      };
    }
    return evaluateAutorizacionKiwiPorTexto(
      item.nombreComercial,
      item.ingredienteActivo || item.composicionFertilizante || '',
      item.categoriaFito || item.categoria
    );
  };

  // Filtrado por categoría, destino, autorización Kiwi y búsqueda
  const fitoFiltrados = fitosanitarios.filter((item) => {
    const itemCat = item.categoriaFito || (
      item.tipo === 'herbicida' ? 'herbicida' :
      item.tipo === 'fungicida' ? 'fungicida' :
      item.tipo === 'insecticida_acaricida' ? 'insecticida' :
      item.tipo === 'bactericida' ? 'bactericida' :
      item.tipo === 'fertilizante_foliar' || item.tipo === 'fertilizante_suelo' ? 'fertilizante' :
      item.tipo === 'coadyuvante' ? 'coadyuvante' :
      item.tipo === 'enmienda' ? 'enmienda' :
      (item.tipo as string) === 'desinfectante' ? 'desinfectante' :
      (item.tipo as string) === 'protector_poda' ? 'protector_poda' :
      (item.tipo as string) === 'otro_kiwi' ? 'otro_kiwi' :
      item.tipo === 'rompedor_dormancia' ? 'fertilizante' : 'fungicida'
    );

    const matchesCat = selectedCategoria === 'todos' || itemCat === selectedCategoria;
    
    // Destinos
    const destinos = item.destinosUso || ['kiwi'];
    const matchesDestino = selectedDestino === 'todos' || destinos.includes(selectedDestino as DestinoProducto);

    // Autorización Kiwi
    const kiwiInfo = getKiwiStatusForItem(item);
    const matchesKiwi =
      kiwiFilter === 'todos' ||
      (kiwiFilter === 'autorizados' && kiwiInfo.autorizadoKiwi) ||
      (kiwiFilter === 'por_revisar' && !kiwiInfo.autorizadoKiwi);

    // Texto
    const searchString = `${item.nombreComercial} ${item.ingredienteActivo || ''} ${item.composicionFertilizante || ''} ${item.numeroRegistroSAG || ''} ${item.fabricante} ${item.lote || ''}`;
    const matchesSearch = matchesInventorySearch(searchString, searchTerm);

    return matchesCat && matchesDestino && matchesKiwi && matchesSearch;
  });

  const lowStockCount = fitosanitarios.filter(isInsumoStockBajoActivo).length;
  const stockOptimoCount = fitosanitarios.filter((i) => {
    const minP = getStockMinimoEnUnidadPrincipal(i);
    return minP === 0 || i.stockActual > minP;
  }).length;
  const kiwiAutorizadosCount = fitosanitarios.filter((i) => getKiwiStatusForItem(i).autorizadoKiwi).length;
  const expiredFitoItems = fitosanitarios.filter((item) => {
    const fefo = evaluarFefoProducto(fitosanitarios, item.id);
    return fefo.tieneVencidosConStock || (item.stockActual === 0 && fefo.estaBloqueadoPorVencimiento);
  });
  const expiringSoonCount = fitosanitarios.filter((item) => {
    const fefo = evaluarFefoProducto(fitosanitarios, item.id);
    return fefo.tieneProximoAVencer;
  }).length;

  const activeModalIngredienteValue =
    formFito.categoriaFito === 'fertilizante'
      ? formFito.composicionFertilizante
      : formFito.ingredienteActivo;

  const {
    isLookingUp: isLookingUpIngrediente,
    autoSource: autoIngredienteSource,
    setAutoSource: setAutoIngredienteSource,
    triggerManualLookup: triggerIngredienteLookup,
    resetAutoState: resetAutoIngrediente,
  } = useAutoIngredienteActivo({
    enabled: isNewModalOpen || isEditModalOpen,
    nombreComercial: formFito.nombreComercial,
    categoria: formFito.categoriaFito,
    numeroRegistroSAG: formFito.numeroRegistroSAG,
    currentValue: activeModalIngredienteValue,
    inventario: fitosanitarios,
    manualOverride: ingredienteManualOverride,
    onDetected: (match) => {
      const hasRefCarencia =
        !carenciaManualOverride &&
        (typeof match.carenciaDias === 'number' || typeof match.reingresoHoras === 'number');
      if (hasRefCarencia) {
        setCarenciaAutoDetected(true);
      }
      setFormFito((prev) => {
        const isFert = prev.categoriaFito === 'fertilizante';
        const detectedIng = match.ingredienteActivo || '';
        const detectedComp = match.composicionFertilizante || match.ingredienteActivo || '';
        const regClean = prev.numeroRegistroSAG.trim().toLowerCase();
        const canFillReg =
          !regClean ||
          regClean === 'sag' ||
          regClean === 'sin registro' ||
          regClean === 'n/a';
        const detectedDosis =
          match.dosisSugerida ||
          lookupDosisRecomendadaChile(
            prev.nombreComercial,
            isFert ? (detectedComp || prev.composicionFertilizante) : (detectedIng || prev.ingredienteActivo),
            match.categoriaSugerida || prev.categoriaFito
          );
        const canFillDosis = !dosisManualOverride || isGenericLegacyDosis(prev.dosisRecomendadaHa);
        return {
          ...prev,
          ingredienteActivo: isFert ? prev.ingredienteActivo : (detectedIng || prev.ingredienteActivo),
          composicionFertilizante: isFert
            ? (detectedComp || prev.composicionFertilizante)
            : prev.composicionFertilizante,
          fabricante:
            !prev.fabricante.trim() && match.fabricanteSugerido
              ? match.fabricanteSugerido
              : prev.fabricante,
          numeroRegistroSAG:
            canFillReg && match.numeroRegistroSAG
              ? match.numeroRegistroSAG
              : prev.numeroRegistroSAG,
          ...(canFillDosis && detectedDosis
            ? { dosisRecomendadaHa: detectedDosis }
            : {}),
          ...(!carenciaManualOverride && typeof match.carenciaDias === 'number'
            ? {
                tieneCarencia: match.carenciaDias > 0,
                periodoCarenciaDias: match.carenciaDias,
              }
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
    let active = true;
    void fetchSagStatus().then((st) => {
      if (active && st) setSagStatus(st);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const modalOpen = isNewModalOpen || isEditModalOpen;
    if (!modalOpen) {
      setSagSuggestions([]);
      setShowSagDropdown(false);
      setIsSearchingSag(false);
      return;
    }

    if (sagSuggestionSelectedRef.current) {
      sagSuggestionSelectedRef.current = false;
      return;
    }

    const q = formFito.nombreComercial.trim();
    if (q.length < 2) {
      setSagSuggestions([]);
      setShowSagDropdown(false);
      setIsSearchingSag(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingSag(true);
      const res = await searchSagOfficialProducts(q, 8, controller.signal, {
        categoria: formFito.categoriaFito,
      });
      if (controller.signal.aborted) return;
      setIsSearchingSag(false);
      if (res.status) setSagStatus(res.status);
      setSagSuggestions(res.items);
      setShowSagDropdown(res.items.length > 0);
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [formFito.nombreComercial, formFito.categoriaFito, isNewModalOpen, isEditModalOpen]);

  const handleSyncSagOfficial = async () => {
    setIsSyncingSag(true);
    try {
      const updated = await syncSagOfficialRegistry();
      if (updated) setSagStatus(updated);
      if (onRetroactiveEnrich) {
        const res = await onRetroactiveEnrich(false);
        if (res) {
          const total =
            res.changedInventoryCount + res.changedLaboresCount + res.changedOrdenesCount;
          setRetroUpdateMessage(
            total > 0
              ? `Actualización SAG completada: ${res.changedInventoryCount} productos, ${res.changedLaboresCount} labores y ${res.changedOrdenesCount} órdenes actualizadas.`
              : 'Registro SAG sincronizado. Todos tus productos y registros ya están al día.'
          );
        }
      }
    } finally {
      setIsSyncingSag(false);
    }
  };

  const handleManualRetroactiveEnrich = async () => {
    if (!onRetroactiveEnrich) return;
    setIsUpdatingRecords(true);
    setRetroUpdateMessage(null);
    try {
      const res = await onRetroactiveEnrich(true);
      if (res) {
        const total =
          res.changedInventoryCount + res.changedLaboresCount + res.changedOrdenesCount;
        setRetroUpdateMessage(
          total > 0
            ? `✓ Registros actualizados: ${res.changedInventoryCount} productos, ${res.changedLaboresCount} labores y ${res.changedOrdenesCount} órdenes con ingredientes activos y etiqueta Kiwi.`
            : '✓ Todos los productos, labores y órdenes ya tienen sus ingredientes activos y etiqueta Kiwi actualizados.'
        );
      }
    } finally {
      setIsUpdatingRecords(false);
    }
  };

  const handleSelectSagSuggestion = (item: SagProductoOficial, applyCategory: boolean) => {
    sagSuggestionSelectedRef.current = true;
    const isNoSag = item.origenRegistro === 'kiwi_no_sag';
    setIngredienteManualOverride(false);
    setCarenciaManualOverride(false);
    setKiwiManualOverride(false);
    setDosisManualOverride(false);
    setAutoIngredienteSource(isNoSag ? 'catalogo_sag' : 'sag_oficial');
    setShowSagDropdown(false);
    setSagSuggestions([]);

    const validCats: CategoriaFitosanitario[] = [
      'herbicida',
      'fungicida',
      'acaricida',
      'insecticida',
      'coadyuvante',
      'bactericida',
      'bioestimulante',
      'fitorregulador',
      'fungicida_bactericida',
      'elicitor_psa',
      'desinfectante',
      'protector_poda',
      'enmienda',
      'fertilizante',
      'otro_kiwi',
    ];
    const mappedCat =
      applyCategory &&
      item.categoriaSugerida &&
      validCats.includes(item.categoriaSugerida as CategoriaFitosanitario)
        ? (item.categoriaSugerida as CategoriaFitosanitario)
        : null;

    if (typeof item.carenciaDias === 'number' || typeof item.reingresoHoras === 'number') {
      setCarenciaAutoDetected(true);
    }

    const kiwiFallback =
      typeof item.autorizadoKiwi === 'boolean' && item.estadoAutorizacionKiwi
        ? {
            autorizadoKiwi: item.autorizadoKiwi,
            estadoAutorizacionKiwi: item.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: item.autorizadoKiwiDetalle || '',
          }
        : evaluateAutorizacionKiwiPorTexto(
            item.nombreComercial,
            item.ingredienteActivoFormateado,
            mappedCat || item.categoriaSugerida,
            item.esOrganico
          );

    setFormFito((prev) => {
      const targetCat = mappedCat || prev.categoriaFito;
      const isFert = targetCat === 'fertilizante';
      const nextUnit = applyCategory && item.unidadSugerida ? item.unidadSugerida : prev.unidad;
      const resolvedDosis =
        item.dosisSugerida ||
        lookupDosisRecomendadaChile(
          item.nombreComercial,
          item.ingredienteActivoFormateado || item.composicionFertilizante,
          targetCat
        );
      return {
        ...prev,
        nombreComercial: item.nombreComercial,
        ingredienteActivo: isFert ? prev.ingredienteActivo : item.ingredienteActivoFormateado,
        composicionFertilizante: isFert
          ? item.composicionFertilizante || item.ingredienteActivoFormateado
          : prev.composicionFertilizante,
        numeroRegistroSAG:
          isNoSag && (!item.registroSag || item.registroSag === 'NO-SAG')
            ? 'Sin registro (Uso Huerto)'
            : item.numeroRegistroFormateado,
        fabricante: item.titular || prev.fabricante,
        autorizadoKiwi: kiwiFallback.autorizadoKiwi,
        estadoAutorizacionKiwi: kiwiFallback.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: kiwiFallback.autorizadoKiwiDetalle,
        ...(mappedCat ? { categoriaFito: mappedCat } : {}),
        ...(resolvedDosis ? { dosisRecomendadaHa: resolvedDosis } : {}),
        ...(applyCategory && item.unidadSugerida
          ? {
              unidad: nextUnit,
              ...(!unidadMinManualOverride ? { unidadStockMinimo: nextUnit } : {}),
            }
          : {}),
        ...(applyCategory && isNoSag && (targetCat === 'enmienda' || targetCat === 'desinfectante')
          ? { sinVencimiento: true, fechaVencimiento: '' }
          : {}),
        ...(typeof item.carenciaDias === 'number'
          ? {
              tieneCarencia: item.carenciaDias > 0,
              periodoCarenciaDias: item.carenciaDias,
            }
          : {}),
        ...(typeof item.reingresoHoras === 'number'
          ? { tiempoReingresoHoras: item.reingresoHoras }
          : {}),
      };
    });
  };

  // Apertura modal nuevo
  const handleOpenNew = () => {
    const defaultCat = (selectedCategoria !== 'todos' ? selectedCategoria : 'fungicida') as CategoriaFitosanitario;
    const isNutricionExenta = defaultCat === 'fertilizante' || defaultCat === 'enmienda';
    const isSinRegistroDefault =
      defaultCat === 'enmienda' ||
      defaultCat === 'desinfectante' ||
      defaultCat === 'protector_poda' ||
      defaultCat === 'otro_kiwi';
    const isAptoExentoDefault =
      isNutricionExenta ||
      defaultCat === 'desinfectante' ||
      defaultCat === 'protector_poda' ||
      defaultCat === 'otro_kiwi';
    const isSinCarenciaDefault =
      isAptoExentoDefault || defaultCat === 'coadyuvante' || defaultCat === 'bioestimulante';
    setUsarDiaExacto(false);
    setIngredienteManualOverride(false);
    setCarenciaManualOverride(false);
    setCarenciaAutoDetected(false);
    setKiwiManualOverride(false);
    setUnidadMinManualOverride(false);
    setDosisManualOverride(false);
    resetAutoIngrediente();
    setFormFito({
      nombreComercial: '',
      categoriaFito: defaultCat,
      ingredienteActivo: '',
      estadoFertilizante: 'granulado',
      solubilidadFertilizante: 'soluble',
      composicionFertilizante: '',
      sinElaboracion: false,
      fechaElaboracion: getCurrentYearMonth(),
      sinVencimiento: defaultCat === 'enmienda' || defaultCat === 'desinfectante',
      fechaVencimiento: '',
      destinosUso: ['kiwi'],
      autorizadoKiwi: isAptoExentoDefault,
      estadoAutorizacionKiwi: isAptoExentoDefault ? 'exento' : 'revisar_etiqueta',
      autorizadoKiwiDetalle: isAptoExentoDefault
        ? 'Insumo apto para manejo en huerto de Kiwi (sin carencia SAG).'
        : 'Se evaluará automáticamente al ingresar el producto comercial o consultar SAG.',
      fabricante: '',
      numeroRegistroSAG:
        defaultCat === 'fertilizante'
          ? 'SAG F-'
          : isSinRegistroDefault
          ? 'Sin registro (Uso Huerto)'
          : 'SAG ',
      stockActual: 10,
      stockMinimo: 5,
      unidadStockMinimo: 'Kg',
      unidad: 'Kg',
      costoUnitarioCLP: 0,
      lote: `LT-${new Date().getFullYear()}`,
      tieneCarencia: !isSinCarenciaDefault,
      periodoCarenciaDias: isSinCarenciaDefault ? 0 : 7,
      tiempoReingresoHoras: isSinRegistroDefault ? 0 : isSinCarenciaDefault ? 4 : 12,
      dosisRecomendadaHa:
        defaultCat === 'desinfectante'
          ? '1 - 2 g/L agua (inmersión tijeras)'
          : defaultCat === 'protector_poda'
          ? 'Aplicación directa con brocha en corte'
          : '',
      ubicacionBodega: 'Bodega Fitosanitaria',
      observaciones: '',
      codigoQR: ''
    });
    setIsNewModalOpen(true);
  };

  const VALID_CATEGORIAS_FITO = new Set<CategoriaFitosanitario>([
    'herbicida',
    'fungicida',
    'acaricida',
    'insecticida',
    'coadyuvante',
    'bactericida',
    'bioestimulante',
    'fitorregulador',
    'fungicida_bactericida',
    'elicitor_psa',
    'desinfectante',
    'protector_poda',
    'enmienda',
    'fertilizante',
    'otro_kiwi',
  ]);

  const resolveQrCategoria = (scanned: ParsedAgroQrData): CategoriaFitosanitario => {
    if (scanned.categoriaSugerida && VALID_CATEGORIAS_FITO.has(scanned.categoriaSugerida)) {
      return scanned.categoriaSugerida;
    }
    if (selectedCategoria !== 'todos' && VALID_CATEGORIAS_FITO.has(selectedCategoria as CategoriaFitosanitario)) {
      return selectedCategoria as CategoriaFitosanitario;
    }
    return 'fungicida';
  };

  const mergeCodigoQr = (existing: string | undefined, incoming: string | undefined): string | undefined => {
    const cleanInc = (incoming || '').trim();
    if (!cleanInc) return existing;
    if (!existing || !existing.trim()) return cleanInc;
    const parts = existing
      .split(/[,\n|]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.includes(cleanInc)) return existing;
    return [...parts.slice(-4), cleanInc].join(', ');
  };

  const handleCreateNewFromQr = (scanned: ParsedAgroQrData) => {
    const defaultCat = resolveQrCategoria(scanned);
    const isNutricionExenta = defaultCat === 'fertilizante' || defaultCat === 'enmienda';
    const isSinCarenciaDefault = isNutricionExenta || defaultCat === 'coadyuvante' || defaultCat === 'bioestimulante';
    const hasExactDay = isFullDayDate(scanned.fechaElaboracion) || isFullDayDate(scanned.fechaVencimiento);
    setUsarDiaExacto(hasExactDay);
    setIngredienteManualOverride(
      Boolean(scanned.ingredienteActivo || scanned.composicionFertilizante)
    );
    setCarenciaManualOverride(typeof scanned.carenciaDias === 'number');
    setCarenciaAutoDetected(typeof scanned.carenciaDias === 'number');
    setKiwiManualOverride(false);
    resetAutoIngrediente();

    const kiwiEval =
      scanned.estadoAutorizacionKiwi
        ? {
            autorizadoKiwi: Boolean(scanned.autorizadoKiwi),
            estadoAutorizacionKiwi: scanned.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle:
              scanned.autorizadoKiwiDetalle ||
              evaluateAutorizacionKiwiPorTexto(
                scanned.nombreComercial || '',
                scanned.ingredienteActivo || scanned.composicionFertilizante || '',
                defaultCat
              ).autorizadoKiwiDetalle,
          }
        : evaluateAutorizacionKiwiPorTexto(
            scanned.nombreComercial || '',
            scanned.ingredienteActivo || scanned.composicionFertilizante || '',
            defaultCat
          );

    const carenciaDias =
      typeof scanned.carenciaDias === 'number'
        ? scanned.carenciaDias
        : isSinCarenciaDefault
        ? 0
        : 7;
    const reingresoHoras =
      typeof scanned.reingresoHoras === 'number'
        ? scanned.reingresoHoras
        : isSinCarenciaDefault
        ? 4
        : 12;

    const qrDosisInicial =
      (scanned.dosisRecomendadaHa && !isGenericLegacyDosis(scanned.dosisRecomendadaHa)
        ? scanned.dosisRecomendadaHa.trim()
        : '') ||
      lookupDosisRecomendadaChile(
        scanned.nombreComercial || '',
        scanned.ingredienteActivo || scanned.composicionFertilizante,
        defaultCat
      ) ||
      '';
    setDosisManualOverride(Boolean(qrDosisInicial));

    setFormFito({
      nombreComercial: scanned.nombreComercial || '',
      categoriaFito: defaultCat,
      ingredienteActivo: defaultCat === 'fertilizante' ? '' : (scanned.ingredienteActivo || ''),
      estadoFertilizante: 'granulado',
      solubilidadFertilizante: 'soluble',
      composicionFertilizante:
        defaultCat === 'fertilizante'
          ? scanned.composicionFertilizante || scanned.ingredienteActivo || ''
          : '',
      sinElaboracion: !scanned.fechaElaboracion,
      fechaElaboracion: scanned.fechaElaboracion
        ? hasExactDay
          ? toDayValue(scanned.fechaElaboracion)
          : toMonthValue(scanned.fechaElaboracion)
        : '',
      sinVencimiento: defaultCat === 'enmienda' && !scanned.fechaVencimiento,
      fechaVencimiento: scanned.fechaVencimiento
        ? hasExactDay
          ? toDayValue(scanned.fechaVencimiento)
          : toMonthValue(scanned.fechaVencimiento)
        : '',
      destinosUso: ['kiwi'],
      autorizadoKiwi: scanned.nombreComercial ? kiwiEval.autorizadoKiwi : isNutricionExenta,
      estadoAutorizacionKiwi: scanned.nombreComercial
        ? kiwiEval.estadoAutorizacionKiwi
        : isNutricionExenta
        ? 'exento'
        : 'revisar_etiqueta',
      autorizadoKiwiDetalle: scanned.nombreComercial
        ? kiwiEval.autorizadoKiwiDetalle
        : 'Se evaluará automáticamente al ingresar o consultar el registro SAG.',
      fabricante: scanned.fabricante || '',
      numeroRegistroSAG: scanned.numeroRegistroSAG || (defaultCat === 'enmienda' ? 'Sin registro' : 'SAG '),
      stockActual:
        typeof scanned.cantidadSugerida === 'number' && scanned.cantidadSugerida > 0
          ? scanned.cantidadSugerida
          : 1,
      stockMinimo: 1,
      unidadStockMinimo: scanned.unidadSugerida || 'Kg',
      unidad: scanned.unidadSugerida || 'Kg',
      costoUnitarioCLP: 0,
      lote: scanned.lote || `LT-${new Date().getFullYear()}`,
      tieneCarencia: carenciaDias > 0,
      periodoCarenciaDias: carenciaDias,
      tiempoReingresoHoras: reingresoHoras,
      dosisRecomendadaHa: qrDosisInicial,
      ubicacionBodega: 'Bodega Fitosanitaria',
      observaciones: scanned.url ? `QR: ${scanned.url}` : '',
      codigoQR: scanned.codigoQR || ''
    });
    setIsNewModalOpen(true);

    // Si el QR traía solo un N° SAG o nombre parcial, consultar registro oficial SAG en línea
    const sagQuery = scanned.numeroRegistroSAG?.replace(/^SAG\s*/i, '').trim() || scanned.nombreComercial?.trim() || '';
    if (sagQuery.length >= 2) {
      void searchSagOfficialProducts(sagQuery, 5).then((res) => {
        if (res.items.length > 0 && !scanned.nombreComercial) {
          handleSelectSagSuggestion(res.items[0], true);
        }
      });
    }
  };

  const handleAutoCreateFromQr = (
    scanned: ParsedAgroQrData,
    initialQty: number,
    unidad: FitoUnidad,
    overrides?: { lote?: string; fechaElaboracion?: string; fechaVencimiento?: string }
  ): QrAutoCreateResult => {
    const defaultCat = resolveQrCategoria(scanned);
    const isFert = defaultCat === 'fertilizante';
    const isNutricionExenta =
      isFert ||
      defaultCat === 'enmienda' ||
      defaultCat === 'desinfectante' ||
      defaultCat === 'protector_poda' ||
      defaultCat === 'otro_kiwi';
    const isSinCarenciaDefault =
      isNutricionExenta || defaultCat === 'coadyuvante' || defaultCat === 'bioestimulante';

    const syncFallback = lookupCatalogoAgroquimico(
      scanned.nombreComercial || '',
      defaultCat,
      fitosanitarios
    );
    const finalIngrediente = (
      scanned.ingredienteActivo ||
      syncFallback?.ingredienteActivo ||
      ''
    ).trim();
    const finalComposicion = (
      scanned.composicionFertilizante ||
      syncFallback?.composicionFertilizante ||
      syncFallback?.ingredienteActivo ||
      finalIngrediente
    ).trim();

    const baseKiwi = evaluateAutorizacionKiwiPorTexto(
      scanned.nombreComercial || '',
      finalIngrediente || finalComposicion,
      defaultCat
    );
    const kiwiResolved = scanned.estadoAutorizacionKiwi
      ? {
          autorizadoKiwi:
            scanned.estadoAutorizacionKiwi === 'autorizado' ||
            scanned.estadoAutorizacionKiwi === 'exento',
          estadoAutorizacionKiwi: scanned.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: scanned.autorizadoKiwiDetalle || baseKiwi.autorizadoKiwiDetalle,
        }
      : baseKiwi;

    const carenciaDias =
      typeof scanned.carenciaDias === 'number'
        ? scanned.carenciaDias
        : isSinCarenciaDefault
        ? 0
        : 7;
    const reingresoHoras =
      typeof scanned.reingresoHoras === 'number'
        ? scanned.reingresoHoras
        : isSinCarenciaDefault
        ? 4
        : 12;

    const cleanStock = roundAgroDecimal(Math.max(0.0001, Number(initialQty) || 1), 4);
    const cleanFab = (overrides?.fechaElaboracion || scanned.fechaElaboracion || '').trim();
    const cleanVenc = (overrides?.fechaVencimiento || scanned.fechaVencimiento || '').trim();
    const cleanLote =
      (overrides?.lote || scanned.lote || '').trim() || `LT-${new Date().getFullYear()}`;

    const isNoSagCat =
      defaultCat === 'enmienda' ||
      defaultCat === 'desinfectante' ||
      defaultCat === 'protector_poda' ||
      defaultCat === 'otro_kiwi';

    const nuevoBase: InsumoInventario = {
      id: `fito-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nombreComercial: (scanned.nombreComercial || 'Producto Escaneado').trim(),
      categoriaBodega: 'fitosanitario',
      categoria: isFert ? 'fertilizante' : 'fitosanitario',
      categoriaFito: defaultCat,
      tipo: isFert ? 'fertilizante_suelo' : (defaultCat as any),
      ingredienteActivo: isFert ? undefined : finalIngrediente,
      estadoFertilizante: isFert ? 'granulado' : undefined,
      solubilidadFertilizante: isFert ? 'soluble' : undefined,
      composicionFertilizante: isFert ? finalComposicion : undefined,
      sinElaboracion: !cleanFab,
      fechaElaboracion: cleanFab || undefined,
      sinVencimiento: !cleanVenc,
      fechaVencimiento: cleanVenc || undefined,
      destinosUso: ['kiwi'],
      autorizadoKiwi: kiwiResolved.autorizadoKiwi,
      estadoAutorizacionKiwi: kiwiResolved.estadoAutorizacionKiwi,
      autorizadoKiwiDetalle: kiwiResolved.autorizadoKiwiDetalle,
      fabricante: scanned.fabricante || syncFallback?.fabricanteSugerido || 'Fabricante / Proveedor Agrícola',
      numeroRegistroSAG:
        scanned.numeroRegistroSAG ||
        syncFallback?.numeroRegistroSAG ||
        (isNoSagCat ? 'Sin registro (Uso Huerto)' : 'SAG'),
      stockActual: cleanStock,
      stockMinimo: 1,
      unidadStockMinimo: unidad,
      unidad,
      costoUnitarioCLP: 0,
      lote: cleanLote,
      lotes: [
        {
          id: `lot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          codigoLote: cleanLote,
          sinElaboracion: !cleanFab,
          fechaElaboracion: cleanFab || undefined,
          fechaVencimiento: cleanVenc || undefined,
          sinVencimiento: !cleanVenc,
          stockActual: cleanStock,
          fechaIngreso: new Date().toISOString().split('T')[0],
        },
      ],
      tieneCarencia: carenciaDias > 0,
      periodoCarenciaDias: carenciaDias,
      tiempoReingresoHoras: reingresoHoras,
      dosisRecomendadaHa:
        (scanned.dosisRecomendadaHa && !isGenericLegacyDosis(scanned.dosisRecomendadaHa)
          ? scanned.dosisRecomendadaHa
          : '') ||
        syncFallback?.dosisSugerida ||
        lookupDosisRecomendadaChile(
          scanned.nombreComercial || '',
          finalIngrediente || finalComposicion,
          defaultCat
        ),
      ubicacionBodega: 'Bodega Fitosanitaria',
      observaciones: scanned.url ? `QR: ${scanned.url}` : 'Ingresado automáticamente por escáner QR/Barras',
      codigoQR: scanned.codigoQR?.trim() || undefined,
      consumoHistoricoAcumulado: 0,
    };

    const nuevo = sincronizarResumenLotesInsumo(nuevoBase);
    onAddInsumo(nuevo);
    setRetroUpdateMessage(
      `✓ Agregado por escáner a Bodega: ${nuevo.nombreComercial} (${cleanStock} ${nuevo.unidad} · Lote ${cleanLote}).`
    );
    return { createdInsumo: nuevo };
  };

  const handleAutoReplenishFromQr = (
    insumo: InsumoInventario,
    amount: number,
    scanned: ParsedAgroQrData
  ): QrAutoReplenishResult => {
    const cleanAdded = roundAgroDecimal(Math.max(0.0001, Number(amount) || 1), 4);
    const previousStock = insumo.stockActual;
    let updated: InsumoInventario;

    if (scanned.lote || scanned.fechaVencimiento) {
      const hasFabQr = Boolean(scanned.fechaElaboracion?.trim());
      updated = agregarNuevoLoteAInsumo(insumo, {
        codigoLote: (scanned.lote || '').trim() || `LT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
        sinElaboracion: !hasFabQr && Boolean(insumo.sinElaboracion || !insumo.fechaElaboracion),
        fechaElaboracion: scanned.fechaElaboracion?.trim() || (insumo.sinElaboracion ? undefined : insumo.fechaElaboracion) || undefined,
        fechaVencimiento: scanned.fechaVencimiento || undefined,
        sinVencimiento: !scanned.fechaVencimiento && Boolean(insumo.sinVencimiento),
        stockActual: cleanAdded,
        fechaIngreso: new Date().toISOString().split('T')[0],
      });
    } else {
      const lotesBase = getLotesEfectivosInsumo(insumo);
      const ordenados = ordenarLotesFefo(lotesBase, insumo.id);
      const targetId = ordenados[0]?.id;
      const nextLotes = lotesBase.map((l) =>
        l.id === targetId
          ? {
              ...l,
              stockActual: roundAgroDecimal(l.stockActual + cleanAdded, 4),
              sinElaboracion: scanned.fechaElaboracion?.trim() ? false : l.sinElaboracion,
              fechaElaboracion: scanned.fechaElaboracion?.trim() || l.fechaElaboracion,
            }
          : l
      );
      updated = sincronizarResumenLotesInsumo({
        ...insumo,
        lotes: nextLotes,
      });
    }

    updated = {
      ...updated,
      codigoQR: mergeCodigoQr(insumo.codigoQR, scanned.codigoQR),
      numeroRegistroSAG:
        (!insumo.numeroRegistroSAG || insumo.numeroRegistroSAG === 'SAG') && scanned.numeroRegistroSAG
          ? scanned.numeroRegistroSAG
          : insumo.numeroRegistroSAG,
      ingredienteActivo:
        !insumo.ingredienteActivo && scanned.ingredienteActivo
          ? scanned.ingredienteActivo
          : insumo.ingredienteActivo,
      alertaStockOculta:
        updated.stockActual > getStockMinimoEnUnidadPrincipal(insumo) ? false : insumo.alertaStockOculta,
    };
    onUpdateInsumo(updated);
    setRetroUpdateMessage(
      `✓ Stock actualizado por escáner: +${cleanAdded} ${insumo.unidad} en ${insumo.nombreComercial} (Nuevo stock: ${updated.stockActual} ${insumo.unidad}).`
    );
    return {
      updatedInsumo: updated,
      previousStock,
      addedAmount: cleanAdded,
    };
  };

  const handleAutoUpdateFromQr = (
    insumoId: string,
    patch: {
      stockActual?: number;
      unidad?: FitoUnidad;
      lote?: string;
      fechaElaboracion?: string;
      fechaVencimiento?: string;
      codigoQR?: string;
    }
  ) => {
    const existing = inventario.find((i) => i.id === insumoId);
    if (!existing) return;

    const currentStock = Math.max(0, roundAgroDecimal(Number(existing.stockActual) || 0, 4));
    const hasStockPatch =
      typeof patch.stockActual === 'number' && Number.isFinite(patch.stockActual);
    const nextStock = hasStockPatch
      ? roundAgroDecimal(Math.max(0, patch.stockActual as number), 4)
      : currentStock;
    const delta = hasStockPatch ? roundAgroDecimal(nextStock - currentStock, 4) : 0;

    let lotesUpdated = getLotesEfectivosInsumo(existing).map((l) => ({ ...l }));
    const targetLoteCode = (patch.lote !== undefined ? patch.lote : existing.lote || '').trim();
    const targetVenc =
      patch.fechaVencimiento !== undefined
        ? patch.fechaVencimiento.trim() || undefined
        : existing.fechaVencimiento;

    if (lotesUpdated.length > 0) {
      let targetIdx = targetLoteCode
        ? lotesUpdated.findIndex(
            (l) => l.codigoLote.trim().toLowerCase() === targetLoteCode.toLowerCase()
          )
        : -1;
      if (targetIdx < 0) {
        targetIdx = lotesUpdated.length === 1 ? 0 : lotesUpdated.length - 1;
      }

      if (patch.lote !== undefined && patch.lote.trim()) {
        lotesUpdated[targetIdx].codigoLote = patch.lote.trim();
      }
      if (patch.fechaElaboracion !== undefined) {
        const cleanElabPatch = patch.fechaElaboracion.trim() || undefined;
        lotesUpdated[targetIdx].fechaElaboracion = cleanElabPatch;
        lotesUpdated[targetIdx].sinElaboracion = !cleanElabPatch;
      }
      if (patch.fechaVencimiento !== undefined) {
        lotesUpdated[targetIdx].fechaVencimiento = targetVenc;
        lotesUpdated[targetIdx].sinVencimiento = !targetVenc;
      }

      if (hasStockPatch) {
        if (lotesUpdated.length === 1) {
          lotesUpdated[0].stockActual = nextStock;
        } else if (delta > 0) {
          lotesUpdated[targetIdx].stockActual = roundAgroDecimal(
            lotesUpdated[targetIdx].stockActual + delta,
            4
          );
        } else if (delta < 0) {
          let restante = Math.abs(delta);
          const indicesOrden = [
            targetIdx,
            ...lotesUpdated.map((_, idx) => idx).filter((idx) => idx !== targetIdx).reverse(),
          ];
          for (const idx of indicesOrden) {
            if (restante <= 0) break;
            const disponible = Math.max(0, lotesUpdated[idx].stockActual);
            const quitar = Math.min(disponible, restante);
            if (quitar > 0) {
              lotesUpdated[idx].stockActual = roundAgroDecimal(disponible - quitar, 4);
              restante = roundAgroDecimal(restante - quitar, 4);
            }
          }
        }
      }
    }

    const synced = sincronizarResumenLotesInsumo({
      ...existing,
      unidad: patch.unidad || existing.unidad,
      lotes: lotesUpdated,
      codigoQR: patch.codigoQR ? mergeCodigoQr(existing.codigoQR, patch.codigoQR) : existing.codigoQR,
      alertaStockOculta:
        nextStock > getStockMinimoEnUnidadPrincipal(existing) ? false : existing.alertaStockOculta,
    });

    onUpdateInsumo(synced);
  };

  const handleAutoUndoCreateFromQr = (insumoId: string) => {
    onDeleteInsumo(insumoId);
    setRetroUpdateMessage('Ingreso automático por escáner deshecho.');
  };

  const handleEditExistingFromQr = (insumo: InsumoInventario, scanned: ParsedAgroQrData) => {
    handleOpenEdit(insumo);
    const useExact =
      isFullDayDate(scanned.fechaElaboracion) ||
      isFullDayDate(scanned.fechaVencimiento) ||
      isFullDayDate(insumo.fechaElaboracion) ||
      isFullDayDate(insumo.fechaVencimiento);
    if (useExact) setUsarDiaExacto(true);
    setFormFito((prev) => {
      const nextFechaElaboracion =
        prev.fechaElaboracion ||
        (scanned.fechaElaboracion
          ? useExact
            ? toDayValue(scanned.fechaElaboracion)
            : toMonthValue(scanned.fechaElaboracion)
          : '');
      const nextFechaVencimiento =
        prev.fechaVencimiento ||
        (scanned.fechaVencimiento
          ? useExact
            ? toDayValue(scanned.fechaVencimiento)
            : toMonthValue(scanned.fechaVencimiento)
          : '');
      return {
        ...prev,
        codigoQR: mergeCodigoQr(prev.codigoQR, scanned.codigoQR) || '',
        lote: scanned.lote || prev.lote,
        fechaElaboracion: nextFechaElaboracion,
        sinElaboracion: nextFechaElaboracion ? false : prev.sinElaboracion,
        fechaVencimiento: nextFechaVencimiento,
        sinVencimiento: nextFechaVencimiento ? false : prev.sinVencimiento,
      };
    });
  };

  // Apertura modal editar
  const handleOpenEdit = (item: InsumoInventario) => {
    setEditingInsumo(item);
    const hasCarencia = item.tieneCarencia ?? ((item.periodoCarenciaDias || 0) > 0);
    const validUnidad = (['Kg', 'Litros', 'cc', 'ml', 'gramos'].includes(item.unidad as string))
      ? (item.unidad as any)
      : (item.unidad === 'kg' ? 'Kg' : item.unidad === 'L' ? 'Litros' : 'Kg');
    const resolvedFab = resolveFechaElaboracionProducto(item);
    const hasExactDay = isFullDayDate(resolvedFab) || isFullDayDate(item.fechaVencimiento);
    setUsarDiaExacto(hasExactDay);
    const sinVenc = isProductoSinVencimiento(item);
    const sinElab = isProductoSinElaboracion(item);
    setIngredienteManualOverride(
      Boolean((item.ingredienteActivo || '').trim() || (item.composicionFertilizante || '').trim())
    );
    setCarenciaManualOverride(
      typeof item.periodoCarenciaDias === 'number' || typeof item.tiempoReingresoHoras === 'number'
    );
    setCarenciaAutoDetected(false);
    setKiwiManualOverride(isManualKiwiDetalle(item.autorizadoKiwiDetalle));
    setUnidadMinManualOverride(Boolean(item.unidadStockMinimo && item.unidadStockMinimo !== validUnidad));
    resetAutoIngrediente();
    const kiwiInfo = getKiwiStatusForItem(item);
    const resolvedEditDosis = !isGenericLegacyDosis(item.dosisRecomendadaHa)
      ? (item.dosisRecomendadaHa || '').trim()
      : lookupDosisRecomendadaChile(
          item.nombreComercial,
          item.ingredienteActivo || item.composicionFertilizante,
          item.categoriaFito || item.tipo
        ) ||
        (item.dosisRecomendadaHa || '');
    setDosisManualOverride(
      Boolean(resolvedEditDosis.trim()) && !isGenericLegacyDosis(item.dosisRecomendadaHa)
    );

    setEditingLotes(getLotesEfectivosInsumo(item));
    setFormFito({
      nombreComercial: item.nombreComercial,
      categoriaFito: (item.categoriaFito || (item.categoria === 'fertilizante' ? 'fertilizante' : 'fungicida')) as CategoriaFitosanitario,
      ingredienteActivo: item.ingredienteActivo || '',
      estadoFertilizante: item.estadoFertilizante || 'granulado',
      solubilidadFertilizante: item.solubilidadFertilizante || 'soluble',
      composicionFertilizante: item.composicionFertilizante || '',
      sinElaboracion: sinElab,
      fechaElaboracion: sinElab ? '' : (hasExactDay ? toDayValue(resolvedFab) : toMonthValue(resolvedFab)),
      sinVencimiento: sinVenc,
      fechaVencimiento: sinVenc ? '' : (hasExactDay ? toDayValue(item.fechaVencimiento) : toMonthValue(item.fechaVencimiento)),
      destinosUso: item.destinosUso && item.destinosUso.length > 0 ? item.destinosUso : ['kiwi'],
      autorizadoKiwi: kiwiInfo.autorizadoKiwi,
      estadoAutorizacionKiwi: kiwiInfo.estadoAutorizacionKiwi,
      autorizadoKiwiDetalle: kiwiInfo.autorizadoKiwiDetalle,
      fabricante: item.fabricante,
      numeroRegistroSAG: item.numeroRegistroSAG || 'SAG',
      stockActual: item.stockActual,
      stockMinimo: item.stockMinimo,
      unidadStockMinimo: (['Kg', 'Litros', 'cc', 'ml', 'gramos'].includes(
        item.unidadStockMinimo || ''
      )
        ? item.unidadStockMinimo
        : validUnidad) as 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos',
      unidad: validUnidad,
      costoUnitarioCLP: 0,
      lote: item.lote || '',
      tieneCarencia: hasCarencia,
      periodoCarenciaDias: item.periodoCarenciaDias || 0,
      tiempoReingresoHoras: item.tiempoReingresoHoras || 0,
      dosisRecomendadaHa: resolvedEditDosis,
      ubicacionBodega: normalizeUbicacionBodegaFito(item.ubicacionBodega),
      observaciones: item.observaciones || '',
      codigoQR: item.codigoQR || ''
    });
    setIsEditModalOpen(true);
  };

  const handleToggleDestino = (dest: DestinoProducto) => {
    setFormFito((prev) => {
      const exists = prev.destinosUso.includes(dest);
      if (exists) {
        if (prev.destinosUso.length === 1) return prev; // Al menos 1
        return { ...prev, destinosUso: prev.destinosUso.filter((d) => d !== dest) };
      }
      return { ...prev, destinosUso: [...prev.destinosUso, dest] };
    });
  };

  const handleGuardarNuevo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formFito.nombreComercial) return;

    const syncFallback = lookupCatalogoAgroquimico(
      formFito.nombreComercial,
      formFito.categoriaFito,
      fitosanitarios
    );
    const finalIngrediente =
      formFito.ingredienteActivo.trim() || syncFallback?.ingredienteActivo || '';
    const finalComposicion =
      formFito.composicionFertilizante.trim() ||
      syncFallback?.composicionFertilizante ||
      syncFallback?.ingredienteActivo ||
      '';

    const kiwiResolved = kiwiManualOverride
      ? {
          autorizadoKiwi: formFito.autorizadoKiwi,
          estadoAutorizacionKiwi: formFito.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: formFito.autorizadoKiwiDetalle.trim() || undefined,
        }
      : evaluateAutorizacionKiwiPorTexto(
          formFito.nombreComercial,
          finalIngrediente || finalComposicion,
          formFito.categoriaFito
        );

    const loteInicialCodigo = formFito.lote || `LT-${Date.now().toString().slice(-4)}`;
    const sinElabNuevo = formFito.sinElaboracion || !formFito.fechaElaboracion.trim();
    const elabNuevo = sinElabNuevo ? undefined : formFito.fechaElaboracion.trim();
    const sinVencNuevo = formFito.sinVencimiento || !formFito.fechaVencimiento.trim();
    const vencNuevo = sinVencNuevo ? undefined : formFito.fechaVencimiento.trim();
    const stockNuevo = roundAgroDecimal(Number(formFito.stockActual) || 0, 4);

    const nuevoBase: InsumoInventario = {
      id: `fito-${Date.now()}`,
      nombreComercial: formFito.nombreComercial,
      categoriaBodega: 'fitosanitario',
      categoria: formFito.categoriaFito === 'fertilizante' ? 'fertilizante' : 'fitosanitario',
      categoriaFito: formFito.categoriaFito,
      tipo: formFito.categoriaFito === 'fertilizante' ? 'fertilizante_suelo' : (formFito.categoriaFito as any),
      ingredienteActivo: formFito.categoriaFito === 'fertilizante' ? undefined : finalIngrediente,
      estadoFertilizante: formFito.categoriaFito === 'fertilizante' ? formFito.estadoFertilizante : undefined,
      solubilidadFertilizante: formFito.categoriaFito === 'fertilizante' ? formFito.solubilidadFertilizante : undefined,
      composicionFertilizante: formFito.categoriaFito === 'fertilizante' ? finalComposicion : undefined,
      sinElaboracion: sinElabNuevo,
      fechaElaboracion: elabNuevo,
      sinVencimiento: sinVencNuevo,
      fechaVencimiento: vencNuevo,
      destinosUso: formFito.destinosUso,
      autorizadoKiwi: kiwiResolved.autorizadoKiwi,
      estadoAutorizacionKiwi: kiwiResolved.estadoAutorizacionKiwi,
      autorizadoKiwiDetalle: kiwiResolved.autorizadoKiwiDetalle,
      fabricante: formFito.fabricante.trim() || 'Uso Huerto / Proveedor Agrícola',
      numeroRegistroSAG:
        formFito.numeroRegistroSAG.trim() && formFito.numeroRegistroSAG.trim().toLowerCase() !== 'sag'
          ? formFito.numeroRegistroSAG.trim()
          : formFito.categoriaFito === 'desinfectante' ||
            formFito.categoriaFito === 'protector_poda' ||
            formFito.categoriaFito === 'otro_kiwi' ||
            formFito.categoriaFito === 'enmienda'
          ? 'Sin registro (Uso Huerto)'
          : 'SAG',
      stockActual: stockNuevo,
      stockMinimo: roundAgroDecimal(Number(formFito.stockMinimo) || 0, 4),
      unidadStockMinimo: formFito.unidadStockMinimo,
      unidad: formFito.unidad,
      costoUnitarioCLP: 0,
      lote: loteInicialCodigo,
      lotes: [
        {
          id: `lot-${Date.now()}`,
          codigoLote: loteInicialCodigo,
          sinElaboracion: sinElabNuevo,
          fechaElaboracion: elabNuevo,
          fechaVencimiento: vencNuevo,
          sinVencimiento: sinVencNuevo,
          stockActual: stockNuevo,
          fechaIngreso: new Date().toISOString().split('T')[0],
        },
      ],
      tieneCarencia: formFito.tieneCarencia,
      periodoCarenciaDias: formFito.tieneCarencia ? (Number(formFito.periodoCarenciaDias) || 0) : 0,
      tiempoReingresoHoras: Number(formFito.tiempoReingresoHoras) || 0,
      dosisRecomendadaHa:
        formFito.dosisRecomendadaHa.trim() ||
        syncFallback?.dosisSugerida ||
        lookupDosisRecomendadaChile(
          formFito.nombreComercial,
          finalIngrediente || finalComposicion,
          formFito.categoriaFito
        ) ||
        '',
      ubicacionBodega: normalizeUbicacionBodegaFito(formFito.ubicacionBodega),
      observaciones: formFito.observaciones || '',
      codigoQR: formFito.codigoQR.trim() || undefined,
      consumoHistoricoAcumulado: 0
    };

    onAddInsumo(sincronizarResumenLotesInsumo(nuevoBase));
    setIsNewModalOpen(false);
  };

  const handleGuardarEdicion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInsumo || !formFito.nombreComercial) return;

    const syncFallback = lookupCatalogoAgroquimico(
      formFito.nombreComercial,
      formFito.categoriaFito,
      fitosanitarios
    );
    const finalIngrediente =
      formFito.ingredienteActivo.trim() || syncFallback?.ingredienteActivo || '';
    const finalComposicion =
      formFito.composicionFertilizante.trim() ||
      syncFallback?.composicionFertilizante ||
      syncFallback?.ingredienteActivo ||
      '';

    const kiwiResolved = kiwiManualOverride
      ? {
          autorizadoKiwi: formFito.autorizadoKiwi,
          estadoAutorizacionKiwi: formFito.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: formFito.autorizadoKiwiDetalle.trim() || undefined,
        }
      : evaluateAutorizacionKiwiPorTexto(
          formFito.nombreComercial,
          finalIngrediente || finalComposicion,
          formFito.categoriaFito
        );

    const sinElabForm = formFito.sinElaboracion || !formFito.fechaElaboracion.trim();
    const elabForm = sinElabForm ? undefined : formFito.fechaElaboracion.trim();
    const sinVencForm = formFito.sinVencimiento || !formFito.fechaVencimiento.trim();
    const vencForm = sinVencForm ? undefined : formFito.fechaVencimiento.trim();
    const stockForm = roundAgroDecimal(Number(formFito.stockActual) || 0, 4);

    // Si hay <= 1 lote registrado, sincronizamos directamente desde los campos del formulario principal;
    // si hay 2+ lotes FEFO, respetamos la tabla granular editada por el usuario.
    const lotesFinales: LoteInsumoBodega[] =
      editingLotes.length > 1
        ? editingLotes.map((l, idx) => {
            const hasFabLot = Boolean(!l.sinElaboracion && l.fechaElaboracion && l.fechaElaboracion.trim());
            return {
              ...l,
              id: l.id || `${editingInsumo.id}-lote-${idx + 1}`,
              codigoLote: (l.codigoLote || '').trim() || `LT-${idx + 1}`,
              sinElaboracion: l.sinElaboracion === true || !hasFabLot,
              fechaElaboracion: hasFabLot ? l.fechaElaboracion!.trim() : undefined,
              stockActual: Math.max(0, roundAgroDecimal(Number(l.stockActual) || 0, 4)),
              sinVencimiento: l.sinVencimiento === true || !(l.fechaVencimiento && l.fechaVencimiento.trim()),
              fechaVencimiento:
                l.sinVencimiento === true || !(l.fechaVencimiento && l.fechaVencimiento.trim())
                  ? undefined
                  : l.fechaVencimiento.trim(),
            };
          })
        : [
            {
              id: editingLotes[0]?.id || `${editingInsumo.id}-lote-base`,
              codigoLote: formFito.lote.trim() || editingLotes[0]?.codigoLote || 'LOTE-BASE',
              sinElaboracion: sinElabForm,
              fechaElaboracion: elabForm,
              fechaVencimiento: vencForm,
              sinVencimiento: sinVencForm,
              stockActual: stockForm,
              fechaIngreso: editingLotes[0]?.fechaIngreso,
            },
          ];

    const baseActualizado: InsumoInventario = {
      ...editingInsumo,
      nombreComercial: formFito.nombreComercial,
      categoriaBodega: 'fitosanitario',
      categoria: formFito.categoriaFito === 'fertilizante' ? 'fertilizante' : 'fitosanitario',
      categoriaFito: formFito.categoriaFito,
      tipo: formFito.categoriaFito === 'fertilizante' ? 'fertilizante_suelo' : (formFito.categoriaFito as any),
      ingredienteActivo: formFito.categoriaFito === 'fertilizante' ? undefined : finalIngrediente,
      estadoFertilizante: formFito.categoriaFito === 'fertilizante' ? formFito.estadoFertilizante : undefined,
      solubilidadFertilizante: formFito.categoriaFito === 'fertilizante' ? formFito.solubilidadFertilizante : undefined,
      composicionFertilizante: formFito.categoriaFito === 'fertilizante' ? finalComposicion : undefined,
      sinElaboracion: sinElabForm,
      fechaElaboracion: elabForm,
      sinVencimiento: sinVencForm,
      fechaVencimiento: vencForm,
      destinosUso: formFito.destinosUso,
      autorizadoKiwi: kiwiResolved.autorizadoKiwi,
      estadoAutorizacionKiwi: kiwiResolved.estadoAutorizacionKiwi,
      autorizadoKiwiDetalle: kiwiResolved.autorizadoKiwiDetalle,
      fabricante: formFito.fabricante.trim() || 'Uso Huerto / Proveedor Agrícola',
      numeroRegistroSAG: formFito.numeroRegistroSAG.trim() || 'Sin registro (Uso Huerto)',
      stockActual: stockForm,
      stockMinimo: roundAgroDecimal(Number(formFito.stockMinimo) || 0, 4),
      unidadStockMinimo: formFito.unidadStockMinimo,
      unidad: formFito.unidad,
      costoUnitarioCLP: 0,
      lote: formFito.lote,
      lotes: lotesFinales,
      tieneCarencia: formFito.tieneCarencia,
      periodoCarenciaDias: formFito.tieneCarencia ? (Number(formFito.periodoCarenciaDias) || 0) : 0,
      tiempoReingresoHoras: Number(formFito.tiempoReingresoHoras) || 0,
      dosisRecomendadaHa:
        formFito.dosisRecomendadaHa.trim() ||
        syncFallback?.dosisSugerida ||
        lookupDosisRecomendadaChile(
          formFito.nombreComercial,
          finalIngrediente || finalComposicion,
          formFito.categoriaFito
        ) ||
        '',
      ubicacionBodega: normalizeUbicacionBodegaFito(formFito.ubicacionBodega),
      observaciones: formFito.observaciones,
      codigoQR: formFito.codigoQR.trim() || undefined
    };

    onUpdateInsumo(sincronizarResumenLotesInsumo(baseActualizado));
    setIsEditModalOpen(false);
    setEditingInsumo(null);
  };

  const handleConfirmarReposicion = (insumoId: string) => {
    const item = inventario.find((i) => i.id === insumoId);
    const monto = Number(cantidadReponer);
    if (!item || !Number.isFinite(monto) || monto <= 0) return;

    if (reponerModo === 'nuevo_lote') {
      const sinElabRep = reponerSinElaboracion || !reponerFechaElaboracion.trim();
      const updated = agregarNuevoLoteAInsumo(item, {
        codigoLote:
          reponerLoteCodigo.trim() ||
          `LT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
        sinElaboracion: sinElabRep,
        fechaElaboracion: sinElabRep ? undefined : reponerFechaElaboracion.trim(),
        fechaVencimiento: reponerSinVencimiento ? undefined : reponerFechaVencimiento.trim() || undefined,
        sinVencimiento: reponerSinVencimiento || !reponerFechaVencimiento.trim(),
        stockActual: roundAgroDecimal(monto, 4),
        fechaIngreso: new Date().toISOString().split('T')[0],
      });
      onUpdateInsumo({
        ...updated,
        alertaStockOculta:
          updated.stockActual > getStockMinimoEnUnidadPrincipal(item) ? false : item.alertaStockOculta,
      });
    } else {
      const lotesActuales = getLotesEfectivosInsumo(item);
      const ordenados = ordenarLotesFefo(lotesActuales, item.id);
      const targetLoteId = ordenados[0]?.id;
      const nextLotes = lotesActuales.map((l) =>
        l.id === targetLoteId
          ? { ...l, stockActual: roundAgroDecimal(l.stockActual + monto, 4) }
          : l
      );
      const synced = sincronizarResumenLotesInsumo({
        ...item,
        lotes: nextLotes,
      });
      onUpdateInsumo({
        ...synced,
        alertaStockOculta:
          synced.stockActual > getStockMinimoEnUnidadPrincipal(item) ? false : item.alertaStockOculta,
      });
    }
    setReponiendoId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider mb-1">
            <FlaskConical className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
            Bodega Exclusiva de Fitosanitarios (SAG)
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
            Bodega de Fitosanitarios
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Control fitosanitario oficial y productos especiales de kiwi: Fitosanitarios SAG, Desinfectantes de tijeras (Permanganato, Amonio Cuaternario), Pastas de poda (Podastik Max), Enmiendas y Fertilizantes.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${
                sagStatus?.loaded
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
              title={sagStatus?.archivoSag ? `Archivo oficial: ${sagStatus.archivoSag}` : undefined}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              {sagStatus?.loaded
                ? `Registro SAG Chile conectado · ${sagStatus.totalProductos.toLocaleString('es-CL')} plaguicidas vigentes${sagStatus.archivoSag ? ` (${sagStatus.archivoSag})` : ''}`
                : sagStatus?.lastError
                ? `SAG offline: ${sagStatus.lastError}`
                : 'Conectando al listado oficial de plaguicidas SAG Chile...'}
            </span>
            <button
              type="button"
              onClick={handleSyncSagOfficial}
              disabled={isSyncingSag}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-stone-700 font-bold cursor-pointer disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncingSag ? 'animate-spin' : ''}`} />
              <span>{isSyncingSag ? 'Sincronizando SAG...' : 'Sincronizar SAG'}</span>
            </button>
            {canEdit && onRetroactiveEnrich && (
              <button
                type="button"
                onClick={handleManualRetroactiveEnrich}
                disabled={isUpdatingRecords}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 hover:bg-emerald-200 dark:hover:bg-emerald-900 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 font-bold cursor-pointer disabled:opacity-60 transition-colors"
                title="Actualiza etiqueta Autorizado Kiwi e Ingredientes Activos en productos, labores y órdenes ya ingresadas"
              >
                <Wand2 className={`w-3 h-3 ${isUpdatingRecords ? 'animate-pulse' : ''}`} />
                <span>
                  {isUpdatingRecords
                    ? 'Actualizando registros...'
                    : 'Actualizar Kiwi e Ingredientes'}
                </span>
              </button>
            )}
          </div>
          {retroUpdateMessage && (
            <div className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
              <span>{retroUpdateMessage}</span>
              <button
                type="button"
                onClick={() => setRetroUpdateMessage(null)}
                className="text-emerald-700 dark:text-emerald-300 hover:underline font-bold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
          <ExportDocButtons
            count={fitoFiltrados.length}
            accentClassName="text-emerald-800 dark:text-emerald-300"
            onExport={(fmt) => {
              const catName = CATEGORIAS_FITOSANITARIOS.find((c) => c.id === selectedCategoria)?.label;
              const filtro = selectedCategoria !== 'todos' || searchTerm ? `${catName || 'Todos'}${searchTerm ? ` · "${searchTerm}"` : ''}` : undefined;
              exportBodegaFitosanitariosPDF(fitoFiltrados, explotacion, filtro, fmt);
            }}
          />

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setQrModalMode('photo');
                  setIsQrModalOpen(true);
                }}
                className="px-3.5 py-2 bg-emerald-950 dark:bg-emerald-900 hover:bg-emerald-900 dark:hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 border border-emerald-700"
                title="Sacar foto al envase o etiqueta del producto para ingresarlo automáticamente a la bodega"
              >
                <Camera className="w-4 h-4 text-emerald-300" />
                <span>Foto Producto</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrModalMode('qr');
                  setIsQrModalOpen(true);
                }}
                className="px-3.5 py-2 bg-stone-900 dark:bg-stone-800 hover:bg-stone-800 dark:hover:bg-stone-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 border border-stone-700"
                title="Escanear código QR, DataMatrix o código de barras del envase para ingresar o sumar stock"
              >
                <QrCode className="w-4 h-4 text-emerald-400" />
                <span>Escanear QR / Barras</span>
              </button>
              <button
                onClick={handleOpenNew}
                className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Ingresar Producto Fitosanitario</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Alerta de Stock Crítico */}
      {lowStockCount > 0 && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-2xl text-rose-950 dark:text-rose-100 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <strong className="font-bold">Alerta Fitosanitaria: {lowStockCount} productos bajo el umbral mínimo de seguridad.</strong>
              <div className="text-[11px] text-rose-800 dark:text-rose-300 mt-0.5">
                Revise stock de fungicidas de floración y bactericidas de cobre previo a eventos de lluvia o poda.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenAlertsModal && (
              <button
                type="button"
                onClick={onOpenAlertsModal}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-700 font-bold text-[11px] cursor-pointer"
              >
                Gestionar / Eliminar avisos
              </button>
            )}
            <span className="px-2.5 py-1 rounded-full bg-rose-200 dark:bg-rose-900/50 text-rose-900 dark:text-rose-200 font-bold text-[10px] uppercase">
              Reposición SAG Requerida
            </span>
          </div>
        </div>
      )}

      {/* Alerta de Productos Vencidos / Próximos a Vencer (FEFO) */}
      {expiredFitoItems.length > 0 && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-2xl text-rose-950 dark:text-rose-100 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0" />
            <div>
              <strong className="font-bold">
                Alerta Vencimiento FEFO: {expiredFitoItems.length} producto(s) con lote(s) vencido(s) en Bodega (
                {expiredFitoItems
                  .slice(0, 4)
                  .map((i) => i.nombreComercial)
                  .join(', ')}
                {expiredFitoItems.length > 4 ? ` y ${expiredFitoItems.length - 4} más` : ''})
              </strong>
              <div className="text-[11px] text-rose-800 dark:text-rose-300 mt-0.5">
                Los lotes vencidos quedan excluidos del consumo FEFO y bloquean la autorización de recetas si no existe stock vigente suficiente.
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-rose-200 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 font-bold text-[10px] uppercase shrink-0">
            Bloqueo Vencimiento Activo
          </span>
        </div>
      )}

      {expiringSoonCount > 0 && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl text-amber-950 dark:text-amber-100 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <span>
              <strong>Prioridad FEFO:</strong> {expiringSoonCount} producto(s) tienen lotes próximos a vencer (en 30 días o menos). Las Órdenes de Trabajo y Labores descontarán primero el lote más cercano a vencer.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-amber-200 dark:bg-amber-900/60 text-amber-950 dark:text-amber-100 font-bold text-[10px] uppercase shrink-0">
            FEFO Prioritario
          </span>
        </div>
      )}

      {/* Tarjetas de Métricas de Agroquímicos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Total Productos Registrados</div>
          <div className="text-2xl font-black text-stone-900 dark:text-stone-100 mt-1">{fitosanitarios.length}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Agroquímicos con registro SAG</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Stock en Nivel Óptimo</div>
          <div className="text-2xl font-black text-emerald-950 dark:text-emerald-100 mt-1 font-mono tabular-nums">{stockOptimoCount}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Productos sobre umbral mínimo</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Bajo Stock Mínimo</div>
          <div className={`text-2xl font-black mt-1 ${lowStockCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-800 dark:text-emerald-300'}`}>
            {lowStockCount}
          </div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Alertas automáticas activas</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Productos Filtrados</div>
          <div className="text-2xl font-black text-blue-950 dark:text-blue-100 mt-1">{fitoFiltrados.length}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Visibles en vista actual</div>
        </div>
      </div>

      {/* Pestañas de las 11 Categorías Exigidas */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-2 shadow-2xs overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {CATEGORIAS_FITOSANITARIOS.map((cat) => {
            const isSelected = selectedCategoria === cat.id;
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
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtros por Destino y Búsqueda */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre comercial, ingrediente activo, composición, registro SAG o lote..."
            className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-700 dark:text-stone-100"
          />
        </div>

        {/* Filtro Destino y Autorización Kiwi */}
        <div className="flex flex-wrap items-center gap-1.5 pb-1 md:pb-0">
          <span className="text-stone-400 font-bold text-[11px] uppercase mr-1">Destino:</span>
          <button
            onClick={() => setSelectedDestino('todos')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              selectedDestino === 'todos' ? 'bg-stone-900 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            Todos
          </button>
          {DESTINOS_CONFIG.map((d) => (
            <button
              key={d.id}
              onClick={() => setSelectedDestino(d.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1 ${
                selectedDestino === d.id ? 'bg-emerald-800 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              <span>{d.icon}</span>
              <span>{d.label}</span>
            </button>
          ))}

          <span className="text-stone-300 dark:text-stone-700 mx-1 hidden sm:inline">|</span>
          <button
            type="button"
            onClick={() =>
              setKiwiFilter((prev) => (prev === 'autorizados' ? 'todos' : 'autorizados'))
            }
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1 border ${
              kiwiFilter === 'autorizados'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
            }`}
          >
            <span>🥝</span>
            <span>Autorizados en Kiwi ({kiwiAutorizadosCount})</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setKiwiFilter((prev) => (prev === 'por_revisar' ? 'todos' : 'por_revisar'))
            }
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1 border ${
              kiwiFilter === 'por_revisar'
                ? 'bg-amber-700 text-white border-amber-700'
                : 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50'
            }`}
          >
            <span>⚠ Revisar / No Kiwi ({fitosanitarios.length - kiwiAutorizadosCount})</span>
          </button>
        </div>
      </div>

      {/* Grid de Productos Fitosanitarios */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {fitoFiltrados.length === 0 ? (
          <div className="col-span-full p-8 sm:p-10 bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 text-center space-y-3">
            <FlaskConical className="w-10 h-10 text-stone-300 mx-auto" />
            <h3 className="font-bold text-stone-800 dark:text-stone-200 text-sm">No hay productos en Bodega de Fitosanitarios</h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
              Puedes ingresar productos agroquímicos reales (Herbicidas, Fungicidas, Acaricidas, etc.) con sus unidades exactas en Kg, Litros, cc, ml o gramos.
            </p>
            {canEdit && (
              <button
                onClick={handleOpenNew}
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Ingresar Primer Producto</span>
              </button>
            )}
          </div>
        ) : fitoFiltrados.map((item) => {
            const minPrincipal = getStockMinimoEnUnidadPrincipal(item);
            const isStockBajo = minPrincipal > 0 && item.stockActual <= minPrincipal;
            const isLow = isStockBajo && !item.alertaStockOculta;
            const isFertilizante = item.categoriaFito === 'fertilizante' || item.tipo.includes('fertilizante');
            const destinos = item.destinosUso || ['kiwi'];
            const hasCarencia = item.tieneCarencia ?? ((item.periodoCarenciaDias || 0) > 0);
            const fefoInfo = evaluarFefoProducto(fitosanitarios, item.id);

            return (
              <div
                key={item.id}
                className={`bg-white dark:bg-stone-900 rounded-2xl border p-5 shadow-2xs flex flex-col justify-between transition-all ${
                  fefoInfo.tieneVencidosConStock || isLow
                    ? 'border-rose-300 dark:border-rose-700 ring-1 ring-rose-200 dark:ring-rose-800/60'
                    : fefoInfo.tieneProximoAVencer
                    ? 'border-amber-300 dark:border-amber-700'
                    : 'border-stone-200 dark:border-stone-800 hover:border-emerald-300 dark:hover:border-emerald-700'
                }`}
              >
                <div>
                  {/* Header producto */}
                  <div className="flex items-start justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-2.5">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400 font-bold uppercase bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded">
                          {item.numeroRegistroSAG || 'SAG N/A'}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 uppercase">
                          {(item.categoriaFito || item.tipo).replace('_', ' ')}
                        </span>
                        {(() => {
                          const kiwiInfo = getKiwiStatusForItem(item);
                          if (kiwiInfo.estadoAutorizacionKiwi === 'exento') {
                            return (
                              <span
                                title={kiwiInfo.autorizadoKiwiDetalle || 'Apto en programa de Kiwi'}
                                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 inline-flex items-center gap-1"
                              >
                                🥝 Apto Kiwi (Exento)
                              </span>
                            );
                          }
                          if (kiwiInfo.autorizadoKiwi) {
                            return (
                              <span
                                title={kiwiInfo.autorizadoKiwiDetalle || 'Autorizado para cultivo de Kiwi en Chile'}
                                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white inline-flex items-center gap-1 shadow-2xs"
                              >
                                🥝 Autorizado en Kiwi
                              </span>
                            );
                          }
                          if (kiwiInfo.estadoAutorizacionKiwi === 'no_autorizado') {
                            return (
                              <span
                                title={kiwiInfo.autorizadoKiwiDetalle || 'No autorizado o prohibido por SAG en Kiwi'}
                                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 inline-flex items-center gap-1"
                              >
                                ✕ No Autorizado Kiwi
                              </span>
                            );
                          }
                          return (
                            <span
                              title={kiwiInfo.autorizadoKiwiDetalle || 'Verificar etiqueta SAG para cultivo Kiwi'}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 inline-flex items-center gap-1"
                            >
                              ⚠ Revisar etiqueta Kiwi
                            </span>
                          );
                        })()}
                        {!hasCarencia && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 uppercase">
                            Exento SAG
                          </span>
                        )}
                        {fefoInfo.tieneVencidosConStock && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 uppercase">
                            Lote Vencido
                          </span>
                        )}
                        {!fefoInfo.tieneVencidosConStock && fefoInfo.tieneProximoAVencer && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 uppercase">
                            Próx. a vencer
                          </span>
                        )}
                        {fefoInfo.lotesOrdenados.length > 1 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 font-mono tabular-nums">
                            {fefoInfo.lotesOrdenados.length} lotes FEFO
                          </span>
                        )}
                      </div>
                      <h3 className="font-black text-stone-900 dark:text-stone-100 text-sm mt-1">{item.nombreComercial}</h3>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">{item.fabricante}</div>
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
                      {canEdit && isLow && (
                        <button
                          type="button"
                          onClick={() => onUpdateInsumo({ ...item, alertaStockOculta: true })}
                          className="p-1 rounded-lg text-stone-400 hover:text-stone-800 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                          title="Eliminar notificación de stock bajo"
                        >
                          <BellOff className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canEdit && isStockBajo && item.alertaStockOculta && (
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

                  {/* Ingrediente Activo O Composición de Fertilizante */}
                  <div className="mt-3 p-2.5 bg-emerald-50/50 dark:bg-emerald-950/40 rounded-xl border border-emerald-100 dark:border-emerald-900/60 text-xs">
                    {isFertilizante ? (
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-emerald-900 dark:text-emerald-200 font-bold uppercase mb-1">
                          <span>Fertilizante Nutricional</span>
                          <div className="flex items-center gap-1">
                            <span className="px-1.5 py-0.2 rounded bg-emerald-200/80 dark:bg-emerald-900/50 text-emerald-950 dark:text-emerald-100 font-bold">
                              {item.estadoFertilizante === 'liquido' ? 'Líquido' : 'Granulado'}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-bold">
                              {item.solubilidadFertilizante === 'no_soluble' ? 'No Soluble' : 'Soluble'}
                            </span>
                          </div>
                        </div>
                        <div className="font-mono font-bold text-stone-800 dark:text-stone-200 text-[11px]">
                          Composición: {item.composicionFertilizante || item.ingredienteActivo || 'N-P-K no especificado'}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <span className="text-[10px] text-stone-500 dark:text-stone-400 font-bold uppercase block">Ingrediente Activo:</span>
                        <span className="font-bold text-emerald-950 dark:text-emerald-100 text-[11px]">
                          {item.ingredienteActivo || 'No especificado'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Stock Actual y Mínimo */}
                  <div className="flex items-baseline justify-between p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 mt-2.5">
                    <div>
                      <span className="text-[10px] text-stone-400 uppercase font-bold block">Stock Disponible</span>
                      <div className={`text-2xl font-black ${isLow ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-950 dark:text-emerald-100'}`}>
                        {item.stockActual} <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">{item.unidad}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-stone-400 uppercase font-bold block">Stock Mínimo</span>
                      <span className="font-mono text-xs font-bold text-stone-600 dark:text-stone-400">
                        {item.stockMinimo} {getUnidadStockMinimo(item)}
                      </span>
                    </div>
                  </div>

                  {/* Trazabilidad: Fechas Elaboración / Vencimiento & Destino */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-600 dark:text-stone-400 mt-2.5">
                    <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                      <span className="text-stone-400 block text-[10px] flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-stone-400" /> F. Fabricación:
                      </span>
                      {(() => {
                        const fechaFab = resolveFechaElaboracionProducto(item);
                        if (fechaFab) {
                          return (
                            <strong className="font-mono text-stone-800 dark:text-stone-200">
                              {formatProductDateLabel(fechaFab)}
                            </strong>
                          );
                        }
                        if (item.sinElaboracion) {
                          return (
                            <strong className="font-mono text-stone-600 dark:text-stone-400">
                              No incluye
                            </strong>
                          );
                        }
                        if (canEdit) {
                          return (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              title="Agregar fecha de fabricación o marcar No incluye"
                              className="font-mono font-bold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer text-left"
                            >
                              Sin fecha · Editar
                            </button>
                          );
                        }
                        return (
                          <strong className="font-mono text-stone-500 dark:text-stone-400">
                            No incluye
                          </strong>
                        );
                      })()}
                    </div>
                    <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                      <span className="text-stone-400 block text-[10px] flex items-center gap-1">
                        <Clock className="w-3 h-3 text-stone-400" /> F. Vencimiento:
                      </span>
                      {(() => {
                        if (isProductoSinVencimiento(item)) {
                          return <strong className="font-mono text-stone-600 dark:text-stone-400">Sin vencimiento</strong>;
                        }
                        const dVenc = diasHastaVencimientoProducto(item);
                        const cls =
                          dVenc !== null && dVenc < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : dVenc !== null && dVenc <= 30
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-emerald-900 dark:text-emerald-200';
                        return (
                          <strong className={`font-mono ${cls}`}>
                            {formatProductDateLabel(item.fechaVencimiento, 'Sin vencimiento')}
                          </strong>
                        );
                      })()}
                    </div>
                    <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                      <span className="text-stone-400 block text-[10px]">Carencia SAG:</span>
                      {hasCarencia && (item.periodoCarenciaDias || 0) > 0 ? (
                        <strong className="text-amber-900 dark:text-amber-200">{item.periodoCarenciaDias} días</strong>
                      ) : (
                        <strong className="text-emerald-700 dark:text-emerald-400 font-bold">Exento (0d)</strong>
                      )}
                    </div>
                    <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                      <span className="text-stone-400 block text-[10px]">Reingreso REI:</span>
                      <strong className="text-stone-800 dark:text-stone-200">{item.tiempoReingresoHoras || 0} horas</strong>
                    </div>
                  </div>

                  {/* Dosis Recomendada y Ubicación en Bodega */}
                  {(() => {
                    const dosisCard = !isGenericLegacyDosis(item.dosisRecomendadaHa)
                      ? (item.dosisRecomendadaHa || '').trim()
                      : lookupDosisRecomendadaChile(
                          item.nombreComercial,
                          item.ingredienteActivo || item.composicionFertilizante,
                          item.categoriaFito || item.tipo
                        ) ||
                        (item.dosisRecomendadaHa || '').trim();
                    const ubicCard = normalizeUbicacionBodegaFito(item.ubicacionBodega);
                    return (
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-600 dark:text-stone-400 mt-1.5">
                        <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                          <span className="text-stone-400 block text-[10px]">Dosis recomendada:</span>
                          <strong className="text-emerald-950 dark:text-emerald-200 font-semibold">
                            {dosisCard || 'Según etiqueta'}
                          </strong>
                        </div>
                        <div className="p-1.5 bg-stone-50 dark:bg-stone-800/70 rounded-lg">
                          <span className="text-stone-400 block text-[10px]">Ubicación:</span>
                          <strong className="text-stone-800 dark:text-stone-200">{ubicCard}</strong>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Trazabilidad FEFO por Lote */}
                  {fefoInfo.lotesOrdenados.length > 0 && (
                    <div className="mt-2.5 p-2.5 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400">
                          Control FEFO ({fefoInfo.lotesOrdenados.length} lote{fefoInfo.lotesOrdenados.length !== 1 ? 's' : ''})
                        </span>
                        {fefoInfo.estaBloqueadoPorVencimiento ? (
                          <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            Bloqueado para receta
                          </span>
                        ) : fefoInfo.lotePrincipalFefo ? (
                          <span className="text-[10px] font-mono font-bold text-emerald-800 dark:text-emerald-300">
                            1° Consumo: {fefoInfo.lotePrincipalFefo.codigoLote}
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        {fefoInfo.lotesOrdenados.map((lote, lIdx) => {
                          const esPrimeroFefo = !lote.vencido && lote.stockActual > 0 && lIdx === 0;
                          const estadoCls = lote.vencido
                            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                            : esPrimeroFefo
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                            : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300';
                          return (
                            <div
                              key={`${item.id}-${lote.id}`}
                              className={`px-2 py-1 rounded-lg border flex items-center justify-between gap-2 ${estadoCls}`}
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-mono font-bold">{lote.codigoLote}</span>
                                <span className="mx-1 opacity-50">·</span>
                                <span className="text-[10px] opacity-85">
                                  {lote.fechaElaboracion
                                    ? `Fab ${formatProductDateLabel(lote.fechaElaboracion)}`
                                    : 'Fab No incluye'}
                                </span>
                                <span className="mx-1 opacity-50">·</span>
                                <span className="text-[10px]">
                                  {lote.sinVencimiento
                                    ? 'Sin venc.'
                                    : `Vence ${formatProductDateLabel(lote.fechaVencimiento)}`}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums font-bold">
                                <span>
                                  {lote.stockActual} {item.unidad}
                                </span>
                                {lote.vencido ? (
                                  <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-100">
                                    Vencido
                                  </span>
                                ) : esPrimeroFefo ? (
                                  <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-emerald-200 dark:bg-emerald-900 text-emerald-950 dark:text-emerald-100">
                                    FEFO 1°
                                  </span>
                                ) : lote.proximoAVencer ? (
                                  <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100">
                                    Próx.
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Destinos Autorizados */}
                <div className="mt-2.5 pt-2 border-t border-stone-100 dark:border-stone-800">
                  <span className="text-[10px] font-bold text-stone-400 uppercase block mb-1">Destinado a:</span>
                  <div className="flex flex-wrap gap-1">
                    {destinos.map((d) => {
                      const cfg = DESTINOS_CONFIG.find((c) => c.id === d);
                      return (
                        <span key={d} className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-800 flex items-center gap-1">
                          <span>{cfg?.icon}</span>
                          <span>{cfg?.label}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                {item.observaciones && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 italic mt-2 bg-stone-50 dark:bg-stone-800/70 p-1.5 rounded-lg border border-stone-100 dark:border-stone-800">
                    "{item.observaciones}"
                  </p>
                )}
              </div>

              {/* Botones de Acción */}
              {canEdit && (
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-stone-100 dark:border-stone-800 mt-3">
                  <button
                    onClick={() => {
                      setReponiendoId(item.id);
                      setCantidadReponer(
                        roundAgroDecimal(getStockMinimoEnUnidadPrincipal(item) * 2 || 10, 4)
                      );
                      setReponerModo('nuevo_lote');
                      setReponerLoteCodigo(`LT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`);
                      setReponerSinElaboracion(Boolean(item.sinElaboracion));
                      setReponerFechaElaboracion(item.sinElaboracion ? '' : getCurrentYearMonth());
                      setReponerFechaVencimiento('');
                      setReponerSinVencimiento(Boolean(item.sinVencimiento));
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
                      title="Editar producto fitosanitario"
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
              )}
            </div>
          );
        })}
      </div>

      {/* MODAL: Reposición Rápida por Lote FEFO */}
      {reponiendoId && (() => {
        const repItem = fitosanitarios.find((f) => f.id === reponiendoId);
        const repFefo = repItem ? evaluarFefoProducto(fitosanitarios, repItem.id) : null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
            <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-md border border-stone-200 dark:border-stone-800 p-5 space-y-4 text-xs">
              <div>
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                  Ingreso de Guía / Factura a Bodega Químicos (FEFO)
                </h3>
                {repItem && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    Producto: <strong className="text-stone-800 dark:text-stone-200">{repItem.nombreComercial}</strong> · Stock actual: <span className="font-mono font-bold tabular-nums">{repItem.stockActual} {repItem.unidad}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReponerModo('nuevo_lote')}
                  className={`p-2.5 rounded-xl border text-left font-bold cursor-pointer transition-colors ${
                    reponerModo === 'nuevo_lote'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-100'
                      : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <div>Ingresar Nuevo Lote FEFO</div>
                  <div className="text-[10px] font-normal opacity-80 mt-0.5">Lote y fecha de vencimiento propios</div>
                </button>
                <button
                  type="button"
                  onClick={() => setReponerModo('sumar_lote')}
                  className={`p-2.5 rounded-xl border text-left font-bold cursor-pointer transition-colors ${
                    reponerModo === 'sumar_lote'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-100'
                      : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <div>Sumar al Lote Actual</div>
                  <div className="text-[10px] font-normal opacity-80 mt-0.5 font-mono truncate">
                    {repFefo?.lotePrincipalFefo?.codigoLote || repItem?.lote || 'Lote vigente'}
                  </div>
                </button>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Cantidad a Ingresar ({repItem?.unidad || 'unidad'}):
                </label>
                <NumericInput
                  step="any"
                  value={cantidadReponer}
                  onValueChange={setCantidadReponer}
                  placeholder="ej. 2,985"
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-base text-emerald-900 dark:text-emerald-200 tabular-nums"
                  min="0.0001"
                  required
                />
              </div>

              {reponerModo === 'nuevo_lote' && (
                <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-700 space-y-2.5">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      N° de Lote del Envase:
                    </label>
                    <input
                      type="text"
                      value={reponerLoteCodigo}
                      onChange={(e) => setReponerLoteCodigo(e.target.value)}
                      placeholder="ej. LT-2609B"
                      className="w-full p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        F. Fabricación:
                      </label>
                      {reponerSinElaboracion ? (
                        <div className="p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg font-mono text-stone-500">
                          No incluye fabricación
                        </div>
                      ) : (
                        <input
                          type="month"
                          value={reponerFechaElaboracion}
                          onChange={(e) => setReponerFechaElaboracion(e.target.value)}
                          className="w-full p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                        />
                      )}
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        F. Vencimiento:
                      </label>
                      {reponerSinVencimiento ? (
                        <div className="p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg font-mono text-stone-500">
                          Sin vencimiento
                        </div>
                      ) : (
                        <input
                          type="month"
                          value={reponerFechaVencimiento}
                          onChange={(e) => setReponerFechaVencimiento(e.target.value)}
                          className="w-full p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-200"
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-stone-700 dark:text-stone-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reponerSinElaboracion}
                        onChange={(e) => {
                          setReponerSinElaboracion(e.target.checked);
                          if (e.target.checked) setReponerFechaElaboracion('');
                        }}
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-700"
                      />
                      <span>No incluye fecha de fabricación</span>
                    </label>
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-stone-700 dark:text-stone-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reponerSinVencimiento}
                        onChange={(e) => {
                          setReponerSinVencimiento(e.target.checked);
                          if (e.target.checked) setReponerFechaVencimiento('');
                        }}
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-700"
                      />
                      <span>Sin fecha de vencimiento</span>
                    </label>
                  </div>
                </div>
              )}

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
                  disabled={cantidadReponer === '' || Number(cantidadReponer) <= 0}
                  onClick={() => handleConfirmarReposicion(reponiendoId)}
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirmar Ingreso
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Nuevo Producto Fitosanitario / Fertilizante */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-emerald-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-emerald-400" />
                Registrar Fitosanitario o Fertilizante
              </h3>
              <button onClick={() => setIsNewModalOpen(false)} className="text-emerald-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleGuardarNuevo} className="p-5 space-y-3.5 text-xs max-h-[85vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Categoría del Producto:</label>
                  <select
                    value={formFito.categoriaFito}
                    onChange={(e) => {
                      const nextCat = e.target.value as CategoriaFitosanitario;
                      const isSinRegCat =
                        nextCat === 'enmienda' ||
                        nextCat === 'desinfectante' ||
                        nextCat === 'protector_poda' ||
                        nextCat === 'otro_kiwi';
                      const nextExempt =
                        nextCat === 'fertilizante' ||
                        isSinRegCat ||
                        nextCat === 'coadyuvante' ||
                        nextCat === 'bioestimulante';
                      setFormFito((prev) => {
                        const kiwiEval = evaluateAutorizacionKiwiPorTexto(
                          prev.nombreComercial,
                          nextCat === 'fertilizante'
                            ? prev.composicionFertilizante
                            : prev.ingredienteActivo,
                          nextCat
                        );
                        const currSagLow = prev.numeroRegistroSAG.trim().toLowerCase();
                        const nextSag = isSinRegCat
                          ? (!currSagLow || currSagLow === 'sag' || currSagLow === 'sag f-')
                            ? 'Sin registro (Uso Huerto)'
                            : prev.numeroRegistroSAG
                          : currSagLow.startsWith('sin registro')
                          ? nextCat === 'fertilizante'
                            ? 'SAG F-'
                            : 'SAG '
                          : prev.numeroRegistroSAG;
                        return {
                          ...prev,
                          categoriaFito: nextCat,
                          numeroRegistroSAG: nextSag,
                          tieneCarencia: !nextExempt,
                          periodoCarenciaDias: nextExempt ? 0 : (prev.periodoCarenciaDias || 7),
                          tiempoReingresoHoras:
                            nextCat === 'desinfectante' || nextCat === 'otro_kiwi' || nextCat === 'enmienda'
                              ? 0
                              : nextExempt
                              ? 4
                              : (prev.tiempoReingresoHoras || 12),
                          sinVencimiento:
                            nextCat === 'enmienda' || nextCat === 'desinfectante' ? true : prev.sinVencimiento,
                          ...(!kiwiManualOverride
                            ? {
                                autorizadoKiwi: kiwiEval.autorizadoKiwi,
                                estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
                                autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
                              }
                            : {}),
                        };
                      });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-emerald-900 dark:text-emerald-200"
                  >
                    <option value="herbicida">Herbicida</option>
                    <option value="fungicida">Fungicida</option>
                    <option value="acaricida">Acaricida</option>
                    <option value="insecticida">Insecticida</option>
                    <option value="coadyuvante">Coadyuvante</option>
                    <option value="bactericida">Bactericida</option>
                    <option value="bioestimulante">Bioestimulante</option>
                    <option value="fitorregulador">Fitorregulador</option>
                    <option value="fungicida_bactericida">Fungicida + Bactericida</option>
                    <option value="elicitor_psa">Elicitor PSA</option>
                    <option value="desinfectante">Desinfectante (Tijeras / Equipos)</option>
                    <option value="protector_poda">Protector / Pasta de Poda</option>
                    <option value="enmienda">Enmienda</option>
                    <option value="fertilizante">Fertilizante</option>
                    <option value="otro_kiwi">Otros Productos Kiwi (Libre)</option>
                  </select>
                </div>

                <div className="relative">
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre Comercial:</label>
                  <input
                    type="text"
                    value={formFito.nombreComercial}
                    onChange={(e) => setFormFito({ ...formFito, nombreComercial: e.target.value })}
                    onFocus={() => {
                      if (sagSuggestions.length > 0) {
                        setShowSagDropdown(true);
                      }
                    }}
                    onBlur={() => setTimeout(() => setShowSagDropdown(false), 180)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    placeholder="ej. Switch, Erger, Kelpak, Surround, Permanganato o N° SAG"
                    autoComplete="off"
                    required
                  />
                  <SagAutocompleteList
                    items={sagSuggestions}
                    visible={showSagDropdown}
                    isSearching={isSearchingSag}
                    onSelect={(item) => handleSelectSagSuggestion(item, true)}
                  />
                </div>
              </div>

              {/* Si es Fertilizante: Estado (Líquido/Granulado), Solubilidad (Soluble/No soluble) y Composición */}
              {formFito.categoriaFito === 'fertilizante' ? (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800/80 space-y-2.5">
                  <div className="font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5 text-xs">
                    <Leaf className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Especificaciones Exclusivas de Fertilizante
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Estado Físico:</label>
                      <select
                        value={formFito.estadoFertilizante}
                        onChange={(e) => setFormFito({ ...formFito, estadoFertilizante: e.target.value as any })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                      >
                        <option value="liquido">Líquido</option>
                        <option value="granulado">Granulado</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Solubilidad:</label>
                      <select
                        value={formFito.solubilidadFertilizante}
                        onChange={(e) => setFormFito({ ...formFito, solubilidadFertilizante: e.target.value as any })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                      >
                        <option value="soluble">Soluble (Fertirriego / Foliar)</option>
                        <option value="no_soluble">No Soluble (Aplicación al suelo)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block font-bold text-stone-700 dark:text-stone-300">
                        Composición del Fertilizante (N-P-K y elementos):
                      </label>
                      <div className="flex items-center gap-1.5">
                        {isLookingUpIngrediente && (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 animate-pulse">
                            Buscando...
                          </span>
                        )}
                        {!isLookingUpIngrediente && autoIngredienteSource && (
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            ✓ Automático
                          </span>
                        )}
                        {formFito.nombreComercial.trim().length >= 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              setIngredienteManualOverride(false);
                              setCarenciaManualOverride(false);
                              void triggerIngredienteLookup();
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 dark:hover:bg-emerald-800 cursor-pointer"
                            title="Detectar composición automáticamente según el nombre comercial"
                          >
                            <Wand2 className="w-2.5 h-2.5" />
                            Autodetectar
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={formFito.composicionFertilizante}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIngredienteManualOverride(val.trim() !== '');
                        setFormFito({ ...formFito, composicionFertilizante: val });
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-medium dark:text-stone-100"
                      placeholder="ej. N 15.5% + CaO 26.5% o 21-0-0 + 24S"
                      required
                    />
                  </div>
                </div>
              ) : (
                /* Para Fitosanitarios / Enmiendas: Ingrediente Activo o Composición */
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-bold text-stone-700 dark:text-stone-300">
                      {formFito.categoriaFito === 'enmienda'
                        ? 'Ingrediente Activo / Composición Mineral:'
                        : 'Ingrediente Activo:'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      {isLookingUpIngrediente && (
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 animate-pulse">
                          Buscando ingrediente activo...
                        </span>
                      )}
                      {!isLookingUpIngrediente && autoIngredienteSource && (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {autoIngredienteSource === 'sag_oficial'
                            ? '✓ Registro Oficial SAG'
                            : '✓ Autocompletado'}
                        </span>
                      )}
                      {formFito.nombreComercial.trim().length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIngredienteManualOverride(false);
                            setCarenciaManualOverride(false);
                            void triggerIngredienteLookup();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 dark:hover:bg-emerald-800 cursor-pointer"
                          title="Detectar ingrediente activo automáticamente según el nombre comercial"
                        >
                          <Wand2 className="w-2.5 h-2.5" />
                          Autodetectar
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={formFito.ingredienteActivo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngredienteManualOverride(val.trim() !== '');
                      setFormFito({ ...formFito, ingredienteActivo: val });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    placeholder={
                      formFito.categoriaFito === 'enmienda'
                        ? 'ej. Sulfato de Calcio (Yeso Agrícola) 92%, Carbonato de Calcio'
                        : 'Se completa automáticamente al escribir el nombre comercial...'
                    }
                    required
                  />
                </div>
              )}

              {/* Fechas de Fabricación y Vencimiento (Mes/Año por defecto + opción No incluye / Sin vencimiento) */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formFito.sinElaboracion}
                        onChange={(e) =>
                          setFormFito({
                            ...formFito,
                            sinElaboracion: e.target.checked,
                            fechaElaboracion: e.target.checked ? '' : formFito.fechaElaboracion,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>No incluye fecha de fabricación</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formFito.sinVencimiento}
                        onChange={(e) =>
                          setFormFito({
                            ...formFito,
                            sinVencimiento: e.target.checked,
                            fechaVencimiento: e.target.checked ? '' : formFito.fechaVencimiento,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>Sin fecha de vencimiento (no vence)</span>
                    </label>
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usarDiaExacto}
                      onChange={(e) => {
                        const exact = e.target.checked;
                        setUsarDiaExacto(exact);
                        setFormFito((prev) => ({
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
                      Fecha de Fabricación / Elaboración {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formFito.sinElaboracion ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        No incluye fabricación (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formFito.fechaElaboracion}
                        onChange={(e) => setFormFito({ ...formFito, fechaElaboracion: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha de Vencimiento {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formFito.sinVencimiento ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        Sin vencimiento (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formFito.fechaVencimiento}
                        onChange={(e) => setFormFito({ ...formFito, fechaVencimiento: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-200"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Destino del Producto (Kiwi, Quinta Frutal, Vivero, Casa Patronal, Fundo Los Castaños) */}
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Destinado a (selecciona los aplicables):</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {DESTINOS_CONFIG.map((d) => {
                    const isChecked = formFito.destinosUso.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleToggleDestino(d.id)}
                        className={`p-2 rounded-xl border text-center font-bold text-xs flex flex-col items-center gap-1 cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-600 text-emerald-950 dark:text-emerald-100 ring-1 ring-emerald-300'
                            : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-800/70'
                        }`}
                      >
                        <span className="text-base">{d.icon}</span>
                        <span>{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Etiqueta de Autorización en Kiwi */}
              <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950 dark:text-emerald-100 text-xs flex items-center gap-1.5">
                    🥝 Etiqueta de Uso Autorizado en Kiwi (SAG / Exportadora)
                  </span>
                  <select
                    value={formFito.estadoAutorizacionKiwi}
                    onChange={(e) => {
                      const val = e.target.value as EstadoAutorizacionKiwi;
                      setKiwiManualOverride(true);
                      setFormFito({
                        ...formFito,
                        estadoAutorizacionKiwi: val,
                        autorizadoKiwi: val === 'autorizado' || val === 'exento',
                        autorizadoKiwiDetalle: `${MANUAL_KIWI_PREFIX} Clasificación ajustada manualmente por el encargado.`,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-emerald-300 dark:border-emerald-700 font-bold text-xs text-emerald-900 dark:text-emerald-200"
                  >
                    <option value="autorizado">✓ Autorizado en Kiwi</option>
                    <option value="exento">✓ Apto Kiwi (Exento: Desinfectante / Pasta Poda / Nutrición)</option>
                    <option value="revisar_etiqueta">⚠ Revisar etiqueta SAG en Kiwi</option>
                    <option value="no_autorizado">✕ No autorizado / Prohibido</option>
                  </select>
                </div>
                {formFito.autorizadoKiwiDetalle && (
                  <p className="text-[11px] text-emerald-900/90 dark:text-emerald-200/90">
                    {formFito.autorizadoKiwiDetalle}
                  </p>
                )}
              </div>

              {/* Registro SAG, Fabricante y Lote */}
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-stone-700 dark:text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formFito.numeroRegistroSAG.toLowerCase().includes('sin registro')}
                    onChange={(e) => {
                      const sinReg = e.target.checked;
                      setFormFito((prev) => ({
                        ...prev,
                        numeroRegistroSAG: sinReg
                          ? 'Sin registro (Uso Huerto)'
                          : prev.categoriaFito === 'fertilizante'
                          ? 'SAG F-'
                          : 'SAG ',
                      }));
                    }}
                    className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                  />
                  <span>No requiere N° Registro SAG (Desinfectante de tijeras / Pasta de poda / Otros productos de kiwi)</span>
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">N° Registro SAG:</label>
                    <input
                      type="text"
                      value={formFito.numeroRegistroSAG}
                      onChange={(e) => setFormFito({ ...formFito, numeroRegistroSAG: e.target.value })}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      placeholder="SAG XXXX o Sin registro"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Fabricante / Proveedor:</label>
                    <input
                      type="text"
                      value={formFito.fabricante}
                      onChange={(e) => setFormFito({ ...formFito, fabricante: e.target.value })}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      placeholder="ej. Anasac, Bayer o Uso Huerto"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">N° de Lote:</label>
                    <input
                      type="text"
                      value={formFito.lote}
                      onChange={(e) => setFormFito({ ...formFito, lote: e.target.value })}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    />
                  </div>
                </div>
              </div>

              {/* Stock Total, Mínimo y Unidades de Medida */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Stock Inicial (Total):</label>
                    <NumericInput
                      step="any"
                      min="0"
                      value={formFito.stockActual}
                      onValueChange={(val) => setFormFito({ ...formFito, stockActual: val })}
                      placeholder="ej. 2,985"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100 tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad del Total:</label>
                    <select
                      value={formFito.unidad}
                      onChange={(e) => {
                        const nextUnidad = e.target.value as 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
                        setFormFito((prev) => ({
                          ...prev,
                          unidad: nextUnidad,
                          unidadStockMinimo: unidadMinManualOverride ? prev.unidadStockMinimo : nextUnidad,
                        }));
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-emerald-950 dark:text-emerald-100"
                    >
                      <option value="Kg">Kg</option>
                      <option value="Litros">Litros</option>
                      <option value="cc">cc</option>
                      <option value="ml">ml</option>
                      <option value="gramos">gramos</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Stock Mínimo deseado:</label>
                    <NumericInput
                      step="any"
                      min="0"
                      value={formFito.stockMinimo}
                      onValueChange={(val) => setFormFito({ ...formFito, stockMinimo: val })}
                      placeholder="ej. 500"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100 tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad del Mínimo:</label>
                    <select
                      value={formFito.unidadStockMinimo}
                      onChange={(e) => {
                        setUnidadMinManualOverride(true);
                        setFormFito({
                          ...formFito,
                          unidadStockMinimo: e.target.value as 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos',
                        });
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-emerald-950 dark:text-emerald-100"
                    >
                      <option value="Kg">Kg</option>
                      <option value="Litros">Litros</option>
                      <option value="cc">cc</option>
                      <option value="ml">ml</option>
                      <option value="gramos">gramos</option>
                    </select>
                  </div>
                </div>

                {formFito.unidadStockMinimo !== formFito.unidad && Number(formFito.stockMinimo) > 0 && (() => {
                  const eq = convertirCantidadInsumo(
                    Number(formFito.stockMinimo),
                    formFito.unidadStockMinimo,
                    formFito.unidad
                  );
                  return eq !== null ? (
                    <div className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
                      Equivalencia para alerta de stock: {roundAgroDecimal(eq, 4)} {formFito.unidad}
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300">
                      Nota: {formFito.unidadStockMinimo} y {formFito.unidad} son magnitudes distintas (masa vs volumen); usa unidades compatibles para la alerta automática.
                    </div>
                  );
                })()}
              </div>

              {/* Carencia SAG y Reingreso */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-stone-800 dark:text-stone-200">
                    <input
                      type="checkbox"
                      checked={formFito.tieneCarencia}
                      onChange={(e) => {
                        setCarenciaManualOverride(true);
                        setCarenciaAutoDetected(false);
                        setFormFito({
                          ...formFito,
                          tieneCarencia: e.target.checked,
                          periodoCarenciaDias: e.target.checked ? (formFito.periodoCarenciaDias || 7) : 0
                        });
                      }}
                      className="w-4 h-4 rounded text-emerald-700 dark:text-emerald-400 cursor-pointer bg-white dark:bg-stone-800"
                    />
                    <span>¿Tiene período de carencia (LMR SAG)?</span>
                  </label>
                  {carenciaAutoDetected && (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ Ref. Kiwi/SAG (editable según etiqueta)
                    </span>
                  )}
                </div>

                {formFito.tieneCarencia ? (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Carencia SAG (Días LMR):</label>
                      <NumericInput
                        integer
                        min="1"
                        value={formFito.periodoCarenciaDias}
                        onValueChange={(val) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormFito({ ...formFito, periodoCarenciaDias: val });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-amber-900 dark:text-amber-200"
                        placeholder="ej. 7, 14 días"
                        required={formFito.tieneCarencia}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Reingreso (Horas REI):</label>
                      <NumericInput
                        integer
                        min="0"
                        value={formFito.tiempoReingresoHoras}
                        onValueChange={(val) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormFito({ ...formFito, tiempoReingresoHoras: val });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg border border-emerald-200 dark:border-emerald-800/80 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
                      ✓ Producto <strong>Exento de Carencia SAG (0 días)</strong>. Válido para fertilizantes, enmiendas, bioestimulantes, coadyuvantes u orgánicos sin LMR.
                    </div>
                    <div className="max-w-xs">
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Reingreso (Horas REI):</label>
                      <NumericInput
                        integer
                        min="0"
                        value={formFito.tiempoReingresoHoras}
                        onValueChange={(val) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormFito({ ...formFito, tiempoReingresoHoras: val });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Dosis Recomendada (Etiqueta / Ha):
                  </label>
                  <input
                    type="text"
                    value={formFito.dosisRecomendadaHa}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDosisManualOverride(val.trim() !== '');
                      setFormFito({ ...formFito, dosisRecomendadaHa: val });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    placeholder="ej. 0.8 - 1.0 kg/ha o 150 cc/hL"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Ubicación en Bodega:
                  </label>
                  <input
                    type="text"
                    value={formFito.ubicacionBodega}
                    onChange={(e) => setFormFito({ ...formFito, ubicacionBodega: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    placeholder="Bodega Fitosanitaria"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones:</label>
                <textarea
                  value={formFito.observaciones}
                  onChange={(e) => setFormFito({ ...formFito, observaciones: e.target.value })}
                  rows={2}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  placeholder="Detalles sobre mezcla, advertencias toxicológicas, compatibilidad..."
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
                  Guardar en Bodega Fitosanitarios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Editar Producto Fitosanitario (100% Editable) */}
      {isEditModalOpen && editingInsumo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-stone-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" />
                Editar Fitosanitario: {editingInsumo.nombreComercial}
              </h3>
              <button onClick={() => setIsEditModalOpen(false)} className="text-stone-300 hover:text-white cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleGuardarEdicion} className="p-5 space-y-3.5 text-xs max-h-[85vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Categoría del Producto:</label>
                  <select
                    value={formFito.categoriaFito}
                    onChange={(e) => {
                      const nextCat = e.target.value as CategoriaFitosanitario;
                      setFormFito((prev) => {
                        const kiwiEval = evaluateAutorizacionKiwiPorTexto(
                          prev.nombreComercial,
                          nextCat === 'fertilizante'
                            ? prev.composicionFertilizante
                            : prev.ingredienteActivo,
                          nextCat
                        );
                        return {
                          ...prev,
                          categoriaFito: nextCat,
                          ...(!kiwiManualOverride
                            ? {
                                autorizadoKiwi: kiwiEval.autorizadoKiwi,
                                estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
                                autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
                              }
                            : {}),
                        };
                      });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-emerald-900 dark:text-emerald-200"
                  >
                    <option value="herbicida">Herbicida</option>
                    <option value="fungicida">Fungicida</option>
                    <option value="acaricida">Acaricida</option>
                    <option value="insecticida">Insecticida</option>
                    <option value="coadyuvante">Coadyuvante</option>
                    <option value="bactericida">Bactericida</option>
                    <option value="bioestimulante">Bioestimulante</option>
                    <option value="fitorregulador">Fitorregulador</option>
                    <option value="fungicida_bactericida">Fungicida + Bactericida</option>
                    <option value="elicitor_psa">Elicitor PSA</option>
                    <option value="desinfectante">Desinfectante (Tijeras / Equipos)</option>
                    <option value="protector_poda">Protector / Pasta de Poda</option>
                    <option value="enmienda">Enmienda</option>
                    <option value="fertilizante">Fertilizante</option>
                    <option value="otro_kiwi">Otros Productos Kiwi (Libre)</option>
                  </select>
                </div>

                <div className="relative">
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre Comercial:</label>
                  <input
                    type="text"
                    value={formFito.nombreComercial}
                    onChange={(e) => setFormFito({ ...formFito, nombreComercial: e.target.value })}
                    onFocus={() => {
                      if (sagSuggestions.length > 0) {
                        setShowSagDropdown(true);
                      }
                    }}
                    onBlur={() => setTimeout(() => setShowSagDropdown(false), 180)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    autoComplete="off"
                    required
                  />
                  <SagAutocompleteList
                    items={sagSuggestions}
                    visible={showSagDropdown}
                    isSearching={isSearchingSag}
                    onSelect={(item) => handleSelectSagSuggestion(item, false)}
                  />
                </div>
              </div>

              {/* Si es Fertilizante */}
              {formFito.categoriaFito === 'fertilizante' ? (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800/80 space-y-2.5">
                  <div className="font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5 text-xs">
                    <Leaf className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Especificaciones Exclusivas de Fertilizante
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Estado Físico:</label>
                      <select
                        value={formFito.estadoFertilizante}
                        onChange={(e) => setFormFito({ ...formFito, estadoFertilizante: e.target.value as any })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                      >
                        <option value="liquido">Líquido</option>
                        <option value="granulado">Granulado</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Solubilidad:</label>
                      <select
                        value={formFito.solubilidadFertilizante}
                        onChange={(e) => setFormFito({ ...formFito, solubilidadFertilizante: e.target.value as any })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                      >
                        <option value="soluble">Soluble (Fertirriego / Foliar)</option>
                        <option value="no_soluble">No Soluble (Aplicación al suelo)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block font-bold text-stone-700 dark:text-stone-300">Composición del Fertilizante:</label>
                      <div className="flex items-center gap-1.5">
                        {isLookingUpIngrediente && (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 animate-pulse">
                            Buscando...
                          </span>
                        )}
                        {formFito.nombreComercial.trim().length >= 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              setIngredienteManualOverride(false);
                              void triggerIngredienteLookup();
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 dark:hover:bg-emerald-800 cursor-pointer"
                          >
                            <Wand2 className="w-2.5 h-2.5" />
                            Autodetectar
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={formFito.composicionFertilizante}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIngredienteManualOverride(val.trim() !== '');
                        setFormFito({ ...formFito, composicionFertilizante: val });
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-medium dark:text-stone-100"
                      required
                    />
                  </div>
                </div>
              ) : (
                /* Ingrediente Activo / Composición */
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-bold text-stone-700 dark:text-stone-300">
                      {formFito.categoriaFito === 'enmienda'
                        ? 'Ingrediente Activo / Composición Mineral:'
                        : 'Ingrediente Activo:'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      {isLookingUpIngrediente && (
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 animate-pulse">
                          Buscando ingrediente activo...
                        </span>
                      )}
                      {!isLookingUpIngrediente && autoIngredienteSource && (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {autoIngredienteSource === 'sag_oficial'
                            ? '✓ Registro Oficial SAG'
                            : '✓ Autocompletado'}
                        </span>
                      )}
                      {formFito.nombreComercial.trim().length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIngredienteManualOverride(false);
                            setCarenciaManualOverride(false);
                            void triggerIngredienteLookup();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 dark:hover:bg-emerald-800 cursor-pointer"
                        >
                          <Wand2 className="w-2.5 h-2.5" />
                          Autodetectar
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={formFito.ingredienteActivo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngredienteManualOverride(val.trim() !== '');
                      setFormFito({ ...formFito, ingredienteActivo: val });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    required
                  />
                </div>
              )}

              {/* Fechas de Fabricación y Vencimiento */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formFito.sinElaboracion}
                        onChange={(e) =>
                          setFormFito({
                            ...formFito,
                            sinElaboracion: e.target.checked,
                            fechaElaboracion: e.target.checked ? '' : formFito.fechaElaboracion,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>No incluye fecha de fabricación</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formFito.sinVencimiento}
                        onChange={(e) =>
                          setFormFito({
                            ...formFito,
                            sinVencimiento: e.target.checked,
                            fechaVencimiento: e.target.checked ? '' : formFito.fechaVencimiento,
                          })
                        }
                        className="rounded border-stone-300 dark:border-stone-700 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-stone-800"
                      />
                      <span>Sin fecha de vencimiento (no vence)</span>
                    </label>
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usarDiaExacto}
                      onChange={(e) => {
                        const exact = e.target.checked;
                        setUsarDiaExacto(exact);
                        setFormFito((prev) => ({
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
                      Fecha de Fabricación / Elaboración {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formFito.sinElaboracion ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        No incluye fabricación (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formFito.fechaElaboracion}
                        onChange={(e) => setFormFito({ ...formFito, fechaElaboracion: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha de Vencimiento {usarDiaExacto ? '(Día/Mes/Año)' : '(Mes/Año)'}:
                    </label>
                    {formFito.sinVencimiento ? (
                      <div className="w-full p-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-stone-500 dark:text-stone-400">
                        Sin vencimiento (No aplica)
                      </div>
                    ) : (
                      <input
                        type={usarDiaExacto ? 'date' : 'month'}
                        value={formFito.fechaVencimiento}
                        onChange={(e) => setFormFito({ ...formFito, fechaVencimiento: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-200"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Destinos */}
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Destinado a:</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {DESTINOS_CONFIG.map((d) => {
                    const isChecked = formFito.destinosUso.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleToggleDestino(d.id)}
                        className={`p-2 rounded-xl border text-center font-bold text-xs flex flex-col items-center gap-1 cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-600 text-emerald-950 dark:text-emerald-100 ring-1 ring-emerald-300'
                            : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-800/70'
                        }`}
                      >
                        <span className="text-base">{d.icon}</span>
                        <span>{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Etiqueta de Autorización en Kiwi */}
              <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950 dark:text-emerald-100 text-xs flex items-center gap-1.5">
                    🥝 Etiqueta de Uso Autorizado en Kiwi (SAG / Exportadora)
                  </span>
                  <select
                    value={formFito.estadoAutorizacionKiwi}
                    onChange={(e) => {
                      const val = e.target.value as EstadoAutorizacionKiwi;
                      setKiwiManualOverride(true);
                      setFormFito({
                        ...formFito,
                        estadoAutorizacionKiwi: val,
                        autorizadoKiwi: val === 'autorizado' || val === 'exento',
                        autorizadoKiwiDetalle: `${MANUAL_KIWI_PREFIX} Clasificación ajustada manualmente por el encargado.`,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-emerald-300 dark:border-emerald-700 font-bold text-xs text-emerald-900 dark:text-emerald-200"
                  >
                    <option value="autorizado">✓ Autorizado en Kiwi</option>
                    <option value="exento">✓ Apto Kiwi (Exento: Desinfectante / Pasta Poda / Nutrición)</option>
                    <option value="revisar_etiqueta">⚠ Revisar etiqueta SAG en Kiwi</option>
                    <option value="no_autorizado">✕ No autorizado / Prohibido</option>
                  </select>
                </div>
                {formFito.autorizadoKiwiDetalle && (
                  <p className="text-[11px] text-emerald-900/90 dark:text-emerald-200/90">
                    {formFito.autorizadoKiwiDetalle}
                  </p>
                )}
              </div>

              {/* Registro SAG, Fabricante y Lote */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">N° Registro SAG:</label>
                  <input
                    type="text"
                    value={formFito.numeroRegistroSAG}
                    onChange={(e) => setFormFito({ ...formFito, numeroRegistroSAG: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Fabricante:</label>
                  <input
                    type="text"
                    value={formFito.fabricante}
                    onChange={(e) => setFormFito({ ...formFito, fabricante: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">N° Lote:</label>
                  <input
                    type="text"
                    value={formFito.lote}
                    onChange={(e) => setFormFito({ ...formFito, lote: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
              </div>

              {/* Gestor Multi-Lote FEFO */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-stone-900 dark:text-stone-100">
                      Gestión de Lotes y Vencimientos (FEFO)
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400">
                      Si el producto tiene varios lotes con distinto vencimiento, adminístralos aquí para descuento automático FEFO.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const sinElabActual = formFito.sinElaboracion || !formFito.fechaElaboracion.trim();
                      const sinVencActual = formFito.sinVencimiento || !formFito.fechaVencimiento.trim();
                      const baseList: LoteInsumoBodega[] =
                        editingLotes.length > 0
                          ? editingLotes.map((l, idx) =>
                              idx === 0 && editingLotes.length === 1
                                ? {
                                    ...l,
                                    codigoLote: formFito.lote.trim() || l.codigoLote,
                                    sinElaboracion: sinElabActual,
                                    fechaElaboracion: sinElabActual ? undefined : formFito.fechaElaboracion.trim(),
                                    fechaVencimiento: sinVencActual ? undefined : formFito.fechaVencimiento.trim(),
                                    sinVencimiento: sinVencActual,
                                    stockActual: Math.max(0, roundAgroDecimal(Number(formFito.stockActual) || 0, 4)),
                                  }
                                : l
                            )
                          : [
                              {
                                id: `${editingInsumo.id}-lote-1`,
                                codigoLote: formFito.lote.trim() || 'LOTE-BASE',
                                sinElaboracion: sinElabActual,
                                fechaElaboracion: sinElabActual ? undefined : formFito.fechaElaboracion.trim(),
                                fechaVencimiento: sinVencActual ? undefined : formFito.fechaVencimiento.trim(),
                                sinVencimiento: sinVencActual,
                                stockActual: Math.max(0, roundAgroDecimal(Number(formFito.stockActual) || 0, 4)),
                              },
                            ];
                      const nuevo: LoteInsumoBodega = {
                        id: `lot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                        codigoLote: `LT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${baseList.length + 1}`,
                        sinElaboracion: formFito.sinElaboracion,
                        fechaElaboracion: formFito.sinElaboracion ? undefined : getCurrentYearMonth(),
                        fechaVencimiento: '',
                        sinVencimiento: false,
                        stockActual: 0,
                        fechaIngreso: new Date().toISOString().split('T')[0],
                      };
                      const nextLotes = [...baseList, nuevo];
                      setEditingLotes(nextLotes);
                    }}
                    className="px-2.5 py-1 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Nuevo Lote</span>
                  </button>
                </div>

                {editingLotes.length > 1 && (
                  <div className="space-y-2">
                    {editingLotes.map((lot, idx) => {
                      const vencido = !lot.sinVencimiento && lot.fechaVencimiento && (evaluarFefoProducto([{ ...editingInsumo, lotes: [lot] }], editingInsumo.id).lotesVencidosConStock.length > 0);
                      const syncEditingLotes = (nextList: LoteInsumoBodega[]) => {
                        setEditingLotes(nextList);
                        const total = roundAgroDecimal(
                          nextList.reduce((acc, x) => acc + (Number(x.stockActual) || 0), 0),
                          4
                        );
                        const ordenados = ordenarLotesFefo(nextList, editingInsumo.id);
                        const first = ordenados[0];
                        setFormFito((prev) => ({
                          ...prev,
                          stockActual: total,
                          lote: first?.codigoLote || prev.lote,
                          sinElaboracion: first ? Boolean(first.sinElaboracion || !first.fechaElaboracion) : prev.sinElaboracion,
                          fechaElaboracion:
                            first && !first.sinElaboracion && first.fechaElaboracion
                              ? usarDiaExacto
                                ? toDayValue(first.fechaElaboracion)
                                : toMonthValue(first.fechaElaboracion)
                              : '',
                          sinVencimiento: first ? Boolean(first.sinVencimiento) : prev.sinVencimiento,
                          fechaVencimiento: first && !first.sinVencimiento ? (first.fechaVencimiento || '') : '',
                        }));
                      };
                      return (
                        <div
                          key={lot.id}
                          className={`p-2 rounded-lg border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${
                            vencido
                              ? 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
                              : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold text-stone-500 mb-0.5">Código Lote:</label>
                            <input
                              type="text"
                              value={lot.codigoLote}
                              onChange={(e) => {
                                const next = editingLotes.map((x, i) =>
                                  i === idx ? { ...x, codigoLote: e.target.value } : x
                                );
                                syncEditingLotes(next);
                              }}
                              className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded font-mono text-[11px] dark:text-stone-100"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold text-stone-500 mb-0.5">Fabricación:</label>
                            <div className="flex items-center gap-1.5">
                              {lot.sinElaboracion ? (
                                <span className="text-[11px] font-mono text-stone-500">No incluye</span>
                              ) : (
                                <input
                                  type="month"
                                  value={toMonthValue(lot.fechaElaboracion)}
                                  onChange={(e) => {
                                    const next = editingLotes.map((x, i) =>
                                      i === idx
                                        ? { ...x, fechaElaboracion: e.target.value, sinElaboracion: false }
                                        : x
                                    );
                                    syncEditingLotes(next);
                                  }}
                                  className="w-full p-1 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded font-mono text-[11px] dark:text-stone-100"
                                />
                              )}
                              <label className="flex items-center gap-1 text-[10px] text-stone-500 cursor-pointer shrink-0">
                                <input
                                  type="checkbox"
                                  checked={Boolean(lot.sinElaboracion)}
                                  onChange={(e) => {
                                    const next = editingLotes.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            sinElaboracion: e.target.checked,
                                            fechaElaboracion: e.target.checked ? undefined : x.fechaElaboracion,
                                          }
                                        : x
                                    );
                                    syncEditingLotes(next);
                                  }}
                                />
                                <span>N/A</span>
                              </label>
                            </div>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold text-stone-500 mb-0.5">Vencimiento:</label>
                            <div className="flex items-center gap-1.5">
                              {lot.sinVencimiento ? (
                                <span className="text-[11px] font-mono text-stone-500">Sin venc.</span>
                              ) : (
                                <input
                                  type="month"
                                  value={toMonthValue(lot.fechaVencimiento)}
                                  onChange={(e) => {
                                    const next = editingLotes.map((x, i) =>
                                      i === idx
                                        ? { ...x, fechaVencimiento: e.target.value, sinVencimiento: false }
                                        : x
                                    );
                                    syncEditingLotes(next);
                                  }}
                                  className="w-full p-1 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded font-mono text-[11px] dark:text-stone-100"
                                />
                              )}
                              <label className="flex items-center gap-1 text-[10px] text-stone-500 cursor-pointer shrink-0">
                                <input
                                  type="checkbox"
                                  checked={Boolean(lot.sinVencimiento)}
                                  onChange={(e) => {
                                    const next = editingLotes.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            sinVencimiento: e.target.checked,
                                            fechaVencimiento: e.target.checked ? undefined : x.fechaVencimiento,
                                          }
                                        : x
                                    );
                                    syncEditingLotes(next);
                                  }}
                                />
                                <span>N/A</span>
                              </label>
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                              Stock ({formFito.unidad}):
                            </label>
                            <NumericInput
                              step="any"
                              min="0"
                              value={lot.stockActual}
                              onChangeNumber={(val) => {
                                const next = editingLotes.map((x, i) =>
                                  i === idx ? { ...x, stockActual: Math.max(0, val) } : x
                                );
                                syncEditingLotes(next);
                              }}
                              className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded font-mono font-bold text-[11px] tabular-nums dark:text-stone-100"
                            />
                          </div>
                          <div className="sm:col-span-1 flex justify-end pt-3 sm:pt-0">
                            <button
                              type="button"
                              onClick={() => {
                                const remaining = editingLotes.filter((_, i) => i !== idx);
                                syncEditingLotes(remaining);
                              }}
                              title="Depurar / eliminar este lote"
                              className="p-1.5 text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Stock Total, Mínimo y Unidades de Medida */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      {editingLotes.length > 1 ? 'Stock Total (Suma Lotes):' : 'Stock Actual (Total):'}
                    </label>
                    <NumericInput
                      step="any"
                      min="0"
                      value={formFito.stockActual}
                      onValueChange={(val) => setFormFito({ ...formFito, stockActual: val })}
                      placeholder="ej. 2,985"
                      disabled={editingLotes.length > 1}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-emerald-950 dark:text-emerald-100 tabular-nums disabled:opacity-75"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad del Total:</label>
                    <select
                      value={formFito.unidad}
                      onChange={(e) => {
                        const nextUnidad = e.target.value as 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
                        setFormFito((prev) => ({
                          ...prev,
                          unidad: nextUnidad,
                          unidadStockMinimo: unidadMinManualOverride ? prev.unidadStockMinimo : nextUnidad,
                        }));
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-emerald-950 dark:text-emerald-100"
                    >
                      <option value="Kg">Kg</option>
                      <option value="Litros">Litros</option>
                      <option value="cc">cc</option>
                      <option value="ml">ml</option>
                      <option value="gramos">gramos</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Stock Mínimo deseado:</label>
                    <NumericInput
                      step="any"
                      min="0"
                      value={formFito.stockMinimo}
                      onValueChange={(val) => setFormFito({ ...formFito, stockMinimo: val })}
                      placeholder="ej. 500"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100 tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad del Mínimo:</label>
                    <select
                      value={formFito.unidadStockMinimo}
                      onChange={(e) => {
                        setUnidadMinManualOverride(true);
                        setFormFito({
                          ...formFito,
                          unidadStockMinimo: e.target.value as 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos',
                        });
                      }}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-emerald-950 dark:text-emerald-100"
                    >
                      <option value="Kg">Kg</option>
                      <option value="Litros">Litros</option>
                      <option value="cc">cc</option>
                      <option value="ml">ml</option>
                      <option value="gramos">gramos</option>
                    </select>
                  </div>
                </div>

                {formFito.unidadStockMinimo !== formFito.unidad && Number(formFito.stockMinimo) > 0 && (() => {
                  const eq = convertirCantidadInsumo(
                    Number(formFito.stockMinimo),
                    formFito.unidadStockMinimo,
                    formFito.unidad
                  );
                  return eq !== null ? (
                    <div className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
                      Equivalencia para alerta de stock: {roundAgroDecimal(eq, 4)} {formFito.unidad}
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300">
                      Nota: {formFito.unidadStockMinimo} y {formFito.unidad} son magnitudes distintas (masa vs volumen); usa unidades compatibles para la alerta automática.
                    </div>
                  );
                })()}
              </div>

              {/* Carencia SAG y Reingreso */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-stone-800 dark:text-stone-200">
                    <input
                      type="checkbox"
                      checked={formFito.tieneCarencia}
                      onChange={(e) => {
                        setCarenciaManualOverride(true);
                        setCarenciaAutoDetected(false);
                        setFormFito({
                          ...formFito,
                          tieneCarencia: e.target.checked,
                          periodoCarenciaDias: e.target.checked ? (formFito.periodoCarenciaDias || 7) : 0
                        });
                      }}
                      className="w-4 h-4 rounded text-emerald-700 dark:text-emerald-400 cursor-pointer bg-white dark:bg-stone-800"
                    />
                    <span>¿Tiene período de carencia (LMR SAG)?</span>
                  </label>
                  {carenciaAutoDetected && (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ Ref. Kiwi/SAG (editable según etiqueta)
                    </span>
                  )}
                </div>

                {formFito.tieneCarencia ? (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Carencia (Días LMR):</label>
                      <NumericInput
                        integer
                        min="1"
                        value={formFito.periodoCarenciaDias}
                        onValueChange={(val) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormFito({ ...formFito, periodoCarenciaDias: val });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-amber-900 dark:text-amber-200"
                        placeholder="ej. 7, 14 días"
                        required={formFito.tieneCarencia}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Reingreso (Horas REI):</label>
                      <NumericInput
                        integer
                        min="0"
                        value={formFito.tiempoReingresoHoras}
                        onValueChange={(val) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormFito({ ...formFito, tiempoReingresoHoras: val });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg border border-emerald-200 dark:border-emerald-800/80 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
                      ✓ Producto <strong>Exento de Carencia SAG (0 días)</strong>.
                    </div>
                    <div className="max-w-xs">
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Reingreso (Horas REI):</label>
                      <NumericInput
                        integer
                        min="0"
                        value={formFito.tiempoReingresoHoras}
                        onValueChange={(val) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setFormFito({ ...formFito, tiempoReingresoHoras: val });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Dosis Recomendada (Etiqueta / Ha):
                  </label>
                  <input
                    type="text"
                    value={formFito.dosisRecomendadaHa}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDosisManualOverride(val.trim() !== '');
                      setFormFito({ ...formFito, dosisRecomendadaHa: val });
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    placeholder="ej. 0.8 - 1.0 kg/ha o 150 cc/hL"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Ubicación en Bodega:
                  </label>
                  <input
                    type="text"
                    value={formFito.ubicacionBodega}
                    onChange={(e) => setFormFito({ ...formFito, ubicacionBodega: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    placeholder="Bodega Fitosanitaria"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones:</label>
                <textarea
                  value={formFito.observaciones}
                  onChange={(e) => setFormFito({ ...formFito, observaciones: e.target.value })}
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

      {/* MODAL: Confirmación Eliminación Insumo Fitosanitario */}
      {insumoToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">Eliminar Producto Fitosanitario</h3>
              <button onClick={() => setInsumoToDelete(null)} className="text-rose-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Estás seguro de que deseas eliminar permanentemente <strong>{insumoToDelete.nombreComercial}</strong> de la bodega?
              </p>
              <div className="p-2.5 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 text-[11px] space-y-1">
                <div><strong>Categoría:</strong> {insumoToDelete.categoriaFito || insumoToDelete.tipo}</div>
                <div><strong>Stock actual:</strong> {insumoToDelete.stockActual} {insumoToDelete.unidad}</div>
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

      {/* MODAL: Escáner Universal QR / Códigos de Barras / Foto de Productos Fitosanitarios */}
      <QrScannerModal
        isOpen={isQrModalOpen}
        initialMode={qrModalMode}
        onClose={() => setIsQrModalOpen(false)}
        inventario={fitosanitarios}
        onAutoCreateInsumo={handleAutoCreateFromQr}
        onAutoReplenishInsumo={handleAutoReplenishFromQr}
        onAutoUpdateInsumo={handleAutoUpdateFromQr}
        onAutoUndoCreate={handleAutoUndoCreateFromQr}
        onCreateNewFromQr={handleCreateNewFromQr}
        onEditExistingFromQr={handleEditExistingFromQr}
      />
    </div>
  );
};
