import React, { useState, useEffect, useRef } from 'react';
import { 
  RegistroLabor, 
  Parcela, 
  InsumoInventario, 
  TipoLabor, 
  ClimaCondiciones,
  UsuarioPredio,
  EstadoAutorizacionKiwi
} from '../types/campo';
import { 
  X, 
  Save, 
  Sprout, 
  Droplet, 
  ShieldCheck, 
  AlertTriangle,
  Camera,
  Wind,
  Wand2,
  Clock
} from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { evaluarVentanaPulverizacion } from '../utils/pulverizacionHelper';
import { NumericInput } from './NumericInput';
import { roundAgroDecimal } from '../utils/numberPrecision';
import { useAutoIngredienteActivo } from '../hooks/useAutoIngredienteActivo';
import {
  evaluarFefoProducto,
  formatResumenLotesConsumidos,
  revertirDeduccionFefoInventario,
} from '../utils/fefoInventario';
import { formatProductDateLabel } from '../utils/productDates';
import { esMetodoAplicacionNebulizador } from '../utils/mezclaNebulizador';
import {
  evaluateAutorizacionKiwiPorTexto,
  lookupCatalogoAgroquimico,
  searchSagOfficialProducts,
  type SagProductoOficial,
} from '../utils/agroquimicosCatalogo';
import { SagAutocompleteList } from './SagAutocompleteList';

interface ModalLaborProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (labor: RegistroLabor) => void;
  parcelas: Parcela[];
  inventario: InsumoInventario[];
  climaActual: ClimaCondiciones;
  usuarios: UsuarioPredio[];
  activeUserId: string;
  initialLabor?: RegistroLabor | null;
  defaultParcelaId?: string;
  defaultTipoLabor?: TipoLabor;
}

const getCurrentHHMM = () => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

