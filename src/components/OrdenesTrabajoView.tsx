import React, { useMemo, useState } from 'react';
import {
  ClimaCondiciones,
  OrdenTrabajoFitosanitaria,
  Parcela,
  InsumoInventario,
  MaquinariaEquipo,
  UsuarioPredio,
  DestinoProducto,
  ProductoItemOrden,
  ExplotacionAgricola,
  TareaAgronomica,
} from '../types/campo';
import {
  exportOrdenesTrabajoPDF,
  exportOrdenesMaterialesRiegoPDF,
  exportOrdenIndividualPDF,
  esItemMaterialRiego,
  esItemFitosanitario,
} from '../utils/pdfExport';
import {
  evaluarCarenciaVsCosecha,
  evaluarVentanaPulverizacion,
} from '../utils/pulverizacionHelper';
import { evaluateAutorizacionKiwiPorTexto } from '../utils/agroquimicosCatalogo';
import {
  FORMULACIONES_TANQUE,
  TipoEquipoAplicacion,
  calcularCargasNebulizador,
  calcularDosisPorCargaEstanque,
  esOrdenSinMojamiento,
  formatDosisCargaConEquivalente,
  formatOrdenDestinosLabel,
  getInstruccionDefaultPorFormulacion,
  getOrdenDestinos,
  getOrdenProductosMezcla,
  getOrdenSectoresTexto,
  inferTipoEquipoAplicacion,
  inferTipoFormulacion,
  ordenIncluyeKiwi,
  ordenarProductosParaNebulizador,
} from '../utils/mezclaNebulizador';
import { PlanAnualAsesorPanel } from './PlanAnualAsesorPanel';
import { VentanaPulverizacionPanel } from './VentanaPulverizacionPanel';
import { NumericInput } from './NumericInput';
import { roundAgroDecimal } from '../utils/numberPrecision';
import {
  construirPlanesDeduccionFefo,
  evaluarFefoProducto,
  formatResumenLotesConsumidos,
} from '../utils/fefoInventario';
import { formatProductDateLabel } from '../utils/productDates';
import { ExportDocButtons } from './ExportDocButtons';
import {
  FileCheck2,
  Plus,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  Edit3,
  Check,
  Package,
  FlaskConical,
  Info,
  Wind,
  Calendar,
  Wrench,
  Search,
  UserCheck,
  ArrowRight,
  Printer,
  ArrowUp,
  ArrowDown,
  Sparkles,
  CalendarClock,
  X,
} from 'lucide-react';

interface OrdenesTrabajoViewProps {
  ordenes: OrdenTrabajoFitosanitaria[];
  parcelas: Parcela[];
  inventario: InsumoInventario[];
  maquinarias?: MaquinariaEquipo[];
  usuarios: UsuarioPredio[];
  activeUser?: UsuarioPredio;
  onAddOrden: (orden: OrdenTrabajoFitosanitaria) => void;
  onUpdateOrden?: (orden: OrdenTrabajoFitosanitaria) => void;
  onExecuteOrden: (ordenId: string, aplicadorNombre: string, firma: string) => void;
  onDeleteOrden: (id: string) => void;
  onNavigateMateriales?: () => void;
  explotacion?: ExplotacionAgricola;
  clima?: ClimaCondiciones;
  canEdit?: boolean;
  tareasHuerto?: TareaAgronomica[];
  onAddTarea?: (t: TareaAgronomica) => void;
  onUpdateTarea?: (t: TareaAgronomica) => void;
  onDeleteTarea?: (id: string) => void;
}

type SubTabOrden = 'fitosanitaria' | 'materiales_riego' | 'plan_asesor';
type DestinoOrdenEntrega = DestinoProducto | 'general';

interface ProductoMezclaDraft {
  insumoId: string;
  dosisPorHa: number;
  cantidadUsada: number;
  soloCantidadTotal?: boolean;
  tipoFormulacion?: string;
  instruccionTanque?: string;
}

interface MaterialEntregaDraftItem {
  esManual: boolean;
  insumoId: string;
  nombreManual: string;
  unidadManual: InsumoInventario['unidad'];
  cantidad: number;
}

const DESTINOS_APLICACION: { id: DestinoProducto; label: string; icon: string }[] = [
  { id: 'kiwi', label: 'Kiwi Hayward', icon: '🥝' },
  { id: 'quinta_frutal', label: 'Quinta Frutal', icon: '🍎' },
  { id: 'vivero', label: 'Vivero de Plantas', icon: '🌱' },
  { id: 'casa_patronal', label: 'Casa Patronal / Parque', icon: '🏡' },
  { id: 'fundo_los_castanos', label: 'Fundo Los Castaños', icon: '🌰' },
];

const DESTINOS_MATERIALES: { id: DestinoOrdenEntrega; label: string; icon: string }[] = [
  { id: 'kiwi', label: 'Kiwi Hayward', icon: '🥝' },
  { id: 'quinta_frutal', label: 'Quinta Frutal', icon: '🍎' },
  { id: 'vivero', label: 'Vivero', icon: '🌱' },
  { id: 'casa_patronal', label: 'Casa Patronal', icon: '🏡' },
  { id: 'fundo_los_castanos', label: 'Fundo Los Castaños', icon: '🌰' },
  { id: 'general', label: 'Infraestructura / Predio', icon: '💧' },
];

const FAENAS_SUGERIDAS_MATERIALES = [
  'Amarra de cargadores y brotes',
  'Reparación líneas de riego por goteo',
  'Tensado de alambres y parrón',
  'Reposición herramientas y EPP',
];

const UNIDADES_MATERIAL_ENTREGA: InsumoInventario['unidad'][] = [
  'rollos',
  'unidades',
  'metros',
  'pares',
  'kg',
  'L',
];

const CAT_MATERIAL_LABEL: Record<string, string> = {
  insumo_riego: 'Insumos de Riego',
  alambre_estructura: 'Alambres & Estructura',
  polin_madera: 'Polines & Maderas',
  malla_cobertor: 'Mallas & Cobertores',
  herramienta_equipo: 'Herramientas & Equipos',
  epp_seguridad: 'EPP & Seguridad',
  otro: 'Ferretería & Otros',
};

