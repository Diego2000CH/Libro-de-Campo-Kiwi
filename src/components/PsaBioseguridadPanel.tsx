import React, { useMemo, useState } from 'react';
import {
  ClimaCondiciones,
  ElementoBioseguridad,
  EstadoFocoPsa,
  EventualidadHuerto,
  ExplotacionAgricola,
  FocoPsaRegistro,
  InsumoInventario,
  Parcela,
  RegistroDesinfeccionHuerto,
  SintomaFocoPsa,
} from '../types/campo';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Download,
  Droplets,
  Edit3,
  MapPin,
  Plus,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import { exportPsaBioseguridadPDF } from '../utils/pdfExport';

interface PsaBioseguridadPanelProps {
  parcelas: Parcela[];
  focosPsa: FocoPsaRegistro[];
  bioseguridadLogs: RegistroDesinfeccionHuerto[];
  onSaveFocoPsa: (foco: FocoPsaRegistro) => void;
  onDeleteFocoPsa?: (id: string) => void;
  onAddBioseguridadLog: (log: RegistroDesinfeccionHuerto) => void;
  onDeleteBioseguridadLog?: (id: string) => void;
  inventario?: InsumoInventario[];
  onDeductInsumoStock?: (insumoId: string, cantidad: number) => void;
  clima?: ClimaCondiciones;
  eventualidades?: EventualidadHuerto[];
  explotacion?: ExplotacionAgricola;
  activeUserName?: string;
  canEdit?: boolean;
}

const SINTOMA_LABELS: Record<SintomaFocoPsa, string> = {
  exudado_rojo: 'Exudado bacteriano rojizo',
  exudado_blanco: 'Exudado blanco / lechoso',
  cancro_tronco: 'Cancro en tronco / brazo',
  tizon_floral: 'Tizón de yema / botón floral',
  muerte_regresiva: 'Muerte regresiva de brote / cargador',
  mancha_foliar: 'Mancha angular foliar con halo amarillo',
};

const ESTADO_FOCO_META: Record<
  EstadoFocoPsa,
  { label: string; badgeClass: string }
> = {
  activo: {
    label: 'Foco Activo',
    badgeClass:
      'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800',
  },
  en_tratamiento: {
    label: 'En Tratamiento',
    badgeClass:
      'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800',
  },
  controlado: {
    label: 'Controlado / Sellado',
    badgeClass:
      'bg-sky-100 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 border border-sky-200 dark:border-sky-800',
  },
  erradicado: {
    label: 'Erradicado',
    badgeClass:
      'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800',
  },
};

const SEVERIDAD_BADGE: Record<FocoPsaRegistro['severidad'], string> = {
  Leve: 'bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200',
  Moderada: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200',
  Severa: 'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200',
};

const ELEMENTOS_BIOSEGURIDAD: ElementoBioseguridad[] = [
  'Tijeras de poda',
  'Serrucho / Herramienta corte',
  'Tractor / Nebulizador',
  'Calzado / Escala / Bins',
  'Vehículo ingreso',
  'Otro',
];

const ACCIONES_FOCO_PRESETS = [
  'Cirugía de cancro y sellado inmediato con Podastik Max',
  'Poda sanitaria 40 cm bajo tejido sano + sellado Podastik Max',
  'Desinfección localizada y aplicación de Cobre preventivo',
  'Erradicación de planta comprometida y desinfección de hoyo',
];

interface BioPreset {
  id: string;
  label: string;
  elemento: ElementoBioseguridad;
  productoSugerido: string;
  dilucionConcentracion: string;
  matchRegex: RegExp;
}

const BIOSEGURIDAD_PRESETS: BioPreset[] = [
  {
    id: 'kmno4',
    label: 'Tijeras + Permanganato KMnO4',
    elemento: 'Tijeras de poda',
    productoSugerido: 'Permanganato de Potasio (KMnO4)',
    dilucionConcentracion: '1.5 - 2.0 g/L (inmersión entre plantas)',
    matchRegex: /permanganato|kmno4/i,
  },
  {
    id: 'amonio',
    label: 'Tijeras / Serrucho + Amonio Cuaternario',
    elemento: 'Serrucho / Herramienta corte',
    productoSugerido: 'Amonio Cuaternario Desinfectante',
    dilucionConcentracion: '5 - 10 cc/L según etiqueta',
    matchRegex: /amonio\s*cuaternario|sporekill|timsen/i,
  },
  {
    id: 'alcohol',
    label: 'Herramientas + Alcohol 70%',
    elemento: 'Tijeras de poda',
    productoSugerido: 'Alcohol Etílico 70%',
    dilucionConcentracion: '70% v/v directo (aspersión entre hileras)',
    matchRegex: /alcohol/i,
  },
  {
    id: 'vehiculo',
    label: 'Tractor / Nebulizador (Arco / Pediluvio)',
    elemento: 'Tractor / Nebulizador',
    productoSugerido: 'Amonio Cuaternario / Hipoclorito Sodio',
    dilucionConcentracion: 'Arco sanitario y lavado de neumáticos',
    matchRegex: /amonio|hipoclorito|cloro|perac/i,
  },
];

function getTodayIso(): string {
  return new Date().toISOString().split('T')[0];
}

