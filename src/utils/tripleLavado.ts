import { RegistroEnvaseLimpio, ZonaBodegaFitosanitaria } from '../types/campo';

export interface ZonaBodegaConfig {
  id: ZonaBodegaFitosanitaria;
  orden?: number;
  label: string;
  shortLabel: string;
  descripcion: string;
  esInternaBodega: boolean;
  defaultParaNuevo?: boolean;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  dotColor: string;
}

/**
 * Distribución física real de la Bodega Fitosanitaria según el orden del huerto:
 * 1. Bodega Fertilizantes
 * 2. Bodega Fitosanitaria (bodega de químicos — destino general por defecto)
 * 3. Vestidor
 * 4. Lugar Bombas de Espalda
 * 5. Espacio Envases Triple Lavado
 */
export const ZONAS_BODEGA_FITOSANITARIA: ZonaBodegaConfig[] = [
  {
    id: 'bodega_fertilizantes',
    orden: 1,
    label: 'Bodega Fertilizantes',
    shortLabel: 'Fertilizantes',
    descripcion: 'Fertilizantes granulados, solubles y enmiendas.',
    esInternaBodega: true,
    accentBg: 'bg-amber-50/70 dark:bg-amber-950/25',
    accentBorder: 'border-amber-200 dark:border-amber-800/70',
    accentText: 'text-amber-900 dark:text-amber-200',
    dotColor: 'bg-amber-600 dark:bg-amber-400',
  },
  {
    id: 'bodega_fitosanitaria',
    orden: 2,
    label: 'Bodega Fitosanitaria',
    shortLabel: 'Fitosanitaria',
    descripcion: 'Bodega de químicos y agroquímicos (destino general).',
    esInternaBodega: true,
    defaultParaNuevo: true,
    accentBg: 'bg-emerald-50/70 dark:bg-emerald-950/25',
    accentBorder: 'border-emerald-200 dark:border-emerald-800/70',
    accentText: 'text-emerald-900 dark:text-emerald-200',
    dotColor: 'bg-emerald-700 dark:bg-emerald-400',
  },
  {
    id: 'vestidor',
    orden: 3,
    label: 'Vestidor',
    shortLabel: 'Vestidor',
    descripcion: 'Área de EPP, trajes y cambio de ropa.',
    esInternaBodega: true,
    accentBg: 'bg-sky-50/70 dark:bg-sky-950/25',
    accentBorder: 'border-sky-200 dark:border-sky-800/70',
    accentText: 'text-sky-900 dark:text-sky-200',
    dotColor: 'bg-sky-600 dark:bg-sky-400',
  },
  {
    id: 'bombas_espalda',
    orden: 4,
    label: 'Bombas de Espalda',
    shortLabel: 'Bombas Espalda',
    descripcion: 'Espacio de resguardo de bombas de espalda y manuales.',
    esInternaBodega: true,
    accentBg: 'bg-stone-100/80 dark:bg-stone-800/50',
    accentBorder: 'border-stone-300 dark:border-stone-700',
    accentText: 'text-stone-900 dark:text-stone-200',
    dotColor: 'bg-stone-600 dark:bg-stone-400',
  },
  {
    id: 'espacio_triple_lavado',
    orden: 5,
    label: 'Espacio Envases Triple Lavado',
    shortLabel: 'Acopio Triple Lavado',
    descripcion: 'Sector dedicado para envases vacíos lavados y perforados.',
    esInternaBodega: true,
    accentBg: 'bg-teal-50/70 dark:bg-teal-950/25',
    accentBorder: 'border-teal-200 dark:border-teal-800/70',
    accentText: 'text-teal-900 dark:text-teal-200',
    dotColor: 'bg-teal-600 dark:bg-teal-400',
  },
];

