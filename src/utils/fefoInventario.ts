import {
  InsumoInventario,
  LoteConsumidoRef,
  LoteInsumoBodega,
  OrdenTrabajoFitosanitaria,
  ProductoItemOrden,
} from '../types/campo';
import { roundAgroDecimal } from './numberPrecision';
import { getStockMinimoEnUnidadPrincipal } from './alertasHuerto';
import {
  diasHastaVencimientoProducto,
  formatProductDateLabel,
  isProductoSinVencimiento,
  parseExpirationEndTimestamp,
} from './productDates';

export interface LoteFefoEvaluado extends LoteInsumoBodega {
  insumoId: string;
  diasRestantes: number | null;
  vencido: boolean;
  proximoAVencer: boolean;
  tsVencimiento: number | null;
}

export interface EvaluacionFefoProducto {
  insumoPrincipal: InsumoInventario | null;
  lotesOrdenados: LoteFefoEvaluado[];
  lotesValidosConStock: LoteFefoEvaluado[];
  lotesVencidosConStock: LoteFefoEvaluado[];
  lotePrincipalFefo: LoteFefoEvaluado | null;
  stockValidoDisponible: number;
  stockVencidoDisponible: number;
  stockTotalDisponible: number;
  tieneVencidosConStock: boolean;
  tieneProximoAVencer: boolean;
  estaBloqueadoPorVencimiento: boolean;
  motivoBloqueo?: string;
  stockValidoInsuficiente: boolean;
  planDeduccion: LoteConsumidoRef[];
}

export function getDiasVencimientoLote(
  lote: Pick<LoteInsumoBodega, 'fechaVencimiento' | 'sinVencimiento'>
): number | null {
  return diasHastaVencimientoProducto({
    fechaVencimiento: lote.fechaVencimiento,
    sinVencimiento: lote.sinVencimiento,
  });
}

export function isLoteVencido(
  lote: Pick<LoteInsumoBodega, 'fechaVencimiento' | 'sinVencimiento'>
): boolean {
  const dias = getDiasVencimientoLote(lote);
  return dias !== null && dias < 0;
}

export function getLotesEfectivosInsumo(item: InsumoInventario): LoteInsumoBodega[] {
  if (Array.isArray(item.lotes) && item.lotes.length > 0) {
    return item.lotes.map((l, idx) => {
      const hasFab = Boolean(!l.sinElaboracion && l.fechaElaboracion && l.fechaElaboracion.trim());
      return {
        ...l,
        id: l.id || `${item.id}-lote-${idx + 1}`,
        codigoLote: (l.codigoLote || '').trim() || item.lote || `LT-${idx + 1}`,
        sinElaboracion: l.sinElaboracion === true || !hasFab,
        fechaElaboracion: hasFab ? l.fechaElaboracion!.trim() : undefined,
        sinVencimiento:
          l.sinVencimiento === true || !(l.fechaVencimiento && l.fechaVencimiento.trim()),
        fechaVencimiento:
          l.sinVencimiento === true || !(l.fechaVencimiento && l.fechaVencimiento.trim())
            ? undefined
            : l.fechaVencimiento.trim(),
        stockActual: Math.max(0, roundAgroDecimal(Number(l.stockActual) || 0, 4)),
      };
    });
  }

  const sinVenc = isProductoSinVencimiento(item);
  const hasFab = Boolean(!item.sinElaboracion && item.fechaElaboracion && item.fechaElaboracion.trim());
  const sinElab = item.sinElaboracion === true || !hasFab;
  return [
    {
      id: `${item.id}-lote-base`,
      codigoLote: (item.lote || '').trim() || 'LOTE-BASE',
      sinElaboracion: sinElab,
      fechaElaboracion: sinElab ? undefined : item.fechaElaboracion!.trim(),
      fechaVencimiento: sinVenc ? undefined : item.fechaVencimiento,
      sinVencimiento: sinVenc,
      stockActual: Math.max(0, roundAgroDecimal(Number(item.stockActual) || 0, 4)),
    },
  ];
}

function enrichLote(lote: LoteInsumoBodega, insumoId: string): LoteFefoEvaluado {
  const sinVenc = lote.sinVencimiento === true || !(lote.fechaVencimiento && lote.fechaVencimiento.trim());
  const dias = sinVenc ? null : getDiasVencimientoLote(lote);
  const vencido = dias !== null && dias < 0;
  const proximoAVencer = dias !== null && dias >= 0 && dias <= 30;
  const tsVencimiento = sinVenc ? null : parseExpirationEndTimestamp(lote.fechaVencimiento);
  return {
    ...lote,
    insumoId,
    sinVencimiento: sinVenc,
    fechaVencimiento: sinVenc ? undefined : lote.fechaVencimiento,
    diasRestantes: dias,
    vencido,
    proximoAVencer,
    tsVencimiento,
  };
}

/**
 * Ordena lotes bajo criterio FEFO:
 * 1) Vigentes con stock > 0 ordenados por fecha de vencimiento más próxima (sin vencimiento al final de este bloque)
 * 2) Vigentes con stock 0
 * 3) Vencidos con stock > 0 (para alerta / bloqueo, nunca para consumo FEFO automático)
 * 4) Vencidos con stock 0
 */
