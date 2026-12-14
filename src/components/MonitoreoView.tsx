import React, { useState } from 'react';
import {
  ClimaCondiciones,
  EventualidadHuerto,
  ExplotacionAgricola,
  FocoPsaRegistro,
  InsumoInventario,
  Parcela,
  RegistroDesinfeccionHuerto,
  RegistroLabor,
  TipoLabor,
} from '../types/campo';
import {
  Bug,
  Plus,
  Eye,
  Camera,
  X,
  Download,
  ImagePlus,
  Edit3,
  Trash2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { exportMonitoreosPDF } from '../utils/pdfExport';
import { PsaBioseguridadPanel } from './PsaBioseguridadPanel';

interface MonitoreoViewProps {
  labores: RegistroLabor[];
  parcelas: Parcela[];
  explotacion?: ExplotacionAgricola;
  onOpenNewLaborWithDefaults: (parcelaId?: string, tipoLabor?: TipoLabor) => void;
  onSaveQuickObservation: (labor: RegistroLabor) => void;
  onDeleteObservation?: (id: string) => void;
  canEdit?: boolean;
  focosPsa?: FocoPsaRegistro[];
  bioseguridadLogs?: RegistroDesinfeccionHuerto[];
  onSaveFocoPsa?: (foco: FocoPsaRegistro) => void;
  onDeleteFocoPsa?: (id: string) => void;
  onAddBioseguridadLog?: (log: RegistroDesinfeccionHuerto) => void;
  onDeleteBioseguridadLog?: (id: string) => void;
  inventario?: InsumoInventario[];
  onDeductInsumoStock?: (insumoId: string, cantidad: number) => void;
  clima?: ClimaCondiciones;
  eventualidades?: EventualidadHuerto[];
  activeUserName?: string;
}

const OPCIONES_HALLAZGOS = [
  'Psa (Pseudomonas syringae pv. actinidiae)',
  'Botrytis cinerea (Moho gris)',
  'Brevipalpus chilensis (Falsa arañita)',
  'Diaspidiotus perniciosus (Escama San José)',
  'Burrito de la vid (Naupactus xanthographus)',
  'Chanchito blanco (Pseudococcus spp.)',
  'Oídio / Pudrición de madera / Cancro',
  'Clorosis / Deficiencia nutricional',
  'Daño mecánico / Herbicida / Helada',
  'Malezas / Competencia en sobrehilera',
];

const MAX_FOTOS_POR_REGISTRO = 4;

export function getLaborFotos(labor: Pick<RegistroLabor, 'fotoEvidenciaDataUrl' | 'fotosEvidenciaDataUrls'>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (labor.fotoEvidenciaDataUrl && labor.fotoEvidenciaDataUrl.trim()) {
    seen.add(labor.fotoEvidenciaDataUrl);
    out.push(labor.fotoEvidenciaDataUrl);
  }
  if (Array.isArray(labor.fotosEvidenciaDataUrls)) {
    for (const url of labor.fotosEvidenciaDataUrls) {
      if (typeof url === 'string' && url.trim() && !seen.has(url)) {
        seen.add(url);
        out.push(url);
      }
    }
  }
  return out;
}

export const MonitoreoView: React.FC<MonitoreoViewProps> = ({
  labores,
  parcelas,
  explotacion,
  onOpenNewLaborWithDefaults,
  onSaveQuickObservation,
  onDeleteObservation,
  canEdit = true,
  focosPsa = [],
  bioseguridadLogs = [],
  onSaveFocoPsa,
  onDeleteFocoPsa,
  onAddBioseguridadLog,
  onDeleteBioseguridadLog,
  inventario = [],
  onDeductInsumoStock,
  clima,
  eventualidades = [],
  activeUserName = 'Encargado de Huerto',
}) => {
  const [activeSection, setActiveSection] = useState<'psa' | 'inspecciones'>('psa');
  const [isQuickObsOpen, setIsQuickObsOpen] = useState(false);
  const [editingLabor, setEditingLabor] = useState<RegistroLabor | null>(null);
  const [laborToDelete, setLaborToDelete] = useState<RegistroLabor | null>(null);

  const [galleryPreview, setGalleryPreview] = useState<{
    fotos: string[];
    index: number;
    title: string;
  } | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);

  const [obsForm, setObsForm] = useState({
    parcelaId: parcelas[0]?.id || '',
    plagaSelect: OPCIONES_HALLAZGOS[0],
    plagaOtro: '',
    severidad: 'Leve (Bajo Umbral de Daño Económico)',
    hileraSector: '',
    descripcion: '',
    fotos: [] as string[],
  });

  const monitoreos = labores.filter((l) => l.tipoLabor === 'monitoreo');

  const openNewModalWithPhotos = (initialPhotos: string[] = []) => {
    setEditingLabor(null);
    setPhotoError(null);
    setObsForm({
      parcelaId: parcelas[0]?.id || '',
      plagaSelect: OPCIONES_HALLAZGOS[0],
      plagaOtro: '',
      severidad: 'Leve (Bajo Umbral de Daño Económico)',
      hileraSector: '',
      descripcion: '',
      fotos: initialPhotos.slice(0, MAX_FOTOS_POR_REGISTRO),
    });
    setIsQuickObsOpen(true);
  };

  const openEditModal = (m: RegistroLabor) => {
    setEditingLabor(m);
    setPhotoError(null);
    const objetivo = m.objetivoPlagaEnfermedad || OPCIONES_HALLAZGOS[0];
    const esPreset = OPCIONES_HALLAZGOS.includes(objetivo);

    // Extraer severidad y texto si seguía el formato estándar "[Plaga] Severidad: X. Detalle"
    let severidadParsed = 'Leve (Bajo Umbral de Daño Económico)';
    let descParsed = m.descripcion || '';
    const mMatch = descParsed.match(/^\[[^\]]+\]\s*Severidad:\s*([^.]+)\.\s*([\s\S]*)$/);
    if (mMatch) {
      severidadParsed = mMatch[1].trim();
      descParsed = mMatch[2].trim();
    }

    setObsForm({
      parcelaId: m.parcelaId || parcelas[0]?.id || '',
      plagaSelect: esPreset ? objetivo : '__OTRO__',
      plagaOtro: esPreset ? '' : objetivo,
      severidad: severidadParsed,
      hileraSector: m.hileraSector || '',
      descripcion: descParsed,
      fotos: getLaborFotos(m),
    });
    setIsQuickObsOpen(true);
  };

  const handleHeaderQuickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setPhotoError(null);
    setIsCompressingPhoto(true);
    try {
      const compressed: string[] = [];
      for (const file of files.slice(0, MAX_FOTOS_POR_REGISTRO)) {
        const dataUrl = await compressImageToDataUrl(file, 580, 0.45);
        compressed.push(dataUrl);
      }
      setActiveSection('inspecciones');
      openNewModalWithPhotos(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleModalPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setPhotoError(null);
    setIsCompressingPhoto(true);
    try {
      const remaining = Math.max(0, MAX_FOTOS_POR_REGISTRO - obsForm.fotos.length);
      if (remaining === 0) {
        setPhotoError(`Máximo ${MAX_FOTOS_POR_REGISTRO} fotos por registro.`);
        return;
      }
      const nextPhotos: string[] = [];
      for (const file of files.slice(0, remaining)) {
        const dataUrl = await compressImageToDataUrl(file, 580, 0.45);
        nextPhotos.push(dataUrl);
      }
      setObsForm((prev) => ({
        ...prev,
        fotos: [...prev.fotos, ...nextPhotos].slice(0, MAX_FOTOS_POR_REGISTRO),
      }));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleAttachPhotoToExisting = async (
    e: React.ChangeEvent<HTMLInputElement>,
    registro: RegistroLabor
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const existing = getLaborFotos(registro);
    const remaining = Math.max(0, MAX_FOTOS_POR_REGISTRO - existing.length);
    if (remaining === 0) {
      setPhotoError(`Este registro ya tiene ${MAX_FOTOS_POR_REGISTRO} fotos adjuntas.`);
      return;
    }

    setPhotoError(null);
    try {
      const added: string[] = [];
      for (const file of files.slice(0, remaining)) {
        const dataUrl = await compressImageToDataUrl(file, 580, 0.45);
        added.push(dataUrl);
      }
      const updatedFotos = [...existing, ...added].slice(0, MAX_FOTOS_POR_REGISTRO);
      onSaveQuickObservation({
        ...registro,
        fotoEvidenciaDataUrl: updatedFotos[0],
        fotosEvidenciaDataUrls: updatedFotos.length > 0 ? updatedFotos : undefined,
      });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo adjuntar la fotografía.');
    }
  };

  const handleGuardarObservacion = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parcelas.find((item) => item.id === obsForm.parcelaId);
    const plagaFinal =
      obsForm.plagaSelect === '__OTRO__'
        ? obsForm.plagaOtro.trim() || 'Hallazgo de Campo'
        : obsForm.plagaSelect;
    const fotosClean = obsForm.fotos.slice(0, MAX_FOTOS_POR_REGISTRO);
    const hileraClean = obsForm.hileraSector.trim();
    const detalleDesc = obsForm.descripcion.trim() || 'Registro fotográfico de hallazgo en terreno.';

    const payload: RegistroLabor = editingLabor
      ? {
          ...editingLabor,
          parcelaId: obsForm.parcelaId,
          parcelaNombre: p ? p.nombre : editingLabor.parcelaNombre || 'Cuartel',
          descripcion: `[${plagaFinal}] Severidad: ${obsForm.severidad}. ${detalleDesc}`,
          objetivoPlagaEnfermedad: plagaFinal,
          hileraSector: hileraClean || undefined,
          fotoEvidenciaDataUrl: fotosClean[0] || undefined,
          fotosEvidenciaDataUrls: fotosClean.length > 0 ? fotosClean : undefined,
        }
      : {
          id: `lab-mon-${Date.now()}`,
          fecha: new Date().toISOString().split('T')[0],
          hora: new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }),
          parcelaId: obsForm.parcelaId,
          parcelaNombre: p ? p.nombre : 'Cuartel',
          tipoLabor: 'monitoreo',
          descripcion: `[${plagaFinal}] Severidad: ${obsForm.severidad}. ${detalleDesc}`,
          objetivoPlagaEnfermedad: plagaFinal,
          hileraSector: hileraClean || undefined,
          registradoPor: 'Monitoreo Fitosanitario',
          observaciones: 'Monitoreo preventivo protocolizado GlobalGAP',
          fotoEvidenciaDataUrl: fotosClean[0] || undefined,
          fotosEvidenciaDataUrls: fotosClean.length > 0 ? fotosClean : undefined,
        };

    onSaveQuickObservation(payload);
    setIsQuickObsOpen(false);
    setEditingLabor(null);
    setObsForm((prev) => ({ ...prev, descripcion: '', hileraSector: '', fotos: [] }));
  };

  const plagasFrecuentes = [
    {
      id: 'psa',
      nombre: 'Psa (Pseudomonas syringae pv. actinidiae)',
      tipo: 'Bacteria Cuarentenaria SAG',
      sintomas: 'Exudados bacterianos rojizos o blancos en madera, manchas angulares con halo clorótico en hojas y muerte de brotes.',
      controlSugerido: 'Cobre preventivo (Cuprocol / Nordox), sellado de heridas y poda con Podastik Max, desinfección de tijeras con Permanganato de Potasio (KMnO4), amonio cuaternario o alcohol 70%.',
      severidadPredio: 'Protocolo Preventivo'
    },
    {
      id: 'botrytis',
      nombre: 'Botrytis cinerea (Pudrición Peduncular)',
      tipo: 'Hongo de Fruto y Flor',
      sintomas: 'Micelio grisáceo en restos florales y pudrición blanda acuosa en pedúnculo durante almacenaje en frío (cámara 0°C).',
      controlSugerido: 'Switch 62.5 WG o Luna Tranquility en caída de sépalos y precosecha respetando LMR.',
      severidadPredio: 'Preventivo'
    },
    {
      id: 'brevipalpus',
      nombre: 'Falsa Arañita del Kiwi (Brevipalpus chilensis)',
      tipo: 'Ácaro Cuarentenario (Mercado USA)',
      sintomas: 'Pardeamiento de hojas y cáliz de fruta, presencia de huevos rojizos en peciolos.',
      controlSugerido: 'Envidor 240 SC o acaricidas registrados SAG con verificación de LMR.',
      severidadPredio: 'Monitoreo Activo'
    },
    {
      id: 'escama',
      nombre: 'Escama de San José (Diaspidiotus perniciosus)',
      tipo: 'Insecto Hemíptero',
      sintomas: 'Escudos redondeados grisáceos adheridos a cargadores y frutos con aureola rojiza.',
      controlSugerido: 'Aceite mineral en receso invernal + fosforados o piriproxifeno.',
      severidadPredio: 'Control Invernal'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 text-[10px] font-bold uppercase tracking-wider mb-1">
            <Bug className="w-3 h-3 text-rose-700 dark:text-rose-400" />
            Sanidad Vegetal & Evidencia Fotográfica
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
            Monitoreo de Psa, Botrytis & Plagas
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Detección temprana con múltiples fotografías por hallazgo (Psa, plagas, malezas, daños o síntomas) para trazabilidad SAG.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
          <button
            type="button"
            onClick={() => exportMonitoreosPDF(monitoreos, explotacion)}
            className="px-3.5 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-rose-800 dark:text-rose-300" />
            <span>Exportar PDF ({monitoreos.length})</span>
          </button>

          {canEdit && (
            <>
              <label
                className="px-3.5 py-2 bg-rose-900 hover:bg-rose-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title="Abrir cámara para fotografiar inmediatamente un hallazgo de PSA, plaga o síntoma en terreno"
              >
                <Camera className="w-4 h-4 text-rose-200" />
                <span>{isCompressingPhoto ? 'Procesando...' : 'Foto Rápida de Hallazgo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  onChange={handleHeaderQuickPhoto}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('inspecciones');
                  openNewModalWithPhotos([]);
                }}
                className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva Inspección de Campo</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Selector de Submódulo: Gestión Específica Psa vs Inspecciones Fotográficas Generales */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveSection('psa')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors border ${
            activeSection === 'psa'
              ? 'bg-rose-900 text-white border-rose-900 shadow-xs'
              : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>
            Gestión Psa: Focos, Riesgo &amp; Bioseguridad (
            {focosPsa.filter((f) => f.estado === 'activo' || f.estado === 'en_tratamiento').length} focos vigentes)
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('inspecciones')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors border ${
            activeSection === 'inspecciones'
              ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
              : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800'
          }`}
        >
          <Eye className="w-4 h-4" />
          <span>Inspecciones Fotográficas, Botrytis &amp; Plagas ({monitoreos.length})</span>
        </button>
      </div>

      {photoError && !isQuickObsOpen && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{photoError}</span>
          <button
            type="button"
            onClick={() => setPhotoError(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {activeSection === 'psa' ? (
        <PsaBioseguridadPanel
          parcelas={parcelas}
          focosPsa={focosPsa}
          bioseguridadLogs={bioseguridadLogs}
          onSaveFocoPsa={(foco) => onSaveFocoPsa?.(foco)}
          onDeleteFocoPsa={onDeleteFocoPsa}
          onAddBioseguridadLog={(log) => onAddBioseguridadLog?.(log)}
          onDeleteBioseguridadLog={onDeleteBioseguridadLog}
          inventario={inventario}
          onDeductInsumoStock={onDeductInsumoStock}
          clima={clima}
          eventualidades={eventualidades}
          explotacion={explotacion}
          activeUserName={activeUserName}
          canEdit={canEdit}
        />
      ) : (
        <>
          {/* Tarjetas de Plagas Clave de Hayward */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plagasFrecuentes.map((p) => (
          <div key={p.id} className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-2xs space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-2.5">
              <div>
                <span className="text-[10px] font-bold uppercase text-stone-400">{p.tipo}</span>
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100 mt-0.5">{p.nombre}</h3>
              </div>
              <span className="px-2.5 py-1 rounded-full font-bold text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                {p.severidadPredio}
              </span>
            </div>

            <div className="space-y-1.5 text-stone-600 dark:text-stone-400">
              <p><strong>Síntomas en Terreno:</strong> {p.sintomas}</p>
              <p className="text-emerald-900 dark:text-emerald-200"><strong>Estrategia Recomendada:</strong> {p.controlSugerido}</p>
            </div>

            {canEdit && (
              <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => onOpenNewLaborWithDefaults(undefined, 'fitosanitario')}
                  className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  Recetar Tratamiento en Cuaderno →
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Historial de Inspecciones Registradas */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-2xs">
        <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <h2 className="font-bold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Registro de Inspecciones Sanitarias y Fotografías en Cuarteles
          </h2>
          <span className="text-xs text-stone-400">{monitoreos.length} inspecciones</span>
        </div>

        {monitoreos.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500 dark:text-stone-400">
            No hay inspecciones sanitarias registradas aún.
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
            {monitoreos.map((m) => {
              const fotos = getLaborFotos(m);
              return (
                <div
                  key={m.id}
                  className="p-4 hover:bg-stone-50 dark:hover:bg-stone-800/70 transition-colors space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-stone-500 dark:text-stone-400 font-bold">
                          {m.fecha} {m.hora ? `· ${m.hora}` : ''}
                        </span>
                        <span className="font-bold text-stone-900 dark:text-stone-100">
                          {m.parcelaNombre}
                        </span>
                        {m.hileraSector && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold text-[10px]">
                            <MapPin className="w-3 h-3 text-rose-600" />
                            {m.hileraSector}
                          </span>
                        )}
                        <span className="text-stone-400 text-[11px]">· {m.registradoPor}</span>
                      </div>
                      <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                        {m.descripcion}
                      </p>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {fotos.length < MAX_FOTOS_POR_REGISTRO && (
                          <label
                            className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Sacar o subir foto directamente a este registro"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>+ Foto</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              multiple
                              onChange={(ev) => void handleAttachPhotoToExisting(ev, m)}
                              className="hidden"
                            />
                          </label>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="px-2.5 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        {onDeleteObservation && (
                          <button
                            type="button"
                            onClick={() => setLaborToDelete(m)}
                            className="px-2 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-400 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Eliminar inspección"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {fotos.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {fotos.map((fotoUrl, idx) => (
                        <button
                          key={`${m.id}-foto-${idx}`}
                          type="button"
                          onClick={() =>
                            setGalleryPreview({
                              fotos,
                              index: idx,
                              title: `${m.parcelaNombre} · ${m.objetivoPlagaEnfermedad || 'Hallazgo'} (${m.fecha})`,
                            })
                          }
                          className="group relative rounded-xl overflow-hidden border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 hover:border-emerald-500 cursor-pointer transition-all"
                          title={`Ampliar foto ${idx + 1} de ${fotos.length}`}
                        >
                          <img
                            src={fotoUrl}
                            alt={`Evidencia ${idx + 1}`}
                            className="w-16 h-16 object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded bg-black/70 text-white font-mono text-[9px] font-bold">
                            {idx + 1}/{fotos.length}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}

      {/* Modal Nueva / Editar Inspección con Fotos */}
      {isQuickObsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {editingLabor
                  ? 'Editar Inspección y Evidencia Fotográfica'
                  : 'Registrar Inspección de Plagas, Psa u Otro Hallazgo'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsQuickObsOpen(false);
                  setEditingLabor(null);
                }}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleGuardarObservacion} className="p-5 space-y-3.5 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Cuartel Inspeccionado:
                  </label>
                  <select
                    value={obsForm.parcelaId}
                    onChange={(e) => setObsForm({ ...obsForm, parcelaId: e.target.value })}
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

                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Hilera / Planta / Punto (opcional):
                  </label>
                  <input
                    type="text"
                    value={obsForm.hileraSector}
                    onChange={(e) => setObsForm({ ...obsForm, hileraSector: e.target.value })}
                    placeholder="Ej. Hilera 14, Planta 8"
                    className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Organismo, Psa, Plaga o Hallazgo:
                </label>
                <select
                  value={obsForm.plagaSelect}
                  onChange={(e) => setObsForm({ ...obsForm, plagaSelect: e.target.value })}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg dark:text-stone-100"
                >
                  {OPCIONES_HALLAZGOS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  <option value="__OTRO__">Otro hallazgo (especificar manualmente)...</option>
                </select>
                {obsForm.plagaSelect === '__OTRO__' && (
                  <input
                    type="text"
                    value={obsForm.plagaOtro}
                    onChange={(e) => setObsForm({ ...obsForm, plagaOtro: e.target.value })}
                    placeholder="Ej. Exudado en brazo, presencia de langostinos, daño por riego..."
                    className="mt-2 w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold dark:text-stone-100"
                    required
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Severidad / Nivel Detectado:
                </label>
                <select
                  value={obsForm.severidad}
                  onChange={(e) => setObsForm({ ...obsForm, severidad: e.target.value })}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold dark:text-stone-100"
                >
                  <option value="Nivel Cero / Sin Síntomas (Limpio)">Nivel Cero / Sin Síntomas (Limpio)</option>
                  <option value="Leve (Bajo Umbral de Daño Económico)">Leve (Bajo Umbral de Daño Económico)</option>
                  <option value="Medio (Requiere Aplicación Próxima)">Medio (Requiere Aplicación Próxima)</option>
                  <option value="Crítico (Foco Activo de Intervención Urgente)">Crítico (Foco Activo de Intervención Urgente)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Detalle de la Inspección / Síntomas Observados:
                </label>
                <textarea
                  value={obsForm.descripcion}
                  onChange={(e) => setObsForm({ ...obsForm, descripcion: e.target.value })}
                  placeholder="Describe plantas muestreadas, síntomas, exudados o ubicación en la hilera..."
                  rows={3}
                  className="w-full p-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs dark:text-stone-100"
                  required={obsForm.fotos.length === 0}
                />
              </div>

              {/* Evidencia fotográfica múltiple */}
              <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                    <span>
                      Fotografías del Hallazgo ({obsForm.fotos.length}/{MAX_FOTOS_POR_REGISTRO}):
                    </span>
                  </label>
                  {isCompressingPhoto && (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 animate-pulse">
                      Optimizando foto...
                    </span>
                  )}
                </div>

                {obsForm.fotos.length < MAX_FOTOS_POR_REGISTRO && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="px-3 py-2 rounded-lg bg-rose-900 hover:bg-rose-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer text-[11px]">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Sacar Foto con Cámara</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleModalPhotoUpload}
                        className="hidden"
                      />
                    </label>
                    <label className="px-3 py-2 rounded-lg bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer text-[11px]">
                      <ImagePlus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>Subir desde Galería</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleModalPhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}

                {photoError && <p className="text-rose-600 text-[10px] font-semibold">{photoError}</p>}

                {obsForm.fotos.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {obsForm.fotos.map((url, idx) => (
                      <div
                        key={`modal-foto-${idx}`}
                        className="relative rounded-lg overflow-hidden border border-stone-300 dark:border-stone-700 aspect-square bg-stone-900"
                      >
                        <img
                          src={url}
                          alt={`Foto hallazgo ${idx + 1}`}
                          className="w-full h-full object-cover cursor-pointer"
                          onClick={() =>
                            setGalleryPreview({
                              fotos: obsForm.fotos,
                              index: idx,
                              title: 'Vista previa de evidencia',
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setObsForm((prev) => ({
                              ...prev,
                              fotos: prev.fotos.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-700 cursor-pointer"
                          title="Quitar esta foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickObsOpen(false);
                    setEditingLabor(null);
                  }}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-rose-900 hover:bg-rose-800 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  {editingLabor ? 'Guardar Cambios' : 'Guardar Inspección'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmación Eliminación */}
      {laborToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">Eliminar Inspección</h3>
              <button onClick={() => setLaborToDelete(null)} className="text-rose-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Eliminar la inspección de <strong>{laborToDelete.objetivoPlagaEnfermedad || 'Monitoreo'}</strong> en <strong>{laborToDelete.parcelaNombre}</strong> ({laborToDelete.fecha})?
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setLaborToDelete(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteObservation?.(laborToDelete.id);
                    setLaborToDelete(null);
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

      {/* Modal Lightbox Galería de Fotos */}
      {galleryPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setGalleryPreview(null)}
        >
          <div
            className="max-w-2xl w-full bg-white dark:bg-stone-900 rounded-2xl p-3 space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center gap-2">
              <span className="text-xs font-bold text-stone-700 dark:text-stone-300 truncate">
                {galleryPreview.title} ({galleryPreview.index + 1} / {galleryPreview.fotos.length})
              </span>
              <button
                type="button"
                onClick={() => setGalleryPreview(null)}
                className="text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative bg-stone-950 rounded-xl overflow-hidden flex items-center justify-center">
              <img
                src={galleryPreview.fotos[galleryPreview.index]}
                alt="Inspección"
                className="w-full max-h-[75vh] object-contain"
              />
              {galleryPreview.fotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryPreview((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index - 1 + prev.fotos.length) % prev.fotos.length,
                            }
                          : null
                      )
                    }
                    className="absolute left-2 p-2 rounded-full bg-black/60 hover:bg-black/85 text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryPreview((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index + 1) % prev.fotos.length,
                            }
                          : null
                      )
                    }
                    className="absolute right-2 p-2 rounded-full bg-black/60 hover:bg-black/85 text-white cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