export const ZONAS_EXTERNAS_ENVASES: ZonaBodegaConfig[] = [
  {
    id: 'campo_limpio',
    label: 'Campo Limpio / Acopio Comunal',
    shortLabel: 'Campo Limpio',
    descripcion: 'Disposición final externa con comprobante.',
    esInternaBodega: false,
    accentBg: 'bg-indigo-50/70 dark:bg-indigo-950/25',
    accentBorder: 'border-indigo-200 dark:border-indigo-800/70',
    accentText: 'text-indigo-900 dark:text-indigo-200',
    dotColor: 'bg-indigo-600 dark:bg-indigo-400',
  },
  {
    id: 'otro',
    label: 'Otro destino personalizado',
    shortLabel: 'Otro',
    descripcion: 'Ubicación editable definida manualmente.',
    esInternaBodega: false,
    accentBg: 'bg-stone-50 dark:bg-stone-800/40',
    accentBorder: 'border-stone-200 dark:border-stone-700',
    accentText: 'text-stone-800 dark:text-stone-200',
    dotColor: 'bg-stone-500 dark:bg-stone-400',
  },
];

export const TODAS_ZONAS_ENVASES: ZonaBodegaConfig[] = [
  ...ZONAS_BODEGA_FITOSANITARIA,
  ...ZONAS_EXTERNAS_ENVASES,
];

export const TIPOS_ENVASE_OPCIONES = [
  'Bidón plástico',
  'Botella / Frasco',
  'Saco',
  'Bolsa laminada',
  'Tambor',
  'Balde / Tarro',
  'Caja / Cartón',
  'Otro',
] as const;

export const UNIDADES_CAPACIDAD_ENVASE = ['L', 'cc', 'ml', 'Kg', 'g'] as const;
export type UnidadCapacidadEnvase = (typeof UNIDADES_CAPACIDAD_ENVASE)[number];

export function parseCapacidadUnidad(raw?: string): {
  valor: string;
  unidad: UnidadCapacidadEnvase;
} {
  const s = (raw || '').trim();
  if (!s) return { valor: '', unidad: 'L' };
  const match = s.match(/^([\d.,]+)\s*(l|lt|lts|litro|litros|cc|ml|kg|kilo|kilos|g|gr|gramo|gramos)?$/i);
  if (!match) return { valor: '', unidad: 'L' };
  const valor = match[1].replace(',', '.');
  const uRaw = (match[2] || '').toLowerCase();
  if (uRaw === 'cc') return { valor, unidad: 'cc' };
  if (uRaw === 'ml') return { valor, unidad: 'ml' };
  if (uRaw === 'kg' || uRaw === 'kilo' || uRaw === 'kilos') return { valor, unidad: 'Kg' };
  if (uRaw === 'g' || uRaw === 'gr' || uRaw === 'gramo' || uRaw === 'gramos') return { valor, unidad: 'g' };
  return { valor, unidad: 'L' };
}