export function ordenarLotesFefo(
  lotes: LoteInsumoBodega[],
  insumoId = ''
): LoteFefoEvaluado[] {
  const enriched = lotes.map((l) => enrichLote(l, insumoId));
  return enriched.sort((a, b) => {
    const tier = (x: LoteFefoEvaluado) => {
      if (!x.vencido && x.stockActual > 0) return 0;
      if (!x.vencido && x.stockActual <= 0) return 1;
      if (x.vencido && x.stockActual > 0) return 2;
      return 3;
    };
    const ta = tier(a);
    const tb = tier(b);
    if (ta !== tb) return ta - tb;

    const tsA = a.tsVencimiento ?? Number.POSITIVE_INFINITY;
    const tsB = b.tsVencimiento ?? Number.POSITIVE_INFINITY;
    if (tsA !== tsB) return tsA - tsB;

    return a.codigoLote.localeCompare(b.codigoLote, 'es');
  });
}

function getInsumosRelacionadosFefo(
  inventario: InsumoInventario[],
  insumoId: string
): InsumoInventario[] {
  const principal = inventario.find((i) => i.id === insumoId);
  if (!principal) return [];
  const normName = principal.nombreComercial.trim().toLowerCase();
  const catBodega = principal.categoriaBodega || 'fitosanitario';
  const unit = (principal.unidad || '').trim().toLowerCase();

  const hermanos = inventario.filter(
    (other) =>
      other.id !== principal.id &&
      (other.categoriaBodega || 'fitosanitario') === catBodega &&
      other.nombreComercial.trim().toLowerCase() === normName &&
      (other.unidad || '').trim().toLowerCase() === unit
  );

  return [principal, ...hermanos];
}

