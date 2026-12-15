import { jsPDF } from 'jspdf';
import autoTable, { UserOptions } from 'jspdf-autotable';
import {
  AppStateData,
  ConfigControlHeladas,
  ControlHeladaRegistro,
  EventualidadHuerto,
  ExplotacionAgricola,
  FocoPsaRegistro,
  InsumoInventario,
  MaquinariaEquipo,
  OrdenTrabajoFitosanitaria,
  Parcela,
  RegistroDesinfeccionHuerto,
  RegistroExtraccionPozo,
  RegistroLabor,
  RegistroMantencionMaquinaria,
  SectorRiego,
  TareaAgronomica,
  TurnoRiego,
} from '../types/campo';
import { normalizarCondicionHorasFrio } from './agroClimaCalculos';
import {
  formatProductDateLabel,
  isProductoSinVencimiento,
} from './productDates';
import { evaluateAutorizacionKiwiPorTexto } from './agroquimicosCatalogo';
import { calcularETc, resolveClimaKc } from './evapotranspiracion';
import {
  calcularCargasNebulizador,
  calcularDosisPorCargaEstanque,
  getOrdenProductosMezcla,
} from './mezclaNebulizador';
import {
  formatResumenLotesConsumidos,
  getLotesEfectivosInsumo,
  ordenarLotesFefo,
} from './fefoInventario';

export type PdfSectionKey =
  | 'cuarteles'
  | 'bodega_fito'
  | 'bodega_riego'
  | 'maquinaria'
  | 'pozo'
  | 'riego'
  | 'ordenes'
  | 'labores'
  | 'clima_frio'
  | 'control_heladas'
  | 'fenologia'
  | 'reproductivo'
  | 'cosecha'
  | 'sanidad_psa'
  | 'laboratorio_bpa'
  | 'tareas_temporadas';

export interface PdfSectionMeta {
  key: PdfSectionKey;
  label: string;
  description: string;
  countResolver: (data: Partial<AppStateData>, sectores?: SectorRiego[]) => number;
}

const FITO_TYPES = [
  'fungicida',
  'bactericida',
  'insecticida_acaricida',
  'insecticida',
  'acaricida',
  'fungicida_bactericida',
  'elicitor_psa',
  'bioestimulante',
  'fitorregulador',
  'fertilizante_foliar',
  'fertilizante_suelo',
  'herbicida',
  'coadyuvante',
  'rompedor_dormancia',
  'enmienda',
  'desinfectante',
  'protector_poda',
  'otro_kiwi',
];

const MATERIAL_TYPES = ['riego', 'alambre', 'polin', 'malla', 'herramienta', 'epp', 'otro'];
const MATERIAL_CATS = [
  'insumo_riego',
  'alambre_estructura',
  'polin_madera',
  'malla_cobertor',
  'herramienta_equipo',
  'epp_seguridad',
  'otro',
];

export function esItemFitosanitario(item: InsumoInventario): boolean {
  if (item.categoriaBodega === 'material_riego') return false;
  if (item.categoriaBodega === 'fitosanitario') return true;
  return (
    FITO_TYPES.includes(item.tipo) ||
    item.categoria === 'fitosanitario' ||
    item.categoria === 'fertilizante'
  );
}

export function esItemMaterialRiego(item: InsumoInventario): boolean {
  if (item.categoriaBodega === 'fitosanitario') return false;
  if (item.categoriaBodega === 'material_riego') return true;
  return (
    MATERIAL_TYPES.includes(item.tipo) ||
    (!!item.categoria && MATERIAL_CATS.includes(item.categoria))
  );
}

export const PDF_SECTIONS_META: PdfSectionMeta[] = [
  {
    key: 'bodega_fito',
    label: 'Bodega de Fitosanitarios & Fertilizantes',
    description: 'Agroquímicos, ingredientes activos, N° SAG, lotes, vencimientos, carencias y stock.',
    countResolver: (d) => (d.inventario || []).filter(esItemFitosanitario).length,
  },
  {
    key: 'bodega_riego',
    label: 'Bodega de Riego, Materiales & Herramientas',
    description: 'Insumos de riego, alambres, polines, mallas, EPP, especificaciones y stock.',
    countResolver: (d) => (d.inventario || []).filter(esItemMaterialRiego).length,
  },
  {
    key: 'maquinaria',
    label: 'Parque de Maquinarias & Mantenciones',
    description: 'Tractores, nebulizadores, horómetros, frecuencia de servicio y bitácora técnica.',
    countResolver: (d) => (d.maquinarias?.length || 0) + (d.registrosMantencion?.length || 0),
  },
  {
    key: 'cuarteles',
    label: 'Cuarteles & Puntos del Predio',
    description: 'Superficie, variedades, portainjertos, polinizadores, conducción y puntos GIS.',
    countResolver: (d) => (d.parcelas?.length || 0) + (d.lugares?.length || 0),
  },
  {
    key: 'pozo',
    label: 'Control de Pozo Profundo DGA',
    description: 'Sectores de riego, horómetros, flujómetros (m³), caudales (L/s) y niveles.',
    countResolver: (d, s) => (d.registrosPozo?.length || 0) + (s?.length || 0),
  },
  {
    key: 'riego',
    label: 'Turnos de Riego & Parámetros Estándar',
    description: 'Caudalímetro (ini/fin), caudal (L/s), lámina bruta/neta, eficiencia, presiones, fertirriego (solución madre e inyección).',
    countResolver: (d) => d.turnosRiego?.length || 0,
  },
  {
    key: 'ordenes',
    label: 'Órdenes de Trabajo Fitosanitarias',
    description: 'Recetas agronómicas, mezclas de productos, dosis/ha, EPP, carencia y ejecución.',
    countResolver: (d) => d.ordenesTrabajo?.length || 0,
  },
  {
    key: 'labores',
    label: 'Cuaderno Histórico de Labores',
    description: 'Aplicaciones, podas, fertilizaciones, riegos, monitoreos y responsables.',
    countResolver: (d) => d.labores?.length || 0,
  },
  {
    key: 'clima_frio',
    label: 'Clima, Horas Frío, GDD & Eventualidades',
    description: 'Resumen agroclimático, bitácora térmica (HF/GDD) y registro anual de eventualidades (heladas, granizo, viento).',
    countResolver: (d) => (d.registrosTermicos?.length || 0) + (d.eventualidades?.length || 0) + (d.horasFrio ? 1 : 0),
  },
  {
    key: 'control_heladas',
    label: 'Control Activo de Heladas',
    description: 'Turnos de defensa antiheladas, T° encendido/mínima/bulbo húmedo, m³ aspersión, combustible, checklist y daño.',
    countResolver: (d) => d.controlesHelada?.length || 0,
  },
  {
    key: 'fenologia',
    label: 'Seguimiento & Catálogo Fenológico',
    description: 'Estados BBCH por cuartel, fechas, avances y estados personalizados.',
    countResolver: (d) =>
      (d.fenologia?.length || 0) + (d.estadosFenologicosPersonalizados?.length || 0),
  },
  {
    key: 'reproductivo',
    label: 'Ciclo Reproductivo (Brotación a Cuaja)',
    description: 'Brotación, botones florales, sincronía, polinización/colmenas, raleo y cuaja.',
    countResolver: (d) =>
      (d.muestreosBrotacion?.length || 0) +
      (d.conteosBotones?.length || 0) +
      (d.sincroniasFlorales?.length || 0) +
      (d.polinizacion?.length || 0) +
      (d.aplicacionesPolen?.length || 0) +
      (d.planesCargaRaleo?.length || 0) +
      (d.evaluacionesCuajaSemillas?.length || 0),
  },
  {
    key: 'cosecha',
    label: 'Madurez, Cosecha & Packing',
    description: 'Muestreos °Brix/firmeza/MS, despacho de bins y liquidación técnica en kg/cajas.',
    countResolver: (d) =>
      (d.muestreosMadurez?.length || 0) +
      (d.cosechasLote?.length || 0) +
      (d.liquidacionesPacking?.length || 0),
  },
  {
    key: 'sanidad_psa',
    label: 'Sanidad Psa & Bitácora Bioseguridad',
    description: 'Matriz de incidencia Psa por cuartel, registro de focos y desinfección de tijeras/equipos (SAG / GlobalGAP).',
    countResolver: (d) =>
      (d.planillaBpa?.focosPsa?.length || 0) + (d.planillaBpa?.bioseguridadLogs?.length || 0),
  },
  {
    key: 'laboratorio_bpa',
    label: 'Laboratorio, Envases, Calibración & BPA',
    description: 'Análisis suelo/agua/foliar/LMR, triple lavado, calibraciones y planilla BPA.',
    countResolver: (d) =>
      (d.analisisLaboratorio?.length || 0) +
      (d.registrosEnvases?.length || 0) +
      (d.calibracionesEquipo?.length || 0) +
      (d.planillaBpa?.items?.length || 0),
  },
  {
    key: 'tareas_temporadas',
    label: 'Tareas, Temporadas & Equipo Técnico',
    description: 'Plan de tareas del huerto, comparativo entre temporadas y equipo autorizado.',
    countResolver: (d) =>
      (d.tareasHuerto?.length || 0) +
      (d.resumenesTemporada?.length || 0) +
      (d.usuarios?.length || 0),
  },
];

// Helpers de formato seguro para PDF (sin emojis ni valores undefined/null)
function str(val: unknown, fallback = '—'): string {
  if (val === null || val === undefined) return fallback;
  const s = String(val).trim();
  return s.length > 0 ? s : fallback;
}

function num(val: unknown, decimals = 1, fallback = '—'): string {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  if (Number.isNaN(n)) return fallback;
  return Number.isInteger(n) && decimals === 0
    ? n.toLocaleString('es-CL')
    : n.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}

