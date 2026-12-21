import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Grid,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { Parcela, SectorRiego } from '../types/campo';
import { getSectorRealColor } from '../utils/sectoresPlanoReal';

interface MatrizCuartelesSectoresPanelProps {
  parcelas: Parcela[];
  sectores: SectorRiego[];
  canEdit?: boolean;
  onUpdateParcela?: (parcela: Parcela) => void;
  onOpenMapa?: () => void;
  defaultCollapsed?: boolean;
  titulo?: string;
}

function getAssignedSectorIds(parcela: Parcela): string[] {
  if (Array.isArray(parcela.sectoresRiego)) {
    return Array.from(
      new Set(
        parcela.sectoresRiego
          .map((s) => String(s).trim())
          .filter((s) => s.length > 0)
      )
    );
  }
  if (
    typeof parcela.sectorRiegoNumero === 'number' &&
    Number.isFinite(parcela.sectorRiegoNumero) &&
    parcela.sectorRiegoNumero > 0
  ) {
    return [String(parcela.sectorRiegoNumero)];
  }
  return [];
}

function getPrimaryNumericSector(ids: (number | string)[]): number {
  for (const id of ids) {
    const n = Number(id);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return 0;
}

export const MatrizCuartelesSectoresPanel: React.FC<MatrizCuartelesSectoresPanelProps> = ({
  parcelas,
  sectores,
  canEdit = true,
  onUpdateParcela,
  onOpenMapa,
  defaultCollapsed = false,
  titulo = 'Asignación Rápida Cuartel ↔ Sector de Riego',
}) => {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const editable = Boolean(canEdit && onUpdateParcela);

  const stats = useMemo(() => {
    const bySector = new Map<
      string,
      { haAsignadas: number; count: number; tieneCompartidos: boolean }
    >();

    for (const s of sectores) {
      bySector.set(String(s.id), {
        haAsignadas: 0,
        count: 0,
        tieneCompartidos: false,
      });
    }

    let sinAsignar = 0;
    let haSinAsignar = 0;
    let haTotalCuarteles = 0;

    for (const p of parcelas) {
      const ha = Number(p.superficieHa) || 0;
      haTotalCuarteles += ha;
      const assigned = getAssignedSectorIds(p).filter((id) => bySector.has(id));
      if (assigned.length === 0) {
        sinAsignar += 1;
        haSinAsignar += ha;
        continue;
      }
      const compartido = assigned.length > 1;
      for (const sid of assigned) {
        const current = bySector.get(sid);
        if (!current) continue;
        current.haAsignadas += ha;
        current.count += 1;
        if (compartido) current.tieneCompartidos = true;
      }
    }

    const haTotalSectores = sectores.reduce((acc, s) => acc + (Number(s.ha) || 0), 0);
    return {
      bySector,
      sinAsignar,
      haSinAsignar: Number(haSinAsignar.toFixed(2)),
      haTotalCuarteles: Number(haTotalCuarteles.toFixed(2)),
      haTotalSectores: Number(haTotalSectores.toFixed(2)),
    };
  }, [parcelas, sectores]);

  const handleToggle = (parcela: Parcela, sectorId: number | string) => {
    if (!editable || !onUpdateParcela) return;
    const targetStr = String(sectorId);
    const currentStrs = getAssignedSectorIds(parcela);
    const exists = currentStrs.includes(targetStr);

    const nextStrs = exists
      ? currentStrs.filter((id) => id !== targetStr)
      : [...currentStrs, targetStr];

    const nextTyped: (number | string)[] = nextStrs.map((s) => {
      const matched = sectores.find((sec) => String(sec.id) === s);
      if (matched) return matched.id;
      const num = Number(s);
      return Number.isInteger(num) && String(num) === s ? num : s;
    });

    onUpdateParcela({
      ...parcela,
      sectoresRiego: nextTyped,
      sectorRiegoNumero: getPrimaryNumericSector(nextTyped),
    });
  };

  if (sectores.length === 0) {
    return null;
  }

  return (
    <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs overflow-hidden">
      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          className="flex items-start sm:items-center gap-2.5 text-left cursor-pointer group min-w-0"
        >
          <div className="p-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 text-cyan-700 dark:text-cyan-400 shrink-0">
            <Grid className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {titulo}
              </h2>
              {stats.sinAsignar > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <AlertTriangle className="w-3 h-3" />
                  {stats.sinAsignar} sin asignar
                </span>
              ) : parcelas.length > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <CheckCircle2 className="w-3 h-3" />
                  Todos asignados
                </span>
              ) : null}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              {parcelas.length} cuarteles ({stats.haTotalCuarteles.toFixed(2)} ha) frente a{' '}
              {sectores.length} sectores del plano ({stats.haTotalSectores.toFixed(2)} ha). Toca una celda para vincular.
            </p>
          </div>
          <span className="ml-auto sm:ml-1 text-stone-400 group-hover:text-stone-700 dark:group-hover:text-stone-200 transition-colors shrink-0">
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenMapa && (
            <button
              type="button"
              onClick={onOpenMapa}
              className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-[11px] font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
              <span>Ver mapa</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-[11px] font-semibold text-stone-600 dark:text-stone-300 cursor-pointer"
          >
            {isCollapsed ? 'Mostrar matriz' : 'Ocultar'}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="border-t border-stone-200 dark:border-stone-800">
          {parcelas.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
              Aún no hay cuarteles registrados para vincular a los sectores de riego.
            </div>
          ) : (
            <>
              {/* Vista Escritorio: Matriz en tabla */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-stone-50 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800">
                      <th className="p-3 text-left font-bold text-stone-700 dark:text-stone-200 min-w-[210px]">
                        Cuartel
                      </th>
                      <th className="p-3 text-right font-bold text-stone-600 dark:text-stone-300 w-24">
                        Sup. (ha)
                      </th>
                      {sectores.map((sec) => {
                        const color = getSectorRealColor(sec);
                        return (
                          <th
                            key={sec.id}
                            className="p-3 text-center font-bold text-stone-800 dark:text-stone-100 min-w-[116px]"
                          >
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span
                                className="px-2 py-0.5 rounded-md text-white text-[11px] font-extrabold shadow-2xs"
                                style={{ backgroundColor: color }}
                              >
                                Sector {sec.id}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-stone-500 dark:text-stone-400 font-semibold">
                                {(Number(sec.ha) || 0).toFixed(2)} ha
                              </span>
                            </div>
                          </th>
                        );
                      })}
                      <th className="p-3 text-center font-bold text-stone-600 dark:text-stone-300 w-28">
                        Estado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {parcelas.map((parcela) => {
                      const assigned = getAssignedSectorIds(parcela);
                      const matchedCount = assigned.filter((id) =>
                        sectores.some((s) => String(s.id) === id)
                      ).length;

                      return (
                        <tr
                          key={parcela.id}
                          className="hover:bg-stone-50/70 dark:hover:bg-stone-800/40 transition-colors"
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                                style={{ backgroundColor: parcela.colorHex || '#16a34a' }}
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-stone-900 dark:text-stone-100 truncate">
                                  {parcela.codigoCuartel} · {parcela.nombre}
                                </div>
                                <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                                  {parcela.variedad || 'Sin variedad'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="p-3 text-right font-mono tabular-nums font-bold text-stone-700 dark:text-stone-200">
                            {(Number(parcela.superficieHa) || 0).toFixed(2)}
                          </td>
                          {sectores.map((sec) => {
                            const active = assigned.includes(String(sec.id));
                            const color = getSectorRealColor(sec);
                            return (
                              <td key={sec.id} className="p-2 text-center">
                                <button
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => handleToggle(parcela, sec.id)}
                                  aria-pressed={active}
                                  aria-label={`${active ? 'Quitar' : 'Asignar'} ${parcela.codigoCuartel} ${active ? 'de' : 'a'} ${sec.nombre}`}
                                  className={`w-10 h-10 mx-auto rounded-xl border inline-flex items-center justify-center transition-all ${
                                    editable ? 'cursor-pointer hover:scale-[1.04]' : 'cursor-default opacity-80'
                                  } ${
                                    active
                                      ? 'text-white border-transparent shadow-xs'
                                      : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-300 dark:text-stone-600 hover:border-stone-400 dark:hover:border-stone-500'
                                  }`}
                                  style={active ? { backgroundColor: color } : undefined}
                                >
                                  <Check className={`w-4 h-4 ${active ? 'opacity-100' : 'opacity-25'}`} />
                                </button>
                              </td>
                            );
                          })}
                          <td className="p-3 text-center">
                            {matchedCount === 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                                Sin asignar
                              </span>
                            ) : matchedCount === 1 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
                                Asignado
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 dark:bg-cyan-950/70 text-cyan-800 dark:text-cyan-300">
                                {matchedCount} sectores
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-stone-50/90 dark:bg-stone-800/80 border-t border-stone-200 dark:border-stone-700">
                      <td className="p-3 font-bold text-stone-800 dark:text-stone-100">
                        Comparativa vs plano real
                        <span className="block text-[10px] font-normal text-stone-500 dark:text-stone-400">
                          Suma de cuarteles asignados / ha del plano
                        </span>
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums font-extrabold text-stone-900 dark:text-stone-100">
                        {stats.haTotalCuarteles.toFixed(2)}
                      </td>
                      {sectores.map((sec) => {
                        const info = stats.bySector.get(String(sec.id)) || {
                          haAsignadas: 0,
                          count: 0,
                          tieneCompartidos: false,
                        };
                        const planoHa = Number(sec.ha) || 0;
                        const diff = Number((info.haAsignadas - planoHa).toFixed(2));
                        const absDiff = Math.abs(diff);

                        let badgeClass =
                          'bg-stone-200/80 dark:bg-stone-700 text-stone-600 dark:text-stone-300';
                        let badgeText = `${planoHa.toFixed(2)} ha plano`;
                        if (planoHa > 0) {
                          if (info.count === 0) {
                            badgeClass =
                              'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300';
                            badgeText = `Sin cuarteles`;
                          } else if (absDiff <= 0.1) {
                            badgeClass =
                              'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300';
                            badgeText = `Cuadra`;
                          } else if (diff < 0) {
                            badgeClass =
                              'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300';
                            badgeText = `Falta ${absDiff.toFixed(2)} ha`;
                          } else {
                            badgeClass =
                              'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300';
                            badgeText = `+${diff.toFixed(2)} ha`;
                          }
                        }

                        return (
                          <td key={sec.id} className="p-2.5 text-center align-top">
                            <div className="font-mono tabular-nums font-extrabold text-stone-900 dark:text-stone-100">
                              {info.haAsignadas.toFixed(2)}
                              {info.tieneCompartidos ? '*' : ''} ha
                            </div>
                            <div className="text-[10px] text-stone-500 dark:text-stone-400">
                              {info.count} {info.count === 1 ? 'cuartel' : 'cuarteles'}
                            </div>
                            <span
                              className={`mt-1 inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}`}
                            >
                              {badgeText}
                            </span>
                          </td>
                        );
                      })}
                      <td className="p-3 text-center align-top">
                        {stats.sinAsignar > 0 ? (
                          <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                            {stats.haSinAsignar.toFixed(2)} ha
                            <span className="block font-normal">pendientes</span>
                          </div>
                        ) : (
                          <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            100%
                            <span className="block font-normal">cubierto</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Vista Móvil: Tarjetas apiladas con áreas táctiles ≥ 44px */}
              <div className="md:hidden divide-y divide-stone-100 dark:divide-stone-800">
                {parcelas.map((parcela) => {
                  const assigned = getAssignedSectorIds(parcela);
                  const matchedCount = assigned.filter((id) =>
                    sectores.some((s) => String(s.id) === id)
                  ).length;

                  return (
                    <div key={parcela.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                            style={{ backgroundColor: parcela.colorHex || '#16a34a' }}
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-stone-900 dark:text-stone-100 truncate">
                              {parcela.codigoCuartel} · {parcela.nombre}
                            </div>
                            <div className="text-[10px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                              {(Number(parcela.superficieHa) || 0).toFixed(2)} ha ·{' '}
                              {parcela.variedad || 'Sin variedad'}
                            </div>
                          </div>
                        </div>
                        {matchedCount === 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 shrink-0">
                            Sin asignar
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {sectores.map((sec) => {
                          const active = assigned.includes(String(sec.id));
                          const color = getSectorRealColor(sec);
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              disabled={!editable}
                              onClick={() => handleToggle(parcela, sec.id)}
                              aria-pressed={active}
                              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                                editable ? 'cursor-pointer' : 'cursor-default opacity-80'
                              } ${
                                active
                                  ? 'text-white border-transparent shadow-xs'
                                  : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                              }`}
                              style={active ? { backgroundColor: color } : undefined}
                            >
                              <span className="truncate">
                                S{sec.id} · {(Number(sec.ha) || 0).toFixed(2)} ha
                              </span>
                              <Check className={`w-4 h-4 shrink-0 ${active ? 'opacity-100' : 'opacity-20'}`} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className="p-3.5 bg-stone-50 dark:bg-stone-800/60 space-y-2">
                  <div className="text-[11px] font-bold text-stone-700 dark:text-stone-200">
                    Resumen asignado vs plano real
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {sectores.map((sec) => {
                      const info = stats.bySector.get(String(sec.id)) || {
                        haAsignadas: 0,
                        count: 0,
                        tieneCompartidos: false,
                      };
                      const planoHa = Number(sec.ha) || 0;
                      const diff = Number((info.haAsignadas - planoHa).toFixed(2));
                      const color = getSectorRealColor(sec);

                      return (
                        <div
                          key={sec.id}
                          className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 font-bold text-stone-800 dark:text-stone-100">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            Sector {sec.id}
                          </div>
                          <div className="font-mono tabular-nums text-stone-700 dark:text-stone-200 mt-1">
                            {info.haAsignadas.toFixed(2)} / {planoHa.toFixed(2)} ha
                          </div>
                          <div
                            className={`text-[10px] font-semibold mt-0.5 ${
                              info.count === 0 || diff < -0.1
                                ? 'text-amber-700 dark:text-amber-400'
                                : diff > 0.1
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {info.count === 0
                              ? 'Sin cuarteles'
                              : Math.abs(diff) <= 0.1
                              ? 'Cuadra'
                              : diff < 0
                              ? `Falta ${Math.abs(diff).toFixed(2)} ha`
                              : `Excede ${diff.toFixed(2)} ha`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="px-4 py-2.5 bg-stone-50/70 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 text-[10px] text-stone-500 dark:text-stone-400 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Los cambios se guardan y sincronizan automáticamente con la nube. Un cuartel puede pertenecer a más de un sector (* indica superficie compartida).
                </span>
                {!editable && (
                  <span className="font-semibold text-stone-600 dark:text-stone-300">
                    Modo solo lectura
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
