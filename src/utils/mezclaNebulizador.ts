import { DestinoProducto, OrdenTrabajoFitosanitaria, ProductoItemOrden } from '../types/campo';
import { roundAgroDecimal } from './numberPrecision';

export const DESTINO_ORDEN_LABELS: Record<string, string> = {
  kiwi: 'Kiwi Hayward',
  quinta_frutal: 'Quinta Frutal',
  vivero: 'Vivero',
  casa_patronal: 'Casa Patronal',
  fundo_los_castanos: 'Fundo Los Castaños',
  general: 'Infraestructura / General',
};

export function getOrdenDestinos(
  orden: Pick<OrdenTrabajoFitosanitaria, 'destinosAplicacion' | 'destinoAplicacion' | 'tipoOrden'>
): (DestinoProducto | 'general')[] {
  const fromArray = Array.isArray(orden.destinosAplicacion)
    ? orden.destinosAplicacion.filter(Boolean)
    : [];
  if (fromArray.length > 0) {
    return Array.from(new Set(fromArray));
  }
  const fallback =
    orden.destinoAplicacion ||
    (orden.tipoOrden === 'entrega_material_riego' ? 'general' : 'kiwi');
  return [fallback];
}

export function ordenIncluyeKiwi(
  orden: Pick<OrdenTrabajoFitosanitaria, 'destinosAplicacion' | 'destinoAplicacion' | 'tipoOrden'>
): boolean {
  return getOrdenDestinos(orden).includes('kiwi');
}

export function esOrdenSinMojamiento(
  orden: Pick<
    OrdenTrabajoFitosanitaria,
    | 'destinosAplicacion'
    | 'destinoAplicacion'
    | 'tipoOrden'
    | 'sinMojamiento'
    | 'volumenCaldoLHa'
    | 'totalAguaAplicadaL'
    | 'equipoAplicacion'
    | 'capacidadEstanqueL'
    | 'tipoEquipoAplicacion'
  >
): boolean {
  if (orden.tipoOrden === 'entrega_material_riego') return false;
  const tipoEq = inferTipoEquipoAplicacion(
    orden.equipoAplicacion,
    orden.capacidadEstanqueL,
    orden.tipoEquipoAplicacion
  );
  if (tipoEq !== 'nebulizador') return true;
  if (orden.sinMojamiento === true) return true;
  if (ordenIncluyeKiwi(orden)) return false;
  return (Number(orden.volumenCaldoLHa) || 0) <= 0 && (Number(orden.totalAguaAplicadaL) || 0) <= 0;
}

export function formatOrdenDestinosLabel(
  orden: Pick<OrdenTrabajoFitosanitaria, 'destinosAplicacion' | 'destinoAplicacion' | 'tipoOrden'>,
  separator = ' + '
): string {
  return getOrdenDestinos(orden)
    .map((d) => DESTINO_ORDEN_LABELS[d] || d)
    .join(separator);
}

