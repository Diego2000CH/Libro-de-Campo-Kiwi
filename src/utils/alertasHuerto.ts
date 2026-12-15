import {
  AnalisisLaboratorio,
  CalibracionEquipo,
  InsumoInventario,
  MaquinariaEquipo,
  Parcela,
  TareaAgronomica,
  UsuarioPredio,
} from '../types/campo';
import type { ActiveTab } from '../components/Navbar';
import {
  diasHastaVencimientoProducto,
  formatProductDateLabel,
} from './productDates';

export interface AlertaProactivaHuerto {
  id: string;
  severidad: 'critica' | 'advertencia' | 'info';
  categoria: 'Bodega' | 'Personal SAG' | 'Maquinaria' | 'Calibración' | 'Laboratorio' | 'Carencia SAG' | 'Calendario';
  titulo: string;
  detalle: string;
  tabDestino: ActiveTab;
  insumoId?: string;
}

function canonicalUnitGroup(
  unit?: string
): { family: 'mass' | 'volume' | 'other'; factor: number; key: string } {
  const clean = (unit || '').trim().toLowerCase();
  if (clean === 'kg' || clean === 'kilogramo' || clean === 'kilogramos') {
    return { family: 'mass', factor: 1000, key: 'kg' };
  }
  if (clean === 'gramos' || clean === 'gramo' || clean === 'g' || clean === 'gr') {
    return { family: 'mass', factor: 1, key: 'g' };
  }
  if (clean === 'litros' || clean === 'litro' || clean === 'l') {
    return { family: 'volume', factor: 1000, key: 'l' };
  }
  if (clean === 'cc' || clean === 'ml') {
    return { family: 'volume', factor: 1, key: 'ml' };
  }
  return { family: 'other', factor: 1, key: clean };
}

export function getUnidadStockMinimo(
  ins: Pick<InsumoInventario, 'unidad' | 'unidadStockMinimo'>
): InsumoInventario['unidad'] {
  return ins.unidadStockMinimo || ins.unidad;
}

export function convertirCantidadInsumo(
  valor: number,
  desdeUnidad?: string,
  haciaUnidad?: string
): number | null {
  if (!Number.isFinite(valor)) return null;
  if (!desdeUnidad || !haciaUnidad) return valor;
  const from = canonicalUnitGroup(desdeUnidad);
  const to = canonicalUnitGroup(haciaUnidad);
  if (from.key === to.key) return valor;
  if (from.family !== 'other' && from.family === to.family) {
    return Number(((valor * from.factor) / to.factor).toFixed(6));
  }
  return null;
}

export function getStockMinimoEnUnidadPrincipal(
  ins: Pick<InsumoInventario, 'stockMinimo' | 'unidad' | 'unidadStockMinimo'>
): number {
  const minVal = Number(ins.stockMinimo) || 0;
  if (minVal <= 0) return 0;
  const minUnit = getUnidadStockMinimo(ins);
  const converted = convertirCantidadInsumo(minVal, minUnit, ins.unidad);
  return converted !== null ? converted : minVal;
}

export function isInsumoStockBajoActivo(ins: InsumoInventario): boolean {
  const minPrincipal = getStockMinimoEnUnidadPrincipal(ins);
  return minPrincipal > 0 && (ins.stockActual || 0) <= minPrincipal && !ins.alertaStockOculta;
}

export function isInsumoStockBajoOculto(ins: InsumoInventario): boolean {
  const minPrincipal = getStockMinimoEnUnidadPrincipal(ins);
  return minPrincipal > 0 && (ins.stockActual || 0) <= minPrincipal && Boolean(ins.alertaStockOculta);
}