function getNowHm(): string {
  return new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso.slice(0, 10)}T00:00:00`);
  const to = new Date(`${toIso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 999;
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export const PsaBioseguridadPanel: React.FC<PsaBioseguridadPanelProps> = ({
  parcelas,
  focosPsa,
  bioseguridadLogs,
  onSaveFocoPsa,
  onDeleteFocoPsa,
  onAddBioseguridadLog,
  onDeleteBioseguridadLog,
  inventario = [],
  onDeductInsumoStock,
  clima,
  eventualidades = [],
  explotacion,
  activeUserName = 'Encargado de Huerto',
  canEdit = true,
}) => {
  const [subTab, setSubTab] = useState<'focos' | 'bioseguridad'>('focos');
  const [cuartelFiltro, setCuartelFiltro] = useState<string>('todos');
  const [estadoFiltro, setEstadoFiltro] = useState<string>('todos');

  // Modales Foco Psa
  const [isFocoModalOpen, setIsFocoModalOpen] = useState(false);
  const [editingFoco, setEditingFoco] = useState<FocoPsaRegistro | null>(null);
  const [focoToDelete, setFocoToDelete] = useState<FocoPsaRegistro | null>(null);
  const [focoForm, setFocoForm] = useState<{
    fecha: string;
    parcelaId: string;
    hilera: string;
    plantaNumero: string;
    sintoma: SintomaFocoPsa;
    severidad: FocoPsaRegistro['severidad'];
    estado: EstadoFocoPsa;
    accionRealizada: string;
    productoUtilizado: string;
    responsable: string;
    observaciones: string;
  }>({
    fecha: getTodayIso(),
    parcelaId: parcelas[0]?.id || '',
    hilera: '',
    plantaNumero: '',
    sintoma: 'exudado_rojo',
    severidad: 'Moderada',
    estado: 'activo',
    accionRealizada: '',
    productoUtilizado: '',
    responsable: activeUserName,
    observaciones: '',
  });

  // Modales Bitácora Bioseguridad
  const [isBioModalOpen, setIsBioModalOpen] = useState(false);
  const [logToDelete, setLogToDelete] = useState<RegistroDesinfeccionHuerto | null>(null);
  const [bioForm, setBioForm] = useState<{
    fecha: string;
    hora: string;
    elemento: ElementoBioseguridad;
    productoId: string;
    productoNombre: string;
    dilucionConcentracion: string;
    cuartelOrigen: string;
    cuartelDestino: string;
    cuadrillaOperador: string;
    conformeProtocolo: boolean;
    descontarStock: boolean;
    cantidadConsumida: string;
    observaciones: string;
  }>({
    fecha: getTodayIso(),
    hora: getNowHm(),
    elemento: 'Tijeras de poda',
    productoId: '',
    productoNombre: 'Permanganato de Potasio (KMnO4)',
    dilucionConcentracion: '1.5 - 2.0 g/L',
    cuartelOrigen: parcelas[0]?.nombre || '',
    cuartelDestino: parcelas[1]?.nombre || parcelas[0]?.nombre || '',
    cuadrillaOperador: activeUserName,
    conformeProtocolo: true,
    descontarStock: false,
    cantidadConsumida: '',
    observaciones: '',
  });

  // Inventario útil para desinfección y sellado de heridas
  const desinfectantesBodega = useMemo(() => {
    const filtered = inventario.filter(
      (i) =>
        i.categoriaFito === 'desinfectante' ||
        i.categoriaFito === 'otro_kiwi' ||
        /permanganato|kmno4|amonio|hipoclorito|cloro|alcohol|peracet|sporekill|desinfect/i.test(
          `${i.nombreComercial} ${i.ingredienteActivo || ''}`
        )
    );
    return filtered.length > 0
      ? filtered
      : inventario.filter((i) => i.categoriaBodega !== 'material_riego');
  }, [inventario]);

  const protectoresYCobresBodega = useMemo(() => {
    return inventario.filter(
      (i) =>
        i.categoriaFito === 'protector_poda' ||
        i.categoriaFito === 'bactericida' ||
        i.categoriaFito === 'fungicida_bactericida' ||
        i.categoriaFito === 'desinfectante' ||
        i.categoria === 'fitosanitario' ||
        /podastik|pasta|cobre|cupro|nordox|bacter/i.test(
          `${i.nombreComercial} ${i.ingredienteActivo || ''}`
        )
    );
  }, [inventario]);

  // 1. Evaluación Semáforo Climático de Riesgo Psa en Vivo + Heridas Recientes
  const psaRiskEval = useMemo(() => {
    const todayIso = getTodayIso();
    const temp = clima?.temperaturaActual ?? 16;
    const rh = clima?.humedadRelativa ?? 60;
    const probLluvia = clima?.probabilidadLluvia ?? 0;
    const lluviaMm = clima?.precipitacionDiaMm ?? 0;

    // Buscar eventualidades recientes (<= 10 días) que producen heridas (helada, granizo, viento fuerte, lluvia intensa)
    const heridasRecientes = eventualidades
      .filter((ev) => {
        const diff = daysBetweenIso(ev.fecha, todayIso);
        if (diff < 0 || diff > 10) return false;
        const tipoLower = ev.tipo.toLowerCase();
        return (
          tipoLower.includes('helada') ||
          tipoLower.includes('granizo') ||
          tipoLower.includes('viento') ||
          tipoLower.includes('lluvia')
        );
      })
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));

    const ranks: Array<'Bajo' | 'Medio' | 'Alto' | 'Crítico'> = ['Bajo', 'Medio', 'Alto', 'Crítico'];
    let rankIdx = 0;

    if (clima?.riesgoPsa === 'Crítico') rankIdx = 3;
    else if (clima?.riesgoPsa === 'Alto') rankIdx = 2;
    else if (clima?.riesgoPsa === 'Medio') rankIdx = 1;

    if (temp >= 9 && temp <= 22 && (lluviaMm > 1.5 || probLluvia >= 60 || rh >= 85)) {
      rankIdx = Math.max(rankIdx, lluviaMm > 3 ? 3 : 2);
    } else if (temp >= 8 && temp <= 24 && (rh >= 72 || probLluvia >= 30)) {
      rankIdx = Math.max(rankIdx, 1);
    }

    if (heridasRecientes.length > 0 && rankIdx < 3) {
      rankIdx = Math.min(3, rankIdx + 1);
    }

    const focosActivosCount = focosPsa.filter(
      (f) => f.estado === 'activo' || f.estado === 'en_tratamiento'
    ).length;
    if (focosActivosCount >= 3 && rankIdx < 2) {
      rankIdx = 2;
    }

    const nivel = ranks[rankIdx];
    const lastHerida = heridasRecientes[0];
    const diasHerida = lastHerida ? daysBetweenIso(lastHerida.fecha, todayIso) : null;

    const razones: string[] = [
      `Temp. actual ${temp.toFixed(1)}°C (ventana óptima Psa: 10–22°C)`,
      `HR ${Math.round(rh)}% · Lluvia ${lluviaMm.toFixed(1)} mm (${Math.round(probLluvia)}% prob.)`,
    ];
    if (lastHerida && diasHerida !== null) {
      razones.push(
        `Evento reciente: ${lastHerida.tipo} hace ${diasHerida} día(s) (${lastHerida.fecha}) — microheridas en tejidos.`
      );
    }

    const recomendaciones: string[] = [];
    if (nivel === 'Crítico' || nivel === 'Alto') {
      recomendaciones.push(
        'Sellar inmediatamente cortes de poda y heridas frescas (< 24–48 h) con Podastik Max o pasta poda bactericida/fungicida.'
      );
      recomendaciones.push(
        'Reforzar desinfección de tijeras entre plantas con Permanganato de Potasio (1.5–2 g/L) o Amonio Cuaternario y evaluar aplicación preventiva de cobre/elicitor si la ventana de deriva lo permite.'
      );
    } else if (nivel === 'Medio') {
      recomendaciones.push(
        'Mantener desinfección obligatoria de tijeras y serruchos al cambiar de hilera o cuartel (Permanganato KMnO4 / Amonio Cuaternario).'
      );
      recomendaciones.push(
        'Inspeccionar brotes tiernos y cancros antiguos antes de programar riegos por aspersión o labores en verde.'
      );
    } else {
      recomendaciones.push(
        'Condición ambiental desfavorable para multiplicación rápida de Psa; sostener desinfección de herramientas al ingreso y cambio de cuartel.'
      );
    }

    const tone =
      nivel === 'Crítico'
        ? {
            card: 'bg-rose-50/75 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800',
            text: 'text-rose-950 dark:text-rose-100',
            pill: 'bg-rose-700 text-white',
          }
        : nivel === 'Alto'
        ? {
            card: 'bg-orange-50/75 dark:bg-orange-950/40 border-orange-300 dark:border-orange-800',
            text: 'text-orange-950 dark:text-orange-100',
            pill: 'bg-orange-700 text-white',
          }
        : nivel === 'Medio'
        ? {
            card: 'bg-amber-50/75 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800',
            text: 'text-amber-950 dark:text-amber-100',
            pill: 'bg-amber-600 text-white',
          }
        : {
            card: 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800',
            text: 'text-emerald-950 dark:text-emerald-100',
            pill: 'bg-emerald-700 text-white',
          };

    return { nivel, razones, recomendaciones, tone, lastHerida };
  }, [clima, eventualidades, focosPsa]);

  // 2. Matriz de incidencia por cuartel
  const matrizCuarteles = useMemo(() => {
    return parcelas.map((p) => {
      const focosParcela = focosPsa.filter((f) => f.parcelaId === p.id);
      const activos = focosParcela.filter((f) => f.estado === 'activo').length;
      const enTratamiento = focosParcela.filter((f) => f.estado === 'en_tratamiento').length;
      const controlados = focosParcela.filter(
        (f) => f.estado === 'controlado' || f.estado === 'erradicado'
      ).length;
      const plantasEstimadas = p.plantasPorHa
        ? Math.max(1, Math.round(p.plantasPorHa * (p.superficieHa || 1)))
        : Math.max(1, Math.round((p.superficieHa || 1) * 555));
      const vigentes = activos + enTratamiento;
      const incidenciaPct = Number(((vigentes / plantasEstimadas) * 100).toFixed(2));
      return {
        parcela: p,
        plantasEstimadas,
        esPlantasExacto: Boolean(p.plantasPorHa),
        activos,
        enTratamiento,
        controlados,
        total: focosParcela.length,
        incidenciaPct,
      };
    });
  }, [parcelas, focosPsa]);

  const focosFiltrados = useMemo(() => {
    return [...focosPsa]
      .filter((f) => (cuartelFiltro === 'todos' ? true : f.parcelaId === cuartelFiltro))
      .filter((f) => (estadoFiltro === 'todos' ? true : f.estado === estadoFiltro))
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  }, [focosPsa, cuartelFiltro, estadoFiltro]);

  const statsFocos = useMemo(() => {
    const activos = focosPsa.filter((f) => f.estado === 'activo').length;
    const enTratamiento = focosPsa.filter((f) => f.estado === 'en_tratamiento').length;
    const controlados = focosPsa.filter(
      (f) => f.estado === 'controlado' || f.estado === 'erradicado'
    ).length;
    return { total: focosPsa.length, activos, enTratamiento, controlados };
  }, [focosPsa]);

  const selectedCuartelNombre = useMemo(
    () => parcelas.find((p) => p.id === cuartelFiltro)?.nombre || '',
    [parcelas, cuartelFiltro]
  );

  const logsOrdenados = useMemo(() => {
    return [...bioseguridadLogs]
      .filter((l) => {
        if (cuartelFiltro === 'todos' || !selectedCuartelNombre) return true;
        return (
          l.cuartelOrigen === selectedCuartelNombre ||
          l.cuartelDestino === selectedCuartelNombre
        );
      })
      .sort((a, b) => `${b.fecha} ${b.hora || ''}`.localeCompare(`${a.fecha} ${a.hora || ''}`));
  }, [bioseguridadLogs, cuartelFiltro, selectedCuartelNombre]);

  // Handlers Modal Foco Psa
  const openNewFocoModal = (defaultParcelaId?: string) => {
    setEditingFoco(null);
    setFocoForm({
      fecha: getTodayIso(),
      parcelaId: defaultParcelaId || parcelas[0]?.id || '',
      hilera: '',
      plantaNumero: '',
      sintoma: 'exudado_rojo',
      severidad: 'Moderada',
      estado: 'activo',
      accionRealizada: '',
      productoUtilizado: protectoresYCobresBodega[0]?.nombreComercial || 'Podastik Max',
      responsable: activeUserName,
      observaciones: '',
    });
    setIsFocoModalOpen(true);
  };

  const openEditFocoModal = (foco: FocoPsaRegistro) => {
    setEditingFoco(foco);
    setFocoForm({
      fecha: foco.fecha || getTodayIso(),
      parcelaId: foco.parcelaId || parcelas[0]?.id || '',
      hilera: foco.hilera || '',
      plantaNumero: foco.plantaNumero || '',
      sintoma: foco.sintoma,
      severidad: foco.severidad,
      estado: foco.estado,
      accionRealizada: foco.accionRealizada || '',
      productoUtilizado: foco.productoUtilizado || '',
      responsable: foco.responsable || activeUserName,
      observaciones: foco.observaciones || '',
    });
    setIsFocoModalOpen(true);
  };

  const handleSubmitFoco = (e: React.FormEvent) => {
    e.preventDefault();
    const parcela = parcelas.find((p) => p.id === focoForm.parcelaId);
    const payload: FocoPsaRegistro = {
      id: editingFoco?.id || `foco-psa-${Date.now()}`,
      fecha: focoForm.fecha || getTodayIso(),
      parcelaId: focoForm.parcelaId,
      parcelaNombre: parcela?.nombre || editingFoco?.parcelaNombre || 'Cuartel',
      hilera: focoForm.hilera.trim(),
      plantaNumero: focoForm.plantaNumero.trim(),
      sintoma: focoForm.sintoma,
      severidad: focoForm.severidad,
      estado: focoForm.estado,
      accionRealizada: focoForm.accionRealizada.trim() || 'Inspección y marcaje de foco',
      productoUtilizado: focoForm.productoUtilizado.trim() || undefined,
      responsable: focoForm.responsable.trim() || activeUserName,
      observaciones: focoForm.observaciones.trim() || undefined,
    };
    onSaveFocoPsa(payload);
    setIsFocoModalOpen(false);
    setEditingFoco(null);
  };

  const handleAdvanceFocoStatus = (foco: FocoPsaRegistro, nextEstado: EstadoFocoPsa) => {
    onSaveFocoPsa({
      ...foco,
      estado: nextEstado,
      fechaSeguimiento: getTodayIso(),
    });
  };

  // Handlers Modal Bioseguridad
  const openBioModalFromPreset = (preset?: BioPreset) => {
    const matchedInsumo = preset
      ? desinfectantesBodega.find((i) =>
          preset.matchRegex.test(`${i.nombreComercial} ${i.ingredienteActivo || ''}`)
        )
      : desinfectantesBodega[0];

    setBioForm({
      fecha: getTodayIso(),
      hora: getNowHm(),
      elemento: preset?.elemento || 'Tijeras de poda',
      productoId: matchedInsumo?.id || '',
      productoNombre:
        matchedInsumo?.nombreComercial ||
        preset?.productoSugerido ||
        'Permanganato de Potasio (KMnO4)',
      dilucionConcentracion: preset?.dilucionConcentracion || '1.5 - 2.0 g/L',
      cuartelOrigen: parcelas[0]?.nombre || '',
      cuartelDestino: parcelas[1]?.nombre || parcelas[0]?.nombre || '',
      cuadrillaOperador: activeUserName,
      conformeProtocolo: true,
      descontarStock: false,
      cantidadConsumida: '',
      observaciones: '',
    });
    setIsBioModalOpen(true);
  };

  const selectedBioInsumo = useMemo(
    () => inventario.find((i) => i.id === bioForm.productoId),
    [inventario, bioForm.productoId]
  );

  const handleSubmitBioseguridad = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(bioForm.cantidadConsumida);
    const shouldDeduct =
      bioForm.descontarStock &&
      Boolean(selectedBioInsumo) &&
      Number.isFinite(qtyNum) &&
      qtyNum > 0 &&
      Boolean(onDeductInsumoStock);

    const payload: RegistroDesinfeccionHuerto = {
      id: `bio-${Date.now()}`,
      fecha: bioForm.fecha || getTodayIso(),
      hora: bioForm.hora || getNowHm(),
      elemento: bioForm.elemento,
      productoId: selectedBioInsumo?.id || undefined,
      productoNombre:
        bioForm.productoNombre.trim() ||
        selectedBioInsumo?.nombreComercial ||
        'Desinfectante de herramientas',
      dilucionConcentracion: bioForm.dilucionConcentracion.trim() || 'Según etiqueta',
      cantidadConsumida: shouldDeduct ? qtyNum : undefined,
      unidad: shouldDeduct ? selectedBioInsumo?.unidad : undefined,
      cuartelOrigen: bioForm.cuartelOrigen || undefined,
      cuartelDestino: bioForm.cuartelDestino || undefined,
      cuadrillaOperador: bioForm.cuadrillaOperador.trim() || activeUserName,
      conformeProtocolo: bioForm.conformeProtocolo,
      observaciones: bioForm.observaciones.trim() || undefined,
    };

    onAddBioseguridadLog(payload);
    if (shouldDeduct && selectedBioInsumo) {
      onDeductInsumoStock?.(selectedBioInsumo.id, qtyNum);
    }
    setIsBioModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Semáforo Climático de Riesgo Psa en Vivo + Heridas Recientes */}
      <div className={`p-5 rounded-2xl border shadow-2xs space-y-3 ${psaRiskEval.tone.card}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
              <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400" />
              <span>Semáforo de Riesgo Bacteriano Psa en Vivo (Clima + Heridas en Huerto)</span>
            </div>
            <h2 className={`text-base sm:text-lg font-black ${psaRiskEval.tone.text}`}>
              Presión Psa Actual: Nivel {psaRiskEval.nivel}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
            <span className={`px-3 py-1 rounded-lg text-xs font-black uppercase ${psaRiskEval.tone.pill}`}>
              Riesgo {psaRiskEval.nivel}
            </span>
            <button
              type="button"
              onClick={() =>
                exportPsaBioseguridadPDF(focosPsa, bioseguridadLogs, parcelas, explotacion)
              }
              className="px-3 py-1.5 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Descargar registro oficial de focos Psa y bioseguridad para SAG / GlobalGAP"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>PDF Oficial SAG / GlobalGAP</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => openNewFocoModal(cuartelFiltro !== 'todos' ? cuartelFiltro : undefined)}
                className="px-3 py-1.5 bg-rose-900 hover:bg-rose-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Registrar Foco Psa</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white/85 dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-800 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <Thermometer className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Variables Evaluadas</span>
            </div>
            <ul className="space-y-1 text-stone-700 dark:text-stone-300">
              {psaRiskEval.razones.map((r, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-stone-400 shrink-0" />
                  <span className="font-mono text-[11px]">{r}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-3 rounded-xl bg-white/85 dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-800 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
              <span>Protocolo Táctico Kiwi Hayward</span>
            </div>
            <ul className="space-y-1 text-stone-700 dark:text-stone-300">
              {psaRiskEval.recomendaciones.map((rec, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* KPIs y Selector de Sección */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-stone-900 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSubTab('focos')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'focos'
                ? 'bg-rose-900 text-white shadow-xs'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            <Bug className="w-3.5 h-3.5" />
            <span>Mapa de Focos Psa ({statsFocos.activos + statsFocos.enTratamiento} vigentes)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bioseguridad')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'bioseguridad'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Bitácora Desinfección Tijeras &amp; Equipos ({bioseguridadLogs.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
          <span>
            Activos: <strong className="text-rose-700 dark:text-rose-400">{statsFocos.activos}</strong>
          </span>
          <span>
            Tratamiento: <strong className="text-amber-700 dark:text-amber-400">{statsFocos.enTratamiento}</strong>
          </span>
          <span>
            Controlados: <strong className="text-emerald-700 dark:text-emerald-400">{statsFocos.controlados}</strong>
          </span>
        </div>
      </div>

      {subTab === 'focos' ? (
        <div className="space-y-5">
          {/* Matriz de Incidencia Psa por Cuartel */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                  Matriz de Incidencia Psa por Cuartel
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Haz clic en un cuartel para filtrar sus focos georreferenciados por hilera y planta.
                </p>
              </div>
              {cuartelFiltro !== 'todos' && (
                <button
                  type="button"
                  onClick={() => setCuartelFiltro('todos')}
                  className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline self-start sm:self-center cursor-pointer"
                >
                  Mostrar todos los cuarteles
                </button>
              )}
            </div>

            {matrizCuarteles.length === 0 ? (
              <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
                No hay cuarteles configurados en el predio.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Cuartel</th>
                      <th className="px-4 py-2.5 text-right">Sup. (ha)</th>
                      <th className="px-4 py-2.5 text-right">Plantas Totales</th>
                      <th className="px-4 py-2.5 text-center">Activos</th>
                      <th className="px-4 py-2.5 text-center">En Tratam.</th>
                      <th className="px-4 py-2.5 text-center">Controlados</th>
                      <th className="px-4 py-2.5 text-right">% Incidencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
                    {matrizCuarteles.map((row) => {
                      const isSelected = cuartelFiltro === row.parcela.id;
                      return (
                        <tr
                          key={row.parcela.id}
                          onClick={() =>
                            setCuartelFiltro(isSelected ? 'todos' : row.parcela.id)
                          }
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-rose-50/70 dark:bg-rose-950/40'
                              : 'hover:bg-stone-50 dark:hover:bg-stone-800/60'
                          }`}
                        >
                          <td className="px-4 py-2.5 font-bold text-stone-900 dark:text-stone-100">
                            {row.parcela.nombre}
                            <span className="ml-1.5 text-[10px] font-normal text-stone-400">
                              {row.parcela.sistemaConduccion}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {row.parcela.superficieHa.toFixed(1)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {row.plantasEstimadas.toLocaleString('es-CL')}
                            {!row.esPlantasExacto && (
                              <span className="text-[10px] text-stone-400 ml-1">est.</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono tabular-nums">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                row.activos > 0
                                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200'
                                  : 'text-stone-400'
                              }`}
                            >
                              {row.activos}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono tabular-nums">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                row.enTratamiento > 0
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                                  : 'text-stone-400'
                              }`}
                            >
                              {row.enTratamiento}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono tabular-nums">
                            {row.controlados}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-black tabular-nums">
                            <span
                              className={
                                row.incidenciaPct >= 1
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : row.incidenciaPct > 0
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {row.incidenciaPct.toFixed(2)}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Lista de Focos Psa */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                  Registro Detallado de Focos Psa ({focosFiltrados.length})
                </h3>
                <select
                  value={estadoFiltro}
                  onChange={(e) => setEstadoFiltro(e.target.value)}
                  className="px-2.5 py-1 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-semibold dark:text-stone-100"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="activo">Activos</option>
                  <option value="en_tratamiento">En tratamiento</option>
                  <option value="controlado">Controlados / Sellados</option>
                  <option value="erradicado">Erradicados</option>
                </select>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openNewFocoModal(cuartelFiltro !== 'todos' ? cuartelFiltro : undefined)}
                  className="px-3 py-1.5 bg-rose-900 hover:bg-rose-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nuevo Foco Psa</span>
                </button>
              )}
            </div>

            {focosFiltrados.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500 dark:text-stone-400 space-y-2">
                <p>No hay focos Psa registrados para el filtro seleccionado.</p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openNewFocoModal()}
                    className="px-3.5 py-1.5 bg-rose-900 hover:bg-rose-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    + Registrar Primer Foco / Sospecha
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {focosFiltrados.map((f) => {
                  const meta = ESTADO_FOCO_META[f.estado] || ESTADO_FOCO_META.activo;
                  return (
                    <div
                      key={f.id}
                      className="p-4 hover:bg-stone-50 dark:hover:bg-stone-800/60 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-stone-500 dark:text-stone-400 tabular-nums">
                            {f.fecha}
                          </span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {f.parcelaNombre}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-mono text-[11px]">
                            <MapPin className="w-3 h-3 text-rose-600" />
                            Hilera {f.hilera || 'S/I'} · {f.plantaNumero || 'Sector gral.'}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${SEVERIDAD_BADGE[f.severidad]}`}>
                            {f.severidad}
                          </span>
                        </div>

                        <div className="text-stone-800 dark:text-stone-200 font-semibold">
                          Síntoma: {SINTOMA_LABELS[f.sintoma] || f.sintoma}
                        </div>

                        {(f.accionRealizada || f.productoUtilizado) && (
                          <div className="text-[11px] text-stone-600 dark:text-stone-400">
                            {f.accionRealizada && <span>Acción: {f.accionRealizada}</span>}
                            {f.accionRealizada && f.productoUtilizado && <span> · </span>}
                            {f.productoUtilizado && (
                              <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                                Producto: {f.productoUtilizado}
                              </span>
                            )}
                          </div>
                        )}

                        {f.observaciones && (
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 italic">
                            {f.observaciones}
                          </p>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          {f.estado === 'activo' && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceFocoStatus(f, 'en_tratamiento')}
                              className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 text-amber-900 dark:text-amber-200 font-bold text-[11px] cursor-pointer"
                            >
                              Iniciar Tratamiento
                            </button>
                          )}
                          {(f.estado === 'activo' || f.estado === 'en_tratamiento') && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceFocoStatus(f, 'controlado')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 hover:bg-emerald-200 text-emerald-900 dark:text-emerald-200 font-bold text-[11px] cursor-pointer"
                            >
                              Marcar Sellado / Controlado
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditFocoModal(f)}
                            className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                          {onDeleteFocoPsa && (
                            <button
                              type="button"
                              onClick={() => setFocoToDelete(f)}
                              className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-400 cursor-pointer"
                              title="Eliminar foco"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Subtab Bioseguridad & Desinfección */
        <div className="space-y-5">
          {/* Presets Rápidos de Desinfección */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Registro Rápido de Bioseguridad &amp; Desinfección</span>
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Documenta la desinfección de tijeras de poda, herramientas y tránsito entre cuarteles (Auditoría SAG / GlobalGAP).
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openBioModalFromPreset()}
                  className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nuevo Registro Manual</span>
                </button>
              )}
            </div>

            {canEdit && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {BIOSEGURIDAD_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => openBioModalFromPreset(preset)}
                    className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/80 text-left transition-colors cursor-pointer space-y-0.5"
                  >
                    <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">{preset.label}</span>
                    </div>
                    <div className="text-[10px] text-stone-600 dark:text-stone-400 truncate">
                      {preset.dilucionConcentracion}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tabla Bitácora Bioseguridad */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                Bitácora Cronológica de Desinfección ({logsOrdenados.length})
              </h3>
              {cuartelFiltro !== 'todos' && (
                <button
                  type="button"
                  onClick={() => setCuartelFiltro('todos')}
                  className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
                >
                  Ver todos los cuarteles
                </button>
              )}
            </div>

            {logsOrdenados.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500 dark:text-stone-400">
                Aún no hay registros de desinfección de herramientas o vehículos. Usa los botones rápidos arriba para registrar el protocolo de hoy.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Fecha / Hora</th>
                      <th className="px-4 py-2.5">Elemento</th>
                      <th className="px-4 py-2.5">Desinfectante &amp; Dosis</th>
                      <th className="px-4 py-2.5">Tránsito Cuarteles</th>
                      <th className="px-4 py-2.5">Operador / Cuadrilla</th>
                      <th className="px-4 py-2.5 text-center">Protocolo</th>
                      {canEdit && onDeleteBioseguridadLog && <th className="px-4 py-2.5 text-right">Acción</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
                    {logsOrdenados.map((log) => (
                      <tr key={log.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/60">
                        <td className="px-4 py-2.5 font-mono whitespace-nowrap tabular-nums">
                          {log.fecha} {log.hora ? `· ${log.hora}` : ''}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-stone-900 dark:text-stone-100">
                          {log.elemento}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                            {log.productoNombre}
                          </div>
                          {(log.dilucionConcentracion || log.cantidadConsumida) && (
                            <div className="text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                              {log.dilucionConcentracion}
                              {log.cantidadConsumida
                                ? ` · Bodega: -${log.cantidadConsumida} ${log.unidad || ''}`
                                : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-[11px]">
                          {log.cuartelOrigen || log.cuartelDestino ? (
                            <span>
                              {log.cuartelOrigen || 'Ingreso'} →{' '}
                              <strong>{log.cuartelDestino || 'General'}</strong>
                            </span>
                          ) : (
                            <span className="text-stone-400">Predio General</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">{log.cuadrillaOperador}</td>
                        <td className="px-4 py-2.5 text-center">
                          {log.conformeProtocolo ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                              <CheckCircle2 className="w-3 h-3" />
                              Conforme
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-bold text-[10px]">
                              <AlertTriangle className="w-3 h-3" />
                              Observado
                            </span>
                          )}
                        </td>
                        {canEdit && onDeleteBioseguridadLog && (
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setLogToDelete(log)}
                              className="p-1 rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Nuevo / Editar Foco Psa */}
      {isFocoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {editingFoco ? 'Editar Foco Psa' : 'Registrar Nuevo Foco / Sospecha Psa'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFocoModalOpen(false)}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitFoco} className="p-5 space-y-3 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Fecha Detección:
                  </label>
                  <input
                    type="date"
                    value={focoForm.fecha}
                    onChange={(e) => setFocoForm({ ...focoForm, fecha: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Cuartel:
                  </label>
                  <select
                    value={focoForm.parcelaId}
                    onChange={(e) => setFocoForm({ ...focoForm, parcelaId: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    required
                  >
                    <option value="">Selecciona cuartel...</option>
                    {parcelas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Hilera:
                  </label>
                  <input
                    type="text"
                    value={focoForm.hilera}
                    onChange={(e) => setFocoForm({ ...focoForm, hilera: e.target.value })}
                    placeholder="Ej. Hilera 12"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Planta / Claro / Sector:
                  </label>
                  <input
                    type="text"
                    value={focoForm.plantaNumero}
                    onChange={(e) => setFocoForm({ ...focoForm, plantaNumero: e.target.value })}
                    placeholder="Ej. Planta 7-8 (Hembra)"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Síntoma:
                  </label>
                  <select
                    value={focoForm.sintoma}
                    onChange={(e) =>
                      setFocoForm({ ...focoForm, sintoma: e.target.value as SintomaFocoPsa })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    {Object.entries(SINTOMA_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Severidad:
                  </label>
                  <select
                    value={focoForm.severidad}
                    onChange={(e) =>
                      setFocoForm({
                        ...focoForm,
                        severidad: e.target.value as FocoPsaRegistro['severidad'],
                      })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    <option value="Leve">Leve</option>
                    <option value="Moderada">Moderada</option>
                    <option value="Severa">Severa</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Estado:
                  </label>
                  <select
                    value={focoForm.estado}
                    onChange={(e) =>
                      setFocoForm({ ...focoForm, estado: e.target.value as EstadoFocoPsa })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                  >
                    <option value="activo">Activo</option>
                    <option value="en_tratamiento">En Tratamiento</option>
                    <option value="controlado">Controlado / Sellado</option>
                    <option value="erradicado">Erradicado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Acción Realizada / Cirugía Sanitaria:
                </label>
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {ACCIONES_FOCO_PRESETS.map((acc) => (
                    <button
                      key={acc}
                      type="button"
                      onClick={() => setFocoForm((p) => ({ ...p, accionRealizada: acc }))}
                      className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[10px] text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 cursor-pointer"
                    >
                      {acc.slice(0, 38)}...
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={focoForm.accionRealizada}
                  onChange={(e) => setFocoForm({ ...focoForm, accionRealizada: e.target.value })}
                  placeholder="Ej. Rebaje de brazo + sellado inmediato con pasta poda"
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Producto Protector / Bactericida:
                  </label>
                  <input
                    type="text"
                    list="foco-psa-productos-list"
                    value={focoForm.productoUtilizado}
                    onChange={(e) => setFocoForm({ ...focoForm, productoUtilizado: e.target.value })}
                    placeholder="Ej. Podastik Max, Nordox 75 WG..."
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                  <datalist id="foco-psa-productos-list">
                    <option value="Podastik Max" />
                    <option value="Permanganato de Potasio" />
                    {protectoresYCobresBodega.map((item) => (
                      <option key={item.id} value={item.nombreComercial} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Responsable:
                  </label>
                  <input
                    type="text"
                    value={focoForm.responsable}
                    onChange={(e) => setFocoForm({ ...focoForm, responsable: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Observaciones:
                </label>
                <textarea
                  rows={2}
                  value={focoForm.observaciones}
                  onChange={(e) => setFocoForm({ ...focoForm, observaciones: e.target.value })}
                  placeholder="Seguimiento de cicatrización, marcas con cinta en planta, re-inspección..."
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsFocoModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-rose-900 hover:bg-rose-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  {editingFoco ? 'Guardar Cambios' : 'Registrar Foco'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Bitácora Bioseguridad */}
      {isBioModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-emerald-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                Registrar Desinfección / Bioseguridad en Huerto
              </h3>
              <button
                type="button"
                onClick={() => setIsBioModalOpen(false)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitBioseguridad} className="p-5 space-y-3 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Fecha:
                  </label>
                  <input
                    type="date"
                    value={bioForm.fecha}
                    onChange={(e) => setBioForm({ ...bioForm, fecha: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Hora:
                  </label>
                  <input
                    type="time"
                    value={bioForm.hora}
                    onChange={(e) => setBioForm({ ...bioForm, hora: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Elemento:
                  </label>
                  <select
                    value={bioForm.elemento}
                    onChange={(e) =>
                      setBioForm({
                        ...bioForm,
                        elemento: e.target.value as ElementoBioseguridad,
                      })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    {ELEMENTOS_BIOSEGURIDAD.map((el) => (
                      <option key={el} value={el}>
                        {el}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {desinfectantesBodega.length > 0 && (
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Desinfectante desde Bodega (opcional):
                  </label>
                  <select
                    value={bioForm.productoId}
                    onChange={(e) => {
                      const chosen = inventario.find((i) => i.id === e.target.value);
                      setBioForm((prev) => ({
                        ...prev,
                        productoId: e.target.value,
                        productoNombre: chosen
                          ? chosen.nombreComercial
                          : prev.productoNombre,
                      }));
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    <option value="">Ingreso manual (sin vincular a Bodega)</option>
                    {desinfectantesBodega.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nombreComercial} · Stock: {i.stockActual} {i.unidad}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Producto Utilizado:
                  </label>
                  <input
                    type="text"
                    value={bioForm.productoNombre}
                    onChange={(e) =>
                      setBioForm({ ...bioForm, productoNombre: e.target.value })
                    }
                    placeholder="Ej. Permanganato de Potasio (KMnO4)"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Dilución / Concentración:
                  </label>
                  <input
                    type="text"
                    value={bioForm.dilucionConcentracion}
                    onChange={(e) =>
                      setBioForm({ ...bioForm, dilucionConcentracion: e.target.value })
                    }
                    placeholder="Ej. 1.5 - 2.0 g/L o 10 cc/L"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              {selectedBioInsumo && onDeductInsumoStock && (
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 space-y-2">
                  <label className="flex items-center gap-2 font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bioForm.descontarStock}
                      onChange={(e) =>
                        setBioForm({ ...bioForm, descontarStock: e.target.checked })
                      }
                      className="rounded border-stone-400"
                    />
                    <span>
                      Descontar consumo de Bodega ({selectedBioInsumo.nombreComercial}, stock{' '}
                      {selectedBioInsumo.stockActual} {selectedBioInsumo.unidad})
                    </span>
                  </label>
                  {bioForm.descontarStock && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={bioForm.cantidadConsumida}
                        onChange={(e) =>
                          setBioForm({ ...bioForm, cantidadConsumida: e.target.value })
                        }
                        placeholder="Cantidad utilizada"
                        className="w-40 p-1.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                        required
                      />
                      <span className="font-bold text-stone-600 dark:text-stone-400">
                        {selectedBioInsumo.unidad}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Cuartel Origen:
                  </label>
                  <select
                    value={bioForm.cuartelOrigen}
                    onChange={(e) =>
                      setBioForm({ ...bioForm, cuartelOrigen: e.target.value })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    <option value="">Ingreso externo / Portón</option>
                    {parcelas.map((p) => (
                      <option key={p.id} value={p.nombre}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Cuartel Destino:
                  </label>
                  <select
                    value={bioForm.cuartelDestino}
                    onChange={(e) =>
                      setBioForm({ ...bioForm, cuartelDestino: e.target.value })
                    }
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  >
                    <option value="">Predio General</option>
                    {parcelas.map((p) => (
                      <option key={p.id} value={p.nombre}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Cuadrilla / Operador Responsable:
                </label>
                <input
                  type="text"
                  value={bioForm.cuadrillaOperador}
                  onChange={(e) =>
                    setBioForm({ ...bioForm, cuadrillaOperador: e.target.value })
                  }
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  required
                />
              </div>

              <label className="flex items-center gap-2 font-semibold text-stone-700 dark:text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bioForm.conformeProtocolo}
                  onChange={(e) =>
                    setBioForm({ ...bioForm, conformeProtocolo: e.target.checked })
                  }
                  className="rounded border-stone-400"
                />
                <span>Cumple protocolo de desinfección entre plantas/cuarteles</span>
              </label>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsBioModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Guardar Bitácora
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Eliminar Foco */}
      {focoToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">Eliminar Foco Psa</h3>
              <button
                type="button"
                onClick={() => setFocoToDelete(null)}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Eliminar el foco en <strong>{focoToDelete.parcelaNombre}</strong> (Hilera{' '}
                {focoToDelete.hilera || 'S/I'}, {focoToDelete.fecha})?
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setFocoToDelete(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFocoPsa?.(focoToDelete.id);
                    setFocoToDelete(null);
                  }}
                  className="px-4 py-1.5 bg-rose-700 hover:bg-rose-600 text-white font-bold rounded-lg cursor-pointer"
                >
                  Sí, Eliminar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirmar Eliminar Bitácora */}
      {logToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">Eliminar Registro de Desinfección</h3>
              <button
                type="button"
                onClick={() => setLogToDelete(null)}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Eliminar el registro de <strong>{logToDelete.elemento}</strong> ({logToDelete.productoNombre},{' '}
                {logToDelete.fecha})?
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setLogToDelete(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteBioseguridadLog?.(logToDelete.id);
                    setLogToDelete(null);
                  }}
                  className="px-4 py-1.5 bg-rose-700 hover:bg-rose-600 text-white font-bold rounded-lg cursor-pointer"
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