export const OrdenesTrabajoView: React.FC<OrdenesTrabajoViewProps> = ({
  ordenes,
  parcelas,
  inventario,
  maquinarias = [],
  usuarios,
  activeUser,
  onAddOrden,
  onUpdateOrden,
  onExecuteOrden,
  onDeleteOrden,
  onNavigateMateriales,
  explotacion,
  clima,
  canEdit = true,
  tareasHuerto = [],
  onAddTarea,
  onUpdateTarea,
  onDeleteTarea,
}) => {
  const [subTab, setSubTab] = useState<SubTabOrden>('fitosanitaria');

  // Modales compartidos / edición / eliminación / ejecución / impresión
  const [isNewOrdenOpen, setIsNewOrdenOpen] = useState(false);
  const [isNewMaterialOrdenOpen, setIsNewMaterialOrdenOpen] = useState(false);
  const [isEditOrdenOpen, setIsEditOrdenOpen] = useState(false);
  const [editingOrden, setEditingOrden] = useState<OrdenTrabajoFitosanitaria | null>(null);
  const [ordenToDelete, setOrdenToDelete] = useState<OrdenTrabajoFitosanitaria | null>(null);
  const [printingOrden, setPrintingOrden] = useState<OrdenTrabajoFitosanitaria | null>(null);

  const [executingOrden, setExecutingOrden] = useState<OrdenTrabajoFitosanitaria | null>(null);
  const [aplicadorSeleccionado, setAplicadorSeleccionado] = useState(
    usuarios.find((u) => u.rol === 'aplicador_sag')?.nombre || activeUser?.nombre || ''
  );
  const [aplicadorManualEjecucion, setAplicadorManualEjecucion] = useState('');
  const [executeError, setExecuteError] = useState<string | null>(null);
  const [firmaDigital, setFirmaDigital] = useState('Aplicador Autorizado SAG');
  const [receptorConfirmacion, setReceptorConfirmacion] = useState('');
  const [firmaRecepcionMaterial, setFirmaRecepcionMaterial] = useState('Material recibido conforme en bodega');
  const [formError, setFormError] = useState<string | null>(null);
  const [aplicadoresExternosCustom, setAplicadoresExternosCustom] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('kiwi_aplicadores_externos_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  });

  // Separación estricta entre Recetas Fitosanitarias y Entregas de Bodega de Riego/Materiales
  const ordenesFitosanitarias = useMemo(
    () => ordenes.filter((o) => o.tipoOrden !== 'entrega_material_riego'),
    [ordenes]
  );
  const ordenesMaterialesRiego = useMemo(
    () => ordenes.filter((o) => o.tipoOrden === 'entrega_material_riego'),
    [ordenes]
  );

  const aplicadoresExternos = useMemo(() => {
    const userNamesLower = new Set(usuarios.map((u) => u.nombre.trim().toLowerCase()));
    const seen = new Set<string>();
    const list: string[] = [];
    const addCandidate = (raw?: string) => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (userNamesLower.has(key) || seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    aplicadoresExternosCustom.forEach(addCandidate);
    ordenesFitosanitarias.forEach((o) => addCandidate(o.aplicadorNombre));
    return list;
  }, [usuarios, aplicadoresExternosCustom, ordenesFitosanitarias]);

  const rememberAplicadorExterno = (nombre?: string) => {
    const clean = (nombre || '').trim();
    if (!clean) return;
    const isAppUser = usuarios.some((u) => u.nombre.trim().toLowerCase() === clean.toLowerCase());
    if (isAppUser) return;
    setAplicadoresExternosCustom((prev) => {
      if (prev.some((x) => x.trim().toLowerCase() === clean.toLowerCase())) return prev;
      const next = [clean, ...prev].slice(0, 25);
      try {
        localStorage.setItem('kiwi_aplicadores_externos_v1', JSON.stringify(next));
      } catch {
        // Ignorar errores de almacenamiento local
      }
      return next;
    });
  };

  const pendientesFitoCount = useMemo(
    () => ordenesFitosanitarias.filter((o) => o.estado === 'pendiente' || o.estado === 'en_proceso').length,
    [ordenesFitosanitarias]
  );
  const pendientesMaterialCount = useMemo(
    () => ordenesMaterialesRiego.filter((o) => o.estado === 'pendiente' || o.estado === 'en_proceso').length,
    [ordenesMaterialesRiego]
  );
  const planesAsesorCount = useMemo(
    () => tareasHuerto.filter((t) => t.esPlanAsesor && !t.omitido).length,
    [tareasHuerto]
  );
  const planesAsesorPendientesCount = useMemo(
    () => tareasHuerto.filter((t) => t.esPlanAsesor && !t.omitido && t.estado !== 'Completada').length,
    [tareasHuerto]
  );

  // Inventarios separados por bodega
  const productosFitoDisponibles = useMemo(
    () => inventario.filter(esItemFitosanitario),
    [inventario]
  );
  const materialesRiegoDisponibles = useMemo(
    () => inventario.filter(esItemMaterialRiego),
    [inventario]
  );

  // Filtros de la pestaña Entregas Bodega de Riego & Materiales
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialEstadoFilter, setMaterialEstadoFilter] = useState<'todas' | 'pendientes' | 'completadas'>('todas');

  const ordenesMaterialesFiltradas = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    return ordenesMaterialesRiego.filter((o) => {
      if (materialEstadoFilter === 'pendientes' && o.estado === 'completada') return false;
      if (materialEstadoFilter === 'completadas' && o.estado !== 'completada') return false;
      if (!q) return true;
      const productosTxt = (o.productos || []).map((p) => p.nombreInsumo).join(' ');
      const haystack = [
        o.codigoReceta,
        o.objetivoFitosanitario,
        o.nombreInsumo,
        productosTxt,
        o.destinatarioEntrega || '',
        o.aplicadorNombre || '',
        (o.parcelasNombres || []).join(' '),
        o.nombreSectorNoKiwi || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [ordenesMaterialesRiego, materialSearch, materialEstadoFilter]);

  // ==================== ESTADO FORMULARIO FITOSANITARIO ====================
  const [destinosSeleccionados, setDestinosSeleccionados] = useState<DestinoProducto[]>(['kiwi']);
  const [selectedCuartelIds, setSelectedCuartelIds] = useState<string[]>(parcelas[0]?.id ? [parcelas[0].id] : []);
  const [nombreSectorNoKiwi, setNombreSectorNoKiwi] = useState<string>('');
  const [superficieNoKiwiHa, setSuperficieNoKiwiHa] = useState<number>(0);
  const [objetivoFitosanitario, setObjetivoFitosanitario] = useState<string>('');
  const [volumenCaldoLHa, setVolumenCaldoLHa] = useState<number>(1000);
  const [capacidadEstanqueL, setCapacidadEstanqueL] = useState<number>(2000);
  const [tipoEquipoAplicacion, setTipoEquipoAplicacion] = useState<TipoEquipoAplicacion>('nebulizador');
  const [maquinariaIdSeleccionada, setMaquinariaIdSeleccionada] = useState<string>('');
  const [equipoAplicacion, setEquipoAplicacion] = useState<string>('Nebulizador / Turbo Pulverizador');

  const maquinariasAplicacion = useMemo(
    () =>
      maquinarias.filter((m) =>
        ['pulverizador', 'atomizador', 'bomba_espalda', 'otro'].includes(m.tipo)
      ),
    [maquinarias]
  );

  const inferCapacidadDesdeMaquinaria = (m: MaquinariaEquipo): number => {
    const match = `${m.nombre} ${m.marcaModelo || ''} ${m.observaciones || ''}`.match(/(\d+(?:[.,]\d+)?)\s*(?:l|lts?|litros?)\b/i);
    if (match) {
      const parsed = parseFloat(match[1].replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return m.tipo === 'bomba_espalda' ? 16 : 2000;
  };
  const [planAsesorOrigenId, setPlanAsesorOrigenId] = useState<string | null>(null);
  const [fechaProgramada, setFechaProgramada] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [fechaCosechaEstimadaRef, setFechaCosechaEstimadaRef] = useState<string>(
    explotacion?.fechaCosechaEstimada || ''
  );
  const [aplicadorOrdenNuevo, setAplicadorOrdenNuevo] = useState<string>(
    usuarios.find((u) => u.rol === 'aplicador_sag')?.nombre || ''
  );
  const [aplicadorManualNuevo, setAplicadorManualNuevo] = useState<string>('');
  const [observacionesTecnicas, setObservacionesTecnicas] = useState<string>('');
  const [productosMezcla, setProductosMezcla] = useState<ProductoMezclaDraft[]>([
    {
      insumoId: productosFitoDisponibles[0]?.id || '',
      dosisPorHa: 2.5,
      cantidadUsada: 1,
      tipoFormulacion: productosFitoDisponibles[0]
        ? inferTipoFormulacion(
            productosFitoDisponibles[0].nombreComercial,
            productosFitoDisponibles[0].ingredienteActivo,
            productosFitoDisponibles[0].categoriaFito || productosFitoDisponibles[0].tipo
          )
        : undefined,
    },
  ]);

  // ==================== ESTADO FORMULARIO ENTREGA BODEGA RIEGO / MATERIALES ====================
  const [matDestinos, setMatDestinos] = useState<DestinoOrdenEntrega[]>(['kiwi']);
  const [matCuartelIds, setMatCuartelIds] = useState<string[]>(parcelas[0]?.id ? [parcelas[0].id] : []);
  const [matSectorTexto, setMatSectorTexto] = useState<string>('Sistema de Riego / Predio General');
  const [matFaenaMotivo, setMatFaenaMotivo] = useState<string>('');
  const [matEntregadoA, setMatEntregadoA] = useState<string>('');
  const [matFechaEntrega, setMatFechaEntrega] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [matEstadoInicial, setMatEstadoInicial] = useState<'completada' | 'en_proceso'>('completada');
  const [matObservaciones, setMatObservaciones] = useState<string>('');
  const [matBuscadorProducto, setMatBuscadorProducto] = useState<string>('');
  const [matItemsEntrega, setMatItemsEntrega] = useState<MaterialEntregaDraftItem[]>([
    {
      esManual: materialesRiegoDisponibles.length === 0,
      insumoId: materialesRiegoDisponibles[0]?.id || '',
      nombreManual: '',
      unidadManual: 'rollos',
      cantidad: 1,
    },
  ]);
  const [matFormError, setMatFormError] = useState<string | null>(null);

  const incluyeKiwiNuevo = destinosSeleccionados.includes('kiwi');
  const incluyeNoKiwiNuevo = destinosSeleccionados.some((d) => d !== 'kiwi');
  const esSinMojamientoNuevo = !incluyeKiwiNuevo || tipoEquipoAplicacion !== 'nebulizador';

  const formatNonKiwiDefaultSector = (dests: DestinoProducto[]): string =>
    dests
      .filter((d) => d !== 'kiwi')
      .map((d) => DESTINOS_APLICACION.find((cfg) => cfg.id === d)?.label || d)
      .join(' + ');

  const handleToggleDestino = (destinoId: DestinoProducto) => {
    setDestinosSeleccionados((prev) => {
      const exists = prev.includes(destinoId);
      if (exists && prev.length === 1) return prev;
      const next = exists ? prev.filter((d) => d !== destinoId) : [...prev, destinoId];
      const prevDefault = formatNonKiwiDefaultSector(prev);
      const nextDefault = formatNonKiwiDefaultSector(next);
      if (!nombreSectorNoKiwi.trim() || nombreSectorNoKiwi.trim() === prevDefault) {
        setNombreSectorNoKiwi(nextDefault);
      }
      if (!exists && destinoId === 'kiwi' && selectedCuartelIds.length === 0 && parcelas[0]?.id) {
        setSelectedCuartelIds([parcelas[0].id]);
      }
      return next;
    });
  };

  const handleToggleMatDestino = (destinoId: DestinoOrdenEntrega) => {
    setMatDestinos((prev) => {
      const exists = prev.includes(destinoId);
      if (exists && prev.length === 1) return prev;
      const next = exists ? prev.filter((d) => d !== destinoId) : [...prev, destinoId];
      const prevDefault = prev
        .filter((d) => d !== 'kiwi')
        .map((d) => DESTINOS_MATERIALES.find((cfg) => cfg.id === d)?.label || d)
        .join(' + ');
      const nextDefault = next
        .filter((d) => d !== 'kiwi')
        .map((d) => DESTINOS_MATERIALES.find((cfg) => cfg.id === d)?.label || d)
        .join(' + ');
      if (
        !matSectorTexto.trim() ||
        matSectorTexto === 'Sistema de Riego / Predio General' ||
        matSectorTexto.trim() === prevDefault
      ) {
        setMatSectorTexto(nextDefault || 'Sistema de Riego / Predio General');
      }
      if (!exists && destinoId === 'kiwi' && matCuartelIds.length === 0 && parcelas[0]?.id) {
        setMatCuartelIds([parcelas[0].id]);
      }
      return next;
    });
  };

  // Superficie Total Calculada (Fitosanitario)
  const superficieKiwiSeleccionadaHa = Number(
    selectedCuartelIds
      .reduce((sum, id) => {
        const p = parcelas.find((item) => item.id === id);
        return sum + (p?.superficieHa || 0);
      }, 0)
      .toFixed(2)
  );
  const superficieTotalCalculada = incluyeKiwiNuevo
    ? Number((superficieKiwiSeleccionadaHa + (incluyeNoKiwiNuevo ? Number(superficieNoKiwiHa || 0) : 0)).toFixed(2))
    : 0;

  const handleAplicarSistemaEquipoNuevo = (
    nextTipo: TipoEquipoAplicacion,
    nextNombre?: string,
    nextCap?: number,
    nextMaqId = ''
  ) => {
    const prevTipo = tipoEquipoAplicacion;
    setTipoEquipoAplicacion(nextTipo);
    setMaquinariaIdSeleccionada(nextMaqId);
    if (typeof nextCap === 'number' && nextCap > 0) {
      setCapacidadEstanqueL(nextCap);
    }
    if (nextNombre) {
      setEquipoAplicacion(nextNombre);
    }
    if (nextTipo !== 'nebulizador') {
      setVolumenCaldoLHa(0);
      if (prevTipo === 'nebulizador') {
        setProductosMezcla((prev) =>
          prev.map((m) => {
            if (m.soloCantidadTotal) return m;
            const calc = roundAgroDecimal(superficieTotalCalculada * (m.dosisPorHa || 0), 4);
            return {
              ...m,
              cantidadUsada: calc > 0 ? calc : m.cantidadUsada || 1,
            };
          })
        );
      }
    } else if (volumenCaldoLHa <= 0) {
      setVolumenCaldoLHa(1000);
    }
  };

  const handleToggleCuartel = (cuartelId: string) => {
    setSelectedCuartelIds((prev) => {
      if (prev.includes(cuartelId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== cuartelId);
      }
      return [...prev, cuartelId];
    });
  };

  const handleToggleMatCuartel = (cuartelId: string) => {
    setMatCuartelIds((prev) => {
      if (prev.includes(cuartelId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== cuartelId);
      }
      return [...prev, cuartelId];
    });
  };

  // Mezcla fitosanitaria
  const handleAddProductoMezcla = () => {
    const primerDisponible =
      productosFitoDisponibles.find((p) => !productosMezcla.some((m) => m.insumoId === p.id)) ||
      productosFitoDisponibles[0];

    if (!primerDisponible) return;

    const tipoForm = inferTipoFormulacion(
      primerDisponible.nombreComercial,
      primerDisponible.ingredienteActivo || primerDisponible.composicionFertilizante,
      primerDisponible.categoriaFito || primerDisponible.tipo
    );

    setProductosMezcla((prev) => {
      const usarExactaPorDefecto =
        prev.length > 0 && prev.every((m) => Boolean(m.soloCantidadTotal));
      return [
        ...prev,
        {
          insumoId: primerDisponible.id,
          dosisPorHa: primerDisponible.categoriaFito === 'coadyuvante' ? 0.5 : 1.0,
          cantidadUsada: 1,
          soloCantidadTotal: usarExactaPorDefecto,
          tipoFormulacion: tipoForm,
          instruccionTanque: getInstruccionDefaultPorFormulacion(tipoForm),
        },
      ];
    });
  };

  const handleRemoveProductoMezcla = (index: number) => {
    if (productosMezcla.length <= 1) return;
    setProductosMezcla((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateProductoMezcla = (
    index: number,
    field: keyof ProductoMezclaDraft,
    value: string | number | boolean
  ) => {
    setProductosMezcla((prev) => {
      const copy = [...prev];
      const next = { ...copy[index], [field]: value };
      if (field === 'insumoId') {
        const ins = productosFitoDisponibles.find((p) => p.id === value);
        if (ins) {
          const inferred = inferTipoFormulacion(
            ins.nombreComercial,
            ins.ingredienteActivo || ins.composicionFertilizante,
            ins.categoriaFito || ins.tipo
          );
          next.tipoFormulacion = inferred;
          next.instruccionTanque = getInstruccionDefaultPorFormulacion(inferred);
        }
      } else if (field === 'tipoFormulacion' && typeof value === 'string') {
        next.instruccionTanque = getInstruccionDefaultPorFormulacion(value);
      } else if (field === 'cantidadUsada' && !esSinMojamientoNuevo) {
        next.soloCantidadTotal = true;
      } else if (field === 'dosisPorHa') {
        next.soloCantidadTotal = false;
      } else if (field === 'soloCantidadTotal') {
        if (value === true) {
          const currentCalc = roundAgroDecimal(superficieTotalCalculada * (copy[index].dosisPorHa || 0), 4);
          if (currentCalc > 0 && (!copy[index].soloCantidadTotal || !(copy[index].cantidadUsada > 0))) {
            next.cantidadUsada = currentCalc;
          }
        } else if (value === false && superficieTotalCalculada > 0 && copy[index].cantidadUsada > 0) {
          next.dosisPorHa = roundAgroDecimal(copy[index].cantidadUsada / superficieTotalCalculada, 4);
        }
      }
      copy[index] = next;
      return copy;
    });
  };

  const handleMoveProductoMezcla = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= productosMezcla.length) return;
    setProductosMezcla((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleAutoOrdenarMezcla = () => {
    setProductosMezcla((prev) => {
      const enriched = prev.map((m) => {
        const ins = productosFitoDisponibles.find((i) => i.id === m.insumoId);
        return {
          ...m,
          nombreInsumo: ins?.nombreComercial || '',
          ingredienteActivoOComposicion: ins?.ingredienteActivo || ins?.composicionFertilizante || '',
          categoria: ins?.categoriaFito || ins?.tipo || '',
        };
      });
      return ordenarProductosParaNebulizador(enriched).map(
        ({ insumoId, dosisPorHa, cantidadUsada, soloCantidadTotal, tipoFormulacion, instruccionTanque }) => ({
          insumoId,
          dosisPorHa,
          cantidadUsada,
          soloCantidadTotal,
          tipoFormulacion,
          instruccionTanque,
        })
      );
    });
  };

  // Apertura modal nueva receta fitosanitaria
  const handleOpenNewOrden = () => {
    setFormError(null);
    setPlanAsesorOrigenId(null);
    setDestinosSeleccionados(['kiwi']);
    setSelectedCuartelIds(parcelas[0]?.id ? [parcelas[0].id] : []);
    setNombreSectorNoKiwi('');
    setSuperficieNoKiwiHa(0);
    setObjetivoFitosanitario('');
    setVolumenCaldoLHa(1000);
    setCapacidadEstanqueL(2000);
    setTipoEquipoAplicacion('nebulizador');
    setMaquinariaIdSeleccionada('');
    setEquipoAplicacion('Nebulizador / Turbo Pulverizador');
    setFechaProgramada(new Date().toISOString().split('T')[0]);
    setFechaCosechaEstimadaRef(explotacion?.fechaCosechaEstimada || '');
    setAplicadorOrdenNuevo(usuarios.find((u) => u.rol === 'aplicador_sag')?.nombre || '');
    setAplicadorManualNuevo('');
    setObservacionesTecnicas('');
    const p0 = productosFitoDisponibles[0];
    const form0 = p0
      ? inferTipoFormulacion(
          p0.nombreComercial,
          p0.ingredienteActivo || p0.composicionFertilizante,
          p0.categoriaFito || p0.tipo
        )
      : undefined;
    setProductosMezcla([
      {
        insumoId: p0?.id || '',
        dosisPorHa: 1.0,
        cantidadUsada: 1,
        soloCantidadTotal: false,
        tipoFormulacion: form0,
        instruccionTanque: form0 ? getInstruccionDefaultPorFormulacion(form0) : '',
      },
    ]);
    setIsNewOrdenOpen(true);
  };

  const handleGenerarOrdenDesdePlanAsesor = (plan: TareaAgronomica) => {
    setFormError(null);
    setPlanAsesorOrigenId(plan.id);
    setDestinosSeleccionados(['kiwi']);
    if (plan.parcelaId && parcelas.some((p) => p.id === plan.parcelaId)) {
      setSelectedCuartelIds([plan.parcelaId]);
    } else {
      setSelectedCuartelIds(parcelas.map((p) => p.id));
    }
    setNombreSectorNoKiwi('');
    setSuperficieNoKiwiHa(0);
    setObjetivoFitosanitario(plan.titulo);
    setVolumenCaldoLHa(1000);
    setCapacidadEstanqueL(2000);
    setTipoEquipoAplicacion('nebulizador');
    setMaquinariaIdSeleccionada('');
    setEquipoAplicacion('Nebulizador / Turbo Pulverizador');
    setFechaProgramada(plan.fechaLimite || new Date().toISOString().split('T')[0]);
    setFechaCosechaEstimadaRef(explotacion?.fechaCosechaEstimada || '');
    setAplicadorOrdenNuevo(usuarios.find((u) => u.rol === 'aplicador_sag')?.nombre || '');
    setAplicadorManualNuevo('');
    const notasPlan = [
      plan.productosSugeridos ? `Sugerencia Asesor: ${plan.productosSugeridos}` : '',
      plan.dosisSugerencia ? `Dosis ref.: ${plan.dosisSugerencia}` : '',
      plan.observaciones || '',
    ]
      .filter(Boolean)
      .join(' · ');
    setObservacionesTecnicas(notasPlan);
    const p0 = productosFitoDisponibles[0];
    const form0 = p0
      ? inferTipoFormulacion(
          p0.nombreComercial,
          p0.ingredienteActivo || p0.composicionFertilizante,
          p0.categoriaFito || p0.tipo
        )
      : undefined;
    setProductosMezcla([
      {
        insumoId: p0?.id || '',
        dosisPorHa: 1.0,
        cantidadUsada: 1,
        soloCantidadTotal: false,
        tipoFormulacion: form0,
        instruccionTanque: form0 ? getInstruccionDefaultPorFormulacion(form0) : '',
      },
    ]);
    setSubTab('fitosanitaria');
    setIsNewOrdenOpen(true);
  };

  // Apertura modal nueva orden de entrega Bodega Riego & Materiales
  const handleOpenNewMaterialOrden = () => {
    setMatFormError(null);
    setMatDestinos([parcelas.length > 0 ? 'kiwi' : 'general']);
    setMatCuartelIds(parcelas[0]?.id ? [parcelas[0].id] : []);
    setMatSectorTexto('Sistema de Riego / Predio General');
    setMatFaenaMotivo('');
    setMatEntregadoA('');
    setMatFechaEntrega(new Date().toISOString().split('T')[0]);
    setMatEstadoInicial('completada');
    setMatObservaciones('');
    setMatBuscadorProducto('');
    const primerMat = materialesRiegoDisponibles[0];
    setMatItemsEntrega([
      {
        esManual: !primerMat,
        insumoId: primerMat?.id || '',
        nombreManual: '',
        unidadManual: 'rollos',
        cantidad: 1,
      },
    ]);
    setIsNewMaterialOrdenOpen(true);
  };

  const handleAddMaterialEntregaRow = () => {
    const siguiente =
      materialesRiegoDisponibles.find(
        (m) => !matItemsEntrega.some((row) => !row.esManual && row.insumoId === m.id)
      ) || materialesRiegoDisponibles[0];

    setMatItemsEntrega((prev) => [
      ...prev,
      {
        esManual: !siguiente,
        insumoId: siguiente?.id || '',
        nombreManual: '',
        unidadManual: 'unidades',
        cantidad: 1,
      },
    ]);
  };

  const handleRemoveMaterialEntregaRow = (index: number) => {
    if (matItemsEntrega.length <= 1) return;
    setMatItemsEntrega((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateMaterialEntregaRow = (
    index: number,
    patch: Partial<MaterialEntregaDraftItem>
  ) => {
    setMatItemsEntrega((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
  };

  // Creación de Orden Fitosanitaria
  const handleCrearOrden = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (destinosSeleccionados.length === 0) {
      setFormError('Debe seleccionar al menos 1 destino para emitir la orden.');
      return;
    }

    if (incluyeKiwiNuevo && selectedCuartelIds.length === 0) {
      setFormError('Debe seleccionar al menos 1 cuartel de Kiwi para la aplicación.');
      return;
    }

    if (productosMezcla.length === 0) {
      setFormError('Debe agregar al menos un producto a la orden.');
      return;
    }

    const sectorNoKiwiFinal = incluyeNoKiwiNuevo
      ? nombreSectorNoKiwi.trim() || formatNonKiwiDefaultSector(destinosSeleccionados)
      : undefined;

    for (const item of productosMezcla) {
      const usarExacta = esSinMojamientoNuevo || Boolean(item.soloCantidadTotal);
      if (usarExacta) {
        if (!Number.isFinite(item.cantidadUsada) || item.cantidadUsada <= 0) {
          setFormError('Todas las cantidades usadas de producto deben ser mayores a 0.');
          return;
        }
      } else if (!Number.isFinite(item.dosisPorHa) || item.dosisPorHa <= 0) {
        setFormError('Todas las dosis por hectárea deben ser mayores a 0.');
        return;
      }
    }

    const productosOrden: ProductoItemOrden[] = productosMezcla
      .map((item, idx) => {
        const resolvedId = item.insumoId || productosFitoDisponibles[0]?.id || '';
        const ins = productosFitoDisponibles.find((i) => i.id === resolvedId);
        if (!ins) return null;
        const usarExacta = esSinMojamientoNuevo || Boolean(item.soloCantidadTotal);
        const totalReq = usarExacta
          ? roundAgroDecimal(item.cantidadUsada, 4)
          : roundAgroDecimal(superficieTotalCalculada * item.dosisPorHa, 4);
        const ingFinal =
          ins.composicionFertilizante || ins.ingredienteActivo || ins.especificacionTecnica || '';
        const kiwiEval =
          typeof ins.autorizadoKiwi === 'boolean' && ins.estadoAutorizacionKiwi
            ? {
                autorizadoKiwi: ins.autorizadoKiwi,
                estadoAutorizacionKiwi: ins.estadoAutorizacionKiwi,
                autorizadoKiwiDetalle: ins.autorizadoKiwiDetalle,
              }
            : evaluateAutorizacionKiwiPorTexto(
                ins.nombreComercial,
                ingFinal,
                ins.categoriaFito || ins.categoria
              );
        const tipoForm =
          item.tipoFormulacion ||
          inferTipoFormulacion(ins.nombreComercial, ingFinal, ins.categoriaFito || ins.tipo);
        const dosisGuardada = esSinMojamientoNuevo
          ? 0
          : item.soloCantidadTotal
          ? (superficieTotalCalculada > 0 ? roundAgroDecimal(totalReq / superficieTotalCalculada, 4) : 0)
          : roundAgroDecimal(Number(item.dosisPorHa) || 0, 4);
        return {
          insumoId: ins.id,
          nombreInsumo: ins.nombreComercial,
          categoria: ins.categoriaFito || ins.tipo,
          ingredienteActivoOComposicion: ingFinal,
          numeroRegistroSAG: ins.numeroRegistroSAG || 'SAG',
          ordenMezcla: idx + 1,
          tipoFormulacion: tipoForm,
          instruccionTanque: esSinMojamientoNuevo
            ? undefined
            : item.instruccionTanque?.trim() || getInstruccionDefaultPorFormulacion(tipoForm),
          dosisPorHa: dosisGuardada,
          totalProductoRequerido: totalReq,
          soloCantidadTotal: usarExacta || undefined,
          unidad: ins.unidad || 'kg',
          carenciaDias: ins.periodoCarenciaDias || 0,
          tiempoReingresoHoras: ins.tiempoReingresoHoras || 0,
          autorizadoKiwi: kiwiEval.autorizadoKiwi,
          estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
        } as ProductoItemOrden;
      })
      .filter((x): x is ProductoItemOrden => x !== null);

    if (productosOrden.length === 0) {
      setFormError('No hay productos válidos disponibles en Bodega Fitosanitaria.');
      return;
    }

    const planFefo = construirPlanesDeduccionFefo(
      productosFitoDisponibles,
      productosOrden.map((p) => ({
        insumoId: p.insumoId,
        cantidad: p.totalProductoRequerido,
      }))
    );

    if (planFefo.bloqueos.length > 0) {
      setFormError(planFefo.bloqueos.join(' '));
      return;
    }

    const productosOrdenConFefo: ProductoItemOrden[] = productosOrden.map((prod, idx) => {
      const refs = planFefo.planesPorIndex[idx] || [];
      const principalLote = refs[0];
      return {
        ...prod,
        loteAsignado: principalLote?.codigoLote,
        fechaVencimientoLote: principalLote?.fechaVencimiento,
        lotesConsumidos: refs.length > 0 ? refs : undefined,
      };
    });

    const primerProd = productosOrdenConFefo[0];
    const maxCarencia = Math.max(...productosOrdenConFefo.map((p) => p.carenciaDias), 0);
    const maxReingreso = Math.max(...productosOrdenConFefo.map((p) => p.tiempoReingresoHoras), 0);
    const totalAguaCalculadaL = esSinMojamientoNuevo
      ? 0
      : Number((superficieTotalCalculada * (Number(volumenCaldoLHa) || 0)).toFixed(0));

    const nombresCuarteles = incluyeKiwiNuevo
      ? [
          ...selectedCuartelIds.map((id) => parcelas.find((p) => p.id === id)?.nombre || id),
          ...(sectorNoKiwiFinal ? [sectorNoKiwiFinal] : []),
        ]
      : [sectorNoKiwiFinal || formatNonKiwiDefaultSector(destinosSeleccionados)];

    const evalVentana = evaluarVentanaPulverizacion(clima);
    const fechaProg = fechaProgramada || new Date().toISOString().split('T')[0];
    const evalCarencia = evaluarCarenciaVsCosecha({
      fechaAplicacion: fechaProg,
      carenciaDias: maxCarencia,
      fechaCosechaEstimada: fechaCosechaEstimadaRef || undefined,
    });

    const aplicadorFinalNuevo =
      aplicadorOrdenNuevo === '__manual__'
        ? aplicadorManualNuevo.trim()
        : aplicadorOrdenNuevo.trim();

    if (aplicadorOrdenNuevo === '__manual__' && !aplicadorFinalNuevo) {
      setFormError('Escribe el nombre del aplicador externo o selecciona otra opción.');
      return;
    }

    const nuevaOrden: OrdenTrabajoFitosanitaria = {
      id: `ot-${Date.now()}`,
      tipoOrden: 'fitosanitaria',
      codigoReceta: `REC-AGR-2026-${Math.floor(10 + Math.random() * 89)}`,
      fechaEmision: new Date().toISOString().split('T')[0],
      fechaProgramada: fechaProg,
      destinoAplicacion: destinosSeleccionados[0],
      destinosAplicacion: destinosSeleccionados,
      sinMojamiento: esSinMojamientoNuevo || undefined,
      parcelaIds: incluyeKiwiNuevo ? selectedCuartelIds : [],
      parcelasNombres: nombresCuarteles,
      nombreSectorNoKiwi: sectorNoKiwiFinal,
      superficieTotalHa: superficieTotalCalculada,
      objetivoFitosanitario,
      productos: productosOrdenConFefo,
      insumoId: primerProd.insumoId,
      nombreInsumo: productosOrdenConFefo.map((p) => p.nombreInsumo).join(' + '),
      ingredienteActivo: productosOrdenConFefo
        .map((p) => p.ingredienteActivoOComposicion)
        .filter(Boolean)
        .join(' + '),
      numeroRegistroSAG: productosOrdenConFefo.map((p) => p.numeroRegistroSAG).join(' / '),
      dosisPorHa: esSinMojamientoNuevo ? 0 : primerProd.dosisPorHa,
      volumenCaldoLHa: esSinMojamientoNuevo ? 0 : Number(volumenCaldoLHa),
      totalAguaAplicadaL: totalAguaCalculadaL,
      capacidadEstanqueL: esSinMojamientoNuevo
        ? undefined
        : capacidadEstanqueL > 0
        ? Number(capacidadEstanqueL)
        : 2000,
      equipoAplicacion:
        equipoAplicacion.trim() ||
        (tipoEquipoAplicacion === 'bomba_espalda'
          ? 'Bomba de Espalda'
          : tipoEquipoAplicacion === 'otro'
          ? 'Otro Pulverizador'
          : 'Nebulizador / Turbo Pulverizador'),
      tipoEquipoAplicacion,
      ...(maquinariaIdSeleccionada ? { maquinariaId: maquinariaIdSeleccionada } : {}),
      planAsesorId: planAsesorOrigenId || undefined,
      totalProductoRequerido: primerProd.totalProductoRequerido,
      unidad: primerProd.unidad,
      eppRequerido: [
        'Traje impermeable Tyvek',
        'Máscara doble filtro Vapores y Polvos',
        'Guantes de nitrilo puño largo',
        'Botas de goma PVC',
        'Antiparras de ventilación indirecta',
      ],
      tiempoReingresoHoras: maxReingreso,
      carenciaDias: maxCarencia,
      ingenieroAgronomoNombre: activeUser?.nombre || 'Responsable Técnico',
      aplicadorNombre: aplicadorFinalNuevo || undefined,
      estado: 'en_proceso',
      descontadoInventario: true,
      fechaDescuentoBodega: new Date().toISOString().split('T')[0],
      lotesConsumidos:
        planFefo.lotesConsumidosTotales.length > 0 ? planFefo.lotesConsumidosTotales : undefined,
      observacionesTecnicas,
      ventanaPulverizacionEstado: !esSinMojamientoNuevo && clima ? evalVentana.estado : undefined,
      condicionesPulverizacion:
        !esSinMojamientoNuevo && clima
          ? {
              temperaturaC: clima.temperaturaActual,
              humedadRelativa: clima.humedadRelativa,
              velocidadVientoKmH: clima.velocidadVientoKmH,
              probabilidadLluvia: clima.probabilidadLluvia,
            }
          : undefined,
      fechaCosechaEstimadaRef: fechaCosechaEstimadaRef || undefined,
      alertaCarenciaSuperaCosecha: evalCarencia.nivel === 'critico',
    };

    if (aplicadorFinalNuevo) {
      rememberAplicadorExterno(aplicadorFinalNuevo);
    }
    onAddOrden(nuevaOrden);

    if (planAsesorOrigenId && onUpdateTarea) {
      const planOrig = tareasHuerto.find((t) => t.id === planAsesorOrigenId);
      if (planOrig) {
        onUpdateTarea({
          ...planOrig,
          estado: 'En curso',
          ordenTrabajoGeneradaId: nuevaOrden.id,
          ordenCodigoRef: nuevaOrden.codigoReceta,
        });
      }
    }

    setPlanAsesorOrigenId(null);
    setIsNewOrdenOpen(false);
  };

  // Creación de Orden de Entrega Bodega Riego & Materiales
  const handleCrearOrdenMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    setMatFormError(null);

    const matIncluyeKiwi = matDestinos.includes('kiwi');
    const matIncluyeNoKiwi = matDestinos.some((d) => d !== 'kiwi');

    if (matDestinos.length === 0) {
      setMatFormError('Seleccione al menos un destino para la entrega.');
      return;
    }

    if (matIncluyeKiwi && matCuartelIds.length === 0 && parcelas.length > 0) {
      setMatFormError('Seleccione al menos un cuartel de Kiwi o desmarque Kiwi Hayward.');
      return;
    }

    if (matIncluyeNoKiwi && !matSectorTexto.trim()) {
      setMatFormError('Indique el sector o destino donde se utilizarán los materiales.');
      return;
    }

    if (!matFaenaMotivo.trim()) {
      setMatFormError('Ingrese la faena o motivo de la entrega (ej. Amarra de cargadores).');
      return;
    }

    const itemsConstruidos: ProductoItemOrden[] = [];
    for (const row of matItemsEntrega) {
      const qty = Number(row.cantidad);
      if (!Number.isFinite(qty) || qty <= 0) {
        setMatFormError('Todas las cantidades a entregar deben ser mayores a 0.');
        return;
      }

      if (row.esManual) {
        const nombre = row.nombreManual.trim();
        if (!nombre) {
          setMatFormError('Ingrese el nombre del material o seleccione un producto de Bodega de Riego.');
          return;
        }
        itemsConstruidos.push({
          insumoId: '',
          nombreInsumo: nombre,
          categoria: 'otro',
          categoriaMaterial: 'otro',
          ubicacionBodega: 'Entrega puntual (no descontado de bodega)',
          ingredienteActivoOComposicion: 'Material sin registro previo en bodega',
          numeroRegistroSAG: 'N/A',
          dosisPorHa: qty,
          totalProductoRequerido: roundAgroDecimal(qty, 4),
          unidad: row.unidadManual,
          carenciaDias: 0,
          tiempoReingresoHoras: 0,
        });
      } else {
        const ins = materialesRiegoDisponibles.find((m) => m.id === row.insumoId);
        if (!ins) {
          setMatFormError('Seleccione un material válido de la Bodega de Riego & Materiales.');
          return;
        }
        const catKey = ins.categoriaMaterial || ins.categoria || ins.tipo;
        itemsConstruidos.push({
          insumoId: ins.id,
          nombreInsumo: ins.nombreComercial,
          categoria: catKey,
          categoriaMaterial: CAT_MATERIAL_LABEL[catKey] || catKey,
          ubicacionBodega: ins.ubicacionBodega || 'Bodega Riego & Materiales',
          ingredienteActivoOComposicion: ins.especificacionTecnica || ins.fabricante || '',
          numeroRegistroSAG: 'BODEGA-RIEGO',
          dosisPorHa: qty,
          totalProductoRequerido: roundAgroDecimal(qty, 4),
          unidad: ins.unidad,
          carenciaDias: 0,
          tiempoReingresoHoras: 0,
        });
      }
    }

    if (itemsConstruidos.length === 0) {
      setMatFormError('Debe agregar al menos un material para entregar.');
      return;
    }

    const primerMat = itemsConstruidos[0];
    const sectorMatFinal = matIncluyeNoKiwi ? matSectorTexto.trim() : undefined;
    const nombresCuarteles = matIncluyeKiwi
      ? [
          ...matCuartelIds.map((id) => parcelas.find((p) => p.id === id)?.nombre || id),
          ...(sectorMatFinal ? [sectorMatFinal] : []),
        ]
      : [sectorMatFinal || 'General Predio'];

    const receptorNombre = matEntregadoA.trim() || 'Cuadrilla de Terreno';
    const fechaEnt = matFechaEntrega || new Date().toISOString().split('T')[0];
    const superficieRef = matIncluyeKiwi
      ? Number(
          matCuartelIds
            .reduce((sum, id) => sum + (parcelas.find((p) => p.id === id)?.superficieHa || 0), 0)
            .toFixed(2)
        )
      : 0;

    const nuevaOrdenMat: OrdenTrabajoFitosanitaria = {
      id: `ot-mat-${Date.now()}`,
      tipoOrden: 'entrega_material_riego',
      codigoReceta: `ORD-MAT-2026-${Math.floor(10 + Math.random() * 89)}`,
      fechaEmision: new Date().toISOString().split('T')[0],
      fechaProgramada: fechaEnt,
      destinoAplicacion: matDestinos[0],
      destinosAplicacion: matDestinos,
      parcelaIds: matIncluyeKiwi ? matCuartelIds : [],
      parcelasNombres: nombresCuarteles,
      nombreSectorNoKiwi: sectorMatFinal,
      superficieTotalHa: superficieRef,
      objetivoFitosanitario: matFaenaMotivo.trim(),
      productos: itemsConstruidos,
      insumoId: primerMat.insumoId,
      nombreInsumo: itemsConstruidos.map((p) => `${p.nombreInsumo} (${p.totalProductoRequerido} ${p.unidad})`).join(' + '),
      ingredienteActivo: '',
      numeroRegistroSAG: 'BODEGA-RIEGO',
      dosisPorHa: primerMat.totalProductoRequerido,
      volumenCaldoLHa: 0,
      totalAguaAplicadaL: 0,
      totalProductoRequerido: primerMat.totalProductoRequerido,
      unidad: primerMat.unidad,
      eppRequerido: [],
      tiempoReingresoHoras: 0,
      carenciaDias: 0,
      ingenieroAgronomoNombre: activeUser?.nombre || 'Encargado de Bodega / Campo',
      destinatarioEntrega: receptorNombre,
      aplicadorNombre: receptorNombre,
      recibidoPorFirma: matEstadoInicial === 'completada' ? 'Entrega confirmada al emitir orden' : undefined,
      aplicadorFirma: matEstadoInicial === 'completada' ? 'Entrega confirmada al emitir orden' : undefined,
      fechaEjecucion: matEstadoInicial === 'completada' ? fechaEnt : undefined,
      estado: matEstadoInicial,
      descontadoInventario: itemsConstruidos.some((i) => Boolean(i.insumoId)),
      fechaDescuentoBodega: itemsConstruidos.some((i) => Boolean(i.insumoId))
        ? new Date().toISOString().split('T')[0]
        : undefined,
      observacionesTecnicas: matObservaciones.trim() || undefined,
    };

    onAddOrden(nuevaOrdenMat);
    setIsNewMaterialOrdenOpen(false);
    setSubTab('materiales_riego');
  };

  // Abrir Modal de Edición
  const handleOpenEdit = (orden: OrdenTrabajoFitosanitaria) => {
    const sinMoj = esOrdenSinMojamiento(orden);
    const destinosInit = getOrdenDestinos(orden);
    const inferredTipo = inferTipoEquipoAplicacion(
      orden.equipoAplicacion,
      orden.capacidadEstanqueL,
      orden.tipoEquipoAplicacion
    );
    const defaultEqName =
      inferredTipo === 'bomba_espalda'
        ? 'Bomba de Espalda'
        : inferredTipo === 'otro'
        ? 'Otro Pulverizador'
        : 'Nebulizador / Turbo Pulverizador';
    setEditingOrden({
      ...orden,
      destinoAplicacion: destinosInit[0],
      destinosAplicacion: destinosInit,
      sinMojamiento: sinMoj || orden.sinMojamiento,
      capacidadEstanqueL: sinMoj
        ? undefined
        : orden.capacidadEstanqueL || 2000,
      equipoAplicacion: orden.equipoAplicacion || defaultEqName,
      tipoEquipoAplicacion: inferredTipo,
      productos:
        orden.tipoOrden !== 'entrega_material_riego'
          ? getOrdenProductosMezcla(orden)
          : orden.productos,
    });
    setIsEditOrdenOpen(true);
  };

  // Guardar edición
  const handleGuardarEdicion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrden || !onUpdateOrden) return;

    const dests = getOrdenDestinos(editingOrden);
    const editTipo = inferTipoEquipoAplicacion(
      editingOrden.equipoAplicacion,
      editingOrden.capacidadEstanqueL,
      editingOrden.tipoEquipoAplicacion
    );
    const sinMoj = esOrdenSinMojamiento(editingOrden) || editTipo !== 'nebulizador';

    let normalizedOrden: OrdenTrabajoFitosanitaria = {
      ...editingOrden,
      destinoAplicacion: dests[0],
      destinosAplicacion: dests,
      tipoEquipoAplicacion: editingOrden.tipoOrden === 'entrega_material_riego' ? editingOrden.tipoEquipoAplicacion : editTipo,
      sinMojamiento: sinMoj || undefined,
      ...(sinMoj ? { volumenCaldoLHa: 0, totalAguaAplicadaL: 0, capacidadEstanqueL: undefined } : {}),
    };

    if (
      normalizedOrden.tipoOrden === 'entrega_material_riego' &&
      normalizedOrden.productos &&
      normalizedOrden.productos.length > 0
    ) {
      const matsNorm = normalizedOrden.productos.map((p, idx) => {
        const qty = Math.max(0, roundAgroDecimal(Number(p.totalProductoRequerido) || 0, 4));
        return {
          ...p,
          ordenMezcla: idx + 1,
          dosisPorHa: qty,
          totalProductoRequerido: qty,
          soloCantidadTotal: true,
        };
      });
      normalizedOrden = {
        ...normalizedOrden,
        productos: matsNorm,
        insumoId: matsNorm[0].insumoId,
        nombreInsumo: matsNorm
          .map((p) => `${p.nombreInsumo} (${p.totalProductoRequerido} ${p.unidad})`)
          .join(' + '),
        totalProductoRequerido: matsNorm[0].totalProductoRequerido,
        dosisPorHa: matsNorm[0].totalProductoRequerido,
        unidad: matsNorm[0].unidad,
      };
    } else if (
      normalizedOrden.tipoOrden !== 'entrega_material_riego' &&
      normalizedOrden.productos &&
      normalizedOrden.productos.length > 0
    ) {
      const prodsNorm = normalizedOrden.productos.map((p, idx) => {
        const qty = Math.max(0, roundAgroDecimal(Number(p.totalProductoRequerido) || 0, 4));
        const isExact = sinMoj || Boolean(p.soloCantidadTotal);
        return {
          ...p,
          ordenMezcla: idx + 1,
          totalProductoRequerido: qty,
          dosisPorHa: sinMoj
            ? 0
            : roundAgroDecimal(Number(p.dosisPorHa) || 0, 4),
          soloCantidadTotal: isExact || undefined,
        };
      });
      normalizedOrden = {
        ...normalizedOrden,
        productos: prodsNorm,
        insumoId: prodsNorm[0].insumoId,
        nombreInsumo: prodsNorm.map((p) => p.nombreInsumo).join(' + '),
        totalProductoRequerido: prodsNorm[0].totalProductoRequerido,
        dosisPorHa: sinMoj ? 0 : prodsNorm[0].dosisPorHa,
        unidad: prodsNorm[0].unidad,
        ...(sinMoj ? { volumenCaldoLHa: 0, totalAguaAplicadaL: 0, capacidadEstanqueL: undefined } : {}),
      };
    }

    if (normalizedOrden.aplicadorNombre) {
      rememberAplicadorExterno(normalizedOrden.aplicadorNombre);
    }
    onUpdateOrden(normalizedOrden);
    setIsEditOrdenOpen(false);
    setEditingOrden(null);
  };

  const handleOpenExecute = (orden: OrdenTrabajoFitosanitaria) => {
    setExecuteError(null);
    setExecutingOrden(orden);
    if (orden.tipoOrden === 'entrega_material_riego') {
      setReceptorConfirmacion(orden.destinatarioEntrega || orden.aplicadorNombre || activeUser?.nombre || '');
      setFirmaRecepcionMaterial('Material recibido conforme en terreno');
    } else {
      const nombreActual = (orden.aplicadorNombre || '').trim();
      const existeEnLista =
        Boolean(nombreActual) &&
        (usuarios.some((u) => u.nombre === nombreActual) ||
          aplicadoresExternos.some((ext) => ext === nombreActual));
      if (nombreActual && existeEnLista) {
        setAplicadorSeleccionado(nombreActual);
        setAplicadorManualEjecucion('');
      } else if (nombreActual) {
        setAplicadorSeleccionado('__manual__');
        setAplicadorManualEjecucion(nombreActual);
      } else {
        setAplicadorSeleccionado(
          usuarios.find((u) => u.rol === 'aplicador_sag')?.nombre || activeUser?.nombre || '__manual__'
        );
        setAplicadorManualEjecucion('');
      }
    }
  };

  const handleConfirmarEjecucion = () => {
    if (!executingOrden) return;
    if (executingOrden.tipoOrden === 'entrega_material_riego') {
      onExecuteOrden(
        executingOrden.id,
        receptorConfirmacion.trim() || 'Receptor en Terreno',
        firmaRecepcionMaterial.trim() || 'Entregado conforme'
      );
    } else {
      const aplicadorFinal = (
        aplicadorSeleccionado === '__manual__' ? aplicadorManualEjecucion : aplicadorSeleccionado
      ).trim();
      if (!aplicadorFinal) {
        setExecuteError('Ingresa el nombre del aplicador responsable antes de confirmar.');
        return;
      }
      rememberAplicadorExterno(aplicadorFinal);
      onExecuteOrden(executingOrden.id, aplicadorFinal, firmaDigital);
    }
    setExecuteError(null);
    setExecutingOrden(null);
  };

  const materialesCatalogoFiltrados = useMemo(() => {
    const q = matBuscadorProducto.trim().toLowerCase();
    if (!q) return materialesRiegoDisponibles;
    return materialesRiegoDisponibles.filter((m) => {
      const txt = `${m.nombreComercial} ${m.especificacionTecnica || ''} ${m.fabricante || ''} ${m.ubicacionBodega || ''}`.toLowerCase();
      return txt.includes(q);
    });
  }, [materialesRiegoDisponibles, matBuscadorProducto]);

  return (
    <>
    <div className={printingOrden ? 'no-print space-y-6' : 'space-y-6'}>
      {/* Selector de Tipo de Órdenes (Recetas Fitosanitarias, Entregas Bodega Riego y Plan Anual del Asesor) */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-2 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setSubTab('fitosanitaria')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-all ${
              subTab === 'fitosanitaria'
                ? 'bg-purple-950 text-white shadow-xs'
                : 'bg-stone-50 dark:bg-stone-800/70 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <FlaskConical className={`w-4 h-4 shrink-0 ${subTab === 'fitosanitaria' ? 'text-purple-300' : 'text-purple-700 dark:text-purple-400'}`} />
              <span className="truncate">Recetas Fitosanitarias (SAG)</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {pendientesFitoCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-black">
                  {pendientesFitoCount} pend.
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  subTab === 'fitosanitaria'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-200'
                }`}
              >
                {ordenesFitosanitarias.length}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('plan_asesor')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-all ${
              subTab === 'plan_asesor'
                ? 'bg-emerald-950 text-white shadow-xs'
                : 'bg-stone-50 dark:bg-stone-800/70 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <CalendarClock className={`w-4 h-4 shrink-0 ${subTab === 'plan_asesor' ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'}`} />
              <span className="truncate">Plan Anual del Asesor</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {planesAsesorPendientesCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-black">
                  {planesAsesorPendientesCount} pend.
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  subTab === 'plan_asesor'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-200'
                }`}
              >
                {planesAsesorCount}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('materiales_riego')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-all ${
              subTab === 'materiales_riego'
                ? 'bg-blue-950 text-white shadow-xs'
                : 'bg-stone-50 dark:bg-stone-800/70 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Wrench className={`w-4 h-4 shrink-0 ${subTab === 'materiales_riego' ? 'text-blue-300' : 'text-blue-700 dark:text-blue-400'}`} />
              <span className="truncate">Entregas Bodega Riego & Materiales</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {pendientesMaterialCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-black">
                  {pendientesMaterialCount} pend.
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  subTab === 'materiales_riego'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-200'
                }`}
              >
                {ordenesMaterialesRiego.length}
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* ==================== PESTAÑA 1: RECETAS FITOSANITARIAS ==================== */}
      {subTab === 'fitosanitaria' && (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200 text-[10px] font-bold uppercase tracking-wider mb-1">
                <FileCheck2 className="w-3 h-3 text-purple-700 dark:text-purple-400" />
                Recetas Agronómicas Oficiales SAG / BPA
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
                Órdenes de Trabajo Fitosanitarias
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Prescripción fitopatológica para <strong>Kiwi Hayward (multi-cuartel)</strong>, Quinta Frutal, Vivero o Casa Patronal, con mezcla de <strong>múltiples productos</strong> y descuento automático de bodega.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
              <ExportDocButtons
                count={ordenesFitosanitarias.length}
                accentClassName="text-purple-800 dark:text-purple-300"
                onExport={(fmt) => exportOrdenesTrabajoPDF(ordenesFitosanitarias, explotacion, fmt)}
              />

              {canEdit && (
                <button
                  onClick={handleOpenNewOrden}
                  className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Emitir Nueva Receta Fitosanitaria</span>
                </button>
              )}
            </div>
          </div>

          {/* Tarjeta Informativa */}
          <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl flex items-center justify-between gap-3 text-xs text-emerald-950 dark:text-emerald-100">
            <div className="flex items-center gap-2.5">
              <Package className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <div>
                <strong className="font-bold">Descuento Multiproducto de Bodega Automatizado:</strong>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                  Al emitir cada orden, todos los insumos de la mezcla se descuentan automáticamente del stock de bodega según la superficie tratada y la dosis prescrita.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-200 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 font-bold text-[10px] uppercase shrink-0">
              Trazabilidad SAG Activa
            </span>
          </div>

          {/* Lista de Órdenes Fitosanitarias */}
          {ordenesFitosanitarias.length === 0 ? (
            <div className="p-8 bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 text-center space-y-2">
              <FlaskConical className="w-8 h-8 text-purple-600 dark:text-purple-400 mx-auto" />
              <div className="text-sm font-bold text-stone-800 dark:text-stone-200">
                No hay recetas fitosanitarias emitidas
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
                Emite una orden fitosanitaria para prescribir aplicaciones y descontar stock de la Bodega Fitosanitaria.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {ordenesFitosanitarias.map((orden) => {
                const isCompletada = orden.estado === 'completada';
                const destinosOrden = getOrdenDestinos(orden);
                const incluyeKiwi = ordenIncluyeKiwi(orden);
                const sinMojamiento = esOrdenSinMojamiento(orden);
                const sectoresTexto = getOrdenSectoresTexto(orden);
                const listaProductos = getOrdenProductosMezcla(orden);
                const totalAguaOrdenL = sinMojamiento
                  ? 0
                  : orden.totalAguaAplicadaL ??
                    Number((orden.superficieTotalHa * (orden.volumenCaldoLHa || 1000)).toFixed(0));
                const capEstanqueOrden =
                  orden.capacidadEstanqueL && orden.capacidadEstanqueL > 0
                    ? orden.capacidadEstanqueL
                    : 2000;
                const tipoEqOrden = inferTipoEquipoAplicacion(
                  orden.equipoAplicacion,
                  capEstanqueOrden,
                  orden.tipoEquipoAplicacion
                );
                const isBombaOrden = tipoEqOrden === 'bomba_espalda';
                const cargasOrden = calcularCargasNebulizador(totalAguaOrdenL, capEstanqueOrden, tipoEqOrden);

                return (
                  <div
                    key={orden.id}
                    className={`bg-white dark:bg-stone-900 rounded-2xl border p-5 shadow-2xs transition-all space-y-4 ${
                      isCompletada
                        ? 'border-emerald-200 dark:border-emerald-800/80'
                        : 'border-amber-300 dark:border-amber-700 ring-1 ring-amber-200 dark:ring-amber-800/60'
                    }`}
                  >
                    {/* Header tarjeta */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono font-bold text-xs ${
                            isCompletada
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {isCompletada ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5 animate-pulse" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-sm text-stone-900 dark:text-stone-100">
                              {orden.codigoReceta}
                            </span>

                            {destinosOrden.map((destId) => {
                              const cfgDest = DESTINOS_APLICACION.find((d) => d.id === destId);
                              return (
                                <span
                                  key={destId}
                                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 flex items-center gap-1 border border-emerald-200 dark:border-emerald-800/80"
                                >
                                  <span>{cfgDest?.icon || '📍'}</span>
                                  <span>{cfgDest?.label || destId}</span>
                                </span>
                              );
                            })}

                            {sinMojamiento && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200 border border-purple-200 dark:border-purple-800/80">
                                {isBombaOrden
                                  ? 'Bomba de Espalda · Sin mojamiento'
                                  : tipoEqOrden === 'otro'
                                  ? `${orden.equipoAplicacion || 'Otro equipo'} · Sin mojamiento`
                                  : 'Sin mojamiento · Cantidad directa'}
                              </span>
                            )}

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                isCompletada
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {orden.estado === 'completada' ? 'Aplicado en Terreno' : 'Pendiente / En Proceso'}
                            </span>

                            {orden.descontadoInventario && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 border border-blue-200 dark:border-blue-800/80 flex items-center gap-1">
                                <Package className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                                Stock Descontado en Bodega
                              </span>
                            )}

                            {!sinMojamiento && orden.ventanaPulverizacionEstado && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border ${
                                  orden.ventanaPulverizacionEstado === 'No Apta'
                                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                                    : orden.ventanaPulverizacionEstado === 'Precaucion'
                                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80'
                                }`}
                              >
                                <Wind className="w-3 h-3" />
                                Pulverización: {orden.ventanaPulverizacionEstado}
                              </span>
                            )}

                            {orden.alertaCarenciaSuperaCosecha && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-700 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 text-rose-700 dark:text-rose-400" />
                                Carencia LMR Supera Cosecha ({orden.fechaCosechaEstimadaRef})
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                            Emitida el {orden.fechaEmision} · Programada: <strong>{orden.fechaProgramada}</strong> · por <strong>{orden.ingenieroAgronomoNombre}</strong>
                          </div>
                        </div>
                      </div>

                      {/* Acciones */}
                      <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
                        <ExportDocButtons
                          compact
                          accentClassName="text-purple-800 dark:text-purple-300"
                          onExport={(fmt) => exportOrdenIndividualPDF(orden, explotacion, fmt)}
                        />

                        <button
                          type="button"
                          onClick={() => setPrintingOrden(orden)}
                          className="px-2.5 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                          title="Vista previa e impresión directa de la orden"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Imprimir</span>
                        </button>

                        {!isCompletada ? (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {canEdit && (
                              <button
                                onClick={() => handleOpenExecute(orden)}
                                className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                Finalizar
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="text-right text-[11px] text-stone-500 dark:text-stone-400 px-1">
                            <div>
                              Aplicador: <strong className="text-emerald-950 dark:text-emerald-100">{orden.aplicadorNombre}</strong>
                            </div>
                            <div className="text-[10px] text-stone-400">{orden.fechaEjecucion}</div>
                          </div>
                        )}

                        {canEdit && (
                          <>
                            <button
                              onClick={() => handleOpenEdit(orden)}
                              className="px-2.5 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                              title="Editar receta fitosanitaria"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>

                            <button
                              onClick={() => setOrdenToDelete(orden)}
                              className="px-2.5 py-1.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-400 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                              title="Eliminar receta"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Información de Destino y Cuarteles */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800">
                        <div className="text-[10px] text-stone-400 font-bold uppercase">
                          {incluyeKiwi ? 'Cuarteles & Destinos Tratados' : 'Destinos / Sectores Tratados'}
                        </div>
                        <div className="font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                          {sectoresTexto}
                        </div>
                        {(!sinMojamiento || orden.superficieTotalHa > 0) && (
                          <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold mt-0.5 font-mono tabular-nums">
                            Superficie Total: {orden.superficieTotalHa} ha
                          </div>
                        )}
                      </div>

                      <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800">
                        <div className="text-[10px] text-stone-400 font-bold uppercase">
                          {sinMojamiento
                            ? 'Objetivo & Salida de Bodega'
                            : isBombaOrden
                            ? 'Objetivo & Bombas de Espalda'
                            : 'Objetivo & Cargas de Nebulizador'}
                        </div>
                        <div className="font-bold text-stone-900 dark:text-stone-100 mt-0.5">{orden.objetivoFitosanitario}</div>
                        {sinMojamiento ? (
                          <div className="text-[11px] text-purple-900 dark:text-purple-200 font-semibold mt-0.5">
                            {orden.equipoAplicacion
                              ? `${orden.equipoAplicacion} · Sin mojamiento (solo cantidades usadas)`
                              : 'Solo cantidades totales usadas (sin mojamiento)'}
                          </div>
                        ) : (
                          <>
                            <div className="text-[11px] text-cyan-950 dark:text-cyan-100 font-bold font-mono tabular-nums mt-0.5">
                              Agua: {totalAguaOrdenL.toLocaleString('es-CL')} L{' '}
                              <span className="font-normal text-stone-500 dark:text-stone-400">
                                ({orden.volumenCaldoLHa || 1000} L/ha)
                              </span>
                            </div>
                            <div className="text-[11px] text-purple-900 dark:text-purple-200 font-bold mt-0.5">
                              {isBombaOrden ? 'Bomba de Espalda' : 'Estanque'} {capEstanqueOrden.toLocaleString('es-CL')} L · {cargasOrden.resumenTexto}
                            </div>
                          </>
                        )}
                      </div>

                      <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800">
                        <div className="text-[10px] text-stone-400 font-bold uppercase">Carencia, Reingreso & Aplicador</div>
                        <div className="font-bold text-amber-900 dark:text-amber-200 mt-0.5 font-mono tabular-nums">
                          Carencia LMR: {orden.carenciaDias} días · REI: {orden.tiempoReingresoHoras}h
                        </div>
                        <div className="text-[11px] text-stone-700 dark:text-stone-300 mt-0.5">
                          Aplicador: <strong>{orden.aplicadorNombre || 'Por confirmar al ejecutar'}</strong>
                        </div>
                      </div>
                    </div>

                    {/* TABLA DE PRODUCTOS */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5 uppercase">
                          <FlaskConical className="w-3.5 h-3.5 text-purple-700 dark:text-purple-400" />
                          {sinMojamiento
                            ? `Productos y Cantidades Usadas (${listaProductos.length} insumos):`
                            : `Receta en Orden de Mezcla para ${isBombaOrden ? 'Bomba de Espalda' : 'Nebulizador'} (${listaProductos.length} insumos):`}
                        </span>
                        {!sinMojamiento && (
                          <span className="text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                            {isBombaOrden
                              ? `Incorporar en cada bomba de ${capEstanqueOrden.toLocaleString('es-CL')} L en secuencia 1° → ${listaProductos.length}°`
                              : `Incorporar al estanque en secuencia 1° → ${listaProductos.length}° (con agua al 50% y agitador)`}
                          </span>
                        )}
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-stone-50 dark:bg-stone-800/70 text-[10px] text-stone-500 dark:text-stone-400 uppercase font-bold border-b border-stone-200 dark:border-stone-800">
                            <tr>
                              {!sinMojamiento && <th className="p-2.5 text-center w-14">Orden</th>}
                              <th className="p-2.5">
                                {sinMojamiento ? 'Producto & Lote FEFO' : 'Producto & Instrucción en Estanque'}
                              </th>
                              <th className="p-2.5">Ing. Activo / Reg. SAG</th>
                              {!sinMojamiento && <th className="p-2.5 text-right">Dosis / Ha</th>}
                              {!sinMojamiento && (
                                <th className="p-2.5 text-right text-cyan-900 dark:text-cyan-200">
                                  {isBombaOrden ? 'Por Bomba' : 'Por Estanque'} ({capEstanqueOrden.toLocaleString('es-CL')} L)
                                </th>
                              )}
                              <th className="p-2.5 text-right font-black text-emerald-950 dark:text-emerald-100">
                                {sinMojamiento ? 'Cantidad Usada' : 'Total Bodega'}
                              </th>
                              <th className="p-2.5 text-center">Carencia / REI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100 dark:divide-stone-800 bg-white dark:bg-stone-900">
                            {listaProductos.map((prod, idx) => {
                              const dosisEst = calcularDosisPorCargaEstanque(
                                prod.totalProductoRequerido,
                                totalAguaOrdenL,
                                capEstanqueOrden,
                                cargasOrden.ultimoEstanqueL
                              );
                              return (
                                <tr key={idx} className="hover:bg-stone-50/70 dark:hover:bg-stone-800/70">
                                  {!sinMojamiento && (
                                    <td className="p-2.5 text-center">
                                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-purple-100 dark:bg-purple-950/70 text-purple-900 dark:text-purple-200 font-black font-mono text-xs border border-purple-200 dark:border-purple-800">
                                        {prod.ordenMezcla || idx + 1}°
                                      </span>
                                    </td>
                                  )}
                                  <td className="p-2.5 font-bold text-stone-900 dark:text-stone-100">
                                    <div>
                                      {prod.nombreInsumo}
                                      {!sinMojamiento && prod.tipoFormulacion && (
                                        <span className="ml-1.5 px-1.5 py-0.2 rounded text-[9px] font-semibold bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800">
                                          {prod.tipoFormulacion}
                                        </span>
                                      )}
                                    </div>
                                    {!sinMojamiento && prod.instruccionTanque && (
                                      <div className="text-[10px] font-normal text-stone-500 dark:text-stone-400 mt-0.5">
                                        {prod.instruccionTanque}
                                      </div>
                                    )}
                                    {(prod.lotesConsumidos?.length || prod.loteAsignado) && (
                                      <div className="text-[10px] font-mono text-emerald-800 dark:text-emerald-300 mt-0.5">
                                        Lote FEFO:{' '}
                                        {prod.lotesConsumidos && prod.lotesConsumidos.length > 0
                                          ? formatResumenLotesConsumidos(prod.lotesConsumidos)
                                          : `${prod.loteAsignado}${
                                              prod.fechaVencimientoLote
                                                ? ` (Vence ${formatProductDateLabel(prod.fechaVencimientoLote)})`
                                                : ''
                                            }`}
                                      </div>
                                    )}
                                    {incluyeKiwi && (() => {
                                      const kEval =
                                        typeof prod.autorizadoKiwi === 'boolean' && prod.estadoAutorizacionKiwi
                                          ? {
                                              autorizadoKiwi: prod.autorizadoKiwi,
                                              estadoAutorizacionKiwi: prod.estadoAutorizacionKiwi,
                                              autorizadoKiwiDetalle: prod.autorizadoKiwiDetalle || '',
                                            }
                                          : evaluateAutorizacionKiwiPorTexto(
                                              prod.nombreInsumo,
                                              prod.ingredienteActivoOComposicion || '',
                                              prod.categoria
                                            );
                                      const cls =
                                        kEval.estadoAutorizacionKiwi === 'autorizado'
                                          ? 'bg-lime-100 dark:bg-lime-950/60 text-lime-900 dark:text-lime-200 border border-lime-300 dark:border-lime-700'
                                          : kEval.estadoAutorizacionKiwi === 'exento'
                                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                                          : kEval.estadoAutorizacionKiwi === 'no_autorizado'
                                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700'
                                          : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700';
                                      const lbl =
                                        kEval.estadoAutorizacionKiwi === 'autorizado'
                                          ? '🥝 Autorizado Kiwi'
                                          : kEval.estadoAutorizacionKiwi === 'exento'
                                          ? '🥝 Apto Kiwi'
                                          : kEval.estadoAutorizacionKiwi === 'no_autorizado'
                                          ? '✕ No Autorizado Kiwi'
                                          : '⚠ Revisar Kiwi';
                                      return (
                                        <span
                                          title={kEval.autorizadoKiwiDetalle}
                                          className={`mt-1 inline-flex items-center px-1.5 py-0.2 rounded-full text-[9px] font-bold ${cls}`}
                                        >
                                          {lbl}
                                        </span>
                                      );
                                    })()}
                                  </td>
                                  <td className="p-2.5 text-stone-600 dark:text-stone-400 font-mono text-[11px]">
                                    <div>{prod.ingredienteActivoOComposicion || 'N/A'}</div>
                                    <div className="text-[10px] text-stone-400">{prod.numeroRegistroSAG || 'SAG'}</div>
                                  </td>
                                  {!sinMojamiento && (
                                    <td className="p-2.5 text-right font-bold text-stone-800 dark:text-stone-200 font-mono tabular-nums">
                                      {prod.soloCantidadTotal ? (
                                        <div>
                                          <span className="text-[10px] font-bold text-purple-800 dark:text-purple-300 uppercase">
                                            Cant. fija
                                          </span>
                                          {prod.dosisPorHa > 0 && (
                                            <div className="text-[10px] font-normal text-stone-500">
                                              (~{prod.dosisPorHa} {prod.unidad}/ha)
                                            </div>
                                          )}
                                        </div>
                                      ) : (
                                        `${prod.dosisPorHa} ${prod.unidad}/ha`
                                      )}
                                    </td>
                                  )}
                                  {!sinMojamiento && (
                                    <td className="p-2.5 text-right font-bold text-cyan-950 dark:text-cyan-100 bg-cyan-50/40 dark:bg-cyan-950/30 font-mono tabular-nums">
                                      <div>
                                        {dosisEst.porEstanqueCompleto} {prod.unidad}
                                      </div>
                                      {formatDosisCargaConEquivalente(dosisEst.porEstanqueCompleto, prod.unidad) && (
                                        <div className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                          ({formatDosisCargaConEquivalente(dosisEst.porEstanqueCompleto, prod.unidad)})
                                        </div>
                                      )}
                                      {dosisEst.porUltimoEstanque !== null && (
                                        <div className="text-[10px] font-normal text-cyan-800 dark:text-cyan-300">
                                          Últ. {cargasOrden.ultimoEstanqueL}L: {dosisEst.porUltimoEstanque} {prod.unidad}
                                          {formatDosisCargaConEquivalente(dosisEst.porUltimoEstanque, prod.unidad)
                                            ? ` (${formatDosisCargaConEquivalente(dosisEst.porUltimoEstanque, prod.unidad)})`
                                            : ''}
                                        </div>
                                      )}
                                    </td>
                                  )}
                                  <td className="p-2.5 text-right font-black text-emerald-900 dark:text-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/40 font-mono tabular-nums">
                                    {prod.totalProductoRequerido} {prod.unidad}
                                  </td>
                                  <td className="p-2.5 text-center font-bold text-amber-900 dark:text-amber-200 font-mono tabular-nums">
                                    {prod.carenciaDias}d / {prod.tiempoReingresoHoras}h
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* EPP Requerido y Observaciones */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs pt-2 border-t border-stone-100 dark:border-stone-800 text-stone-600 dark:text-stone-400">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          EPP Obligatorio:
                        </span>
                        {orden.eppRequerido.map((epp, idx) => (
                          <span key={idx} className="px-2 py-0.5 bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 rounded-md text-[10px]">
                            {epp}
                          </span>
                        ))}
                      </div>

                      {orden.observacionesTecnicas && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 italic">
                          "{orden.observacionesTecnicas}"
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ==================== PESTAÑA 2: PLAN ANUAL DEL ASESOR ==================== */}
      {subTab === 'plan_asesor' && (
        <PlanAnualAsesorPanel
          tareasHuerto={tareasHuerto}
          parcelas={parcelas}
          explotacion={explotacion}
          clima={clima}
          canEdit={Boolean(canEdit && onAddTarea && onUpdateTarea && onDeleteTarea)}
          onAddTarea={(t) => onAddTarea?.(t)}
          onUpdateTarea={(t) => onUpdateTarea?.(t)}
          onDeleteTarea={(id) => onDeleteTarea?.(id)}
          onGenerarOrdenDesdePlan={canEdit ? handleGenerarOrdenDesdePlanAsesor : undefined}
        />
      )}

      {/* ==================== PESTAÑA 2: ENTREGAS BODEGA RIEGO & MATERIALES ==================== */}
      {subTab === 'materiales_riego' && (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 text-[10px] font-bold uppercase tracking-wider mb-1">
                <Wrench className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                Vales y Órdenes de Bodega de Riego & Materiales
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
                Órdenes de Entrega — Bodega Riego & Materiales
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Órdenes aparte para entregar materiales de bodega de riego y pañol (ej. <strong>cinta amarra viña</strong>, goteros, tuberías, alambres, polines, herramientas y EPP) con descuento directo de inventario.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
              <ExportDocButtons
                count={ordenesMaterialesRiego.length}
                accentClassName="text-blue-800 dark:text-blue-300"
                onExport={(fmt) => exportOrdenesMaterialesRiegoPDF(ordenesMaterialesRiego, explotacion, fmt)}
              />

              {canEdit && (
                <button
                  onClick={handleOpenNewMaterialOrden}
                  className="px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Nueva Orden Entrega Riego / Materiales</span>
                </button>
              )}
            </div>
          </div>

          {/* Banner Informativo Bodega Riego */}
          <div className="p-4 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-950 dark:text-blue-100">
            <div className="flex items-center gap-2.5">
              <Package className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
              <div>
                <strong className="font-bold">Control de Salida desde Bodega Riego & Pañol ({materialesRiegoDisponibles.length} productos disponibles):</strong>
                <p className="text-[11px] text-blue-800 dark:text-blue-300 mt-0.5">
                  Las cantidades entregadas en estas órdenes se rebajan automáticamente del stock de Bodega Materiales & Riego sin mezclarse con las recetas fitosanitarias SAG.
                </p>
              </div>
            </div>
            {onNavigateMateriales && (
              <button
                type="button"
                onClick={onNavigateMateriales}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-900 dark:text-blue-200 border border-blue-300 dark:border-blue-700 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <span>Ver Bodega Riego & Materiales</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Buscador y Filtros */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3.5 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={materialSearch}
                onChange={(e) => setMaterialSearch(e.target.value)}
                placeholder="Buscar por material (ej. cinta amarra), receptor, faena o cuartel..."
                className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-700 dark:text-stone-100"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { id: 'todas', label: `Todas (${ordenesMaterialesRiego.length})` },
                { id: 'pendientes', label: `Pendientes (${pendientesMaterialCount})` },
                { id: 'completadas', label: `Entregadas (${ordenesMaterialesRiego.length - pendientesMaterialCount})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMaterialEstadoFilter(f.id as 'todas' | 'pendientes' | 'completadas')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    materialEstadoFilter === f.id
                      ? 'bg-blue-900 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Listado de Órdenes de Entrega de Materiales & Riego */}
          {ordenesMaterialesFiltradas.length === 0 ? (
            <div className="p-8 bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 text-center space-y-3">
              <Wrench className="w-9 h-9 text-blue-700 dark:text-blue-400 mx-auto" />
              <div>
                <div className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  {ordenesMaterialesRiego.length === 0
                    ? 'Aún no hay órdenes de entrega de Bodega de Riego & Materiales'
                    : 'No hay entregas que coincidan con el filtro'}
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto mt-1">
                  Registra aquí las salidas de materiales como cinta amarra viña, goteros, alambres, polines, mallas o herramientas hacia el campo.
                </p>
              </div>
              {canEdit && ordenesMaterialesRiego.length === 0 && (
                <button
                  type="button"
                  onClick={handleOpenNewMaterialOrden}
                  className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crear Primera Orden de Entrega</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {ordenesMaterialesFiltradas.map((orden) => {
                const isCompletada = orden.estado === 'completada';
                const destinosMat = getOrdenDestinos(orden);
                const matIncluyeKiwi = ordenIncluyeKiwi(orden);
                const sectoresMatTxt = getOrdenSectoresTexto(orden);
                const listaMateriales =
                  orden.productos && orden.productos.length > 0
                    ? orden.productos
                    : [
                        {
                          insumoId: orden.insumoId,
                          nombreInsumo: orden.nombreInsumo,
                          categoriaMaterial: 'Material de Bodega',
                          ubicacionBodega: 'Bodega Riego & Materiales',
                          ingredienteActivoOComposicion: '',
                          dosisPorHa: orden.totalProductoRequerido,
                          totalProductoRequerido: orden.totalProductoRequerido,
                          unidad: orden.unidad,
                          carenciaDias: 0,
                          tiempoReingresoHoras: 0,
                        },
                      ];
                const receptor = orden.destinatarioEntrega || orden.aplicadorNombre || 'Por confirmar';

                return (
                  <div
                    key={orden.id}
                    className={`bg-white dark:bg-stone-900 rounded-2xl border p-5 shadow-2xs transition-all space-y-4 ${
                      isCompletada
                        ? 'border-blue-200 dark:border-blue-800/80'
                        : 'border-amber-300 dark:border-amber-700 ring-1 ring-amber-200 dark:ring-amber-800/60'
                    }`}
                  >
                    {/* Header tarjeta material */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono font-bold text-xs ${
                            isCompletada
                              ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {isCompletada ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                        </div>

                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-sm text-stone-900 dark:text-stone-100">
                              {orden.codigoReceta}
                            </span>

                            {destinosMat.map((destId) => {
                              const cfgDest =
                                DESTINOS_MATERIALES.find((d) => d.id === destId) ||
                                DESTINOS_MATERIALES[DESTINOS_MATERIALES.length - 1];
                              return (
                                <span
                                  key={destId}
                                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 flex items-center gap-1 border border-blue-200 dark:border-blue-800/80"
                                >
                                  <span>{cfgDest.icon}</span>
                                  <span>{cfgDest.label}</span>
                                </span>
                              );
                            })}

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                isCompletada
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {isCompletada ? 'Entregado / Recibido' : 'Pendiente de Retiro'}
                            </span>

                            {orden.descontadoInventario ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-50 dark:bg-cyan-950/40 text-cyan-900 dark:text-cyan-200 border border-cyan-200 dark:border-cyan-800/80 flex items-center gap-1">
                                <Package className="w-3 h-3 text-cyan-700 dark:text-cyan-400" />
                                Descontado de Bodega Riego
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-700">
                                Entrega Puntual (Manual)
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                            Emitida el {orden.fechaEmision} por <strong>{orden.ingenieroAgronomoNombre}</strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
                        {!isCompletada && canEdit && (
                          <button
                            onClick={() => handleOpenExecute(orden)}
                            className="px-3.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            Confirmar Entrega
                          </button>
                        )}

                        {canEdit && (
                          <>
                            <button
                              onClick={() => handleOpenEdit(orden)}
                              className="px-2.5 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                              title="Editar orden de entrega"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>

                            <button
                              onClick={() => setOrdenToDelete(orden)}
                              className="px-2.5 py-1.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-400 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                              title="Eliminar orden de entrega"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Eliminar</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Resumen de Destino, Faena y Receptor */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800">
                        <div className="text-[10px] text-stone-400 font-bold uppercase">
                          {matIncluyeKiwi ? 'Cuarteles & Destinos de Uso' : 'Sectores / Áreas Destino'}
                        </div>
                        <div className="font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                          {sectoresMatTxt}
                        </div>
                        {orden.superficieTotalHa > 0 && (
                          <div className="text-[11px] text-blue-800 dark:text-blue-300 font-semibold mt-0.5 font-mono tabular-nums">
                            Superficie Ref.: {orden.superficieTotalHa} ha
                          </div>
                        )}
                      </div>

                      <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800">
                        <div className="text-[10px] text-stone-400 font-bold uppercase">Faena / Motivo de Entrega</div>
                        <div className="font-bold text-stone-900 dark:text-stone-100 mt-0.5">{orden.objetivoFitosanitario}</div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          <span>Fecha entrega: {orden.fechaEjecucion || orden.fechaProgramada}</span>
                        </div>
                      </div>

                      <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800">
                        <div className="text-[10px] text-stone-400 font-bold uppercase">Entregado a (Receptor)</div>
                        <div className="font-bold text-blue-950 dark:text-blue-100 mt-0.5 flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                          <span>{receptor}</span>
                        </div>
                        {(orden.recibidoPorFirma || orden.aplicadorFirma) && (
                          <div className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                            {orden.recibidoPorFirma || orden.aplicadorFirma}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Tabla de Materiales Entregados */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5 uppercase">
                          <Wrench className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                          Detalle de Materiales Entregados ({listaMateriales.length} ítem{listaMateriales.length !== 1 ? 's' : ''}):
                        </span>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-stone-50 dark:bg-stone-800/70 text-[10px] text-stone-500 dark:text-stone-400 uppercase font-bold border-b border-stone-200 dark:border-stone-800">
                            <tr>
                              <th className="p-2.5">Material / Producto</th>
                              <th className="p-2.5">Categoría / Ubicación</th>
                              <th className="p-2.5">Especificación</th>
                              <th className="p-2.5 text-right font-black text-blue-950 dark:text-blue-100">Cantidad Entregada</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100 dark:divide-stone-800 bg-white dark:bg-stone-900">
                            {listaMateriales.map((mat, idx) => (
                              <tr key={idx} className="hover:bg-stone-50/70 dark:hover:bg-stone-800/70">
                                <td className="p-2.5 font-bold text-stone-900 dark:text-stone-100">
                                  {mat.nombreInsumo}
                                </td>
                                <td className="p-2.5 text-stone-600 dark:text-stone-400 text-[11px]">
                                  <span className="font-semibold text-stone-700 dark:text-stone-300">
                                    {mat.categoriaMaterial || CAT_MATERIAL_LABEL[mat.categoria || ''] || 'Material Bodega'}
                                  </span>
                                  {mat.ubicacionBodega && (
                                    <span className="block text-[10px] text-stone-400">{mat.ubicacionBodega}</span>
                                  )}
                                </td>
                                <td className="p-2.5 text-stone-600 dark:text-stone-400 text-[11px]">
                                  {mat.ingredienteActivoOComposicion || '—'}
                                </td>
                                <td className="p-2.5 text-right font-black text-blue-950 dark:text-blue-100 bg-blue-50/50 dark:bg-blue-950/30 font-mono tabular-nums">
                                  {mat.totalProductoRequerido} {mat.unidad}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {orden.observacionesTecnicas && (
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 italic pt-2 border-t border-stone-100 dark:border-stone-800">
                        "{orden.observacionesTecnicas}"
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ==================== MODAL: NUEVA ORDEN DE ENTREGA BODEGA RIEGO / MATERIALES ==================== */}
      {isNewMaterialOrdenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-blue-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-300" />
                Nueva Orden de Entrega — Bodega de Riego & Materiales
              </h3>
              <button onClick={() => setIsNewMaterialOrdenOpen(false)} className="text-blue-200 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleCrearOrdenMaterial} className="p-5 space-y-4 text-xs max-h-[85vh] overflow-y-auto">
              {matFormError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 rounded-xl text-rose-900 dark:text-rose-200 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{matFormError}</span>
                </div>
              )}

              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 rounded-xl text-blue-950 dark:text-blue-100 text-[11px] flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>
                  Al emitir esta orden, las cantidades seleccionadas desde Bodega de Riego & Materiales se descontarán automáticamente del inventario.
                </span>
              </div>

              {/* 1. Destinos (múltiple selección) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block font-bold text-stone-800 dark:text-stone-200 uppercase tracking-wider text-[11px]">
                    1. Destinos / Sectores de Uso (puedes marcar más de 1):
                  </label>
                  <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">
                    {matDestinos.length} seleccionado{matDestinos.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {DESTINOS_MATERIALES.map((d) => {
                    const isSelected = matDestinos.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleToggleMatDestino(d.id)}
                        className={`p-2 rounded-xl border text-center font-bold text-[11px] flex flex-col items-center gap-1 cursor-pointer transition-all relative ${
                          isSelected
                            ? 'bg-blue-100 dark:bg-blue-950/60 border-blue-500 text-blue-950 dark:text-blue-100 ring-1 ring-blue-300 shadow-xs'
                            : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-blue-700 text-white text-[9px] flex items-center justify-center">
                            ✓
                          </span>
                        )}
                        <span className="text-lg">{d.icon}</span>
                        <span className="leading-tight">{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {matDestinos.includes('kiwi') && (
                <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-950 dark:text-emerald-100 text-xs">
                      Cuarteles de Kiwi Destino:
                    </span>
                    {parcelas.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMatCuartelIds(parcelas.map((p) => p.id))}
                          className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 underline cursor-pointer"
                        >
                          Todos
                        </button>
                        <span className="text-stone-300">|</span>
                        <button
                          type="button"
                          onClick={() => setMatCuartelIds(parcelas[0]?.id ? [parcelas[0].id] : [])}
                          className="text-[10px] font-bold text-stone-500 dark:text-stone-400 underline cursor-pointer"
                        >
                          Solo uno
                        </button>
                      </div>
                    )}
                  </div>

                  {parcelas.length === 0 ? (
                    <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-900 dark:text-amber-200 text-[11px]">
                      No hay cuarteles creados todavía. Puedes seleccionar <strong>Infraestructura / Predio</strong> arriba para indicar el sector libremente.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {parcelas.map((p) => {
                        const checked = matCuartelIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`flex items-start gap-2 p-2 rounded-xl border cursor-pointer transition-all ${
                              checked
                                ? 'bg-white dark:bg-stone-900 border-blue-500 ring-1 ring-blue-300'
                                : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleMatCuartel(p.id)}
                              className="mt-0.5 rounded text-blue-800 focus:ring-blue-600 cursor-pointer bg-white dark:bg-stone-800"
                            />
                            <div className="text-xs">
                              <strong className="text-stone-900 dark:text-stone-100 block">{p.nombre}</strong>
                              <span className="text-[10px] text-stone-500 dark:text-stone-400">
                                {p.superficieHa} ha · Sector Riego {p.sectorRiegoNumero}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {matDestinos.some((d) => d !== 'kiwi') && (
                <div className="p-3 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl">
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Nombre del Sector / Zona de Entrega:
                  </label>
                  <input
                    type="text"
                    value={matSectorTexto}
                    onChange={(e) => setMatSectorTexto(e.target.value)}
                    placeholder="ej. Sector Riego 1 y 2, Cabezal Pozo, Fundo Los Castaños..."
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    required
                  />
                </div>
              )}

              {/* 2. Productos de la Bodega de Riego & Materiales */}
              <div className="space-y-3 p-3.5 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-stone-900 dark:text-stone-100 text-xs uppercase tracking-wider block">
                      2. Productos de Bodega de Riego & Materiales a Entregar:
                    </label>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Selecciona uno o más materiales (ej. cinta amarra viña, goteros, alambres, herramientas).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddMaterialEntregaRow}
                    className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs self-start sm:self-center shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar Otro Material</span>
                  </button>
                </div>

                {materialesRiegoDisponibles.length === 0 ? (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-[11px] text-amber-950 dark:text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                      No tienes productos registrados aún en <strong>Bodega Materiales & Riego</strong>. Puedes escribir el producto abajo en modo puntual o registrarlo primero en la bodega para llevar stock.
                    </span>
                    {onNavigateMateriales && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewMaterialOrdenOpen(false);
                          onNavigateMateriales();
                        }}
                        className="px-2.5 py-1 bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 rounded-lg font-bold whitespace-nowrap cursor-pointer shrink-0"
                      >
                        Ir a Bodega Materiales & Riego
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={matBuscadorProducto}
                      onChange={(e) => setMatBuscadorProducto(e.target.value)}
                      placeholder="Buscar rápido en Bodega Riego (ej. cinta, amarra, gotero, alambre, polin)..."
                      className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-[11px] dark:text-stone-100"
                    />
                  </div>
                )}

                <div className="space-y-2.5">
                  {matItemsEntrega.map((row, index) => {
                    const selectedInsumo = materialesRiegoDisponibles.find((m) => m.id === row.insumoId);
                    const dropdownOptions =
                      selectedInsumo && !materialesCatalogoFiltrados.some((m) => m.id === selectedInsumo.id)
                        ? [selectedInsumo, ...materialesCatalogoFiltrados]
                        : materialesCatalogoFiltrados;
                    const qty = Number(row.cantidad) || 0;
                    const stockRestante = selectedInsumo
                      ? roundAgroDecimal(selectedInsumo.stockActual - qty, 4)
                      : 0;
                    const superaStock = Boolean(!row.esManual && selectedInsumo && qty > selectedInsumo.stockActual);

                    return (
                      <div
                        key={index}
                        className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-bold text-xs flex items-center justify-center shrink-0 mt-1">
                            {index + 1}
                          </span>

                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {row.esManual ? (
                              <>
                                <div className="sm:col-span-2">
                                  <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                    Nombre del Material (Entrega Puntual):
                                  </label>
                                  <input
                                    type="text"
                                    value={row.nombreManual}
                                    onChange={(e) =>
                                      handleUpdateMaterialEntregaRow(index, { nombreManual: e.target.value })
                                    }
                                    placeholder="ej. Cinta amarra viña Max Tapener"
                                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                                    required
                                  />
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <div>
                                    <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                      Cantidad:
                                    </label>
                                    <NumericInput
                                      step="any"
                                      min="0.0001"
                                      value={row.cantidad}
                                      onChangeNumber={(val) =>
                                        handleUpdateMaterialEntregaRow(index, { cantidad: val })
                                      }
                                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                                      required
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                      Unidad:
                                    </label>
                                    <select
                                      value={row.unidadManual}
                                      onChange={(e) =>
                                        handleUpdateMaterialEntregaRow(index, {
                                          unidadManual: e.target.value as InsumoInventario['unidad'],
                                        })
                                      }
                                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                                    >
                                      {UNIDADES_MATERIAL_ENTREGA.map((u) => (
                                        <option key={u} value={u}>
                                          {u}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="sm:col-span-2">
                                  <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                    Producto en Bodega Riego & Materiales:
                                  </label>
                                  <select
                                    value={row.insumoId}
                                    onChange={(e) =>
                                      handleUpdateMaterialEntregaRow(index, { insumoId: e.target.value })
                                    }
                                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                                  >
                                    {dropdownOptions.map((m) => (
                                      <option key={m.id} value={m.id}>
                                        {m.nombreComercial} · Stock: {m.stockActual} {m.unidad}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                    Cantidad ({selectedInsumo?.unidad || 'unidades'}):
                                  </label>
                                  <NumericInput
                                    step="any"
                                    min="0.0001"
                                    value={row.cantidad}
                                    onChangeNumber={(val) =>
                                      handleUpdateMaterialEntregaRow(index, { cantidad: val })
                                    }
                                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs text-blue-950 dark:text-blue-100"
                                    required
                                  />
                                </div>
                              </>
                            )}
                          </div>

                          {matItemsEntrega.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMaterialEntregaRow(index)}
                              className="p-1.5 text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                              title="Quitar material"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                          {materialesRiegoDisponibles.length > 0 && (
                            <label className="inline-flex items-center gap-1.5 text-stone-500 dark:text-stone-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={row.esManual}
                                onChange={(e) =>
                                  handleUpdateMaterialEntregaRow(index, {
                                    esManual: e.target.checked,
                                    insumoId: row.insumoId || materialesRiegoDisponibles[0]?.id || '',
                                  })
                                }
                                className="rounded border-stone-300 dark:border-stone-700 text-blue-800"
                              />
                              <span>Escribir material puntual (sin descontar bodega)</span>
                            </label>
                          )}

                          {!row.esManual && selectedInsumo && (
                            <div className="flex items-center gap-3 ml-auto font-mono">
                              <span className="text-stone-500 dark:text-stone-400">
                                Stock actual: <strong className="text-stone-900 dark:text-stone-100">{selectedInsumo.stockActual} {selectedInsumo.unidad}</strong>
                              </span>
                              <span className={superaStock ? 'text-rose-700 dark:text-rose-400 font-bold' : 'text-blue-900 dark:text-blue-200 font-bold'}>
                                Quedará: {Math.max(0, stockRestante)} {selectedInsumo.unidad}
                              </span>
                            </div>
                          )}
                        </div>

                        {superaStock && selectedInsumo && (
                          <div className="text-[10px] text-rose-700 dark:text-rose-400 font-bold flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Atención: La cantidad solicitada ({qty} {selectedInsumo.unidad}) supera el stock disponible ({selectedInsumo.stockActual} {selectedInsumo.unidad}). El stock quedará en 0.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Faena, Receptor y Fecha */}
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    3. Faena / Motivo de Entrega:
                  </label>
                  <input
                    type="text"
                    value={matFaenaMotivo}
                    onChange={(e) => setMatFaenaMotivo(e.target.value)}
                    placeholder="ej. Entrega cinta amarra viña para amarra de cargadores"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    required
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {FAENAS_SUGERIDAS_MATERIALES.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setMatFaenaMotivo(sug)}
                        className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 hover:bg-blue-100 dark:hover:bg-blue-950/60 text-stone-600 dark:text-stone-300 text-[10px] font-semibold cursor-pointer transition-colors"
                      >
                        + {sug}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Entregado a (Trabajador / Cuadrilla):
                    </label>
                    <input
                      type="text"
                      list="lista-receptores-materiales"
                      value={matEntregadoA}
                      onChange={(e) => setMatEntregadoA(e.target.value)}
                      placeholder="ej. Cuadrilla Amarra / Juan Pérez"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
                      required
                    />
                    <datalist id="lista-receptores-materiales">
                      {usuarios.map((u) => (
                        <option key={u.id} value={u.nombre} />
                      ))}
                      <option value="Cuadrilla de Amarra" />
                      <option value="Cuadrilla de Riego" />
                      <option value="Cuadrilla de Poda" />
                    </datalist>
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha de Entrega:
                    </label>
                    <input
                      type="date"
                      value={matFechaEntrega}
                      onChange={(e) => setMatFechaEntrega(e.target.value)}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Estado de Entrega:
                    </label>
                    <select
                      value={matEstadoInicial}
                      onChange={(e) => setMatEstadoInicial(e.target.value as 'completada' | 'en_proceso')}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    >
                      <option value="completada">Entregado ahora en bodega</option>
                      <option value="en_proceso">Pendiente de retiro en bodega</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Observaciones / Detalle Adicional:
                  </label>
                  <textarea
                    value={matObservaciones}
                    onChange={(e) => setMatObservaciones(e.target.value)}
                    rows={2}
                    placeholder="ej. Entregado con máquina amarradora y corchetes para hileras 1 a 12."
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsNewMaterialOrdenOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Emitir Orden de Entrega ({matItemsEntrega.length} ítem{matItemsEntrega.length !== 1 ? 's' : ''})</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EMITIR NUEVA RECETA FITOSANITARIA ==================== */}
      {isNewOrdenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-purple-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-purple-400" />
                Emitir Orden Fitosanitaria (Descuento Automático Bodega)
              </h3>
              <button onClick={() => setIsNewOrdenOpen(false)} className="text-purple-200 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleCrearOrden} className="p-5 space-y-4 text-xs max-h-[85vh] overflow-y-auto">
              {formError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 rounded-xl text-rose-900 dark:text-rose-200 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/80 rounded-xl text-purple-950 dark:text-purple-100 text-[11px] flex items-center gap-2">
                <Package className="w-4 h-4 text-purple-700 dark:text-purple-400 shrink-0" />
                <span>
                  Al emitir esta receta, se rebajarán de forma automática todas las cantidades prescritas del stock de la bodega de fitosanitarios.
                </span>
              </div>

              {/* Semáforo de Ventana de Pulverización, Delta-T y Lavado 6-12h */}
              <VentanaPulverizacionPanel
                clima={clima}
                lat={explotacion?.latitud ?? -39.628593}
                lng={explotacion?.longitud ?? -72.461085}
                variant="compact"
              />

              {/* Fechas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-amber-50/50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Fecha Programada Aplicación:</span>
                  </label>
                  <input
                    type="date"
                    value={fechaProgramada}
                    onChange={(e) => setFechaProgramada(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Fecha Estimada de Cosecha (Validar Carencia LMR):
                  </label>
                  <input
                    type="date"
                    value={fechaCosechaEstimadaRef}
                    onChange={(e) => setFechaCosechaEstimadaRef(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
              </div>

              {/* 1. Destinos (selección múltiple) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block font-bold text-stone-800 dark:text-stone-200 uppercase tracking-wider text-[11px]">
                    1. Destinos de la Aplicación (puedes seleccionar más de 1):
                  </label>
                  <span className="text-[10px] font-bold text-purple-800 dark:text-purple-300">
                    {destinosSeleccionados.length} seleccionado{destinosSeleccionados.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {DESTINOS_APLICACION.map((d) => {
                    const isSelected = destinosSeleccionados.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleToggleDestino(d.id)}
                        className={`p-2.5 rounded-xl border text-center font-bold text-xs flex flex-col items-center gap-1 cursor-pointer transition-all relative ${
                          isSelected
                            ? 'bg-purple-100 dark:bg-purple-950/60 border-purple-400 dark:border-purple-600 text-purple-950 dark:text-purple-100 ring-1 ring-purple-300 shadow-xs'
                            : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-purple-700 text-white text-[9px] flex items-center justify-center">
                            ✓
                          </span>
                        )}
                        <span className="text-xl">{d.icon}</span>
                        <span>{d.label}</span>
                      </button>
                    );
                  })}
                </div>
                {esSinMojamientoNuevo && (
                  <div className="mt-2 p-2.5 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/80 rounded-xl text-[11px] text-purple-950 dark:text-purple-100 flex items-center gap-2">
                    <Info className="w-4 h-4 text-purple-700 dark:text-purple-300 shrink-0" />
                    <span>
                      {tipoEquipoAplicacion !== 'nebulizador' ? (
                        <>
                          Sistema <strong>{tipoEquipoAplicacion === 'bomba_espalda' ? 'Bomba de Espalda' : 'distinto al nebulizador'}</strong>: sin mojamiento (L/ha) ni cargas de estanque; ingresa solo las <strong>cantidades totales usadas</strong>.
                        </>
                      ) : (
                        <>
                          Modo <strong>Fuera de Kiwi</strong>: no se solicita mojamiento (L/ha) ni cargas de estanque; solo ingresa las <strong>cantidades totales usadas</strong> de cada producto.
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* 2. Cuarteles de Kiwi (si Kiwi está entre los destinos) */}
              {incluyeKiwiNuevo && (
                <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-emerald-950 dark:text-emerald-100 text-xs">
                        Seleccionar Cuarteles de Kiwi Destino (Puede seleccionar más de 1):
                      </span>
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                        Marque todos los cuarteles que recibirán esta aplicación fitosanitaria.
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedCuartelIds(parcelas.map((p) => p.id))}
                        className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-emerald-100 underline cursor-pointer"
                      >
                        Todos
                      </button>
                      <span className="text-stone-300">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedCuartelIds(parcelas[0]?.id ? [parcelas[0].id] : [])}
                        className="text-[10px] font-bold text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-100 underline cursor-pointer"
                      >
                        Solo uno
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {parcelas.length === 0 ? (
                      <div className="col-span-full p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl text-amber-900 dark:text-amber-200 text-xs">
                        ⚠️ No tienes cuarteles registrados. Ve a la pestaña <strong>Cuarteles & Mapa</strong> para crear tus cuarteles reales o desmarca Kiwi arriba.
                      </div>
                    ) : (
                      parcelas.map((p) => {
                        const isChecked = selectedCuartelIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-white dark:bg-stone-900 border-emerald-500 shadow-2xs ring-1 ring-emerald-300'
                                : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:bg-white dark:hover:bg-stone-800'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleCuartel(p.id)}
                              className="mt-0.5 rounded text-emerald-700 dark:text-emerald-400 focus:ring-emerald-500 cursor-pointer bg-white dark:bg-stone-800"
                            />
                            <div className="text-xs">
                              <strong className="text-stone-900 dark:text-stone-100 block">{p.nombre}</strong>
                              <div className="text-[11px] text-stone-500 dark:text-stone-400">
                                {p.superficieHa} ha · {p.sistemaConduccion} · Sector Riego {p.sectorRiegoNumero}
                              </div>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>

                  <div className="pt-1 flex items-center justify-between text-xs font-bold text-emerald-950 dark:text-emerald-100 border-t border-emerald-200/60 dark:border-emerald-800/80">
                    <span>Cuarteles seleccionados: {selectedCuartelIds.length}</span>
                    <span className="text-sm">Superficie Total a Tratar: {superficieTotalCalculada} ha</span>
                  </div>
                </div>
              )}

              {/* 2b. Detalle de sectores adicionales fuera de Kiwi */}
              {incluyeNoKiwiNuevo && (
                <div className="p-3.5 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2.5">
                  <div className="font-bold text-stone-900 dark:text-stone-100 text-xs flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                    <span>
                      {incluyeKiwiNuevo
                        ? 'Sectores adicionales (fuera de Kiwi):'
                        : 'Detalle específico del sector (opcional):'}
                    </span>
                  </div>
                  <div className={`grid grid-cols-1 ${incluyeKiwiNuevo ? 'sm:grid-cols-3' : ''} gap-2.5`}>
                    <div className={incluyeKiwiNuevo ? 'sm:col-span-2' : ''}>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Nombre del Sector, Cuartel o Zona:
                      </label>
                      <input
                        type="text"
                        value={nombreSectorNoKiwi}
                        onChange={(e) => setNombreSectorNoKiwi(e.target.value)}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                        placeholder={formatNonKiwiDefaultSector(destinosSeleccionados) || 'ej. Quinta Frutal - Manzanos y Nogales'}
                      />
                    </div>
                    {incluyeKiwiNuevo && (
                      <div>
                        <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                          Superficie Extra (ha, opc.):
                        </label>
                        <NumericInput
                          step="any"
                          min="0"
                          value={superficieNoKiwiHa}
                          emptyFallback={0}
                          onChangeNumber={(val) => setSuperficieNoKiwiHa(val)}
                          className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-emerald-900 dark:text-emerald-200"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. Productos */}
              <div className="space-y-3 p-3.5 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-stone-900 dark:text-stone-100 text-xs uppercase tracking-wider block">
                      {esSinMojamientoNuevo
                        ? '3. Productos y Cantidades Totales Usadas:'
                        : '3. Mezcla en Orden de Incorporación al Nebulizador:'}
                    </label>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {esSinMojamientoNuevo
                        ? 'Se descontará de Bodega exactamente la cantidad total que escribas en cada producto.'
                        : 'Puedes calcular por Dosis/Ha o fijar una Cantidad Exacta de Bodega (ni el hectariaje ni el estanque alteran una cantidad fija).'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!esSinMojamientoNuevo && (
                      <button
                        type="button"
                        onClick={() => {
                          const allExact = productosMezcla.every((m) => Boolean(m.soloCantidadTotal));
                          setProductosMezcla((prev) =>
                            prev.map((m) => {
                              if (!allExact) {
                                const calc = roundAgroDecimal(superficieTotalCalculada * (m.dosisPorHa || 0), 4);
                                return {
                                  ...m,
                                  soloCantidadTotal: true,
                                  cantidadUsada:
                                    m.soloCantidadTotal && m.cantidadUsada > 0
                                      ? m.cantidadUsada
                                      : calc > 0
                                      ? calc
                                      : m.cantidadUsada || 1,
                                };
                              }
                              return {
                                ...m,
                                soloCantidadTotal: false,
                                dosisPorHa:
                                  superficieTotalCalculada > 0 && m.cantidadUsada > 0
                                    ? roundAgroDecimal(m.cantidadUsada / superficieTotalCalculada, 4)
                                    : m.dosisPorHa,
                              };
                            })
                          );
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                          productosMezcla.every((m) => Boolean(m.soloCantidadTotal))
                            ? 'bg-purple-800 text-white border-purple-800'
                            : 'bg-white dark:bg-stone-900 text-purple-900 dark:text-purple-200 border-purple-300 dark:border-purple-700 hover:bg-purple-50 dark:hover:bg-purple-950/50'
                        }`}
                        title="Descontar exactamente la cantidad emitida sin recalcular por hectáreas"
                      >
                        {productosMezcla.every((m) => Boolean(m.soloCantidadTotal))
                          ? '✓ Usando Cantidades Exactas'
                          : 'Ingresar Cantidades Exactas'}
                      </button>
                    )}

                    {!esSinMojamientoNuevo && productosMezcla.length > 1 && (
                      <button
                        type="button"
                        onClick={handleAutoOrdenarMezcla}
                        className="px-2.5 py-1.5 bg-purple-100 dark:bg-purple-950/60 hover:bg-purple-200 dark:hover:bg-purple-900/60 text-purple-900 dark:text-purple-200 border border-purple-300 dark:border-purple-700 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Ordenar automáticamente: Corrector pH -> Polvos WP/WG -> Suspensiones SC -> Solubles SL -> Emulsiones EC -> Coadyuvantes"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Orden Agronómico Auto</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleAddProductoMezcla}
                      className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar Otro Producto</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {productosMezcla.map((item, index) => {
                    const insumoSeleccionado =
                      productosFitoDisponibles.find((i) => i.id === item.insumoId) || productosFitoDisponibles[0];
                    const usarCantidadExactaRow = esSinMojamientoNuevo || Boolean(item.soloCantidadTotal);
                    const totalReq = usarCantidadExactaRow
                      ? roundAgroDecimal(item.cantidadUsada, 4)
                      : roundAgroDecimal(superficieTotalCalculada * item.dosisPorHa, 4);
                    const totalAguaDraftL = esSinMojamientoNuevo
                      ? 0
                      : Number((superficieTotalCalculada * (Number(volumenCaldoLHa) || 0)).toFixed(0));
                    const capEstDraft = capacidadEstanqueL > 0 ? capacidadEstanqueL : 2000;
                    const cargasDraft = calcularCargasNebulizador(totalAguaDraftL, capEstDraft, tipoEquipoAplicacion);
                    const dosisEstDraft = calcularDosisPorCargaEstanque(
                      totalReq,
                      totalAguaDraftL,
                      capEstDraft,
                      cargasDraft.ultimoEstanqueL
                    );
                    const stockSuficiente = insumoSeleccionado ? insumoSeleccionado.stockActual >= totalReq : false;
                    const fefoRow = insumoSeleccionado
                      ? evaluarFefoProducto(productosFitoDisponibles, insumoSeleccionado.id, totalReq)
                      : null;

                    return (
                      <div
                        key={index}
                        className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 shadow-2xs space-y-2 relative"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-col items-center gap-1 shrink-0">
                            <span className="w-7 h-7 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200 font-black font-mono text-xs flex items-center justify-center border border-purple-200 dark:border-purple-800">
                              {index + 1}°
                            </span>
                            {!esSinMojamientoNuevo && productosMezcla.length > 1 && (
                              <div className="flex flex-col gap-0.5">
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => handleMoveProductoMezcla(index, -1)}
                                  className="p-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 disabled:opacity-30 cursor-pointer"
                                  title="Subir en orden de mezcla"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === productosMezcla.length - 1}
                                  onClick={() => handleMoveProductoMezcla(index, 1)}
                                  className="p-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 disabled:opacity-30 cursor-pointer"
                                  title="Bajar en orden de mezcla"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex-1 space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                  Producto Fitosanitario / Fertilizante:
                                </label>
                                <select
                                  value={item.insumoId || insumoSeleccionado?.id || ''}
                                  onChange={(e) => handleUpdateProductoMezcla(index, 'insumoId', e.target.value)}
                                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                                >
                                  {productosFitoDisponibles.map((f) => {
                                    const kEst =
                                      f.estadoAutorizacionKiwi ||
                                      evaluateAutorizacionKiwiPorTexto(
                                        f.nombreComercial,
                                        f.ingredienteActivo || f.composicionFertilizante || '',
                                        f.categoriaFito || f.categoria
                                      ).estadoAutorizacionKiwi;
                                    const kTag =
                                      kEst === 'autorizado'
                                        ? '[🥝 Kiwi OK]'
                                        : kEst === 'exento'
                                        ? '[🥝 Exento]'
                                        : kEst === 'no_autorizado'
                                        ? '[✕ No Kiwi]'
                                        : '[⚠ Revisar Kiwi]';
                                    return (
                                      <option key={f.id} value={f.id}>
                                        {incluyeKiwiNuevo ? `${kTag} ` : ''}{f.nombreComercial} ({f.categoriaFito || f.tipo}) · Stock: {f.stockActual} {f.unidad}
                                      </option>
                                    );
                                  })}
                                </select>
                              </div>

                              <div>
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                  <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase">
                                    {usarCantidadExactaRow
                                      ? `Total Bodega (${insumoSeleccionado?.unidad || 'kg'}):`
                                      : `Dosis / Ha (${insumoSeleccionado?.unidad || 'kg'}/ha):`}
                                  </label>
                                  {!esSinMojamientoNuevo && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateProductoMezcla(
                                          index,
                                          'soloCantidadTotal',
                                          !item.soloCantidadTotal
                                        )
                                      }
                                      className="text-[10px] font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                                    >
                                      {usarCantidadExactaRow ? 'Usar Dosis/Ha' : 'Cantidad Exacta'}
                                    </button>
                                  )}
                                </div>
                                {usarCantidadExactaRow ? (
                                  <NumericInput
                                    step="any"
                                    min="0.0001"
                                    value={item.cantidadUsada}
                                    onChangeNumber={(val) => handleUpdateProductoMezcla(index, 'cantidadUsada', val)}
                                    className="w-full p-2 bg-white dark:bg-stone-800 border border-purple-400 dark:border-purple-600 rounded-lg font-bold text-xs text-purple-950 dark:text-purple-100"
                                    required
                                  />
                                ) : (
                                  <NumericInput
                                    step="any"
                                    min="0.0001"
                                    value={item.dosisPorHa}
                                    onChangeNumber={(val) => handleUpdateProductoMezcla(index, 'dosisPorHa', val)}
                                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                                    required
                                  />
                                )}
                                {!esSinMojamientoNuevo && usarCantidadExactaRow && (
                                  <span className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold block mt-0.5">
                                    Fijo en Bodega · no cambia por ha ni estanque
                                  </span>
                                )}
                              </div>
                            </div>

                            {!esSinMojamientoNuevo && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                    Formulación (Orden en Estanque):
                                  </label>
                                  <select
                                    value={item.tipoFormulacion || 'SC / SE (Suspensión Concentrada)'}
                                    onChange={(e) => handleUpdateProductoMezcla(index, 'tipoFormulacion', e.target.value)}
                                    className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-[11px] font-semibold dark:text-stone-100"
                                  >
                                    {FORMULACIONES_TANQUE.map((opt) => (
                                      <option key={opt.id} value={opt.id}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                    Nota en Nebulizador (Opcional):
                                  </label>
                                  <input
                                    type="text"
                                    value={item.instruccionTanque || ''}
                                    onChange={(e) => handleUpdateProductoMezcla(index, 'instruccionTanque', e.target.value)}
                                    placeholder="Ej. Pre-diluir en balde antes de agregar"
                                    className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-[11px] dark:text-stone-100"
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          {productosMezcla.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveProductoMezcla(index)}
                              className="p-1.5 text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                              title="Quitar producto de la orden"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {insumoSeleccionado && (
                          <div className={`p-2 bg-stone-50 dark:bg-stone-800/70 rounded-lg text-[11px] grid grid-cols-2 ${esSinMojamientoNuevo ? 'sm:grid-cols-4' : 'sm:grid-cols-5'} gap-2 text-stone-600 dark:text-stone-400 border border-stone-100 dark:border-stone-800`}>
                            <div>
                              <span className="text-stone-400 text-[10px] uppercase block font-bold">Activo / Comp:</span>
                              <strong className="text-stone-800 dark:text-stone-200 truncate block">
                                {insumoSeleccionado.composicionFertilizante || insumoSeleccionado.ingredienteActivo || 'N/A'}
                              </strong>
                            </div>

                            <div>
                              <span className="text-stone-400 text-[10px] uppercase block font-bold">Stock Bodega:</span>
                              <span
                                className={`font-bold ${
                                  insumoSeleccionado.stockActual <= insumoSeleccionado.stockMinimo
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-emerald-950 dark:text-emerald-100'
                                }`}
                              >
                                {insumoSeleccionado.stockActual} {insumoSeleccionado.unidad}
                              </span>
                            </div>

                            <div>
                              <span className="text-stone-400 text-[10px] uppercase block font-bold">Carencia / REI:</span>
                              <span>
                                {insumoSeleccionado.periodoCarenciaDias || 0}d / {insumoSeleccionado.tiempoReingresoHoras || 0}h
                              </span>
                            </div>

                            {!esSinMojamientoNuevo && (
                              <div className="text-right">
                                <span className="text-cyan-700 dark:text-cyan-400 text-[10px] uppercase block font-bold">
                                  Por Estanque ({capEstDraft}L):
                                </span>
                                <strong className="text-cyan-950 dark:text-cyan-100 font-black font-mono text-xs">
                                  {dosisEstDraft.porEstanqueCompleto} {insumoSeleccionado.unidad}
                                </strong>
                              </div>
                            )}

                            <div className="text-right">
                              <span className="text-stone-400 text-[10px] uppercase block font-bold">
                                {esSinMojamientoNuevo ? 'Cantidad a Descontar:' : 'Total Bodega:'}
                              </span>
                              <strong className="text-emerald-900 dark:text-emerald-200 font-black font-mono text-xs">
                                {totalReq} {insumoSeleccionado.unidad}
                              </strong>
                            </div>
                          </div>
                        )}

                        {fefoRow && insumoSeleccionado && (
                          <div className="space-y-1.5">
                            {fefoRow.lotePrincipalFefo && !fefoRow.estaBloqueadoPorVencimiento && (
                              <div className="text-[10px] px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-mono flex flex-wrap items-center justify-between gap-1.5">
                                <span>
                                  <strong>Despacho FEFO:</strong>{' '}
                                  {fefoRow.planDeduccion.length > 0
                                    ? formatResumenLotesConsumidos(fefoRow.planDeduccion)
                                    : `${fefoRow.lotePrincipalFefo.codigoLote} (${
                                        fefoRow.lotePrincipalFefo.sinVencimiento
                                          ? 'Sin vencimiento'
                                          : `Vence ${formatProductDateLabel(fefoRow.lotePrincipalFefo.fechaVencimiento)}`
                                      })`}
                                </span>
                                <span className="font-bold">
                                  Vigente: {fefoRow.stockValidoDisponible} {insumoSeleccionado.unidad}
                                </span>
                              </div>
                            )}

                            {fefoRow.estaBloqueadoPorVencimiento && (
                              <div className="text-[11px] px-2.5 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-100 font-bold flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                <span>
                                  {fefoRow.motivoBloqueo} Depure el lote vencido o ingrese stock vigente en Bodega antes de autorizar esta receta.
                                </span>
                              </div>
                            )}

                            {fefoRow.tieneVencidosConStock && !fefoRow.estaBloqueadoPorVencimiento && (
                              <div className="text-[10px] px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 font-semibold flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                <span>
                                  Aviso Bodega: hay {fefoRow.stockVencidoDisponible} {insumoSeleccionado.unidad} en lote(s) vencido(s) omitido(s). Se descontará únicamente de lote(s) vigente(s) ({fefoRow.stockValidoDisponible} {insumoSeleccionado.unidad} disponibles).
                                </span>
                              </div>
                            )}

                            {!fefoRow.estaBloqueadoPorVencimiento && !fefoRow.tieneVencidosConStock && fefoRow.tieneProximoAVencer && (
                              <div className="text-[10px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-semibold flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                <span>
                                  Lote FEFO próximo a vencer (&lt;= 30 días): se priorizará el lote {fefoRow.lotePrincipalFefo?.codigoLote}.
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {!stockSuficiente && insumoSeleccionado && !fefoRow?.estaBloqueadoPorVencimiento && (
                          <div className="text-[10px] text-rose-700 dark:text-rose-400 font-bold flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Atención: La cantidad requerida ({totalReq} {insumoSeleccionado.unidad}) supera el stock actual disponible ({insumoSeleccionado.stockActual} {insumoSeleccionado.unidad}).
                          </div>
                        )}

                        {incluyeKiwiNuevo && insumoSeleccionado && (() => {
                          const kEval =
                            typeof insumoSeleccionado.autorizadoKiwi === 'boolean' &&
                            insumoSeleccionado.estadoAutorizacionKiwi
                              ? {
                                  autorizadoKiwi: insumoSeleccionado.autorizadoKiwi,
                                  estadoAutorizacionKiwi: insumoSeleccionado.estadoAutorizacionKiwi,
                                  autorizadoKiwiDetalle: insumoSeleccionado.autorizadoKiwiDetalle || '',
                                }
                              : evaluateAutorizacionKiwiPorTexto(
                                  insumoSeleccionado.nombreComercial,
                                  insumoSeleccionado.ingredienteActivo ||
                                    insumoSeleccionado.composicionFertilizante ||
                                    '',
                                  insumoSeleccionado.categoriaFito || insumoSeleccionado.categoria
                                );
                          if (kEval.autorizadoKiwi) {
                            return (
                              <div className="text-[10px] px-2.5 py-1 rounded-lg bg-lime-50 dark:bg-lime-950/40 border border-lime-300 dark:border-lime-800 text-lime-900 dark:text-lime-200 font-bold">
                                🥝 Producto autorizado/apto para aplicación en Kiwi.
                              </div>
                            );
                          }
                          return (
                            <div className={`text-[10px] px-2.5 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 ${
                              kEval.estadoAutorizacionKiwi === 'no_autorizado'
                                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
                                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                            }`}>
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {kEval.estadoAutorizacionKiwi === 'no_autorizado'
                                  ? `No autorizado para Kiwi: ${kEval.autorizadoKiwiDetalle}`
                                  : `Revisar etiqueta SAG para Kiwi: ${kEval.autorizadoKiwiDetalle}`}
                              </span>
                            </div>
                          );
                        })()}

                        {insumoSeleccionado && (() => {
                          const evalLmr = evaluarCarenciaVsCosecha({
                            fechaAplicacion: fechaProgramada,
                            carenciaDias: insumoSeleccionado.periodoCarenciaDias || 0,
                            fechaCosechaEstimada: fechaCosechaEstimadaRef || undefined,
                          });
                          return (
                            <div
                              className={`text-[10px] px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 ${
                                evalLmr.nivel === 'critico'
                                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 font-bold'
                                  : evalLmr.nivel === 'estrecho'
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                                  : evalLmr.nivel === 'seguro'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
                                  : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                              }`}
                            >
                              {evalLmr.nivel === 'critico' || evalLmr.nivel === 'estrecho' ? (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{evalLmr.mensaje}</span>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. Objetivo y Aplicador */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Objetivo Fitosanitario:</label>
                  <input
                    type="text"
                    value={objetivoFitosanitario}
                    onChange={(e) => setObjetivoFitosanitario(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    placeholder="ej. Control preventivo Psa y Botrytis"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Aplicador Asignado (Opcional):
                  </label>
                  <select
                    value={aplicadorOrdenNuevo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAplicadorOrdenNuevo(val);
                      if (val !== '__manual__') setAplicadorManualNuevo('');
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
                  >
                    <option value="">Asignar al finalizar en terreno</option>
                    <optgroup label="Usuarios con acceso a la app">
                      {usuarios.map((u) => (
                        <option key={u.id} value={u.nombre}>
                          {u.nombre} {u.carnetSAGVigente ? '(Carnet SAG Vigente)' : ''}
                        </option>
                      ))}
                    </optgroup>
                    {aplicadoresExternos.length > 0 && (
                      <optgroup label="Aplicadores externos (sin acceso app)">
                        {aplicadoresExternos.map((ext) => (
                          <option key={ext} value={ext}>
                            {ext} (Externo)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__manual__">+ Otro aplicador externo (escribir nombre)...</option>
                  </select>
                  {aplicadorOrdenNuevo === '__manual__' && (
                    <input
                      type="text"
                      value={aplicadorManualNuevo}
                      onChange={(e) => setAplicadorManualNuevo(e.target.value)}
                      placeholder="Nombre completo del aplicador (ej. Pedro Soto · Carnet SAG)"
                      className="w-full mt-1.5 p-2 bg-white dark:bg-stone-800 border border-purple-400 dark:border-purple-600 rounded-lg font-semibold text-xs dark:text-stone-100"
                      autoFocus
                      required
                    />
                  )}
                </div>
              </div>

              {/* Selector de Equipo de Aplicación (siempre visible para cambiar entre Nebulizador / Bomba / Otro) */}
              <div className="p-3.5 bg-purple-50/60 dark:bg-purple-950/35 border border-purple-200 dark:border-purple-800/80 rounded-xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block font-bold text-purple-950 dark:text-purple-100 text-xs uppercase tracking-wider">
                      4. Sistema / Equipo de Aplicación:
                    </label>
                    <p className="text-[11px] text-purple-900/80 dark:text-purple-200/80">
                      {esSinMojamientoNuevo
                        ? 'Al usar un equipo distinto al nebulizador (o aplicar fuera de Kiwi), se quita el mojamiento y solo se registran las cantidades usadas.'
                        : 'Elige Nebulizador para calcular mojamiento (L/ha) y cargas, o cambia a Bomba de Espalda / Otro para quitar el mojamiento.'}
                    </p>
                  </div>

                  {maquinariasAplicacion.length > 0 && (
                    <select
                      value={maquinariaIdSeleccionada}
                      onChange={(e) => {
                        const id = e.target.value;
                        setMaquinariaIdSeleccionada(id);
                        const maq = maquinariasAplicacion.find((m) => m.id === id);
                        if (!maq) return;
                        const nextTipo: TipoEquipoAplicacion =
                          maq.tipo === 'bomba_espalda'
                            ? 'bomba_espalda'
                            : maq.tipo === 'pulverizador' || maq.tipo === 'atomizador'
                            ? 'nebulizador'
                            : 'otro';
                        const cap = inferCapacidadDesdeMaquinaria(maq);
                        handleAplicarSistemaEquipoNuevo(
                          nextTipo,
                          `${maq.nombre}${maq.marcaModelo ? ` · ${maq.marcaModelo}` : ''}`,
                          cap,
                          id
                        );
                      }}
                      className="px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-purple-300 dark:border-purple-700 rounded-lg text-[11px] font-bold dark:text-stone-100 max-w-xs"
                    >
                      <option value="">Usar maquinaria registrada...</option>
                      {maquinariasAplicacion.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nombre} ({m.tipo === 'bomba_espalda' ? 'Bomba Espalda' : m.tipo})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Tipo de equipo segmentado */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'nebulizador',
                        label: 'Nebulizador / Turbo',
                        defaultL: 2000,
                        defaultName: 'Nebulizador / Turbo Pulverizador',
                      },
                      {
                        id: 'bomba_espalda',
                        label: 'Bomba de Espalda',
                        defaultL: 16,
                        defaultName: 'Bomba de Espalda',
                      },
                      {
                        id: 'otro',
                        label: 'Otro Equipo',
                        defaultL: 400,
                        defaultName: 'Otro Pulverizador',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = tipoEquipoAplicacion === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const shouldReplaceName =
                            !equipoAplicacion.trim() ||
                            equipoAplicacion.startsWith('Nebulizador') ||
                            equipoAplicacion.startsWith('Bomba de Espalda') ||
                            equipoAplicacion.startsWith('Otro Pulverizador');
                          const nextCap =
                            opt.id === 'nebulizador' && capacidadEstanqueL <= 50
                              ? opt.defaultL
                              : opt.id === 'bomba_espalda' && (capacidadEstanqueL > 50 || !capacidadEstanqueL)
                              ? opt.defaultL
                              : undefined;
                          handleAplicarSistemaEquipoNuevo(
                            opt.id,
                            shouldReplaceName ? opt.defaultName : undefined,
                            nextCap,
                            ''
                          );
                        }}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-purple-800 text-white border-purple-800 shadow-2xs'
                            : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-stone-300 dark:border-stone-700 hover:bg-purple-50 dark:hover:bg-stone-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {!esSinMojamientoNuevo ? (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Mojamiento (L/ha):</label>
                      <NumericInput
                        integer
                        step="50"
                        min="0"
                        value={volumenCaldoLHa}
                        onChangeNumber={(val) => setVolumenCaldoLHa(val)}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono tabular-nums dark:text-stone-100"
                        required
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Capacidad Estanque (L):
                      </label>
                      <NumericInput
                        step="any"
                        min="1"
                        value={capacidadEstanqueL}
                        onChangeNumber={(val) => setCapacidadEstanqueL(val)}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono tabular-nums dark:text-stone-100"
                        required
                      />
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {[400, 1000, 1500, 2000].map((lit) => (
                          <button
                            key={lit}
                            type="button"
                            onClick={() => setCapacidadEstanqueL(lit)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono cursor-pointer border transition-colors ${
                              capacidadEstanqueL === lit
                                ? 'bg-purple-800 text-white border-purple-800'
                                : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-300 dark:border-stone-700 hover:bg-purple-50 dark:hover:bg-stone-700'
                            }`}
                          >
                            {lit} L
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre / Modelo Equipo:</label>
                      <input
                        type="text"
                        value={equipoAplicacion}
                        onChange={(e) => setEquipoAplicacion(e.target.value)}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                        placeholder="Nebulizador / Turbo Pulverizador"
                      />
                    </div>

                    <div className="p-2 bg-cyan-50/80 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/80 rounded-lg flex flex-col justify-center">
                      <span className="text-[10px] font-bold uppercase text-cyan-800 dark:text-cyan-300">
                        Agua &amp; Cargas ({superficieTotalCalculada} ha)
                      </span>
                      <strong className="text-xs font-black font-mono text-cyan-950 dark:text-cyan-100 tabular-nums">
                        {Number((superficieTotalCalculada * (Number(volumenCaldoLHa) || 0)).toFixed(0)).toLocaleString('es-CL')} L
                      </strong>
                      <span className="text-[10px] text-cyan-800 dark:text-cyan-300 font-semibold">
                        {calcularCargasNebulizador(
                          Number((superficieTotalCalculada * (Number(volumenCaldoLHa) || 0)).toFixed(0)),
                          capacidadEstanqueL || 2000,
                          tipoEquipoAplicacion
                        ).resumenTexto}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre / Detalle Equipo:</label>
                      <input
                        type="text"
                        value={equipoAplicacion}
                        onChange={(e) => setEquipoAplicacion(e.target.value)}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                        placeholder={
                          tipoEquipoAplicacion === 'bomba_espalda'
                            ? 'Bomba de Espalda'
                            : 'Otro Pulverizador / Manual'
                        }
                      />
                    </div>
                    <div className="p-2 bg-white/80 dark:bg-stone-900/70 border border-purple-200 dark:border-purple-800/70 rounded-lg text-[11px] text-purple-900 dark:text-purple-200 font-semibold">
                      Sin mojamiento (L/ha) ni cálculo de cargas: se descontará exactamente el total usado por producto.
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones Técnicas / Maquinaria:</label>
                <textarea
                  value={observacionesTecnicas}
                  onChange={(e) => setObservacionesTecnicas(e.target.value)}
                  rows={2}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                />
              </div>

              {(() => {
                const planPreview = construirPlanesDeduccionFefo(
                  productosFitoDisponibles,
                  productosMezcla.map((m) => ({
                    insumoId: m.insumoId,
                    cantidad: esSinMojamientoNuevo
                      ? roundAgroDecimal(m.cantidadUsada, 4)
                      : roundAgroDecimal(superficieTotalCalculada * m.dosisPorHa, 4),
                  }))
                );
                if (planPreview.bloqueos.length === 0) return null;
                return (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 rounded-xl text-rose-950 dark:text-rose-100 text-[11px] font-bold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div>Receta bloqueada por vencimiento en Bodega:</div>
                      <div className="font-normal mt-0.5">{planPreview.bloqueos.join(' ')}</div>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsNewOrdenOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-purple-800 hover:bg-purple-700 text-white font-bold rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Emitir Orden y Descontar Bodega ({productosMezcla.length} insumos)</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EJECUTAR FITOSANITARIA O CONFIRMAR ENTREGA MATERIAL ==================== */}
      {executingOrden && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          {executingOrden.tipoOrden === 'entrega_material_riego' ? (
            <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 p-5 space-y-4 text-xs">
              <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                Confirmar Entrega de Bodega de Riego
              </h3>
              <p className="text-stone-500 dark:text-stone-400 text-[11px]">
                Registra quién retira o recibe los materiales de la orden <strong>{executingOrden.codigoReceta}</strong>.
              </p>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Recibido por (Trabajador / Cuadrilla):
                </label>
                <input
                  type="text"
                  list="lista-receptores-confirmar"
                  value={receptorConfirmacion}
                  onChange={(e) => setReceptorConfirmacion(e.target.value)}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  required
                />
                <datalist id="lista-receptores-confirmar">
                  {usuarios.map((u) => (
                    <option key={u.id} value={u.nombre} />
                  ))}
                  <option value="Cuadrilla de Amarra" />
                  <option value="Cuadrilla de Riego" />
                </datalist>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Conformidad / Firma de Recepción:
                </label>
                <input
                  type="text"
                  value={firmaRecepcionMaterial}
                  onChange={(e) => setFirmaRecepcionMaterial(e.target.value)}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-[11px] dark:text-stone-100"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setExecutingOrden(null)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarEjecucion}
                  className="px-4 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirmar Entrega
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 p-5 space-y-4 text-xs">
              <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Finalizar y Firmar Aplicación SAG
              </h3>
              <p className="text-stone-500 dark:text-stone-400 text-[11px]">
                El aplicador autorizado debe validar la ejecución según la receta agronómica oficial y normas SAG.
              </p>

              <VentanaPulverizacionPanel
                clima={clima}
                lat={explotacion?.latitud ?? -39.628593}
                lng={explotacion?.longitud ?? -72.461085}
                variant="compact"
              />

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Aplicador Responsable (con o sin acceso a la app):
                </label>
                <select
                  value={aplicadorSeleccionado}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAplicadorSeleccionado(val);
                    setExecuteError(null);
                    if (val !== '__manual__') setAplicadorManualEjecucion('');
                  }}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                >
                  <optgroup label="Usuarios con acceso a la app">
                    {usuarios.map((u) => (
                      <option key={u.id} value={u.nombre}>
                        {u.nombre} ({u.cargo} - {u.carnetSAGVigente ? 'SAG Vigente' : 'Sin carnet'})
                      </option>
                    ))}
                  </optgroup>
                  {aplicadoresExternos.length > 0 && (
                    <optgroup label="Aplicadores externos (sin acceso app)">
                      {aplicadoresExternos.map((ext) => (
                        <option key={ext} value={ext}>
                          {ext} (Externo)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <option value="__manual__">+ Otro aplicador externo (escribir nombre)...</option>
                </select>
                {aplicadorSeleccionado === '__manual__' && (
                  <input
                    type="text"
                    value={aplicadorManualEjecucion}
                    onChange={(e) => {
                      setAplicadorManualEjecucion(e.target.value);
                      setExecuteError(null);
                    }}
                    placeholder="Nombre completo del aplicador (ej. Pedro Soto · Carnet SAG)"
                    className="w-full mt-1.5 p-2 bg-white dark:bg-stone-800 border border-emerald-400 dark:border-emerald-600 rounded-lg font-bold text-xs dark:text-stone-100"
                    autoFocus
                    required
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Firma Digital / Declaración:
                </label>
                <input
                  type="text"
                  value={firmaDigital}
                  onChange={(e) => setFirmaDigital(e.target.value)}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-[11px] dark:text-stone-100"
                  required
                />
              </div>

              {executeError && (
                <div className="p-2 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-lg text-[11px] font-bold text-rose-700 dark:text-rose-200">
                  {executeError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setExecutingOrden(null)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarEjecucion}
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirmar Ejecución
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL: EDITAR ORDEN EXISTENTE ==================== */}
      {isEditOrdenOpen && editingOrden && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-stone-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" />
                Editar Orden: {editingOrden.codigoReceta}
              </h3>
              <button onClick={() => setIsEditOrdenOpen(false)} className="text-stone-300 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            {editingOrden.tipoOrden === 'entrega_material_riego' ? (
              <form onSubmit={handleGuardarEdicion} className="p-5 space-y-3 text-xs max-h-[85vh] overflow-y-auto">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Faena / Motivo de Entrega:
                  </label>
                  <input
                    type="text"
                    value={editingOrden.objetivoFitosanitario}
                    onChange={(e) =>
                      setEditingOrden({ ...editingOrden, objetivoFitosanitario: e.target.value })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Destinos (puedes marcar más de 1):
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {DESTINOS_MATERIALES.map((d) => {
                      const curDests = getOrdenDestinos(editingOrden);
                      const isSel = curDests.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            if (isSel && curDests.length === 1) return;
                            const nextDests = isSel
                              ? curDests.filter((x) => x !== d.id)
                              : [...curDests, d.id];
                            setEditingOrden({
                              ...editingOrden,
                              destinoAplicacion: nextDests[0],
                              destinosAplicacion: nextDests,
                            });
                          }}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isSel
                              ? 'bg-blue-100 dark:bg-blue-950/60 border-blue-500 text-blue-950 dark:text-blue-100'
                              : 'bg-stone-50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                          }`}
                        >
                          <span>{d.icon}</span>
                          <span className="truncate">{d.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {getOrdenDestinos(editingOrden).some((d) => d !== 'kiwi') && (
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Sector / Área de Entrega:
                    </label>
                    <input
                      type="text"
                      value={editingOrden.nombreSectorNoKiwi || ''}
                      onChange={(e) =>
                        setEditingOrden({
                          ...editingOrden,
                          nombreSectorNoKiwi: e.target.value,
                          parcelasNombres: ordenIncluyeKiwi(editingOrden)
                            ? editingOrden.parcelasNombres
                            : e.target.value
                            ? [e.target.value]
                            : editingOrden.parcelasNombres,
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Entregado a (Receptor):
                    </label>
                    <input
                      type="text"
                      value={editingOrden.destinatarioEntrega || editingOrden.aplicadorNombre || ''}
                      onChange={(e) =>
                        setEditingOrden({
                          ...editingOrden,
                          destinatarioEntrega: e.target.value,
                          aplicadorNombre: e.target.value,
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Fecha Programada / Entrega:
                    </label>
                    <input
                      type="date"
                      value={editingOrden.fechaProgramada}
                      onChange={(e) =>
                        setEditingOrden({ ...editingOrden, fechaProgramada: e.target.value })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    />
                  </div>
                </div>

                {editingOrden.productos && editingOrden.productos.length > 0 && (
                  <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2">
                    <span className="font-bold text-stone-800 dark:text-stone-200 text-[11px] uppercase block">
                      Materiales y Cantidades Entregadas (ajusta Bodega al guardar):
                    </span>
                    <div className="space-y-1.5">
                      {editingOrden.productos.map((mat, idx) => (
                        <div
                          key={`${mat.insumoId || 'mat'}-${idx}`}
                          className="p-2 bg-white dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2"
                        >
                          <span className="font-bold text-stone-900 dark:text-stone-100 text-[11px] truncate">
                            {mat.nombreInsumo}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <NumericInput
                              step="any"
                              min="0.0001"
                              value={mat.totalProductoRequerido}
                              onChangeNumber={(val) => {
                                const copy = [...(editingOrden.productos || [])];
                                copy[idx] = {
                                  ...copy[idx],
                                  totalProductoRequerido: roundAgroDecimal(val, 4),
                                  dosisPorHa: roundAgroDecimal(val, 4),
                                };
                                setEditingOrden({ ...editingOrden, productos: copy });
                              }}
                              className="w-24 p-1 bg-stone-50 dark:bg-stone-800 border border-blue-400 dark:border-blue-600 rounded text-right font-mono font-bold text-xs dark:text-stone-100"
                            />
                            <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
                              {mat.unidad}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Estado de la Entrega:</label>
                  <select
                    value={editingOrden.estado}
                    onChange={(e) =>
                      setEditingOrden({ ...editingOrden, estado: e.target.value as OrdenTrabajoFitosanitaria['estado'] })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  >
                    <option value="en_proceso">Pendiente de Retiro en Bodega</option>
                    <option value="completada">Entregado / Recibido</option>
                    <option value="cancelada">Cancelada</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones:</label>
                  <textarea
                    value={editingOrden.observacionesTecnicas || ''}
                    onChange={(e) =>
                      setEditingOrden({ ...editingOrden, observacionesTecnicas: e.target.value })
                    }
                    rows={2}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => setIsEditOrdenOpen(false)}
                    className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </form>
            ) : (() => {
              const editDests = getOrdenDestinos(editingOrden);
              const editIncluyeKiwi = editDests.includes('kiwi');
              const editIncluyeNoKiwi = editDests.some((d) => d !== 'kiwi');
              const editTipoEquipo = inferTipoEquipoAplicacion(
                editingOrden.equipoAplicacion,
                editingOrden.capacidadEstanqueL,
                editingOrden.tipoEquipoAplicacion
              );
              const editSinMojamiento =
                !editIncluyeKiwi ||
                editTipoEquipo !== 'nebulizador' ||
                esOrdenSinMojamiento(editingOrden);

              return (
              <form onSubmit={handleGuardarEdicion} className="p-5 space-y-3 text-xs max-h-[85vh] overflow-y-auto">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Destinos de la Orden (puedes marcar más de 1):
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {DESTINOS_APLICACION.map((d) => {
                      const isSel = editDests.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            if (isSel && editDests.length === 1) return;
                            const nextDests = isSel
                              ? editDests.filter((x) => x !== d.id)
                              : [...editDests, d.id];
                            const nextKiwi = nextDests.includes('kiwi');
                            const nextSinMoj = !nextKiwi || editTipoEquipo !== 'nebulizador';
                            setEditingOrden({
                              ...editingOrden,
                              destinoAplicacion: nextDests[0],
                              destinosAplicacion: nextDests,
                              sinMojamiento: nextSinMoj || undefined,
                              volumenCaldoLHa: nextSinMoj
                                ? 0
                                : editingOrden.volumenCaldoLHa > 0
                                ? editingOrden.volumenCaldoLHa
                                : 1000,
                              totalAguaAplicadaL: nextSinMoj
                                ? 0
                                : Number(
                                    (
                                      (editingOrden.superficieTotalHa || 0) *
                                      (editingOrden.volumenCaldoLHa > 0 ? editingOrden.volumenCaldoLHa : 1000)
                                    ).toFixed(0)
                                  ),
                            });
                          }}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isSel
                              ? 'bg-purple-100 dark:bg-purple-950/60 border-purple-500 text-purple-950 dark:text-purple-100'
                              : 'bg-stone-50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                          }`}
                        >
                          <span>{d.icon}</span>
                          <span className="truncate">{d.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {editIncluyeNoKiwi && (
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Sector / Zona (Fuera de Kiwi):
                    </label>
                    <input
                      type="text"
                      value={editingOrden.nombreSectorNoKiwi || ''}
                      onChange={(e) =>
                        setEditingOrden({
                          ...editingOrden,
                          nombreSectorNoKiwi: e.target.value,
                        })
                      }
                      placeholder="ej. Fundo Los Castaños · Quinta Frutal"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Objetivo Fitosanitario:</label>
                  <input
                    type="text"
                    value={editingOrden.objetivoFitosanitario}
                    onChange={(e) => setEditingOrden({ ...editingOrden, objetivoFitosanitario: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Ingrediente Activo:</label>
                  <input
                    type="text"
                    value={editingOrden.ingredienteActivo || ''}
                    onChange={(e) => setEditingOrden({ ...editingOrden, ingredienteActivo: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                    placeholder="Ingrediente activo principal o mezcla"
                  />
                </div>

                {/* Sistema / Equipo de Aplicación (siempre visible en edición) */}
                <div className="p-3 bg-purple-50/50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/80 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[11px] uppercase text-purple-950 dark:text-purple-100">
                      Sistema / Equipo de Aplicación
                    </span>
                    {editSinMojamiento && (
                      <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300">
                        Sin mojamiento
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'nebulizador', label: 'Nebulizador', defaultL: 2000, name: 'Nebulizador / Turbo Pulverizador' },
                        { id: 'bomba_espalda', label: 'Bomba de Espalda', defaultL: 16, name: 'Bomba de Espalda' },
                        { id: 'otro', label: 'Otro Equipo', defaultL: 400, name: 'Otro Pulverizador' },
                      ] as const
                    ).map((opt) => {
                      const isSel = editTipoEquipo === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            const nextIsNeb = opt.id === 'nebulizador';
                            const nextSinMoj = !editIncluyeKiwi || !nextIsNeb;
                            const nextCaldo = nextSinMoj
                              ? 0
                              : editingOrden.volumenCaldoLHa > 0
                              ? editingOrden.volumenCaldoLHa
                              : 1000;
                            const nextCap = nextSinMoj
                              ? undefined
                              : editingOrden.capacidadEstanqueL && editingOrden.capacidadEstanqueL > 50
                              ? editingOrden.capacidadEstanqueL
                              : opt.defaultL;
                            setEditingOrden({
                              ...editingOrden,
                              tipoEquipoAplicacion: opt.id,
                              equipoAplicacion: opt.name,
                              sinMojamiento: nextSinMoj || undefined,
                              volumenCaldoLHa: nextCaldo,
                              totalAguaAplicadaL: nextSinMoj
                                ? 0
                                : Number(((editingOrden.superficieTotalHa || 0) * nextCaldo).toFixed(0)),
                              capacidadEstanqueL: nextCap,
                            });
                          }}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            isSel
                              ? 'bg-purple-800 text-white border-purple-800'
                              : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {!editSinMojamiento ? (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Superficie Total (ha):</label>
                          <NumericInput
                            step="0.1"
                            min="0"
                            value={editingOrden.superficieTotalHa}
                            onChangeNumber={(sup) => {
                              setEditingOrden({
                                ...editingOrden,
                                superficieTotalHa: sup,
                                totalAguaAplicadaL: Number((sup * (editingOrden.volumenCaldoLHa || 0)).toFixed(0)),
                              });
                            }}
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono tabular-nums dark:text-stone-100"
                            required
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Mojamiento (L/ha):</label>
                          <NumericInput
                            integer
                            min="0"
                            value={editingOrden.volumenCaldoLHa}
                            onChangeNumber={(caldo) => {
                              setEditingOrden({
                                ...editingOrden,
                                volumenCaldoLHa: caldo,
                                totalAguaAplicadaL: Number(((editingOrden.superficieTotalHa || 0) * caldo).toFixed(0)),
                              });
                            }}
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono tabular-nums dark:text-stone-100"
                            required
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Total Agua (L):</label>
                          <NumericInput
                            min="0"
                            value={
                              editingOrden.totalAguaAplicadaL ??
                              Number(((editingOrden.superficieTotalHa || 0) * (editingOrden.volumenCaldoLHa || 0)).toFixed(0))
                            }
                            onChangeNumber={(val) =>
                              setEditingOrden({
                                ...editingOrden,
                                totalAguaAplicadaL: val,
                              })
                            }
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-cyan-300 dark:border-cyan-700 rounded-lg font-bold font-mono tabular-nums text-cyan-950 dark:text-cyan-100"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                            Capacidad Estanque (L):
                          </label>
                          <NumericInput
                            step="any"
                            min="1"
                            value={editingOrden.capacidadEstanqueL || 2000}
                            onChangeNumber={(val) =>
                              setEditingOrden({ ...editingOrden, capacidadEstanqueL: val })
                            }
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                          />
                          <div className="flex flex-wrap gap-1 mt-1">
                            {[400, 1000, 1500, 2000].map((lit) => (
                              <button
                                key={lit}
                                type="button"
                                onClick={() =>
                                  setEditingOrden({ ...editingOrden, capacidadEstanqueL: lit })
                                }
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono cursor-pointer border ${
                                  editingOrden.capacidadEstanqueL === lit
                                    ? 'bg-purple-800 text-white border-purple-800'
                                    : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                                }`}
                              >
                                {lit} L
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Equipo Aplicación:</label>
                          <input
                            type="text"
                            value={editingOrden.equipoAplicacion || 'Nebulizador / Turbo Pulverizador'}
                            onChange={(e) =>
                              setEditingOrden({ ...editingOrden, equipoAplicacion: e.target.value })
                            }
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className={`grid grid-cols-1 ${editIncluyeKiwi ? 'sm:grid-cols-2' : ''} gap-2`}>
                      {editIncluyeKiwi && (
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Superficie Total (ha):</label>
                          <NumericInput
                            step="0.1"
                            min="0"
                            value={editingOrden.superficieTotalHa}
                            onChangeNumber={(sup) =>
                              setEditingOrden({
                                ...editingOrden,
                                superficieTotalHa: sup,
                              })
                            }
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono tabular-nums dark:text-stone-100"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Equipo Aplicación:</label>
                        <input
                          type="text"
                          value={editingOrden.equipoAplicacion || ''}
                          onChange={(e) =>
                            setEditingOrden({ ...editingOrden, equipoAplicacion: e.target.value })
                          }
                          placeholder={editTipoEquipo === 'bomba_espalda' ? 'Bomba de Espalda' : 'Otro Pulverizador'}
                          className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {!editIncluyeKiwi && !editSinMojamiento && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingOrden({
                        ...editingOrden,
                        sinMojamiento: true,
                        volumenCaldoLHa: 0,
                        totalAguaAplicadaL: 0,
                        capacidadEstanqueL: undefined,
                      })
                    }
                    className="w-full py-1.5 px-3 rounded-lg bg-purple-50 dark:bg-purple-950/50 border border-purple-300 dark:border-purple-700 text-purple-900 dark:text-purple-200 font-bold text-[11px] cursor-pointer"
                  >
                    Cambiar a modo Sin Mojamiento (solo cantidades usadas)
                  </button>
                )}

                {editingOrden.productos && editingOrden.productos.length > 0 && (
                  <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-stone-800 dark:text-stone-200 text-[11px] uppercase block">
                          {editSinMojamiento
                            ? 'Cantidades Exactas Usadas por Producto:'
                            : 'Productos, Cantidades Bodega y Orden de Mezcla:'}
                        </span>
                        <span className="text-[10px] text-stone-500 dark:text-stone-400">
                          Al guardar, Bodega descuenta exactamente el valor de Total Bodega (revirtiendo el descuento previo).
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!editSinMojamiento && editingOrden.productos.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingOrden({
                                ...editingOrden,
                                productos: ordenarProductosParaNebulizador(editingOrden.productos || []),
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            Orden Auto
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {editingOrden.productos.map((prod, idx) => (
                        <div
                          key={`${prod.insumoId}-${idx}`}
                          className="p-2.5 bg-white dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-700 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                              <span className="inline-block w-5 text-purple-800 dark:text-purple-300 font-mono font-bold text-[11px] shrink-0">
                                {idx + 1}°
                              </span>
                              <select
                                value={prod.insumoId}
                                onChange={(e) => {
                                  const ins = productosFitoDisponibles.find((f) => f.id === e.target.value);
                                  if (!ins) return;
                                  const copy = [...(editingOrden.productos || [])];
                                  copy[idx] = {
                                    ...copy[idx],
                                    insumoId: ins.id,
                                    nombreInsumo: ins.nombreComercial,
                                    categoria: ins.categoriaFito || ins.tipo,
                                    ingredienteActivoOComposicion:
                                      ins.composicionFertilizante || ins.ingredienteActivo || ins.especificacionTecnica || '',
                                    numeroRegistroSAG: ins.numeroRegistroSAG || 'SAG',
                                    unidad: ins.unidad || copy[idx].unidad,
                                    carenciaDias: ins.periodoCarenciaDias || 0,
                                    tiempoReingresoHoras: ins.tiempoReingresoHoras || 0,
                                  };
                                  setEditingOrden({ ...editingOrden, productos: copy });
                                }}
                                className="flex-1 p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded font-bold text-[11px] dark:text-stone-100"
                              >
                                {!productosFitoDisponibles.some((f) => f.id === prod.insumoId) && (
                                  <option value={prod.insumoId}>{prod.nombreInsumo}</option>
                                )}
                                {productosFitoDisponibles.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.nombreComercial} (Stock: {f.stockActual} {f.unidad})
                                  </option>
                                ))}
                              </select>
                            </div>

                            {!editSinMojamiento && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    const copy = [...(editingOrden.productos || [])];
                                    const [m] = copy.splice(idx, 1);
                                    copy.splice(idx - 1, 0, m);
                                    setEditingOrden({
                                      ...editingOrden,
                                      productos: copy.map((p, i) => ({ ...p, ordenMezcla: i + 1 })),
                                    });
                                  }}
                                  className="p-1 rounded bg-stone-100 dark:bg-stone-800 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === (editingOrden.productos?.length || 1) - 1}
                                  onClick={() => {
                                    const copy = [...(editingOrden.productos || [])];
                                    const [m] = copy.splice(idx, 1);
                                    copy.splice(idx + 1, 0, m);
                                    setEditingOrden({
                                      ...editingOrden,
                                      productos: copy.map((p, i) => ({ ...p, ordenMezcla: i + 1 })),
                                    });
                                  }}
                                  className="p-1 rounded bg-stone-100 dark:bg-stone-800 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className={`grid grid-cols-1 ${editSinMojamiento ? 'sm:grid-cols-1' : 'sm:grid-cols-2'} gap-2`}>
                            {!editSinMojamiento && (
                              <div>
                                <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 uppercase mb-0.5">
                                  Dosis / Ha ({prod.unidad}/ha):
                                </label>
                                <NumericInput
                                  step="any"
                                  min="0"
                                  value={prod.dosisPorHa}
                                  onChangeNumber={(val) => {
                                    const copy = [...(editingOrden.productos || [])];
                                    const sup = editingOrden.superficieTotalHa || 0;
                                    const nuevoTotal =
                                      sup > 0 ? roundAgroDecimal(sup * val, 4) : copy[idx].totalProductoRequerido;
                                    copy[idx] = {
                                      ...copy[idx],
                                      dosisPorHa: roundAgroDecimal(val, 4),
                                      totalProductoRequerido: nuevoTotal,
                                      soloCantidadTotal: undefined,
                                    };
                                    setEditingOrden({ ...editingOrden, productos: copy });
                                  }}
                                  className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded font-mono font-bold text-xs dark:text-stone-100"
                                />
                              </div>
                            )}

                            <div>
                              <label className="block text-[10px] font-bold text-purple-900 dark:text-purple-300 uppercase mb-0.5">
                                Total Exacto a Descontar de Bodega ({prod.unidad}):
                              </label>
                              <NumericInput
                                step="any"
                                min="0.0001"
                                value={prod.totalProductoRequerido}
                                onChangeNumber={(val) => {
                                  const copy = [...(editingOrden.productos || [])];
                                  const cleanTotal = roundAgroDecimal(val, 4);
                                  const sup = editingOrden.superficieTotalHa || 0;
                                  copy[idx] = {
                                    ...copy[idx],
                                    totalProductoRequerido: cleanTotal,
                                    soloCantidadTotal: true,
                                    dosisPorHa:
                                      editSinMojamiento
                                        ? 0
                                        : sup > 0
                                        ? roundAgroDecimal(cleanTotal / sup, 4)
                                        : 0,
                                  };
                                  setEditingOrden({ ...editingOrden, productos: copy });
                                }}
                                className="w-full p-1.5 bg-purple-50/60 dark:bg-purple-950/40 border border-purple-400 dark:border-purple-600 rounded font-mono font-black text-xs text-purple-950 dark:text-purple-100"
                              />
                            </div>
                          </div>

                          {!editSinMojamiento && (
                            <input
                              type="text"
                              value={prod.instruccionTanque || ''}
                              onChange={(e) => {
                                const copy = [...(editingOrden.productos || [])];
                                copy[idx] = { ...copy[idx], instruccionTanque: e.target.value };
                                setEditingOrden({ ...editingOrden, productos: copy });
                              }}
                              placeholder="Instrucción de mezclado en estanque..."
                              className="w-full p-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded text-[11px] dark:text-stone-100"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Carencia (Días LMR):</label>
                    <NumericInput
                      integer
                      min="0"
                      value={editingOrden.carenciaDias}
                      onChangeNumber={(val) => setEditingOrden({ ...editingOrden, carenciaDias: val })}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-amber-900 dark:text-amber-200"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Reingreso REI (Horas):</label>
                    <NumericInput
                      integer
                      min="0"
                      value={editingOrden.tiempoReingresoHoras}
                      onChangeNumber={(val) => setEditingOrden({ ...editingOrden, tiempoReingresoHoras: val })}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Aplicador Responsable (libre o de lista):
                    </label>
                    <input
                      type="text"
                      list="lista-aplicadores-edicion"
                      value={editingOrden.aplicadorNombre || ''}
                      onChange={(e) => setEditingOrden({ ...editingOrden, aplicadorNombre: e.target.value })}
                      placeholder="Escribe o selecciona cualquier aplicador"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
                    />
                    <datalist id="lista-aplicadores-edicion">
                      {usuarios.map((u) => (
                        <option key={u.id} value={u.nombre} />
                      ))}
                      {aplicadoresExternos.map((ext) => (
                        <option key={ext} value={ext} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Estado de la Aplicación:</label>
                    <select
                      value={editingOrden.estado}
                      onChange={(e) =>
                        setEditingOrden({
                          ...editingOrden,
                          estado: e.target.value as OrdenTrabajoFitosanitaria['estado'],
                        })
                      }
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                    >
                      <option value="pendiente">Pendiente</option>
                      <option value="en_proceso">En Proceso / Emitida</option>
                      <option value="completada">Completada / Aplicada</option>
                      <option value="cancelada">Cancelada</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones Técnicas:</label>
                  <textarea
                    value={editingOrden.observacionesTecnicas || ''}
                    onChange={(e) => setEditingOrden({ ...editingOrden, observacionesTecnicas: e.target.value })}
                    rows={2}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => setIsEditOrdenOpen(false)}
                    className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* ==================== MODAL: CONFIRMACIÓN DE ELIMINACIÓN ==================== */}
      {ordenToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {ordenToDelete.tipoOrden === 'entrega_material_riego'
                  ? 'Eliminar Orden de Entrega'
                  : 'Eliminar Orden Fitosanitaria'}
              </h3>
              <button onClick={() => setOrdenToDelete(null)} className="text-rose-200 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Estás seguro de que deseas eliminar permanentemente la orden{' '}
                <strong>{ordenToDelete.codigoReceta}</strong>?
              </p>
              <div className="p-2.5 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 text-[11px] space-y-1">
                <div>
                  <strong>
                    {ordenToDelete.tipoOrden === 'entrega_material_riego' ? 'Faena:' : 'Objetivo:'}
                  </strong>{' '}
                  {ordenToDelete.objetivoFitosanitario}
                </div>
                {ordenToDelete.descontadoInventario && (
                  <div className="text-blue-800 dark:text-blue-300 font-semibold">
                    El stock descontado de Bodega ({ordenToDelete.tipoOrden === 'entrega_material_riego' ? 'Riego & Materiales' : 'Fitosanitarios / Lotes FEFO'}) se repondrá automáticamente.
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setOrdenToDelete(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteOrden(ordenToDelete.id);
                    setOrdenToDelete(null);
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

    {/* ==================== HOJA IMPRIMIBLE: ORDEN INDIVIDUAL ==================== */}
    {printingOrden && (() => {
      const lista = getOrdenProductosMezcla(printingOrden);
      const sinMojPrint = esOrdenSinMojamiento(printingOrden);
      const destinosPrintTxt = formatOrdenDestinosLabel(printingOrden);
      const sectoresTxt = getOrdenSectoresTexto(printingOrden);
      const totalAguaL = sinMojPrint
        ? 0
        : printingOrden.totalAguaAplicadaL ??
          Number((printingOrden.superficieTotalHa * (printingOrden.volumenCaldoLHa || 1000)).toFixed(0));
      const capEstanque =
        printingOrden.capacidadEstanqueL && printingOrden.capacidadEstanqueL > 0
          ? printingOrden.capacidadEstanqueL
          : 2000;
      const tipoEqPrint = inferTipoEquipoAplicacion(
        printingOrden.equipoAplicacion,
        capEstanque,
        printingOrden.tipoEquipoAplicacion
      );
      const isBombaPrint = tipoEqPrint === 'bomba_espalda';
      const cargas = calcularCargasNebulizador(totalAguaL, capEstanque, tipoEqPrint);

      return (
        <div className="print-overlay-wrapper fixed inset-0 z-[70] bg-stone-900/75 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto flex justify-center items-start">
          <div className="w-full max-w-4xl space-y-3">
            {/* Barra de acciones (oculta al imprimir) */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-stone-950 text-white px-4 py-3 rounded-2xl border border-stone-700 shadow-lg">
              <div className="text-xs font-bold flex items-center gap-2">
                <Printer className="w-4 h-4 text-emerald-400" />
                <span>Vista Previa Imprimible · Orden {printingOrden.codigoReceta}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <ExportDocButtons
                  compact
                  accentClassName="text-purple-800 dark:text-purple-300"
                  onExport={(fmt) => exportOrdenIndividualPDF(printingOrden, explotacion, fmt)}
                />
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Carta</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingOrden(null)}
                  className="p-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Hoja Blanca Tamaño Carta */}
            <div className="print-sheet max-w-[215.9mm] mx-auto bg-white text-stone-900 rounded-2xl border border-stone-300 shadow-2xl p-6 sm:p-8 space-y-5 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b-2 border-stone-900 pb-4">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-purple-900">
                    Orden de Trabajo Fitosanitaria ·{' '}
                    {sinMojPrint
                      ? printingOrden.equipoAplicacion
                        ? `${printingOrden.equipoAplicacion} (Sin Mojamiento)`
                        : 'Salida de Bodega (Sin Mojamiento)'
                      : 'Receta de Nebulizador'}
                  </div>
                  <h2 className="text-2xl font-black tracking-tight text-stone-950 mt-0.5">
                    {printingOrden.codigoReceta}
                  </h2>
                  <div className="text-xs text-stone-600 mt-0.5">
                    Predio: <strong>{explotacion?.nombreFundo || 'Fundo La Cabaña'}</strong>{' '}
                    {explotacion?.rut ? `· RUT ${explotacion.rut}` : ''}
                  </div>
                </div>
                <div className="text-left sm:text-right font-mono space-y-0.5 text-[11px]">
                  <div>Emisión: <strong>{printingOrden.fechaEmision}</strong></div>
                  <div>Fecha Programada: <strong>{printingOrden.fechaProgramada}</strong></div>
                  <div>
                    Estado:{' '}
                    <strong className="uppercase">
                      {printingOrden.estado === 'completada' ? 'Aplicada' : 'Pendiente / Emitida'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Resumen Predio y Equipo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 border border-stone-300 rounded-xl space-y-1">
                  <div className="text-[10px] font-black uppercase text-stone-500">Destinos, Sectores y Objetivo</div>
                  <div><strong>Destino(s):</strong> {destinosPrintTxt}</div>
                  <div><strong>Sector / Cuarteles:</strong> {sectoresTxt}</div>
                  {(!sinMojPrint || printingOrden.superficieTotalHa > 0) && (
                    <div><strong>Superficie Total:</strong> {printingOrden.superficieTotalHa} ha</div>
                  )}
                  <div><strong>Objetivo:</strong> {printingOrden.objetivoFitosanitario}</div>
                  <div><strong>Agrónomo:</strong> {printingOrden.ingenieroAgronomoNombre}</div>
                </div>

                {sinMojPrint ? (
                  <div className="p-3 border border-stone-300 rounded-xl space-y-1">
                    <div className="text-[10px] font-black uppercase text-stone-500">
                      Modalidad de Entrega &amp; Aplicador
                    </div>
                    {printingOrden.equipoAplicacion && (
                      <div><strong>Equipo / Método:</strong> {printingOrden.equipoAplicacion}</div>
                    )}
                    <div><strong>Modalidad:</strong> Solo cantidades usadas (sin mojamiento)</div>
                    <div><strong>Aplicador:</strong> {printingOrden.aplicadorNombre || 'Por confirmar en terreno'}</div>
                    <div>
                      <strong>Carencia / Reingreso:</strong> {printingOrden.carenciaDias} días /{' '}
                      {printingOrden.tiempoReingresoHoras} horas
                    </div>
                  </div>
                ) : (
                  <div className="p-3 border border-stone-300 rounded-xl space-y-1">
                    <div className="text-[10px] font-black uppercase text-stone-500">
                      {isBombaPrint ? 'Calibración Bomba de Espalda & Cargas' : 'Calibración Nebulizador y Cargas'}
                    </div>
                    <div>
                      <strong>Equipo:</strong>{' '}
                      {printingOrden.equipoAplicacion ||
                        (isBombaPrint ? 'Bomba de Espalda' : 'Nebulizador / Turbo Pulverizador')}
                    </div>
                    <div>
                      <strong>Mojamiento:</strong> {printingOrden.volumenCaldoLHa || 1000} L/ha · <strong>Total Agua:</strong>{' '}
                      {totalAguaL.toLocaleString('es-CL')} L
                    </div>
                    <div>
                      <strong>{isBombaPrint ? 'Capacidad Bomba' : 'Estanque'}:</strong> {capEstanque.toLocaleString('es-CL')} L
                    </div>
                    <div><strong>{isBombaPrint ? 'Bombadas' : 'Cargas'}:</strong> {cargas.resumenTexto}</div>
                  </div>
                )}
              </div>

              {/* Tabla Productos */}
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-stone-800 mb-1.5">
                  {sinMojPrint
                    ? `Detalle de Productos y Cantidades Usadas (${lista.length} insumos)`
                    : `Secuencia de Incorporación en ${isBombaPrint ? 'Bomba de Espalda' : 'Estanque del Nebulizador'} (Paso 1° → ${lista.length}°)`}
                </div>
                <table className="w-full border-collapse border border-stone-300 text-xs">
                  <thead>
                    <tr className="bg-stone-100 text-[10px] uppercase font-black text-stone-700">
                      <th className="border border-stone-300 p-2 text-center w-12">
                        {sinMojPrint ? 'N°' : 'Paso'}
                      </th>
                      <th className="border border-stone-300 p-2 text-left">
                        {sinMojPrint ? 'Producto & Lote FEFO' : 'Producto & Formulación / Nota'}
                      </th>
                      <th className="border border-stone-300 p-2 text-left">Ing. Activo / Reg. SAG</th>
                      {!sinMojPrint && <th className="border border-stone-300 p-2 text-right">Dosis / Ha</th>}
                      {!sinMojPrint && (
                        <th className="border border-stone-300 p-2 text-right">
                          {isBombaPrint ? 'Por 1 Bomba' : 'Por 1 Estanque'} ({capEstanque.toLocaleString('es-CL')} L)
                        </th>
                      )}
                      <th className="border border-stone-300 p-2 text-right">
                        {sinMojPrint ? 'Cantidad Usada' : 'Total Bodega'}
                      </th>
                      <th className="border border-stone-300 p-2 text-center">Car. / REI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((p, idx) => {
                      const dosisEst = calcularDosisPorCargaEstanque(
                        p.totalProductoRequerido,
                        totalAguaL,
                        capEstanque,
                        cargas.ultimoEstanqueL
                      );
                      const eqFullPrint = formatDosisCargaConEquivalente(
                        dosisEst.porEstanqueCompleto,
                        p.unidad
                      );
                      const eqLastPrint =
                        dosisEst.porUltimoEstanque !== null
                          ? formatDosisCargaConEquivalente(dosisEst.porUltimoEstanque, p.unidad)
                          : null;
                      return (
                        <tr key={idx}>
                          <td className="border border-stone-300 p-2 text-center font-black font-mono text-sm">
                            {sinMojPrint ? `${idx + 1}` : `${p.ordenMezcla || idx + 1}°`}
                          </td>
                          <td className="border border-stone-300 p-2">
                            <div className="font-bold text-stone-950">{p.nombreInsumo}</div>
                            {!sinMojPrint && p.tipoFormulacion && (
                              <div className="text-[10px] text-stone-600">{p.tipoFormulacion}</div>
                            )}
                            {!sinMojPrint && p.instruccionTanque && (
                              <div className="text-[10px] italic text-stone-700 mt-0.5">
                                Nota: {p.instruccionTanque}
                              </div>
                            )}
                            {(p.lotesConsumidos?.length || p.loteAsignado) && (
                              <div className="text-[10px] font-mono text-stone-700 mt-0.5">
                                Lote FEFO:{' '}
                                {p.lotesConsumidos && p.lotesConsumidos.length > 0
                                  ? formatResumenLotesConsumidos(p.lotesConsumidos)
                                  : p.loteAsignado}
                              </div>
                            )}
                          </td>
                          <td className="border border-stone-300 p-2 font-mono text-[11px]">
                            <div>{p.ingredienteActivoOComposicion || 'N/A'}</div>
                            <div className="text-[10px] text-stone-500">{p.numeroRegistroSAG || 'SAG'}</div>
                          </td>
                          {!sinMojPrint && (
                            <td className="border border-stone-300 p-2 text-right font-mono">
                              {p.soloCantidadTotal
                                ? p.dosisPorHa > 0
                                  ? `Cant. fija (~${p.dosisPorHa} ${p.unidad}/ha)`
                                  : 'Cant. fija'
                                : `${p.dosisPorHa} ${p.unidad}/ha`}
                            </td>
                          )}
                          {!sinMojPrint && (
                            <td className="border border-stone-300 p-2 text-right font-black font-mono">
                              <div>
                                {dosisEst.porEstanqueCompleto} {p.unidad}
                                {eqFullPrint ? ` (${eqFullPrint})` : ''}
                              </div>
                              {dosisEst.porUltimoEstanque !== null && (
                                <div className="text-[10px] font-normal text-stone-600">
                                  Últ. ({cargas.ultimoEstanqueL} L): {dosisEst.porUltimoEstanque} {p.unidad}
                                  {eqLastPrint ? ` (${eqLastPrint})` : ''}
                                </div>
                              )}
                            </td>
                          )}
                          <td className="border border-stone-300 p-2 text-right font-black font-mono">
                            {p.totalProductoRequerido} {p.unidad}
                          </td>
                          <td className="border border-stone-300 p-2 text-center font-mono">
                            {p.carenciaDias}d / {p.tiempoReingresoHoras}h
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Seguridad, EPP y Firmas */}
              <div className="p-3 border border-stone-300 rounded-xl space-y-1.5 text-[11px]">
                {!sinMojPrint && (
                  <div>
                    <strong>Protocolo de Carga:</strong>{' '}
                    {isBombaPrint
                      ? `1) Llenar bomba de espalda al 50% con agua limpia. 2) Medir dosis exacta y pre-diluir según Paso 1° → ${lista.length}° agitando bien. 3) Completar agua al 100%.`
                      : `1) Llenar estanque al 50% con agua limpia y encender agitador. 2) Agregar los productos en el orden exacto Paso 1° → ${lista.length}°. 3) Completar agua al 100%.`}
                  </div>
                )}
                <div>
                  <strong>EPP Obligatorio:</strong> {printingOrden.eppRequerido.join(' · ')}
                </div>
                <div>
                  <strong>Carencia Máxima LMR:</strong> {printingOrden.carenciaDias} días ·{' '}
                  <strong>Reingreso (REI):</strong> {printingOrden.tiempoReingresoHoras} horas
                </div>
                {printingOrden.observacionesTecnicas && (
                  <div>
                    <strong>Observaciones Técnicas:</strong> {printingOrden.observacionesTecnicas}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                <div className="border-t border-stone-500 pt-1.5">
                  <div className="font-bold">Agrónomo / Responsable</div>
                  <div className="text-[10px] text-stone-500">{printingOrden.ingenieroAgronomoNombre}</div>
                </div>
                <div className="border-t border-stone-500 pt-1.5">
                  <div className="font-bold">Encargado Bodega</div>
                  <div className="text-[10px] text-stone-500">Entrega conforme insumos</div>
                </div>
                <div className="border-t border-stone-500 pt-1.5">
                  <div className="font-bold">Aplicador Autorizado SAG</div>
                  <div className="text-[10px] text-stone-500">
                    {printingOrden.aplicadorNombre || 'Nombre, firma y N° carnet SAG'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    })()}
    </>
  );
};