function sanitizeFileName(raw: string): string {
  return (raw || 'huerto')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getLastFinalY(doc: jsPDF, fallback = 40): number {
  const internalDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return internalDoc.lastAutoTable?.finalY ?? fallback;
}

function createLandscapeDoc(): jsPDF {
  return new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
}

function drawDocumentHeader(
  doc: jsPDF,
  titulo: string,
  subtitulo: string,
  explotacion?: ExplotacionAgricola,
  extraMeta?: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;

  // Banner superior verde oscuro
  doc.setFillColor(6, 78, 59); // #064e3b
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(167, 243, 208); // emerald-200
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('CUADERNO DIGITAL DE CAMPO · REGISTRO OFICIAL DE TRAZABILIDAD', marginX, 7.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(titulo, marginX, 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(236, 253, 245);
  doc.text(subtitulo, marginX, 20);

  const fechaStr = `Emitido: ${new Date().toLocaleDateString('es-CL')} ${new Date().toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
  doc.setFontSize(8);
  doc.text(fechaStr, pageWidth - marginX, 14.5, { align: 'right' });
  if (extraMeta) {
    doc.text(extraMeta, pageWidth - marginX, 20, { align: 'right' });
  }

  // Bloque ficha de explotación
  const cardY = 27;
  doc.setFillColor(245, 245, 244); // stone-100
  doc.setDrawColor(214, 211, 209); // stone-300
  doc.roundedRect(marginX, cardY, pageWidth - marginX * 2, 16, 1.5, 1.5, 'FD');

  doc.setTextColor(28, 25, 23); // stone-900
  doc.setFontSize(7.5);

  const predio = explotacion?.nombreFundo || 'Predio Agrícola';
  const rut = explotacion?.rut || 'Sin RUT';
  const ubicacion = [explotacion?.direccion, explotacion?.comuna, explotacion?.region]
    .filter(Boolean)
    .join(', ') || '—';
  const superficie = `${num(explotacion?.superficieKiwisHa ?? 0, 1)} ha Kiwis / ${num(
    explotacion?.superficieTotalHa ?? 0,
    1
  )} ha Totales`;
  const repLegal = explotacion?.representanteLegal || '—';
  const agronomo = explotacion?.asesorAgronomo
    ? `${explotacion.asesorAgronomo}${
        explotacion.registroColegioAgronomos ? ` (Reg. ${explotacion.registroColegioAgronomos})` : ''
      }`
    : '—';
  const certs = explotacion?.certificaciones?.length
    ? explotacion.certificaciones.join(', ')
    : '—';

  doc.setFont('helvetica', 'bold');
  doc.text('Predio:', marginX + 3, cardY + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${predio} (RUT ${rut})`, marginX + 15, cardY + 5);

  doc.setFont('helvetica', 'bold');
  doc.text('Ubicación:', marginX + 95, cardY + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(ubicacion.slice(0, 58), marginX + 112, cardY + 5);

  doc.setFont('helvetica', 'bold');
  doc.text('Superficie:', marginX + 205, cardY + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(superficie, marginX + 222, cardY + 5);

  doc.setFont('helvetica', 'bold');
  doc.text('Rep. Legal:', marginX + 3, cardY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(repLegal.slice(0, 42), marginX + 20, cardY + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Asesor Agrónomo:', marginX + 95, cardY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(agronomo.slice(0, 48), marginX + 122, cardY + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Certificaciones:', marginX + 205, cardY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(certs.slice(0, 36), marginX + 229, cardY + 11.5);

  return cardY + 21;
}

function ensureSpaceForSection(doc: jsPDF, currentY: number, minNeeded = 32): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + minNeeded > pageHeight - 14) {
    doc.addPage();
    return 14;
  }
  return currentY;
}

function drawSectionBanner(
  doc: jsPDF,
  y: number,
  title: string,
  countText: string,
  accentRgb: [number, number, number] = [6, 78, 59]
): number {
  const startY = ensureSpaceForSection(doc, y, 28);
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;

  doc.setFillColor(236, 253, 245); // suave
  if (accentRgb[0] !== 6) {
    doc.setFillColor(245, 245, 244);
  }
  doc.rect(marginX, startY, pageWidth - marginX * 2, 7.5, 'F');
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.rect(marginX, startY, 2.2, 7.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(28, 25, 23);
  doc.text(title, marginX + 5, startY + 5.1);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(87, 83, 78);
  doc.text(countText, pageWidth - marginX - 3, startY + 5.1, { align: 'right' });

  return startY + 9.5;
}

function renderTable(
  doc: jsPDF,
  startY: number,
  head: string[],
  body: (string | number)[][],
  emptyText = 'Sin registros ingresados en este módulo.',
  headFillRgb: [number, number, number] = [6, 78, 59],
  columnStyles?: UserOptions['columnStyles']
): number {
  const safeBody =
    body.length > 0
      ? body
      : [[{ content: emptyText, colSpan: head.length, styles: { halign: 'center', fontStyle: 'italic', textColor: [120, 113, 108] } }]];

  autoTable(doc, {
    startY,
    head: [head],
    body: safeBody as UserOptions['body'],
    theme: 'striped',
    margin: { left: 12, right: 12, bottom: 14, top: 12 },
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: 1.8,
      textColor: [28, 25, 23],
      overflow: 'linebreak',
      valign: 'middle',
      lineColor: [231, 229, 228],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: headFillRgb,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
      cellPadding: 2,
    },
    alternateRowStyles: {
      fillColor: [245, 245, 244],
    },
    columnStyles,
  });

  return getLastFinalY(doc, startY + 12) + 5;
}

function applyFooters(doc: jsPDF, docLabel: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(214, 211, 209);
    doc.line(marginX, pageHeight - 10, pageWidth - marginX, pageHeight - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 113, 108);
    doc.text(
      `${docLabel} · Documento generado desde Cuaderno Digital de Campo`,
      marginX,
      pageHeight - 5.5
    );
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - marginX, pageHeight - 5.5, {
      align: 'right',
    });
  }
}

// ==================== CONSTRUCTORES POR SECCIÓN ====================

const DESTINO_LABEL: Record<string, string> = {
  kiwi: 'Kiwi Hayward',
  quinta_frutal: 'Quinta Frutal',
  vivero: 'Vivero',
  casa_patronal: 'Casa Patronal',
  general: 'Infraestructura / General',
};

const CAT_FITO_LABEL: Record<string, string> = {
  herbicida: 'Herbicida',
  fungicida: 'Fungicida',
  acaricida: 'Acaricida',
  insecticida: 'Insecticida',
  coadyuvante: 'Coadyuvante',
  bactericida: 'Bactericida',
  bioestimulante: 'Bioestimulante',
  fitorregulador: 'Fitorregulador',
  fungicida_bactericida: 'Fungicida + Bactericida',
  elicitor_psa: 'Elicitor PSA',
  enmienda: 'Enmienda',
  fertilizante: 'Fertilizante',
  desinfectante: 'Desinfectante (Tijeras/Equipos)',
  protector_poda: 'Protector / Pasta Poda',
  otro_kiwi: 'Otros Productos Kiwi',
};

const CAT_MATERIAL_LABEL: Record<string, string> = {
  insumo_riego: 'Insumos de Riego',
  alambre_estructura: 'Alambres & Estructura',
  polin_madera: 'Polines & Maderas',
  malla_cobertor: 'Mallas & Cobertores',
  herramienta_equipo: 'Herramientas & Equipos',
  epp_seguridad: 'EPP & Seguridad',
  otro: 'Ferretería & Otros',
};

function renderBodegaFitoSection(
  doc: jsPDF,
  startY: number,
  items: InsumoInventario[]
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'BODEGA DE FITOSANITARIOS & FERTILIZANTES',
    `${items.length} productos`
  );

  const head = [
    'Producto Comercial',
    'Categoría',
    'Ingrediente Activo / Composición',
    'Reg. SAG / Lote',
    'Stock Actual / Mín.',
      'Carencia / REI',
      'Fab. / Venc.',
      'Destinos / Ubicación',
      'Dosis & Obs.',
    ];

    const body = items.map((item) => {
      const catKey = item.categoriaFito || item.tipo || 'fitosanitario';
      const kiwiEval =
        typeof item.autorizadoKiwi === 'boolean' && item.estadoAutorizacionKiwi
          ? {
              estadoAutorizacionKiwi: item.estadoAutorizacionKiwi,
            }
          : evaluateAutorizacionKiwiPorTexto(
              item.nombreComercial,
              item.ingredienteActivo || item.composicionFertilizante || '',
              catKey
            );
      const kiwiTag =
        kiwiEval.estadoAutorizacionKiwi === 'autorizado'
          ? 'Autorizado Kiwi'
          : kiwiEval.estadoAutorizacionKiwi === 'exento'
          ? 'Exento Kiwi'
          : kiwiEval.estadoAutorizacionKiwi === 'no_autorizado'
          ? 'No Autorizado Kiwi'
          : 'Revisar Kiwi';
      const catTxt = `${CAT_FITO_LABEL[catKey] || str(catKey)}\n[${kiwiTag}]`;
      const composicion =
        catKey === 'fertilizante'
          ? [
              item.composicionFertilizante,
              item.estadoFertilizante,
              item.solubilidadFertilizante,
            ]
              .filter(Boolean)
              .join(' · ') || '—'
          : str(item.ingredienteActivo || item.especificacionTecnica);

      const lotesFefo = ordenarLotesFefo(getLotesEfectivosInsumo(item), item.id);
      const lotesResumen =
        lotesFefo.length > 1 || lotesFefo.some((l) => l.vencido)
          ? lotesFefo
              .map(
                (l) =>
                  `${l.codigoLote} (${num(l.stockActual, 2)}${
                    l.vencido
                      ? ' [VENCIDO]'
                      : l.sinVencimiento
                      ? ''
                      : ` · V:${formatProductDateLabel(l.fechaVencimiento)}`
                  })`
              )
              .join('; ')
          : str(item.lote);
      const sagLote = `${str(item.numeroRegistroSAG, 'S/R')}\n${
        lotesFefo.length > 1 ? 'Lotes FEFO' : 'Lote'
      }: ${lotesResumen}\nFab: ${str(item.fabricante)}`;
      const bajoMin = (item.stockMinimo || 0) > 0 && item.stockActual <= item.stockMinimo;
      const stockTxt = `${num(item.stockActual, 2)} ${item.unidad}\nMín: ${num(
        item.stockMinimo,
        2
      )} ${item.unidad}${bajoMin ? ' (BAJO)' : ''}`;
      const carenciaTxt =
        item.tieneCarencia === false
          ? `Exento\nREI: ${item.tiempoReingresoHoras ?? 0}h`
          : `${item.periodoCarenciaDias ?? 0} días\nREI: ${item.tiempoReingresoHoras ?? 0}h`;
      const vencTxt = isProductoSinVencimiento(item)
        ? 'Sin vencimiento'
        : formatProductDateLabel(item.fechaVencimiento, 'Sin vencimiento');
      const tieneLoteVencido = lotesFefo.some((l) => l.vencido && l.stockActual > 0);
      const fechasTxt = `Fab: ${formatProductDateLabel(item.fechaElaboracion)}\nVenc: ${vencTxt}${
        tieneLoteVencido ? '\n[LOTE VENCIDO]' : ''
      }`;
    const destinosTxt = (item.destinosUso?.length ? item.destinosUso : ['kiwi'])
      .map((d) => DESTINO_LABEL[d] || d)
      .join(', ');
    const ubicDest = `${destinosTxt}\n${str(item.ubicacionBodega)}`;
    const dosisObs = [
      item.dosisRecomendadaHa ? `Dosis: ${item.dosisRecomendadaHa}` : '',
      item.consumoHistoricoAcumulado
        ? `Consumo hist.: ${num(item.consumoHistoricoAcumulado, 2)} ${item.unidad}`
        : '',
      item.observaciones || '',
    ]
      .filter(Boolean)
      .join('\n') || '—';

    return [
      item.nombreComercial,
      catTxt,
      composicion,
      sagLote,
      stockTxt,
      carenciaTxt,
      fechasTxt,
      ubicDest,
      dosisObs,
    ];
  });

  y = renderTable(
    doc,
    y,
    head,
    body,
    'No hay productos fitosanitarios ni fertilizantes registrados en bodega.',
    [6, 78, 59]
  );
  return y;
}

function renderBodegaMaterialesSection(
  doc: jsPDF,
  startY: number,
  items: InsumoInventario[]
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'BODEGA DE MATERIALES, RIEGO & HERRAMIENTAS',
    `${items.length} artículos`,
    [30, 58, 138]
  );

  const head = [
    'Material / Artículo',
    'Categoría',
    'Especificación Técnica',
    'Marca / Proveedor',
    'Stock Actual / Mín.',
    'Consumo Acum.',
    'Fab. / Venc.',
    'Destinos / Ubicación',
    'Observaciones',
  ];

  const body = items.map((item) => {
    const catKey = item.categoriaMaterial || item.categoria || item.tipo || 'otro';
    const catTxt = CAT_MATERIAL_LABEL[catKey] || str(catKey);
    const bajoMin = (item.stockMinimo || 0) > 0 && item.stockActual <= item.stockMinimo;
    const stockTxt = `${num(item.stockActual, 2)} ${item.unidad}\nMín: ${num(
      item.stockMinimo,
      2
    )} ${item.unidad}${bajoMin ? ' (BAJO)' : ''}`;
    const destinosTxt = (item.destinosUso?.length ? item.destinosUso : ['kiwi'])
      .map((d) => DESTINO_LABEL[d] || d)
      .join(', ');
    const vencTxt = isProductoSinVencimiento(item)
      ? 'Sin vencimiento'
      : formatProductDateLabel(item.fechaVencimiento, 'Sin vencimiento');

    return [
      item.nombreComercial,
      catTxt,
      str(item.especificacionTecnica || item.ingredienteActivo),
      str(item.fabricante),
      stockTxt,
      `${num(item.consumoHistoricoAcumulado || 0, 2)} ${item.unidad}`,
      `Fab: ${formatProductDateLabel(item.fechaElaboracion)}\nVenc: ${vencTxt}`,
      `${destinosTxt}\n${str(item.ubicacionBodega)}`,
      str(item.observaciones),
    ];
  });

  y = renderTable(
    doc,
    y,
    head,
    body,
    'No hay materiales de riego ni herramientas registrados en bodega.',
    [30, 58, 138]
  );
  return y;
}

const ESTADO_MAQ_LABEL: Record<string, string> = {
  operativo: 'Operativo',
  mantencion_proxima: 'Mantención Próxima',
  en_taller: 'En Taller',
  fuera_servicio: 'Fuera de Servicio',
};

function renderMaquinariaSection(
  doc: jsPDF,
  startY: number,
  maquinarias: MaquinariaEquipo[],
  mantenciones: RegistroMantencionMaquinaria[]
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'PARQUE DE MAQUINARIAS & EQUIPOS',
    `${maquinarias.length} equipos`,
    [146, 64, 14]
  );

  const headMaq = [
    'Código',
    'Equipo / Nombre',
    'Tipo',
    'Marca / Modelo (Año)',
    'Patente / Serie',
    'Horómetro Actual',
    'Últ. / Próx. Servicio',
    'Estado',
    'Operador & Obs.',
  ];

  const bodyMaq = maquinarias.map((m) => {
    const usaHorometro = m.tieneHorometro !== false;
    const modalidad =
      m.modalidadMantencion || (usaHorometro ? 'horometro' : 'calendario');
    const patenteTxt =
      m.sinPatente || !m.patenteOSerie || m.patenteOSerie === 'S/N'
        ? m.patenteOSerie &&
          m.patenteOSerie !== 'Sin patente' &&
          m.patenteOSerie !== 'S/N'
          ? `Sin patente\n(${m.patenteOSerie})`
          : 'Sin patente'
        : str(m.patenteOSerie);

    let servicioTxt = '';
    if (modalidad === 'esporadica') {
      servicioTxt = `Últ: ${str(m.fechaUltimaMantencion, 'Sin registros')}\nSegún demanda (sin plazo fijo)`;
    } else if (modalidad === 'calendario') {
      const meses = m.frecuenciaMantencionMeses || 12;
      const freqLabel = meses === 12 ? 'Anual (1 vez/año)' : `Cada ${meses} meses`;
      servicioTxt = `Últ: ${str(m.fechaUltimaMantencion, '—')}\nPróx: ${str(m.fechaProximaMantencion, '—')} · ${freqLabel}`;
    } else {
      const freq = m.frecuenciaMantencionHoras || 250;
      const proxHrs = (m.horometroUltimaMantencion || 0) + freq;
      servicioTxt = `Últ: ${num(m.horometroUltimaMantencion, 1)}h (${str(
        m.fechaUltimaMantencion
      )})\nPróx: ${num(proxHrs, 1)}h · c/${freq}h`;
    }

    return [
      m.codigoInterno,
      m.nombre,
      str(m.tipo).replace(/_/g, ' '),
      `${str(m.marcaModelo, '—')} (${m.anio || '—'})`,
      patenteTxt,
      usaHorometro ? `${num(m.horometroActual, 1)} hrs` : 'Sin horómetro',
      servicioTxt,
      ESTADO_MAQ_LABEL[m.estado] || m.estado,
      `Operador: ${str(m.operadorAsignado, '—')}\n${str(m.observaciones, '')}`.trim() || '—',
    ];
  });

  y = renderTable(
    doc,
    y,
    headMaq,
    bodyMaq,
    'No hay maquinarias ni equipos registrados.',
    [146, 64, 14]
  );

  y = drawSectionBanner(
    doc,
    y,
    'BITÁCORA HISTÓRICA DE MANTENCIONES DE MAQUINARIA',
    `${mantenciones.length} mantenciones`,
    [146, 64, 14]
  );

  const headMant = [
    'Fecha',
    'Maquinaria',
    'Horómetro',
    'Tipo de Mantención',
    'Taller / Mecánico',
    'Repuestos Utilizados',
    'Observaciones',
  ];

  const bodyMant = mantenciones.map((r) => [
    r.fecha,
    r.maquinariaNombre,
    r.sinHorometro ? 'Por fecha' : `${num(r.horometro, 1)} hrs`,
    r.tipoMantencion,
    str(r.tallerOMecanico),
    str(r.repuestosUtilizados),
    str(r.observaciones),
  ]);

  y = renderTable(
    doc,
    y,
    headMant,
    bodyMant,
    'No hay registros de mantenciones técnicas.',
    [120, 53, 15]
  );

  return y;
}

function renderCuartelesSection(
  doc: jsPDF,
  startY: number,
  data: Partial<AppStateData>
): number {
  const parcelas = data.parcelas || [];
  const lugares = data.lugares || [];

  let y = drawSectionBanner(
    doc,
    startY,
    'CUARTELES PRODUCTIVOS DEL HUERTO',
    `${parcelas.length} cuarteles`
  );

  const headP = [
    'Código',
    'Cuartel',
    'Sup. (ha)',
    'Variedad / Portainjerto',
    'Polinizador',
    'Conducción / Marco',
    'Plantas/ha · Año',
    'Sectores Riego',
    'Fenología / Estado',
  ];

  const bodyP = parcelas.map((p) => {
    const sectores = p.sectoresRiego?.length
      ? p.sectoresRiego.join(', ')
      : String(p.sectorRiegoNumero || '—');
    const fen = `${str(p.estadoFenologico)}${
      p.fechaEstadoFenologico ? ` (${p.fechaEstadoFenologico})` : ''
    }\nEstado: ${str(p.estadoActual)}${p.lmrActivo ? ` · LMR: ${p.lmrActivo}` : ''}`;

    return [
      str(p.codigoCuartel),
      p.nombre,
      `${num(p.superficieHa, 2)} ha`,
      `${str(p.variedad)}\nPort: ${str(p.patronPortainjerto)}`,
      str(p.polinizador),
      `${str(p.sistemaConduccion)}\nMarco: ${str(p.marcoPlantacion)}`,
      `${num(p.plantasPorHa, 0)} pl/ha\nAño ${p.anioPlantacion || '—'}`,
      `Sector ${sectores}`,
      fen,
    ];
  });

  y = renderTable(doc, y, headP, bodyP, 'No hay cuarteles registrados.', [6, 78, 59]);

  y = drawSectionBanner(
    doc,
    y,
    'PUNTOS DE INTERÉS & INFRAESTRUCTURA DEL PREDIO',
    `${lugares.length} puntos`,
    [68, 64, 60]
  );

  const headL = ['Nombre', 'Tipo', 'Superficie (ha)', 'Latitud', 'Longitud', 'Descripción'];
  const bodyL = lugares.map((l) => [
    l.nombre,
    str(l.tipo).replace(/_/g, ' '),
    l.superficieHa ? `${num(l.superficieHa, 2)} ha` : '—',
    num(l.lat, 6),
    num(l.lng, 6),
    str(l.descripcion),
  ]);

  y = renderTable(
    doc,
    y,
    headL,
    bodyL,
    'No hay puntos de infraestructura registrados.',
    [68, 64, 60]
  );

  return y;
}