export function formatCapacidadUnidad(valor: string, unidad: UnidadCapacidadEnvase): string {
  const num = Number(String(valor).replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return '';
  const clean = Number.isInteger(num) ? String(num) : String(num);
  return `${clean} ${unidad}`;
}

export function calcTotalCapacidadLabel(
  cantidad: number,
  valor: string,
  unidad: UnidadCapacidadEnvase
): string | null {
  const c = Number(cantidad);
  const v = Number(String(valor).replace(',', '.'));
  if (!Number.isFinite(c) || c <= 0 || !Number.isFinite(v) || v <= 0) return null;
  const total = Math.round(c * v * 100) / 100;
  return `${c} × ${v} ${unidad} = ${total} ${unidad} total`;
}

export const CAPACIDADES_SUGERIDAS = [
  '100 cc',
  '250 cc',
  '500 cc',
  '1 L',
  '2 L',
  '5 L',
  '10 L',
  '20 L',
  '200 L',
  '250 g',
  '500 g',
  '1 Kg',
  '5 Kg',
  '10 Kg',
  '20 Kg',
  '25 Kg',
] as const;

export const DEFAULT_ZONA_DESTINO: ZonaBodegaFitosanitaria = 'bodega_fitosanitaria';
export const DEFAULT_DESTINO_NOMBRE = 'Bodega Fitosanitaria';

export function getZonaConfig(zona: ZonaBodegaFitosanitaria): ZonaBodegaConfig {
  return (
    TODAS_ZONAS_ENVASES.find((z) => z.id === zona) ||
    ZONAS_BODEGA_FITOSANITARIA[1]
  );
}

/**
 * Deduce la zona de un registro nuevo o legado sin campo zonaBodegaDestino.
 */
export function resolveZonaEnvase(r: RegistroEnvaseLimpio): ZonaBodegaFitosanitaria {
  if (r.zonaBodegaDestino) return r.zonaBodegaDestino;

  const text = `${r.destinoBodegaNombre || ''} ${r.centroAcopioDestino || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (text.includes('fertiliz')) return 'bodega_fertilizantes';
  if (text.includes('vestidor')) return 'vestidor';
  if (text.includes('bomba') && text.includes('espalda')) return 'bombas_espalda';
  if (text.includes('triple lavado') || text.includes('envases vacios') || text.includes('jaula')) {
    return 'espacio_triple_lavado';
  }
  if (text.includes('fitosanit') || text.includes('bodega de quimic') || text.includes('bodega quimic')) {
    return 'bodega_fitosanitaria';
  }
  if (text.includes('campo limpio') || text.includes('acopio comunal') || text.includes('punto de acopio')) {
    return 'campo_limpio';
  }
  if (r.estadoEnvase === 'entregado_acopio') return 'campo_limpio';
  return 'bodega_fitosanitaria';
}

export function resolveEstadoEnvase(
  r: RegistroEnvaseLimpio
): 'en_bodega' | 'entregado_acopio' {
  if (r.estadoEnvase) return r.estadoEnvase;
  const zona = resolveZonaEnvase(r);
  if (zona === 'campo_limpio') return 'entregado_acopio';
  return 'en_bodega';
}

export function getDestinoDisplayLabel(r: RegistroEnvaseLimpio): string {
  const custom = (r.destinoBodegaNombre || '').trim();
  if (custom) return custom;
  if (r.zonaBodegaDestino) return getZonaConfig(r.zonaBodegaDestino).label;
  if ((r.centroAcopioDestino || '').trim()) return r.centroAcopioDestino.trim();
  return DEFAULT_DESTINO_NOMBRE;
}

export function buildCentroAcopioSyncText(params: {
  zona: ZonaBodegaFitosanitaria;
  destinoNombre: string;
  ubicacionDetalle?: string;
  estadoEnvase: 'en_bodega' | 'entregado_acopio';
  centroAcopioExterno?: string;
}): string {
  const nombre = params.destinoNombre.trim() || getZonaConfig(params.zona).label;
  if (params.estadoEnvase === 'entregado_acopio' || params.zona === 'campo_limpio') {
    const ext = (params.centroAcopioExterno || '').trim();
    return ext || nombre || 'Campo Limpio - Centro de Acopio Comunal';
  }
  const det = (params.ubicacionDetalle || '').trim();
  return det ? `${nombre} (${det})` : nombre;
}

export function escapeCsvCell(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\n\r;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportTripleLavadoCsv(
  registros: RegistroEnvaseLimpio[],
  fundoNombre = 'Fundo La Cabaña'
): void {
  const headers = [
    'Fecha',
    'Producto / Envase',
    'Tipo Envase',
    'Cantidad',
    'Capacidad Unitaria',
    'Triple Lavado',
    'Perforado / Inutilizado',
    'Estado',
    'Sector Bodega',
    'Destino Registrado',
    'Detalle Ubicación',
    'Fecha Entrega Acopio',
    'N° Comprobante',
    'Responsable',
    'Observaciones',
  ];

  const rows = registros.map((r) => {
    const zona = resolveZonaEnvase(r);
    const zonaCfg = getZonaConfig(zona);
    const estado = resolveEstadoEnvase(r);
    return [
      r.fecha,
      r.productoNombre,
      r.tipoEnvase || '',
      r.cantidadEnvases,
      r.capacidadUnidad,
      r.tripleLavadoRealizado ? 'Sí' : 'No',
      r.perforadoInutilizado ? 'Sí' : 'No',
      estado === 'entregado_acopio' ? 'Entregado a acopio' : 'En bodega',
      zonaCfg.label,
      getDestinoDisplayLabel(r),
      r.ubicacionDetalle || '',
      r.fechaEntregaAcopio || '',
      r.numeroComprobante || '',
      r.responsable,
      r.observaciones || '',
    ].map(escapeCsvCell);
  });

  const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows.map((row) => row.join(';'))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = fundoNombre.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fundo';
  link.href = url;
  link.download = `triple-lavado-${safeName}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
