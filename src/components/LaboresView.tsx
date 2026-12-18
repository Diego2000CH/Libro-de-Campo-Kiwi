import React, { useState } from 'react';
import { RegistroLabor, Parcela, TipoLabor, ExplotacionAgricola } from '../types/campo';
import { exportLaboresPDF } from '../utils/pdfExport';
import { evaluateAutorizacionKiwiPorTexto } from '../utils/agroquimicosCatalogo';
import { esMetodoAplicacionNebulizador } from '../utils/mezclaNebulizador';
import { getLaborFotos } from './MonitoreoView';
import { 
  Sprout, 
  Search, 
  Filter, 
  Plus, 
  Trash2, 
  Edit3, 
  ShieldCheck, 
  Droplet, 
  FileText, 
  Calendar,
  AlertTriangle,
  Camera,
  X,
  MapPin,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { ExportDocButtons } from './ExportDocButtons';

interface LaboresViewProps {
  labores: RegistroLabor[];
  parcelas: Parcela[];
  onOpenNewLabor: () => void;
  onOpenNewFertilizacion?: () => void;
  onEditLabor: (labor: RegistroLabor) => void;
  onDeleteLabor: (id: string) => void;
  explotacion?: ExplotacionAgricola;
  canEdit?: boolean;
}

export const LaboresView: React.FC<LaboresViewProps> = ({
  labores,
  parcelas,
  onOpenNewLabor,
  onOpenNewFertilizacion,
  onEditLabor,
  onDeleteLabor,
  explotacion,
  canEdit = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTipo, setSelectedTipo] = useState<string>('todos');
  const [selectedParcelaId, setSelectedParcelaId] = useState<string>('todas');
  const [laborToDelete, setLaborToDelete] = useState<RegistroLabor | null>(null);
  const [galleryPreview, setGalleryPreview] = useState<{
    fotos: string[];
    index: number;
    title: string;
  } | null>(null);

  const laboresFiltradas = labores.filter((l) => {
    const matchesTipo = selectedTipo === 'todos' || l.tipoLabor === selectedTipo;
    const matchesParcela = selectedParcelaId === 'todas' || l.parcelaId === selectedParcelaId;
    const textSearch = `${l.parcelaNombre} ${l.nombreInsumo || ''} ${l.ingredienteActivo || ''} ${l.composicionQuimica || ''} ${l.aplicadorNombre || ''} ${l.metodoAplicacion || ''} ${l.descripcion} ${l.registradoPor} ${l.objetivoPlagaEnfermedad || ''}`.toLowerCase();
    const matchesSearch = textSearch.includes(searchTerm.toLowerCase());
    return matchesTipo && matchesParcela && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider mb-1">
            <Sprout className="w-3 h-3" />
            Cuaderno Oficial SAG Chile
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
            Registro Histórico de Labores de Campo
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Fitosanitarios, fertirriego, podas, monitoreo y cosechas con trazabilidad para fiscalización SAG y GlobalGAP.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
          <ExportDocButtons
            count={laboresFiltradas.length}
            accentClassName="text-emerald-800 dark:text-emerald-300"
            onExport={(fmt) => {
              const parts: string[] = [];
              if (selectedTipo !== 'todos') parts.push(selectedTipo);
              if (selectedParcelaId !== 'todas') {
                const pName = parcelas.find((p) => p.id === selectedParcelaId)?.nombre;
                if (pName) parts.push(pName);
              }
              if (searchTerm) parts.push(`"${searchTerm}"`);
              exportLaboresPDF(laboresFiltradas, explotacion, parts.length ? parts.join(' · ') : undefined, fmt);
            }}
          />

          {canEdit && (
            <>
              {onOpenNewFertilizacion && (
                <button
                  type="button"
                  onClick={onOpenNewFertilizacion}
                  className="px-3.5 py-2 bg-amber-700 hover:bg-amber-600 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Fertilización al Voleo</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNewLabor}
                className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva Labor</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por insumo, cuartel, aplicador o plaga..."
            className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-700 dark:text-stone-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-stone-400" />
            <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400">Tipo:</span>
            <select
              value={selectedTipo}
              onChange={(e) => setSelectedTipo(e.target.value)}
              className="px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium dark:text-stone-100"
            >
              <option value="todos">Todos los tipos ({labores.length})</option>
              <option value="fitosanitario">Fitosanitarios</option>
              <option value="riego">Riegos de Pozo</option>
              <option value="fertilizacion">Fertilizaciones</option>
              <option value="poda">Poda & Manejo Canopia</option>
              <option value="monitoreo">Monitoreos de Campo</option>
              <option value="cosecha">Cosechas</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400">Cuartel:</span>
            <select
              value={selectedParcelaId}
              onChange={(e) => setSelectedParcelaId(e.target.value)}
              className="px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium dark:text-stone-100"
            >
              <option value="todas">Todos los cuarteles</option>
              {parcelas.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Lista de Registros */}
      <div className="space-y-3">
        {laboresFiltradas.length === 0 ? (
          <div className="p-10 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 text-center text-stone-500 dark:text-stone-400 text-xs space-y-3">
            <Sprout className="w-8 h-8 text-stone-300 mx-auto" />
            <p className="font-bold text-stone-700 dark:text-stone-300">
              {labores.length === 0
                ? 'Aún no hay labores registradas en tu Cuaderno de Campo.'
                : 'No se encontraron labores que coincidan con los filtros aplicados.'}
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={onOpenNewLabor}
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Registrar Primera Labor
              </button>
            )}
          </div>
        ) : (
          laboresFiltradas.map((labor) => {
            const isFito = labor.tipoLabor === 'fitosanitario';
            const isFert = labor.tipoLabor === 'fertilizacion';
            const isRiego = labor.tipoLabor === 'riego';
            const supMatch = parcelas.find((p) => p.id === labor.parcelaId)?.superficieHa;
            const totalAguaMostrar =
              labor.totalAguaAplicadaL !== undefined
                ? labor.totalAguaAplicadaL
                : labor.volumenCaldoLHa && (labor.superficieTratadaHa || supMatch)
                ? Number((labor.volumenCaldoLHa * (labor.superficieTratadaHa || supMatch || 1)).toFixed(0))
                : undefined;

            return (
              <div
                key={labor.id}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 shadow-2xs hover:border-emerald-300 transition-colors space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-2.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono font-bold text-xs text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-2.5 py-1 rounded-lg">
                      {labor.fecha} {labor.hora && <span className="text-stone-400">· {labor.hora}</span>}
                    </span>
                    <span className="font-bold text-sm text-stone-900 dark:text-stone-100">{labor.parcelaNombre}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      isFito 
                        ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200' 
                        : isFert
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                        : isRiego 
                        ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200' 
                        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                    }`}>
                      {isFert ? `Fertilización${labor.metodoAplicacion ? ` · ${labor.metodoAplicacion}` : ''}` : labor.tipoLabor}
                    </span>
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-1.5 self-start sm:self-center">
                      <button
                        onClick={() => onEditLabor(labor)}
                        className="px-2.5 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Editar registro"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        onClick={() => setLaborToDelete(labor)}
                        className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-400 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Eliminar registro"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {labor.hileraSector && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-[10px] font-bold">
                        <MapPin className="w-3 h-3 text-rose-600" />
                        {labor.hileraSector}
                      </span>
                    )}
                    {labor.objetivoPlagaEnfermedad && labor.tipoLabor === 'monitoreo' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800/80 text-[10px] font-bold">
                        {labor.objetivoPlagaEnfermedad}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                    {labor.descripcion}
                  </p>
                  {(() => {
                    const fotos = getLaborFotos(labor);
                    if (fotos.length === 0) return null;
                    return (
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        {fotos.map((src, idx) => (
                          <button
                            key={`${labor.id}-foto-${idx}`}
                            type="button"
                            onClick={() =>
                              setGalleryPreview({
                                fotos,
                                index: idx,
                                title: `${labor.fecha} · ${labor.parcelaNombre}${labor.objetivoPlagaEnfermedad ? ` · ${labor.objetivoPlagaEnfermedad}` : ''}`,
                              })
                            }
                            className="relative group rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 hover:border-emerald-500 transition-colors cursor-pointer"
                            title="Ver fotografía ampliada"
                          >
                            <img
                              src={src}
                              alt={`Evidencia ${idx + 1}`}
                              className="w-16 h-14 object-cover group-hover:scale-105 transition-transform"
                            />
                          </button>
                        ))}
                        <span className="inline-flex items-center gap-1 text-[10px] text-stone-500 dark:text-stone-400 font-medium">
                          <Camera className="w-3 h-3" />
                          {fotos.length} {fotos.length === 1 ? 'foto adjunta' : 'fotos adjuntas'}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                {/* Detalles técnicos específicos: FITOSANITARIO */}
                {isFito && (labor.nombreInsumo || labor.ingredienteActivo || totalAguaMostrar) && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] p-2.5 bg-purple-50/50 dark:bg-purple-950/40 rounded-xl border border-purple-200/80 dark:border-purple-800/80">
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Producto Comercial</span>
                      <strong className="text-stone-950 dark:text-stone-50 font-semibold">{labor.nombreInsumo || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Ingrediente Activo</span>
                      <span className="font-semibold text-purple-950 dark:text-purple-100">{labor.ingredienteActivo || 'No especificado'}</span>
                      {(() => {
                        if (!labor.nombreInsumo && !labor.ingredienteActivo) return null;
                        const kiwiEval =
                          typeof labor.autorizadoKiwi === 'boolean' && labor.estadoAutorizacionKiwi
                            ? {
                                autorizadoKiwi: labor.autorizadoKiwi,
                                estadoAutorizacionKiwi: labor.estadoAutorizacionKiwi,
                                autorizadoKiwiDetalle: labor.autorizadoKiwiDetalle || '',
                              }
                            : evaluateAutorizacionKiwiPorTexto(
                                labor.nombreInsumo || '',
                                labor.ingredienteActivo || ''
                              );
                        const cls =
                          kiwiEval.estadoAutorizacionKiwi === 'autorizado'
                            ? 'bg-lime-100 dark:bg-lime-950/60 text-lime-900 dark:text-lime-200 border border-lime-300 dark:border-lime-700'
                            : kiwiEval.estadoAutorizacionKiwi === 'exento'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                            : kiwiEval.estadoAutorizacionKiwi === 'no_autorizado'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700'
                            : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700';
                        const lbl =
                          kiwiEval.estadoAutorizacionKiwi === 'autorizado'
                            ? '🥝 Autorizado Kiwi'
                            : kiwiEval.estadoAutorizacionKiwi === 'exento'
                            ? '🥝 Apto Kiwi'
                            : kiwiEval.estadoAutorizacionKiwi === 'no_autorizado'
                            ? '✕ No Kiwi'
                            : '⚠ Revisar Kiwi';
                        return (
                          <span
                            title={kiwiEval.autorizadoKiwiDetalle}
                            className={`mt-1 inline-flex items-center px-1.5 py-0.2 rounded-full text-[9px] font-bold ${cls}`}
                          >
                            {lbl}
                          </span>
                        );
                      })()}
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Dosis / Total</span>
                      <span className="font-mono tabular-nums">
                        {labor.dosisPorHa ?? 0} {labor.unidadMedida}/ha
                        {labor.totalInsumoUtilizado ? ` (${labor.totalInsumoUtilizado} ${labor.unidadMedida})` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Total Agua Aplicada</span>
                      {!esMetodoAplicacionNebulizador(labor.metodoAplicacion) && !(totalAguaMostrar && totalAguaMostrar > 0) ? (
                        <strong className="font-semibold text-purple-900 dark:text-purple-300 text-[11px]">
                          Sin mojamiento
                        </strong>
                      ) : (
                        <>
                          <strong className="font-mono text-cyan-950 dark:text-cyan-100 tabular-nums">
                            {totalAguaMostrar !== undefined && totalAguaMostrar > 0 ? `${totalAguaMostrar.toLocaleString('es-CL')} L` : '—'}
                          </strong>
                          {labor.volumenCaldoLHa && labor.volumenCaldoLHa > 0 ? (
                            <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                              ({labor.volumenCaldoLHa} L/ha)
                            </span>
                          ) : null}
                        </>
                      )}
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Carencia SAG</span>
                      <span className="font-bold text-amber-800 dark:text-amber-300">{labor.periodoCarenciaDias || 0} días LMR</span>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Aplicador</span>
                      <strong className="text-stone-900 dark:text-stone-100">{labor.aplicadorNombre || labor.registradoPor}</strong>
                    </div>
                  </div>
                )}

                {/* Detalles técnicos específicos: FERTILIZACIÓN (AL VOLEO / SUELO / FOLIAR) */}
                {isFert && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] p-2.5 bg-amber-50/50 dark:bg-amber-950/40 rounded-xl border border-amber-200/80 dark:border-amber-800/80">
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Producto Comercial</span>
                      <strong className="text-stone-950 dark:text-stone-50 font-semibold">{labor.nombreInsumo || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Composición Química</span>
                      <span className="font-mono font-semibold text-emerald-950 dark:text-emerald-100">
                        {labor.composicionQuimica || 'No especificada'}
                      </span>
                      {(labor.nombreInsumo || labor.composicionQuimica) && (() => {
                        const kiwiEval =
                          typeof labor.autorizadoKiwi === 'boolean' && labor.estadoAutorizacionKiwi
                            ? {
                                autorizadoKiwi: labor.autorizadoKiwi,
                                estadoAutorizacionKiwi: labor.estadoAutorizacionKiwi,
                                autorizadoKiwiDetalle: labor.autorizadoKiwiDetalle || '',
                              }
                            : evaluateAutorizacionKiwiPorTexto(
                                labor.nombreInsumo || '',
                                labor.composicionQuimica || labor.ingredienteActivo || '',
                                'fertilizante'
                              );
                        const cls =
                          kiwiEval.estadoAutorizacionKiwi === 'autorizado'
                            ? 'bg-lime-100 dark:bg-lime-950/60 text-lime-900 dark:text-lime-200 border border-lime-300 dark:border-lime-700'
                            : kiwiEval.estadoAutorizacionKiwi === 'exento'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                            : kiwiEval.estadoAutorizacionKiwi === 'no_autorizado'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700'
                            : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700';
                        const lbl =
                          kiwiEval.estadoAutorizacionKiwi === 'autorizado'
                            ? '🥝 Autorizado Kiwi'
                            : kiwiEval.estadoAutorizacionKiwi === 'exento'
                            ? '🥝 Apto Kiwi'
                            : kiwiEval.estadoAutorizacionKiwi === 'no_autorizado'
                            ? '✕ No Kiwi'
                            : '⚠ Revisar Kiwi';
                        return (
                          <span
                            title={kiwiEval.autorizadoKiwiDetalle}
                            className={`mt-1 inline-flex items-center px-1.5 py-0.2 rounded-full text-[9px] font-bold ${cls}`}
                          >
                            {lbl}
                          </span>
                        );
                      })()}
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Método</span>
                      <strong className="text-amber-950 dark:text-amber-100">{labor.metodoAplicacion || 'Al Voleo Manual'}</strong>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Dosis / Hectárea</span>
                      <span className="font-mono font-bold tabular-nums">
                        {labor.dosisPorHa ?? 0} {labor.unidadMedida || 'Kg'}/ha
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Dosis / Planta</span>
                      <span className="font-mono font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                        {labor.dosisPorPlanta !== undefined
                          ? `${labor.dosisPorPlanta} ${labor.unidadDosisPlanta || 'g/planta'}`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 block text-[10px] uppercase font-bold">Total & Aplicador</span>
                      <span className="font-mono font-bold tabular-nums block">
                        {labor.totalInsumoUtilizado ? `${labor.totalInsumoUtilizado} ${labor.unidadMedida || 'Kg'}` : '—'}
                      </span>
                      <span className="text-[10px] text-stone-600 dark:text-stone-400">{labor.aplicadorNombre || labor.registradoPor}</span>
                    </div>
                  </div>
                )}

                {isRiego && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] p-2.5 bg-blue-50/60 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-800/80">
                    <div>
                      <span className="text-blue-500 block text-[10px] uppercase font-bold">Volumen Extraído</span>
                      <strong className="text-blue-950 dark:text-blue-100 font-mono font-bold">{labor.volumenM3} m³ ({(labor.litrosAgua || (labor.volumenM3 || 0) * 1000).toLocaleString('es-CL')} L)</strong>
                    </div>
                    <div>
                      <span className="text-blue-500 block text-[10px] uppercase font-bold">Duración Bombeo</span>
                      <span className="font-mono text-blue-900 dark:text-blue-200 font-medium">{labor.duracionRiegoHoras} horas</span>
                    </div>
                    <div>
                      <span className="text-blue-500 block text-[10px] uppercase font-bold">Sector</span>
                      <span className="text-blue-900 dark:text-blue-200 font-medium">{labor.sectorRiego || labor.parcelaNombre}</span>
                    </div>
                  </div>
                )}

                {/* Footer del registro */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400 pt-1 border-t border-stone-100 dark:border-stone-800">
                  <div className="flex items-center gap-3 flex-wrap">
                    {labor.aplicadorNombre && (
                      <span>Aplicador: <strong className="text-stone-700 dark:text-stone-300">{labor.aplicadorNombre}</strong></span>
                    )}
                    <span>Registrado por: <strong className="text-stone-600 dark:text-stone-400">{labor.registradoPor}</strong></span>
                    {labor.numeroCarnetSAG && (
                      <span className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold">Carnet: {labor.numeroCarnetSAG}</span>
                    )}
                  </div>
                  {labor.condicionesClimaticas && (
                    <div className="text-stone-500 dark:text-stone-400">
                      Clima: {labor.condicionesClimaticas.temperaturaC}°C · {labor.condicionesClimaticas.velocidadVientoKmH} km/h viento
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: Confirmación Eliminación Labor */}
      {laborToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 dark:bg-black/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-sm border border-stone-200 dark:border-stone-800 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-rose-950 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">Eliminar Registro de Labor</h3>
              <button onClick={() => setLaborToDelete(null)} className="text-rose-200 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-stone-700 dark:text-stone-300">
                ¿Estás seguro de que deseas eliminar esta labor de <strong>{laborToDelete.tipoLabor}</strong> registrada el <strong>{laborToDelete.fecha}</strong> en <strong>{laborToDelete.parcelaNombre}</strong>?
              </p>
              <div className="p-2.5 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 text-[11px]">
                {laborToDelete.descripcion}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setLaborToDelete(null)}
                  className="px-3.5 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/70 cursor-pointer font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteLabor(laborToDelete.id);
                    setLaborToDelete(null);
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

      {/* Lightbox Fotográfico */}
      {galleryPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
          onClick={() => setGalleryPreview(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-stone-950 rounded-2xl border border-stone-800 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-stone-800 text-white">
              <div className="text-xs font-bold truncate pr-4">
                {galleryPreview.title} · Foto {galleryPreview.index + 1} de {galleryPreview.fotos.length}
              </div>
              <button
                type="button"
                onClick={() => setGalleryPreview(null)}
                className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative flex items-center justify-center bg-black min-h-[300px] max-h-[75vh]">
              <img
                src={galleryPreview.fotos[galleryPreview.index]}
                alt="Evidencia ampliada"
                className="max-h-[75vh] w-auto object-contain"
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
                    className="absolute left-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white cursor-pointer"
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
                    className="absolute right-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white cursor-pointer"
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