function renderPozoSection(
  doc: jsPDF,
  startY: number,
  registros: RegistroExtraccionPozo[],
  sectores: SectorRiego[]
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'SECTORES DE RIEGO CONFIGURADOS',
    `${sectores.length} sectores`,
    [30, 64, 175]
  );

  const headS = ['ID', 'Nombre Sector', 'Superficie (ha)', 'Caudal Diseño (L/s)', 'Descripción'];
  const bodyS = sectores.map((s) => [
    String(s.id),
    s.nombre,
    s.ha !== undefined ? `${num(s.ha, 2)} ha` : '—',
    s.caudalDisenoLs !== undefined ? `${num(s.caudalDisenoLs, 1)} L/s` : '—',
    str(s.descripcion),
  ]);

  y = renderTable(
    doc,
    y,
    headS,
    bodyS,
    'Sin sectores de riego configurados.',
    [30, 64, 175]
  );

  y = drawSectionBanner(
    doc,
    y,
    'CONTROL DE POZO PROFUNDO · FISCALIZACIÓN DGA',
    `${registros.length} registros`,
    [30, 64, 175]
  );

  const headR = [
    'Fecha / Hora',
    'Sector Destino',
    'Horómetro (Ini - Fin / Hrs)',
    'Flujómetro m³ (Ini - Fin)',
    'Extraído (m³ / L)',
    'Caudales (Ini / Fin / Prom)',
    'Niveles (Est / Din)',
    'Operador / Obs.',
  ];

  const bodyR = registros.map((r) => [
    `${r.fecha}\n${r.hora}${r.horaTermino ? ` - ${r.horaTermino}` : ''}`,
    str(r.sectorDestino),
    `${num(r.horometroInicialHoras, 1)} - ${num(r.horometroFinalHoras, 1)}\n(${num(
      r.horasHorometro || r.horasBombeo,
      2
    )} hrs)`,
    `${num(r.lecturaInicialM3, 1)} - ${num(r.lecturaFinalM3, 1)}`,
    `${num(r.metrosCubicosExtraidos, 1)} m³\n(${num(r.litrosTotales, 0)} L)`,
    `${num(r.caudalInicialLs, 1)} / ${num(r.caudalFinalLs, 1)} / Prom ${num(
      r.caudalPromedioLs,
      1
    )} L/s`,
    `Est: ${r.nivelEstaticoM ?? '—'} m\nDin: ${r.nivelDinamicoM ?? '—'} m`,
    `${str(r.operadorBomba)}${r.observaciones ? `\n${r.observaciones}` : ''}`,
  ]);

  y = renderTable(
    doc,
    y,
    headR,
    bodyR,
    'No hay muestreos ni lecturas DGA registradas en pozo.',
    [30, 64, 175]
  );

  return y;
}

function renderRiegoSection(
  doc: jsPDF,
  startY: number,
  turnos: TurnoRiego[],
  sectores: SectorRiego[]
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'CONTROL DE TURNOS DE RIEGO, PARÁMETROS HIDRÁULICOS & FERTIRRIEGO',
    `${turnos.length} turnos`,
    [14, 116, 144]
  );

  if (sectores.length > 0 && turnos.length === 0) {
    // Igual mostramos el detalle si no hay turnos
  }

  const head = [
    'Fecha / Horario / Hrs',
    'Sector / Método / Sup.',
    'Cuarteles Regados',
    'Caudalímetro (Ini/Fin) & Vol.',
    'Caudal Medido (L/s · m³/h)',
    'Lámina Bruta / Neta (Efic.)',
    'Presiones (Pre/Cab/Fin) & Filtros',
    'Fertirriego (Sol. Madre & Inyec.)',
    'Operador & Obs.',
  ];

  const body = turnos.map((t) => {
    const qMedidoLs =
      t.caudalMedidoLs !== undefined
        ? t.caudalMedidoLs
        : t.duracionHoras > 0 && t.volumenM3 > 0
        ? (t.volumenM3 * 1000) / (t.duracionHoras * 3600)
        : 0;
    const qM3h = t.duracionHoras > 0 && t.volumenM3 > 0 ? t.volumenM3 / t.duracionHoras : 0;
    const ef = t.eficienciaRiegoPct ?? 90;
    const neta = t.laminaNetaMm !== undefined ? t.laminaNetaMm : t.laminaAguaMm * (ef / 100);

    const fertiTxt = t.conFertirriego
      ? [
          str(t.fertilizanteInyectado || 'Fertirriego'),
          `Sol. Madre: ${num(t.solucionMadreFertilizanteKg ?? t.dosisFertilizanteKg ?? 0, 1)} kg${
            t.solucionMadreVolumenLitros ? ` / ${num(t.solucionMadreVolumenLitros, 0)} L` : ''
          }`,
          t.inyeccionLitrosPorMin ? `Inyección: ${num(t.inyeccionLitrosPorMin, 1)} L/min` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : 'Solo agua';

    return [
      `${t.fecha}\n${t.horaInicio}${t.horaTermino ? ` - ${t.horaTermino}` : ''}\n(${num(t.duracionHoras, 2)} hrs)`,
      `${t.sectorNombre}\n${t.metodoRiego || 'Goteo'}${t.superficieRegadaHa ? ` · ${num(t.superficieRegadaHa, 2)} ha` : ''}`,
      t.cuartelesInvolucrados?.length ? t.cuartelesInvolucrados.join(', ') : '—',
      `${
        t.caudalimetroInicialM3 !== undefined || t.caudalimetroFinalM3 !== undefined
          ? `Ini: ${num(t.caudalimetroInicialM3 ?? 0, 1)}\nFin: ${num(t.caudalimetroFinalM3 ?? 0, 1)}\n`
          : ''
      }Vol: ${num(t.volumenM3, 1)} m³`,
      `${qMedidoLs > 0 ? `${num(qMedidoLs, 2)} L/s` : '—'}${qM3h > 0 ? `\n(${num(qM3h, 1)} m³/h)` : ''}${
        t.caudalInicialLs || t.caudalFinalLs
          ? `\nIni/Fin: ${num(t.caudalInicialLs ?? 0, 1)}/${num(t.caudalFinalLs ?? 0, 1)}`
          : ''
      }`,
      `Bruta: ${num(t.laminaAguaMm, 1)} mm\nNeta: ${num(neta, 1)} mm\n(Efic. ${num(ef, 0)}%)`,
      `${t.presionPreFiltroBar !== undefined ? `Pre: ${num(t.presionPreFiltroBar, 2)}b\n` : ''}Cab: ${num(t.presionCabezalBar, 2)}b · Fin: ${num(t.presionFinLineaBar, 2)}b\n${t.estadoFiltros || 'Limpios'}`,
      fertiTxt,
      `${str(t.operadorRiego)}${t.observaciones ? `\n${t.observaciones}` : ''}`,
    ];
  });

  y = renderTable(
    doc,
    y,
    head,
    body,
    'No hay turnos de riego registrados.',
    [14, 116, 144]
  );
  return y;
}

function renderOrdenesMaterialesRiegoSection(
  doc: jsPDF,
  startY: number,
  ordenesMat: OrdenTrabajoFitosanitaria[]
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'ÓRDENES DE ENTREGA — BODEGA DE RIEGO Y MATERIALES',
    `${ordenesMat.length} entregas`,
    [30, 58, 138]
  );

  const head = [
    'Orden / Fechas',
    'Destino / Sector',
    'Faena / Motivo de Entrega',
    'Materiales & Cantidades Entregadas',
    'Autoriza / Recibe',
    'Estado / Observaciones',
  ];

  const body = ordenesMat.map((o) => {
    const dest = DESTINO_LABEL[o.destinoAplicacion || 'kiwi'] || 'Infraestructura / General';
    const lugares =
      (o.destinoAplicacion || 'kiwi') === 'kiwi'
        ? o.parcelasNombres?.join(', ') || 'Cuarteles de Kiwi'
        : str(o.nombreSectorNoKiwi, 'General Predio');

    const mats =
      o.productos && o.productos.length > 0
        ? o.productos
            .map(
              (p) =>
                `• ${p.nombreInsumo}${p.ubicacionBodega ? ` (${p.ubicacionBodega})` : ''}: ${num(
                  p.totalProductoRequerido,
                  2
                )} ${p.unidad}`
            )
            .join('\n')
        : `${o.nombreInsumo}: ${num(o.totalProductoRequerido, 2)} ${o.unidad}`;

    const receptor = o.destinatarioEntrega || o.aplicadorNombre;

    return [
      `${o.codigoReceta}\nEmisión: ${o.fechaEmision}\nProg: ${o.fechaProgramada}`,
      `${dest}\n${lugares}`,
      o.objetivoFitosanitario,
      mats,
      `Autoriza: ${str(o.ingenieroAgronomoNombre)}\nRecibe: ${str(receptor)}${
        o.fechaEjecucion ? ` (${o.fechaEjecucion})` : ''
      }`,
      `${o.estado === 'completada' ? 'ENTREGADO' : o.estado.toUpperCase()}${
        o.observacionesTecnicas ? `\n${o.observacionesTecnicas}` : ''
      }`,
    ];
  });

  y = renderTable(
    doc,
    y,
    head,
    body,
    'No hay órdenes de entrega de bodega de riego o materiales registradas.',
    [30, 58, 138]
  );
  return y;
}

function renderOrdenesSection(
  doc: jsPDF,
  startY: number,
  ordenes: OrdenTrabajoFitosanitaria[]
): number {
  const ordenesFito = ordenes.filter((o) => o.tipoOrden !== 'entrega_material_riego');
  const ordenesMat = ordenes.filter((o) => o.tipoOrden === 'entrega_material_riego');

  let y = drawSectionBanner(
    doc,
    startY,
    'ÓRDENES DE TRABAJO Y RECETAS FITOSANITARIAS',
    `${ordenesFito.length} órdenes`,
    [88, 28, 135]
  );

  const head = [
    'Receta / Fechas',
    'Destino & Cuarteles',
    'Sup. (ha)',
    'Objetivo Fitosanitario',
    'Productos, Ing. Activo & Dosis',
    'Agua Aplicada / Carencia / REI',
    'EPP Requerido',
    'Agrónomo / Aplicador',
    'Estado / Obs.',
  ];

  const body = ordenesFito.map((o) => {
    const dest = DESTINO_LABEL[o.destinoAplicacion || 'kiwi'] || 'Kiwi Hayward';
    const lugares =
      (o.destinoAplicacion || 'kiwi') === 'kiwi'
        ? o.parcelasNombres?.join(', ') || '—'
        : str(o.nombreSectorNoKiwi);

    const productosOrdenados = getOrdenProductosMezcla(o);
    const prods = productosOrdenados
      .map((p, idx) => {
        const loteFefo =
          p.lotesConsumidos && p.lotesConsumidos.length > 0
            ? ` · Lote FEFO: ${formatResumenLotesConsumidos(p.lotesConsumidos)}`
            : p.loteAsignado
            ? ` · Lote FEFO: ${p.loteAsignado}`
            : '';
        return `${p.ordenMezcla || idx + 1}° ${p.nombreInsumo}${p.ingredienteActivoOComposicion ? ` [${p.ingredienteActivoOComposicion}]` : ''} (${p.numeroRegistroSAG || 'S/R'}): ${num(
          p.dosisPorHa,
          2
        )} ${p.unidad}/ha -> Total ${num(p.totalProductoRequerido, 2)} ${p.unidad}${loteFefo}`;
      })
      .join('\n');

    const totalAguaL =
      o.totalAguaAplicadaL ?? Number((o.superficieTotalHa * (o.volumenCaldoLHa || 0)).toFixed(0));

    return [
      `${o.codigoReceta}\nEmisión: ${o.fechaEmision}\nProg: ${o.fechaProgramada}`,
      `${dest}\n${lugares}`,
      `${num(o.superficieTotalHa, 2)} ha`,
      o.objetivoFitosanitario,
      prods,
      `Agua: ${num(totalAguaL, 0)} L\n(${num(o.volumenCaldoLHa, 0)} L/ha)\nCarencia: ${o.carenciaDias}d · REI: ${
        o.tiempoReingresoHoras
      }h`,
      o.eppRequerido?.length ? o.eppRequerido.join(', ') : '—',
      `Agrónomo: ${str(o.ingenieroAgronomoNombre)}\nAplicador: ${str(
        o.aplicadorNombre
      )}${o.fechaEjecucion ? ` (${o.fechaEjecucion})` : ''}`,
      `${o.estado.toUpperCase()}${o.observacionesTecnicas ? `\n${o.observacionesTecnicas}` : ''}`,
    ];
  });

  y = renderTable(
    doc,
    y,
    head,
    body,
    'No hay órdenes de trabajo fitosanitarias emitidas.',
    [88, 28, 135]
  );

  if (ordenesMat.length > 0) {
    y = renderOrdenesMaterialesRiegoSection(doc, y + 6, ordenesMat);
  }

  return y;
}

function renderLaboresSection(
  doc: jsPDF,
  startY: number,
  labores: RegistroLabor[]
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'CUADERNO HISTÓRICO DE LABORES DE CAMPO',
    `${labores.length} labores`
  );

  const head = [
    'Fecha / Hora',
    'Cuartel',
    'Tipo Labor',
    'Producto / Ing. Activo / Comp.',
    'Dosis / Agua Aplicada',
    'Carencia / REI',
    'Objetivo / Método / Maq.',
    'Aplicador / Responsable / SAG',
    'Clima & Descripción',
  ];

  const body = labores.map((l) => {
    const prodParts = [
      l.nombreInsumo || '',
      l.lotesConsumidos && l.lotesConsumidos.length > 0
        ? `Lote FEFO: ${formatResumenLotesConsumidos(l.lotesConsumidos)}`
        : l.loteAsignado
        ? `Lote FEFO: ${l.loteAsignado}`
        : '',
      l.ingredienteActivo ? `Ing. Activo: ${l.ingredienteActivo}` : '',
      l.composicionQuimica ? `Comp: ${l.composicionQuimica}` : '',
    ].filter(Boolean);

    const dosisParts: string[] = [];
    if (l.dosisPorHa) {
      dosisParts.push(
        `${num(l.dosisPorHa, 2)} ${l.unidadMedida || ''}/ha${
          l.totalInsumoUtilizado ? ` (Total: ${num(l.totalInsumoUtilizado, 2)} ${l.unidadMedida || ''})` : ''
        }`
      );
    }
    if (l.dosisPorPlanta !== undefined) {
      dosisParts.push(`Planta: ${num(l.dosisPorPlanta, 1)} ${l.unidadDosisPlanta || 'g/planta'}`);
    }
    if (l.totalAguaAplicadaL || l.volumenCaldoLHa) {
      dosisParts.push(
        `Agua: ${l.totalAguaAplicadaL ? `${num(l.totalAguaAplicadaL, 0)} L` : '—'}${
          l.volumenCaldoLHa ? ` (${num(l.volumenCaldoLHa, 0)} L/ha)` : ''
        }`
      );
    }
    if (l.volumenM3) {
      dosisParts.push(`${num(l.volumenM3, 1)} m³ (${num(l.duracionRiegoHoras || 0, 1)} hrs)`);
    }

    const climaTxt = l.condicionesClimaticas
      ? `${l.condicionesClimaticas.temperaturaC ?? '—'}°C · HR ${
          l.condicionesClimaticas.humedadRelativa ?? '—'
        }% · Viento ${l.condicionesClimaticas.velocidadVientoKmH ?? '—'} km/h`
      : '';

    return [
      `${l.fecha}${l.hora ? `\n${l.hora}` : ''}`,
      l.parcelaNombre,
      l.tipoLabor.toUpperCase(),
      prodParts.join('\n') || '—',
      dosisParts.join('\n') || '—',
      l.periodoCarenciaDias || l.reingresoHoras
        ? `Car: ${l.periodoCarenciaDias ?? 0}d\nREI: ${l.reingresoHoras ?? 0}h`
        : '—',
      [l.objetivoPlagaEnfermedad, l.metodoAplicacion, l.tractoristaMaquinaria]
        .filter(Boolean)
        .join('\n') || '—',
      `${l.aplicadorNombre ? `Aplicador: ${l.aplicadorNombre}\n` : ''}Resp: ${str(l.registradoPor)}${
        l.numeroCarnetSAG ? `\nCarnet: ${l.numeroCarnetSAG}` : ''
      }${l.aprobadoPorAgronomo ? `\nV°B°: ${l.aprobadoPorAgronomo}` : ''}`,
      [climaTxt, l.descripcion, l.observaciones].filter(Boolean).join('\n') || '—',
    ];
  });

  y = renderTable(
    doc,
    y,
    head,
    body,
    'No hay labores de campo registradas.',
    [6, 78, 59]
  );
  return y;
}