export function evaluarFefoProducto(
  inventario: InsumoInventario[],
  insumoId: string,
  cantidadRequerida = 0
): EvaluacionFefoProducto {
  const relacionados = getInsumosRelacionadosFefo(inventario, insumoId);
  const principal = relacionados[0] || null;

  if (!principal) {
    return {
      insumoPrincipal: null,
      lotesOrdenados: [],
      lotesValidosConStock: [],
      lotesVencidosConStock: [],
      lotePrincipalFefo: null,
      stockValidoDisponible: 0,
      stockVencidoDisponible: 0,
      stockTotalDisponible: 0,
      tieneVencidosConStock: false,
      tieneProximoAVencer: false,
      estaBloqueadoPorVencimiento: false,
      stockValidoInsuficiente: false,
      planDeduccion: [],
    };
  }

  const allEnriched: LoteFefoEvaluado[] = [];
  for (const ins of relacionados) {
    const rawLotes = getLotesEfectivosInsumo(ins);
    for (const lot of rawLotes) {
      allEnriched.push(enrichLote(lot, ins.id));
    }
  }

  const lotesOrdenados = [...allEnriched].sort((a, b) => {
    const tier = (x: LoteFefoEvaluado) => {
      if (!x.vencido && x.stockActual > 0) return 0;
      if (!x.vencido && x.stockActual <= 0) return 1;
      if (x.vencido && x.stockActual > 0) return 2;
      return 3;
    };
    const ta = tier(a);
    const tb = tier(b);
    if (ta !== tb) return ta - tb;

    const tsA = a.tsVencimiento ?? Number.POSITIVE_INFINITY;
    const tsB = b.tsVencimiento ?? Number.POSITIVE_INFINITY;
    if (tsA !== tsB) return tsA - tsB;

    if (a.insumoId === principal.id && b.insumoId !== principal.id) return -1;
    if (b.insumoId === principal.id && a.insumoId !== principal.id) return 1;
    return a.codigoLote.localeCompare(b.codigoLote, 'es');
  });

  const lotesValidosConStock = lotesOrdenados.filter((l) => !l.vencido && l.stockActual > 0);
  const lotesVencidosConStock = lotesOrdenados.filter((l) => l.vencido && l.stockActual > 0);

  const stockValidoDisponible = roundAgroDecimal(
    lotesValidosConStock.reduce((s, l) => s + l.stockActual, 0),
    4
  );
  const stockVencidoDisponible = roundAgroDecimal(
    lotesVencidosConStock.reduce((s, l) => s + l.stockActual, 0),
    4
  );
  const stockTotalDisponible = roundAgroDecimal(stockValidoDisponible + stockVencidoDisponible, 4);

  const lotePrincipalFefo = lotesValidosConStock[0] || lotesOrdenados[0] || null;
  const reqClean = Math.max(0, roundAgroDecimal(Number(cantidadRequerida) || 0, 4));
  const stockValidoInsuficiente = reqClean > 0 && stockValidoDisponible < reqClean;

  const todosLotesVencidosSinStock =
    stockTotalDisponible === 0 && lotesOrdenados.length > 0 && lotesOrdenados.every((l) => l.vencido);

  let estaBloqueadoPorVencimiento = false;
  let motivoBloqueo: string | undefined;

  if (lotesVencidosConStock.length > 0 && stockValidoDisponible <= 0) {
    estaBloqueadoPorVencimiento = true;
    const lotesTxt = lotesVencidosConStock
      .map(
        (l) =>
          `${l.codigoLote} (venc. ${formatProductDateLabel(l.fechaVencimiento)})`
      )
      .join(', ');
    motivoBloqueo = `Producto vencido en bodega (${principal.nombreComercial}): el stock disponible (${stockVencidoDisponible} ${principal.unidad}) corresponde exclusivamente a lote(s) vencido(s): ${lotesTxt}.`;
  } else if (lotesVencidosConStock.length > 0 && reqClean > stockValidoDisponible) {
    estaBloqueadoPorVencimiento = true;
    motivoBloqueo = `No se puede autorizar "${principal.nombreComercial}": se requieren ${reqClean} ${principal.unidad}, pero solo hay ${stockValidoDisponible} ${principal.unidad} vigente(s) (los ${stockVencidoDisponible} ${principal.unidad} restantes están vencidos).`;
  } else if (todosLotesVencidosSinStock) {
    estaBloqueadoPorVencimiento = true;
    motivoBloqueo = `Producto vencido (${principal.nombreComercial}): el lote registrado está vencido y sin stock vigente. Ingrese un nuevo lote vigente en Bodega antes de autorizar.`;
  }

  // Calcular plan de deducción FEFO (únicamente sobre lotes vigentes con stock)
  const planDeduccion: LoteConsumidoRef[] = [];
  let pendiente = reqClean;
  if (pendiente > 0 && !estaBloqueadoPorVencimiento) {
    for (const lote of lotesValidosConStock) {
      if (pendiente <= 0) break;
      const tomar = roundAgroDecimal(Math.min(pendiente, lote.stockActual), 4);
      if (tomar > 0) {
        planDeduccion.push({
          insumoId: lote.insumoId,
          loteId: lote.id,
          codigoLote: lote.codigoLote,
          fechaVencimiento: lote.fechaVencimiento,
          cantidad: tomar,
        });
        pendiente = roundAgroDecimal(pendiente - tomar, 4);
      }
    }
    // Si aún queda remanente sin cubrir (stock insuficiente no vencido), asignarlo al lote FEFO principal o producto base
    if (pendiente > 0 && lotesVencidosConStock.length === 0) {
      const fallbackLote = lotesValidosConStock[0] || lotesOrdenados.find((l) => !l.vencido);
      if (fallbackLote) {
        const existingIdx = planDeduccion.findIndex(
          (p) => p.insumoId === fallbackLote.insumoId && p.loteId === fallbackLote.id
        );
        if (existingIdx >= 0) {
          planDeduccion[existingIdx] = {
            ...planDeduccion[existingIdx],
            cantidad: roundAgroDecimal(planDeduccion[existingIdx].cantidad + pendiente, 4),
          };
        } else {
          planDeduccion.push({
            insumoId: fallbackLote.insumoId,
            loteId: fallbackLote.id,
            codigoLote: fallbackLote.codigoLote,
            fechaVencimiento: fallbackLote.fechaVencimiento,
            cantidad: pendiente,
          });
        }
      }
    }
  }

  return {
    insumoPrincipal: principal,
    lotesOrdenados,
    lotesValidosConStock,
    lotesVencidosConStock,
    lotePrincipalFefo,
    stockValidoDisponible,
    stockVencidoDisponible,
    stockTotalDisponible,
    tieneVencidosConStock: lotesVencidosConStock.length > 0,
    tieneProximoAVencer: lotesValidosConStock.some((l) => l.proximoAVencer),
    estaBloqueadoPorVencimiento,
    motivoBloqueo,
    stockValidoInsuficiente,
    planDeduccion,
  };
}

