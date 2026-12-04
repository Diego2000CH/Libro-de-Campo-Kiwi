import { OrdenTrabajoFitosanitaria, ProductoItemOrden } from '../types/campo';
import { roundAgroDecimal } from './numberPrecision';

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

export interface ResumenCargasNebulizador {
  totalAguaL: number;
  capacidadEstanqueL: number;
  numeroEstanquesExacto: number;
  estanquesCompletos: number;
  ultimoEstanqueL: number;
  resumenTexto: string;
}

export function calcularCargasNebulizador(
  totalAguaL: number,
  capacidadEstanqueL = 2000
): ResumenCargasNebulizador {
  const agua = Math.max(0, Number(totalAguaL) || 0);
  const cap = Math.max(1, Number(capacidadEstanqueL) || 2000);
  if (agua <= 0) {
    return {
      totalAguaL: 0,
      capacidadEstanqueL: cap,
      numeroEstanquesExacto: 0,
      estanquesCompletos: 0,
      ultimoEstanqueL: 0,
      resumenTexto: `Estanque ${cap.toLocaleString('es-CL')} L`,
    };
  }

  const exacto = roundAgroDecimal(agua / cap, 2);
  const completos = Math.floor(agua / cap);
  const resto = Math.round(agua - completos * cap);
  const ultimo = resto > 5 ? resto : 0; // tolerancia mínima de redondeo 5 L
  const completosAjustados = resto > cap - 5 ? completos + 1 : completos;
  const ultimoAjustado = resto > cap - 5 ? 0 : ultimo;

  let resumenTexto = '';
  if (completosAjustados > 0 && ultimoAjustado > 0) {
    resumenTexto = `${completosAjustados} carga(s) de ${cap.toLocaleString('es-CL')} L + 1 carga final de ${ultimoAjustado.toLocaleString('es-CL')} L`;
  } else if (completosAjustados > 0) {
    resumenTexto = `${completosAjustados} carga(s) completas de ${cap.toLocaleString('es-CL')} L`;
  } else {
    resumenTexto = `1 carga parcial de ${Math.round(agua).toLocaleString('es-CL')} L (estanque ${cap.toLocaleString('es-CL')} L)`;
  }

  return {
    totalAguaL: agua,
    capacidadEstanqueL: cap,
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
  const porEstanqueCompleto = roundAgroDecimal(totalProductoRequerido * factor, 3);
  const porUltimoEstanque =
    ultimoEstanqueL > 0
      ? roundAgroDecimal(totalProductoRequerido * (ultimoEstanqueL / totalAguaL), 3)
      : null;

  return { porEstanqueCompleto, porUltimoEstanque };
}