function renderClimaFrioSection(doc: jsPDF, startY: number, data: Partial<AppStateData>): number {
  const hf = normalizarCondicionHorasFrio(data.horasFrio, data.registrosTermicos);
  const regs = data.registrosTermicos || [];
  const clima = data.clima;
  const eventualidades = data.eventualidades || [];

  let y = drawSectionBanner(
    doc,
    startY,
    'AGROCLIMA, HORAS FRÍO, GRADOS DÍA (GDD) & EVENTUALIDADES ANUALES',
    `${regs.length} reg. térmicos · ${eventualidades.length} eventualidades`,
    [3, 105, 161]
  );

  const summaryHead = ['Indicador Agroclimático', 'Valor Actual / Acumulado', 'Meta / Parámetro', 'Detalle'];
  const summaryBody: (string | number)[][] = [
    [
      'Horas Frío (< 7.2°C)',
      `${num(hf.totalAcumuladoHF, 1)} HF (${num(hf.porcentajeCumplimiento, 1)}%)`,
      `Meta: ${num(hf.metaVariedadHF, 0)} HF · Modelo: ${hf.modeloCalculo}`,
      `Ventana: ${str(hf.fechaInicioHF)} a ${str(hf.fechaFinHF)} · Estado: ${hf.estadoDormancia}`,
    ],
    [
      `Grados Día (Base ${hf.tempBaseGddC ?? 10}°C)`,
      `${num(hf.totalAcumuladoGD ?? 0, 1)} °D`,
      `Meta Madurez: ${num(hf.metaVariedadGD ?? 1850, 0)} °D (Techo ${hf.tempTechoGddC ?? 30}°C)`,
      `Ventana: ${str(hf.fechaInicioGD)} a ${str(hf.fechaFinGD)}`,
    ],
  ];

  if (clima) {
    const { kc } = resolveClimaKc(clima);
    const etcVal = calcularETc(clima.evapotranspiracionEtoMmDia, kc);
    summaryBody.push([
      'Condición Climática Predial',
      `${num(clima.temperaturaActual, 1)}°C (Mín ${num(clima.tempMinima, 1)}° / Máx ${num(
        clima.tempMaxima,
        1
      )}°)`,
      `HR ${num(clima.humedadRelativa, 0)}% · Viento ${num(clima.velocidadVientoKmH, 1)} km/h (${
        clima.direccionViento
      })`,
      `ETc: ${etcVal.toFixed(2)} mm/día (ETo ${num(clima.evapotranspiracionEtoMmDia, 2)} × Kc ${kc.toFixed(
        2
      )}) · Riesgo PSA: ${clima.riesgoPsa} · Botrytis: ${clima.riesgoBotrytis}`,
    ]);
  }

  y = renderTable(doc, y, summaryHead, summaryBody, 'Sin datos agroclimáticos.', [3, 105, 161]);

  if (regs.length > 0) {
    const headT = [
      'Periodicidad',
      'Desde - Hasta',
      'Etiqueta',
      'T° Mín / Máx (Base)',
      'Horas Frío (<7.2°C)',
      'Grados Día (°D)',
      'Fuente',
      'Observaciones',
    ];
    const bodyT = regs.map((r) => [
      r.periodicidad.toUpperCase(),
      `${r.fechaInicio} a ${r.fechaFin}`,
      str(r.etiquetaPeriodo),
      `${r.tempMinC ?? '—'}° / ${r.tempMaxC ?? '—'}° (Base ${r.tempBaseGddC ?? 10}°C)`,
      `${num(r.horasFrioPeriodo, 1)} HF`,
      `${num(r.gradosDiaPeriodo, 1)} °D`,
      str(r.fuenteDato),
      str(r.observaciones),
    ]);
    y = renderTable(doc, y, headT, bodyT, 'Sin registros térmicos periódicos.', [3, 105, 161]);
  }

  const headE = [
    'Fecha / Año / Horario',
    'Tipo Eventualidad',
    'Severidad & Daño Est.',
    'Parámetros (T° Mín/Máx · Lluvia · Viento)',
    'Cuarteles Afectados & Fenología',
    'Medida de Mitigación Aplicada',
    'Responsable & Obs.',
  ];
  const bodyE = eventualidades.map((ev) => {
    const params: string[] = [];
    if (ev.tempMinimaC !== undefined) params.push(`T° Mín: ${num(ev.tempMinimaC, 1)}°C`);
    if (ev.tempMaximaC !== undefined) params.push(`T° Máx: ${num(ev.tempMaximaC, 1)}°C`);
    if (ev.precipitacionMm !== undefined) params.push(`Lluvia: ${num(ev.precipitacionMm, 1)} mm`);
    if (ev.vientoKmH !== undefined) params.push(`Viento: ${num(ev.vientoKmH, 1)} km/h`);

    return [
      `${ev.fecha} (${ev.anio})${ev.horaInicio ? `\n${ev.horaInicio}${ev.horaTermino ? ` - ${ev.horaTermino}` : ''}` : ''}${ev.duracionHoras ? ` · ${num(ev.duracionHoras, 1)} hrs` : ''}`,
      ev.tipo,
      `${ev.severidad.toUpperCase()}${ev.danioEstimadoPct !== undefined ? `\nDaño est.: ${num(ev.danioEstimadoPct, 0)}%` : ''}`,
      params.length > 0 ? params.join('\n') : '—',
      `${ev.parcelasNombres?.length ? ev.parcelasNombres.join(', ') : 'Todo el predio'}${ev.estadoFenologico ? `\nEtapa: ${ev.estadoFenologico}` : ''}`,
      str(ev.medidaMitigacion),
      `${str(ev.registradoPor)}${ev.observaciones ? `\n${ev.observaciones}` : ''}`,
    ];
  });
  y = renderTable(
    doc,
    y,
    headE,
    bodyE,
    'No hay eventualidades climáticas (heladas, granizos, temporales) registradas en el año.',
    [8, 145, 178]
  );

  return y;
}