export function sincronizarResumenLotesInsumo(item: InsumoInventario): InsumoInventario {
  if (!Array.isArray(item.lotes) || item.lotes.length === 0) {
    return item;
  }

  const lotesLimpios = item.lotes.map((l, idx) => {
    const hasFab = Boolean(!l.sinElaboracion && l.fechaElaboracion && l.fechaElaboracion.trim());
    return {
      ...l,
      id: l.id || `${item.id}-lote-${idx + 1}`,
      codigoLote: (l.codigoLote || '').trim() || `LT-${idx + 1}`,
      sinElaboracion: l.sinElaboracion === true || !hasFab,
      fechaElaboracion: hasFab ? l.fechaElaboracion!.trim() : undefined,
      stockActual: Math.max(0, roundAgroDecimal(Number(l.stockActual) || 0, 4)),
      sinVencimiento:
        l.sinVencimiento === true || !(l.fechaVencimiento && l.fechaVencimiento.trim()),
      fechaVencimiento:
        l.sinVencimiento === true || !(l.fechaVencimiento && l.fechaVencimiento.trim())
          ? undefined
          : l.fechaVencimiento.trim(),
    };
  });

  const ordenados = ordenarLotesFefo(lotesLimpios, item.id);
  const resumen =
    ordenados.find((l) => !l.vencido && l.stockActual > 0) ||
    ordenados.find((l) => l.stockActual > 0) ||
    ordenados[0];

  const totalStock = roundAgroDecimal(
    lotesLimpios.reduce((acc, l) => acc + l.stockActual, 0),
    4
  );
  const fallbackFab =
    lotesLimpios.find((l) => !l.sinElaboracion && l.fechaElaboracion && l.fechaElaboracion.trim() && l.stockActual > 0)
      ?.fechaElaboracion?.trim() ||
    lotesLimpios.find((l) => !l.sinElaboracion && l.fechaElaboracion && l.fechaElaboracion.trim())
      ?.fechaElaboracion?.trim();
  const resumenFab = resumen && !resumen.sinElaboracion ? resumen.fechaElaboracion?.trim() : undefined;
  const finalFab = resumenFab || fallbackFab || undefined;

  return {
    ...item,
    stockActual: totalStock,
    lotes: lotesLimpios,
    lote: resumen?.codigoLote || item.lote,
    sinElaboracion: !finalFab,
    fechaElaboracion: finalFab,
    sinVencimiento: resumen ? resumen.sinVencimiento : item.sinVencimiento,
    fechaVencimiento: resumen
      ? resumen.sinVencimiento
        ? undefined
        : resumen.fechaVencimiento
      : item.fechaVencimiento,
    alertaStockOculta:
      getStockMinimoEnUnidadPrincipal(item) > 0 && totalStock > getStockMinimoEnUnidadPrincipal(item)
        ? false
        : item.alertaStockOculta,
  };
}

/**
 * Mantiene `item.lotes` estrictamente sincronizado cuando `stockActual` cambia
 * de manera directa (reposición rápida, edición manual o ajuste de alerta).
 */
export function sincronizarStockTotalConLotes(
  item: InsumoInventario,
  nuevoStock: number
): InsumoInventario {
  const target = Math.max(0, roundAgroDecimal(Number(nuevoStock) || 0, 4));
  if (!Array.isArray(item.lotes) || item.lotes.length === 0) {
    return {
      ...item,
      stockActual: target,
      alertaStockOculta:
        getStockMinimoEnUnidadPrincipal(item) > 0 && target > getStockMinimoEnUnidadPrincipal(item)
          ? false
          : item.alertaStockOculta,
    };
  }

  const nextLotes = item.lotes.map((l) => ({
    ...l,
    stockActual: Math.max(0, roundAgroDecimal(Number(l.stockActual) || 0, 4)),
  }));

  if (nextLotes.length === 1) {
    nextLotes[0].stockActual = target;
    return sincronizarResumenLotesInsumo({
      ...item,
      lotes: nextLotes,
    });
  }

  const sumActual = roundAgroDecimal(
    nextLotes.reduce((acc, l) => acc + l.stockActual, 0),
    4
  );
  const delta = roundAgroDecimal(target - sumActual, 4);

  if (delta > 0) {
    const ordenados = ordenarLotesFefo(nextLotes, item.id);
    const preferredId = ordenados[0]?.id;
    const idx = nextLotes.findIndex((l) => l.id === preferredId);
    const targetIdx = idx >= 0 ? idx : 0;
    nextLotes[targetIdx].stockActual = roundAgroDecimal(
      nextLotes[targetIdx].stockActual + delta,
      4
    );
  } else if (delta < 0) {
    let restante = Math.abs(delta);
    const ordenados = ordenarLotesFefo(nextLotes, item.id);
    for (const cand of ordenados) {
      if (restante <= 0) break;
      const idx = nextLotes.findIndex((l) => l.id === cand.id);
      if (idx >= 0 && nextLotes[idx].stockActual > 0) {
        const deduct = Math.min(nextLotes[idx].stockActual, restante);
        nextLotes[idx].stockActual = roundAgroDecimal(
          nextLotes[idx].stockActual - deduct,
          4
        );
        restante = roundAgroDecimal(restante - deduct, 4);
      }
    }
  }

  return sincronizarResumenLotesInsumo({
    ...item,
    lotes: nextLotes,
  });
}