function diasHasta(fechaIso?: string): number | null {
  if (!fechaIso) return null;
  const parsed = Date.parse(fechaIso);
  if (!Number.isFinite(parsed)) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const diff = parsed - hoy.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function generarAlertasProactivasHuerto(params: {
  inventario: InsumoInventario[];
  usuarios: UsuarioPredio[];
  maquinarias: MaquinariaEquipo[];
  calibracionesEquipo: CalibracionEquipo[];
  analisisLaboratorio: AnalisisLaboratorio[];
  parcelas: Parcela[];
  tareasHuerto: TareaAgronomica[];
}): AlertaProactivaHuerto[] {
  const {
    inventario,
    usuarios,
    maquinarias,
    calibracionesEquipo,
    analisisLaboratorio,
    parcelas,
    tareasHuerto,
  } = params;

  const alertas: AlertaProactivaHuerto[] = [];

  // 1. Insumos vencidos o por vencer en 30 días + stock crítico (omite productos sin vencimiento)
  for (const ins of inventario) {
    const dVenc = diasHastaVencimientoProducto(ins);
    const fechaVencFmt = formatProductDateLabel(ins.fechaVencimiento);
    if (dVenc !== null && dVenc < 0) {
      alertas.push({
        id: `ins-venc-${ins.id}`,
        severidad: 'critica',
        categoria: 'Bodega',
        titulo: `Producto vencido: ${ins.nombreComercial}`,
        detalle: `Venció hace ${Math.abs(dVenc)} días (${fechaVencFmt}). Retirar o segregar en bodega.`,
        tabDestino: ins.categoriaBodega === 'material_riego' ? 'materiales' : 'fitosanitarios',
      });
    } else if (dVenc !== null && dVenc <= 30) {
      alertas.push({
        id: `ins-prox-${ins.id}`,
        severidad: 'advertencia',
        categoria: 'Bodega',
        titulo: `Producto próximo a vencer: ${ins.nombreComercial}`,
        detalle: `Vence en ${dVenc} días (${fechaVencFmt}). Stock: ${ins.stockActual} ${ins.unidad}.`,
        tabDestino: ins.categoriaBodega === 'material_riego' ? 'materiales' : 'fitosanitarios',
      });
    }

    if (isInsumoStockBajoActivo(ins)) {
      alertas.push({
        id: `ins-stock-${ins.id}`,
        severidad: 'advertencia',
        categoria: 'Bodega',
        titulo: `Stock bajo mínimo: ${ins.nombreComercial}`,
        detalle: `Disponible ${ins.stockActual} ${ins.unidad} (mínimo ${ins.stockMinimo} ${getUnidadStockMinimo(ins)}).`,
        tabDestino: ins.categoriaBodega === 'material_riego' ? 'materiales' : 'fitosanitarios',
        insumoId: ins.id,
      });
    }
  }

  // 2. Carnets SAG de aplicadores vencidos o por vencer (<= 45 días)
  for (const u of usuarios) {
    if (u.fechaVencimientoCarnetSAG) {
      const d = diasHasta(u.fechaVencimientoCarnetSAG);
      if (d !== null && d < 0) {
        alertas.push({
          id: `sag-venc-${u.id}`,
          severidad: 'critica',
          categoria: 'Personal SAG',
          titulo: `Carnet SAG vencido: ${u.nombre}`,
          detalle: `Venció el ${u.fechaVencimientoCarnetSAG}. No puede firmar aplicaciones fitosanitarias.`,
          tabDestino: 'usuarios',
        });
      } else if (d !== null && d <= 45) {
        alertas.push({
          id: `sag-prox-${u.id}`,
          severidad: 'advertencia',
          categoria: 'Personal SAG',
          titulo: `Carnet SAG próximo a vencer: ${u.nombre}`,
          detalle: `Vence en ${d} días (${u.fechaVencimientoCarnetSAG}).`,
          tabDestino: 'usuarios',
        });
      }
    }
  }

  // 3. Maquinarias con mantención próxima o vencida (por horómetro o calendario)
  for (const m of maquinarias) {
    if (m.estado === 'en_taller' || m.estado === 'fuera_servicio') {
      alertas.push({
        id: `maq-crit-${m.id}`,
        severidad: 'critica',
        categoria: 'Maquinaria',
        titulo: `Equipo no disponible: ${m.nombre}`,
        detalle: `Estado actual: ${m.estado.replace('_', ' ')}.`,
        tabDestino: 'maquinarias',
      });
      continue;
    }

    const modalidad =
      m.modalidadMantencion || (m.tieneHorometro === false ? 'calendario' : 'horometro');

    if (modalidad === 'esporadica') {
      if (m.estado === 'mantencion_proxima') {
        alertas.push({
          id: `maq-prox-${m.id}`,
          severidad: 'advertencia',
          categoria: 'Maquinaria',
          titulo: `Revisión sugerida: ${m.nombre}`,
          detalle: 'Marcado para revisión o mantención próxima.',
          tabDestino: 'maquinarias',
        });
      }
      continue;
    }

    if (modalidad === 'calendario') {
      const d = diasHasta(m.fechaProximaMantencion);
      if (d !== null && d < 0) {
        alertas.push({
          id: `maq-crit-${m.id}`,
          severidad: 'critica',
          categoria: 'Maquinaria',
          titulo: `Mantención programada vencida: ${m.nombre}`,
          detalle: `Venció el ${m.fechaProximaMantencion} (hace ${Math.abs(d)} días).`,
          tabDestino: 'maquinarias',
        });
      } else if (m.estado === 'mantencion_proxima' || (d !== null && d <= 30)) {
        alertas.push({
          id: `maq-prox-${m.id}`,
          severidad: 'advertencia',
          categoria: 'Maquinaria',
          titulo: `Mantención próxima: ${m.nombre}`,
          detalle:
            d !== null
              ? `Faltan ${d} días para servicio programado (${m.fechaProximaMantencion}).`
              : 'Equipo marcado con mantención próxima.',
          tabDestino: 'maquinarias',
        });
      }
      continue;
    }

    // Modalidad por horómetro
    const freqHrs = Number(m.frecuenciaMantencionHoras) || 0;
    if (m.tieneHorometro === false || freqHrs <= 0) {
      if (m.estado === 'mantencion_proxima') {
        alertas.push({
          id: `maq-prox-${m.id}`,
          severidad: 'advertencia',
          categoria: 'Maquinaria',
          titulo: `Mantención próxima: ${m.nombre}`,
          detalle: 'Equipo marcado con mantención próxima.',
          tabDestino: 'maquinarias',
        });
      }
      continue;
    }

    const proximoHorometro = (m.horometroUltimaMantencion || 0) + freqHrs;
    const restantes = proximoHorometro - (m.horometroActual || 0);
    if (restantes <= 0) {
      alertas.push({
        id: `maq-crit-${m.id}`,
        severidad: 'critica',
        categoria: 'Maquinaria',
        titulo: `Mantención requerida: ${m.nombre}`,
        detalle: `Superó el horómetro objetivo (${m.horometroActual} / ${proximoHorometro} hrs).`,
        tabDestino: 'maquinarias',
      });
    } else if (m.estado === 'mantencion_proxima' || restantes <= 25) {
      alertas.push({
        id: `maq-prox-${m.id}`,
        severidad: 'advertencia',
        categoria: 'Maquinaria',
        titulo: `Mantención próxima: ${m.nombre}`,
        detalle: `Faltan ${Math.round(restantes)} hrs para servicio (${m.horometroActual}/${proximoHorometro} hrs).`,
        tabDestino: 'maquinarias',
      });
    }
  }

  // 4. Calibraciones de equipos vencidas o próximas (<= 30 días)
  for (const cal of calibracionesEquipo) {
    const d = diasHasta(cal.fechaProximaCalibracion);
    if (cal.resultado === 'Fuera de Servicio' || (d !== null && d < 0)) {
      alertas.push({
        id: `cal-venc-${cal.id}`,
        severidad: 'critica',
        categoria: 'Calibración',
        titulo: `Calibración vencida: ${cal.equipoNombre}`,
        detalle:
          d !== null && d < 0
            ? `Venció el ${cal.fechaProximaCalibracion}. Recalibrar antes de operar.`
            : `Equipo marcado como Fuera de Servicio.`,
        tabDestino: 'auditoria',
      });
    } else if (d !== null && d <= 30) {
      alertas.push({
        id: `cal-prox-${cal.id}`,
        severidad: 'advertencia',
        categoria: 'Calibración',
        titulo: `Calibración próxima: ${cal.equipoNombre}`,
        detalle: `Renovar calibración antes del ${cal.fechaProximaCalibracion} (${d} días).`,
        tabDestino: 'auditoria',
      });
    }
  }

  // 5. Análisis de Laboratorio con alertas o agua > 365 días
  const aguaSorted = analisisLaboratorio
    .filter((a) => a.tipo === 'agua')
    .sort((a, b) => Date.parse(b.fechaMuestreo) - Date.parse(a.fechaMuestreo));
  if (aguaSorted.length > 0) {
    const diasDesdeAgua = diasHasta(aguaSorted[0].fechaMuestreo);
    if (diasDesdeAgua !== null && diasDesdeAgua < -365) {
      alertas.push({
        id: `lab-agua-antigua`,
        severidad: 'advertencia',
        categoria: 'Laboratorio',
        titulo: 'Análisis de agua con más de 1 año',
        detalle: `Último análisis registrado el ${aguaSorted[0].fechaMuestreo}. GlobalGAP exige vigencia anual.`,
        tabDestino: 'laboratorio',
      });
    }
  }

  for (const lab of analisisLaboratorio) {
    if (lab.resultadoGlobal === 'Crítico / Rechazo' || lab.resultadoGlobal === 'Positivo' || lab.bajoNormaLmr === false) {
      alertas.push({
        id: `lab-crit-${lab.id}`,
        severidad: 'critica',
        categoria: 'Laboratorio',
        titulo: `Alerta laboratorio (${lab.tipo.toUpperCase()}): ${lab.parcelaNombre}`,
        detalle: `Informe ${lab.codigoInforme || lab.fechaMuestreo}: ${lab.resultadoGlobal}.`,
        tabDestino: 'laboratorio',
      });
    }
  }

  // 6. Cuarteles en carencia SAG
  for (const p of parcelas) {
    if (p.estadoActual === 'En Carencia SAG') {
      alertas.push({
        id: `carencia-${p.id}`,
        severidad: 'info',
        categoria: 'Carencia SAG',
        titulo: `Cuartel en carencia SAG: ${p.nombre}`,
        detalle: `${p.lmrActivo || 'Aplicación reciente'}${p.diasCarenciaRestantes ? ` (${p.diasCarenciaRestantes} días restantes)` : ''}. No cosechar hasta liberar LMR.`,
        tabDestino: 'cosecha',
      });
    }
  }

  // 7. Tareas agronómicas vencidas o próximas en 7 días
  for (const t of tareasHuerto) {
    if (t.estado === 'Completada') continue;
    const d = diasHasta(t.fechaLimite);
    if (d !== null && d < 0) {
      alertas.push({
        id: `tarea-venc-${t.id}`,
        severidad: 'critica',
        categoria: 'Calendario',
        titulo: `Tarea atrasada: ${t.titulo}`,
        detalle: `Fecha límite ${t.fechaLimite} · Responsable: ${t.responsable || 'Sin asignar'}.`,
        tabDestino: 'planificacion',
      });
    } else if (d !== null && d <= 7) {
      alertas.push({
        id: `tarea-prox-${t.id}`,
        severidad: 'advertencia',
        categoria: 'Calendario',
        titulo: `Tarea próxima (${d === 0 ? 'hoy' : `en ${d} d`}): ${t.titulo}`,
        detalle: `${t.categoria} · Responsable: ${t.responsable || 'Sin asignar'}.`,
        tabDestino: 'planificacion',
      });
    }
  }

  const peso = { critica: 0, advertencia: 1, info: 2 };
  return alertas.sort((a, b) => peso[a.severidad] - peso[b.severidad]);
}