function renderControlHeladasSection(
  doc: jsPDF,
  startY: number,
  controles: ControlHeladaRegistro[],
  config?: ConfigControlHeladas
): number {
  let y = drawSectionBanner(
    doc,
    startY,
    'CONTROL ACTIVO DE HELADAS & PROTOCOLO ANTIHELADAS',
    `${controles.length} turnos de defensa`,
    [14, 116, 144]
  );

  if (config) {
    const chk = config.checklist;
    const chkDone = [
      chk.aspersoresLimpiosDestapados,
      chk.bombaPresionVerificada,
      chk.caudalimetroOperativo,
      chk.combustibleEnergiaRespaldo,
      chk.sensoresTermicosCalibrados,
      chk.sueloHumedoSinMalezaAlta,
    ].filter(Boolean).length;

    const umbralCriticoPdf =
      typeof config.umbralCriticoC === 'number' ? config.umbralCriticoC : config.umbralEncendidoC;
    const notifCountPdf = config.historialNotificaciones?.length || 0;

    const headCfg = [
      'Umbral Crítico / Alerta / Encendido / Apagado',
      'Método Principal & Precipitación',
      'Estado Fenológico Ref.',
      'Checklist & Notificaciones Proactivas',
    ];
    const bodyCfg = [
      [
        `Crítico Notif: < ${num(umbralCriticoPdf, 1)}°C · Alerta: ${num(config.umbralAlertaC, 1)}°C\nEncendido: ${num(config.umbralEncendidoC, 1)}°C · Apagado: ${num(config.umbralApagadoC, 1)}°C`,
        `${config.metodoPrincipalPredio}${config.tasaPrecipitacionMmHora ? `\nTasa diseño: ${num(config.tasaPrecipitacionMmHora, 1)} mm/hr` : ''}`,
        str(config.estadoFenologicoReferencia),
        `${chkDone}/6 verificados${chk.fechaUltimaVerificacion ? ` (${chk.fechaUltimaVerificacion})` : ''}\nAvisos proactivos emitidos: ${notifCountPdf}`,
      ],
    ];
    y = renderTable(doc, y, headCfg, bodyCfg, 'Sin configuración de umbrales.', [14, 116, 144]);
  }

  const headH = [
    'Fecha / Temporada / Turno',
    'Tipo & Método Control',
    'Temperaturas (°C)',
    'Viento & HR',
    'Agua (Caudalímetro / Bar) o Equipo',
    'Cuarteles (ha) & Fenología',
    'Daño Est. & Post-Helada',
    'Operador / Estado',
  ];

  const bodyH = controles.map((c) => {
    const temps = [
      `Enc: ${num(c.tempEncendidoC, 1)}°C`,
      `Mín: ${num(c.tempMinimaAireC, 1)}°C`,
      c.tempBulboHumedoC !== undefined ? `BH: ${num(c.tempBulboHumedoC, 1)}°C` : null,
      c.tempApagadoC !== undefined ? `Apag: ${num(c.tempApagadoC, 1)}°C` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    const recursos: string[] = [];
    if (c.volumenAguaM3 !== undefined && c.volumenAguaM3 > 0) {
      recursos.push(`Agua: ${num(c.volumenAguaM3, 1)} m³`);
    }
    if (c.caudalimetroInicialM3 !== undefined || c.caudalimetroFinalM3 !== undefined) {
      recursos.push(
        `Caud: ${c.caudalimetroInicialM3 ?? '—'} -> ${c.caudalimetroFinalM3 ?? '—'} m³`
      );
    }
    if (c.presionOperacionBar !== undefined) {
      recursos.push(`Presión: ${num(c.presionOperacionBar, 1)} bar`);
    }
    if (c.horasEquipo !== undefined && c.horasEquipo > 0) {
      recursos.push(`Hrs eq: ${num(c.horasEquipo, 1)} h`);
    }
    if (c.litrosCombustible !== undefined && c.litrosCombustible > 0) {
      recursos.push(`Comb: ${num(c.litrosCombustible, 1)} L`);
    }

    return [
      `${c.fecha} (${c.temporada})\n${c.horaInicio}${c.horaTermino ? ` - ${c.horaTermino}` : ''} (${num(c.duracionHoras, 1)} hrs)`,
      `${c.tipoHelada}\n${c.metodoControl}`,
      temps,
      `${c.vientoKmH !== undefined ? `${num(c.vientoKmH, 1)} km/h` : '—'}\n${c.humedadRelativaPct !== undefined ? `HR ${num(c.humedadRelativaPct, 0)}%` : '—'}`,
      recursos.length > 0 ? recursos.join('\n') : '—',
      `${c.parcelasNombres?.length ? c.parcelasNombres.join(', ') : 'Todo el predio'} (${num(c.superficieProtegidaHa, 1)} ha)\n${str(c.estadoFenologico)}`,
      `${c.danioEstimadoPct !== undefined ? `Daño: ${num(c.danioEstimadoPct, 0)}%` : 'Sin daño est.'}${c.tratamientoPostHelada ? `\n${c.tratamientoPostHelada}` : ''}`,
      `${str(c.operadorResponsable)}\n[${c.estadoTurno}]${c.observaciones ? `\n${c.observaciones}` : ''}`,
    ];
  });

  y = renderTable(
    doc,
    y,
    headH,
    bodyH,
    'No hay turnos de control activo de heladas registrados.',
    [14, 116, 144]
  );

  return y;
}

function renderFenologiaSection(doc: jsPDF, startY: number, data: Partial<AppStateData>): number {
  const fenologia = data.fenologia || [];
  const customStates = data.estadosFenologicosPersonalizados || [];

  let y = drawSectionBanner(
    doc,
    startY,
    'SEGUIMIENTO FENOLÓGICO & ESTADOS PERSONALIZADOS',
    `${fenologia.length} registros`,
    [21, 128, 61]
  );

  const headF = [
    'Fecha Inicio / Término',
    'Cuartel',
    'BBCH',
    'Etapa Fenológica',
    'Estado Etapa',
    '% Avance',
    'Descripción & Observaciones',
  ];

  const bodyF = fenologia.map((f) => [
    `${f.fecha}${f.fechaFin ? ` a ${f.fechaFin}` : ''}`,
    f.parcelaNombre,
    f.escalaBBCH,
    str(f.nombreEtapa || f.estadoDescripcion),
    str(f.estadoEtapa || 'en_curso').replace(/_/g, ' '),
    `${num(f.porcentajeAvance, 0)}%`,
    [f.estadoDescripcion, f.observaciones].filter(Boolean).join(' · ') || '—',
  ]);

  y = renderTable(
    doc,
    y,
    headF,
    bodyF,
    'No hay registros fenológicos ingresados.',
    [21, 128, 61]
  );

  if (customStates.length > 0) {
    const headC = ['Código BBCH', 'Nombre del Estado Personalizado', 'Descripción Agronómica'];
    const bodyC = customStates.map((c) => [c.code, c.nombre, str(c.descripcion)]);
    y = renderTable(doc, y, headC, bodyC, '', [21, 128, 61]);
  }

  return y;
}

function renderReproductivoSection(doc: jsPDF, startY: number, data: Partial<AppStateData>): number {
  let y = startY;

  const brot = data.muestreosBrotacion || [];
  y = drawSectionBanner(doc, y, 'CICLO REPRODUCTIVO · 1. MUESTREO DE BROTACIÓN', `${brot.length} registros`, [5, 150, 105]);
  y = renderTable(
    doc,
    y,
    ['Fecha', 'Cuartel / Hilera', 'Cargadores / Yemas', '% Brotación', 'Con Flor / Ciegos', 'Base / Medio / Punta', 'Evaluador & Obs.'],
    brot.map((b) => [
      b.fecha,
      `${b.parcelaNombre}${b.hilera ? ` · ${b.hilera}` : ''}`,
      `${b.cargadoresEvaluados} carg. · ${b.yemasBrotadas}/${b.yemasTotales} yemas`,
      `${num(b.porcentajeBrotacion, 1)}%`,
      `Flor: ${b.brotesConFlor} (${num(b.porcentajeBrotesConFlor, 1)}%)\nCiegos: ${b.brotesVegetativosCiegos}`,
      `${num(b.brotacionBasePct, 0)}% / ${num(b.brotacionMedioPct, 0)}% / ${num(b.brotacionPuntaPct, 0)}%`,
      `${str(b.evaluador)}${b.observaciones ? `\n${b.observaciones}` : ''}`,
    ]),
    'Sin muestreos de brotación registrados.',
    [5, 150, 105]
  );

  const botones = data.conteosBotones || [];
  y = drawSectionBanner(doc, y, 'CICLO REPRODUCTIVO · 2. CONTEO DE BOTONES FLORALES', `${botones.length} registros`, [5, 150, 105]);
  y = renderTable(
    doc,
    y,
    ['Fecha', 'Cuartel / Hilera', 'Brotes Eval.', 'Botones/Brote', 'King / Dobles / Planas', 'Densidad (/m²)', 'Raleo & Evaluador'],
    botones.map((c) => [
      c.fecha,
      `${c.parcelaNombre}${c.hilera ? ` · ${c.hilera}` : ''}`,
      c.brotesEvaluados,
      num(c.botonesPorBrotePromedio, 2),
      `King: ${c.botonesUnicosKing} · Dob: ${c.botonesDoblesTriplesMariposas} · Def: ${c.floresDefectuosasPlanas}`,
      `${num(c.densidadBotonesPorM2, 1)} /m²`,
      `${c.estadoRaleoBotones} (${num(c.porcentajeAvanceRaleo, 0)}%) · ${str(c.evaluador)}`,
    ]),
    'Sin conteos de botones florales registrados.',
    [5, 150, 105]
  );

  const sinc = data.sincroniasFlorales || [];
  const polin = data.polinizacion || [];
  const polen = data.aplicacionesPolen || [];

  y = drawSectionBanner(
    doc,
    y,
    'CICLO REPRODUCTIVO · 3. SINCRONÍA FLORAL, COLMENAS & POLEN ASISTIDO',
    `${sinc.length + polin.length + polen.length} registros`,
    [180, 83, 9]
  );

  if (sinc.length > 0 || polin.length === 0) {
    y = renderTable(
      doc,
      y,
      ['Fecha', 'Cuartel', '% Flor Hembra / Macho', 'Sincronía (Desfase)', 'Colmenas Apis / Bombus', 'Actividad Abejas', 'T° / HR / Obs.'],
      sinc.map((s) => [
        s.fecha,
        s.parcelaNombre,
        `${num(s.porcentajeFloracionHembra, 0)}% / ${num(s.porcentajeFloracionMacho, 0)}%`,
        `${s.estadoSincronia} (${s.diasDesfase} d)`,
        `Apis: ${s.colmenasApisInstaladas} · Bombus: ${s.colmenasBombusInstaladas}`,
        `${s.abejasPorM2} ab/m² · ${s.actividadPolinizadores}`,
        `${num(s.temperaturaAmbienteC, 1)}°C · ${num(s.humedadRelativa, 0)}%\n${str(s.observaciones, '')}`,
      ]),
      'Sin registros de sincronía floral.',
      [180, 83, 9]
    );
  }

  if (polin.length > 0) {
    y = renderTable(
      doc,
      y,
      ['Fecha', 'Colmenas Apis / Bombus', '% Flor Fem / Masc', 'Actividad Abejas', 'T° / HR', 'Observaciones'],
      polin.map((p) => [
        p.fecha,
        `Apis: ${p.colmenasApisInstaladas} · Bombus: ${p.colmenasBombusInstaladas}`,
        `${num(p.porcentajeFloracionFemenina, 0)}% / ${num(p.porcentajeFloracionMasculina, 0)}%`,
        p.actividadAbejasCalificacion,
        `${num(p.temperaturaMediaC, 1)}°C · ${num(p.humedadRelativa, 0)}%`,
        str(p.observaciones),
      ]),
      '',
      [180, 83, 9]
    );
  }

  if (polen.length > 0) {
    y = renderTable(
      doc,
      y,
      ['Fecha / Hora', 'Cuarteles', 'Tipo Polen (Lote / Viabilidad)', 'Método & Dosis', 'Equipo / Operador', 'Clima & Obs.'],
      polen.map((a) => [
        `${a.fecha} ${a.hora}`,
        a.parcelasNombres.join(', '),
        `${a.tipoPolen}\nLote ${a.lotePolen} · ${num(a.viabilidadPolenPorcentaje, 0)}%`,
        `${a.metodoAplicacion}\n${num(a.dosisGramosPorHa, 0)} g/ha`,
        `${a.equipoMaquinaria}\n${a.operador}`,
        `${a.condicionesClimaticas}${a.observaciones ? `\n${a.observaciones}` : ''}`,
      ]),
      '',
      [180, 83, 9]
    );
  }

  const raleos = data.planesCargaRaleo || [];
  y = drawSectionBanner(doc, y, 'CICLO REPRODUCTIVO · 4. PLANES DE CARGA & RALEO (SIN COSTOS)', `${raleos.length} planes`, [5, 150, 105]);
  y = renderTable(
    doc,
    y,
    ['Fecha Plan', 'Cuartel', 'Meta Ton/ha · Peso Objetivo', 'Frutos Obj./Planta vs Carga Actual', 'A Ralear Total Cuartel', 'Ventana & Cuadrilla', 'Estado / Avance / Resp.'],
    raleos.map((r) => [
      r.fechaPlanificacion,
      `${r.parcelaNombre} (${num(r.superficieHa, 1)} ha)`,
      `${num(r.tonHaObjetivo, 1)} ton/ha · ${num(r.pesoFrutoObjetivoGr, 0)} g`,
      `Obj: ${num(r.frutosObjetivoPlanta, 0)} /pl vs Actual: ${num(r.cargaActualPorPlanta, 0)} /pl\nExcedente: ${num(
        r.excedentePorPlanta,
        0
      )} (${num(r.porcentajeRaleoRequerido, 1)}%)`,
      `${num(r.totalFrutosARalearCuartel, 0)} frutos`,
      `${r.fechaInicioPlanificada} a ${r.fechaTerminoPlanificada}\n${r.cuadrillaPersonas} pers · ${num(
        r.jornalesEstimadosTotales,
        0
      )} jornales`,
      `${r.estado} (${num(r.avanceRealPct, 0)}%)\nResp: ${str(r.responsable)}`,
    ]),
    'Sin planes de carga ni raleo registrados.',
    [5, 150, 105]
  );

  const cuajas = data.evaluacionesCuajaSemillas || [];
  y = drawSectionBanner(doc, y, 'CICLO REPRODUCTIVO · 5. EVALUACIÓN DE CUAJA & CONTEO DE SEMILLAS', `${cuajas.length} evaluaciones`, [5, 150, 105]);
  y = renderTable(
    doc,
    y,
    ['Fecha (DPP)', 'Cuartel', '% Cuaja (Frutos/Flores)', 'Frutos/m² · Deformes', 'Peso Prom. Muestra', 'Semillas Prom. (Mín-Máx)', '>1000 Sem. / Calibre Proy.', 'Calificación & Evaluador'],
    cuajas.map((e) => [
      `${e.fecha} (+${e.diasPostPlenaFlor}d)`,
      `${e.parcelaNombre}${e.hilera ? ` · ${e.hilera}` : ''}`,
      `${num(e.porcentajeCuaja, 1)}% (${e.frutosCuajados}/${e.floresEvaluadas})`,
      `${num(e.frutosPorM2Estimado, 1)} /m² · ${num(e.frutosDeformesAbanicoPct, 1)}% def.`,
      `${num(e.pesoPromedioFrutoMuestraGr, 1)} g (${e.frutosCortadosMuestra} fr.)`,
      `${num(e.semillasPromedioPorFruto, 0)} (${e.semillasMinFruto}-${e.semillasMaxFruto})`,
      `${num(e.porcentajeFrutosSobre1000Semillas, 0)}% · ${e.calibreProyectado}`,
      `${e.calificacionPolinizacion} · ${str(e.evaluador)}`,
    ]),
    'Sin evaluaciones de cuaja y semillas registradas.',
    [5, 150, 105]
  );

  return y;
}

function renderCosechaSection(doc: jsPDF, startY: number, data: Partial<AppStateData>): number {
  let y = startY;
  const muestreos = data.muestreosMadurez || [];
  const cosechas = data.cosechasLote || [];
  const liquidaciones = data.liquidacionesPacking || [];

  y = drawSectionBanner(doc, y, 'COSECHA & MADUREZ · 1. MUESTREOS DE MADUREZ SAG (°BRIX)', `${muestreos.length} muestreos`, [161, 98, 7]);
  y = renderTable(
    doc,
    y,
    ['Fecha', 'Cuartel', '°Brix Prom. (Mín-Máx)', 'Firmeza Pulpa (lb)', '% Materia Seca', 'N° Muestras', 'Apto Cosecha SAG', 'Muestreado por / Lab.'],
    muestreos.map((m) => [
      m.fecha,
      m.parcelaNombre,
      `${num(m.gradosBrixPromedio, 1)}° (${num(m.solidoSolubleMin, 1)}-${num(m.solidoSolubleMax, 1)})`,
      `${num(m.firmezaPulpaLb, 1)} lb`,
      `${num(m.porcentajeMateriaSeca, 1)}%`,
      m.numeroMuestras,
      m.aptoParaCosechaSAG ? 'APTO (>= 6.2° Brix)' : 'No apto aún',
      `${str(m.muestreadoPor)}${m.laboratorio ? `\nLab: ${m.laboratorio}` : ''}`,
    ]),
    'Sin muestreos de madurez registrados.',
    [161, 98, 7]
  );

  y = drawSectionBanner(doc, y, 'COSECHA & MADUREZ · 2. LOTES COSECHADOS & DESPACHO A PACKING', `${cosechas.length} lotes`, [161, 98, 7]);
  y = renderTable(
    doc,
    y,
    ['Fecha', 'Cuartel', 'Bins / Kg Neto Est.', 'Calibre Predom.', 'Cuadrilla', 'Packing Destino & Guía', 'Chofer / Patente', 'Estado & Obs.'],
    cosechas.map((c) => [
      c.fecha,
      c.parcelaNombre,
      `${c.cantidadBins} bins · ${num(c.pesoNetoKgEstimado, 0)} kg`,
      c.calibrePredominante,
      str(c.cuadrilla),
      `${str(c.packingDestino)}\nGuía: ${str(c.numeroGuiaDespacho)}`,
      `${str(c.choferCamion)} (${str(c.patenteCamion)})`,
      `${c.estado.replace(/_/g, ' ')}${c.observaciones ? `\n${c.observaciones}` : ''}`,
    ]),
    'Sin lotes de cosecha registrados.',
    [161, 98, 7]
  );

  if (liquidaciones.length > 0) {
    y = drawSectionBanner(doc, y, 'COSECHA & MADUREZ · 3. RECEPCIÓN TÉCNICA EN PACKING (VOLUMEN & CALIBRES)', `${liquidaciones.length} registros`, [161, 98, 7]);
    y = renderTable(
      doc,
      y,
      ['Fecha / Guía', 'Cuartel', 'Packing / Exportadora', 'Kg Recibidos', 'Kg Exportables (%)', 'Kg Descarte', 'Cajas Exportables', 'Distribución Calibres & Estado'],
      liquidaciones.map((l) => [
        `${l.fechaLiquidacion}\nGuía: ${l.numeroGuiaDespacho}`,
        l.parcelaNombre,
        l.packingExportadora,
        `${num(l.kilosRecibidosKg, 0)} kg`,
        `${num(l.kilosEmbaladosExportacionKg, 0)} kg (${num(l.porcentajeExportable, 1)}%)`,
        `${num(l.kilosDescarteKg, 0)} kg`,
        num(l.cajasExportables, 0),
        `${str(l.distribucionCalibres)} · ${l.estado}`,
      ]),
      '',
      [161, 98, 7]
    );
  }

  return y;
}

function renderLaboratorioBpaSection(doc: jsPDF, startY: number, data: Partial<AppStateData>): number {
  let y = startY;
  const analisis = data.analisisLaboratorio || [];
  const envases = data.registrosEnvases || [];
  const calibraciones = data.calibracionesEquipo || [];
  const planilla = data.planillaBpa;

  y = drawSectionBanner(doc, y, 'LABORATORIO · ANÁLISIS SUELO, AGUA, FOLIAR, MULTIRRESIDUOS & PSA', `${analisis.length} informes`, [79, 70, 229]);
  y = renderTable(
    doc,
    y,
    ['Tipo', 'Muestreo / Resultado', 'Cuartel / Predio', 'Laboratorio & N° Informe', 'Resultado Global', 'Parámetros Técnicos', 'Observaciones'],
    analisis.map((a) => {
      const params = [
        a.ph !== undefined ? `pH ${a.ph}` : '',
        a.ceDsM !== undefined ? `CE ${a.ceDsM}` : '',
        a.nitrogenoPpm !== undefined ? `N ${a.nitrogenoPpm}ppm` : '',
        a.fosforoPpm !== undefined ? `P ${a.fosforoPpm}ppm` : '',
        a.potasioPpm !== undefined ? `K ${a.potasioPpm}ppm` : '',
        a.eColi ? `E.coli: ${a.eColi}` : '',
        a.moleculasDetectadas ? `Moléc: ${a.moleculasDetectadas}` : '',
        a.agenteDetectado ? `Agente: ${a.agenteDetectado}` : '',
      ]
        .filter(Boolean)
        .join(' · ') || '—';

      return [
        a.tipo.toUpperCase(),
        `Muest: ${a.fechaMuestreo}\nRes: ${a.fechaResultado}`,
        a.parcelaNombre,
        `${a.laboratorio}\nInf: ${a.codigoInforme}`,
        a.resultadoGlobal,
        params,
        str(a.observaciones),
      ];
    }),
    'Sin informes de laboratorio registrados.',
    [79, 70, 229]
  );

  y = drawSectionBanner(doc, y, 'MANEJO DE ENVASES VACÍOS (TRIPLE LAVADO & CAMPO LIMPIO)', `${envases.length} entregas`, [79, 70, 229]);
  y = renderTable(
    doc,
    y,
    ['Fecha', 'Producto / Envase', 'Cantidad & Capacidad', 'Triple Lavado', 'Perforado', 'Centro Acopio / Comprobante', 'Responsable & Obs.'],
    envases.map((e) => [
      e.fecha,
      e.productoNombre,
      `${e.cantidadEnvases} x ${e.capacidadUnidad}`,
      e.tripleLavadoRealizado ? 'Sí' : 'No',
      e.perforadoInutilizado ? 'Sí' : 'No',
      `${e.centroAcopioDestino}${e.numeroComprobante ? `\nComp: ${e.numeroComprobante}` : ''}`,
      `${str(e.responsable)}${e.observaciones ? `\n${e.observaciones}` : ''}`,
    ]),
    'Sin entregas de envases vacíos registradas.',
    [79, 70, 229]
  );

  y = drawSectionBanner(doc, y, 'CALIBRACIÓN DE MAQUINARIA & EQUIPOS DE MEDICIÓN', `${calibraciones.length} calibraciones`, [79, 70, 229]);
  y = renderTable(
    doc,
    y,
    ['Fecha Calib. / Próx.', 'Equipo', 'Tipo', 'Patrón / Método', 'Desviación %', 'Resultado & Cert.', 'Responsable & Obs.'],
    calibraciones.map((c) => [
      `${c.fechaCalibracion}\nPróx: ${c.fechaProximaCalibracion}`,
      c.equipoNombre,
      c.tipoEquipo,
      c.patronMetodo,
      `${num(c.desviacionPct, 2)}%`,
      `${c.resultado}${c.numeroCertificado ? `\nCert: ${c.numeroCertificado}` : ''}`,
      `${str(c.responsable)}${c.observaciones ? `\n${c.observaciones}` : ''}`,
    ]),
    'Sin calibraciones de equipos registradas.',
    [79, 70, 229]
  );

  if (planilla && planilla.items.length > 0) {
    y = drawSectionBanner(
      doc,
      y,
      `PLANILLA INTERACTIVA DE AUDITORÍA BPA (${planilla.tipoAuditoria} · ${planilla.temporada})`,
      `${planilla.items.length} puntos`,
      [6, 78, 59]
    );
    y = renderTable(
      doc,
      y,
      ['Código', 'Sección', 'Requisito BPA / GlobalGAP', 'Criticidad', 'Estado', 'Observación / Acción Correctiva', 'Responsable / Plazo'],
      planilla.items.map((it) => [
        it.codigo,
        it.seccion,
        it.requisito,
        it.criticidad,
        it.estado.toUpperCase().replace(/_/g, ' '),
        [it.observacion, it.accionCorrectiva ? `Acción: ${it.accionCorrectiva}` : '']
          .filter(Boolean)
          .join('\n') || '—',
        `${str(it.responsable)}${it.fechaLimiteAccion ? `\nLímite: ${it.fechaLimiteAccion}` : ''}`,
      ]),
      'Planilla BPA vacía.',
      [6, 78, 59]
    );
  }

  return y;
}

const SINTOMA_PSA_PDF: Record<string, string> = {
  exudado_rojo: 'Exudado bacteriano rojizo',
  exudado_blanco: 'Exudado blanco / lechoso',
  cancro_tronco: 'Cancro en tronco / brazo',
  tizon_floral: 'Tizón de yema / botón floral',
  muerte_regresiva: 'Muerte regresiva de brote / cargador',
  mancha_foliar: 'Mancha angular foliar con halo',
};

const ESTADO_FOCO_PSA_PDF: Record<string, string> = {
  activo: 'Foco Activo',
  en_tratamiento: 'En Tratamiento',
  controlado: 'Controlado / Sellado',
  erradicado: 'Erradicado',
};

function renderPsaBioseguridadSection(
  doc: jsPDF,
  startY: number,
  focos: FocoPsaRegistro[],
  logs: RegistroDesinfeccionHuerto[],
  parcelas: Parcela[] = []
): number {
  let y = startY;

  if (parcelas.length > 0) {
    y = drawSectionBanner(
      doc,
      y,
      'MATRIZ DE INCIDENCIA PSA POR CUARTEL (PSEUDOMONAS SYRINGAE PV. ACTINIDIAE)',
      `${parcelas.length} cuarteles`,
      [159, 18, 57]
    );
    y = renderTable(
      doc,
      y,
      ['Cuartel', 'Variedad / Cond.', 'Sup. (ha)', 'Plantas Est.', 'Focos Activos', 'En Tratam.', 'Controlados', '% Incidencia'],
      parcelas.map((p) => {
        const focosP = focos.filter((f) => f.parcelaId === p.id);
        const activos = focosP.filter((f) => f.estado === 'activo').length;
        const tratam = focosP.filter((f) => f.estado === 'en_tratamiento').length;
        const control = focosP.filter(
          (f) => f.estado === 'controlado' || f.estado === 'erradicado'
        ).length;
        const plantasEst = p.plantasPorHa
          ? Math.max(1, Math.round(p.plantasPorHa * (p.superficieHa || 1)))
          : Math.max(1, Math.round((p.superficieHa || 1) * 555));
        const inc = (((activos + tratam) / plantasEst) * 100).toFixed(2);
        return [
          p.nombre,
          `${p.variedad} · ${p.sistemaConduccion}`,
          num(p.superficieHa, 2),
          `${plantasEst.toLocaleString('es-CL')}${p.plantasPorHa ? '' : ' est.'}`,
          `${activos}`,
          `${tratam}`,
          `${control}`,
          `${inc}%`,
        ];
      }),
      'Sin cuarteles configurados.',
      [159, 18, 57]
    );
  }

  y = drawSectionBanner(
    doc,
    y,
    'REGISTRO OFICIAL DE FOCOS PSA (CIRUGÍA, SELLADO & SEGUIMIENTO)',
    `${focos.length} focos`,
    [159, 18, 57]
  );
  y = renderTable(
    doc,
    y,
    ['Fecha', 'Cuartel', 'Hilera / Planta', 'Síntoma Detectado', 'Severidad', 'Estado', 'Acción & Producto Utilizado', 'Resp. & Obs.'],
    focos.map((f) => [
      f.fecha,
      f.parcelaNombre,
      `H: ${str(f.hilera, 'S/I')} · P: ${str(f.plantaNumero, 'Gral.')}`,
      SINTOMA_PSA_PDF[f.sintoma] || f.sintoma,
      f.severidad,
      ESTADO_FOCO_PSA_PDF[f.estado] || f.estado,
      `${str(f.accionRealizada)}${f.productoUtilizado ? `\nProd: ${f.productoUtilizado}` : ''}`,
      `${str(f.responsable)}${f.observaciones ? `\n${f.observaciones}` : ''}`,
    ]),
    'Sin focos Psa registrados a la fecha.',
    [159, 18, 57]
  );

  y = drawSectionBanner(
    doc,
    y,
    'BITÁCORA DE BIOSEGURIDAD Y DESINFECCIÓN DE HERRAMIENTAS (SAG / GLOBALGAP)',
    `${logs.length} registros`,
    [6, 78, 59]
  );
  y = renderTable(
    doc,
    y,
    ['Fecha / Hora', 'Elemento Desinfectado', 'Desinfectante & Dilución', 'Consumo Bodega', 'Tránsito Cuarteles', 'Operador / Cuadrilla', 'Protocolo & Obs.'],
    logs.map((l) => [
      `${l.fecha}${l.hora ? `\n${l.hora}` : ''}`,
      l.elemento,
      `${l.productoNombre}\n${str(l.dilucionConcentracion, 'Según etiqueta')}`,
      l.cantidadConsumida ? `${num(l.cantidadConsumida, 2)} ${str(l.unidad, '')}` : '—',
      l.cuartelOrigen || l.cuartelDestino
        ? `${str(l.cuartelOrigen, 'Ingreso')} -> ${str(l.cuartelDestino, 'General')}`
        : 'Predio General',
      str(l.cuadrillaOperador),
      `${l.conformeProtocolo !== false ? 'CONFORME' : 'OBSERVADO'}${l.observaciones ? `\n${l.observaciones}` : ''}`,
    ]),
    'Sin registros de bioseguridad y desinfección.',
    [6, 78, 59]
  );

  return y;
}

export function exportPsaBioseguridadPDF(
  focos: FocoPsaRegistro[],
  logs: RegistroDesinfeccionHuerto[],
  parcelas: Parcela[] = [],
  explotacion?: ExplotacionAgricola
): void {
  const doc = createLandscapeDoc();
  const startY = drawDocumentHeader(
    doc,
    'REGISTRO OFICIAL DE VIGILANCIA PSA Y BIOSEGURIDAD',
    'Control de Pseudomonas syringae pv. actinidiae (Psa) & Bitácora de Desinfección de Herramientas (Normativa SAG / GlobalGAP)',
    explotacion,
    `${focos.length} focos Psa · ${logs.length} desinfecciones`
  );
  renderPsaBioseguridadSection(doc, startY, focos, logs, parcelas);
  applyFooters(doc, explotacion?.nombreFundo || 'Vigilancia Psa y Bioseguridad');
  doc.save(`psa_bioseguridad_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

function renderTareasTemporadasSection(doc: jsPDF, startY: number, data: Partial<AppStateData>): number {
  let y = startY;
  const tareas = data.tareasHuerto || [];
  const resumenes = data.resumenesTemporada || [];
  const usuarios = data.usuarios || [];

  y = drawSectionBanner(doc, y, 'PLAN DE TAREAS AGRONÓMICAS DEL HUERTO', `${tareas.length} tareas`, [51, 65, 85]);
  y = renderTable(
    doc,
    y,
    ['Título de la Tarea', 'Categoría', 'Cuartel', 'Fecha Límite / Temp.', 'Prioridad', 'Estado', 'Responsable & Obs.'],
    tareas.map((t) => [
      t.titulo,
      t.categoria,
      str(t.parcelaNombre, 'Predio Completo'),
      `${t.fechaLimite} (${t.temporada})`,
      t.prioridad,
      t.estado,
      `${str(t.responsable)}${t.observaciones ? `\n${t.observaciones}` : ''}`,
    ]),
    'Sin tareas agronómicas registradas.',
    [51, 65, 85]
  );

  if (resumenes.length > 0) {
    y = drawSectionBanner(doc, y, 'HISTORIAL COMPARATIVO DE TEMPORADAS (SIN PRECIOS)', `${resumenes.length} temporadas`, [51, 65, 85]);
    y = renderTable(
      doc,
      y,
      ['Temporada', 'Horas Frío Tot.', 'Grados Día Tot.', 'Agua (m³/ha)', '% Cuaja Prom.', 'Cosecha (Ton/ha)', 'Observaciones'],
      resumenes.map((r) => [
        r.temporada,
        `${num(r.horasFrioTotales, 0)} HF`,
        `${num(r.gradosDiaTotales, 0)} °D`,
        `${num(r.aguaConsumidaM3Ha, 0)} m³/ha`,
        `${num(r.porcentajeCuajaPromedio, 1)}%`,
        `${num(r.cosechaTonHa, 1)} ton/ha`,
        str(r.observaciones),
      ]),
      '',
      [51, 65, 85]
    );
  }

  y = drawSectionBanner(doc, y, 'EQUIPO TÉCNICO & PERSONAL AUTORIZADO DEL PREDIO', `${usuarios.length} integrantes`, [51, 65, 85]);
  y = renderTable(
    doc,
    y,
    ['Nombre Completo', 'RUT', 'Cargo / Rol', 'Carnet Aplicador SAG', 'Teléfono', 'Correo Electrónico'],
    usuarios.map((u) => [
      u.nombre,
      u.rut,
      `${u.cargo} (${u.rol.replace(/_/g, ' ')})`,
      u.carnetSAGVigente
        ? `Vigente${u.numeroCarnetSAG ? ` · N° ${u.numeroCarnetSAG}` : ''}${
            u.fechaVencimientoCarnetSAG ? ` (Venc: ${u.fechaVencimientoCarnetSAG})` : ''
          }`
        : 'No aplica / No vigente',
      str(u.telefono),
      str(u.email),
    ]),
    'Sin personal registrado.',
    [51, 65, 85]
  );

  return y;
}

interface PhotoGalleryItem {
  fecha: string;
  titulo: string;
  detalle: string;
  dataUrl: string;
}

function renderPhotoEvidenceGallery(
  doc: jsPDF,
  startY: number,
  bannerTitle: string,
  items: PhotoGalleryItem[],
  accentColor: [number, number, number] = [6, 78, 59]
): number {
  const validItems = items.filter((item) => item.dataUrl && item.dataUrl.startsWith('data:image/'));
  if (validItems.length === 0) return startY;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const gap = 6;
  const colW = (pageWidth - marginX * 2 - gap) / 2;
  const cardH = 66;
  const imgW = 62;
  const imgH = 54;

  let y = drawSectionBanner(doc, startY, bannerTitle, `${validItems.length} fotos adjuntas`, accentColor);

  for (let i = 0; i < validItems.length; i += 2) {
    if (y + cardH > pageHeight - 16) {
      doc.addPage();
      y = 14;
    }

    for (let col = 0; col < 2; col++) {
      const item = validItems[i + col];
      if (!item) continue;

      const x = marginX + col * (colW + gap);
      doc.setDrawColor(214, 211, 209);
      doc.setFillColor(250, 250, 249);
      doc.roundedRect(x, y, colW, cardH, 2, 2, 'FD');

      try {
        const format = item.dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(item.dataUrl, format, x + 4, y + 6, imgW, imgH);
      } catch {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(120, 113, 108);
        doc.text('Imagen no compatible', x + 8, y + 32);
      }

      const textX = x + imgW + 8;
      const textMaxW = colW - imgW - 12;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.text(str(item.fecha), textX, y + 11);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(28, 25, 23);
      const titleLines = doc.splitTextToSize(str(item.titulo), textMaxW).slice(0, 2);
      doc.text(titleLines, textX, y + 17);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(87, 83, 78);
      const detailLines = doc.splitTextToSize(str(item.detalle), textMaxW).slice(0, 5);
      doc.text(detailLines, textX, y + 27);
    }

    y += cardH + 5;
  }

  return y;
}

// ==================== EXPORTADORES DEDICADOS POR MÓDULO ====================

export function exportBodegaFitosanitariosPDF(
  items: InsumoInventario[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string
): void {
  const doc = createLandscapeDoc();
  const sub = filtroLabel
    ? `Inventario Bodega de Fitosanitarios y Fertilizantes · Filtro: ${filtroLabel}`
    : 'Inventario Completo de Bodega de Fitosanitarios y Fertilizantes (SAG / BPA)';
  const startY = drawDocumentHeader(
    doc,
    'BODEGA DE FITOSANITARIOS & FERTILIZANTES',
    sub,
    explotacion,
    `Total: ${items.length} productos`
  );
  renderBodegaFitoSection(doc, startY, items);
  applyFooters(doc, explotacion?.nombreFundo || 'Bodega de Fitosanitarios');
  doc.save(`bodega_fitosanitarios_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportBodegaRiegoMaterialesPDF(
  items: InsumoInventario[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string
): void {
  const doc = createLandscapeDoc();
  const sub = filtroLabel
    ? `Inventario Bodega Materiales, Riego & Herramientas · Filtro: ${filtroLabel}`
    : 'Inventario Completo de Bodega de Riego, Materiales, Estructuras y Herramientas';
  const startY = drawDocumentHeader(
    doc,
    'BODEGA DE MATERIALES, RIEGO & HERRAMIENTAS',
    sub,
    explotacion,
    `Total: ${items.length} artículos`
  );
  renderBodegaMaterialesSection(doc, startY, items);
  applyFooters(doc, explotacion?.nombreFundo || 'Bodega de Materiales y Riego');
  doc.save(`bodega_riego_materiales_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportMaquinariaPDF(
  maquinarias: MaquinariaEquipo[],
  mantenciones: RegistroMantencionMaquinaria[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string
): void {
  const doc = createLandscapeDoc();
  const sub = filtroLabel
    ? `Parque de Maquinarias y Bitácora Técnica · Filtro: ${filtroLabel}`
    : 'Inventario de Maquinarias, Horómetros y Bitácora de Mantenciones Técnicas';
  const startY = drawDocumentHeader(
    doc,
    'PARQUE DE MAQUINARIAS & MANTENCIONES',
    sub,
    explotacion,
    `${maquinarias.length} equipos · ${mantenciones.length} mantenciones`
  );
  let nextY = renderMaquinariaSection(doc, startY, maquinarias, mantenciones);
  const fotosMant: PhotoGalleryItem[] = mantenciones
    .filter((m) => Boolean(m.fotoEvidenciaDataUrl))
    .map((m) => ({
      fecha: m.fecha,
      titulo: `${m.maquinariaNombre} · ${m.tipoMantencion}`,
      detalle: `${m.sinHorometro ? 'Control por fecha' : `Horómetro: ${num(m.horometro, 0)} hrs`} · Taller: ${str(m.tallerOMecanico)}. ${str(m.repuestosUtilizados, '')}`,
      dataUrl: m.fotoEvidenciaDataUrl!,
    }));
  renderPhotoEvidenceGallery(
    doc,
    nextY,
    'ANEXO FOTOGRÁFICO · MANTENCIONES DE MAQUINARIA',
    fotosMant,
    [180, 83, 9]
  );
  applyFooters(doc, explotacion?.nombreFundo || 'Control de Maquinarias');
  doc.save(`maquinarias_mantenciones_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportPozoPDF(
  registros: RegistroExtraccionPozo[],
  sectores: SectorRiego[],
  explotacion?: ExplotacionAgricola
): void {
  const doc = createLandscapeDoc();
  const startY = drawDocumentHeader(
    doc,
    'CONTROL DE POZO PROFUNDO · FISCALIZACIÓN DGA',
    'Sectores de Riego, Horómetros, Flujómetros (m³), Caudales (L/s) y Niveles Piezométricos',
    explotacion,
    `${registros.length} registros`
  );
  renderPozoSection(doc, startY, registros, sectores);
  applyFooters(doc, explotacion?.nombreFundo || 'Control Pozo DGA');
  doc.save(`control_pozo_dga_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportRiegoPDF(
  turnos: TurnoRiego[],
  sectores: SectorRiego[],
  explotacion?: ExplotacionAgricola
): void {
  const doc = createLandscapeDoc();
  const startY = drawDocumentHeader(
    doc,
    'CONTROL DE TURNOS DE RIEGO, PARÁMETROS ESTÁNDAR & FERTIRRIEGO',
    'Caudalímetro (Ini/Fin), Caudal (L/s), Lámina Bruta/Neta, Presiones y Fertirriego (Sol. Madre & Inyección)',
    explotacion,
    `${turnos.length} turnos`
  );
  renderRiegoSection(doc, startY, turnos, sectores);
  applyFooters(doc, explotacion?.nombreFundo || 'Control de Riego');
  doc.save(`turnos_riego_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportEventualidadesPDF(
  eventualidades: EventualidadHuerto[],
  explotacion?: ExplotacionAgricola,
  anioLabel?: string
): void {
  const doc = createLandscapeDoc();
  const sub = anioLabel
    ? `Bitácora Anual de Heladas, Granizos y Eventos Climáticos · Filtro: ${anioLabel}`
    : 'Bitácora Anual de Heladas, Granizos, Vientos, Temporales y Medidas de Mitigación';
  const startY = drawDocumentHeader(
    doc,
    'BITÁCORA ANUAL DE EVENTUALIDADES CLIMÁTICAS & HELADAS',
    sub,
    explotacion,
    `${eventualidades.length} eventos`
  );
  const headE = [
    'Fecha / Año / Horario',
    'Tipo Eventualidad',
    'Severidad & Daño Est.',
    'Parámetros (T° Mín/Máx · Lluvia · Viento)',
    'Cuarteles Afectados & Fenología',
    'Medida de Mitigación Aplicada',
    'Responsable & Obs.',
  ];
  const bodyE = eventualidades.map((ev) => {
    const params: string[] = [];
    if (ev.tempMinimaC !== undefined) params.push(`T° Mín: ${num(ev.tempMinimaC, 1)}°C`);
    if (ev.tempMaximaC !== undefined) params.push(`T° Máx: ${num(ev.tempMaximaC, 1)}°C`);
    if (ev.precipitacionMm !== undefined) params.push(`Lluvia: ${num(ev.precipitacionMm, 1)} mm`);
    if (ev.vientoKmH !== undefined) params.push(`Viento: ${num(ev.vientoKmH, 1)} km/h`);

    return [
      `${ev.fecha} (${ev.anio})${ev.horaInicio ? `\n${ev.horaInicio}${ev.horaTermino ? ` - ${ev.horaTermino}` : ''}` : ''}${ev.duracionHoras ? ` · ${num(ev.duracionHoras, 1)} hrs` : ''}`,
      ev.tipo,
      `${ev.severidad.toUpperCase()}${ev.danioEstimadoPct !== undefined ? `\nDaño est.: ${num(ev.danioEstimadoPct, 0)}%` : ''}`,
      params.length > 0 ? params.join('\n') : '—',
      `${ev.parcelasNombres?.length ? ev.parcelasNombres.join(', ') : 'Todo el predio'}${ev.estadoFenologico ? `\nEtapa: ${ev.estadoFenologico}` : ''}`,
      str(ev.medidaMitigacion),
      `${str(ev.registradoPor)}${ev.observaciones ? `\n${ev.observaciones}` : ''}`,
    ];
  });
  let nextY = renderTable(
    doc,
    startY,
    headE,
    bodyE,
    'No hay eventualidades climáticas registradas.',
    [8, 145, 178]
  );
  const fotosEv: PhotoGalleryItem[] = eventualidades
    .filter((ev) => Boolean(ev.fotoEvidenciaDataUrl))
    .map((ev) => ({
      fecha: ev.fecha,
      titulo: `${ev.tipo} (${ev.severidad})`,
      detalle: `${ev.parcelasNombres?.length ? ev.parcelasNombres.join(', ') : 'Todo el predio'}${ev.danioEstimadoPct ? ` · Daño est.: ${ev.danioEstimadoPct}%` : ''}. ${str(ev.medidaMitigacion, '')}`,
      dataUrl: ev.fotoEvidenciaDataUrl!,
    }));
  renderPhotoEvidenceGallery(
    doc,
    nextY,
    'ANEXO FOTOGRÁFICO · EVENTUALIDADES CLIMÁTICAS Y HELADAS',
    fotosEv,
    [8, 145, 178]
  );
  applyFooters(doc, explotacion?.nombreFundo || 'Eventualidades Climáticas');
  doc.save(`eventualidades_heladas_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportControlHeladasPDF(
  controles: ControlHeladaRegistro[],
  config?: ConfigControlHeladas,
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string
): void {
  const doc = createLandscapeDoc();
  const sub = filtroLabel
    ? `Registro Operacional de Defensa Antiheladas, Umbrales Térmicos y Consumo Hídrico/Energético · ${filtroLabel}`
    : 'Registro Operacional de Defensa Antiheladas, Umbrales Térmicos, Caudalímetros y Evaluación Post-Evento';
  const startY = drawDocumentHeader(
    doc,
    'CONTROL ACTIVO DE HELADAS EN KIWI HAYWARD',
    sub,
    explotacion,
    `${controles.length} turnos`
  );
  const nextY = renderControlHeladasSection(doc, startY, controles, config);
  const fotosHelada: PhotoGalleryItem[] = controles
    .filter((c) => Boolean(c.fotoEvidenciaDataUrl))
    .map((c) => ({
      fecha: c.fecha,
      titulo: `${c.tipoHelada} · ${c.metodoControl}`,
      detalle: `T° Mín Aire: ${num(c.tempMinimaAireC, 1)}°C · Cuarteles: ${c.parcelasNombres?.join(', ') || 'Todo el predio'}. ${str(c.observaciones, '')}`,
      dataUrl: c.fotoEvidenciaDataUrl!,
    }));
  renderPhotoEvidenceGallery(
    doc,
    nextY,
    'ANEXO FOTOGRÁFICO · CONTROL DE HELADAS EN TERRENO',
    fotosHelada,
    [8, 145, 178]
  );
  applyFooters(doc, explotacion?.nombreFundo || 'Control de Heladas');
  doc.save(`control_heladas_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportOrdenesTrabajoPDF(
  ordenes: OrdenTrabajoFitosanitaria[],
  explotacion?: ExplotacionAgricola
): void {
  const ordenesFito = ordenes.filter((o) => o.tipoOrden !== 'entrega_material_riego');
  const doc = createLandscapeDoc();
  const startY = drawDocumentHeader(
    doc,
    'ÓRDENES DE TRABAJO Y RECETAS FITOSANITARIAS',
    'Prescripciones Agronómicas, Mezclas Multiproducto, Carencias SAG, Ventana de Pulverización y Ejecución',
    explotacion,
    `${ordenesFito.length} órdenes`
  );
  renderOrdenesSection(doc, startY, ordenesFito);
  applyFooters(doc, explotacion?.nombreFundo || 'Órdenes Fitosanitarias');
  doc.save(`ordenes_fitosanitarias_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportOrdenesMaterialesRiegoPDF(
  ordenes: OrdenTrabajoFitosanitaria[],
  explotacion?: ExplotacionAgricola
): void {
  const ordenesMat = ordenes.filter((o) => o.tipoOrden === 'entrega_material_riego');
  const doc = createLandscapeDoc();
  const startY = drawDocumentHeader(
    doc,
    'ÓRDENES DE ENTREGA — BODEGA DE RIEGO Y MATERIALES',
    'Vales de Retiro y Entrega de Materiales de Riego, Amarras, Alambres, Polines, Herramientas y EPP',
    explotacion,
    `${ordenesMat.length} entregas`
  );
  renderOrdenesMaterialesRiegoSection(doc, startY, ordenesMat);
  applyFooters(doc, explotacion?.nombreFundo || 'Entregas Bodega Riego');
  doc.save(`ordenes_entrega_riego_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportOrdenIndividualPDF(
  orden: OrdenTrabajoFitosanitaria,
  explotacion?: ExplotacionAgricola
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;

  // Banner superior
  doc.setFillColor(88, 28, 135); // purple-900
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(233, 213, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('ORDEN DE APLICACIÓN FITOSANITARIA · RECETA PARA NEBULIZADOR', marginX, 7);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.text(`RECETA ${orden.codigoReceta}`, marginX, 14.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const estadoTxt =
    orden.estado === 'completada'
      ? 'APLICADO EN TERRENO'
      : orden.estado === 'cancelada'
      ? 'CANCELADA'
      : 'PENDIENTE / EMITIDA PARA APLICACIÓN';
  doc.text(`Estado: ${estadoTxt}`, marginX, 19.8);

  doc.setFontSize(8);
  doc.text(`Emisión: ${orden.fechaEmision}`, pageWidth - marginX, 12.5, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.text(`Programada: ${orden.fechaProgramada}`, pageWidth - marginX, 18.5, { align: 'right' });

  // Ficha Predio & Destino
  let y = 28;
  doc.setFillColor(245, 245, 244);
  doc.setDrawColor(214, 211, 209);
  doc.roundedRect(marginX, y, contentW, 25, 1.5, 1.5, 'FD');

  const predio = explotacion?.nombreFundo || 'Predio Agrícola';
  const rut = explotacion?.rut || 'Sin RUT';
  const destLabel = DESTINO_LABEL[orden.destinoAplicacion || 'kiwi'] || 'Kiwi Hayward';
  const sectores =
    (orden.destinoAplicacion || 'kiwi') === 'kiwi'
      ? orden.parcelasNombres?.join(', ') || 'Cuarteles de Kiwi'
      : str(orden.nombreSectorNoKiwi);

  doc.setTextColor(28, 25, 23);
  doc.setFontSize(7.8);

  doc.setFont('helvetica', 'bold');
  doc.text('Predio:', marginX + 3, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.text(`${predio} (RUT ${rut})`, marginX + 16, y + 5.2);

  doc.setFont('helvetica', 'bold');
  doc.text('Superficie Total:', marginX + 115, y + 5.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(6, 78, 59);
  doc.text(`${num(orden.superficieTotalHa, 2)} ha (${destLabel})`, marginX + 141, y + 5.2);

  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'bold');
  doc.text('Cuarteles / Sector:', marginX + 3, y + 10.6);
  doc.setFont('helvetica', 'normal');
  const sectorLines = doc.splitTextToSize(sectores, contentW - 35);
  doc.text(sectorLines.slice(0, 2), marginX + 31, y + 10.6);

  doc.setFont('helvetica', 'bold');
  doc.text('Objetivo:', marginX + 3, y + 17.5);
  doc.setFont('helvetica', 'normal');
  const objLines = doc.splitTextToSize(str(orden.objetivoFitosanitario), contentW - 22);
  doc.text(objLines.slice(0, 1), marginX + 18, y + 17.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Agrónomo:', marginX + 3, y + 22.6);
  doc.setFont('helvetica', 'normal');
  doc.text(str(orden.ingenieroAgronomoNombre).slice(0, 44), marginX + 20, y + 22.6);

  doc.setFont('helvetica', 'bold');
  doc.text('Aplicador:', marginX + 105, y + 22.6);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${str(orden.aplicadorNombre, 'Por confirmar en terreno')}${
      orden.fechaEjecucion ? ` (${orden.fechaEjecucion})` : ''
    }`.slice(0, 46),
    marginX + 122,
    y + 22.6
  );

  // Bloque Equipo & Cargas de Nebulizador
  y += 28;
  const totalAguaL =
    orden.totalAguaAplicadaL ?? Number((orden.superficieTotalHa * (orden.volumenCaldoLHa || 1000)).toFixed(0));
  const capEstanque = orden.capacidadEstanqueL && orden.capacidadEstanqueL > 0 ? orden.capacidadEstanqueL : 2000;
  const cargas = calcularCargasNebulizador(totalAguaL, capEstanque);

  doc.setFillColor(236, 254, 255); // cyan-50
  doc.setDrawColor(165, 243, 252);
  doc.roundedRect(marginX, y, contentW, 17, 1.5, 1.5, 'FD');

  doc.setTextColor(8, 51, 68);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    `CALIBRACIÓN DE NEBULIZADOR: ${str(orden.equipoAplicacion, 'Nebulizador / Turbo Pulverizador')}`,
    marginX + 3,
    y + 5.2
  );

  doc.setFontSize(7.8);
  doc.text(`Mojamiento: ${num(orden.volumenCaldoLHa || 1000, 0)} L/ha`, marginX + 3, y + 10.4);
  doc.text(`Agua Total: ${num(totalAguaL, 0)} L`, marginX + 52, y + 10.4);
  doc.text(`Capacidad Estanque: ${num(capEstanque, 0)} L`, marginX + 98, y + 10.4);
  doc.setFont('helvetica', 'bold');
  doc.text(`Cargas: ${cargas.resumenTexto}`, marginX + 3, y + 14.8);

  // Tabla Paso a Paso de Mezcla en Nebulizador
  y += 21;
  y = drawSectionBanner(
    doc,
    y,
    'RECETA PASO A PASO · ORDEN DE INCORPORACIÓN EN EL ESTANQUE DEL NEBULIZADOR',
    `${getOrdenProductosMezcla(orden).length} producto(s)`,
    [88, 28, 135]
  );

  const productosOrdenados = getOrdenProductosMezcla(orden);
  const head = [
    'Paso',
    'Producto & Formulación / Nota de Estanque',
    'Ing. Activo / Reg. SAG',
    'Dosis / Ha',
    `Por 1 Estanque\n(${num(capEstanque, 0)} L)`,
    'Total Bodega',
    'Carencia / REI',
  ];

  const body = productosOrdenados.map((p, idx) => {
    const paso = `${p.ordenMezcla || idx + 1}°`;
    const dosisEst = calcularDosisPorCargaEstanque(
      p.totalProductoRequerido,
      totalAguaL,
      capEstanque,
      cargas.ultimoEstanqueL
    );
    const estTxt =
      totalAguaL <= capEstanque
        ? `${num(dosisEst.porEstanqueCompleto, 3)} ${p.unidad}\n(carga única)`
        : dosisEst.porUltimoEstanque !== null
        ? `${num(dosisEst.porEstanqueCompleto, 3)} ${p.unidad}\n(últ. ${num(cargas.ultimoEstanqueL, 0)}L: ${num(dosisEst.porUltimoEstanque, 3)} ${p.unidad})`
        : `${num(dosisEst.porEstanqueCompleto, 3)} ${p.unidad}`;

    const notaTanque = p.instruccionTanque ? `\nNota: ${p.instruccionTanque}` : '';
    const formTxt = p.tipoFormulacion ? `\n[${p.tipoFormulacion}]` : '';
    const loteFefoTxt =
      p.lotesConsumidos && p.lotesConsumidos.length > 0
        ? `\nLote FEFO: ${formatResumenLotesConsumidos(p.lotesConsumidos)}`
        : p.loteAsignado
        ? `\nLote FEFO: ${p.loteAsignado}`
        : '';

    return [
      paso,
      `${p.nombreInsumo}${formTxt}${notaTanque}${loteFefoTxt}`,
      `${str(p.ingredienteActivoOComposicion, 'N/A')}\n${str(p.numeroRegistroSAG, 'SAG')}`,
      `${num(p.dosisPorHa, 3)} ${p.unidad}/ha`,
      estTxt,
      `${num(p.totalProductoRequerido, 3)} ${p.unidad}`,
      `${p.carenciaDias} d / ${p.tiempoReingresoHoras} h`,
    ];
  });

  y = renderTable(
    doc,
    y,
    head,
    body,
    'Sin productos en la receta.',
    [88, 28, 135],
    {
      0: { halign: 'center', fontStyle: 'bold', cellWidth: 11 },
      1: { cellWidth: 58 },
      2: { cellWidth: 38 },
      3: { halign: 'right', cellWidth: 21 },
      4: { halign: 'right', fontStyle: 'bold', cellWidth: 26 },
      5: { halign: 'right', fontStyle: 'bold', cellWidth: 20 },
      6: { halign: 'center', cellWidth: 12 },
    }
  );

  // Protocolo de llenado y seguridad
  y = ensureSpaceForSection(doc, y, 52);
  doc.setFillColor(245, 245, 244);
  doc.setDrawColor(214, 211, 209);
  doc.roundedRect(marginX, y, contentW, 24, 1.5, 1.5, 'FD');

  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('INSTRUCCIONES DE CARGA EN NEBULIZADOR & SEGURIDAD SAG / LMR', marginX + 3, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(
    '1) Llenar estanque hasta 50% con agua limpia y encender agitador hidráulico. 2) Incorporar productos estrictamente según Paso 1°, 2°, 3°... 3) Completar al 100% de volumen y verificar boquillas.',
    marginX + 3,
    y + 9.5,
    { maxWidth: contentW - 6 }
  );

  const eppTxt = orden.eppRequerido?.length ? orden.eppRequerido.join(' · ') : 'Traje impermeable, máscara doble filtro, guantes nitrilo, botas y antiparras';
  doc.setFont('helvetica', 'bold');
  doc.text('EPP Obligatorio:', marginX + 3, y + 15.8);
  doc.setFont('helvetica', 'normal');
  doc.text(eppTxt, marginX + 27, y + 15.8, { maxWidth: contentW - 30 });

  doc.setFont('helvetica', 'bold');
  doc.text(`Carencia Máxima LMR: ${orden.carenciaDias} días  |  Reingreso (REI): ${orden.tiempoReingresoHoras} hrs`, marginX + 3, y + 21);
  if (orden.condicionesPulverizacion) {
    const c = orden.condicionesPulverizacion;
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Clima ref.: ${c.temperaturaC ?? '—'}°C · HR ${c.humedadRelativa ?? '—'}% · Viento ${c.velocidadVientoKmH ?? '—'} km/h (${str(orden.ventanaPulverizacionEstado, 'Ventana evaluada')})`,
      marginX + 95,
      y + 21
    );
  }

  y += 27;
  if (orden.observacionesTecnicas) {
    y = ensureSpaceForSection(doc, y, 18);
    doc.setFillColor(254, 252, 232);
    doc.setDrawColor(253, 224, 71);
    const obsLines = doc.splitTextToSize(`Observaciones Técnicas: ${orden.observacionesTecnicas}`, contentW - 6);
    const obsH = Math.max(10, obsLines.length * 4 + 4);
    doc.roundedRect(marginX, y, contentW, obsH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 63, 18);
    doc.text(obsLines, marginX + 3, y + 4.8);
    y += obsH + 4;
  }

  // Firmas de terreno
  y = ensureSpaceForSection(doc, y + 4, 24);
  const sigW = (contentW - 10) / 3;
  const sigTitles = [
    'Agrónomo / Responsable Técnico',
    'Encargado Bodega (Entrega Insumos)',
    'Aplicador Autorizado SAG (Terreno)',
  ];
  const sigNames = [
    str(orden.ingenieroAgronomoNombre, '__________________'),
    'Firma / Fecha retiro bodega',
    str(orden.aplicadorNombre, 'Nombre y Carnet SAG'),
  ];
  sigTitles.forEach((title, i) => {
    const sx = marginX + i * (sigW + 5);
    doc.setDrawColor(168, 162, 158);
    doc.line(sx, y + 12, sx + sigW, y + 12);
    doc.setTextColor(28, 25, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(title, sx + sigW / 2, y + 15.8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(87, 83, 78);
    doc.text(sigNames[i].slice(0, 38), sx + sigW / 2, y + 19.6, { align: 'center' });
  });

  applyFooters(doc, `${predio} · Orden ${orden.codigoReceta}`);
  doc.save(`orden_${sanitizeFileName(orden.codigoReceta)}_${sanitizeFileName(predio)}.pdf`);
}

export function exportPlanAnualAsesorPDF(
  tareas: TareaAgronomica[],
  explotacion?: ExplotacionAgricola
): void {
  const planes = [...tareas]
    .filter((t) => t.esPlanAsesor)
    .sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite));

  const doc = createLandscapeDoc();
  const startY = drawDocumentHeader(
    doc,
    'PLAN ANUAL DE TRATAMIENTOS DEL ASESOR',
    'Calendario Tentativo del Asesor, Reprogramaciones por Clima y Trazabilidad de Ejecución',
    explotacion,
    `${planes.length} tratamientos`
  );

  const head = [
    'Fecha Orig. Asesor',
    'Fecha Vigente',
    'Desfase / Clima',
    'Tipo & Etapa',
    'Tratamiento / Objetivo',
    'Productos & Dosis Sugerida',
    'Cuartel / Asesor',
    'Estado / Orden',
  ];

  const body = planes.map((t) => {
    const orig = t.fechaOriginalAproximada || t.fechaLimite;
    let desfase = 'En fecha original';
    if (orig !== t.fechaLimite) {
      const diffMs = new Date(`${t.fechaLimite}T12:00:00`).getTime() - new Date(`${orig}T12:00:00`).getTime();
      const diffDays = Math.round(diffMs / 86400000);
      const sign = diffDays > 0 ? `+${diffDays}` : `${diffDays}`;
      desfase = `${sign} días${t.motivoReprogramacion ? `\n${t.motivoReprogramacion}` : ''}`;
    } else if (t.motivoReprogramacion) {
      desfase = t.motivoReprogramacion;
    }

    return [
      orig,
      t.fechaLimite,
      desfase,
      `${str(t.tratamientoTipo, t.categoria)}\n${str(t.etapaFenologicaObjetivo, '—')}`,
      t.titulo,
      `${str(t.productosSugeridos, '—')}${t.dosisSugerencia ? `\nDosis: ${t.dosisSugerencia}` : ''}`,
      `${str(t.parcelaNombre, 'Todo el Predio')}\nAsesor: ${str(t.asesorNombre, t.responsable)}`,
      `${t.omitido ? 'Omitido' : t.estado}${t.ordenCodigoRef ? `\nOrden: ${t.ordenCodigoRef}` : ''}`,
    ];
  });

  renderTable(
    doc,
    startY,
    head,
    body,
    'No hay tratamientos cargados en el Plan Anual del Asesor.',
    [6, 78, 59]
  );

  applyFooters(doc, explotacion?.nombreFundo || 'Plan Anual Asesor');
  doc.save(`plan_anual_asesor_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

function collectLaborFotos(labor: Pick<RegistroLabor, 'fotoEvidenciaDataUrl' | 'fotosEvidenciaDataUrls'>): string[] {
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

export function exportMonitoreosPDF(
  monitoreos: RegistroLabor[],
  explotacion?: ExplotacionAgricola
): void {
  const doc = createLandscapeDoc();
  const startY = drawDocumentHeader(
    doc,
    'MONITOREO SANITARIO DE PLAGAS, PSA Y BOTRYTIS',
    'Inspecciones en Cuarteles, Niveles de Severidad y Evidencia Fotográfica Georreferenciada (SAG / GlobalGAP)',
    explotacion,
    `${monitoreos.length} inspecciones`
  );
  const nextY = renderTable(
    doc,
    startY,
    ['Fecha / Hora', 'Cuartel', 'Plaga / Enfermedad Objetivo', 'Detalle de Inspección', 'Inspector / Resp.', 'Foto'],
    monitoreos.map((m) => {
      const fotosCount = collectLaborFotos(m).length;
      return [
        `${m.fecha}${m.hora ? ` ${m.hora}` : ''}`,
        m.hileraSector ? `${m.parcelaNombre} (${m.hileraSector})` : m.parcelaNombre,
        str(m.objetivoPlagaEnfermedad, 'Monitoreo General'),
        m.descripcion,
        m.registradoPor,
        fotosCount > 0 ? `${fotosCount} adjunta(s) en Anexo` : 'Sin foto',
      ];
    }),
    'No hay inspecciones sanitarias registradas.',
    [159, 18, 57]
  );
  const fotosMon: PhotoGalleryItem[] = monitoreos.flatMap((m) => {
    const fotos = collectLaborFotos(m);
    return fotos.map((dataUrl, idx) => ({
      fecha: `${m.fecha}${m.hora ? ` ${m.hora}` : ''}`,
      titulo: `${m.parcelaNombre}${m.hileraSector ? ` (${m.hileraSector})` : ''} · ${str(m.objetivoPlagaEnfermedad, 'Monitoreo')}${fotos.length > 1 ? ` · Foto ${idx + 1}/${fotos.length}` : ''}`,
      detalle: m.descripcion,
      dataUrl,
    }));
  });
  renderPhotoEvidenceGallery(
    doc,
    nextY,
    'ANEXO FOTOGRÁFICO · INSPECCIONES SANITARIAS DE TERRENO',
    fotosMon,
    [159, 18, 57]
  );
  applyFooters(doc, explotacion?.nombreFundo || 'Monitoreo Sanitario');
  doc.save(`monitoreo_plagas_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

export function exportLaboresPDF(
  labores: RegistroLabor[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string
): void {
  const doc = createLandscapeDoc();
  const sub = filtroLabel
    ? `Cuaderno Histórico de Labores de Campo · Filtro: ${filtroLabel}`
    : 'Cuaderno Oficial de Aplicaciones Fitosanitarias, Riegos, Podas, Monitoreos y Cosechas';
  const startY = drawDocumentHeader(
    doc,
    'CUADERNO HISTÓRICO DE LABORES DE CAMPO',
    sub,
    explotacion,
    `${labores.length} labores`
  );
  const nextY = renderLaboresSection(doc, startY, labores);
  const fotosLab: PhotoGalleryItem[] = labores.flatMap((l) => {
    const fotos = collectLaborFotos(l);
    return fotos.map((dataUrl, idx) => ({
      fecha: l.fecha,
      titulo: `${l.tipoLabor.toUpperCase()} · ${l.parcelaNombre}${l.hileraSector ? ` (${l.hileraSector})` : ''}${fotos.length > 1 ? ` · Foto ${idx + 1}/${fotos.length}` : ''}`,
      detalle: l.descripcion,
      dataUrl,
    }));
  });
  renderPhotoEvidenceGallery(
    doc,
    nextY,
    'ANEXO FOTOGRÁFICO · LABORES Y MONITOREOS DE CAMPO',
    fotosLab,
    [6, 78, 59]
  );
  applyFooters(doc, explotacion?.nombreFundo || 'Cuaderno de Labores');
  doc.save(`cuaderno_labores_${sanitizeFileName(explotacion?.nombreFundo || 'huerto')}.pdf`);
}

// ==================== EXPORTADOR MAESTRO INTEGRAL DEL HUERTO ====================

export function exportLibroCompletoPDF(
  data: Partial<AppStateData>,
  selectedSections?: PdfSectionKey[],
  sectoresRiego: SectorRiego[] = []
): void {
  const sectionsToInclude =
    selectedSections && selectedSections.length > 0
      ? selectedSections
      : PDF_SECTIONS_META.map((s) => s.key);

  const doc = createLandscapeDoc();
  let y = drawDocumentHeader(
    doc,
    'REPORTE INTEGRAL DE TRAZABILIDAD DEL HUERTO',
    'Exportación Completa de Bodegas, Maquinaria, Riego, Campo, Fenología, Cosecha, Laboratorio y Auditoría BPA',
    data.explotacion,
    `${sectionsToInclude.length} módulos incluidos`
  );

  // Tabla índice de resumen con conteo de registros
  y = drawSectionBanner(
    doc,
    y,
    'RESUMEN EJECUTIVO DE MÓDULOS EXPORTADOS',
    `${sectionsToInclude.length} secciones`
  );
  const summaryRows = PDF_SECTIONS_META.filter((m) => sectionsToInclude.includes(m.key)).map(
    (m, idx) => [
      `${idx + 1}`,
      m.label,
      m.description,
      `${m.countResolver(data, sectoresRiego)} registros`,
    ]
  );

  y = renderTable(
    doc,
    y,
    ['#', 'Módulo / Registro', 'Contenido Incluido', 'Cantidad'],
    summaryRows,
    'No se seleccionaron módulos.',
    [6, 78, 59]
  );

  const inventario = data.inventario || [];

  for (const section of sectionsToInclude) {
    switch (section) {
      case 'bodega_fito':
        y = renderBodegaFitoSection(doc, y, inventario.filter(esItemFitosanitario));
        break;
      case 'bodega_riego':
        y = renderBodegaMaterialesSection(doc, y, inventario.filter(esItemMaterialRiego));
        break;
      case 'maquinaria':
        y = renderMaquinariaSection(
          doc,
          y,
          data.maquinarias || [],
          data.registrosMantencion || []
        );
        break;
      case 'cuarteles':
        y = renderCuartelesSection(doc, y, data);
        break;
      case 'pozo':
        y = renderPozoSection(doc, y, data.registrosPozo || [], sectoresRiego);
        break;
      case 'riego':
        y = renderRiegoSection(doc, y, data.turnosRiego || [], sectoresRiego);
        break;
      case 'ordenes':
        y = renderOrdenesSection(doc, y, data.ordenesTrabajo || []);
        break;
      case 'labores':
        y = renderLaboresSection(doc, y, data.labores || []);
        break;
      case 'clima_frio':
        y = renderClimaFrioSection(doc, y, data);
        break;
      case 'control_heladas':
        y = renderControlHeladasSection(
          doc,
          y,
          data.controlesHelada || [],
          data.configControlHeladas
        );
        break;
      case 'fenologia':
        y = renderFenologiaSection(doc, y, data);
        break;
      case 'reproductivo':
        y = renderReproductivoSection(doc, y, data);
        break;
      case 'cosecha':
        y = renderCosechaSection(doc, y, data);
        break;
      case 'sanidad_psa':
        y = renderPsaBioseguridadSection(
          doc,
          y,
          data.planillaBpa?.focosPsa || [],
          data.planillaBpa?.bioseguridadLogs || [],
          data.parcelas || []
        );
        break;
      case 'laboratorio_bpa':
        y = renderLaboratorioBpaSection(doc, y, data);
        break;
      case 'tareas_temporadas':
        y = renderTareasTemporadasSection(doc, y, data);
        break;
    }
  }

  // Anexo fotográfico consolidado si existen imágenes adjuntas en las secciones incluidas
  const fotosConsolidadas: PhotoGalleryItem[] = [];
  if (sectionsToInclude.includes('labores')) {
    (data.labores || []).forEach((l) => {
      const fotos = collectLaborFotos(l);
      fotos.forEach((dataUrl, idx) => {
        fotosConsolidadas.push({
          fecha: l.fecha,
          titulo: `[Labor ${l.tipoLabor}] ${l.parcelaNombre}${l.hileraSector ? ` (${l.hileraSector})` : ''}${fotos.length > 1 ? ` · Foto ${idx + 1}/${fotos.length}` : ''}`,
          detalle: l.descripcion,
          dataUrl,
        });
      });
    });
  }
  if (sectionsToInclude.includes('clima_frio')) {
    (data.eventualidades || []).forEach((ev) => {
      if (ev.fotoEvidenciaDataUrl) {
        fotosConsolidadas.push({
          fecha: ev.fecha,
          titulo: `[Eventualidad] ${ev.tipo} (${ev.severidad})`,
          detalle: `${ev.parcelasNombres?.join(', ') || 'Todo el predio'}. ${str(ev.medidaMitigacion, '')}`,
          dataUrl: ev.fotoEvidenciaDataUrl,
        });
      }
    });
  }
  if (sectionsToInclude.includes('control_heladas')) {
    (data.controlesHelada || []).forEach((c) => {
      if (c.fotoEvidenciaDataUrl) {
        fotosConsolidadas.push({
          fecha: c.fecha,
          titulo: `[Helada] ${c.tipoHelada}`,
          detalle: `T° Mín: ${num(c.tempMinimaAireC, 1)}°C · ${c.metodoControl}`,
          dataUrl: c.fotoEvidenciaDataUrl,
        });
      }
    });
  }
  if (sectionsToInclude.includes('maquinaria')) {
    (data.registrosMantencion || []).forEach((m) => {
      if (m.fotoEvidenciaDataUrl) {
        fotosConsolidadas.push({
          fecha: m.fecha,
          titulo: `[Mantención] ${m.maquinariaNombre}`,
          detalle: `${m.tipoMantencion} · ${str(m.repuestosUtilizados, '')}`,
          dataUrl: m.fotoEvidenciaDataUrl,
        });
      }
    });
  }
  if (sectionsToInclude.includes('laboratorio_bpa')) {
    (data.calibracionesEquipo || []).forEach((cal) => {
      if (cal.fotoEvidenciaDataUrl) {
        fotosConsolidadas.push({
          fecha: cal.fechaCalibracion,
          titulo: `[Calibración] ${cal.equipoNombre}`,
          detalle: `${cal.resultado} · Desviación ${cal.desviacionPct}%`,
          dataUrl: cal.fotoEvidenciaDataUrl,
        });
      }
    });
    (data.planillaBpa?.items || []).forEach((bpa) => {
      if (bpa.evidenciaFotoDataUrl) {
        fotosConsolidadas.push({
          fecha: bpa.fechaVerificacion || data.planillaBpa?.fechaUltimaRevision || '',
          titulo: `[BPA ${bpa.codigo}] ${bpa.seccion}`,
          detalle: bpa.requisito,
          dataUrl: bpa.evidenciaFotoDataUrl,
        });
      }
    });
  }

  if (fotosConsolidadas.length > 0) {
    renderPhotoEvidenceGallery(
      doc,
      y,
      'ANEXO CONSOLIDADO DE EVIDENCIA FOTOGRÁFICA EN TERRENO',
      fotosConsolidadas,
      [6, 78, 59]
    );
  }

  applyFooters(doc, data.explotacion?.nombreFundo || 'Reporte Integral del Huerto');
  const today = new Date().toISOString().split('T')[0];
  doc.save(
    `reporte_completo_${sanitizeFileName(data.explotacion?.nombreFundo || 'huerto')}_${today}.pdf`
  );
}