export function agregarNuevoLoteAInsumo(
  item: InsumoInventario,
  nuevoLote: Omit<LoteInsumoBodega, 'id'> & { id?: string }
): InsumoInventario {
  const existentes = getLotesEfectivosInsumo(item);
  const sinVencNuevo =
    nuevoLote.sinVencimiento === true ||
    !(nuevoLote.fechaVencimiento && nuevoLote.fechaVencimiento.trim());
  const vencNuevo = sinVencNuevo ? undefined : nuevoLote.fechaVencimiento!.trim();
  const sinElabNuevo =
    nuevoLote.sinElaboracion === true ||
    !(nuevoLote.fechaElaboracion && nuevoLote.fechaElaboracion.trim());
  const fabNuevo = sinElabNuevo ? undefined : nuevoLote.fechaElaboracion!.trim();
  const codigoClean =
    (nuevoLote.codigoLote || '').trim() ||
    `LT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;
  const qty = Math.max(0, roundAgroDecimal(Number(nuevoLote.stockActual) || 0, 4));
  const hoyIso = new Date().toISOString().split('T')[0];

  // Si existe un lote sin stock 'LOTE-BASE' vacío por defecto, reemplazarlo limpia visualmente
  const filtradosBase = existentes.filter(
    (l) => !(l.codigoLote === 'LOTE-BASE' && l.stockActual <= 0)
  );

  const matchIdx = filtradosBase.findIndex(
    (l) =>
      l.codigoLote.trim().toLowerCase() === codigoClean.toLowerCase() &&
      (l.fechaVencimiento || '') === (vencNuevo || '') &&
      Boolean(l.sinVencimiento) === sinVencNuevo
  );

  let nextLotes: LoteInsumoBodega[];
  if (matchIdx >= 0) {
    nextLotes = filtradosBase.map((l, idx) =>
      idx === matchIdx
        ? {
            ...l,
            stockActual: roundAgroDecimal(l.stockActual + qty, 4),
            sinElaboracion: sinElabNuevo && Boolean(l.sinElaboracion || !l.fechaElaboracion),
            fechaElaboracion: fabNuevo || (l.sinElaboracion ? undefined : l.fechaElaboracion),
            fechaIngreso: nuevoLote.fechaIngreso || l.fechaIngreso || hoyIso,
          }
        : l
    );
  } else {
    const added: LoteInsumoBodega = {
      id: nuevoLote.id || `lot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      codigoLote: codigoClean,
      sinElaboracion: sinElabNuevo,
      fechaElaboracion: fabNuevo,
      fechaVencimiento: vencNuevo,
      sinVencimiento: sinVencNuevo,
      stockActual: qty,
      fechaIngreso: nuevoLote.fechaIngreso || hoyIso,
      observaciones: nuevoLote.observaciones,
    };
    nextLotes = [...filtradosBase, added];
  }

  return sincronizarResumenLotesInsumo({
    ...item,
    lotes: nextLotes,
  });
}

export function aplicarDeduccionFefoInventario(
  inventario: InsumoInventario[],
  lotesConsumidos: LoteConsumidoRef[]
): InsumoInventario[] {
  if (!lotesConsumidos || lotesConsumidos.length === 0) return inventario;

  const porInsumo = new Map<string, LoteConsumidoRef[]>();
  for (const ref of lotesConsumidos) {
    if (!ref.insumoId || !(ref.cantidad > 0)) continue;
    const list = porInsumo.get(ref.insumoId) || [];
    list.push(ref);
    porInsumo.set(ref.insumoId, list);
  }

  return inventario.map((item) => {
    const refs = porInsumo.get(item.id);
    if (!refs || refs.length === 0) return item;

    const currentLotes = getLotesEfectivosInsumo(item).map((l) => ({ ...l }));
    let totalDescontadoReal = 0;

    for (const ref of refs) {
      let restante = roundAgroDecimal(ref.cantidad, 4);
      totalDescontadoReal = roundAgroDecimal(totalDescontadoReal + restante, 4);

      const targetIdx = currentLotes.findIndex(
        (l) =>
          (ref.loteId && l.id === ref.loteId) ||
          (ref.codigoLote && l.codigoLote.trim().toLowerCase() === ref.codigoLote.trim().toLowerCase())
      );

      if (targetIdx >= 0) {
        const avail = currentLotes[targetIdx].stockActual;
        const deduct = Math.min(avail, restante);
        currentLotes[targetIdx].stockActual = roundAgroDecimal(avail - deduct, 4);
        restante = roundAgroDecimal(restante - deduct, 4);
      }

      if (restante > 0) {
        // Si faltó cubrir en el lote objetivo, intentar con lotes vigentes ordenados FEFO
        const ordenados = ordenarLotesFefo(currentLotes, item.id).filter(
          (l) => !l.vencido && l.stockActual > 0
        );
        for (const cand of ordenados) {
          if (restante <= 0) break;
          const idx = currentLotes.findIndex((l) => l.id === cand.id);
          if (idx >= 0) {
            const avail = currentLotes[idx].stockActual;
            const deduct = Math.min(avail, restante);
            currentLotes[idx].stockActual = roundAgroDecimal(avail - deduct, 4);
            restante = roundAgroDecimal(restante - deduct, 4);
          }
        }
      }
    }

    const tieneMultiLotes =
      (Array.isArray(item.lotes) && item.lotes.length > 0) ||
      Boolean(item.lote || item.fechaVencimiento);

    if (tieneMultiLotes) {
      const updated = sincronizarResumenLotesInsumo({
        ...item,
        lotes: currentLotes,
        consumoHistoricoAcumulado: roundAgroDecimal(
          (item.consumoHistoricoAcumulado || 0) + totalDescontadoReal,
          4
        ),
      });
      return updated;
    }

    return {
      ...item,
      stockActual: Math.max(0, roundAgroDecimal(item.stockActual - totalDescontadoReal, 4)),
      consumoHistoricoAcumulado: roundAgroDecimal(
        (item.consumoHistoricoAcumulado || 0) + totalDescontadoReal,
        4
      ),
    };
  });
}