export const ModalLabor: React.FC<ModalLaborProps> = ({
  isOpen,
  onClose,
  onSave,
  parcelas,
  inventario,
  climaActual,
  usuarios,
  activeUserId,
  initialLabor,
  defaultParcelaId,
  defaultTipoLabor
}) => {
  const activeUser = usuarios.find((u) => u.id === activeUserId) || usuarios[0];
  const defaultAplicadorUser =
    usuarios.find((u) => u.rol === 'aplicador_sag') || activeUser || usuarios[0];

  const fitoFertProductos = inventario.filter((i) => i.categoriaBodega !== 'material_riego');
  const fertProductos = fitoFertProductos.filter(
    (i) =>
      i.tipo?.includes('fertilizante') ||
      i.categoria === 'fertilizante' ||
      i.categoriaFito === 'fertilizante'
  );

  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0]);
  const [hora, setHora] = useState(getCurrentHHMM);
  const [parcelaId, setParcelaId] = useState(parcelas[0]?.id || '');
  const [sectorGeneralNombre, setSectorGeneralNombre] = useState('Huerto General');
  const [superficieManualHa, setSuperficieManualHa] = useState(1.0);
  const [tipoLabor, setTipoLabor] = useState<TipoLabor>('fitosanitario');
  const [descripcion, setDescripcion] = useState('');

  // Fitosanitario / Fertilizante
  const [insumoId, setInsumoId] = useState(fitoFertProductos[0]?.id || '');
  const [nombreInsumoManual, setNombreInsumoManual] = useState('');
  const [unidadManual, setUnidadManual] = useState('Litros');
  const [ingredienteActivo, setIngredienteActivo] = useState('');
  const [composicionQuimica, setComposicionQuimica] = useState('');
  const [ingredienteManualOverride, setIngredienteManualOverride] = useState(false);
  const [carenciaManualDias, setCarenciaManualDias] = useState<number>(0);
  const [reingresoManualHoras, setReingresoManualHoras] = useState<number>(0);
  const [carenciaManualOverride, setCarenciaManualOverride] = useState(false);
  const [carenciaAutoDetected, setCarenciaAutoDetected] = useState(false);
  const [autorizadoKiwi, setAutorizadoKiwi] = useState<boolean | undefined>(undefined);
  const [estadoAutorizacionKiwi, setEstadoAutorizacionKiwi] = useState<EstadoAutorizacionKiwi | undefined>(undefined);
  const [autorizadoKiwiDetalle, setAutorizadoKiwiDetalle] = useState<string>('');
  const [sagSuggestions, setSagSuggestions] = useState<SagProductoOficial[]>([]);
  const [showSagDropdown, setShowSagDropdown] = useState(false);
  const [isSearchingSag, setIsSearchingSag] = useState(false);
  const sagSuggestionSelectedRef = useRef(false);
  const [dosisPorHa, setDosisPorHa] = useState(1.0);
  const [usarTotalDirecto, setUsarTotalDirecto] = useState(false);
  const [totalInsumoManual, setTotalInsumoManual] = useState(1.0);
  const [dosisPorPlanta, setDosisPorPlanta] = useState(0);
  const [unidadDosisPlanta, setUnidadDosisPlanta] = useState('g/planta');
  const [plantasPorHaRef, setPlantasPorHaRef] = useState(555);
  const [volumenCaldoLHa, setVolumenCaldoLHa] = useState(1000);
  const [totalAguaAplicadaL, setTotalAguaAplicadaL] = useState(1000);
  const [metodoAplicacion, setMetodoAplicacion] = useState('Turbo Pulverizador');
  const [tractoristaMaquinaria, setTractoristaMaquinaria] = useState('');
  const [aplicadorSelect, setAplicadorSelect] = useState(defaultAplicadorUser?.nombre || '');
  const [aplicadorManual, setAplicadorManual] = useState('');
  const [objetivoPlaga, setObjetivoPlaga] = useState('Control preventivo Psa / Botrytis');

  // Riego
  const [volumenM3, setVolumenM3] = useState(480);
  const [duracionRiegoHoras, setDuracionRiegoHoras] = useState(6.5);

  const [registradoPor, setRegistradoPor] = useState(activeUser?.nombre || 'Administrador');
  const [observaciones, setObservaciones] = useState('');
  const [hileraSector, setHileraSector] = useState('');
  const [fotosEvidenciaDataUrls, setFotosEvidenciaDataUrls] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    const getSup = (pId: string) => {
      const p = parcelas.find((x) => x.id === pId);
      return p ? p.superficieHa : 1.0;
    };
    const getPlantas = (pId: string) => {
      const p = parcelas.find((x) => x.id === pId);
      return p?.plantasPorHa && p.plantasPorHa > 0 ? p.plantasPorHa : 555;
    };

    if (initialLabor) {
      const pId = initialLabor.parcelaId || '';
      const sup = initialLabor.superficieTratadaHa || getSup(pId);
      const plantas = initialLabor.plantasPorHaReferencia || getPlantas(pId);
      const ins = inventario.find((i) => i.id === initialLabor.insumoId);
      const esNebInit = esMetodoAplicacionNebulizador(initialLabor.metodoAplicacion);
      const caldo = esNebInit ? (initialLabor.volumenCaldoLHa ?? 1000) : 0;
      const appNombre = initialLabor.aplicadorNombre || '';
      const matchedUser = usuarios.find((u) => u.nombre === appNombre);

      setFecha(initialLabor.fecha || new Date().toISOString().split('T')[0]);
      setHora(initialLabor.hora || '08:00');
      setParcelaId(pId);
      setSectorGeneralNombre(initialLabor.parcelaNombre || 'Huerto General');
      setSuperficieManualHa(initialLabor.superficieTratadaHa ?? 1.0);
      setTipoLabor(initialLabor.tipoLabor || 'fitosanitario');
      setDescripcion(initialLabor.descripcion || '');
      setInsumoId(initialLabor.insumoId || '');
      setNombreInsumoManual(initialLabor.insumoId ? '' : (initialLabor.nombreInsumo || ''));
      setUnidadManual(initialLabor.unidadMedida || (initialLabor.tipoLabor === 'fertilizacion' ? 'Kg' : 'Litros'));
      setIngredienteActivo(initialLabor.ingredienteActivo || ins?.ingredienteActivo || '');
      setComposicionQuimica(initialLabor.composicionQuimica || ins?.composicionFertilizante || '');
      const dosisHaVal = initialLabor.dosisPorHa ?? 1.0;
      const calcTotalInit = roundAgroDecimal(sup * dosisHaVal, 4);
      const savedTotalInit =
        initialLabor.totalInsumoUtilizado !== undefined
          ? roundAgroDecimal(Number(initialLabor.totalInsumoUtilizado) || 0, 4)
          : calcTotalInit;
      setDosisPorHa(dosisHaVal);
      setUsarTotalDirecto(
        initialLabor.totalInsumoUtilizado !== undefined &&
          (savedTotalInit !== calcTotalInit || dosisHaVal === 0)
      );
      setTotalInsumoManual(savedTotalInit);
      setPlantasPorHaRef(plantas);
      setUnidadDosisPlanta(initialLabor.unidadDosisPlanta || 'g/planta');
      setDosisPorPlanta(
        initialLabor.dosisPorPlanta !== undefined
          ? initialLabor.dosisPorPlanta
          : Number(((dosisHaVal * 1000) / plantas).toFixed(1))
      );
      setVolumenCaldoLHa(caldo);
      setTotalAguaAplicadaL(
        initialLabor.totalAguaAplicadaL !== undefined
          ? initialLabor.totalAguaAplicadaL
          : Number((sup * caldo).toFixed(0))
      );
      setMetodoAplicacion(
        initialLabor.metodoAplicacion ||
          (initialLabor.tipoLabor === 'fertilizacion' ? 'Al Voleo Manual' : 'Turbo Pulverizador')
      );
      setTractoristaMaquinaria(initialLabor.tractoristaMaquinaria || '');
      if (matchedUser) {
        setAplicadorSelect(matchedUser.nombre);
        setAplicadorManual('');
      } else if (appNombre) {
        setAplicadorSelect('__manual__');
        setAplicadorManual(appNombre);
      } else {
        setAplicadorSelect(defaultAplicadorUser?.nombre || '__manual__');
        setAplicadorManual('');
      }
      setObjetivoPlaga(
        initialLabor.objetivoPlagaEnfermedad ||
          (initialLabor.tipoLabor === 'fertilizacion'
            ? 'Nutrición mineral al voleo'
            : 'Control preventivo Psa / Botrytis')
      );
      setVolumenM3(initialLabor.volumenM3 ?? 480);
      setDuracionRiegoHoras(initialLabor.duracionRiegoHoras ?? 6.5);
      setRegistradoPor(initialLabor.registradoPor || activeUser?.nombre || 'Administrador');
      setObservaciones(initialLabor.observaciones || '');
      setHileraSector(initialLabor.hileraSector || '');
      const initialFotos: string[] = [];
      if (initialLabor.fotoEvidenciaDataUrl) initialFotos.push(initialLabor.fotoEvidenciaDataUrl);
      if (Array.isArray(initialLabor.fotosEvidenciaDataUrls)) {
        for (const f of initialLabor.fotosEvidenciaDataUrls) {
          if (f && !initialFotos.includes(f)) initialFotos.push(f);
        }
      }
      setFotosEvidenciaDataUrls(initialFotos.slice(0, 4));
      setPhotoError(null);
      setCarenciaManualDias(initialLabor.periodoCarenciaDias ?? 0);
      setReingresoManualHoras(initialLabor.reingresoHoras ?? 0);
      setCarenciaManualOverride(
        typeof initialLabor.periodoCarenciaDias === 'number' ||
          typeof initialLabor.reingresoHoras === 'number'
      );
      setCarenciaAutoDetected(false);
      setAutorizadoKiwi(initialLabor.autorizadoKiwi ?? ins?.autorizadoKiwi);
      setEstadoAutorizacionKiwi(initialLabor.estadoAutorizacionKiwi ?? ins?.estadoAutorizacionKiwi);
      setAutorizadoKiwiDetalle(initialLabor.autorizadoKiwiDetalle ?? ins?.autorizadoKiwiDetalle ?? '');
    } else {
      const targetTipo = defaultTipoLabor || 'fitosanitario';
      const pId = defaultParcelaId || parcelas[0]?.id || '';
      const sup = getSup(pId);
      const plantas = getPlantas(pId);
      const initialProd =
        targetTipo === 'fertilizacion'
          ? fertProductos[0] || fitoFertProductos[0]
          : fitoFertProductos[0];
      const dosisInit = targetTipo === 'fertilizacion' ? 150 : 1.0;

      setFecha(new Date().toISOString().split('T')[0]);
      setHora(getCurrentHHMM());
      setParcelaId(pId);
      setSectorGeneralNombre('Huerto General');
      setSuperficieManualHa(1.0);
      setTipoLabor(targetTipo);
      setDescripcion('');
      setInsumoId(initialProd?.id || '');
      setNombreInsumoManual('');
      setUnidadManual(targetTipo === 'fertilizacion' ? 'Kg' : 'Litros');
      setIngredienteActivo(initialProd?.ingredienteActivo || '');
      setComposicionQuimica(initialProd?.composicionFertilizante || '');
      setDosisPorHa(dosisInit);
      setUsarTotalDirecto(false);
      setTotalInsumoManual(roundAgroDecimal(sup * dosisInit, 4));
      setPlantasPorHaRef(plantas);
      setUnidadDosisPlanta('g/planta');
      setDosisPorPlanta(Number(((dosisInit * 1000) / plantas).toFixed(1)));
      setVolumenCaldoLHa(1000);
      setTotalAguaAplicadaL(Number((sup * 1000).toFixed(0)));
      setMetodoAplicacion(targetTipo === 'fertilizacion' ? 'Al Voleo Manual' : 'Turbo Pulverizador');
      setTractoristaMaquinaria('');
      setAplicadorSelect(defaultAplicadorUser?.nombre || '__manual__');
      setAplicadorManual('');
      setObjetivoPlaga(
        targetTipo === 'fertilizacion'
          ? 'Nutrición mineral / Fertilización al voleo'
          : 'Control preventivo Psa / Botrytis'
      );
      setVolumenM3(480);
      setDuracionRiegoHoras(6.5);
      setRegistradoPor(activeUser?.nombre || 'Administrador');
      setObservaciones('');
      setHileraSector('');
      setFotosEvidenciaDataUrls([]);
      setPhotoError(null);
      setIngredienteManualOverride(false);
      setCarenciaManualDias(initialProd?.periodoCarenciaDias ?? 0);
      setReingresoManualHoras(initialProd?.tiempoReingresoHoras ?? 0);
      setCarenciaManualOverride(false);
      setCarenciaAutoDetected(false);
      setAutorizadoKiwi(initialProd?.autorizadoKiwi);
      setEstadoAutorizacionKiwi(initialProd?.estadoAutorizacionKiwi);
      setAutorizadoKiwiDetalle(initialProd?.autorizadoKiwiDetalle ?? '');
    }
  }, [initialLabor, defaultParcelaId, defaultTipoLabor, isOpen]);

  const selectedInsumoPreview = inventario.find((i) => i.id === insumoId) || null;
  const isManualFitoOrFert =
    isOpen &&
    !selectedInsumoPreview &&
    (tipoLabor === 'fitosanitario' || tipoLabor === 'fertilizacion');

  const {
    isLookingUp: isLookingUpIngrediente,
    autoSource: autoIngredienteSource,
    setAutoSource: setAutoIngredienteSource,
    triggerManualLookup: triggerIngredienteLookup,
  } = useAutoIngredienteActivo({
    enabled: isManualFitoOrFert,
    nombreComercial: nombreInsumoManual,
    categoria: tipoLabor === 'fertilizacion' ? 'fertilizante' : 'fungicida',
    currentValue: tipoLabor === 'fertilizacion' ? composicionQuimica : ingredienteActivo,
    inventario,
    manualOverride: ingredienteManualOverride,
    onDetected: (match) => {
      if (tipoLabor === 'fertilizacion') {
        const comp = match.composicionFertilizante || match.ingredienteActivo;
        if (comp) setComposicionQuimica(comp);
      } else {
        if (match.ingredienteActivo) setIngredienteActivo(match.ingredienteActivo);
        if (!carenciaManualOverride) {
          if (typeof match.carenciaDias === 'number') {
            setCarenciaManualDias(match.carenciaDias);
            setCarenciaAutoDetected(true);
          }
          if (typeof match.reingresoHoras === 'number') {
            setReingresoManualHoras(match.reingresoHoras);
            setCarenciaAutoDetected(true);
          }
        }
      }
      if (typeof match.autorizadoKiwi === 'boolean') {
        setAutorizadoKiwi(match.autorizadoKiwi);
        setEstadoAutorizacionKiwi(
          match.estadoAutorizacionKiwi ||
            (match.autorizadoKiwi ? 'autorizado' : 'revisar_etiqueta')
        );
        if (match.autorizadoKiwiDetalle) {
          setAutorizadoKiwiDetalle(match.autorizadoKiwiDetalle);
        }
      }
    },
  });

  useEffect(() => {
    if (!isManualFitoOrFert) {
      setSagSuggestions([]);
      setShowSagDropdown(false);
      setIsSearchingSag(false);
      return;
    }

    if (sagSuggestionSelectedRef.current) {
      sagSuggestionSelectedRef.current = false;
      return;
    }

    const q = nombreInsumoManual.trim();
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
        categoria: tipoLabor === 'fertilizacion' ? 'fertilizante' : undefined,
      });
      if (controller.signal.aborted) return;
      setIsSearchingSag(false);
      setSagSuggestions(res.items);
      setShowSagDropdown(res.items.length > 0);
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isManualFitoOrFert, tipoLabor, nombreInsumoManual]);

  const handleSelectSagSuggestion = (item: SagProductoOficial) => {
    sagSuggestionSelectedRef.current = true;
    const isNoSag = item.origenRegistro === 'kiwi_no_sag';
    setIngredienteManualOverride(false);
    setCarenciaManualOverride(false);
    setAutoIngredienteSource(isNoSag ? 'catalogo_sag' : 'sag_oficial');
    setShowSagDropdown(false);
    setSagSuggestions([]);
    setNombreInsumoManual(item.nombreComercial);
    setIngredienteActivo(
      tipoLabor === 'fertilizacion' && item.composicionFertilizante
        ? item.composicionFertilizante
        : item.ingredienteActivoFormateado
    );
    if (item.unidadSugerida) {
      setUnidadManual(item.unidadSugerida);
    }
    if (typeof item.carenciaDias === 'number') {
      setCarenciaManualDias(item.carenciaDias);
      setCarenciaAutoDetected(true);
    }
    if (typeof item.reingresoHoras === 'number') {
      setReingresoManualHoras(item.reingresoHoras);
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
    setAutorizadoKiwi(kiwiEval.autorizadoKiwi);
    setEstadoAutorizacionKiwi(kiwiEval.estadoAutorizacionKiwi);
    setAutorizadoKiwiDetalle(kiwiEval.autorizadoKiwiDetalle);
  };

  if (!isOpen) return null;

  const selectedParcela = parcelas.find((p) => p.id === parcelaId) || null;
  const selectedInsumo = inventario.find((i) => i.id === insumoId) || null;

  const superficieBase = selectedParcela ? selectedParcela.superficieHa : (Number(superficieManualHa) || 1);
  const totalInsumoCalculado = usarTotalDirecto
    ? roundAgroDecimal(Number(totalInsumoManual) || 0, 4)
    : roundAgroDecimal(superficieBase * (Number(dosisPorHa) || 0), 4);
  const unidadMostrada =
    selectedInsumo?.unidad || unidadManual || (tipoLabor === 'fertilizacion' ? 'Kg' : 'Litros');
  const carenciaMostrada = selectedInsumo
    ? (selectedInsumo.periodoCarenciaDias ?? 0)
    : carenciaManualDias;
  const reingresoMostrado = selectedInsumo
    ? (selectedInsumo.tiempoReingresoHoras ?? 0)
    : reingresoManualHoras;
  const esMetodoNebulizador = esMetodoAplicacionNebulizador(metodoAplicacion);
  const evalPulverizacion = evaluarVentanaPulverizacion(climaActual);
  const invBasePreview =
    initialLabor &&
    selectedInsumo &&
    initialLabor.insumoId === selectedInsumo.id &&
    initialLabor.lotesConsumidos &&
    initialLabor.lotesConsumidos.length > 0
      ? revertirDeduccionFefoInventario(inventario, initialLabor.lotesConsumidos)
      : inventario;
  const fefoSelectedEval =
    selectedInsumo && (tipoLabor === 'fitosanitario' || tipoLabor === 'fertilizacion')
      ? evaluarFefoProducto(invBasePreview, selectedInsumo.id, totalInsumoCalculado)
      : null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setPhotoError(null);
    const remainingSlots = Math.max(0, 4 - fotosEvidenciaDataUrls.length);
    if (remainingSlots === 0) {
      setPhotoError('Máximo 4 fotos por registro.');
      return;
    }
    try {
      const compressed: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const dataUrl = await compressImageToDataUrl(file, 580, 0.45);
        compressed.push(dataUrl);
      }
      setFotosEvidenciaDataUrls((prev) => [...prev, ...compressed].slice(0, 4));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    }
  };

  const aplicadorNombreFinal =
    aplicadorSelect === '__manual__' ? aplicadorManual.trim() : aplicadorSelect.trim();
  const resolvedAplicadorUser = usuarios.find((u) => u.nombre === aplicadorNombreFinal);

  const productosSelectorList =
    tipoLabor === 'fertilizacion'
      ? [
          ...fertProductos,
          ...fitoFertProductos.filter((p) => !fertProductos.some((f) => f.id === p.id))
        ]
      : fitoFertProductos;

  const convertHaToPlanta = (haVal: number, plantas: number, unitPlanta: string) => {
    if (plantas <= 0) return 0;
    const isSubUnit = unitPlanta === 'g/planta' || unitPlanta === 'ml/planta' || unitPlanta === 'cc/planta';
    return roundAgroDecimal(isSubUnit ? (haVal * 1000) / plantas : haVal / plantas, 4);
  };

  const convertPlantaToHa = (plantaVal: number, plantas: number, unitPlanta: string) => {
    if (plantas <= 0) return 0;
    const isSubUnit = unitPlanta === 'g/planta' || unitPlanta === 'ml/planta' || unitPlanta === 'cc/planta';
    return roundAgroDecimal(isSubUnit ? (plantaVal * plantas) / 1000 : plantaVal * plantas, 4);
  };

  const handleParcelaChange = (newParcelaId: string) => {
    setParcelaId(newParcelaId);
    const p = parcelas.find((x) => x.id === newParcelaId);
    const sup = p ? p.superficieHa : Number(superficieManualHa) || 1;
    const plantas = p?.plantasPorHa && p.plantasPorHa > 0 ? p.plantasPorHa : 555;
    setPlantasPorHaRef(plantas);
    setTotalAguaAplicadaL(Number((sup * (Number(volumenCaldoLHa) || 0)).toFixed(0)));
    if (tipoLabor === 'fertilizacion') {
      setDosisPorPlanta(convertHaToPlanta(dosisPorHa, plantas, unidadDosisPlanta));
    }
  };

  const handleSuperficieManualChange = (sup: number) => {
    setSuperficieManualHa(sup);
    setTotalAguaAplicadaL(Number((sup * (Number(volumenCaldoLHa) || 0)).toFixed(0)));
  };

  const handleVolumenCaldoChange = (caldo: number) => {
    setVolumenCaldoLHa(caldo);
    setTotalAguaAplicadaL(Number((superficieBase * caldo).toFixed(0)));
  };

  const handleInsumoChange = (newInsumoId: string) => {
    setInsumoId(newInsumoId);
    const ins = inventario.find((i) => i.id === newInsumoId);
    if (ins) {
      setIngredienteActivo(ins.ingredienteActivo || '');
      setComposicionQuimica(ins.composicionFertilizante || '');
      setAutorizadoKiwi(ins.autorizadoKiwi);
      setEstadoAutorizacionKiwi(ins.estadoAutorizacionKiwi);
      setAutorizadoKiwiDetalle(ins.autorizadoKiwiDetalle || '');
    } else {
      setIngredienteActivo('');
      setComposicionQuimica('');
      setAutorizadoKiwi(undefined);
      setEstadoAutorizacionKiwi(undefined);
      setAutorizadoKiwiDetalle('');
    }
  };

  const handleTipoLaborSwitch = (nextTipo: TipoLabor) => {
    setTipoLabor(nextTipo);
    if (!initialLabor) {
      if (nextTipo === 'fertilizacion') {
        if (metodoAplicacion === 'Turbo Pulverizador' || !metodoAplicacion) {
          setMetodoAplicacion('Al Voleo Manual');
        }
        setUnidadManual('Kg');
        if (objetivoPlaga === 'Control preventivo Psa / Botrytis') {
          setObjetivoPlaga('Nutrición mineral al voleo');
        }
        if (fertProductos.length > 0 && (!selectedInsumo || !fertProductos.some((f) => f.id === selectedInsumo.id))) {
          const fert = fertProductos[0];
          setInsumoId(fert.id);
          setComposicionQuimica(fert.composicionFertilizante || '');
        }
        setDosisPorPlanta(convertHaToPlanta(dosisPorHa, plantasPorHaRef, unidadDosisPlanta));
      } else if (nextTipo === 'fitosanitario') {
        if (metodoAplicacion.toLowerCase().includes('voleo')) {
          setMetodoAplicacion('Turbo Pulverizador');
        }
        setUnidadManual('Litros');
        if (objetivoPlaga === 'Nutrición mineral al voleo' || objetivoPlaga === 'Nutrición mineral / Fertilización al voleo') {
          setObjetivoPlaga('Control preventivo Psa / Botrytis');
        }
        setTotalAguaAplicadaL(Number((superficieBase * (Number(volumenCaldoLHa) || 0)).toFixed(0)));
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const isFito = tipoLabor === 'fitosanitario';
    const isFert = tipoLabor === 'fertilizacion';
    const isFitoOrFert = isFito || isFert;
    const isRiego = tipoLabor === 'riego';

    let lotesConsumidosFinal =
      isFitoOrFert && selectedInsumo ? initialLabor?.lotesConsumidos : undefined;
    let loteAsignadoFinal =
      isFitoOrFert && selectedInsumo ? initialLabor?.loteAsignado : undefined;

    if (isFitoOrFert && selectedInsumo && totalInsumoCalculado > 0) {
      const invParaFefo =
        initialLabor &&
        initialLabor.insumoId === selectedInsumo.id &&
        initialLabor.lotesConsumidos &&
        initialLabor.lotesConsumidos.length > 0
          ? revertirDeduccionFefoInventario(inventario, initialLabor.lotesConsumidos)
          : inventario;
      const fefoSubmitEval = evaluarFefoProducto(
        invParaFefo,
        selectedInsumo.id,
        totalInsumoCalculado
      );
      if (fefoSubmitEval.estaBloqueadoPorVencimiento) {
        setFormError(
          fefoSubmitEval.motivoBloqueo ||
            `Producto vencido en Bodega (${selectedInsumo.nombreComercial}). Renueve o depure el lote vencido antes de guardar.`
        );
        return;
      }
      lotesConsumidosFinal =
        fefoSubmitEval.planDeduccion.length > 0 ? fefoSubmitEval.planDeduccion : undefined;
      loteAsignadoFinal =
        fefoSubmitEval.planDeduccion[0]?.codigoLote ||
        fefoSubmitEval.lotePrincipalFefo?.codigoLote ||
        selectedInsumo.lote;
    }

    const parcelaNombreFinal = selectedParcela?.nombre || sectorGeneralNombre.trim() || 'Huerto General';
    const parcelaIdFinal = selectedParcela?.id || parcelaId || 'general';
    const insumoNombreFinal = selectedInsumo?.nombreComercial || nombreInsumoManual.trim() || undefined;

    const syncFallback =
      !selectedInsumo && nombreInsumoManual.trim()
        ? lookupCatalogoAgroquimico(
            nombreInsumoManual,
            isFert ? 'fertilizante' : 'fungicida',
            inventario
          )
        : null;
    const resolvedIngrediente =
      ingredienteActivo.trim() ||
      selectedInsumo?.ingredienteActivo ||
      syncFallback?.ingredienteActivo ||
      '';
    const resolvedComposicion =
      composicionQuimica.trim() ||
      selectedInsumo?.composicionFertilizante ||
      syncFallback?.composicionFertilizante ||
      syncFallback?.ingredienteActivo ||
      '';

    const kiwiEvalFinal = isFitoOrFert
      ? selectedInsumo && typeof selectedInsumo.autorizadoKiwi === 'boolean' && selectedInsumo.estadoAutorizacionKiwi
        ? {
            autorizadoKiwi: selectedInsumo.autorizadoKiwi,
            estadoAutorizacionKiwi: selectedInsumo.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: selectedInsumo.autorizadoKiwiDetalle || '',
          }
        : typeof autorizadoKiwi === 'boolean' && estadoAutorizacionKiwi
        ? {
            autorizadoKiwi,
            estadoAutorizacionKiwi,
            autorizadoKiwiDetalle,
          }
        : evaluateAutorizacionKiwiPorTexto(
            insumoNombreFinal || '',
            isFert ? resolvedComposicion : resolvedIngrediente,
            isFert ? 'fertilizante' : selectedInsumo?.categoriaFito
          )
      : null;

    const laborToSave: RegistroLabor = {
      id: initialLabor ? initialLabor.id : `lab-${Date.now()}`,
      fecha,
      hora,
      parcelaId: parcelaIdFinal,
      parcelaNombre: parcelaNombreFinal,
      tipoLabor,
      descripcion:
        descripcion.trim() ||
        (isFert
          ? `FERTILIZACIÓN (${metodoAplicacion}): ${insumoNombreFinal || 'Fertilizante'} · ${dosisPorHa} ${unidadMostrada}/ha (${dosisPorPlanta} ${unidadDosisPlanta})`
          : isFito
          ? `FITOSANITARIO: ${insumoNombreFinal || 'Aplicación agrícola'}${resolvedIngrediente ? ` (${resolvedIngrediente})` : ''}${
              esMetodoNebulizador && totalAguaAplicadaL > 0 ? ` · ${totalAguaAplicadaL} L de agua` : ` · ${metodoAplicacion}`
            }`
          : isRiego
          ? `RIEGO: ${volumenM3} m³ de agua`
          : `${tipoLabor.toUpperCase()}: Labor agronómica general`),
      insumoId: isFitoOrFert && selectedInsumo ? selectedInsumo.id : undefined,
      nombreInsumo: isFitoOrFert ? insumoNombreFinal : undefined,
      loteAsignado: isFitoOrFert ? loteAsignadoFinal : undefined,
      lotesConsumidos: isFitoOrFert ? lotesConsumidosFinal : undefined,
      ingredienteActivo: isFito ? (resolvedIngrediente || undefined) : undefined,
      composicionQuimica: isFert ? (resolvedComposicion || undefined) : undefined,
      ...(isFitoOrFert && kiwiEvalFinal
        ? {
            autorizadoKiwi: kiwiEvalFinal.autorizadoKiwi,
            estadoAutorizacionKiwi: kiwiEvalFinal.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: kiwiEvalFinal.autorizadoKiwiDetalle || undefined,
          }
        : {}),
      dosisPorHa: isFitoOrFert ? Number(dosisPorHa) || 0 : undefined,
      dosisPorPlanta: isFert ? Number(dosisPorPlanta) || 0 : undefined,
      unidadDosisPlanta: isFert ? unidadDosisPlanta : undefined,
      plantasPorHaReferencia: isFert ? Number(plantasPorHaRef) || 555 : undefined,
      superficieTratadaHa: isFitoOrFert ? superficieBase : undefined,
      volumenCaldoLHa: isFito && esMetodoNebulizador ? Number(volumenCaldoLHa) || 0 : undefined,
      totalAguaAplicadaL: isFito && esMetodoNebulizador ? Number(totalAguaAplicadaL) || 0 : undefined,
      totalInsumoUtilizado: isFitoOrFert && insumoNombreFinal ? totalInsumoCalculado : undefined,
      unidadMedida: isFitoOrFert && insumoNombreFinal ? unidadMostrada : undefined,
      metodoAplicacion: isFitoOrFert ? metodoAplicacion : undefined,
      tractoristaMaquinaria: isFitoOrFert ? tractoristaMaquinaria : undefined,
      aplicadorNombre: isFitoOrFert ? (aplicadorNombreFinal || registradoPor.trim() || undefined) : undefined,
      periodoCarenciaDias: isFito ? carenciaMostrada : 0,
      reingresoHoras: isFito ? reingresoMostrado : 0,
      objetivoPlagaEnfermedad:
        isFitoOrFert || tipoLabor === 'monitoreo' ? (objetivoPlaga.trim() || undefined) : undefined,
      volumenM3: isRiego ? Number(volumenM3) || 0 : undefined,
      litrosAgua: isRiego ? (Number(volumenM3) || 0) * 1000 : undefined,
      duracionRiegoHoras: isRiego ? Number(duracionRiegoHoras) || 0 : undefined,
      sectorRiego: isRiego ? parcelaNombreFinal : undefined,
      hileraSector: hileraSector.trim() || undefined,
      registradoPor: registradoPor.trim() || aplicadorNombreFinal || activeUser?.nombre || 'Administrador',
      numeroCarnetSAG: resolvedAplicadorUser?.numeroCarnetSAG || activeUser?.numeroCarnetSAG,
      condicionesClimaticas: {
        temperaturaC: climaActual?.temperaturaActual ?? 20,
        humedadRelativa: climaActual?.humedadRelativa ?? 60,
        velocidadVientoKmH: climaActual?.velocidadVientoKmH ?? 5
      },
      observaciones,
      fotoEvidenciaDataUrl: fotosEvidenciaDataUrls[0] || undefined,
      fotosEvidenciaDataUrls: fotosEvidenciaDataUrls.length > 0 ? fotosEvidenciaDataUrls : undefined
    };

    onSave(laborToSave);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-2xl w-full max-w-2xl border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-950 to-stone-900 text-white p-4 sm:p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-700/70 border border-emerald-500/50 flex items-center justify-center font-bold text-white text-sm">
              <Sprout className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <h2 className="font-bold text-base">
                {initialLabor ? 'Editar Labor Agronómica' : 'Registrar Nueva Labor en Cuaderno SAG'}
              </h2>
              <p className="text-xs text-emerald-200">Cuaderno Oficial SAG · Trazabilidad de Huerto</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto text-xs flex-1">
          {formError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 rounded-xl text-rose-950 dark:text-rose-100 font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Fila 1: Fecha, Hora y Cuartel */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Fecha de la Labor:</label>
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Hora Inicio:</label>
              <input
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Cuartel Destino:</label>
              {parcelas.length > 0 ? (
                <select
                  value={parcelaId}
                  onChange={(e) => handleParcelaChange(e.target.value)}
                  className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium text-xs dark:text-stone-100"
                >
                  {parcelas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.superficieHa} ha)
                    </option>
                  ))}
                  <option value="">Otro sector / Huerto General</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={sectorGeneralNombre}
                  onChange={(e) => setSectorGeneralNombre(e.target.value)}
                  placeholder="Ej. Cuartel 1 / Huerto General"
                  className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium text-xs dark:text-stone-100"
                  required
                />
              )}
            </div>
          </div>

          {!selectedParcela && (
            <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>
                  {parcelas.length === 0
                    ? 'Aún no has creado cuarteles en "Cuarteles & Mapa". Puedes registrar esta labor indicando sector y hectáreas:'
                    : 'Registrando labor fuera de cuartel específico:'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-bold">Sup. (ha):</span>
                <NumericInput
                  step="any"
                  min="0.01"
                  value={superficieManualHa}
                  emptyFallback={0}
                  onChangeNumber={(val) => handleSuperficieManualChange(val)}
                  className="w-20 p-1 bg-white dark:bg-stone-800 border border-amber-300 dark:border-amber-700 rounded text-xs font-bold font-mono tabular-nums dark:text-stone-100"
                />
              </div>
            </div>
          )}

          {/* Fila 2: Tipo de Labor */}
          <div>
            <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Tipo de Labor Agronómica:</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'fitosanitario', label: 'Fitosanitario' },
                { id: 'fertilizacion', label: 'Fertilización / Voleo' },
                { id: 'riego', label: 'Riego Pozo' },
                { id: 'poda', label: 'Poda Canopia' },
                { id: 'polinizacion', label: 'Polinización' },
                { id: 'monitoreo', label: 'Monitoreo' },
                { id: 'cosecha', label: 'Cosecha' },
                { id: 'mantenimiento', label: 'Mantenimiento' }
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => handleTipoLaborSwitch(t.id as TipoLabor)}
                  className={`p-2 rounded-lg font-bold text-xs border transition-all cursor-pointer ${
                    tipoLabor === t.id
                      ? 'bg-emerald-800 text-white border-emerald-900 shadow-2xs'
                      : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Campos específicos para APLICACIÓN FITOSANITARIA */}
          {tipoLabor === 'fitosanitario' && (
            <div className="p-3.5 bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/80 rounded-xl space-y-3">
              <div className="font-bold text-purple-950 dark:text-purple-100 text-xs flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                <span>Parámetros de Aplicación Fitosanitaria (Producto, Ingrediente Activo, Agua & Aplicador)</span>
              </div>

              <div className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${evalPulverizacion.cardClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-black flex items-center gap-1.5 ${evalPulverizacion.textClass}`}>
                    <Wind className="w-3.5 h-3.5 shrink-0" />
                    {evalPulverizacion.titulo}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums ${evalPulverizacion.badgeClass}`}>
                    Viento {(climaActual?.velocidadVientoKmH ?? 0).toFixed(1)} km/h · HR {Math.round(climaActual?.humedadRelativa ?? 60)}% · ΔT {evalPulverizacion.deltaT.toFixed(1)}°C
                  </span>
                </div>
                <p className={evalPulverizacion.textClass}>{evalPulverizacion.recomendacion}</p>
              </div>

              {productosSelectorList.length > 0 ? (
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Producto en Bodega:</label>
                  <select
                    value={insumoId}
                    onChange={(e) => handleInsumoChange(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  >
                    {productosSelectorList.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nombreComercial} ({i.numeroRegistroSAG || 'Sin Reg.'}) · Stock: {i.stockActual} {i.unidad} · Carencia: {i.periodoCarenciaDias ?? 0}d
                      </option>
                    ))}
                    <option value="">Otro producto (ingresar manualmente)</option>
                  </select>
                </div>
              ) : (
                <div className="text-[11px] text-purple-900 dark:text-purple-200 bg-white/80 dark:bg-stone-900/90 p-2 rounded-lg border border-purple-200 dark:border-purple-800/80">
                  Tu Bodega Fitosanitaria está vacía. Puedes ingresar el nombre del producto manualmente o agregarlo primero en <strong>Bodega Fitosanitarios</strong>.
                </div>
              )}

              {selectedInsumo && fefoSelectedEval && (
                <div className="space-y-1.5">
                  {fefoSelectedEval.lotePrincipalFefo && !fefoSelectedEval.estaBloqueadoPorVencimiento && (
                    <div className="text-[10px] px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-mono flex flex-wrap items-center justify-between gap-1.5">
                      <span>
                        <strong>Despacho FEFO:</strong>{' '}
                        {fefoSelectedEval.planDeduccion.length > 0
                          ? formatResumenLotesConsumidos(fefoSelectedEval.planDeduccion)
                          : `${fefoSelectedEval.lotePrincipalFefo.codigoLote} (${
                              fefoSelectedEval.lotePrincipalFefo.sinVencimiento
                                ? 'Sin vencimiento'
                                : `Vence ${formatProductDateLabel(fefoSelectedEval.lotePrincipalFefo.fechaVencimiento)}`
                            })`}
                      </span>
                      <span className="font-bold">
                        Vigente: {fefoSelectedEval.stockValidoDisponible} {selectedInsumo.unidad}
                      </span>
                    </div>
                  )}
                  {fefoSelectedEval.estaBloqueadoPorVencimiento && (
                    <div className="text-[11px] px-2.5 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-100 font-bold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{fefoSelectedEval.motivoBloqueo}</span>
                    </div>
                  )}
                  {!fefoSelectedEval.estaBloqueadoPorVencimiento && fefoSelectedEval.tieneVencidosConStock && (
                    <div className="text-[10px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>
                        Hay {fefoSelectedEval.stockVencidoDisponible} {selectedInsumo.unidad} vencido(s) que serán omitidos; se descontará solo stock vigente FEFO.
                      </span>
                    </div>
                  )}
                  {!fefoSelectedEval.estaBloqueadoPorVencimiento && !fefoSelectedEval.tieneVencidosConStock && fefoSelectedEval.tieneProximoAVencer && (
                    <div className="text-[10px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-semibold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>Lote FEFO próximo a vencer (&lt;= 30 días): se priorizará su consumo.</span>
                    </div>
                  )}
                </div>
              )}

              {!selectedInsumo && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2 relative">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Producto Comercial (Nombre):</label>
                    <input
                      type="text"
                      value={nombreInsumoManual}
                      onChange={(e) => {
                        setNombreInsumoManual(e.target.value);
                        setAutorizadoKiwi(undefined);
                        setEstadoAutorizacionKiwi(undefined);
                        setAutorizadoKiwiDetalle('');
                      }}
                      onFocus={() => {
                        if (sagSuggestions.length > 0) setShowSagDropdown(true);
                      }}
                      onBlur={() => setTimeout(() => setShowSagDropdown(false), 180)}
                      placeholder="Ej. Nordox 75 WG / Podastik Max / Permanganato de Potasio o N° SAG"
                      autoComplete="off"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium dark:text-stone-100"
                    />
                    <SagAutocompleteList
                      items={sagSuggestions}
                      visible={showSagDropdown}
                      isSearching={isSearchingSag}
                      onSelect={handleSelectSagSuggestion}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad:</label>
                    <select
                      value={unidadManual}
                      onChange={(e) => setUnidadManual(e.target.value)}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                    >
                      <option value="Litros">Litros</option>
                      <option value="Kg">Kg</option>
                      <option value="cc">cc</option>
                      <option value="ml">ml</option>
                      <option value="gramos">gramos</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Ingrediente Activo */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-bold text-stone-700 dark:text-stone-300">Ingrediente Activo:</label>
                  {!selectedInsumo && (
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
                      {nombreInsumoManual.trim().length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIngredienteManualOverride(false);
                            setCarenciaManualOverride(false);
                            void triggerIngredienteLookup();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 cursor-pointer"
                        >
                          <Wand2 className="w-2.5 h-2.5" />
                          Autodetectar
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  value={ingredienteActivo}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIngredienteManualOverride(val.trim() !== '');
                    setIngredienteActivo(val);
                    if (!selectedInsumo) {
                      setAutorizadoKiwi(undefined);
                      setEstadoAutorizacionKiwi(undefined);
                      setAutorizadoKiwiDetalle('');
                    }
                  }}
                  placeholder="Ej. Óxido Cuproso 75% / Ciprodinil + Fludioxonil"
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium dark:text-stone-100"
                  required
                />
                {(() => {
                  const nomRef = selectedInsumo?.nombreComercial || nombreInsumoManual.trim();
                  if (!nomRef && !ingredienteActivo.trim()) return null;
                  const kiwiInfo =
                    selectedInsumo && typeof selectedInsumo.autorizadoKiwi === 'boolean' && selectedInsumo.estadoAutorizacionKiwi
                      ? {
                          autorizadoKiwi: selectedInsumo.autorizadoKiwi,
                          estadoAutorizacionKiwi: selectedInsumo.estadoAutorizacionKiwi,
                          autorizadoKiwiDetalle: selectedInsumo.autorizadoKiwiDetalle || '',
                        }
                      : typeof autorizadoKiwi === 'boolean' && estadoAutorizacionKiwi
                      ? {
                          autorizadoKiwi,
                          estadoAutorizacionKiwi,
                          autorizadoKiwiDetalle,
                        }
                      : evaluateAutorizacionKiwiPorTexto(
                          nomRef,
                          ingredienteActivo,
                          selectedInsumo?.categoriaFito
                        );
                  const cls =
                    kiwiInfo.estadoAutorizacionKiwi === 'autorizado'
                      ? 'bg-lime-100 dark:bg-lime-950/60 text-lime-900 dark:text-lime-200 border-lime-300 dark:border-lime-700'
                      : kiwiInfo.estadoAutorizacionKiwi === 'exento'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                      : kiwiInfo.estadoAutorizacionKiwi === 'no_autorizado'
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700';
                  const lbl =
                    kiwiInfo.estadoAutorizacionKiwi === 'autorizado'
                      ? '🥝 Autorizado en Kiwi'
                      : kiwiInfo.estadoAutorizacionKiwi === 'exento'
                      ? '🥝 Apto en Kiwi (Exento)'
                      : kiwiInfo.estadoAutorizacionKiwi === 'no_autorizado'
                      ? '✕ Producto NO autorizado en Kiwi / Prohibido SAG'
                      : '⚠ Revisar etiqueta SAG para uso en Kiwi';
                  return (
                    <div className={`mt-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-2 ${cls}`}>
                      <span>{lbl}</span>
                      {kiwiInfo.autorizadoKiwiDetalle && (
                        <span className="text-[10px] font-medium opacity-85 truncate max-w-[58%]">
                          {kiwiInfo.autorizadoKiwiDetalle}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className={`grid grid-cols-2 ${esMetodoNebulizador ? 'sm:grid-cols-5' : 'sm:grid-cols-3'} gap-2`}>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Dosis por Ha:</label>
                  <NumericInput
                    step="any"
                    min="0"
                    value={dosisPorHa}
                    onChangeNumber={(val) => {
                      setUsarTotalDirecto(false);
                      setDosisPorHa(val);
                      setTotalInsumoManual(roundAgroDecimal(superficieBase * (Number(val) || 0), 4));
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono tabular-nums text-xs dark:text-stone-100"
                    required={!usarTotalDirecto}
                  />
                </div>
                <div>
                  <label className="block font-bold text-purple-900 dark:text-purple-300 mb-1">
                    Total Bodega ({unidadMostrada}):
                  </label>
                  <NumericInput
                    step="any"
                    min="0"
                    value={totalInsumoCalculado}
                    onChangeNumber={(val) => {
                      setUsarTotalDirecto(true);
                      setTotalInsumoManual(roundAgroDecimal(val, 4));
                    }}
                    className="w-full p-2 bg-purple-50/70 dark:bg-purple-950/40 border border-purple-400 dark:border-purple-600 rounded-lg font-black font-mono text-purple-950 dark:text-purple-100 tabular-nums text-xs"
                    required
                  />
                  {usarTotalDirecto && (
                    <span className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold block">
                      Cantidad exacta fija
                    </span>
                  )}
                </div>
                {esMetodoNebulizador && (
                  <>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Mojamiento (L/ha):</label>
                      <NumericInput
                        integer
                        min="0"
                        value={volumenCaldoLHa}
                        onChangeNumber={(val) => handleVolumenCaldoChange(val)}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono tabular-nums text-xs dark:text-stone-100"
                        placeholder="1000"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Total Agua Aplicada (L):</label>
                      <NumericInput
                        min="0"
                        step="1"
                        value={totalAguaAplicadaL}
                        onChangeNumber={(val) => setTotalAguaAplicadaL(val)}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-purple-300 dark:border-purple-700 rounded-lg font-bold font-mono text-purple-950 dark:text-purple-100 tabular-nums text-xs"
                        required
                      />
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                        Base {superficieBase} ha
                      </span>
                    </div>
                  </>
                )}
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block font-bold text-stone-700 dark:text-stone-300">Carencia SAG:</label>
                    {!selectedInsumo && carenciaAutoDetected && (
                      <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                        ✓ Ref.
                      </span>
                    )}
                  </div>
                  {selectedInsumo ? (
                    <div className="p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-amber-900 dark:text-amber-200">
                      {carenciaMostrada > 0 ? `${carenciaMostrada} días LMR` : 'Sin carencia'}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <NumericInput
                        integer
                        min="0"
                        value={carenciaManualDias}
                        onChangeNumber={(val) => {
                          setCarenciaManualOverride(true);
                          setCarenciaAutoDetected(false);
                          setCarenciaManualDias(val);
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold font-mono text-amber-900 dark:text-amber-200 tabular-nums text-xs"
                        placeholder="0"
                      />
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 font-semibold shrink-0">d</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Objetivo Fitopatológico / Plaga:</label>
                <input
                  type="text"
                  value={objetivoPlaga}
                  onChange={(e) => setObjetivoPlaga(e.target.value)}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  placeholder="Ej. Control preventivo de Botrytis cinerea"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Maquinaria / Pulverizador:</label>
                  <div className="flex flex-wrap gap-1 mb-1">
                    {['Nebulizador / Turbo Pulverizador', 'Bomba de Espalda', 'Otro Equipo'].map((preset) => {
                      const isSel =
                        preset === 'Otro Equipo'
                          ? !esMetodoNebulizador && !metodoAplicacion.toLowerCase().includes('bomba') && !metodoAplicacion.toLowerCase().includes('espalda')
                          : preset === 'Bomba de Espalda'
                          ? metodoAplicacion.toLowerCase().includes('bomba') || metodoAplicacion.toLowerCase().includes('espalda')
                          : esMetodoNebulizador;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setMetodoAplicacion(preset);
                            if (esMetodoAplicacionNebulizador(preset)) {
                              const nextCaldo = volumenCaldoLHa > 0 ? volumenCaldoLHa : 1000;
                              setVolumenCaldoLHa(nextCaldo);
                              setTotalAguaAplicadaL(Number((superficieBase * nextCaldo).toFixed(0)));
                            } else {
                              setVolumenCaldoLHa(0);
                              setTotalAguaAplicadaL(0);
                            }
                          }}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                            isSel
                              ? 'bg-emerald-800 text-white border-emerald-800'
                              : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          {preset === 'Bomba de Espalda'
                            ? 'Bomba de Espalda'
                            : preset === 'Otro Equipo'
                            ? 'Otro Equipo'
                            : 'Nebulizador'}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={metodoAplicacion}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setMetodoAplicacion(nextVal);
                      if (!esMetodoAplicacionNebulizador(nextVal)) {
                        setVolumenCaldoLHa(0);
                        setTotalAguaAplicadaL(0);
                      } else if (volumenCaldoLHa <= 0) {
                        setVolumenCaldoLHa(1000);
                        setTotalAguaAplicadaL(Number((superficieBase * 1000).toFixed(0)));
                      }
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Aplicador Responsable:</label>
                  <select
                    value={aplicadorSelect}
                    onChange={(e) => setAplicadorSelect(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-semibold dark:text-stone-100"
                  >
                    {usuarios.map((u) => (
                      <option key={u.id} value={u.nombre}>
                        {u.nombre} {u.carnetSAGVigente ? '(SAG Vigente)' : ''}
                      </option>
                    ))}
                    <option value="__manual__">Otro aplicador (escribir nombre)</option>
                  </select>
                  {aplicadorSelect === '__manual__' && (
                    <input
                      type="text"
                      value={aplicadorManual}
                      onChange={(e) => setAplicadorManual(e.target.value)}
                      placeholder="Nombre completo del aplicador"
                      className="w-full mt-1.5 p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                      required
                    />
                  )}
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Tractor / Equipo:</label>
                  <input
                    type="text"
                    value={tractoristaMaquinaria}
                    onChange={(e) => setTractoristaMaquinaria(e.target.value)}
                    placeholder="Ej. Tractor + Nebulizador"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Campos específicos para FERTILIZACIÓN (AL VOLEO / LOCALIZADA / FOLIAR) */}
          {tipoLabor === 'fertilizacion' && (
            <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-3">
              <div className="font-bold text-emerald-950 dark:text-emerald-100 text-xs flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Fertilización al Voleo / Suelo (Método, Dosis/ha, Dosis/planta & Composición Química)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Método de Fertilización:</label>
                  <select
                    value={metodoAplicacion}
                    onChange={(e) => setMetodoAplicacion(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                  >
                    <option value="Al Voleo Manual">Al Voleo Manual</option>
                    <option value="Al Voleo con Trompo / Abonadora">Al Voleo con Trompo / Abonadora</option>
                    <option value="Localizada en Banda / Taza">Localizada en Banda / Taza</option>
                    <option value="Foliar">Foliar</option>
                    <option value="Fertirriego">Fertirriego</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Producto Comercial (Bodega o Manual):</label>
                  <select
                    value={insumoId}
                    onChange={(e) => handleInsumoChange(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  >
                    {productosSelectorList.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nombreComercial} {i.composicionFertilizante ? `(${i.composicionFertilizante})` : ''} · Stock: {i.stockActual} {i.unidad}
                      </option>
                    ))}
                    <option value="">Ingresar producto comercial manualmente</option>
                  </select>
                </div>
              </div>

              {selectedInsumo && fefoSelectedEval && (
                <div className="space-y-1.5">
                  {fefoSelectedEval.lotePrincipalFefo && !fefoSelectedEval.estaBloqueadoPorVencimiento && (
                    <div className="text-[10px] px-2.5 py-1.5 rounded-lg bg-emerald-100/60 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100 font-mono flex flex-wrap items-center justify-between gap-1.5">
                      <span>
                        <strong>Despacho FEFO:</strong>{' '}
                        {fefoSelectedEval.planDeduccion.length > 0
                          ? formatResumenLotesConsumidos(fefoSelectedEval.planDeduccion)
                          : fefoSelectedEval.lotePrincipalFefo.codigoLote}
                      </span>
                      <span className="font-bold">
                        Vigente: {fefoSelectedEval.stockValidoDisponible} {selectedInsumo.unidad}
                      </span>
                    </div>
                  )}
                  {fefoSelectedEval.estaBloqueadoPorVencimiento && (
                    <div className="text-[11px] px-2.5 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-100 font-bold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{fefoSelectedEval.motivoBloqueo}</span>
                    </div>
                  )}
                </div>
              )}

              {!selectedInsumo && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre del Producto Comercial:</label>
                    <input
                      type="text"
                      value={nombreInsumoManual}
                      onChange={(e) => setNombreInsumoManual(e.target.value)}
                      placeholder="Ej. Urea Granulada 46% / Nitrato de Amonio / Basacote"
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium dark:text-stone-100"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad:</label>
                    <select
                      value={unidadManual}
                      onChange={(e) => setUnidadManual(e.target.value)}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                    >
                      <option value="Kg">Kg</option>
                      <option value="Litros">Litros</option>
                      <option value="gramos">gramos</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-bold text-stone-700 dark:text-stone-300">Composición Química (N-P-K / Nutrientes):</label>
                  {!selectedInsumo && (
                    <div className="flex items-center gap-1.5">
                      {isLookingUpIngrediente && (
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 animate-pulse">
                          Buscando...
                        </span>
                      )}
                      {!isLookingUpIngrediente && autoIngredienteSource && (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          ✓ Autocompletado
                        </span>
                      )}
                      {nombreInsumoManual.trim().length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIngredienteManualOverride(false);
                            void triggerIngredienteLookup();
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold hover:bg-emerald-200 cursor-pointer"
                        >
                          <Wand2 className="w-2.5 h-2.5" />
                          Autodetectar
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  value={composicionQuimica}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIngredienteManualOverride(val.trim() !== '');
                    setComposicionQuimica(val);
                  }}
                  placeholder="Ej. 46-0-0 (46% N) o N 15.5% - CaO 26% - B 0.3%"
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-mono dark:text-stone-100"
                  required
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Dosis / Ha ({unidadMostrada}/ha):
                  </label>
                  <NumericInput
                    step="any"
                    min="0"
                    value={dosisPorHa}
                    onChangeNumber={(val) => {
                      setUsarTotalDirecto(false);
                      setDosisPorHa(val);
                      setTotalInsumoManual(roundAgroDecimal(superficieBase * (Number(val) || 0), 4));
                      setDosisPorPlanta(convertHaToPlanta(val, plantasPorHaRef, unidadDosisPlanta));
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-emerald-300 dark:border-emerald-700 rounded-lg font-bold font-mono tabular-nums text-xs dark:text-stone-100"
                    required={!usarTotalDirecto}
                  />
                </div>

                <div>
                  <label className="block font-bold text-purple-900 dark:text-purple-300 mb-1">
                    Total Bodega ({unidadMostrada}):
                  </label>
                  <NumericInput
                    step="any"
                    min="0"
                    value={totalInsumoCalculado}
                    onChangeNumber={(val) => {
                      setUsarTotalDirecto(true);
                      setTotalInsumoManual(roundAgroDecimal(val, 4));
                    }}
                    className="w-full p-2 bg-purple-50/70 dark:bg-purple-950/40 border border-purple-400 dark:border-purple-600 rounded-lg font-black font-mono text-purple-950 dark:text-purple-100 tabular-nums text-xs"
                    required
                  />
                  {usarTotalDirecto && (
                    <span className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold block">
                      Cantidad exacta fija
                    </span>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Dosis por Planta:</label>
                  <NumericInput
                    step="any"
                    min="0"
                    value={dosisPorPlanta}
                    onChangeNumber={(val) => {
                      setUsarTotalDirecto(false);
                      setDosisPorPlanta(val);
                      const haVal = convertPlantaToHa(val, plantasPorHaRef, unidadDosisPlanta);
                      setDosisPorHa(haVal);
                      setTotalInsumoManual(roundAgroDecimal(superficieBase * haVal, 4));
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-emerald-300 dark:border-emerald-700 rounded-lg font-bold font-mono tabular-nums text-xs dark:text-stone-100"
                    required={!usarTotalDirecto}
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Unidad / Planta:</label>
                  <select
                    value={unidadDosisPlanta}
                    onChange={(e) => {
                      const nextUnit = e.target.value;
                      setUnidadDosisPlanta(nextUnit);
                      setDosisPorPlanta(convertHaToPlanta(dosisPorHa, plantasPorHaRef, nextUnit));
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium dark:text-stone-100"
                  >
                    <option value="g/planta">g / planta</option>
                    <option value="kg/planta">kg / planta</option>
                    <option value="ml/planta">ml / planta</option>
                    <option value="L/planta">L / planta</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Plantas / Ha Ref.:</label>
                  <NumericInput
                    integer
                    min="1"
                    step="1"
                    value={plantasPorHaRef}
                    emptyFallback={555}
                    onChangeNumber={(pHa) => {
                      setPlantasPorHaRef(pHa);
                      setDosisPorPlanta(convertHaToPlanta(dosisPorHa, pHa, unidadDosisPlanta));
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono tabular-nums text-xs dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Aplicador / Operador:</label>
                  <select
                    value={aplicadorSelect}
                    onChange={(e) => setAplicadorSelect(e.target.value)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-semibold dark:text-stone-100"
                  >
                    {usuarios.map((u) => (
                      <option key={u.id} value={u.nombre}>
                        {u.nombre} ({u.cargo})
                      </option>
                    ))}
                    <option value="__manual__">Otro aplicador (escribir nombre)</option>
                  </select>
                  {aplicadorSelect === '__manual__' && (
                    <input
                      type="text"
                      value={aplicadorManual}
                      onChange={(e) => setAplicadorManual(e.target.value)}
                      placeholder="Nombre del aplicador"
                      className="w-full mt-1.5 p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Objetivo Nutricional / Equipo:</label>
                  <input
                    type="text"
                    value={objetivoPlaga}
                    onChange={(e) => setObjetivoPlaga(e.target.value)}
                    placeholder="Ej. Corrección de N y K en brotación"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Campos condicionales para Riego */}
          {tipoLabor === 'riego' && (
            <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 rounded-xl space-y-3">
              <div className="font-bold text-blue-950 dark:text-blue-100 text-xs flex items-center gap-1.5">
                <Droplet className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                Parámetros de Riego y Registro en Pozo Profundo
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Volumen Extraído (m³):</label>
                  <NumericInput
                    min="0"
                    value={volumenM3}
                    onChangeNumber={(val) => setVolumenM3(val)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-blue-900 dark:text-blue-200 font-mono text-sm"
                    required
                  />
                  <span className="text-[10px] text-stone-400">{(volumenM3 * 1000).toLocaleString('es-CL')} Litros</span>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Duración Bombeo (Horas):</label>
                  <NumericInput
                    min="0"
                    step="0.5"
                    value={duracionRiegoHoras}
                    onChangeNumber={(val) => setDuracionRiegoHoras(val)}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {/* Descripción y Observaciones */}
          <div>
            <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Descripción Detallada de la Labor:</label>
            <textarea
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              rows={2}
              className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
              placeholder="Detalle de la labor realizada en campo..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Registrado Por (Responsable):</label>
              <input
                type="text"
                value={registradoPor}
                onChange={(e) => setRegistradoPor(e.target.value)}
                className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium dark:text-stone-100"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones Adicionales:</label>
              <input
                type="text"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
              />
            </div>
          </div>

          {/* Campos de referencia para Monitoreo si aplica */}
          {tipoLabor === 'monitoreo' && (
            <div className="p-3 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/80 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Plaga / Enfermedad / Hallazgo:</label>
                <input
                  type="text"
                  value={objetivoPlaga}
                  onChange={(e) => setObjetivoPlaga(e.target.value)}
                  placeholder="Ej. Psa, Botrytis, Chanchito blanco..."
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Hilera / Sector / Planta (opcional):</label>
                <input
                  type="text"
                  value={hileraSector}
                  onChange={(e) => setHileraSector(e.target.value)}
                  placeholder="Ej. Hilera 12 · Borde norte"
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                />
              </div>
            </div>
          )}

          {/* Evidencia fotográfica desde celular */}
          <div className="p-3 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>Evidencia Fotográfica desde el Celular ({fotosEvidenciaDataUrls.length}/4):</span>
              </label>
              {fotosEvidenciaDataUrls.length < 4 && (
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Sacar / Adjuntar Foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            {fotosEvidenciaDataUrls.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {fotosEvidenciaDataUrls.map((src, idx) => (
                  <div key={`modal-foto-${idx}`} className="relative group rounded-lg overflow-hidden border border-stone-300 dark:border-stone-700">
                    <img
                      src={src}
                      alt={`Evidencia ${idx + 1}`}
                      className="h-16 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFotosEvidenciaDataUrls((prev) => prev.filter((_, i) => i !== idx))
                      }
                      title="Quitar foto"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-rose-700 text-white text-[10px] font-bold flex items-center justify-center cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
            {photoError && <p className="text-rose-600 text-[10px]">{photoError}</p>}
          </div>

          {/* Footer modal */}
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-700 dark:text-stone-300 font-bold hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Guardar en Cuaderno Oficial</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
