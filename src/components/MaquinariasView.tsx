import React, { useState } from 'react';
import {
  MaquinariaEquipo,
  ModalidadMantencionMaquinaria,
  RegistroMantencionMaquinaria,
  ExplotacionAgricola,
} from '../types/campo';
import { exportMaquinariaPDF } from '../utils/pdfExport';
import {
  Tractor,
  Plus,
  Wrench,
  Clock,
  Edit3,
  Trash2,
  Calendar,
  User,
  History,
  Search,
  Camera,
  X,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageCompress';

function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMonthsIso(isoDate: string, months: number): string {
  const match = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  const origDay = base.getDate();
  const target = new Date(base.getFullYear(), base.getMonth() + Math.max(1, months), 1);
  const lastDayOfTargetMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(origDay, lastDayOfTargetMonth));
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysFromToday(isoDate?: string): number | null {
  if (!isoDate) return null;
  const match = String(isoDate).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function getEffectiveModalidad(m: Partial<MaquinariaEquipo>): ModalidadMantencionMaquinaria {
  if (m.modalidadMantencion) return m.modalidadMantencion;
  if (m.tieneHorometro === false) return 'calendario';
  return 'horometro';
}

function getPatenteDisplay(m: MaquinariaEquipo): string {
  const raw = (m.patenteOSerie || '').trim();
  const sinPat = m.sinPatente === true || !raw || /^s\/n$/i.test(raw) || /^sin patente$/i.test(raw);
  if (sinPat) {
    if (raw && !/^s\/n$/i.test(raw) && !/^sin patente$/i.test(raw)) {
      return `Sin patente (Serie: ${raw})`;
    }
    return 'Sin patente';
  }
  return raw;
}

interface MaquinariasViewProps {
  maquinarias: MaquinariaEquipo[];
  registrosMantencion: RegistroMantencionMaquinaria[];
  onAddMaquinaria: (maquinaria: MaquinariaEquipo) => void;
  onUpdateMaquinaria: (maquinaria: MaquinariaEquipo) => void;
  onDeleteMaquinaria: (id: string) => void;
  onAddMantencion: (mantencion: RegistroMantencionMaquinaria, nuevoHorometro?: number) => void;
  onDeleteMantencion: (id: string) => void;
  explotacion?: ExplotacionAgricola;
  canEdit?: boolean;
}

export const MaquinariasView: React.FC<MaquinariasViewProps> = ({
  maquinarias,
  registrosMantencion,
  onAddMaquinaria,
  onUpdateMaquinaria,
  onDeleteMaquinaria,
  onAddMantencion,
  onDeleteMantencion,
  explotacion,
  canEdit = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [tipoFilter, setTipoFilter] = useState<string>('todos');
  const [selectedMaquinaria, setSelectedMaquinaria] = useState<MaquinariaEquipo | null>(null);
  
  // Modales
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isHorometroModalOpen, setIsHorometroModalOpen] = useState(false);
  const [isMantencionModalOpen, setIsMantencionModalOpen] = useState(false);
  const [maquinariaToDelete, setMaquinariaToDelete] = useState<MaquinariaEquipo | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Formulario de Maquinaria (Crear / Editar)
  const [maquinariaForm, setMaquinariaForm] = useState<Partial<MaquinariaEquipo>>({
    codigoInterno: 'EQ-0' + (maquinarias.length + 1),
    nombre: '',
    tipo: 'tractor',
    marcaModelo: '',
    patenteOSerie: '',
    sinPatente: false,
    anio: new Date().getFullYear(),
    tieneHorometro: true,
    horometroActual: 0,
    horometroUltimaMantencion: 0,
    frecuenciaMantencionHoras: 250,
    modalidadMantencion: 'horometro',
    frecuenciaMantencionMeses: 12,
    estado: 'operativo',
    operadorAsignado: '',
    fechaUltimaMantencion: todayIsoLocal(),
    fechaProximaMantencion: '',
    observaciones: ''
  });

  // Formulario rápido para actualizar horómetro
  const [nuevoHorometroValor, setNuevoHorometroValor] = useState<number>(0);

  // Formulario de Mantención
  const [mantencionForm, setMantencionForm] = useState({
    fecha: todayIsoLocal(),
    horometro: 0,
    tipoMantencion: '',
    tallerOMecanico: '',
    costoCLP: 0,
    repuestosUtilizados: '',
    observaciones: '',
    fotoEvidenciaDataUrl: ''
  });

  // Filtrado
  const filteredMaquinarias = maquinarias.filter((m) => {
    const q = searchTerm.toLowerCase();
    const matchSearch =
      !q ||
      m.nombre.toLowerCase().includes(q) ||
      m.codigoInterno.toLowerCase().includes(q) ||
      m.marcaModelo.toLowerCase().includes(q) ||
      getPatenteDisplay(m).toLowerCase().includes(q) ||
      m.operadorAsignado.toLowerCase().includes(q);
    const matchTipo =
      tipoFilter === 'todos' ||
      (tipoFilter === 'motobomba'
        ? m.tipo === 'motobomba' || m.tipo === 'generador'
        : tipoFilter === 'implementos'
        ? ['coloso', 'desbrozadora', 'bomba_espalda', 'otro'].includes(m.tipo)
        : tipoFilter === 'pulverizador'
        ? m.tipo === 'pulverizador' || m.tipo === 'atomizador'
        : m.tipo === tipoFilter);
    return matchSearch && matchTipo;
  });

  // Estadísticas
  const totalEquipos = maquinarias.length;
  const operativos = maquinarias.filter((m) => m.estado === 'operativo').length;
  const enMantencion = maquinarias.filter((m) => {
    if (m.estado === 'mantencion_proxima' || m.estado === 'en_taller') return true;
    const mod = getEffectiveModalidad(m);
    if (mod === 'calendario') {
      const d = diffDaysFromToday(m.fechaProximaMantencion);
      return d !== null && d <= 30;
    }
    if (mod === 'horometro' && m.tieneHorometro !== false && (m.frecuenciaMantencionHoras || 0) > 0) {
      const rest = (m.horometroUltimaMantencion || 0) + m.frecuenciaMantencionHoras - (m.horometroActual || 0);
      return rest <= 25;
    }
    return false;
  }).length;

  // Apertura de modal de edición
  const handleOpenEdit = (m: MaquinariaEquipo) => {
    setSelectedMaquinaria(m);
    const mod = getEffectiveModalidad(m);
    const rawPat = (m.patenteOSerie || '').trim();
    const isSinPat =
      m.sinPatente === true || !rawPat || /^s\/n$/i.test(rawPat) || /^sin patente$/i.test(rawPat);
    setMaquinariaForm({
      ...m,
      sinPatente: isSinPat,
      patenteOSerie: isSinPat && (/^sin patente$/i.test(rawPat) || /^s\/n$/i.test(rawPat)) ? '' : rawPat,
      tieneHorometro: m.tieneHorometro !== false,
      modalidadMantencion: mod,
      frecuenciaMantencionMeses: m.frecuenciaMantencionMeses || 12,
      frecuenciaMantencionHoras:
        mod === 'horometro' ? m.frecuenciaMantencionHoras || 250 : m.frecuenciaMantencionHoras || 0,
    });
    setIsEditModalOpen(true);
  };

  // Apertura de modal horómetro
  const handleOpenHorometro = (m: MaquinariaEquipo) => {
    setSelectedMaquinaria(m);
    setNuevoHorometroValor(m.horometroActual);
    setIsHorometroModalOpen(true);
  };

  // Apertura de modal mantención
  const handleOpenMantencion = (m: MaquinariaEquipo) => {
    setSelectedMaquinaria(m);
    const mod = getEffectiveModalidad(m);
    const meses = m.frecuenciaMantencionMeses || 12;
    const suggestedTitle =
      mod === 'calendario'
        ? meses === 12
          ? 'Mantención preventiva anual'
          : `Mantención preventiva (cada ${meses} meses)`
        : mod === 'esporadica'
        ? 'Mantención / revisión general'
        : `Mantención preventiva ${m.frecuenciaMantencionHoras || 250} hrs`;
    setMantencionForm({
      fecha: todayIsoLocal(),
      horometro: m.tieneHorometro === false ? 0 : m.horometroActual,
      tipoMantencion: suggestedTitle,
      tallerOMecanico: '',
      costoCLP: 0,
      repuestosUtilizados: '',
      observaciones: '',
      fotoEvidenciaDataUrl: ''
    });
    setIsMantencionModalOpen(true);
  };

  const buildNormalizedMaquinaria = (baseId: string): MaquinariaEquipo => {
    const usaHorometro = maquinariaForm.tieneHorometro !== false;
    const modalidad: ModalidadMantencionMaquinaria =
      !usaHorometro && maquinariaForm.modalidadMantencion === 'horometro'
        ? 'calendario'
        : maquinariaForm.modalidadMantencion || (usaHorometro ? 'horometro' : 'calendario');
    const sinPat = Boolean(maquinariaForm.sinPatente);
    const rawPat = (maquinariaForm.patenteOSerie || '').trim();
    const patenteFinal = sinPat ? (rawPat || 'Sin patente') : (rawPat || 'Sin patente');
    const freqHoras =
      modalidad === 'horometro'
        ? Math.max(1, Number(maquinariaForm.frecuenciaMantencionHoras) || 250)
        : 0;
    const freqMeses =
      modalidad === 'calendario'
        ? Math.max(1, Number(maquinariaForm.frecuenciaMantencionMeses) || 12)
        : undefined;
    const fechaUlt = (maquinariaForm.fechaUltimaMantencion || '').trim() || todayIsoLocal();
    const fechaProx =
      modalidad === 'calendario'
        ? (maquinariaForm.fechaProximaMantencion || '').trim() ||
          addMonthsIso(fechaUlt, freqMeses || 12)
        : modalidad === 'esporadica'
        ? 'Según demanda'
        : `Al cumplir ${(Number(maquinariaForm.horometroUltimaMantencion) || 0) + freqHoras} hrs`;

    return {
      id: baseId,
      codigoInterno: (maquinariaForm.codigoInterno || '').trim() || `EQ-${Date.now()}`,
      nombre: (maquinariaForm.nombre || '').trim(),
      tipo: (maquinariaForm.tipo as MaquinariaEquipo['tipo']) || 'tractor',
      marcaModelo: (maquinariaForm.marcaModelo || '').trim(),
      patenteOSerie: patenteFinal,
      sinPatente: sinPat || (!rawPat || /^sin patente$/i.test(patenteFinal)),
      anio: Number(maquinariaForm.anio) || new Date().getFullYear(),
      tieneHorometro: usaHorometro,
      horometroActual: usaHorometro ? Number(maquinariaForm.horometroActual) || 0 : 0,
      horometroUltimaMantencion: usaHorometro ? Number(maquinariaForm.horometroUltimaMantencion) || 0 : 0,
      frecuenciaMantencionHoras: freqHoras,
      modalidadMantencion: modalidad,
      ...(freqMeses ? { frecuenciaMantencionMeses: freqMeses } : {}),
      estado: (maquinariaForm.estado as MaquinariaEquipo['estado']) || 'operativo',
      operadorAsignado: (maquinariaForm.operadorAsignado || '').trim() || 'Sin asignar',
      fechaUltimaMantencion: fechaUlt,
      fechaProximaMantencion: fechaProx,
      observaciones: (maquinariaForm.observaciones || '').trim()
    };
  };

  // Guardar nueva maquinaria
  const handleSaveNewMaquinaria = (e: React.FormEvent) => {
    e.preventDefault();
    if (!maquinariaForm.nombre || !maquinariaForm.codigoInterno) return;
    const nueva = buildNormalizedMaquinaria(`maq-${Date.now()}`);
    onAddMaquinaria(nueva);
    setIsNewModalOpen(false);
  };

  // Guardar edición de maquinaria
  const handleSaveEditMaquinaria = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMaquinaria || !maquinariaForm.nombre || !maquinariaForm.codigoInterno) return;
    const actualizada = buildNormalizedMaquinaria(selectedMaquinaria.id);
    onUpdateMaquinaria(actualizada);
    setIsEditModalOpen(false);
    setSelectedMaquinaria(null);
  };

  // Guardar nuevo horómetro
  const handleSaveHorometro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMaquinaria) return;

    const mod = getEffectiveModalidad(selectedMaquinaria);
    let nuevoEstado = selectedMaquinaria.estado;
    if (mod === 'horometro' && (selectedMaquinaria.frecuenciaMantencionHoras || 0) > 0) {
      const proximaMantencionHoras =
        selectedMaquinaria.horometroUltimaMantencion + selectedMaquinaria.frecuenciaMantencionHoras;
      const horasRestantes = proximaMantencionHoras - nuevoHorometroValor;
      if (horasRestantes <= 0 || (horasRestantes <= 30 && nuevoEstado === 'operativo')) {
        nuevoEstado = 'mantencion_proxima';
      }
    }

    const actualizada: MaquinariaEquipo = {
      ...selectedMaquinaria,
      horometroActual: nuevoHorometroValor,
      estado: nuevoEstado
    };

    onUpdateMaquinaria(actualizada);
    setIsHorometroModalOpen(false);
    setSelectedMaquinaria(null);
  };

  // Guardar registro de mantención
  const handleSaveMantencion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMaquinaria) return;

    const usaHorometro = selectedMaquinaria.tieneHorometro !== false;
    const mod = getEffectiveModalidad(selectedMaquinaria);
    const hVal = usaHorometro ? Number(mantencionForm.horometro) || 0 : 0;

    const nuevoRegistro: RegistroMantencionMaquinaria = {
      id: `mant-${Date.now()}`,
      maquinariaId: selectedMaquinaria.id,
      maquinariaNombre: `${selectedMaquinaria.codigoInterno} - ${selectedMaquinaria.nombre}`,
      fecha: mantencionForm.fecha,
      horometro: hVal,
      sinHorometro: !usaHorometro,
      tipoMantencion: mantencionForm.tipoMantencion.trim() || 'Mantención / Revisión',
      tallerOMecanico: mantencionForm.tallerOMecanico.trim() || 'Mantención interna',
      costoCLP: 0,
      repuestosUtilizados: mantencionForm.repuestosUtilizados,
      observaciones: mantencionForm.observaciones,
      fotoEvidenciaDataUrl: mantencionForm.fotoEvidenciaDataUrl || undefined
    };

    const nextFechaProx =
      mod === 'calendario'
        ? addMonthsIso(mantencionForm.fecha, selectedMaquinaria.frecuenciaMantencionMeses || 12)
        : mod === 'esporadica'
        ? 'Según demanda'
        : selectedMaquinaria.fechaProximaMantencion;

    const maquinariaActualizada: MaquinariaEquipo = {
      ...selectedMaquinaria,
      horometroActual: usaHorometro
        ? Math.max(selectedMaquinaria.horometroActual, hVal)
        : selectedMaquinaria.horometroActual,
      horometroUltimaMantencion: usaHorometro ? hVal : selectedMaquinaria.horometroUltimaMantencion,
      fechaUltimaMantencion: mantencionForm.fecha,
      fechaProximaMantencion: nextFechaProx,
      estado: 'operativo'
    };

    onAddMantencion(nuevoRegistro);
    onUpdateMaquinaria(maquinariaActualizada);
    setIsMantencionModalOpen(false);
    setSelectedMaquinaria(null);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px] font-bold uppercase tracking-wider mb-1">
            <Tractor className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            Parque de Maquinarias & Equipos de Campo
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
            Control de Maquinarias, Tractores & Nebulizadores
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Control flexible por horómetro, calendario anual/periódico o mantenciones a demanda (incluye equipos internos sin patente).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
          <button
            type="button"
            onClick={() => {
              const idsVisibles = new Set(filteredMaquinarias.map((m) => m.id));
              const mants = tipoFilter === 'todos' && !searchTerm
                ? registrosMantencion
                : registrosMantencion.filter((r) => idsVisibles.has(r.maquinariaId));
              const filtro = tipoFilter !== 'todos' || searchTerm ? `${tipoFilter}${searchTerm ? ` · "${searchTerm}"` : ''}` : undefined;
              exportMaquinariaPDF(filteredMaquinarias, mants, explotacion, filtro);
            }}
            className="px-3.5 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-amber-800 dark:text-amber-300" />
            <span>Exportar PDF ({filteredMaquinarias.length})</span>
          </button>

          {canEdit && (
            <button
              onClick={() => {
                const hoy = todayIsoLocal();
                setMaquinariaForm({
                  codigoInterno: 'EQ-0' + (maquinarias.length + 1),
                  nombre: '',
                  tipo: 'tractor',
                  marcaModelo: '',
                  patenteOSerie: '',
                  sinPatente: false,
                  anio: new Date().getFullYear(),
                  tieneHorometro: true,
                  horometroActual: 0,
                  horometroUltimaMantencion: 0,
                  frecuenciaMantencionHoras: 250,
                  modalidadMantencion: 'horometro',
                  frecuenciaMantencionMeses: 12,
                  estado: 'operativo',
                  operadorAsignado: '',
                  fechaUltimaMantencion: hoy,
                  fechaProximaMantencion: addMonthsIso(hoy, 12),
                  observaciones: ''
                });
                setIsNewModalOpen(true);
              }}
              className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Maquinaria</span>
            </button>
          )}
        </div>
      </div>

      {/* Tarjetas de Métricas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Total Equipos Activos</div>
          <div className="text-2xl font-black text-stone-900 dark:text-stone-100 mt-1">{totalEquipos}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Tractores, implementos y equipos</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Estado Operativo</div>
          <div className="text-2xl font-black text-emerald-800 dark:text-emerald-300 mt-1">{operativos} / {totalEquipos}</div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-0.5">Listos para labores del huerto</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Mantenciones Pendientes</div>
          <div className={`text-2xl font-black mt-1 ${enMantencion > 0 ? 'text-amber-800 dark:text-amber-300' : 'text-stone-700 dark:text-stone-300'}`}>
            {enMantencion}
          </div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Equipos con servicio próximo o vencido</div>
        </div>

        <div className="p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
          <div className="text-[10px] text-stone-400 font-bold uppercase">Bitácora de Mantenciones</div>
          <div className="text-2xl font-black text-blue-950 dark:text-blue-100 mt-1 font-mono tabular-nums">{registrosMantencion.length}</div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Servicios preventivos y correctivos</div>
        </div>
      </div>

      {/* Barra de Filtros y Búsqueda */}
      <div className="p-3 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por código, patente, modelo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600 dark:text-stone-100"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          <button
            onClick={() => setTipoFilter('todos')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tipoFilter === 'todos' ? 'bg-stone-900 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            Todos ({maquinarias.length})
          </button>
          <button
            onClick={() => setTipoFilter('tractor')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tipoFilter === 'tractor' ? 'bg-amber-800 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            Tractores
          </button>
          <button
            onClick={() => setTipoFilter('pulverizador')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tipoFilter === 'pulverizador' ? 'bg-blue-800 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            Pulverizadores / Nebulizadores
          </button>
          <button
            onClick={() => setTipoFilter('camioneta')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tipoFilter === 'camioneta' ? 'bg-purple-800 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            Camionetas
          </button>
          <button
            onClick={() => setTipoFilter('motobomba')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tipoFilter === 'motobomba' ? 'bg-cyan-800 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            Bombas & Motores
          </button>
          <button
            onClick={() => setTipoFilter('implementos')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tipoFilter === 'implementos' ? 'bg-emerald-800 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            Carros & Implementos
          </button>
        </div>
      </div>

      {/* Grid de Maquinarias */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredMaquinarias.map((m) => {
          const usaHorometro = m.tieneHorometro !== false;
          const modalidad = getEffectiveModalidad(m);
          const freqHrs = m.frecuenciaMantencionHoras || 250;
          const proximaMantencionHoras = m.horometroUltimaMantencion + freqHrs;
          const horasRestantes = proximaMantencionHoras - m.horometroActual;
          const porcentajeUsoHoras =
            freqHrs > 0
              ? Math.min(100, Math.max(0, ((m.horometroActual - m.horometroUltimaMantencion) / freqHrs) * 100))
              : 0;

          const diasCal = modalidad === 'calendario' ? diffDaysFromToday(m.fechaProximaMantencion) : null;
          const mesesCal = m.frecuenciaMantencionMeses || 12;
          const totalDiasPeriodo = Math.max(30, mesesCal * 30);
          const porcentajeCal =
            diasCal !== null
              ? Math.min(100, Math.max(0, ((totalDiasPeriodo - diasCal) / totalDiasPeriodo) * 100))
              : 0;

          const necesitaAtencion =
            m.estado === 'mantencion_proxima' ||
            m.estado === 'en_taller' ||
            (modalidad === 'horometro' && usaHorometro && freqHrs > 0 && horasRestantes <= 25) ||
            (modalidad === 'calendario' && diasCal !== null && diasCal <= 30);

          const patenteLabel = getPatenteDisplay(m);

          return (
            <div
              key={m.id}
              className={`bg-white dark:bg-stone-900 rounded-2xl border p-4.5 shadow-2xs flex flex-col justify-between transition-all hover:border-stone-400 dark:hover:border-stone-600 ${
                necesitaAtencion ? 'border-amber-300 dark:border-amber-700 ring-1 ring-amber-200 dark:ring-amber-800/60' : 'border-stone-200 dark:border-stone-800'
              }`}
            >
              <div>
                {/* Header de la tarjeta */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-800">
                        {m.codigoInterno}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        m.estado === 'operativo' 
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/80' 
                          : m.estado === 'mantencion_proxima'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/80'
                          : 'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800/80'
                      }`}>
                        {m.estado === 'operativo' ? 'Operativo' : m.estado === 'mantencion_proxima' ? 'Mantención Próxima' : m.estado.replace('_', ' ')}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 mt-2">{m.nombre}</h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {m.marcaModelo ? `${m.marcaModelo} · ` : ''}
                      {m.anio} ·{' '}
                      <strong className="font-mono text-stone-700 dark:text-stone-300">
                        {patenteLabel}
                      </strong>
                    </p>
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleOpenEdit(m)}
                        className="px-2.5 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Editar ficha maquinaria"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        onClick={() => setMaquinariaToDelete(m)}
                        className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-400 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Eliminar maquinaria"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Horómetro y Progreso de Mantención */}
                <div className="mt-4 p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-100 dark:border-stone-800">
                  {usaHorometro ? (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-500 dark:text-stone-400 font-medium flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-stone-400" />
                        Horómetro Actual:
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-black font-mono text-stone-900 dark:text-stone-100">{m.horometroActual} hrs</span>
                        {canEdit && (
                          <button
                            onClick={() => handleOpenHorometro(m)}
                            className="px-2 py-0.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded text-[11px] font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                            title="Actualizar horómetro"
                          >
                            Ajustar
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-500 dark:text-stone-400 font-medium flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-stone-400" />
                        Control del Equipo:
                      </span>
                      <span className="px-2 py-0.5 rounded bg-stone-200/70 dark:bg-stone-700/70 text-[10px] font-bold text-stone-700 dark:text-stone-200">
                        Sin horómetro
                      </span>
                    </div>
                  )}

                  {modalidad === 'horometro' && usaHorometro && freqHrs > 0 && (
                    <div className="mt-2.5">
                      <div className="flex justify-between text-[10px] text-stone-500 dark:text-stone-400 font-medium mb-1">
                        <span>Últ. Mantención: {m.horometroUltimaMantencion}h</span>
                        <span>
                          Próxima: {proximaMantencionHoras}h (
                          {horasRestantes > 0
                            ? `quedan ${horasRestantes}h`
                            : `¡VENCIDA por ${Math.abs(horasRestantes)}h!`}
                          )
                        </span>
                      </div>
                      <div className="w-full bg-stone-200 dark:bg-stone-700 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            horasRestantes <= 0
                              ? 'bg-rose-600'
                              : horasRestantes <= 25
                              ? 'bg-amber-600'
                              : 'bg-emerald-600'
                          }`}
                          style={{ width: `${porcentajeUsoHoras}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {modalidad === 'calendario' && (
                    <div className="mt-2.5">
                      <div className="flex justify-between text-[10px] text-stone-500 dark:text-stone-400 font-medium mb-1 gap-2">
                        <span>
                          {mesesCal === 12 ? 'Mantención anual' : `Cada ${mesesCal} meses`}
                        </span>
                        <span className="text-right">
                          Próxima: {m.fechaProximaMantencion || 'Por definir'}
                          {diasCal !== null && (
                            <>
                              {' '}
                              ({diasCal > 0
                                ? `en ${diasCal}d`
                                : diasCal === 0
                                ? '¡Hoy!'
                                : `¡Vencida ${Math.abs(diasCal)}d!`})
                            </>
                          )}
                        </span>
                      </div>
                      <div className="w-full bg-stone-200 dark:bg-stone-700 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            diasCal !== null && diasCal < 0
                              ? 'bg-rose-600'
                              : diasCal !== null && diasCal <= 30
                              ? 'bg-amber-600'
                              : 'bg-emerald-600'
                          }`}
                          style={{ width: `${porcentajeCal}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {modalidad === 'esporadica' && (
                    <div className="mt-2 text-[11px] text-stone-600 dark:text-stone-300 flex items-center justify-between">
                      <span>Plan de mantención:</span>
                      <span className="font-semibold text-stone-700 dark:text-stone-200">
                        Según demanda (sin plazo fijo)
                      </span>
                    </div>
                  )}
                </div>

                {/* Detalles de Operación */}
                <div className="mt-3 space-y-1.5 text-xs text-stone-600 dark:text-stone-400">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-stone-400 text-[11px]">
                      <User className="w-3 h-3" /> Operador habitual:
                    </span>
                    <span className="font-medium text-stone-900 dark:text-stone-100">{m.operadorAsignado || 'Sin asignar'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-stone-400 text-[11px]">
                      <Calendar className="w-3 h-3" /> Último Servicio:
                    </span>
                    <span className="font-mono text-[11px] text-stone-700 dark:text-stone-300">{m.fechaUltimaMantencion || 'Sin registros'}</span>
                  </div>
                  {m.observaciones && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 italic mt-1 bg-stone-50/70 dark:bg-stone-800/70 p-1.5 rounded-lg border border-stone-100 dark:border-stone-800">
                      "{m.observaciones}"
                    </p>
                  )}
                </div>
              </div>

              {/* Botón de Mantención */}
              {canEdit && (
                <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleOpenMantencion(m)}
                    className="w-full py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                  >
                    <Wrench className="w-3.5 h-3.5 text-amber-400" />
                    <span>Registrar Servicio / Mantención</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Historial de Mantenciones */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-2xs">
        <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <h2 className="font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-800 dark:text-emerald-300" />
            Bitácora Oficial de Mantenciones & Reparaciones
          </h2>
          <span className="text-xs text-stone-500 dark:text-stone-400 font-medium">{registrosMantencion.length} registros</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 font-bold uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Maquinaria / Equipo</th>
                <th className="px-4 py-3">Horómetro</th>
                <th className="px-4 py-3">Labor / Tipo Mantención</th>
                <th className="px-4 py-3">Mecánico / Taller</th>
                <th className="px-4 py-3">Repuestos / Insumos</th>
                <th className="px-4 py-3">Foto</th>
                {canEdit && <th className="px-4 py-3 text-right">Acción</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
              {registrosMantencion.map((reg) => (
                <tr key={reg.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/70 transition-colors">
                  <td className="px-4 py-3 font-mono font-medium whitespace-nowrap">{reg.fecha}</td>
                  <td className="px-4 py-3 font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">{reg.maquinariaNombre}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-blue-950 dark:text-blue-100">
                    {reg.sinHorometro ? 'Por fecha' : `${reg.horometro} hrs`}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-stone-900 dark:text-stone-100">{reg.tipoMantencion}</span>
                    {reg.observaciones && <p className="text-[10px] text-stone-400 mt-0.5">{reg.observaciones}</p>}
                  </td>
                  <td className="px-4 py-3 text-stone-600 dark:text-stone-400">{reg.tallerOMecanico}</td>
                  <td className="px-4 py-3 text-stone-500 dark:text-stone-400 text-[11px] max-w-xs truncate">{reg.repuestosUtilizados}</td>
                  <td className="px-4 py-3">
                    {reg.fotoEvidenciaDataUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(reg.fotoEvidenciaDataUrl!)}
                        className="px-2 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3 h-3 text-amber-800 dark:text-amber-300" /> Ver
                      </button>
                    ) : (
                      <span className="text-stone-300 text-[10px]">—</span>
                    )}
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => onDeleteMantencion(reg.id)}
                        className="p-1 text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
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
      </div>

      {/* MODAL: Nueva / Editar Maquinaria */}
      {(isNewModalOpen || (isEditModalOpen && selectedMaquinaria)) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[92vh] flex flex-col">
            <div className={`${isEditModalOpen ? 'bg-stone-900' : 'bg-emerald-950'} text-white p-4 flex items-center justify-between shrink-0`}>
              <h3 className="font-bold text-sm flex items-center gap-2">
                {isEditModalOpen ? (
                  <Edit3 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Tractor className="w-4 h-4 text-emerald-400" />
                )}
                {isEditModalOpen && selectedMaquinaria
                  ? `Editar Ficha: ${selectedMaquinaria.codigoInterno}`
                  : 'Registrar Nueva Maquinaria o Equipo'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsNewModalOpen(false);
                  setIsEditModalOpen(false);
                }}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={isEditModalOpen ? handleSaveEditMaquinaria : handleSaveNewMaquinaria}
              className="p-5 space-y-3 text-xs overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Código Interno:</label>
                  <input
                    type="text"
                    value={maquinariaForm.codigoInterno || ''}
                    onChange={(e) => setMaquinariaForm({ ...maquinariaForm, codigoInterno: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                    placeholder="EQ-01"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Tipo de Equipo:</label>
                  <select
                    value={maquinariaForm.tipo || 'tractor'}
                    onChange={(e) => {
                      const nextTipo = e.target.value as MaquinariaEquipo['tipo'];
                      const sueleNoTenerPatente = ['coloso', 'desbrozadora', 'bomba_espalda', 'motobomba', 'generador', 'pulverizador', 'atomizador'].includes(nextTipo);
                      const sueleNoTenerHorometro = ['coloso', 'bomba_espalda', 'desbrozadora'].includes(nextTipo);
                      setMaquinariaForm((prev) => ({
                        ...prev,
                        tipo: nextTipo,
                        ...(isNewModalOpen
                          ? {
                              sinPatente: sueleNoTenerPatente,
                              tieneHorometro: !sueleNoTenerHorometro,
                              modalidadMantencion: sueleNoTenerHorometro ? 'calendario' : prev.modalidadMantencion,
                            }
                          : {}),
                      }));
                    }}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  >
                    <option value="tractor">Tractor Agrícola</option>
                    <option value="pulverizador">Pulverizador / Turbo-Atomizador</option>
                    <option value="atomizador">Nebulizador Neumático</option>
                    <option value="bomba_espalda">Bomba de Espalda Motorizada</option>
                    <option value="camioneta">Camioneta de Operaciones</option>
                    <option value="coloso">Carro / Coloso Cosecha</option>
                    <option value="desbrozadora">Desbrozadora / Trituradora</option>
                    <option value="generador">Generador Eléctrico</option>
                    <option value="motobomba">Motobomba / Bomba Riego</option>
                    <option value="otro">Otro Equipo / Implemento</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nombre Descriptivo:</label>
                <input
                  type="text"
                  value={maquinariaForm.nombre || ''}
                  onChange={(e) => setMaquinariaForm({ ...maquinariaForm, nombre: e.target.value })}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  placeholder="ej. Tractor frutero, Coloso cosechero, Trituradora..."
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Marca y Modelo:</label>
                  <input
                    type="text"
                    value={maquinariaForm.marcaModelo || ''}
                    onChange={(e) => setMaquinariaForm({ ...maquinariaForm, marcaModelo: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    placeholder="Opcional"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    {maquinariaForm.sinPatente ? 'N° Serie / Chasis (opc.):' : 'Patente / N° Serie:'}
                  </label>
                  <input
                    type="text"
                    value={maquinariaForm.patenteOSerie || ''}
                    onChange={(e) => setMaquinariaForm({ ...maquinariaForm, patenteOSerie: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                    placeholder={maquinariaForm.sinPatente ? 'Opcional (Sin patente)' : 'Ej. KJ-5512 o Serie'}
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Año:</label>
                  <input
                    type="number"
                    value={maquinariaForm.anio ?? new Date().getFullYear()}
                    onChange={(e) => setMaquinariaForm({ ...maquinariaForm, anio: parseInt(e.target.value, 10) || new Date().getFullYear() })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-800">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-stone-700 dark:text-stone-200">
                  <input
                    type="checkbox"
                    checked={Boolean(maquinariaForm.sinPatente)}
                    onChange={(e) =>
                      setMaquinariaForm({
                        ...maquinariaForm,
                        sinPatente: e.target.checked,
                      })
                    }
                    className="rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>No tiene patente (uso interno)</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-stone-700 dark:text-stone-200">
                  <input
                    type="checkbox"
                    checked={maquinariaForm.tieneHorometro !== false}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setMaquinariaForm((prev) => ({
                        ...prev,
                        tieneHorometro: checked,
                        modalidadMantencion:
                          !checked && (prev.modalidadMantencion || 'horometro') === 'horometro'
                            ? 'calendario'
                            : prev.modalidadMantencion,
                      }));
                    }}
                    className="rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Tiene horómetro (cuenta horas)</span>
                </label>
              </div>

              {/* Esquema de Mantención */}
              <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/60 space-y-2.5">
                <label className="block font-bold text-stone-800 dark:text-stone-200">
                  Esquema de Mantención:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={maquinariaForm.tieneHorometro === false}
                    onClick={() =>
                      setMaquinariaForm((prev) => ({
                        ...prev,
                        modalidadMantencion: 'horometro',
                        frecuenciaMantencionHoras: prev.frecuenciaMantencionHoras || 250,
                      }))
                    }
                    className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border text-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      getEffectiveModalidad(maquinariaForm) === 'horometro'
                        ? 'bg-amber-800 text-white border-amber-800'
                        : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    Por Horómetro (hrs)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMaquinariaForm((prev) => {
                        const ult = prev.fechaUltimaMantencion || todayIsoLocal();
                        const meses = prev.frecuenciaMantencionMeses || 12;
                        return {
                          ...prev,
                          modalidadMantencion: 'calendario',
                          frecuenciaMantencionMeses: meses,
                          fechaUltimaMantencion: ult,
                          fechaProximaMantencion:
                            prev.fechaProximaMantencion && /^\d{4}-\d{2}-\d{2}$/.test(prev.fechaProximaMantencion)
                              ? prev.fechaProximaMantencion
                              : addMonthsIso(ult, meses),
                        };
                      })
                    }
                    className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border text-center transition-colors cursor-pointer ${
                      getEffectiveModalidad(maquinariaForm) === 'calendario'
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    Anual / Por Fecha
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMaquinariaForm((prev) => ({
                        ...prev,
                        modalidadMantencion: 'esporadica',
                      }))
                    }
                    className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border text-center transition-colors cursor-pointer ${
                      getEffectiveModalidad(maquinariaForm) === 'esporadica'
                        ? 'bg-stone-800 text-white border-stone-800'
                        : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    Esporádica / Sin plazo
                  </button>
                </div>

                {maquinariaForm.tieneHorometro !== false && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Horómetro Actual:</label>
                      <input
                        type="number"
                        step="0.5"
                        value={maquinariaForm.horometroActual ?? 0}
                        onChange={(e) => setMaquinariaForm({ ...maquinariaForm, horometroActual: parseFloat(e.target.value) || 0 })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold dark:text-stone-100"
                      />
                    </div>
                    {getEffectiveModalidad(maquinariaForm) === 'horometro' && (
                      <>
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Horóm. Últ. Mant.:</label>
                          <input
                            type="number"
                            step="0.5"
                            value={maquinariaForm.horometroUltimaMantencion ?? 0}
                            onChange={(e) => setMaquinariaForm({ ...maquinariaForm, horometroUltimaMantencion: parseFloat(e.target.value) || 0 })}
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Cada (hrs):</label>
                          <input
                            type="number"
                            min="10"
                            value={maquinariaForm.frecuenciaMantencionHoras || 250}
                            onChange={(e) => setMaquinariaForm({ ...maquinariaForm, frecuenciaMantencionHoras: parseInt(e.target.value, 10) || 250 })}
                            className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                {getEffectiveModalidad(maquinariaForm) === 'calendario' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Frecuencia:</label>
                      <select
                        value={maquinariaForm.frecuenciaMantencionMeses || 12}
                        onChange={(e) => {
                          const meses = parseInt(e.target.value, 10) || 12;
                          const ult = maquinariaForm.fechaUltimaMantencion || todayIsoLocal();
                          setMaquinariaForm({
                            ...maquinariaForm,
                            frecuenciaMantencionMeses: meses,
                            fechaProximaMantencion: addMonthsIso(ult, meses),
                          });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                      >
                        <option value={12}>1 vez al año (12 meses)</option>
                        <option value={6}>Cada 6 meses (semestral)</option>
                        <option value={3}>Cada 3 meses</option>
                        <option value={24}>Cada 2 años (24 meses)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Últ. Mantención:</label>
                      <input
                        type="date"
                        value={maquinariaForm.fechaUltimaMantencion || ''}
                        onChange={(e) => {
                          const ult = e.target.value;
                          const meses = maquinariaForm.frecuenciaMantencionMeses || 12;
                          setMaquinariaForm({
                            ...maquinariaForm,
                            fechaUltimaMantencion: ult,
                            fechaProximaMantencion: ult ? addMonthsIso(ult, meses) : '',
                          });
                        }}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Próxima Mantención:</label>
                      <input
                        type="date"
                        value={
                          maquinariaForm.fechaProximaMantencion && /^\d{4}-\d{2}-\d{2}$/.test(maquinariaForm.fechaProximaMantencion)
                            ? maquinariaForm.fechaProximaMantencion
                            : addMonthsIso(maquinariaForm.fechaUltimaMantencion || todayIsoLocal(), maquinariaForm.frecuenciaMantencionMeses || 12)
                        }
                        onChange={(e) => setMaquinariaForm({ ...maquinariaForm, fechaProximaMantencion: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      />
                    </div>
                  </div>
                )}

                {getEffectiveModalidad(maquinariaForm) === 'esporadica' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 items-center">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Últ. Revisión (opcional):</label>
                      <input
                        type="date"
                        value={maquinariaForm.fechaUltimaMantencion || ''}
                        onChange={(e) => setMaquinariaForm({ ...maquinariaForm, fechaUltimaMantencion: e.target.value })}
                        className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono dark:text-stone-100"
                      />
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400">
                      Sin vencimiento periódico ni alertas automáticas; solo registra servicios cuando los realices.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Operador Asignado:</label>
                  <input
                    type="text"
                    value={maquinariaForm.operadorAsignado || ''}
                    onChange={(e) => setMaquinariaForm({ ...maquinariaForm, operadorAsignado: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                    placeholder="Opcional (o Sin asignar)"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Estado Operativo:</label>
                  <select
                    value={maquinariaForm.estado || 'operativo'}
                    onChange={(e) => setMaquinariaForm({ ...maquinariaForm, estado: e.target.value as MaquinariaEquipo['estado'] })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  >
                    <option value="operativo">Operativo 100%</option>
                    <option value="mantencion_proxima">Mantención Próxima</option>
                    <option value="en_taller">En Taller / Reparación</option>
                    <option value="fuera_servicio">Fuera de Servicio</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones / Especificaciones:</label>
                <textarea
                  value={maquinariaForm.observaciones || ''}
                  onChange={(e) => setMaquinariaForm({ ...maquinariaForm, observaciones: e.target.value })}
                  rows={2}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  placeholder="Detalles sobre filtros, engrase, calibraciones, etc."
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewModalOpen(false);
                    setIsEditModalOpen(false);
                  }}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`px-4 py-1.5 ${isEditModalOpen ? 'bg-stone-900 hover:bg-stone-800' : 'bg-emerald-800 hover:bg-emerald-700'} text-white font-bold rounded-lg shadow-xs cursor-pointer`}
                >
                  {isEditModalOpen ? 'Guardar Cambios' : 'Guardar Maquinaria'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Ajustar Horómetro */}
      {isHorometroModalOpen && selectedMaquinaria && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-blue-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                Actualizar Horómetro
              </h3>
              <button onClick={() => setIsHorometroModalOpen(false)} className="text-blue-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleSaveHorometro} className="p-5 space-y-4 text-xs">
              <div>
                <div className="text-stone-500 dark:text-stone-400 font-medium">Equipo:</div>
                <div className="font-bold text-sm text-stone-900 dark:text-stone-100">{selectedMaquinaria.codigoInterno} - {selectedMaquinaria.nombre}</div>
              </div>

              <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800">
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Nueva Lectura de Horas:</label>
                <input
                  type="number"
                  step="0.5"
                  value={nuevoHorometroValor}
                  onChange={(e) => setNuevoHorometroValor(parseFloat(e.target.value) || 0)}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-lg font-mono font-bold text-blue-950 dark:text-blue-100"
                  required
                />
                <span className="text-[10px] text-stone-400 mt-1 block">
                  Lectura anterior: {selectedMaquinaria.horometroActual} hrs
                </span>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsHorometroModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-800 hover:bg-blue-700 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  Confirmar Lectura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Registrar Mantención */}
      {isMantencionModalOpen && selectedMaquinaria && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-amber-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-400" />
                Registrar Mantención: {selectedMaquinaria.codigoInterno}
              </h3>
              <button onClick={() => setIsMantencionModalOpen(false)} className="text-amber-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleSaveMantencion} className="p-5 space-y-3 text-xs max-h-[82vh] overflow-y-auto">
              <div className={`grid ${selectedMaquinaria.tieneHorometro !== false ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Fecha de Mantención:</label>
                  <input
                    type="date"
                    value={mantencionForm.fecha}
                    onChange={(e) => setMantencionForm({ ...mantencionForm, fecha: e.target.value })}
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-medium dark:text-stone-100"
                    required
                  />
                </div>
                {selectedMaquinaria.tieneHorometro !== false && (
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Horómetro al Servicio:</label>
                    <input
                      type="number"
                      step="0.5"
                      value={mantencionForm.horometro}
                      onChange={(e) => setMantencionForm({ ...mantencionForm, horometro: parseFloat(e.target.value) || 0 })}
                      className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-200"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Labor / Tipo de Mantención:</label>
                <input
                  type="text"
                  value={mantencionForm.tipoMantencion}
                  onChange={(e) => setMantencionForm({ ...mantencionForm, tipoMantencion: e.target.value })}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-medium dark:text-stone-100"
                  placeholder="ej. Mantención anual, cambio de aceite, revisión general"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Taller o Mecánico Responsable (opcional):</label>
                <input
                  type="text"
                  value={mantencionForm.tallerOMecanico}
                  onChange={(e) => setMantencionForm({ ...mantencionForm, tallerOMecanico: e.target.value })}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  placeholder="ej. Mantención interna en predio / Taller externo"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Repuestos e Insumos Utilizados:</label>
                <textarea
                  value={mantencionForm.repuestosUtilizados}
                  onChange={(e) => setMantencionForm({ ...mantencionForm, repuestosUtilizados: e.target.value })}
                  rows={2}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  placeholder="ej. Filtro primario, filtro secundario, 12L aceite John Deere Plus 50 II, grasa de litio"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">Observaciones Técnicas:</label>
                <textarea
                  value={mantencionForm.observaciones}
                  onChange={(e) => setMantencionForm({ ...mantencionForm, observaciones: e.target.value })}
                  rows={2}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  placeholder="Estado general de correas, toberas, presión de neumáticos..."
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-amber-800 dark:text-amber-300" />
                  <span>Foto Boleta / Repuesto / Evidencia (opcional):</span>
                </label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const url = await compressImageToDataUrl(file);
                      setMantencionForm((prev) => ({ ...prev, fotoEvidenciaDataUrl: url }));
                    } catch {}
                  }}
                  className="w-full text-[11px] text-stone-600 dark:text-stone-400 bg-white dark:bg-stone-800"
                />
                {mantencionForm.fotoEvidenciaDataUrl && (
                  <img src={mantencionForm.fotoEvidenciaDataUrl} alt="Evidencia mantención" className="mt-1.5 h-16 rounded-lg border border-stone-200 dark:border-stone-800 object-cover" />
                )}
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-[11px] text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {getEffectiveModalidad(selectedMaquinaria) === 'horometro'
                    ? 'Al registrar este servicio, el horómetro de mantención se actualizará automáticamente y el equipo pasará a estado '
                    : getEffectiveModalidad(selectedMaquinaria) === 'calendario'
                    ? 'Al registrar este servicio, se actualizará la fecha de última mantención, se reprogramará la próxima fecha según su periodicidad y el equipo pasará a estado '
                    : 'Al registrar este servicio, se guardará el historial técnico de la fecha indicada y el equipo pasará a estado '}
                  <strong>Operativo</strong>.
                </span>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsMantencionModalOpen(false)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-amber-800 hover:bg-amber-700 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  Guardar Mantención en Bitácora
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Confirmación de Eliminación Maquinaria */}
      {maquinariaToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">Eliminar Maquinaria / Equipo</h3>
              <button onClick={() => setMaquinariaToDelete(null)} className="text-rose-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Estás seguro de que deseas eliminar la maquinaria <strong>{maquinariaToDelete.nombre}</strong> ({maquinariaToDelete.codigoInterno})?
              </p>
              <div className="p-2.5 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 text-[11px] space-y-1">
                <div><strong>Patente / Serie:</strong> {getPatenteDisplay(maquinariaToDelete)}</div>
                <div>
                  <strong>Control:</strong>{' '}
                  {maquinariaToDelete.tieneHorometro === false
                    ? 'Sin horómetro (por fecha)'
                    : `${maquinariaToDelete.horometroActual} hrs`}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setMaquinariaToDelete(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMaquinaria(maquinariaToDelete.id);
                    setMaquinariaToDelete(null);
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

      {previewPhoto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPreviewPhoto(null)}>
          <div className="max-w-xl w-full bg-white dark:bg-stone-900 rounded-2xl p-3 space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-stone-700 dark:text-stone-300">Foto Evidencia de Mantención</span>
              <button type="button" onClick={() => setPreviewPhoto(null)} className="text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={previewPhoto} alt="Mantención" className="w-full max-h-[75vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
};