export function revertirDeduccionFefoInventario(
  inventario: InsumoInventario[],
  lotesConsumidos: LoteConsumidoRef[]
): InsumoInventario[] {
  if (!lotesConsumidos || lotesConsumidos.length === 0) return inventario;

  const porInsumo = new Map<string, LoteConsumidoRef[]>();
  for (const ref of lotesConsumidos) {
    if (!ref.insumoId || !(ref.cantidad > 0)) continue;
    const list = porInsumo.get(ref.insumoId) || [];
    list.push(ref);
    porInsumo.set(ref.insumoId, list);
  }

  return inventario.map((item) => {
    const refs = porInsumo.get(item.id);
    if (!refs || refs.length === 0) return item;

    let currentItem: InsumoInventario = {
      ...item,
      lotes: getLotesEfectivosInsumo(item).map((l) => ({ ...l })),
    };

    let totalRepuesto = 0;
    for (const ref of refs) {
      const qty = roundAgroDecimal(ref.cantidad, 4);
      totalRepuesto = roundAgroDecimal(totalRepuesto + qty, 4);
      const lotes = currentItem.lotes || [];
      const idx = lotes.findIndex(
        (l) =>
          (ref.loteId && l.id === ref.loteId) ||
          (ref.codigoLote && l.codigoLote.trim().toLowerCase() === ref.codigoLote.trim().toLowerCase())
      );
      if (idx >= 0) {
        lotes[idx] = {
          ...lotes[idx],
          stockActual: roundAgroDecimal(lotes[idx].stockActual + qty, 4),
        };
      } else {
        lotes.push({
          id: ref.loteId || `lot-rest-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          codigoLote: ref.codigoLote || 'LOTE-BASE',
          sinElaboracion: item.sinElaboracion === true || !item.fechaElaboracion,
          fechaElaboracion: item.sinElaboracion ? undefined : item.fechaElaboracion,
          fechaVencimiento: ref.fechaVencimiento,
          sinVencimiento: !ref.fechaVencimiento,
          stockActual: qty,
        });
      }
      currentItem.lotes = lotes;
    }

    const synced = sincronizarResumenLotesInsumo(currentItem);
    return {
      ...synced,
      consumoHistoricoAcumulado: Math.max(
        0,
        roundAgroDecimal((item.consumoHistoricoAcumulado || 0) - totalRepuesto, 4)
      ),
    };
  });
}

/**
 * Calcula un plan secuencial FEFO para múltiples requerimientos (ej. una mezcla en Orden de Trabajo)
 * simulando las deducciones de stock lote por lote sin doble conteo.
 */
export function construirPlanesDeduccionFefo(
  inventario: InsumoInventario[],
  requerimientos: Array<{ insumoId: string; cantidad: number }>
): {
  planesPorIndex: LoteConsumidoRef[][];
  lotesConsumidosTotales: LoteConsumidoRef[];
  bloqueos: string[];
} {
  let simInv: InsumoInventario[] = inventario.map((i) => ({
    ...i,
    lotes: i.lotes ? i.lotes.map((l) => ({ ...l })) : undefined,
  }));

  const planesPorIndex: LoteConsumidoRef[][] = [];
  const lotesConsumidosTotales: LoteConsumidoRef[] = [];
  const bloqueos: string[] = [];

  for (const req of requerimientos) {
    if (!req.insumoId || !(req.cantidad > 0)) {
      planesPorIndex.push([]);
      continue;
    }
    const ev = evaluarFefoProducto(simInv, req.insumoId, req.cantidad);
    if (ev.estaBloqueadoPorVencimiento && ev.motivoBloqueo) {
      bloqueos.push(ev.motivoBloqueo);
    }
    planesPorIndex.push(ev.planDeduccion);
    for (const ref of ev.planDeduccion) {
      lotesConsumidosTotales.push(ref);
    }
    if (ev.planDeduccion.length > 0) {
      simInv = aplicarDeduccionFefoInventario(simInv, ev.planDeduccion);
    }
  }

  return {
    planesPorIndex,
    lotesConsumidosTotales,
    bloqueos,
  };
}

export function formatResumenLotesConsumidos(refs?: LoteConsumidoRef[]): string {
  if (!refs || refs.length === 0) return '';
  return refs
    .map((r) => {
      const vTxt = r.fechaVencimiento
        ? ` (Vence ${formatProductDateLabel(r.fechaVencimiento)})`
        : '';
      return `${r.codigoLote}: ${r.cantidad}${vTxt}`;
    })
    .join(' · ');
}

export interface RequerimientoOrdenItem {
  productIndex: number;
  insumoId: string;
  cantidad: number;
}

export function extractOrdenRequerimientos(
  orden: Pick<
    OrdenTrabajoFitosanitaria,
    'productos' | 'insumoId' | 'totalProductoRequerido'
  >
): RequerimientoOrdenItem[] {
  const reqs: RequerimientoOrdenItem[] = [];
  if (orden.productos && orden.productos.length > 0) {
    orden.productos.forEach((prod, idx) => {
      const qty = roundAgroDecimal(Number(prod.totalProductoRequerido) || 0, 4);
      if (prod.insumoId && qty > 0) {
        reqs.push({
          productIndex: idx,
          insumoId: prod.insumoId,
          cantidad: qty,
        });
      }
    });
  } else if (orden.insumoId) {
    const qty = roundAgroDecimal(Number(orden.totalProductoRequerido) || 0, 4);
    if (qty > 0) {
      reqs.push({
        productIndex: 0,
        insumoId: orden.insumoId,
        cantidad: qty,
      });
    }
  }
  return reqs;
}

function agruparCantidadesPorInsumo(
  reqs: Array<{ insumoId: string; cantidad: number }>
): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of reqs) {
    if (!r.insumoId || !(r.cantidad > 0)) continue;
    map.set(
      r.insumoId,
      roundAgroDecimal((map.get(r.insumoId) || 0) + roundAgroDecimal(r.cantidad, 4), 4)
    );
  }
  return map;
}

export function mismosRequerimientosOrden(
  a: Pick<OrdenTrabajoFitosanitaria, 'productos' | 'insumoId' | 'totalProductoRequerido'>,
  b: Pick<OrdenTrabajoFitosanitaria, 'productos' | 'insumoId' | 'totalProductoRequerido'>
): boolean {
  const mapA = agruparCantidadesPorInsumo(extractOrdenRequerimientos(a));
  const mapB = agruparCantidadesPorInsumo(extractOrdenRequerimientos(b));
  if (mapA.size !== mapB.size) return false;
  for (const [id, qty] of mapA.entries()) {
    if (mapB.get(id) !== qty) return false;
  }
  return true;
}

function clearLotesFromProductos(
  productos?: ProductoItemOrden[]
): ProductoItemOrden[] | undefined {
  if (!productos || productos.length === 0) return productos;
  return productos.map((p) => ({
    ...p,
    loteAsignado: undefined,
    fechaVencimientoLote: undefined,
    lotesConsumidos: undefined,
  }));
}

export function revertirOrdenEnInventario(
  inventario: InsumoInventario[],
  orden: OrdenTrabajoFitosanitaria
): InsumoInventario[] {
  if (!orden.descontadoInventario) return inventario;

  let nextInv = inventario;
  const refs = orden.lotesConsumidos || [];
  if (refs.length > 0) {
    nextInv = revertirDeduccionFefoInventario(nextInv, refs);
  }

  // Reponer cualquier insumo/cantidad de la orden que no haya quedado cubierto en `lotesConsumidos`
  const reqMap = agruparCantidadesPorInsumo(extractOrdenRequerimientos(orden));
  const refMap = agruparCantidadesPorInsumo(refs);
  const faltantes = new Map<string, number>();

  for (const [insumoId, reqQty] of reqMap.entries()) {
    const refQty = refMap.get(insumoId) || 0;
    const diff = roundAgroDecimal(reqQty - refQty, 4);
    if (diff > 0) {
      faltantes.set(insumoId, diff);
    }
  }

  if (faltantes.size > 0) {
    nextInv = nextInv.map((item) => {
      const restoreAmt = faltantes.get(item.id);
      if (!restoreAmt || restoreAmt <= 0) return item;
      const synced = sincronizarStockTotalConLotes(
        item,
        roundAgroDecimal(item.stockActual + restoreAmt, 4)
      );
      return {
        ...synced,
        consumoHistoricoAcumulado: Math.max(
          0,
          roundAgroDecimal((item.consumoHistoricoAcumulado || 0) - restoreAmt, 4)
        ),
      };
    });
  }

  return nextInv;
}

export function aplicarOrdenAInventario(
  inventario: InsumoInventario[],
  orden: OrdenTrabajoFitosanitaria,
  hoyIso = new Date().toISOString().split('T')[0]
): {
  inventario: InsumoInventario[];
  ordenActualizada: OrdenTrabajoFitosanitaria;
} {
  if (orden.estado === 'cancelada') {
    return {
      inventario,
      ordenActualizada: {
        ...orden,
        descontadoInventario: false,
        fechaDescuentoBodega: undefined,
        lotesConsumidos: undefined,
        productos: clearLotesFromProductos(orden.productos),
      },
    };
  }

  const reqs = extractOrdenRequerimientos(orden);
  if (reqs.length === 0) {
    return {
      inventario,
      ordenActualizada: {
        ...orden,
        descontadoInventario: false,
        fechaDescuentoBodega: undefined,
        lotesConsumidos: undefined,
      },
    };
  }

  const reqMap = agruparCantidadesPorInsumo(reqs);

  // Verificar si `orden.lotesConsumidos` ya viene precalculado y coincide exactamente con los requerimientos
  const passedRefs = orden.lotesConsumidos || [];
  const passedMap = agruparCantidadesPorInsumo(passedRefs);
  let passedRefsCoinciden =
    passedRefs.length > 0 && passedMap.size === reqMap.size;
  if (passedRefsCoinciden) {
    for (const [id, qty] of reqMap.entries()) {
      if (passedMap.get(id) !== qty) {
        passedRefsCoinciden = false;
        break;
      }
    }
  }

  let lotesTotales: LoteConsumidoRef[] = [];
  let planesPorReqIdx: LoteConsumidoRef[][] = [];

  if (passedRefsCoinciden) {
    lotesTotales = passedRefs;
  } else {
    const plan = construirPlanesDeduccionFefo(
      inventario,
      reqs.map((r) => ({ insumoId: r.insumoId, cantidad: r.cantidad }))
    );
    planesPorReqIdx = plan.planesPorIndex;
    lotesTotales = plan.lotesConsumidosTotales;
  }

  let nextInv =
    lotesTotales.length > 0
      ? aplicarDeduccionFefoInventario(inventario, lotesTotales)
      : inventario;

  // Asegurar que ningún insumo solicitado quede sin descontar si no generó refs FEFO (p. ej. edición directa sin lote válido)
  const coveredMap = agruparCantidadesPorInsumo(lotesTotales);
  const remanentes = new Map<string, number>();
  for (const [id, qty] of reqMap.entries()) {
    const cov = coveredMap.get(id) || 0;
    const rem = roundAgroDecimal(qty - cov, 4);
    if (rem > 0) {
      remanentes.set(id, rem);
    }
  }

  if (remanentes.size > 0) {
    nextInv = nextInv.map((item) => {
      const rem = remanentes.get(item.id);
      if (!rem || rem <= 0) return item;
      const synced = sincronizarStockTotalConLotes(
        item,
        Math.max(0, roundAgroDecimal(item.stockActual - rem, 4))
      );
      return {
        ...synced,
        consumoHistoricoAcumulado: roundAgroDecimal(
          (item.consumoHistoricoAcumulado || 0) + rem,
          4
        ),
      };
    });
  }

  let productosActualizados = orden.productos;
  if (
    orden.productos &&
    orden.productos.length > 0 &&
    !passedRefsCoinciden &&
    planesPorReqIdx.length > 0
  ) {
    const refsByProdIndex = new Map<number, LoteConsumidoRef[]>();
    reqs.forEach((r, reqIdx) => {
      refsByProdIndex.set(r.productIndex, planesPorReqIdx[reqIdx] || []);
    });

    productosActualizados = orden.productos.map((prod, pIdx) => {
      if (!prod.insumoId || !(prod.totalProductoRequerido > 0)) {
        return {
          ...prod,
          loteAsignado: undefined,
          fechaVencimientoLote: undefined,
          lotesConsumidos: undefined,
        };
      }
      const pRefs = refsByProdIndex.get(pIdx) || [];
      const firstRef = pRefs[0];
      return {
        ...prod,
        totalProductoRequerido: roundAgroDecimal(prod.totalProductoRequerido, 4),
        loteAsignado: firstRef?.codigoLote || prod.loteAsignado,
        fechaVencimientoLote: firstRef?.fechaVencimiento ?? prod.fechaVencimientoLote,
        lotesConsumidos: pRefs.length > 0 ? pRefs : undefined,
      };
    });
  }

  return {
    inventario: nextInv,
    ordenActualizada: {
      ...orden,
      productos: productosActualizados,
      descontadoInventario: true,
      fechaDescuentoBodega: orden.fechaDescuentoBodega || hoyIso,
      lotesConsumidos: lotesTotales.length > 0 ? lotesTotales : undefined,
    },
  };
}

export function actualizarOrdenEnInventario(
  inventario: InsumoInventario[],
  prevOrden: OrdenTrabajoFitosanitaria | undefined,
  nextOrden: OrdenTrabajoFitosanitaria,
  hoyIso = new Date().toISOString().split('T')[0]
): {
  inventario: InsumoInventario[];
  ordenActualizada: OrdenTrabajoFitosanitaria;
} {
  if (!prevOrden) {
    return aplicarOrdenAInventario(inventario, nextOrden, hoyIso);
  }

  if (nextOrden.estado === 'cancelada') {
    const invReverted = prevOrden.descontadoInventario
      ? revertirOrdenEnInventario(inventario, prevOrden)
      : inventario;
    return {
      inventario: invReverted,
      ordenActualizada: {
        ...nextOrden,
        productos: clearLotesFromProductos(nextOrden.productos),
        descontadoInventario: false,
        fechaDescuentoBodega: undefined,
        lotesConsumidos: undefined,
      },
    };
  }

  if (
    prevOrden.descontadoInventario &&
    prevOrden.estado !== 'cancelada' &&
    mismosRequerimientosOrden(prevOrden, nextOrden)
  ) {
    return {
      inventario,
      ordenActualizada: {
        ...nextOrden,
        descontadoInventario: true,
        fechaDescuentoBodega: prevOrden.fechaDescuentoBodega || nextOrden.fechaDescuentoBodega || hoyIso,
        lotesConsumidos: prevOrden.lotesConsumidos ?? nextOrden.lotesConsumidos,
      },
    };
  }

  const invReverted = prevOrden.descontadoInventario
    ? revertirOrdenEnInventario(inventario, prevOrden)
    : inventario;

  const cleanedNext: OrdenTrabajoFitosanitaria = {
    ...nextOrden,
    lotesConsumidos: undefined,
    fechaDescuentoBodega: undefined,
    productos: clearLotesFromProductos(nextOrden.productos),
  };

  return aplicarOrdenAInventario(invReverted, cleanedNext, hoyIso);
}