export function getOrdenSectoresTexto(
  orden: Pick<
    OrdenTrabajoFitosanitaria,
    'destinosAplicacion' | 'destinoAplicacion' | 'tipoOrden' | 'parcelaIds' | 'parcelasNombres' | 'nombreSectorNoKiwi'
  >
): string {
  const incluyeKiwi = ordenIncluyeKiwi(orden);
  const parts: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (val?: string) => {
    const clean = (val || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(clean);
  };

  if (incluyeKiwi) {
    (orden.parcelasNombres || []).forEach((n) => pushUnique(n));
  }
  if (orden.nombreSectorNoKiwi) {
    pushUnique(orden.nombreSectorNoKiwi);
  }
  if (!incluyeKiwi && parts.length === 0) {
    (orden.parcelasNombres || []).forEach((n) => pushUnique(n));
  }
  if (parts.length === 0) {
    return incluyeKiwi ? 'Cuarteles de Kiwi' : formatOrdenDestinosLabel(orden);
  }
  return parts.join(' · ');
}

export interface FormulacionTanqueOption {
  id: string;
  label: string;
  prioridadMezcla: number;
  instruccionDefault: string;
}

export const FORMULACIONES_TANQUE: FormulacionTanqueOption[] = [
  {
    id: 'Acondicionador / Corrector pH',
    label: '1° Acondicionador de agua / Corrector pH',
    prioridadMezcla: 1,
    instruccionDefault: 'Agregar primero con estanque al 50% de agua para acondicionar pH y dureza.',
  },
  {
    id: 'WP / WG (Polvo / Gránulos Dispersables)',
    label: '2° Polvo Mojable / Gránulo Dispersable (WP / WG)',
    prioridadMezcla: 2,
    instruccionDefault: 'Pre-diluir en balde con agua y verter lentamente con agitador encendido.',
  },
  {
    id: 'SC / SE (Suspensión Concentrada)',
    label: '3° Suspensión Concentrada / Floable (SC / SE)',
    prioridadMezcla: 3,
    instruccionDefault: 'Agitar envase antes de medir y agregar manteniendo agitación constante.',
  },
  {
    id: 'SL / SP / Foliar Soluble',
    label: '4° Concentrado / Polvo Soluble / Foliar (SL / SP)',
    prioridadMezcla: 4,
    instruccionDefault: 'Agregar una vez dispersos los polvos y suspensiones anteriores.',
  },
  {
    id: 'EC / EW (Emulsión)',
    label: '5° Emulsión Concentrada / Agua (EC / EW)',
    prioridadMezcla: 5,
    instruccionDefault: 'Incorporar después de los productos sólidos/solubles con buena agitación.',
  },
  {
    id: 'Coadyuvante / Aceite / Surfactante',
    label: '6° Coadyuvante / Aceite / Adherente (Final)',
    prioridadMezcla: 6,
    instruccionDefault: 'Agregar al final con el estanque casi completo (80-90%) para evitar espuma.',
  },
  {
    id: 'Otro',
    label: 'Otro / Orden manual',
    prioridadMezcla: 7,
    instruccionDefault: 'Mantener agitación continua durante llenado y aplicación.',
  },
];

export function inferTipoFormulacion(
  nombreInsumo = '',
  ingredienteActivo = '',
  categoria = ''
): string {
  const txt = `${nombreInsumo} ${ingredienteActivo} ${categoria}`.toLowerCase();

  if (
    txt.includes('regulador ph') ||
    txt.includes('corrector ph') ||
    txt.includes('acondicionador') ||
    txt.includes('secuestrante') ||
    txt.includes('acidificante')
  ) {
    return 'Acondicionador / Corrector pH';
  }
  if (
    categoria === 'coadyuvante' ||
    txt.includes('coadyuvante') ||
    txt.includes('surfactante') ||
    txt.includes('adherente') ||
    txt.includes('silicona') ||
    txt.includes('aceite') ||
    txt.includes('mojante') ||
    txt.includes('break') ||
    txt.includes('silwet')
  ) {
    return 'Coadyuvante / Aceite / Surfactante';
  }
  if (/\b(wg|wp|wdg|df|polvo mojable|granulo)\b/i.test(txt) || txt.includes('75% wg') || txt.includes('50% wp')) {
    return 'WP / WG (Polvo / Gránulos Dispersables)';
  }
  if (/\b(sc|se|od|cs|floable)\b/i.test(txt) || txt.includes('suspension concentrada')) {
    return 'SC / SE (Suspensión Concentrada)';
  }
  if (/\b(ec|ew|me)\b/i.test(txt) || txt.includes('emulsion')) {
    return 'EC / EW (Emulsión)';
  }
  if (
    /\b(sl|sp|sg)\b/i.test(txt) ||
    categoria === 'fertilizante_foliar' ||
    categoria === 'fertilizante' ||
    txt.includes('foliar') ||
    txt.includes('quelato') ||
    txt.includes('aminoacido') ||
    txt.includes('borato') ||
    txt.includes('calcio') ||
    txt.includes('zinc')
  ) {
    return 'SL / SP / Foliar Soluble';
  }
  return 'SC / SE (Suspensión Concentrada)';
}

export function getFormulacionPrioridad(tipoFormulacion?: string): number {
  const found = FORMULACIONES_TANQUE.find((f) => f.id === tipoFormulacion);
  return found ? found.prioridadMezcla : 7;
}

export function getInstruccionDefaultPorFormulacion(tipoFormulacion?: string): string {
  const found = FORMULACIONES_TANQUE.find((f) => f.id === tipoFormulacion);
  return found
    ? found.instruccionDefault
    : 'Mantener agitación continua durante llenado y aplicación.';
}

export function ordenarProductosParaNebulizador<
  T extends {
    ordenMezcla?: number;
    tipoFormulacion?: string;
    nombreInsumo?: string;
    ingredienteActivoOComposicion?: string;
    categoria?: string;
  }
>(items: T[]): T[] {
  return [...items]
    .sort((a, b) => {
      const formA =
        a.tipoFormulacion ||
        inferTipoFormulacion(a.nombreInsumo, a.ingredienteActivoOComposicion, a.categoria);
      const formB =
        b.tipoFormulacion ||
        inferTipoFormulacion(b.nombreInsumo, b.ingredienteActivoOComposicion, b.categoria);
      return getFormulacionPrioridad(formA) - getFormulacionPrioridad(formB);
    })
    .map((item, idx) => ({
      ...item,
      ordenMezcla: idx + 1,
    }));
}

export function getOrdenProductosMezcla(orden: OrdenTrabajoFitosanitaria): ProductoItemOrden[] {
  const rawList: ProductoItemOrden[] =
    orden.productos && orden.productos.length > 0
      ? orden.productos
      : [
          {
            insumoId: orden.insumoId,
            nombreInsumo: orden.nombreInsumo,
            categoria: 'fitosanitario',
            ingredienteActivoOComposicion: orden.ingredienteActivo,
            numeroRegistroSAG: orden.numeroRegistroSAG,
            dosisPorHa: orden.dosisPorHa,
            totalProductoRequerido: orden.totalProductoRequerido,
            unidad: orden.unidad,
            carenciaDias: orden.carenciaDias,
            tiempoReingresoHoras: orden.tiempoReingresoHoras,
          },
        ];

  return rawList
    .map((p, idx) => ({
      ...p,
      ordenMezcla: typeof p.ordenMezcla === 'number' && p.ordenMezcla > 0 ? p.ordenMezcla : idx + 1,
      tipoFormulacion:
        p.tipoFormulacion ||
        inferTipoFormulacion(p.nombreInsumo, p.ingredienteActivoOComposicion, p.categoria),
    }))
    .sort((a, b) => (a.ordenMezcla ?? 999) - (b.ordenMezcla ?? 999));
}

export type TipoEquipoAplicacion = 'nebulizador' | 'bomba_espalda' | 'otro';

export function inferTipoEquipoAplicacion(
  equipoAplicacion?: string,
  capacidadEstanqueL?: number,
  explicitTipo?: TipoEquipoAplicacion
): TipoEquipoAplicacion {
  if (explicitTipo) return explicitTipo;
  const txt = (equipoAplicacion || '').toLowerCase();
  if (txt.includes('bomba') || txt.includes('espalda') || txt.includes('mochila')) {
    return 'bomba_espalda';
  }
  if (
    txt.includes('otro') ||
    txt.includes('manual') ||
    txt.includes('drench') ||
    txt.includes('brocha') ||
    txt.includes('pincel') ||
    txt.includes('rodillo') ||
    txt.includes('inyec')
  ) {
    return 'otro';
  }
  if (typeof capacidadEstanqueL === 'number' && capacidadEstanqueL > 0 && capacidadEstanqueL <= 50) {
    return 'bomba_espalda';
  }
  if (txt.includes('nebulizador') || txt.includes('turbo') || txt.includes('atomizador') || txt.includes('pulverizador')) {
    return 'nebulizador';
  }
  if (typeof capacidadEstanqueL === 'number' && capacidadEstanqueL > 50) {
    return 'nebulizador';
  }
  return 'nebulizador';
}

export function esMetodoAplicacionNebulizador(metodoAplicacion?: string): boolean {
  const txt = (metodoAplicacion || '').trim().toLowerCase();
  if (!txt) return true;
  if (
    txt.includes('bomba') ||
    txt.includes('espalda') ||
    txt.includes('mochila') ||
    txt.includes('manual') ||
    txt.includes('brocha') ||
    txt.includes('pincel') ||
    txt.includes('drench') ||
    txt.includes('voleo') ||
    txt.includes('otro')
  ) {
    return false;
  }
  return (
    txt.includes('nebulizador') ||
    txt.includes('turbo') ||
    txt.includes('atomizador') ||
    txt.includes('pulverizador')
  );
}

export interface ResumenCargasNebulizador {
  totalAguaL: number;
  capacidadEstanqueL: number;
  tipoEquipo: TipoEquipoAplicacion;
  numeroEstanquesExacto: number;
  estanquesCompletos: number;
  ultimoEstanqueL: number;
  resumenTexto: string;
}

export function calcularCargasNebulizador(
  totalAguaL: number,
  capacidadEstanqueL = 2000,
  tipoEquipo?: TipoEquipoAplicacion
): ResumenCargasNebulizador {
  const agua = Math.max(0, Number(totalAguaL) || 0);
  const cap = Math.max(1, Number(capacidadEstanqueL) || 2000);
  const resolvedTipo = inferTipoEquipoAplicacion(undefined, cap, tipoEquipo);
  const isBomba = resolvedTipo === 'bomba_espalda';
  const fmtL = (n: number) =>
    Number.isInteger(n)
      ? n.toLocaleString('es-CL')
      : n.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  if (agua <= 0) {
    return {
      totalAguaL: 0,
      capacidadEstanqueL: cap,
      tipoEquipo: resolvedTipo,
      numeroEstanquesExacto: 0,
      estanquesCompletos: 0,
      ultimoEstanqueL: 0,
      resumenTexto: isBomba ? `Bomba de espalda ${fmtL(cap)} L` : `Estanque ${fmtL(cap)} L`,
    };
  }

  const exacto = roundAgroDecimal(agua / cap, 2);
  const completos = Math.floor(agua / cap);
  const rawResto = agua - completos * cap;
  const resto = cap < 50 ? roundAgroDecimal(rawResto, 1) : Math.round(rawResto);
  const tolerancia = Math.min(5, Math.max(0.25, cap * 0.02));
  const ultimo = resto > tolerancia ? resto : 0;
  const completosAjustados = resto > cap - tolerancia ? completos + 1 : completos;
  const ultimoAjustado = resto > cap - tolerancia ? 0 : ultimo;

  const unitSing = isBomba ? 'bombada' : 'carga';
  const unitPlur = isBomba ? 'bombada(s)' : 'carga(s)';
  const contSing = isBomba ? 'bomba' : 'estanque';

  let resumenTexto = '';
  if (completosAjustados > 0 && ultimoAjustado > 0) {
    resumenTexto = `${completosAjustados} ${unitPlur} de ${fmtL(cap)} L + 1 ${unitSing} final de ${fmtL(ultimoAjustado)} L`;
  } else if (completosAjustados > 0) {
    resumenTexto = `${completosAjustados} ${unitPlur} completas de ${fmtL(cap)} L`;
  } else {
    const aguaShow = cap < 50 ? roundAgroDecimal(agua, 1) : Math.round(agua);
    resumenTexto = `1 ${unitSing} parcial de ${fmtL(aguaShow)} L (${contSing} ${fmtL(cap)} L)`;
  }

  return {
    totalAguaL: agua,
    capacidadEstanqueL: cap,
    tipoEquipo: resolvedTipo,
    numeroEstanquesExacto: exacto,
    estanquesCompletos: completosAjustados,
    ultimoEstanqueL: ultimoAjustado,
    resumenTexto,
  };
}

export function calcularDosisPorCargaEstanque(
  totalProductoRequerido: number,
  totalAguaL: number,
  capacidadEstanqueL: number,
  ultimoEstanqueL = 0
): {
  porEstanqueCompleto: number;
  porUltimoEstanque: number | null;
} {
  if (!totalAguaL || totalAguaL <= 0 || !capacidadEstanqueL || capacidadEstanqueL <= 0) {
    return { porEstanqueCompleto: totalProductoRequerido, porUltimoEstanque: null };
  }
  const factor = Math.min(1, capacidadEstanqueL / totalAguaL);
  const rawFull = totalProductoRequerido * factor;
  const porEstanqueCompleto = roundAgroDecimal(rawFull, rawFull < 0.2 ? 4 : 3);
  const rawLast = ultimoEstanqueL > 0 ? totalProductoRequerido * (ultimoEstanqueL / totalAguaL) : 0;
  const porUltimoEstanque =
    ultimoEstanqueL > 0
      ? roundAgroDecimal(rawLast, rawLast < 0.2 ? 4 : 3)
      : null;

  return { porEstanqueCompleto, porUltimoEstanque };
}

export function formatDosisCargaConEquivalente(valor: number, unidad: string): string | null {
  if (!Number.isFinite(valor) || valor <= 0 || valor >= 1) return null;
  if (unidad === 'L') {
    const cc = roundAgroDecimal(valor * 1000, 1);
    return `${cc.toLocaleString('es-CL')} cc`;
  }
  if (unidad === 'kg') {
    const gr = roundAgroDecimal(valor * 1000, 1);
    return `${gr.toLocaleString('es-CL')} g`;
  }
  return null;
}
