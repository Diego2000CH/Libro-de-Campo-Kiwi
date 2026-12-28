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
  resolveFechaElaboracionProducto,
} from './productDates';
import {
  evaluateAutorizacionKiwiPorTexto,
  isGenericLegacyDosis,
  lookupDosisRecomendadaChile,
  normalizeUbicacionBodegaFito,
} from './agroquimicosCatalogo';
import { calcularETc, resolveClimaKc } from './evapotranspiracion';
import {
  calcularCargasNebulizador,
  calcularDosisPorCargaEstanque,
  esOrdenSinMojamiento,
  formatDosisCargaConEquivalente,
  formatOrdenDestinosLabel,
  getOrdenProductosMezcla,
  getOrdenSectoresTexto,
  inferTipoEquipoAplicacion,
  ordenIncluyeKiwi,
} from './mezclaNebulizador';
import {
  formatResumenLotesConsumidos,
  getLotesEfectivosInsumo,
  ordenarLotesFefo,
} from './fefoInventario';
import {
  getStockMinimoEnUnidadPrincipal,
  getUnidadStockMinimo,
} from './alertasHuerto';
import {
  DocBannerBlock,
  DocCalloutBlock,
  DocExportFormat,
  DocKpiBlock,
  DocPhotoGalleryBlock,
  DocPhotoGalleryItem,
  DocReportModel,
  DocSignatureBlock,
  DocTableBlock,
  ReportBuilder,
  sanitizeDocFileName,
} from './docBuilder';
import { exportReportToWord } from './wordExport';

export type { DocExportFormat } from './docBuilder';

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
    description: 'Agroquímicos, ingredientes activos, N° SAG, lotes FEFO, vencimientos, carencias y stock.',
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
    description: 'Tractores, nebulizadores, carros sin patente, esquemas por horómetro o calendario y bitácora.',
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
    description: 'Caudalímetro (ini/fin), caudal (L/s), lámina bruta/neta, eficiencia, presiones y fertirriego.',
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
    description: 'Resumen agroclimático, bitácora térmica (HF/GDD) y registro anual de eventualidades.',
    countResolver: (d) => (d.registrosTermicos?.length || 0) + (d.eventualidades?.length || 0) + (d.horasFrio ? 1 : 0),
  },
  {
    key: 'control_heladas',
    label: 'Control Activo de Heladas',
    description: 'Turnos de defensa antiheladas, T° encendido/mínima/bulbo húmedo, m³ aspersión, combustible y daño.',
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
    description: 'Matriz de incidencia Psa por cuartel, registro de focos y desinfección de tijeras/equipos.',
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

// ==================== HELPERS DE FORMATO ====================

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

function softTintRgb([r, g, b]: [number, number, number]): [number, number, number] {
  return [
    Math.round(255 - (255 - r) * 0.08),
    Math.round(255 - (255 - g) * 0.08),
    Math.round(255 - (255 - b) * 0.08),
  ];
}

// ==================== MOTOR DE RENDERIZADO PDF CARTA (215.9 x 279.4 mm) ====================

const CARTA_MARGIN_X = 14;
const CARTA_TOP_Y = 14;
const CARTA_BOTTOM_MARGIN = 16;

function getLastFinalY(doc: jsPDF, fallback = 45): number {
  const internalDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return internalDoc.lastAutoTable?.finalY ?? fallback;
}

function createCartaDoc(): jsPDF {
  return new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
}

function ensureSpaceForCartaSection(doc: jsPDF, currentY: number, minNeeded = 28): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + minNeeded > pageHeight - CARTA_BOTTOM_MARGIN) {
    doc.addPage();
    return CARTA_TOP_Y;
  }
  return currentY;
}

function drawCartaHeader(doc: jsPDF, model: DocReportModel): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - CARTA_MARGIN_X * 2; // ~187.9 mm
  const accent = model.accentRgb || [6, 78, 59];

  // Línea superior institucional (dentro de márgenes imprimibles)
  doc.setFillColor(accent[0], accent[1], accent[2]);
  doc.rect(CARTA_MARGIN_X, 10, contentW, 1.4, 'F');

  const leftW = contentW - 64;
  const metaX = CARTA_MARGIN_X + leftW + 4;
  const metaW = 60;

  let leftY = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  doc.text(
    (model.kicker || 'CUADERNO DIGITAL DE CAMPO · REGISTRO OFICIAL SAG / GLOBALGAP').toUpperCase(),
    CARTA_MARGIN_X,
    leftY
  );

  leftY += 5.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42); // slate-900
  const titleLines = doc.splitTextToSize(model.title, leftW).slice(0, 2);
  doc.text(titleLines, CARTA_MARGIN_X, leftY);
  leftY += titleLines.length * 5.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105); // slate-600
  const subLines = doc.splitTextToSize(model.subtitle, leftW).slice(0, 2);
  doc.text(subLines, CARTA_MARGIN_X, leftY);
  leftY += subLines.length * 3.8;

  // Caja derecha de metadatos
  const metaTop = 14;
  const metaH = Math.max(18, leftY - metaTop + 1);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(metaX, metaTop, metaW, metaH, 1.2, 1.2, 'FD');

  const nowStr = `${new Date().toLocaleDateString('es-CL')} ${new Date().toLocaleTimeString(
    'es-CL',
    { hour: '2-digit', minute: '2-digit' }
  )}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(100, 116, 139);
  doc.text('DOCUMENTO OFICIAL', metaX + 3, metaTop + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`Emitido: ${nowStr}`, metaX + 3, metaTop + 8.5);
  doc.text('Formato: Carta (21,6 × 27,9 cm)', metaX + 3, metaTop + 12.6);

  if (model.extraMeta) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(accent[0], accent[1], accent[2]);
    const extraLine = doc.splitTextToSize(model.extraMeta, metaW - 6).slice(0, 1)[0] || '';
    doc.text(extraLine, metaX + 3, metaTop + 16.8);
  }

  let y = Math.max(leftY + 2, metaTop + metaH + 3);

  // Bloque Ficha Predial o Ficha Personalizada
  if (model.customHeaderRows && model.customHeaderRows.length > 0) {
    const colW = contentW / 2;
    const rowH = 10.5;
    const totalRows = Math.ceil(model.customHeaderRows.length / 2);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(CARTA_MARGIN_X, y, contentW, totalRows * rowH, 1.2, 1.2, 'FD');

    for (let r = 0; r < totalRows; r++) {
      if (r > 0) {
        doc.setDrawColor(226, 232, 240);
        doc.line(CARTA_MARGIN_X, y + r * rowH, CARTA_MARGIN_X + contentW, y + r * rowH);
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(CARTA_MARGIN_X + colW, y + r * rowH, CARTA_MARGIN_X + colW, y + (r + 1) * rowH);

      for (let c = 0; c < 2; c++) {
        const item = model.customHeaderRows[r * 2 + c];
        if (!item) continue;
        const cx = CARTA_MARGIN_X + c * colW + 3;
        const cy = y + r * rowH + 3.8;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(item.label.toUpperCase(), cx, cy);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(15, 23, 42);
        const valLine = doc.splitTextToSize(str(item.value), colW - 6).slice(0, 1)[0] || '—';
        doc.text(valLine, cx, cy + 4.3);
      }
    }
    return y + totalRows * rowH + 4;
  }

  const exp = model.explotacion;
  const predio = exp?.nombreFundo || 'Predio Agrícola';
  const rut = exp?.rut || 'Sin RUT';
  const ubicacion =
    [exp?.direccion, exp?.comuna, exp?.region].filter(Boolean).join(', ') || '—';
  const superficie = `${num(exp?.superficieKiwisHa ?? 0, 1)} ha Kiwis / ${num(
    exp?.superficieTotalHa ?? 0,
    1
  )} ha Totales`;
  const repLegal = exp?.representanteLegal || '—';
  const agronomo = exp?.asesorAgronomo
    ? `${exp.asesorAgronomo}${
        exp.registroColegioAgronomos ? ` (Reg. ${exp.registroColegioAgronomos})` : ''
      }`
    : '—';
  const certs = exp?.certificaciones?.length ? exp.certificaciones.join(', ') : '—';

  const cardH = 21;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(CARTA_MARGIN_X, y, contentW, cardH, 1.2, 1.2, 'FD');

  const c1 = CARTA_MARGIN_X;
  const w1 = 64;
  const c2 = c1 + w1;
  const w2 = 68;
  const c3 = c2 + w2;
  const w3 = contentW - w1 - w2;

  doc.setDrawColor(226, 232, 240);
  doc.line(CARTA_MARGIN_X, y + cardH / 2, CARTA_MARGIN_X + contentW, y + cardH / 2);
  doc.line(c2, y, c2, y + cardH);
  doc.line(c3, y, c3, y + cardH);

  const drawField = (x: number, fy: number, w: number, label: string, val: string, bold = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), x + 2.8, fy);

    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    const line = doc.splitTextToSize(val, w - 5.6).slice(0, 1)[0] || '—';
    doc.text(line, x + 2.8, fy + 4.1);
  };

  drawField(c1, y + 3.8, w1, 'Predio / Explotación', `${predio} · RUT ${rut}`, true);
  drawField(c2, y + 3.8, w2, 'Ubicación Predial', ubicacion);
  drawField(c3, y + 3.8, w3, 'Superficie Productiva', superficie, true);

  drawField(c1, y + 14.3, w1, 'Representante Legal', repLegal);
  drawField(c2, y + 14.3, w2, 'Asesor Agrónomo', agronomo);
  drawField(c3, y + 14.3, w3, 'Certificaciones', certs);

  return y + cardH + 4;
}

function renderBannerCarta(doc: jsPDF, y: number, block: DocBannerBlock): number {
  const startY = ensureSpaceForCartaSection(doc, y, 22);
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - CARTA_MARGIN_X * 2;
  const [r, g, b] = block.accentRgb;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(block.title, CARTA_MARGIN_X, startY + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(r, g, b);
  doc.text(block.countText, pageWidth - CARTA_MARGIN_X, startY + 4.5, { align: 'right' });

  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.55);
  doc.line(CARTA_MARGIN_X, startY + 6.4, CARTA_MARGIN_X + contentW, startY + 6.4);

  return startY + 8.6;
}

function renderKpiCarta(doc: jsPDF, y: number, block: DocKpiBlock): number {
  const startY = ensureSpaceForCartaSection(doc, y, 18);
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - CARTA_MARGIN_X * 2;
  const gap = 3;
  const count = Math.max(1, block.items.length);
  const cardW = (contentW - gap * (count - 1)) / count;
  const cardH = 14.5;
  const accent = block.accentRgb || [6, 78, 59];

  block.items.forEach((item, idx) => {
    const x = CARTA_MARGIN_X + idx * (cardW + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, startY, cardW, cardH, 1.2, 1.2, 'FD');

    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(x, startY, cardW, 0.7, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(100, 116, 139);
    const lbl = doc.splitTextToSize(item.label.toUpperCase(), cardW - 5)[0] || '';
    doc.text(lbl, x + 2.5, startY + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const val = doc.splitTextToSize(item.value, cardW - 5)[0] || '—';
    doc.text(val, x + 2.5, startY + 9.4);

    if (item.sublabel) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(accent[0], accent[1], accent[2]);
      const sub = doc.splitTextToSize(item.sublabel, cardW - 5)[0] || '';
      doc.text(sub, x + 2.5, startY + 13);
    }
  });

  return startY + cardH + 4;
}

function renderTableCarta(doc: jsPDF, startY: number, block: DocTableBlock): number {
  const y = ensureSpaceForCartaSection(doc, startY, 18);
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - CARTA_MARGIN_X * 2;
  const [ar, ag, ab] = block.accentRgb;
  const tint = softTintRgb(block.accentRgb);

  const safeBody =
    block.body.length > 0
      ? block.body
      : [
          [
            {
              content: block.emptyText,
              colSpan: block.head.length,
              styles: { halign: 'center', fontStyle: 'italic', textColor: [100, 116, 139] },
            },
          ],
        ];

  const columnStyles: UserOptions['columnStyles'] = {};
  if (block.colWidthsMm && block.colWidthsMm.length === block.head.length) {
    const sum = block.colWidthsMm.reduce((s, w) => s + w, 0);
    const scale = sum > 0 ? contentW / sum : 1;
    block.colWidthsMm.forEach((w, idx) => {
      columnStyles[idx] = {
        cellWidth: Number((w * scale).toFixed(2)),
        ...(block.colAligns?.[idx] ? { halign: block.colAligns[idx] } : {}),
      };
    });
  } else if (block.colAligns) {
    block.colAligns.forEach((al, idx) => {
      columnStyles[idx] = { halign: al };
    });
  }

  autoTable(doc, {
    startY: y,
    head: [block.head],
    body: safeBody as UserOptions['body'],
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    margin: { left: CARTA_MARGIN_X, right: CARTA_MARGIN_X, bottom: CARTA_BOTTOM_MARGIN, top: CARTA_TOP_Y },
    styles: {
      font: 'helvetica',
      fontSize: 7.1,
      cellPadding: { top: 2.1, right: 2, bottom: 2.1, left: 2 },
      textColor: [30, 41, 59],
      overflow: 'linebreak',
      valign: 'top',
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: tint,
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.2,
      valign: 'middle',
      cellPadding: { top: 2.4, right: 2, bottom: 2.4, left: 2 },
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didDrawCell: (data) => {
      if (data.section === 'head') {
        doc.setDrawColor(ar, ag, ab);
        doc.setLineWidth(0.5);
        doc.line(
          data.cell.x,
          data.cell.y + data.cell.height,
          data.cell.x + data.cell.width,
          data.cell.y + data.cell.height
        );
      }
    },
  });

  return getLastFinalY(doc, y + 12) + 4.5;
}

function renderCalloutCarta(doc: jsPDF, y: number, block: DocCalloutBlock): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - CARTA_MARGIN_X * 2;
  const innerW = contentW - 6;

  doc.setFontSize(7.4);
  const preparedLines: string[] = [];
  for (const ln of block.lines) {
    const full = ln.label ? `${ln.label}: ${ln.text}` : ln.text;
    const wrapped = doc.splitTextToSize(full, innerW);
    preparedLines.push(...wrapped);
  }

  const boxH = Math.max(14, 9 + preparedLines.length * 3.7 + 2);
  const startY = ensureSpaceForCartaSection(doc, y, boxH + 3);

  const palette: {
    bg: [number, number, number];
    border: [number, number, number];
    title: [number, number, number];
  } =
    block.tone === 'info'
      ? { bg: [240, 249, 255], border: [186, 230, 253], title: [12, 74, 110] }
      : block.tone === 'warning'
      ? { bg: [254, 252, 232], border: [253, 224, 71], title: [113, 63, 18] }
      : { bg: [248, 250, 252], border: [203, 213, 225], title: [15, 23, 42] };

  doc.setFillColor(...palette.bg);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(CARTA_MARGIN_X, startY, contentW, boxH, 1.2, 1.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.title);
  doc.text(block.title, CARTA_MARGIN_X + 3, startY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(30, 41, 59);
  if (preparedLines.length > 0) {
    doc.text(preparedLines, CARTA_MARGIN_X + 3, startY + 9.5);
  }

  return startY + boxH + 4;
}

function renderPhotosCarta(doc: jsPDF, startY: number, block: DocPhotoGalleryBlock): number {
  if (block.items.length === 0) return startY;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentW = pageWidth - CARTA_MARGIN_X * 2;
  const gap = 4;
  const colW = (contentW - gap) / 2;
  const cardH = 48;
  const imgW = 38;
  const imgH = 38;

  let y = renderBannerCarta(doc, startY, {
    kind: 'banner',
    title: block.title,
    countText: `${block.items.length} fotos adjuntas`,
    accentRgb: block.accentRgb,
  });

  for (let i = 0; i < block.items.length; i += 2) {
    if (y + cardH > pageHeight - CARTA_BOTTOM_MARGIN) {
      doc.addPage();
      y = CARTA_TOP_Y;
    }

    for (let col = 0; col < 2; col++) {
      const item = block.items[i + col];
      if (!item) continue;

      const x = CARTA_MARGIN_X + col * (colW + gap);
      doc.setDrawColor(203, 213, 225);
      doc.setFillColor(248, 250, 252);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, y, colW, cardH, 1.2, 1.2, 'FD');

      try {
        const format = item.dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(item.dataUrl, format, x + 3, y + 5, imgW, imgH);
      } catch {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text('Imagen adjunta', x + 6, y + 24);
      }

      const textX = x + imgW + 6;
      const textMaxW = colW - imgW - 9;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(block.accentRgb[0], block.accentRgb[1], block.accentRgb[2]);
      doc.text(str(item.fecha), textX, y + 8.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      const titleLines = doc.splitTextToSize(str(item.titulo), textMaxW).slice(0, 2);
      doc.text(titleLines, textX, y + 13.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.9);
      doc.setTextColor(71, 85, 105);
      const detailLines = doc.splitTextToSize(str(item.detalle), textMaxW).slice(0, 5);
      doc.text(detailLines, textX, y + 22.5);
    }

    y += cardH + 4;
  }

  return y;
}

function renderSignaturesCarta(doc: jsPDF, y: number, block: DocSignatureBlock): number {
  const startY = ensureSpaceForCartaSection(doc, y + 3, 25);
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - CARTA_MARGIN_X * 2;
  const count = Math.max(1, block.items.length);
  const gap = 8;
  const sigW = (contentW - gap * (count - 1)) / count;

  block.items.forEach((sig, i) => {
    const sx = CARTA_MARGIN_X + i * (sigW + gap);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(sx, startY + 13, sx + sigW, startY + 13);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(15, 23, 42);
    doc.text(sig.role, sx + sigW / 2, startY + 17, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    const nm = doc.splitTextToSize(sig.name, sigW - 2)[0] || '';
    doc.text(nm, sx + sigW / 2, startY + 20.8, { align: 'center' });
  });

  return startY + 24;
}

function applyCartaFooters(doc: jsPDF, docLabel: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(CARTA_MARGIN_X, pageHeight - 12, pageWidth - CARTA_MARGIN_X, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${docLabel} · Formato Carta (21,6 × 27,9 cm)`,
      CARTA_MARGIN_X,
      pageHeight - 7.2
    );
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - CARTA_MARGIN_X, pageHeight - 7.2, {
      align: 'right',
    });
  }
}

export function exportReportDocument(
  model: DocReportModel,
  fileNameBase: string,
  format: DocExportFormat = 'pdf'
): void {
  if (format === 'word') {
    exportReportToWord(model, fileNameBase);
    return;
  }

  const doc = createCartaDoc();
  let y = drawCartaHeader(doc, model);

  for (const block of model.blocks) {
    switch (block.kind) {
      case 'banner':
        y = renderBannerCarta(doc, y, block);
        break;
      case 'kpi':
        y = renderKpiCarta(doc, y, block);
        break;
      case 'table':
        y = renderTableCarta(doc, y, block);
        break;
      case 'callout':
        y = renderCalloutCarta(doc, y, block);
        break;
      case 'photos':
        y = renderPhotosCarta(doc, y, block);
        break;
      case 'signatures':
        y = renderSignaturesCarta(doc, y, block);
        break;
    }
  }

  applyCartaFooters(doc, model.footerLabel);
  doc.save(`${fileNameBase.replace(/\.pdf$/i, '')}_carta.pdf`);
}

// ==================== CONSTRUCTORES POR SECCIÓN (OPTIMIZADOS PARA CARTA 188 mm) ====================

const DESTINO_LABEL: Record<string, string> = {
  kiwi: 'Kiwi Hayward',
  quinta_frutal: 'Quinta Frutal',
  vivero: 'Vivero',
  casa_patronal: 'Casa Patronal',
  fundo_los_castanos: 'Fundo Los Castaños',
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
  desinfectante: 'Desinfectante',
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

function buildBodegaFitoSection(b: ReportBuilder, items: InsumoInventario[]) {
  b.addBanner(
    'BODEGA DE FITOSANITARIOS & FERTILIZANTES',
    `${items.length} productos`,
    [6, 78, 59]
  );

  const head = [
    'Producto / Reg. SAG & Lotes',
    'Categoría & Kiwi',
    'Ingrediente Activo / Comp.',
    'Stock Actual / Mín.',
    'Carencia / Vencimiento',
    'Ubicación, Dosis & Obs.',
  ];

  const body = items.map((item) => {
    const catKey = item.categoriaFito || item.tipo || 'fitosanitario';
    const kiwiEval =
      typeof item.autorizadoKiwi === 'boolean' && item.estadoAutorizacionKiwi
        ? { estadoAutorizacionKiwi: item.estadoAutorizacionKiwi }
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

    const minPrincipal = getStockMinimoEnUnidadPrincipal(item);
    const bajoMin = minPrincipal > 0 && item.stockActual <= minPrincipal;
    const carenciaTxt =
      item.tieneCarencia === false
        ? `Exento (REI ${item.tiempoReingresoHoras ?? 0}h)`
        : `${item.periodoCarenciaDias ?? 0} días (REI ${item.tiempoReingresoHoras ?? 0}h)`;
    const vencTxt = isProductoSinVencimiento(item)
      ? 'Sin vencimiento'
      : formatProductDateLabel(item.fechaVencimiento, 'Sin vencimiento');
    const tieneLoteVencido = lotesFefo.some((l) => l.vencido && l.stockActual > 0);
    const destinosTxt = (item.destinosUso?.length ? item.destinosUso : ['kiwi'])
      .map((d) => DESTINO_LABEL[d] || d)
      .join(', ');

    const ubicacionReal = normalizeUbicacionBodegaFito(item.ubicacionBodega);
    const dosisReal = !isGenericLegacyDosis(item.dosisRecomendadaHa)
      ? (item.dosisRecomendadaHa || '').trim()
      : lookupDosisRecomendadaChile(
          item.nombreComercial,
          item.ingredienteActivo || item.composicionFertilizante,
          catKey
        ) ||
        (item.dosisRecomendadaHa || '').trim();

    const dosisObs = [
      `Ubicación: ${ubicacionReal}`,
      `Destino: ${destinosTxt}`,
      dosisReal ? `Dosis rec.: ${dosisReal}` : 'Dosis rec.: Según etiqueta',
      item.consumoHistoricoAcumulado
        ? `Consumo: ${num(item.consumoHistoricoAcumulado, 2)} ${item.unidad}`
        : '',
      item.observaciones || '',
    ]
      .filter(Boolean)
      .join('\n');

    const fabResolved = resolveFechaElaboracionProducto(item);
    const fabTxt = fabResolved
      ? formatProductDateLabel(fabResolved)
      : item.sinElaboracion
      ? 'No incluye'
      : '—';

    return [
      `${item.nombreComercial}\nSAG: ${str(item.numeroRegistroSAG, 'S/R')} · ${
        lotesFefo.length > 1 ? 'Lotes FEFO' : 'Lote'
      }: ${lotesResumen}\nFab: ${str(item.fabricante)}`,
      `${CAT_FITO_LABEL[catKey] || str(catKey)}\n[${kiwiTag}]`,
      composicion,
      `${num(item.stockActual, 2)} ${item.unidad}\nMín: ${num(item.stockMinimo, 2)} ${getUnidadStockMinimo(
        item
      )}${bajoMin ? '\n[BAJO MÍNIMO]' : ''}`,
      `${carenciaTxt}\nFab: ${fabTxt}\nVenc: ${vencTxt}${
        tieneLoteVencido ? '\n[LOTE VENCIDO]' : ''
      }`,
      dosisObs || '—',
    ];
  });

  b.addTable({
    head,
    body,
    emptyText: 'No hay productos fitosanitarios ni fertilizantes registrados en bodega.',
    accentRgb: [6, 78, 59],
    colWidthsMm: [40, 24, 34, 24, 30, 36],
    colAligns: ['left', 'left', 'left', 'right', 'left', 'left'],
  });
}

function buildBodegaMaterialesSection(b: ReportBuilder, items: InsumoInventario[]) {
  b.addBanner(
    'BODEGA DE MATERIALES, RIEGO & HERRAMIENTAS',
    `${items.length} artículos`,
    [30, 58, 138]
  );

  const head = [
    'Material / Marca',
    'Categoría',
    'Especificación Técnica',
    'Stock & Consumo',
    'Fab. / Vencimiento',
    'Ubicación & Obs.',
  ];

  const body = items.map((item) => {
    const catKey = item.categoriaMaterial || item.categoria || item.tipo || 'otro';
    const catTxt = CAT_MATERIAL_LABEL[catKey] || str(catKey);
    const minPrincipal = getStockMinimoEnUnidadPrincipal(item);
    const bajoMin = minPrincipal > 0 && item.stockActual <= minPrincipal;
    const destinosTxt = (item.destinosUso?.length ? item.destinosUso : ['kiwi'])
      .map((d) => DESTINO_LABEL[d] || d)
      .join(', ');
    const vencTxt = isProductoSinVencimiento(item)
      ? 'Sin vencimiento'
      : formatProductDateLabel(item.fechaVencimiento, 'Sin vencimiento');

    const fabResolved = resolveFechaElaboracionProducto(item);
    const fabTxt = fabResolved
      ? formatProductDateLabel(fabResolved)
      : item.sinElaboracion
      ? 'No incluye'
      : '—';

    return [
      `${item.nombreComercial}\nProv: ${str(item.fabricante)}`,
      catTxt,
      str(item.especificacionTecnica || item.ingredienteActivo),
      `${num(item.stockActual, 2)} ${item.unidad}\nMín: ${num(item.stockMinimo, 2)} ${getUnidadStockMinimo(
        item
      )}${bajoMin ? ' [BAJO]' : ''}\nConsumo: ${num(item.consumoHistoricoAcumulado || 0, 2)} ${
        item.unidad
      }`,
      `Fab: ${fabTxt}\nVenc: ${vencTxt}`,
      `${destinosTxt}\n${str(item.ubicacionBodega)}${
        item.observaciones ? `\n${item.observaciones}` : ''
      }`,
    ];
  });

  b.addTable({
    head,
    body,
    emptyText: 'No hay materiales de riego ni herramientas registrados en bodega.',
    accentRgb: [30, 58, 138],
    colWidthsMm: [38, 26, 38, 28, 26, 32],
    colAligns: ['left', 'left', 'left', 'right', 'left', 'left'],
  });
}

const ESTADO_MAQ_LABEL: Record<string, string> = {
  operativo: 'Operativo',
  mantencion_proxima: 'Mantención Próxima',
  en_taller: 'En Taller',
  fuera_servicio: 'Fuera de Servicio',
};

function buildMaquinariaSection(
  b: ReportBuilder,
  maquinarias: MaquinariaEquipo[],
  mantenciones: RegistroMantencionMaquinaria[]
) {
  b.addBanner('PARQUE DE MAQUINARIAS & EQUIPOS', `${maquinarias.length} equipos`, [146, 64, 14]);

  const headMaq = [
    'Código & Equipo',
    'Marca / Patente',
    'Horómetro',
    'Esquema de Servicio',
    'Estado',
    'Operador & Obs.',
  ];

  const bodyMaq = maquinarias.map((m) => {
    const usaHorometro = m.tieneHorometro !== false;
    const modalidad = m.modalidadMantencion || (usaHorometro ? 'horometro' : 'calendario');
    const patenteTxt =
      m.sinPatente || !m.patenteOSerie || m.patenteOSerie === 'S/N'
        ? m.patenteOSerie && m.patenteOSerie !== 'Sin patente' && m.patenteOSerie !== 'S/N'
          ? `Sin patente (${m.patenteOSerie})`
          : 'Sin patente'
        : str(m.patenteOSerie);

    let servicioTxt = '';
    if (modalidad === 'esporadica') {
      servicioTxt = `Últ: ${str(m.fechaUltimaMantencion, 'Sin registros')}\nSegún demanda (sin plazo fijo)`;
    } else if (modalidad === 'calendario') {
      const meses = m.frecuenciaMantencionMeses || 12;
      const freqLabel = meses === 12 ? 'Anual (1 vez/año)' : `Cada ${meses} meses`;
      servicioTxt = `Últ: ${str(m.fechaUltimaMantencion, '—')}\nPróx: ${str(
        m.fechaProximaMantencion,
        '—'
      )} · ${freqLabel}`;
    } else {
      const freq = m.frecuenciaMantencionHoras || 250;
      const proxHrs = (m.horometroUltimaMantencion || 0) + freq;
      servicioTxt = `Últ: ${num(m.horometroUltimaMantencion, 1)}h (${str(
        m.fechaUltimaMantencion
      )})\nPróx: ${num(proxHrs, 1)}h · c/${freq}h`;
    }

    return [
      `${m.codigoInterno} · ${m.nombre}\nTipo: ${str(m.tipo).replace(/_/g, ' ')}`,
      `${str(m.marcaModelo, '—')} (${m.anio || '—'})\n${patenteTxt}`,
      usaHorometro ? `${num(m.horometroActual, 1)} hrs` : 'Sin horómetro',
      servicioTxt,
      ESTADO_MAQ_LABEL[m.estado] || m.estado,
      `Op: ${str(m.operadorAsignado, '—')}${m.observaciones ? `\n${m.observaciones}` : ''}`,
    ];
  });

  b.addTable({
    head: headMaq,
    body: bodyMaq,
    emptyText: 'No hay maquinarias ni equipos registrados.',
    accentRgb: [146, 64, 14],
    colWidthsMm: [36, 34, 22, 44, 22, 30],
    colAligns: ['left', 'left', 'right', 'left', 'center', 'left'],
  });

  b.addBanner(
    'BITÁCORA HISTÓRICA DE MANTENCIONES DE MAQUINARIA',
    `${mantenciones.length} mantenciones`,
    [120, 53, 15]
  );

  b.addTable({
    head: ['Fecha', 'Maquinaria', 'Control', 'Tipo de Mantención', 'Taller & Repuestos', 'Observaciones'],
    body: mantenciones.map((r) => [
      r.fecha,
      r.maquinariaNombre,
      r.sinHorometro ? 'Por fecha' : `${num(r.horometro, 1)} hrs`,
      r.tipoMantencion,
      `Taller: ${str(r.tallerOMecanico)}\nRep: ${str(r.repuestosUtilizados)}`,
      str(r.observaciones),
    ]),
    emptyText: 'No hay registros de mantenciones técnicas.',
    accentRgb: [120, 53, 15],
    colWidthsMm: [21, 32, 21, 34, 46, 34],
    colAligns: ['left', 'left', 'right', 'left', 'left', 'left'],
  });
}

function buildCuartelesSection(b: ReportBuilder, data: Partial<AppStateData>) {
  const parcelas = data.parcelas || [];
  const lugares = data.lugares || [];

  b.addBanner('CUARTELES PRODUCTIVOS DEL HUERTO', `${parcelas.length} cuarteles`, [6, 78, 59]);

  b.addTable({
    head: ['Código & Cuartel', 'Sup. & Riego', 'Variedad / Port.', 'Polinizador & Cond.', 'Plantas / Año', 'Fenología & Estado'],
    body: parcelas.map((p) => {
      const sectores = p.sectoresRiego?.length
        ? p.sectoresRiego.join(', ')
        : String(p.sectorRiegoNumero || '—');
      const fen = `${str(p.estadoFenologico)}${
        p.fechaEstadoFenologico ? ` (${p.fechaEstadoFenologico})` : ''
      }\n${str(p.estadoActual)}${p.lmrActivo ? ` · LMR: ${p.lmrActivo}` : ''}`;

      return [
        `${str(p.codigoCuartel)} · ${p.nombre}`,
        `${num(p.superficieHa, 2)} ha\nSector ${sectores}`,
        `${str(p.variedad)}\nPort: ${str(p.patronPortainjerto)}`,
        `Pol: ${str(p.polinizador)}\n${str(p.sistemaConduccion)} (${str(p.marcoPlantacion)})`,
        `${num(p.plantasPorHa, 0)} pl/ha\nAño ${p.anioPlantacion || '—'}`,
        fen,
      ];
    }),
    emptyText: 'No hay cuarteles registrados.',
    accentRgb: [6, 78, 59],
    colWidthsMm: [34, 24, 34, 36, 24, 36],
    colAligns: ['left', 'right', 'left', 'left', 'right', 'left'],
  });

  b.addBanner(
    'PUNTOS DE INTERÉS & INFRAESTRUCTURA DEL PREDIO',
    `${lugares.length} puntos`,
    [68, 64, 60]
  );

  b.addTable({
    head: ['Nombre', 'Tipo', 'Sup. (ha)', 'Coordenadas GPS', 'Descripción'],
    body: lugares.map((l) => [
      l.nombre,
      str(l.tipo).replace(/_/g, ' '),
      l.superficieHa ? `${num(l.superficieHa, 2)} ha` : '—',
      `${num(l.lat, 6)}, ${num(l.lng, 6)}`,
      str(l.descripcion),
    ]),
    emptyText: 'No hay puntos de infraestructura registrados.',
    accentRgb: [68, 64, 60],
    colWidthsMm: [38, 28, 22, 42, 58],
    colAligns: ['left', 'left', 'right', 'left', 'left'],
  });
}

function buildPozoSection(
  b: ReportBuilder,
  registros: RegistroExtraccionPozo[],
  sectores: SectorRiego[]
) {
  b.addBanner('SECTORES DE RIEGO CONFIGURADOS', `${sectores.length} sectores`, [30, 64, 175]);

  b.addTable({
    head: ['ID', 'Nombre Sector', 'Superficie (ha)', 'Caudal Diseño (L/s)', 'Descripción'],
    body: sectores.map((s) => [
      String(s.id),
      s.nombre,
      s.ha !== undefined ? `${num(s.ha, 2)} ha` : '—',
      s.caudalDisenoLs !== undefined ? `${num(s.caudalDisenoLs, 1)} L/s` : '—',
      str(s.descripcion),
    ]),
    emptyText: 'Sin sectores de riego configurados.',
    accentRgb: [30, 64, 175],
    colWidthsMm: [16, 46, 26, 30, 70],
    colAligns: ['center', 'left', 'right', 'right', 'left'],
  });

  b.addBanner('CONTROL DE POZO PROFUNDO · FISCALIZACIÓN DGA', `${registros.length} registros`, [30, 64, 175]);

  b.addTable({
    head: ['Fecha / Hora', 'Sector', 'Horómetro', 'Flujómetro & Vol.', 'Caudales & Niveles', 'Operador & Obs.'],
    body: registros.map((r) => [
      `${r.fecha}\n${r.hora}${r.horaTermino ? ` - ${r.horaTermino}` : ''}`,
      str(r.sectorDestino),
      `${num(r.horometroInicialHoras, 1)} - ${num(r.horometroFinalHoras, 1)}\n(${num(
        r.horasHorometro || r.horasBombeo,
        2
      )} hrs)`,
      `${num(r.lecturaInicialM3, 1)} - ${num(r.lecturaFinalM3, 1)}\n${num(
        r.metrosCubicosExtraidos,
        1
      )} m³ (${num(r.litrosTotales, 0)} L)`,
      `Q: ${num(r.caudalInicialLs, 1)}/${num(r.caudalFinalLs, 1)} (Prom ${num(
        r.caudalPromedioLs,
        1
      )} L/s)\nEst: ${r.nivelEstaticoM ?? '—'}m · Din: ${r.nivelDinamicoM ?? '—'}m`,
      `${str(r.operadorBomba)}${r.observaciones ? `\n${r.observaciones}` : ''}`,
    ]),
    emptyText: 'No hay muestreos ni lecturas DGA registradas en pozo.',
    accentRgb: [30, 64, 175],
    colWidthsMm: [25, 25, 32, 36, 40, 30],
    colAligns: ['left', 'left', 'right', 'right', 'left', 'left'],
  });
}

function buildRiegoSection(
  b: ReportBuilder,
  turnos: TurnoRiego[],
  _sectores: SectorRiego[]
) {
  b.addBanner(
    'CONTROL DE TURNOS DE RIEGO, PARÁMETROS HIDRÁULICOS & FERTIRRIEGO',
    `${turnos.length} turnos`,
    [14, 116, 144]
  );

  b.addTable({
    head: [
      'Fecha / Horario',
      'Sector & Cuarteles',
      'Caudalímetro / Caudal',
      'Lámina & Eficiencia',
      'Presiones & Filtros',
      'Fertirriego & Operador',
    ],
    body: turnos.map((t) => {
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
        ? `${str(t.fertilizanteInyectado || 'Fertirriego')} (${num(
            t.solucionMadreFertilizanteKg ?? t.dosisFertilizanteKg ?? 0,
            1
          )} kg${t.solucionMadreVolumenLitros ? ` / ${num(t.solucionMadreVolumenLitros, 0)} L` : ''}${
            t.inyeccionLitrosPorMin ? ` · ${num(t.inyeccionLitrosPorMin, 1)} L/m` : ''
          })`
        : 'Solo agua';

      return [
        `${t.fecha}\n${t.horaInicio}${t.horaTermino ? ` - ${t.horaTermino}` : ''}\n(${num(
          t.duracionHoras,
          2
        )} hrs)`,
        `${t.sectorNombre} (${t.metodoRiego || 'Goteo'}${
          t.superficieRegadaHa ? ` · ${num(t.superficieRegadaHa, 2)} ha` : ''
        })\n${t.cuartelesInvolucrados?.length ? t.cuartelesInvolucrados.join(', ') : '—'}`,
        `${
          t.caudalimetroInicialM3 !== undefined || t.caudalimetroFinalM3 !== undefined
            ? `Ini/Fin: ${num(t.caudalimetroInicialM3 ?? 0, 1)} / ${num(
                t.caudalimetroFinalM3 ?? 0,
                1
              )}\n`
            : ''
        }Vol: ${num(t.volumenM3, 1)} m³\nQ: ${
          qMedidoLs > 0 ? `${num(qMedidoLs, 2)} L/s` : '—'
        }${qM3h > 0 ? ` (${num(qM3h, 1)} m³/h)` : ''}`,
        `Bruta: ${num(t.laminaAguaMm, 1)} mm\nNeta: ${num(neta, 1)} mm\nEfic.: ${num(ef, 0)}%`,
        `${t.presionPreFiltroBar !== undefined ? `Pre: ${num(t.presionPreFiltroBar, 2)}b · ` : ''}Cab: ${num(
          t.presionCabezalBar,
          2
        )}b\nFin: ${num(t.presionFinLineaBar, 2)}b · ${t.estadoFiltros || 'Limpios'}`,
        `${fertiTxt}\nOp: ${str(t.operadorRiego)}${t.observaciones ? `\n${t.observaciones}` : ''}`,
      ];
    }),
    emptyText: 'No hay turnos de riego registrados.',
    accentRgb: [14, 116, 144],
    colWidthsMm: [25, 36, 36, 26, 29, 36],
    colAligns: ['left', 'left', 'right', 'right', 'left', 'left'],
  });
}

function buildOrdenesMaterialesRiegoSection(
  b: ReportBuilder,
  ordenesMat: OrdenTrabajoFitosanitaria[]
) {
  b.addBanner(
    'ÓRDENES DE ENTREGA — BODEGA DE RIEGO Y MATERIALES',
    `${ordenesMat.length} entregas`,
    [30, 58, 138]
  );

  b.addTable({
    head: ['Orden / Fechas', 'Destino / Sector', 'Motivo / Faena', 'Materiales Entregados', 'Autoriza / Recibe / Estado'],
    body: ordenesMat.map((o) => {
      const dest = formatOrdenDestinosLabel(o);
      const lugares = getOrdenSectoresTexto(o);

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
        }\nEstado: ${o.estado === 'completada' ? 'ENTREGADO' : o.estado.toUpperCase()}${
          o.observacionesTecnicas ? `\n${o.observacionesTecnicas}` : ''
        }`,
      ];
    }),
    emptyText: 'No hay órdenes de entrega de bodega de riego o materiales registradas.',
    accentRgb: [30, 58, 138],
    colWidthsMm: [28, 34, 34, 54, 38],
    colAligns: ['left', 'left', 'left', 'left', 'left'],
  });
}

function buildOrdenesSection(b: ReportBuilder, ordenes: OrdenTrabajoFitosanitaria[]) {
  const ordenesFito = ordenes.filter((o) => o.tipoOrden !== 'entrega_material_riego');
  const ordenesMat = ordenes.filter((o) => o.tipoOrden === 'entrega_material_riego');

  b.addBanner(
    'ÓRDENES DE TRABAJO Y RECETAS FITOSANITARIAS',
    `${ordenesFito.length} órdenes`,
    [88, 28, 135]
  );

  b.addTable({
    head: [
      'Receta / Fechas',
      'Destino & Cuarteles',
      'Objetivo',
      'Productos, Dosis & Lote FEFO',
      'Agua / Carencia / EPP',
      'Responsables & Estado',
    ],
    body: ordenesFito.map((o) => {
      const dest = formatOrdenDestinosLabel(o);
      const lugares = getOrdenSectoresTexto(o);
      const sinMoj = esOrdenSinMojamiento(o);

      const productosOrdenados = getOrdenProductosMezcla(o);
      const prods = productosOrdenados
        .map((p, idx) => {
          const loteFefo =
            p.lotesConsumidos && p.lotesConsumidos.length > 0
              ? ` · Lote FEFO: ${formatResumenLotesConsumidos(p.lotesConsumidos)}`
              : p.loteAsignado
              ? ` · Lote FEFO: ${p.loteAsignado}`
              : '';
          if (sinMoj || p.soloCantidadTotal) {
            return `${idx + 1}° ${p.nombreInsumo}${
              p.ingredienteActivoOComposicion ? ` [${p.ingredienteActivoOComposicion}]` : ''
            } (${p.numeroRegistroSAG || 'S/R'}): Cantidad usada: ${num(
              p.totalProductoRequerido,
              3
            )} ${p.unidad}${loteFefo}`;
          }
          return `${p.ordenMezcla || idx + 1}° ${p.nombreInsumo}${
            p.ingredienteActivoOComposicion ? ` [${p.ingredienteActivoOComposicion}]` : ''
          } (${p.numeroRegistroSAG || 'S/R'}): ${num(p.dosisPorHa, 2)} ${p.unidad}/ha -> Total ${num(
            p.totalProductoRequerido,
            2
          )} ${p.unidad}${loteFefo}`;
        })
        .join('\n');

      const totalAguaL = sinMoj
        ? 0
        : o.totalAguaAplicadaL ?? Number((o.superficieTotalHa * (o.volumenCaldoLHa || 0)).toFixed(0));

      return [
        `${o.codigoReceta}\nEmisión: ${o.fechaEmision}\nProg: ${o.fechaProgramada}`,
        o.superficieTotalHa > 0
          ? `${dest} (${num(o.superficieTotalHa, 2)} ha)\n${lugares}`
          : `${dest}\n${lugares}`,
        o.objetivoFitosanitario,
        prods,
        `${
          sinMoj
            ? `${o.equipoAplicacion ? `${o.equipoAplicacion} · ` : ''}Sin mojamiento (cantidad directa)`
            : `Agua: ${num(totalAguaL, 0)} L (${num(o.volumenCaldoLHa, 0)} L/ha)`
        }\nCar: ${o.carenciaDias}d · REI: ${o.tiempoReingresoHoras}h\nEPP: ${
          o.eppRequerido?.length ? o.eppRequerido.join(', ') : 'Estándar'
        }`,
        `Agr: ${str(o.ingenieroAgronomoNombre)}\nAp: ${str(o.aplicadorNombre)}${
          o.fechaEjecucion ? ` (${o.fechaEjecucion})` : ''
        }\n[${o.estado.toUpperCase()}]${
          o.observacionesTecnicas ? `\n${o.observacionesTecnicas}` : ''
        }`,
      ];
    }),
    emptyText: 'No hay órdenes de trabajo fitosanitarias emitidas.',
    accentRgb: [88, 28, 135],
    colWidthsMm: [27, 30, 24, 52, 28, 27],
    colAligns: ['left', 'left', 'left', 'left', 'left', 'left'],
  });

  if (ordenesMat.length > 0) {
    buildOrdenesMaterialesRiegoSection(b, ordenesMat);
  }
}

function buildLaboresSection(b: ReportBuilder, labores: RegistroLabor[]) {
  b.addBanner(
    'CUADERNO HISTÓRICO DE LABORES DE CAMPO',
    `${labores.length} labores`,
    [6, 78, 59]
  );

  b.addTable({
    head: [
      'Fecha & Cuartel',
      'Tipo Labor',
      'Insumo / Ing. Activo / Lote',
      'Dosis / Agua / Carencia',
      'Objetivo, Equipo & Resp.',
      'Clima & Descripción',
    ],
    body: labores.map((l) => {
      const prodParts = [
        l.nombreInsumo || '',
        l.lotesConsumidos && l.lotesConsumidos.length > 0
          ? `Lote FEFO: ${formatResumenLotesConsumidos(l.lotesConsumidos)}`
          : l.loteAsignado
          ? `Lote FEFO: ${l.loteAsignado}`
          : '',
        l.ingredienteActivo ? `I.A.: ${l.ingredienteActivo}` : '',
        l.composicionQuimica ? `Comp: ${l.composicionQuimica}` : '',
      ].filter(Boolean);

      const dosisParts: string[] = [];
      if (l.dosisPorHa) {
        dosisParts.push(
          `${num(l.dosisPorHa, 2)} ${l.unidadMedida || ''}/ha${
            l.totalInsumoUtilizado ? ` (Tot: ${num(l.totalInsumoUtilizado, 2)} ${l.unidadMedida || ''})` : ''
          }`
        );
      } else if (l.totalInsumoUtilizado) {
        dosisParts.push(
          `Cantidad usada: ${num(l.totalInsumoUtilizado, 3)} ${l.unidadMedida || ''}`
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
      if (l.periodoCarenciaDias || l.reingresoHoras) {
        dosisParts.push(`Car: ${l.periodoCarenciaDias ?? 0}d · REI: ${l.reingresoHoras ?? 0}h`);
      }

      const climaTxt = l.condicionesClimaticas
        ? `${l.condicionesClimaticas.temperaturaC ?? '—'}°C · HR ${
            l.condicionesClimaticas.humedadRelativa ?? '—'
          }% · Viento ${l.condicionesClimaticas.velocidadVientoKmH ?? '—'} km/h`
        : '';

      const respTxt = [
        l.objetivoPlagaEnfermedad,
        l.metodoAplicacion,
        l.tractoristaMaquinaria,
        l.aplicadorNombre ? `Ap: ${l.aplicadorNombre}` : `Resp: ${str(l.registradoPor)}`,
        l.numeroCarnetSAG ? `SAG: ${l.numeroCarnetSAG}` : '',
        l.aprobadoPorAgronomo ? `V°B°: ${l.aprobadoPorAgronomo}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return [
        `${l.fecha}${l.hora ? ` ${l.hora}` : ''}\n${l.parcelaNombre}`,
        l.tipoLabor.toUpperCase(),
        prodParts.join('\n') || '—',
        dosisParts.join('\n') || '—',
        respTxt || '—',
        [climaTxt, l.descripcion, l.observaciones].filter(Boolean).join('\n') || '—',
      ];
    }),
    emptyText: 'No hay labores de campo registradas.',
    accentRgb: [6, 78, 59],
    colWidthsMm: [28, 22, 38, 35, 33, 32],
    colAligns: ['left', 'center', 'left', 'left', 'left', 'left'],
  });
}

function buildClimaFrioSection(b: ReportBuilder, data: Partial<AppStateData>) {
  const hf = normalizarCondicionHorasFrio(data.horasFrio, data.registrosTermicos);
  const regs = data.registrosTermicos || [];
  const clima = data.clima;
  const eventualidades = data.eventualidades || [];

  b.addBanner(
    'AGROCLIMA, HORAS FRÍO, GRADOS DÍA (GDD) & EVENTUALIDADES ANUALES',
    `${regs.length} reg. térmicos · ${eventualidades.length} eventualidades`,
    [3, 105, 161]
  );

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

  b.addTable({
    head: ['Indicador Agroclimático', 'Valor Actual / Acumulado', 'Meta / Parámetro', 'Detalle'],
    body: summaryBody,
    emptyText: 'Sin datos agroclimáticos.',
    accentRgb: [3, 105, 161],
    colWidthsMm: [42, 42, 46, 58],
  });

  if (regs.length > 0) {
    b.addTable({
      head: ['Período & Tipo', 'Etiqueta', 'T° Mín / Máx (Base)', 'Horas Frío', 'Grados Día', 'Fuente & Obs.'],
      body: regs.map((r) => [
        `${r.periodicidad.toUpperCase()}\n${r.fechaInicio} a ${r.fechaFin}`,
        str(r.etiquetaPeriodo),
        `${r.tempMinC ?? '—'}° / ${r.tempMaxC ?? '—'}° (B:${r.tempBaseGddC ?? 10}°C)`,
        `${num(r.horasFrioPeriodo, 1)} HF`,
        `${num(r.gradosDiaPeriodo, 1)} °D`,
        `${str(r.fuenteDato)}${r.observaciones ? `\n${r.observaciones}` : ''}`,
      ]),
      emptyText: 'Sin registros térmicos periódicos.',
      accentRgb: [3, 105, 161],
      colWidthsMm: [34, 28, 34, 22, 22, 48],
      colAligns: ['left', 'left', 'left', 'right', 'right', 'left'],
    });
  }

  b.addTable({
    head: ['Fecha / Horario', 'Evento & Severidad', 'Parámetros', 'Cuarteles & Fenología', 'Mitigación Aplicada', 'Responsable & Obs.'],
    body: eventualidades.map((ev) => {
      const params: string[] = [];
      if (ev.tempMinimaC !== undefined) params.push(`T° Mín: ${num(ev.tempMinimaC, 1)}°C`);
      if (ev.tempMaximaC !== undefined) params.push(`T° Máx: ${num(ev.tempMaximaC, 1)}°C`);
      if (ev.precipitacionMm !== undefined) params.push(`Lluvia: ${num(ev.precipitacionMm, 1)} mm`);
      if (ev.vientoKmH !== undefined) params.push(`Viento: ${num(ev.vientoKmH, 1)} km/h`);

      return [
        `${ev.fecha} (${ev.anio})${
          ev.horaInicio ? `\n${ev.horaInicio}${ev.horaTermino ? ` - ${ev.horaTermino}` : ''}` : ''
        }${ev.duracionHoras ? ` · ${num(ev.duracionHoras, 1)}h` : ''}`,
        `${ev.tipo}\n${ev.severidad.toUpperCase()}${
          ev.danioEstimadoPct !== undefined ? ` (${num(ev.danioEstimadoPct, 0)}% daño)` : ''
        }`,
        params.length > 0 ? params.join('\n') : '—',
        `${ev.parcelasNombres?.length ? ev.parcelasNombres.join(', ') : 'Todo el predio'}${
          ev.estadoFenologico ? `\n${ev.estadoFenologico}` : ''
        }`,
        str(ev.medidaMitigacion),
        `${str(ev.registradoPor)}${ev.observaciones ? `\n${ev.observaciones}` : ''}`,
      ];
    }),
    emptyText: 'No hay eventualidades climáticas (heladas, granizos, temporales) registradas en el año.',
    accentRgb: [8, 145, 178],
    colWidthsMm: [28, 28, 30, 32, 38, 32],
  });
}

function buildControlHeladasSection(
  b: ReportBuilder,
  controles: ControlHeladaRegistro[],
  config?: ConfigControlHeladas
) {
  b.addBanner(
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

    b.addTable({
      head: ['Umbrales Térmicos (°C)', 'Método & Precipitación', 'Fenología Ref.', 'Checklist & Avisos'],
      body: [
        [
          `Crítico: < ${num(umbralCriticoPdf, 1)}°C · Alerta: ${num(config.umbralAlertaC, 1)}°C\nEncendido: ${num(
            config.umbralEncendidoC,
            1
          )}°C · Apagado: ${num(config.umbralApagadoC, 1)}°C`,
          `${config.metodoPrincipalPredio}${
            config.tasaPrecipitacionMmHora
              ? `\nTasa diseño: ${num(config.tasaPrecipitacionMmHora, 1)} mm/hr`
              : ''
          }`,
          str(config.estadoFenologicoReferencia),
          `${chkDone}/6 verificados${chk.fechaUltimaVerificacion ? ` (${chk.fechaUltimaVerificacion})` : ''}\nAvisos: ${notifCountPdf}`,
        ],
      ],
      emptyText: 'Sin configuración de umbrales.',
      accentRgb: [14, 116, 144],
      colWidthsMm: [54, 44, 40, 50],
    });
  }

  b.addTable({
    head: ['Fecha / Turno', 'Tipo & Método', 'T° / Viento / HR', 'Agua / Equipo', 'Cuarteles & Daño', 'Operador & Estado'],
    body: controles.map((c) => {
      const temps = [
        `Enc: ${num(c.tempEncendidoC, 1)}°C · Mín: ${num(c.tempMinimaAireC, 1)}°C`,
        c.tempBulboHumedoC !== undefined ? `BH: ${num(c.tempBulboHumedoC, 1)}°C` : null,
        c.tempApagadoC !== undefined ? `Apag: ${num(c.tempApagadoC, 1)}°C` : null,
        c.vientoKmH !== undefined ? `Viento: ${num(c.vientoKmH, 1)} km/h` : null,
        c.humedadRelativaPct !== undefined ? `HR: ${num(c.humedadRelativaPct, 0)}%` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const recursos: string[] = [];
      if (c.volumenAguaM3 !== undefined && c.volumenAguaM3 > 0) recursos.push(`Agua: ${num(c.volumenAguaM3, 1)} m³`);
      if (c.caudalimetroInicialM3 !== undefined || c.caudalimetroFinalM3 !== undefined) {
        recursos.push(`Caud: ${c.caudalimetroInicialM3 ?? '—'} -> ${c.caudalimetroFinalM3 ?? '—'} m³`);
      }
      if (c.presionOperacionBar !== undefined) recursos.push(`Presión: ${num(c.presionOperacionBar, 1)} bar`);
      if (c.horasEquipo !== undefined && c.horasEquipo > 0) recursos.push(`Hrs eq: ${num(c.horasEquipo, 1)} h`);
      if (c.litrosCombustible !== undefined && c.litrosCombustible > 0) recursos.push(`Comb: ${num(c.litrosCombustible, 1)} L`);

      return [
        `${c.fecha} (${c.temporada})\n${c.horaInicio}${c.horaTermino ? ` - ${c.horaTermino}` : ''} (${num(
          c.duracionHoras,
          1
        )} hrs)`,
        `${c.tipoHelada}\n${c.metodoControl}`,
        temps,
        recursos.length > 0 ? recursos.join('\n') : '—',
        `${c.parcelasNombres?.length ? c.parcelasNombres.join(', ') : 'Todo el predio'} (${num(
          c.superficieProtegidaHa,
          1
        )} ha)\n${c.danioEstimadoPct !== undefined ? `Daño: ${num(c.danioEstimadoPct, 0)}%` : 'Sin daño est.'}${
          c.tratamientoPostHelada ? `\n${c.tratamientoPostHelada}` : ''
        }`,
        `${str(c.operadorResponsable)}\n[${c.estadoTurno}]${c.observaciones ? `\n${c.observaciones}` : ''}`,
      ];
    }),
    emptyText: 'No hay turnos de control activo de heladas registrados.',
    accentRgb: [14, 116, 144],
    colWidthsMm: [29, 29, 36, 32, 34, 28],
  });
}

function buildFenologiaSection(b: ReportBuilder, data: Partial<AppStateData>) {
  const fenologia = data.fenologia || [];
  const customStates = data.estadosFenologicosPersonalizados || [];

  b.addBanner(
    'SEGUIMIENTO FENOLÓGICO & ESTADOS PERSONALIZADOS',
    `${fenologia.length} registros`,
    [21, 128, 61]
  );

  b.addTable({
    head: ['Fecha', 'Cuartel', 'BBCH', 'Etapa Fenológica', 'Estado / Avance', 'Descripción & Observaciones'],
    body: fenologia.map((f) => [
      `${f.fecha}${f.fechaFin ? `\na ${f.fechaFin}` : ''}`,
      f.parcelaNombre,
      f.escalaBBCH,
      str(f.nombreEtapa || f.estadoDescripcion),
      `${str(f.estadoEtapa || 'en_curso').replace(/_/g, ' ')}\n${num(f.porcentajeAvance, 0)}%`,
      [f.estadoDescripcion, f.observaciones].filter(Boolean).join(' · ') || '—',
    ]),
    emptyText: 'No hay registros fenológicos ingresados.',
    accentRgb: [21, 128, 61],
    colWidthsMm: [25, 30, 18, 39, 26, 50],
    colAligns: ['left', 'left', 'center', 'left', 'center', 'left'],
  });

  if (customStates.length > 0) {
    b.addTable({
      head: ['Código BBCH', 'Nombre del Estado Personalizado', 'Descripción Agronómica'],
      body: customStates.map((c) => [c.code, c.nombre, str(c.descripcion)]),
      emptyText: '',
      accentRgb: [21, 128, 61],
      colWidthsMm: [28, 60, 100],
    });
  }
}

function buildReproductivoSection(b: ReportBuilder, data: Partial<AppStateData>) {
  const brot = data.muestreosBrotacion || [];
  b.addBanner('CICLO REPRODUCTIVO · 1. MUESTREO DE BROTACIÓN', `${brot.length} registros`, [5, 150, 105]);
  b.addTable({
    head: ['Fecha', 'Cuartel / Hilera', 'Cargadores / Yemas', '% Brotación', 'Con Flor / Base-Med-Pta', 'Evaluador & Obs.'],
    body: brot.map((x) => [
      x.fecha,
      `${x.parcelaNombre}${x.hilera ? ` · ${x.hilera}` : ''}`,
      `${x.cargadoresEvaluados} carg.\n${x.yemasBrotadas}/${x.yemasTotales} yemas`,
      `${num(x.porcentajeBrotacion, 1)}%`,
      `Flor: ${x.brotesConFlor} (${num(x.porcentajeBrotesConFlor, 1)}%) · Ciegos: ${x.brotesVegetativosCiegos}\n${num(
        x.brotacionBasePct,
        0
      )}% / ${num(x.brotacionMedioPct, 0)}% / ${num(x.brotacionPuntaPct, 0)}%`,
      `${str(x.evaluador)}${x.observaciones ? `\n${x.observaciones}` : ''}`,
    ]),
    emptyText: 'Sin muestreos de brotación registrados.',
    accentRgb: [5, 150, 105],
    colWidthsMm: [21, 32, 30, 21, 46, 38],
    colAligns: ['left', 'left', 'right', 'right', 'left', 'left'],
  });

  const botones = data.conteosBotones || [];
  b.addBanner('CICLO REPRODUCTIVO · 2. CONTEO DE BOTONES FLORALES', `${botones.length} registros`, [5, 150, 105]);
  b.addTable({
    head: ['Fecha', 'Cuartel / Hilera', 'Brotes / Botones', 'King / Dobles / Planas', 'Densidad (/m²)', 'Raleo & Evaluador'],
    body: botones.map((c) => [
      c.fecha,
      `${c.parcelaNombre}${c.hilera ? ` · ${c.hilera}` : ''}`,
      `${c.brotesEvaluados} br.\n${num(c.botonesPorBrotePromedio, 2)} bot/br`,
      `King: ${c.botonesUnicosKing} · Dob: ${c.botonesDoblesTriplesMariposas} · Def: ${c.floresDefectuosasPlanas}`,
      `${num(c.densidadBotonesPorM2, 1)} /m²`,
      `${c.estadoRaleoBotones} (${num(c.porcentajeAvanceRaleo, 0)}%)\n${str(c.evaluador)}`,
    ]),
    emptyText: 'Sin conteos de botones florales registrados.',
    accentRgb: [5, 150, 105],
    colWidthsMm: [21, 32, 28, 46, 23, 38],
    colAligns: ['left', 'left', 'right', 'left', 'right', 'left'],
  });

  const sinc = data.sincroniasFlorales || [];
  const polin = data.polinizacion || [];
  const polen = data.aplicacionesPolen || [];

  b.addBanner(
    'CICLO REPRODUCTIVO · 3. SINCRONÍA FLORAL, COLMENAS & POLEN ASISTIDO',
    `${sinc.length + polin.length + polen.length} registros`,
    [180, 83, 9]
  );

  if (sinc.length > 0 || polin.length === 0) {
    b.addTable({
      head: ['Fecha', 'Cuartel', '% Flor H/M & Sinc.', 'Colmenas Apis/Bombus', 'Actividad Abejas', 'T° / HR / Obs.'],
      body: sinc.map((s) => [
        s.fecha,
        s.parcelaNombre,
        `${num(s.porcentajeFloracionHembra, 0)}% / ${num(s.porcentajeFloracionMacho, 0)}%\n${
          s.estadoSincronia
        } (${s.diasDesfase} d)`,
        `Apis: ${s.colmenasApisInstaladas}\nBombus: ${s.colmenasBombusInstaladas}`,
        `${s.abejasPorM2} ab/m²\n${s.actividadPolinizadores}`,
        `${num(s.temperaturaAmbienteC, 1)}°C · ${num(s.humedadRelativa, 0)}%\n${str(s.observaciones, '')}`,
      ]),
      emptyText: 'Sin registros de sincronía floral.',
      accentRgb: [180, 83, 9],
      colWidthsMm: [21, 30, 34, 34, 31, 38],
    });
  }

  if (polin.length > 0) {
    b.addTable({
      head: ['Fecha', 'Colmenas Apis / Bombus', '% Flor Fem / Masc', 'Actividad Abejas', 'T° / HR', 'Observaciones'],
      body: polin.map((p) => [
        p.fecha,
        `Apis: ${p.colmenasApisInstaladas} · Bombus: ${p.colmenasBombusInstaladas}`,
        `${num(p.porcentajeFloracionFemenina, 0)}% / ${num(p.porcentajeFloracionMasculina, 0)}%`,
        p.actividadAbejasCalificacion,
        `${num(p.temperaturaMediaC, 1)}°C · ${num(p.humedadRelativa, 0)}%`,
        str(p.observaciones),
      ]),
      emptyText: '',
      accentRgb: [180, 83, 9],
      colWidthsMm: [22, 40, 28, 30, 24, 44],
    });
  }

  if (polen.length > 0) {
    b.addTable({
      head: ['Fecha / Hora', 'Cuarteles', 'Polen (Lote / Viab.)', 'Método & Dosis', 'Equipo / Operador', 'Clima & Obs.'],
      body: polen.map((a) => [
        `${a.fecha}\n${a.hora}`,
        a.parcelasNombres.join(', '),
        `${a.tipoPolen}\nLote ${a.lotePolen} · ${num(a.viabilidadPolenPorcentaje, 0)}%`,
        `${a.metodoAplicacion}\n${num(a.dosisGramosPorHa, 0)} g/ha`,
        `${a.equipoMaquinaria}\n${a.operador}`,
        `${a.condicionesClimaticas}${a.observaciones ? `\n${a.observaciones}` : ''}`,
      ]),
      emptyText: '',
      accentRgb: [180, 83, 9],
      colWidthsMm: [23, 30, 34, 31, 32, 38],
    });
  }

  const raleos = data.planesCargaRaleo || [];
  b.addBanner('CICLO REPRODUCTIVO · 4. PLANES DE CARGA & RALEO (SIN COSTOS)', `${raleos.length} planes`, [5, 150, 105]);
  b.addTable({
    head: ['Fecha & Cuartel', 'Meta Ton/ha · Peso', 'Obj. vs Actual Planta', 'A Ralear Total', 'Ventana & Cuadrilla', 'Estado / Resp.'],
    body: raleos.map((r) => [
      `${r.fechaPlanificacion}\n${r.parcelaNombre} (${num(r.superficieHa, 1)} ha)`,
      `${num(r.tonHaObjetivo, 1)} ton/ha\n${num(r.pesoFrutoObjetivoGr, 0)} g`,
      `Obj: ${num(r.frutosObjetivoPlanta, 0)} vs Act: ${num(r.cargaActualPorPlanta, 0)}\nExc: ${num(
        r.excedentePorPlanta,
        0
      )} (${num(r.porcentajeRaleoRequerido, 1)}%)`,
      `${num(r.totalFrutosARalearCuartel, 0)} frutos`,
      `${r.fechaInicioPlanificada} a ${r.fechaTerminoPlanificada}\n${r.cuadrillaPersonas} pers · ${num(
        r.jornalesEstimadosTotales,
        0
      )} jorn.`,
      `${r.estado} (${num(r.avanceRealPct, 0)}%)\n${str(r.responsable)}`,
    ]),
    emptyText: 'Sin planes de carga ni raleo registrados.',
    accentRgb: [5, 150, 105],
    colWidthsMm: [32, 26, 38, 25, 35, 32],
    colAligns: ['left', 'right', 'left', 'right', 'left', 'left'],
  });

  const cuajas = data.evaluacionesCuajaSemillas || [];
  b.addBanner('CICLO REPRODUCTIVO · 5. EVALUACIÓN DE CUAJA & CONTEO DE SEMILLAS', `${cuajas.length} evaluaciones`, [5, 150, 105]);
  b.addTable({
    head: ['Fecha (DPP) & Cuartel', '% Cuaja & Frutos/m²', 'Peso Muestra', 'Semillas (Mín-Máx)', '>1000 Sem. / Calibre', 'Calificación & Evaluador'],
    body: cuajas.map((e) => [
      `${e.fecha} (+${e.diasPostPlenaFlor}d)\n${e.parcelaNombre}${e.hilera ? ` · ${e.hilera}` : ''}`,
      `${num(e.porcentajeCuaja, 1)}% (${e.frutosCuajados}/${e.floresEvaluadas})\n${num(
        e.frutosPorM2Estimado,
        1
      )} /m² · ${num(e.frutosDeformesAbanicoPct, 1)}% def.`,
      `${num(e.pesoPromedioFrutoMuestraGr, 1)} g\n(${e.frutosCortadosMuestra} frutos)`,
      `${num(e.semillasPromedioPorFruto, 0)} sem.\n(${e.semillasMinFruto}-${e.semillasMaxFruto})`,
      `${num(e.porcentajeFrutosSobre1000Semillas, 0)}%\n${e.calibreProyectado}`,
      `${e.calificacionPolinizacion}\n${str(e.evaluador)}`,
    ]),
    emptyText: 'Sin evaluaciones de cuaja y semillas registradas.',
    accentRgb: [5, 150, 105],
    colWidthsMm: [34, 38, 26, 28, 30, 32],
    colAligns: ['left', 'left', 'right', 'right', 'center', 'left'],
  });
}

function buildCosechaSection(b: ReportBuilder, data: Partial<AppStateData>) {
  const muestreos = data.muestreosMadurez || [];
  const cosechas = data.cosechasLote || [];
  const liquidaciones = data.liquidacionesPacking || [];

  b.addBanner('COSECHA & MADUREZ · 1. MUESTREOS DE MADUREZ SAG (°BRIX)', `${muestreos.length} muestreos`, [161, 98, 7]);
  b.addTable({
    head: ['Fecha & Cuartel', '°Brix Prom. (Mín-Máx)', 'Firmeza Pulpa', '% Materia Seca', 'Apto Cosecha SAG', 'Muestreado por / Lab.'],
    body: muestreos.map((m) => [
      `${m.fecha}\n${m.parcelaNombre}`,
      `${num(m.gradosBrixPromedio, 1)}° (${num(m.solidoSolubleMin, 1)}-${num(m.solidoSolubleMax, 1)})\n${m.numeroMuestras} muestras`,
      `${num(m.firmezaPulpaLb, 1)} lb`,
      `${num(m.porcentajeMateriaSeca, 1)}%`,
      m.aptoParaCosechaSAG ? 'APTO (>= 6.2° Brix)' : 'No apto aún',
      `${str(m.muestreadoPor)}${m.laboratorio ? `\nLab: ${m.laboratorio}` : ''}`,
    ]),
    emptyText: 'Sin muestreos de madurez registrados.',
    accentRgb: [161, 98, 7],
    colWidthsMm: [34, 36, 24, 24, 32, 38],
    colAligns: ['left', 'right', 'right', 'right', 'center', 'left'],
  });

  b.addBanner('COSECHA & MADUREZ · 2. LOTES COSECHADOS & DESPACHO A PACKING', `${cosechas.length} lotes`, [161, 98, 7]);
  b.addTable({
    head: ['Fecha & Cuartel', 'Bins / Kg Neto Est.', 'Calibre & Cuadrilla', 'Packing & Guía', 'Chofer / Patente', 'Estado & Obs.'],
    body: cosechas.map((c) => [
      `${c.fecha}\n${c.parcelaNombre}`,
      `${c.cantidadBins} bins\n${num(c.pesoNetoKgEstimado, 0)} kg`,
      `${c.calibrePredominante}\n${str(c.cuadrilla)}`,
      `${str(c.packingDestino)}\nGuía: ${str(c.numeroGuiaDespacho)}`,
      `${str(c.choferCamion)}\n(${str(c.patenteCamion)})`,
      `${c.estado.replace(/_/g, ' ')}${c.observaciones ? `\n${c.observaciones}` : ''}`,
    ]),
    emptyText: 'Sin lotes de cosecha registrados.',
    accentRgb: [161, 98, 7],
    colWidthsMm: [32, 28, 30, 36, 30, 32],
    colAligns: ['left', 'right', 'left', 'left', 'left', 'left'],
  });

  if (liquidaciones.length > 0) {
    b.addBanner('COSECHA & MADUREZ · 3. RECEPCIÓN TÉCNICA EN PACKING', `${liquidaciones.length} registros`, [161, 98, 7]);
    b.addTable({
      head: ['Fecha / Guía', 'Cuartel & Packing', 'Kg Recibidos', 'Kg Exportables (%)', 'Descarte / Cajas', 'Calibres & Estado'],
      body: liquidaciones.map((l) => [
        `${l.fechaLiquidacion}\nGuía: ${l.numeroGuiaDespacho}`,
        `${l.parcelaNombre}\n${l.packingExportadora}`,
        `${num(l.kilosRecibidosKg, 0)} kg`,
        `${num(l.kilosEmbaladosExportacionKg, 0)} kg (${num(l.porcentajeExportable, 1)}%)`,
        `Desc: ${num(l.kilosDescarteKg, 0)} kg\n${num(l.cajasExportables, 0)} cajas`,
        `${str(l.distribucionCalibres)} · ${l.estado}`,
      ]),
      emptyText: '',
      accentRgb: [161, 98, 7],
      colWidthsMm: [28, 36, 26, 34, 30, 34],
      colAligns: ['left', 'left', 'right', 'right', 'right', 'left'],
    });
  }
}

function buildLaboratorioBpaSection(b: ReportBuilder, data: Partial<AppStateData>) {
  const analisis = data.analisisLaboratorio || [];
  const envases = data.registrosEnvases || [];
  const calibraciones = data.calibracionesEquipo || [];
  const planilla = data.planillaBpa;

  b.addBanner('LABORATORIO · ANÁLISIS SUELO, AGUA, FOLIAR, MULTIRRESIDUOS & PSA', `${analisis.length} informes`, [79, 70, 229]);
  b.addTable({
    head: ['Tipo & Fechas', 'Cuartel / Predio', 'Laboratorio & N° Inf.', 'Resultado Global', 'Parámetros Técnicos', 'Observaciones'],
    body: analisis.map((a) => {
      const params =
        [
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
        `${a.tipo.toUpperCase()}\nMuest: ${a.fechaMuestreo}\nRes: ${a.fechaResultado}`,
        a.parcelaNombre,
        `${a.laboratorio}\nInf: ${a.codigoInforme}`,
        a.resultadoGlobal,
        params,
        str(a.observaciones),
      ];
    }),
    emptyText: 'Sin informes de laboratorio registrados.',
    accentRgb: [79, 70, 229],
    colWidthsMm: [28, 28, 34, 28, 40, 30],
  });

  b.addBanner('MANEJO DE ENVASES VACÍOS (TRIPLE LAVADO & CAMPO LIMPIO)', `${envases.length} registros`, [79, 70, 229]);
  b.addTable({
    head: ['Fecha', 'Producto / Envase', 'Cant. & Cap.', 'Triple Lav. / Perf.', 'Destino / Comprobante', 'Responsable & Obs.'],
    body: envases.map((e) => [
      e.fecha,
      `${e.productoNombre}${e.tipoEnvase ? `\n(${e.tipoEnvase})` : ''}`,
      `${e.cantidadEnvases} × ${e.capacidadUnidad}`,
      `Lavado: ${e.tripleLavadoRealizado ? 'Sí' : 'No'}\nPerforado: ${e.perforadoInutilizado ? 'Sí' : 'No'}`,
      `${e.destinoBodegaNombre || e.centroAcopioDestino}${e.ubicacionDetalle ? `\n${e.ubicacionDetalle}` : ''}${e.numeroComprobante ? `\nComp: ${e.numeroComprobante}` : ''}`,
      `${str(e.responsable)}${e.observaciones ? `\n${e.observaciones}` : ''}`,
    ]),
    emptyText: 'Sin entregas de envases vacíos registradas.',
    accentRgb: [79, 70, 229],
    colWidthsMm: [21, 36, 28, 30, 39, 34],
  });

  b.addBanner('CALIBRACIÓN DE MAQUINARIA & EQUIPOS DE MEDICIÓN', `${calibraciones.length} calibraciones`, [79, 70, 229]);
  b.addTable({
    head: ['Fecha / Próx.', 'Equipo & Tipo', 'Patrón / Método', 'Desviación', 'Resultado & Cert.', 'Responsable & Obs.'],
    body: calibraciones.map((c) => [
      `${c.fechaCalibracion}\nPróx: ${c.fechaProximaCalibracion}`,
      `${c.equipoNombre}\n(${c.tipoEquipo})`,
      c.patronMetodo,
      `${num(c.desviacionPct, 2)}%`,
      `${c.resultado}${c.numeroCertificado ? `\nCert: ${c.numeroCertificado}` : ''}`,
      `${str(c.responsable)}${c.observaciones ? `\n${c.observaciones}` : ''}`,
    ]),
    emptyText: 'Sin calibraciones de equipos registradas.',
    accentRgb: [79, 70, 229],
    colWidthsMm: [25, 36, 36, 20, 34, 37],
    colAligns: ['left', 'left', 'left', 'right', 'left', 'left'],
  });

  if (planilla && planilla.items.length > 0) {
    b.addBanner(
      `PLANILLA INTERACTIVA DE AUDITORÍA BPA (${planilla.tipoAuditoria} · ${planilla.temporada})`,
      `${planilla.items.length} puntos`,
      [6, 78, 59]
    );
    b.addTable({
      head: ['Código & Sección', 'Requisito BPA / GlobalGAP', 'Crit.', 'Estado', 'Obs. / Acción Correctiva', 'Responsable / Plazo'],
      body: planilla.items.map((it) => [
        `${it.codigo}\n${it.seccion}`,
        it.requisito,
        it.criticidad,
        it.estado.toUpperCase().replace(/_/g, ' '),
        [it.observacion, it.accionCorrectiva ? `Acción: ${it.accionCorrectiva}` : '']
          .filter(Boolean)
          .join('\n') || '—',
        `${str(it.responsable)}${it.fechaLimiteAccion ? `\nLímite: ${it.fechaLimiteAccion}` : ''}`,
      ]),
      emptyText: 'Planilla BPA vacía.',
      accentRgb: [6, 78, 59],
      colWidthsMm: [28, 56, 18, 24, 36, 26],
    });
  }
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

function buildPsaBioseguridadSection(
  b: ReportBuilder,
  focos: FocoPsaRegistro[],
  logs: RegistroDesinfeccionHuerto[],
  parcelas: Parcela[] = []
) {
  if (parcelas.length > 0) {
    b.addBanner(
      'MATRIZ DE INCIDENCIA PSA POR CUARTEL (PSEUDOMONAS SYRINGAE PV. ACTINIDIAE)',
      `${parcelas.length} cuarteles`,
      [159, 18, 57]
    );
    b.addTable({
      head: ['Cuartel & Variedad', 'Sup. (ha)', 'Plantas Est.', 'Activos', 'Tratam.', 'Control / % Incid.'],
      body: parcelas.map((p) => {
        const focosP = focos.filter((f) => f.parcelaId === p.id);
        const activos = focosP.filter((f) => f.estado === 'activo').length;
        const tratam = focosP.filter((f) => f.estado === 'en_tratamiento').length;
        const control = focosP.filter((f) => f.estado === 'controlado' || f.estado === 'erradicado').length;
        const plantasEst = p.plantasPorHa
          ? Math.max(1, Math.round(p.plantasPorHa * (p.superficieHa || 1)))
          : Math.max(1, Math.round((p.superficieHa || 1) * 555));
        const inc = (((activos + tratam) / plantasEst) * 100).toFixed(2);
        return [
          `${p.nombre}\n${p.variedad} · ${p.sistemaConduccion}`,
          num(p.superficieHa, 2),
          `${plantasEst.toLocaleString('es-CL')}${p.plantasPorHa ? '' : ' est.'}`,
          `${activos}`,
          `${tratam}`,
          `${control} contr. · ${inc}%`,
        ];
      }),
      emptyText: 'Sin cuarteles configurados.',
      accentRgb: [159, 18, 57],
      colWidthsMm: [56, 22, 28, 22, 22, 38],
      colAligns: ['left', 'right', 'right', 'center', 'center', 'right'],
    });
  }

  b.addBanner(
    'REGISTRO OFICIAL DE FOCOS PSA (CIRUGÍA, SELLADO & SEGUIMIENTO)',
    `${focos.length} focos`,
    [159, 18, 57]
  );
  b.addTable({
    head: ['Fecha & Cuartel', 'Hilera / Planta', 'Síntoma Detectado', 'Sev. / Estado', 'Acción & Producto Utilizado', 'Resp. & Obs.'],
    body: focos.map((f) => [
      `${f.fecha}\n${f.parcelaNombre}`,
      `H: ${str(f.hilera, 'S/I')}\nP: ${str(f.plantaNumero, 'Gral.')}`,
      SINTOMA_PSA_PDF[f.sintoma] || f.sintoma,
      `${f.severidad}\n${ESTADO_FOCO_PSA_PDF[f.estado] || f.estado}`,
      `${str(f.accionRealizada)}${f.productoUtilizado ? `\nProd: ${f.productoUtilizado}` : ''}`,
      `${str(f.responsable)}${f.observaciones ? `\n${f.observaciones}` : ''}`,
    ]),
    emptyText: 'Sin focos Psa registrados a la fecha.',
    accentRgb: [159, 18, 57],
    colWidthsMm: [28, 24, 34, 28, 42, 32],
  });

  b.addBanner(
    'BITÁCORA DE BIOSEGURIDAD Y DESINFECCIÓN DE HERRAMIENTAS (SAG / GLOBALGAP)',
    `${logs.length} registros`,
    [6, 78, 59]
  );
  b.addTable({
    head: ['Fecha / Hora', 'Elemento Desinf.', 'Desinfectante & Dilución', 'Consumo / Tránsito', 'Operador / Cuadrilla', 'Protocolo & Obs.'],
    body: logs.map((l) => [
      `${l.fecha}${l.hora ? `\n${l.hora}` : ''}`,
      l.elemento,
      `${l.productoNombre}\n${str(l.dilucionConcentracion, 'Según etiqueta')}`,
      `${l.cantidadConsumida ? `${num(l.cantidadConsumida, 2)} ${str(l.unidad, '')}` : '—'}\n${
        l.cuartelOrigen || l.cuartelDestino
          ? `${str(l.cuartelOrigen, 'Ingreso')} -> ${str(l.cuartelDestino, 'General')}`
          : 'Predio General'
      }`,
      str(l.cuadrillaOperador),
      `${l.conformeProtocolo !== false ? 'CONFORME' : 'OBSERVADO'}${
        l.observaciones ? `\n${l.observaciones}` : ''
      }`,
    ]),
    emptyText: 'Sin registros de bioseguridad y desinfección.',
    accentRgb: [6, 78, 59],
    colWidthsMm: [23, 28, 38, 38, 30, 31],
  });
}

function buildTareasTemporadasSection(b: ReportBuilder, data: Partial<AppStateData>) {
  const tareas = data.tareasHuerto || [];
  const resumenes = data.resumenesTemporada || [];
  const usuarios = data.usuarios || [];

  b.addBanner('PLAN DE TAREAS AGRONÓMICAS DEL HUERTO', `${tareas.length} tareas`, [51, 65, 85]);
  b.addTable({
    head: ['Título de la Tarea', 'Categoría', 'Cuartel', 'Fecha Límite / Temp.', 'Prioridad / Estado', 'Responsable & Obs.'],
    body: tareas.map((t) => [
      t.titulo,
      t.categoria,
      str(t.parcelaNombre, 'Predio Completo'),
      `${t.fechaLimite}\n(${t.temporada})`,
      `${t.prioridad}\n${t.estado}`,
      `${str(t.responsable)}${t.observaciones ? `\n${t.observaciones}` : ''}`,
    ]),
    emptyText: 'Sin tareas agronómicas registradas.',
    accentRgb: [51, 65, 85],
    colWidthsMm: [42, 24, 28, 28, 28, 38],
  });

  if (resumenes.length > 0) {
    b.addBanner(
      'HISTORIAL COMPARATIVO DE TEMPORADAS (SIN PRECIOS)',
      `${resumenes.length} temporadas`,
      [51, 65, 85]
    );
    b.addTable({
      head: ['Temporada', 'Horas Frío / GDD', 'Agua (m³/ha)', '% Cuaja Prom.', 'Cosecha (Ton/ha)', 'Observaciones'],
      body: resumenes.map((r) => [
        r.temporada,
        `${num(r.horasFrioTotales, 0)} HF\n${num(r.gradosDiaTotales, 0)} °D`,
        `${num(r.aguaConsumidaM3Ha, 0)} m³/ha`,
        `${num(r.porcentajeCuajaPromedio, 1)}%`,
        `${num(r.cosechaTonHa, 1)} ton/ha`,
        str(r.observaciones),
      ]),
      emptyText: '',
      accentRgb: [51, 65, 85],
      colWidthsMm: [26, 32, 28, 26, 30, 46],
      colAligns: ['left', 'right', 'right', 'right', 'right', 'left'],
    });
  }

  b.addBanner('EQUIPO TÉCNICO & PERSONAL AUTORIZADO DEL PREDIO', `${usuarios.length} integrantes`, [51, 65, 85]);
  b.addTable({
    head: ['Nombre Completo & RUT', 'Cargo / Rol', 'Carnet Aplicador SAG', 'Teléfono', 'Correo Electrónico'],
    body: usuarios.map((u) => [
      `${u.nombre}\nRUT: ${u.rut}`,
      `${u.cargo}\n(${u.rol.replace(/_/g, ' ')})`,
      u.carnetSAGVigente
        ? `Vigente${u.numeroCarnetSAG ? ` · N° ${u.numeroCarnetSAG}` : ''}${
            u.fechaVencimientoCarnetSAG ? `\nVenc: ${u.fechaVencimientoCarnetSAG}` : ''
          }`
        : 'No aplica / No vigente',
      str(u.telefono),
      str(u.email),
    ]),
    emptyText: 'Sin personal registrado.',
    accentRgb: [51, 65, 85],
    colWidthsMm: [42, 36, 44, 28, 38],
  });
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

// ==================== EXPORTADORES DEDICADOS EN CARTA (PDF & WORD) ====================

export function exportPsaBioseguridadPDF(
  focos: FocoPsaRegistro[],
  logs: RegistroDesinfeccionHuerto[],
  parcelas: Parcela[] = [],
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const activos = focos.filter((f) => f.estado === 'activo').length;
  const conformes = logs.filter((l) => l.conformeProtocolo !== false).length;
  b.addKpiStrip(
    [
      { label: 'Cuarteles Evaluados', value: `${parcelas.length}` },
      { label: 'Focos Psa Totales', value: `${focos.length}`, sublabel: `${activos} activos` },
      { label: 'Desinfecciones', value: `${logs.length}`, sublabel: `${conformes} conformes` },
    ],
    [159, 18, 57]
  );
  buildPsaBioseguridadSection(b, focos, logs, parcelas);
  b.addSignatures([
    { role: 'Asesor Agrónomo / Sanidad', name: str(explotacion?.asesorAgronomo, 'Firma y Registro') },
    { role: 'Encargado Bioseguridad', name: 'Firma y Fecha' },
    { role: 'Representante Legal', name: str(explotacion?.representanteLegal, 'V°B° Predio') },
  ]);

  exportReportDocument(
    {
      title: 'REGISTRO OFICIAL DE VIGILANCIA PSA Y BIOSEGURIDAD',
      subtitle:
        'Control de Pseudomonas syringae pv. actinidiae (Psa) & Bitácora de Desinfección de Herramientas (Normativa SAG / GlobalGAP)',
      footerLabel: explotacion?.nombreFundo || 'Vigilancia Psa y Bioseguridad',
      extraMeta: `${focos.length} focos · ${logs.length} desinfecciones`,
      accentRgb: [159, 18, 57],
      explotacion,
      blocks: b.blocks,
    },
    `psa_bioseguridad_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportBodegaFitosanitariosPDF(
  items: InsumoInventario[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const bajoMin = items.filter((i) => {
    const minP = getStockMinimoEnUnidadPrincipal(i);
    return minP > 0 && i.stockActual <= minP;
  }).length;
  const conVencido = items.filter((i) =>
    ordenarLotesFefo(getLotesEfectivosInsumo(i), i.id).some((l) => l.vencido && l.stockActual > 0)
  ).length;
  const exentosOAut = items.filter(
    (i) => i.estadoAutorizacionKiwi === 'autorizado' || i.estadoAutorizacionKiwi === 'exento'
  ).length;

  b.addKpiStrip(
    [
      { label: 'Productos Registrados', value: `${items.length}` },
      { label: 'Aptos / Exentos Kiwi', value: `${exentosOAut}` },
      { label: 'Stock Bajo Mínimo', value: `${bajoMin}` },
      { label: 'Con Lote Vencido', value: `${conVencido}` },
    ],
    [6, 78, 59]
  );

  buildBodegaFitoSection(b, items);
  b.addSignatures([
    { role: 'Encargado de Bodega Fitosanitaria', name: 'Firma y Fecha' },
    { role: 'Asesor Agrónomo Responsable', name: str(explotacion?.asesorAgronomo, 'V°B° Técnico') },
  ]);

  exportReportDocument(
    {
      title: 'BODEGA DE FITOSANITARIOS & FERTILIZANTES',
      subtitle: filtroLabel
        ? `Inventario Bodega de Fitosanitarios y Fertilizantes · Filtro: ${filtroLabel}`
        : 'Inventario Completo de Bodega de Fitosanitarios, Fertilizantes y Bioseguridad (SAG / BPA)',
      footerLabel: explotacion?.nombreFundo || 'Bodega de Fitosanitarios',
      extraMeta: `Total: ${items.length} productos`,
      accentRgb: [6, 78, 59],
      explotacion,
      blocks: b.blocks,
    },
    `bodega_fitosanitarios_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportBodegaRiegoMaterialesPDF(
  items: InsumoInventario[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const bajoMin = items.filter((i) => {
    const minP = getStockMinimoEnUnidadPrincipal(i);
    return minP > 0 && i.stockActual <= minP;
  }).length;
  b.addKpiStrip(
    [
      { label: 'Artículos en Bodega', value: `${items.length}` },
      { label: 'Stock Bajo Mínimo', value: `${bajoMin}` },
    ],
    [30, 58, 138]
  );
  buildBodegaMaterialesSection(b, items);

  exportReportDocument(
    {
      title: 'BODEGA DE MATERIALES, RIEGO & HERRAMIENTAS',
      subtitle: filtroLabel
        ? `Inventario Bodega Materiales, Riego & Herramientas · Filtro: ${filtroLabel}`
        : 'Inventario Completo de Bodega de Riego, Materiales, Estructuras, EPP y Herramientas',
      footerLabel: explotacion?.nombreFundo || 'Bodega de Materiales y Riego',
      extraMeta: `Total: ${items.length} artículos`,
      accentRgb: [30, 58, 138],
      explotacion,
      blocks: b.blocks,
    },
    `bodega_riego_materiales_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportMaquinariaPDF(
  maquinarias: MaquinariaEquipo[],
  mantenciones: RegistroMantencionMaquinaria[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const operativas = maquinarias.filter((m) => m.estado === 'operativo').length;
  const sinPatente = maquinarias.filter((m) => m.sinPatente || m.patenteOSerie === 'Sin patente').length;

  b.addKpiStrip(
    [
      { label: 'Total Equipos', value: `${maquinarias.length}` },
      { label: 'Operativos', value: `${operativas}` },
      { label: 'Uso Interno (Sin Patente)', value: `${sinPatente}` },
      { label: 'Mantenciones', value: `${mantenciones.length}` },
    ],
    [146, 64, 14]
  );

  buildMaquinariaSection(b, maquinarias, mantenciones);

  const fotosMant: DocPhotoGalleryItem[] = mantenciones
    .filter((m) => Boolean(m.fotoEvidenciaDataUrl))
    .map((m) => ({
      fecha: m.fecha,
      titulo: `${m.maquinariaNombre} · ${m.tipoMantencion}`,
      detalle: `${
        m.sinHorometro ? 'Control por fecha' : `Horómetro: ${num(m.horometro, 0)} hrs`
      } · Taller: ${str(m.tallerOMecanico)}. ${str(m.repuestosUtilizados, '')}`,
      dataUrl: m.fotoEvidenciaDataUrl!,
    }));

  b.addPhotoGallery(
    'ANEXO FOTOGRÁFICO · MANTENCIONES DE MAQUINARIA',
    fotosMant,
    [180, 83, 9]
  );

  exportReportDocument(
    {
      title: 'PARQUE DE MAQUINARIAS & MANTENCIONES',
      subtitle: filtroLabel
        ? `Parque de Maquinarias y Bitácora Técnica · Filtro: ${filtroLabel}`
        : 'Inventario de Maquinarias, Horómetros / Calendario Anual y Bitácora de Mantenciones Técnicas',
      footerLabel: explotacion?.nombreFundo || 'Control de Maquinarias',
      extraMeta: `${maquinarias.length} equipos · ${mantenciones.length} mant.`,
      accentRgb: [146, 64, 14],
      explotacion,
      blocks: b.blocks,
    },
    `maquinarias_mantenciones_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportPozoPDF(
  registros: RegistroExtraccionPozo[],
  sectores: SectorRiego[],
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const totalM3 = registros.reduce((s, r) => s + (r.metrosCubicosExtraidos || 0), 0);
  b.addKpiStrip(
    [
      { label: 'Sectores Configurados', value: `${sectores.length}` },
      { label: 'Lecturas DGA', value: `${registros.length}` },
      { label: 'Extracción Acumulada', value: `${num(totalM3, 1)} m³` },
    ],
    [30, 64, 175]
  );
  buildPozoSection(b, registros, sectores);

  exportReportDocument(
    {
      title: 'CONTROL DE POZO PROFUNDO · FISCALIZACIÓN DGA',
      subtitle:
        'Sectores de Riego, Horómetros, Flujómetros (m³), Caudales (L/s) y Niveles Piezométricos',
      footerLabel: explotacion?.nombreFundo || 'Control Pozo DGA',
      extraMeta: `${registros.length} registros`,
      accentRgb: [30, 64, 175],
      explotacion,
      blocks: b.blocks,
    },
    `control_pozo_dga_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportRiegoPDF(
  turnos: TurnoRiego[],
  sectores: SectorRiego[],
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const totalVol = turnos.reduce((s, t) => s + (t.volumenM3 || 0), 0);
  const conFerti = turnos.filter((t) => t.conFertirriego).length;
  b.addKpiStrip(
    [
      { label: 'Turnos de Riego', value: `${turnos.length}` },
      { label: 'Volumen Total Aplicado', value: `${num(totalVol, 1)} m³` },
      { label: 'Con Fertirriego', value: `${conFerti}` },
    ],
    [14, 116, 144]
  );
  buildRiegoSection(b, turnos, sectores);

  exportReportDocument(
    {
      title: 'CONTROL DE TURNOS DE RIEGO & FERTIRRIEGO',
      subtitle:
        'Caudalímetro (Ini/Fin), Caudal (L/s), Lámina Bruta/Neta, Presiones y Fertirriego (Sol. Madre & Inyección)',
      footerLabel: explotacion?.nombreFundo || 'Control de Riego',
      extraMeta: `${turnos.length} turnos`,
      accentRgb: [14, 116, 144],
      explotacion,
      blocks: b.blocks,
    },
    `turnos_riego_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportEventualidadesPDF(
  eventualidades: EventualidadHuerto[],
  explotacion?: ExplotacionAgricola,
  anioLabel?: string,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  b.addBanner(
    'BITÁCORA ANUAL DE EVENTUALIDADES CLIMÁTICAS & HELADAS',
    `${eventualidades.length} eventos`,
    [8, 145, 178]
  );

  b.addTable({
    head: ['Fecha / Horario', 'Evento & Severidad', 'Parámetros', 'Cuarteles & Fenología', 'Mitigación Aplicada', 'Responsable & Obs.'],
    body: eventualidades.map((ev) => {
      const params: string[] = [];
      if (ev.tempMinimaC !== undefined) params.push(`T° Mín: ${num(ev.tempMinimaC, 1)}°C`);
      if (ev.tempMaximaC !== undefined) params.push(`T° Máx: ${num(ev.tempMaximaC, 1)}°C`);
      if (ev.precipitacionMm !== undefined) params.push(`Lluvia: ${num(ev.precipitacionMm, 1)} mm`);
      if (ev.vientoKmH !== undefined) params.push(`Viento: ${num(ev.vientoKmH, 1)} km/h`);

      return [
        `${ev.fecha} (${ev.anio})${
          ev.horaInicio ? `\n${ev.horaInicio}${ev.horaTermino ? ` - ${ev.horaTermino}` : ''}` : ''
        }${ev.duracionHoras ? ` · ${num(ev.duracionHoras, 1)}h` : ''}`,
        `${ev.tipo}\n${ev.severidad.toUpperCase()}${
          ev.danioEstimadoPct !== undefined ? ` (${num(ev.danioEstimadoPct, 0)}% daño)` : ''
        }`,
        params.length > 0 ? params.join('\n') : '—',
        `${ev.parcelasNombres?.length ? ev.parcelasNombres.join(', ') : 'Todo el predio'}${
          ev.estadoFenologico ? `\n${ev.estadoFenologico}` : ''
        }`,
        str(ev.medidaMitigacion),
        `${str(ev.registradoPor)}${ev.observaciones ? `\n${ev.observaciones}` : ''}`,
      ];
    }),
    emptyText: 'No hay eventualidades climáticas registradas.',
    accentRgb: [8, 145, 178],
    colWidthsMm: [28, 28, 30, 32, 38, 32],
  });

  const fotosEv: DocPhotoGalleryItem[] = eventualidades
    .filter((ev) => Boolean(ev.fotoEvidenciaDataUrl))
    .map((ev) => ({
      fecha: ev.fecha,
      titulo: `${ev.tipo} (${ev.severidad})`,
      detalle: `${ev.parcelasNombres?.length ? ev.parcelasNombres.join(', ') : 'Todo el predio'}${
        ev.danioEstimadoPct ? ` · Daño est.: ${ev.danioEstimadoPct}%` : ''
      }. ${str(ev.medidaMitigacion, '')}`,
      dataUrl: ev.fotoEvidenciaDataUrl!,
    }));

  b.addPhotoGallery(
    'ANEXO FOTOGRÁFICO · EVENTUALIDADES CLIMÁTICAS Y HELADAS',
    fotosEv,
    [8, 145, 178]
  );

  exportReportDocument(
    {
      title: 'BITÁCORA ANUAL DE EVENTUALIDADES CLIMÁTICAS & HELADAS',
      subtitle: anioLabel
        ? `Bitácora Anual de Heladas, Granizos y Eventos Climáticos · Filtro: ${anioLabel}`
        : 'Bitácora Anual de Heladas, Granizos, Vientos, Temporales y Medidas de Mitigación',
      footerLabel: explotacion?.nombreFundo || 'Eventualidades Climáticas',
      extraMeta: `${eventualidades.length} eventos`,
      accentRgb: [8, 145, 178],
      explotacion,
      blocks: b.blocks,
    },
    `eventualidades_heladas_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportControlHeladasPDF(
  controles: ControlHeladaRegistro[],
  config?: ConfigControlHeladas,
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  buildControlHeladasSection(b, controles, config);

  const fotosHelada: DocPhotoGalleryItem[] = controles
    .filter((c) => Boolean(c.fotoEvidenciaDataUrl))
    .map((c) => ({
      fecha: c.fecha,
      titulo: `${c.tipoHelada} · ${c.metodoControl}`,
      detalle: `T° Mín Aire: ${num(c.tempMinimaAireC, 1)}°C · Cuarteles: ${
        c.parcelasNombres?.join(', ') || 'Todo el predio'
      }. ${str(c.observaciones, '')}`,
      dataUrl: c.fotoEvidenciaDataUrl!,
    }));

  b.addPhotoGallery('ANEXO FOTOGRÁFICO · CONTROL DE HELADAS EN TERRENO', fotosHelada, [8, 145, 178]);

  exportReportDocument(
    {
      title: 'CONTROL ACTIVO DE HELADAS EN KIWI HAYWARD',
      subtitle: filtroLabel
        ? `Registro Operacional de Defensa Antiheladas, Umbrales Térmicos y Consumo · ${filtroLabel}`
        : 'Registro Operacional de Defensa Antiheladas, Umbrales Térmicos, Caudalímetros y Evaluación Post-Evento',
      footerLabel: explotacion?.nombreFundo || 'Control de Heladas',
      extraMeta: `${controles.length} turnos`,
      accentRgb: [14, 116, 144],
      explotacion,
      blocks: b.blocks,
    },
    `control_heladas_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportOrdenesTrabajoPDF(
  ordenes: OrdenTrabajoFitosanitaria[],
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const ordenesFito = ordenes.filter((o) => o.tipoOrden !== 'entrega_material_riego');
  const b = new ReportBuilder();
  const completadas = ordenesFito.filter((o) => o.estado === 'completada').length;
  b.addKpiStrip(
    [
      { label: 'Órdenes Fitosanitarias', value: `${ordenesFito.length}` },
      { label: 'Aplicadas', value: `${completadas}` },
      { label: 'Pendientes / Emitidas', value: `${ordenesFito.length - completadas}` },
    ],
    [88, 28, 135]
  );
  buildOrdenesSection(b, ordenesFito);

  exportReportDocument(
    {
      title: 'ÓRDENES DE TRABAJO Y RECETAS FITOSANITARIAS',
      subtitle:
        'Prescripciones Agronómicas, Mezclas Multiproducto, Carencias SAG, Ventana de Pulverización y Ejecución',
      footerLabel: explotacion?.nombreFundo || 'Órdenes Fitosanitarias',
      extraMeta: `${ordenesFito.length} órdenes`,
      accentRgb: [88, 28, 135],
      explotacion,
      blocks: b.blocks,
    },
    `ordenes_fitosanitarias_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportOrdenesMaterialesRiegoPDF(
  ordenes: OrdenTrabajoFitosanitaria[],
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const ordenesMat = ordenes.filter((o) => o.tipoOrden === 'entrega_material_riego');
  const b = new ReportBuilder();
  buildOrdenesMaterialesRiegoSection(b, ordenesMat);

  exportReportDocument(
    {
      title: 'ÓRDENES DE ENTREGA — BODEGA DE RIEGO Y MATERIALES',
      subtitle:
        'Vales de Retiro y Entrega de Materiales de Riego, Amarras, Alambres, Polines, Herramientas y EPP',
      footerLabel: explotacion?.nombreFundo || 'Entregas Bodega Riego',
      extraMeta: `${ordenesMat.length} entregas`,
      accentRgb: [30, 58, 138],
      explotacion,
      blocks: b.blocks,
    },
    `ordenes_entrega_riego_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportOrdenIndividualPDF(
  orden: OrdenTrabajoFitosanitaria,
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const predio = explotacion?.nombreFundo || 'Predio Agrícola';
  const rut = explotacion?.rut || 'Sin RUT';
  const destLabel = formatOrdenDestinosLabel(orden);
  const sectores = getOrdenSectoresTexto(orden);
  const sinMoj = esOrdenSinMojamiento(orden);
  const incluyeKiwi = ordenIncluyeKiwi(orden);

  const estadoTxt =
    orden.estado === 'completada'
      ? 'APLICADO EN TERRENO'
      : orden.estado === 'cancelada'
      ? 'CANCELADA'
      : 'PENDIENTE / EMITIDA PARA APLICACIÓN';

  const totalAguaL = sinMoj
    ? 0
    : orden.totalAguaAplicadaL ??
      Number((orden.superficieTotalHa * (orden.volumenCaldoLHa || 1000)).toFixed(0));
  const capEstanque =
    orden.capacidadEstanqueL && orden.capacidadEstanqueL > 0 ? orden.capacidadEstanqueL : 2000;
  const tipoEq = inferTipoEquipoAplicacion(
    orden.equipoAplicacion,
    capEstanque,
    orden.tipoEquipoAplicacion
  );
  const isBomba = tipoEq === 'bomba_espalda';
  const cargas = calcularCargasNebulizador(totalAguaL, capEstanque, tipoEq);
  const productosOrdenados = getOrdenProductosMezcla(orden);
  const capFmt = Number.isInteger(capEstanque) ? num(capEstanque, 0) : num(capEstanque, 1);

  const b = new ReportBuilder();

  if (sinMoj) {
    b.addKpiStrip(
      [
        {
          label: 'Destino(s)',
          value: orden.superficieTotalHa > 0 ? `${destLabel} (${num(orden.superficieTotalHa, 2)} ha)` : destLabel,
          sublabel: sectores,
        },
        {
          label: 'Sistema / Modalidad',
          value: orden.equipoAplicacion ? str(orden.equipoAplicacion) : 'Cantidad Directa',
          sublabel: 'Sin mojamiento',
        },
        {
          label: 'Insumos Bodega',
          value: `${productosOrdenados.length} prod.`,
          sublabel: 'Retiro total directo',
        },
        {
          label: 'Carencia / Reingreso',
          value: `${orden.carenciaDias}d / ${orden.tiempoReingresoHoras}h`,
          sublabel: 'LMR / REI SAG',
        },
      ],
      [88, 28, 135]
    );

    b.addBanner(
      'DETALLE DE PRODUCTOS Y CANTIDADES USADAS',
      `${productosOrdenados.length} producto(s)`,
      [88, 28, 135]
    );

    b.addTable({
      head: [
        'N°',
        'Producto, Formulación & Lote FEFO',
        'Ing. Activo / Reg. SAG',
        'Cantidad Usada',
        'Car. / REI',
      ],
      body: productosOrdenados.map((p, idx) => {
        const loteFefoTxt =
          p.lotesConsumidos && p.lotesConsumidos.length > 0
            ? `Lote FEFO: ${formatResumenLotesConsumidos(p.lotesConsumidos)}`
            : p.loteAsignado
            ? `Lote FEFO: ${p.loteAsignado}`
            : '';

        return [
          `${idx + 1}°`,
          [
            p.nombreInsumo,
            p.tipoFormulacion ? `[${p.tipoFormulacion}]` : '',
            p.instruccionTanque ? `Nota: ${p.instruccionTanque}` : '',
            loteFefoTxt,
          ]
            .filter(Boolean)
            .join('\n'),
          `${str(p.ingredienteActivoOComposicion, 'N/A')}\n${str(p.numeroRegistroSAG, 'SAG')}`,
          `${num(p.totalProductoRequerido, 3)} ${p.unidad}`,
          `${p.carenciaDias}d / ${p.tiempoReingresoHoras}h`,
        ];
      }),
      emptyText: 'Sin productos en la orden.',
      accentRgb: [88, 28, 135],
      colWidthsMm: [12, 68, 46, 36, 26],
      colAligns: ['center', 'left', 'left', 'right', 'center'],
    });
  } else {
    b.addKpiStrip(
      [
        { label: 'Superficie Total', value: `${num(orden.superficieTotalHa, 2)} ha`, sublabel: destLabel },
        { label: 'Mojamiento / Agua Total', value: `${num(totalAguaL, 0)} L`, sublabel: `${num(orden.volumenCaldoLHa || 1000, 0)} L/ha` },
        { label: isBomba ? 'Bomba de Espalda' : 'Estanque Nebulizador', value: `${capFmt} L`, sublabel: cargas.resumenTexto },
        { label: 'Carencia / Reingreso', value: `${orden.carenciaDias}d / ${orden.tiempoReingresoHoras}h`, sublabel: 'LMR / REI SAG' },
      ],
      [88, 28, 135]
    );

    b.addBanner(
      isBomba
        ? 'RECETA PASO A PASO · SECUENCIA DE INCORPORACIÓN EN BOMBA DE ESPALDA'
        : 'RECETA PASO A PASO · SECUENCIA DE INCORPORACIÓN EN ESTANQUE',
      `${productosOrdenados.length} producto(s)`,
      [88, 28, 135]
    );

    b.addTable({
      head: [
        'Paso',
        'Producto, Formulación & Lote FEFO',
        'Ing. Activo / Reg. SAG',
        'Dosis / Ha',
        `${isBomba ? 'Por 1 Bomba' : 'Por 1 Estanque'}\n(${capFmt} L)`,
        'Total Bodega',
        'Car. / REI',
      ],
      body: productosOrdenados.map((p, idx) => {
        const paso = `${p.ordenMezcla || idx + 1}°`;
        const dosisEst = calcularDosisPorCargaEstanque(
          p.totalProductoRequerido,
          totalAguaL,
          capEstanque,
          cargas.ultimoEstanqueL
        );
        const eqFull = formatDosisCargaConEquivalente(dosisEst.porEstanqueCompleto, p.unidad);
        const fullStr = `${num(dosisEst.porEstanqueCompleto, dosisEst.porEstanqueCompleto < 0.2 ? 4 : 3)} ${p.unidad}${
          eqFull ? ` (${eqFull})` : ''
        }`;
        const eqLast =
          dosisEst.porUltimoEstanque !== null
            ? formatDosisCargaConEquivalente(dosisEst.porUltimoEstanque, p.unidad)
            : null;
        const lastCapFmt = Number.isInteger(cargas.ultimoEstanqueL)
          ? num(cargas.ultimoEstanqueL, 0)
          : num(cargas.ultimoEstanqueL, 1);

        const estTxt =
          totalAguaL <= capEstanque
            ? `${fullStr}\n(${isBomba ? 'bombada única' : 'carga única'})`
            : dosisEst.porUltimoEstanque !== null
            ? `${fullStr}\n(últ. ${lastCapFmt}L: ${num(
                dosisEst.porUltimoEstanque,
                dosisEst.porUltimoEstanque < 0.2 ? 4 : 3
              )} ${p.unidad}${eqLast ? ` / ${eqLast}` : ''})`
            : fullStr;

        const loteFefoTxt =
          p.lotesConsumidos && p.lotesConsumidos.length > 0
            ? `Lote FEFO: ${formatResumenLotesConsumidos(p.lotesConsumidos)}`
            : p.loteAsignado
            ? `Lote FEFO: ${p.loteAsignado}`
            : '';

        return [
          paso,
          [
            p.nombreInsumo,
            p.tipoFormulacion ? `[${p.tipoFormulacion}]` : '',
            p.instruccionTanque ? `Nota: ${p.instruccionTanque}` : '',
            loteFefoTxt,
          ]
            .filter(Boolean)
            .join('\n'),
          `${str(p.ingredienteActivoOComposicion, 'N/A')}\n${str(p.numeroRegistroSAG, 'SAG')}`,
          p.soloCantidadTotal
            ? p.dosisPorHa > 0
              ? `Cant. fija\n(~${num(p.dosisPorHa, 3)} ${p.unidad}/ha)`
              : 'Cant. fija'
            : `${num(p.dosisPorHa, 3)} ${p.unidad}/ha`,
          estTxt,
          `${num(p.totalProductoRequerido, 3)} ${p.unidad}`,
          `${p.carenciaDias}d / ${p.tiempoReingresoHoras}h`,
        ];
      }),
      emptyText: 'Sin productos en la receta.',
      accentRgb: [88, 28, 135],
      colWidthsMm: [12, 54, 38, 21, 28, 21, 14],
      colAligns: ['center', 'left', 'left', 'right', 'right', 'right', 'center'],
    });
  }

  const eppTxt = orden.eppRequerido?.length
    ? orden.eppRequerido.join(' · ')
    : 'Traje impermeable, máscara doble filtro, guantes nitrilo, botas y antiparras';

  const instruccionLines: Array<{ label?: string; text: string }> = sinMoj
    ? [
        {
          text:
            tipoEq !== 'nebulizador'
              ? 'Orden emitida con sistema distinto al nebulizador (sin mojamiento especificado). Entregar y registrar exactamente las cantidades totales indicadas por producto.'
              : 'Orden emitida sin mojamiento especificado. Entregar y registrar exactamente las cantidades totales indicadas por producto.',
        },
        ...(orden.equipoAplicacion
          ? [{ label: 'Equipo / Método', text: orden.equipoAplicacion }]
          : []),
        { label: 'EPP Obligatorio', text: eppTxt },
      ]
    : [
        {
          text: isBomba
            ? '1) Llenar bomba de espalda al 50% con agua limpia. 2) Pre-diluir y medir con probeta/vaso graduado según Paso 1°, 2°, 3°... agitando entre cada producto. 3) Completar al 100% de capacidad y verificar boquilla.'
            : '1) Llenar estanque hasta 50% con agua limpia y encender agitador hidráulico. 2) Incorporar productos estrictamente según Paso 1°, 2°, 3°... 3) Completar al 100% de volumen y verificar boquillas.',
        },
        {
          label: 'Equipo de Aplicación',
          text: str(
            orden.equipoAplicacion,
            isBomba ? `Bomba de Espalda (${capFmt} L)` : 'Nebulizador / Turbo Pulverizador'
          ),
        },
        { label: 'EPP Obligatorio', text: eppTxt },
      ];

  if (orden.condicionesPulverizacion) {
    const c = orden.condicionesPulverizacion;
    instruccionLines.push({
      label: 'Ventana de Pulverización',
      text: `${c.temperaturaC ?? '—'}°C · HR ${c.humedadRelativa ?? '—'}% · Viento ${
        c.velocidadVientoKmH ?? '—'
      } km/h (${str(orden.ventanaPulverizacionEstado, 'Evaluada')})`,
    });
  }

  b.addCallout(
    sinMoj
      ? 'INSTRUCCIONES DE RETIRO EN BODEGA & SEGURIDAD'
      : isBomba
      ? 'INSTRUCCIONES DE CARGA EN BOMBA DE ESPALDA & SEGURIDAD SAG / LMR'
      : 'INSTRUCCIONES DE CARGA EN NEBULIZADOR & SEGURIDAD SAG / LMR',
    instruccionLines,
    'info'
  );

  if (orden.observacionesTecnicas) {
    b.addCallout('OBSERVACIONES TÉCNICAS', [{ text: orden.observacionesTecnicas }], 'warning');
  }

  b.addSignatures([
    { role: 'Agrónomo / Responsable Técnico', name: str(orden.ingenieroAgronomoNombre, 'Firma y Registro') },
    { role: 'Encargado Bodega (Entrega)', name: 'Firma / Fecha retiro' },
    { role: 'Aplicador Autorizado SAG', name: str(orden.aplicadorNombre, 'Nombre y Carnet SAG') },
  ]);

  exportReportDocument(
    {
      kicker: sinMoj
        ? orden.equipoAplicacion
          ? `ORDEN DE TRABAJO FITOSANITARIA · ${orden.equipoAplicacion.toUpperCase()} (SIN MOJAMIENTO)`
          : 'ORDEN DE TRABAJO FITOSANITARIA · SALIDA DE BODEGA (SIN MOJAMIENTO)'
        : 'ORDEN DE APLICACIÓN FITOSANITARIA · RECETA PARA NEBULIZADOR',
      title: `RECETA ${orden.codigoReceta}`,
      subtitle: `Estado: ${estadoTxt} · Emisión: ${orden.fechaEmision} · Programada: ${orden.fechaProgramada}`,
      footerLabel: `${predio} · Orden ${orden.codigoReceta}`,
      extraMeta: sinMoj
        ? `${productosOrdenados.length} producto(s) · ${destLabel}${orden.superficieTotalHa > 0 ? ` · ${num(orden.superficieTotalHa, 2)} ha` : ''}`
        : `${productosOrdenados.length} producto(s) · ${num(orden.superficieTotalHa, 2)} ha`,
      accentRgb: [88, 28, 135],
      explotacion,
      customHeaderRows: [
        { label: 'Predio / RUT', value: `${predio} (RUT ${rut})` },
        { label: 'Destino(s)', value: destLabel },
        { label: incluyeKiwi ? 'Cuarteles / Sector Destino' : 'Sector / Lugar Destino', value: sectores },
        { label: 'Objetivo Fitosanitario', value: str(orden.objetivoFitosanitario) },
        {
          label: 'Responsables',
          value: `Agrónomo: ${str(orden.ingenieroAgronomoNombre)} · Aplicador: ${str(
            orden.aplicadorNombre,
            'Por confirmar en terreno'
          )}${orden.fechaEjecucion ? ` (${orden.fechaEjecucion})` : ''}`,
        },
      ],
      blocks: b.blocks,
    },
    `orden_${sanitizeDocFileName(orden.codigoReceta)}_${sanitizeDocFileName(predio)}`,
    format
  );
}

export function exportPlanAnualAsesorPDF(
  tareas: TareaAgronomica[],
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const planes = [...tareas]
    .filter((t) => t.esPlanAsesor)
    .sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite));

  const b = new ReportBuilder();
  const completados = planes.filter((t) => t.estado === 'Completada').length;
  b.addKpiStrip(
    [
      { label: 'Tratamientos en Plan', value: `${planes.length}` },
      { label: 'Completados', value: `${completados}` },
      { label: 'Pendientes / En Curso', value: `${planes.length - completados}` },
    ],
    [6, 78, 59]
  );

  b.addBanner(
    'CALENDARIO ANUAL DE TRATAMIENTOS DEL ASESOR',
    `${planes.length} tratamientos`,
    [6, 78, 59]
  );

  b.addTable({
    head: [
      'Fechas (Orig. / Vig.)',
      'Desfase / Clima',
      'Tipo & Etapa',
      'Tratamiento & Productos',
      'Cuartel / Asesor',
      'Estado / Orden',
    ],
    body: planes.map((t) => {
      const orig = t.fechaOriginalAproximada || t.fechaLimite;
      let desfase = 'En fecha original';
      if (orig !== t.fechaLimite) {
        const diffMs =
          new Date(`${t.fechaLimite}T12:00:00`).getTime() -
          new Date(`${orig}T12:00:00`).getTime();
        const diffDays = Math.round(diffMs / 86400000);
        const sign = diffDays > 0 ? `+${diffDays}` : `${diffDays}`;
        desfase = `${sign} días${t.motivoReprogramacion ? `\n${t.motivoReprogramacion}` : ''}`;
      } else if (t.motivoReprogramacion) {
        desfase = t.motivoReprogramacion;
      }

      return [
        `Orig: ${orig}\nVig: ${t.fechaLimite}`,
        desfase,
        `${str(t.tratamientoTipo, t.categoria)}\n${str(t.etapaFenologicaObjetivo, '—')}`,
        `${t.titulo}\nProd: ${str(t.productosSugeridos, '—')}${
          t.dosisSugerencia ? `\nDosis: ${t.dosisSugerencia}` : ''
        }`,
        `${str(t.parcelaNombre, 'Todo el Predio')}\nAsesor: ${str(t.asesorNombre, t.responsable)}`,
        `${t.omitido ? 'Omitido' : t.estado}${t.ordenCodigoRef ? `\nOrden: ${t.ordenCodigoRef}` : ''}`,
      ];
    }),
    emptyText: 'No hay tratamientos cargados en el Plan Anual del Asesor.',
    accentRgb: [6, 78, 59],
    colWidthsMm: [26, 28, 28, 50, 32, 24],
  });

  exportReportDocument(
    {
      title: 'PLAN ANUAL DE TRATAMIENTOS DEL ASESOR',
      subtitle:
        'Calendario Tentativo del Asesor, Reprogramaciones por Clima y Trazabilidad de Ejecución',
      footerLabel: explotacion?.nombreFundo || 'Plan Anual Asesor',
      extraMeta: `${planes.length} tratamientos`,
      accentRgb: [6, 78, 59],
      explotacion,
      blocks: b.blocks,
    },
    `plan_anual_asesor_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportMonitoreosPDF(
  monitoreos: RegistroLabor[],
  explotacion?: ExplotacionAgricola,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  b.addBanner(
    'INSPECCIONES SANITARIAS EN TERRENO',
    `${monitoreos.length} inspecciones`,
    [159, 18, 57]
  );

  b.addTable({
    head: ['Fecha / Hora', 'Cuartel / Hilera', 'Plaga / Enfermedad Objetivo', 'Detalle de Inspección', 'Inspector & Foto'],
    body: monitoreos.map((m) => {
      const fotosCount = collectLaborFotos(m).length;
      return [
        `${m.fecha}${m.hora ? `\n${m.hora}` : ''}`,
        m.hileraSector ? `${m.parcelaNombre}\n(${m.hileraSector})` : m.parcelaNombre,
        str(m.objetivoPlagaEnfermedad, 'Monitoreo General'),
        m.descripcion,
        `${m.registradoPor}\n${fotosCount > 0 ? `${fotosCount} foto(s) en Anexo` : 'Sin foto'}`,
      ];
    }),
    emptyText: 'No hay inspecciones sanitarias registradas.',
    accentRgb: [159, 18, 57],
    colWidthsMm: [24, 34, 40, 56, 34],
  });

  const fotosMon: DocPhotoGalleryItem[] = monitoreos.flatMap((m) => {
    const fotos = collectLaborFotos(m);
    return fotos.map((dataUrl, idx) => ({
      fecha: `${m.fecha}${m.hora ? ` ${m.hora}` : ''}`,
      titulo: `${m.parcelaNombre}${m.hileraSector ? ` (${m.hileraSector})` : ''} · ${str(
        m.objetivoPlagaEnfermedad,
        'Monitoreo'
      )}${fotos.length > 1 ? ` · Foto ${idx + 1}/${fotos.length}` : ''}`,
      detalle: m.descripcion,
      dataUrl,
    }));
  });

  b.addPhotoGallery(
    'ANEXO FOTOGRÁFICO · INSPECCIONES SANITARIAS DE TERRENO',
    fotosMon,
    [159, 18, 57]
  );

  exportReportDocument(
    {
      title: 'MONITOREO SANITARIO DE PLAGAS, PSA Y BOTRYTIS',
      subtitle:
        'Inspecciones en Cuarteles, Niveles de Severidad y Evidencia Fotográfica Georreferenciada (SAG / GlobalGAP)',
      footerLabel: explotacion?.nombreFundo || 'Monitoreo Sanitario',
      extraMeta: `${monitoreos.length} inspecciones`,
      accentRgb: [159, 18, 57],
      explotacion,
      blocks: b.blocks,
    },
    `monitoreo_plagas_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportLaboresPDF(
  labores: RegistroLabor[],
  explotacion?: ExplotacionAgricola,
  filtroLabel?: string,
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const fitoCount = labores.filter((l) => l.tipoLabor === 'fitosanitario').length;
  const fertCount = labores.filter((l) => l.tipoLabor === 'fertilizacion').length;
  b.addKpiStrip(
    [
      { label: 'Total Labores', value: `${labores.length}` },
      { label: 'Aplic. Fitosanitarias', value: `${fitoCount}` },
      { label: 'Fertilizaciones', value: `${fertCount}` },
    ],
    [6, 78, 59]
  );

  buildLaboresSection(b, labores);

  const fotosLab: DocPhotoGalleryItem[] = labores.flatMap((l) => {
    const fotos = collectLaborFotos(l);
    return fotos.map((dataUrl, idx) => ({
      fecha: l.fecha,
      titulo: `${l.tipoLabor.toUpperCase()} · ${l.parcelaNombre}${
        l.hileraSector ? ` (${l.hileraSector})` : ''
      }${fotos.length > 1 ? ` · Foto ${idx + 1}/${fotos.length}` : ''}`,
      detalle: l.descripcion,
      dataUrl,
    }));
  });

  b.addPhotoGallery('ANEXO FOTOGRÁFICO · LABORES Y MONITOREOS DE CAMPO', fotosLab, [6, 78, 59]);
  b.addSignatures([
    { role: 'Asesor Agrónomo Responsable', name: str(explotacion?.asesorAgronomo, 'Firma y Registro') },
    { role: 'Administrador / Jefe de Campo', name: 'V°B° y Fecha' },
  ]);

  exportReportDocument(
    {
      title: 'CUADERNO HISTÓRICO DE LABORES DE CAMPO',
      subtitle: filtroLabel
        ? `Cuaderno Histórico de Labores de Campo · Filtro: ${filtroLabel}`
        : 'Cuaderno Oficial de Aplicaciones Fitosanitarias, Riegos, Podas, Monitoreos y Cosechas',
      footerLabel: explotacion?.nombreFundo || 'Cuaderno de Labores',
      extraMeta: `${labores.length} labores`,
      accentRgb: [6, 78, 59],
      explotacion,
      blocks: b.blocks,
    },
    `cuaderno_labores_${sanitizeDocFileName(explotacion?.nombreFundo || 'huerto')}`,
    format
  );
}

export function exportAuditoriaBpaPDF(
  data: {
    planillaBpa?: AppStateData['planillaBpa'];
    analisisLaboratorio?: AppStateData['analisisLaboratorio'];
    registrosEnvases?: AppStateData['registrosEnvases'];
    calibracionesEquipo?: AppStateData['calibracionesEquipo'];
    explotacion?: ExplotacionAgricola;
    fundoNombre?: string;
    activeUserName?: string;
  },
  format: DocExportFormat = 'pdf'
): void {
  const b = new ReportBuilder();
  const items = data.planillaBpa?.items || [];
  const cumple = items.filter((i) => i.estado === 'cumple').length;
  const noCumple = items.filter((i) => i.estado === 'no_cumple').length;
  const pendientes = items.filter((i) => i.estado === 'pendiente').length;
  const evaluados = cumple + noCumple;
  const pct = evaluados > 0 ? Math.round((cumple / evaluados) * 100) : 0;

  b.addKpiStrip(
    [
      { label: 'Cumplimiento BPA', value: `${pct}%` },
      { label: 'Cumple / No Cumple', value: `${cumple} / ${noCumple}` },
      { label: 'Pendientes', value: `${pendientes}` },
      {
        label: 'Lab. / Envases / Calibr.',
        value: `${data.analisisLaboratorio?.length || 0} / ${data.registrosEnvases?.length || 0} / ${data.calibracionesEquipo?.length || 0}`,
      },
    ],
    [6, 78, 59]
  );

  buildLaboratorioBpaSection(b, {
    analisisLaboratorio: data.analisisLaboratorio || [],
    registrosEnvases: data.registrosEnvases || [],
    calibracionesEquipo: data.calibracionesEquipo || [],
    planillaBpa: data.planillaBpa,
  });

  const fotosBpa: DocPhotoGalleryItem[] = [
    ...(data.calibracionesEquipo || [])
      .filter((c) => Boolean(c.fotoEvidenciaDataUrl))
      .map((c) => ({
        fecha: c.fechaCalibracion,
        titulo: `[Calibración] ${c.equipoNombre}`,
        detalle: `${c.resultado} · Desv. ${c.desviacionPct}%`,
        dataUrl: c.fotoEvidenciaDataUrl as string,
      })),
    ...items
      .filter((i) => Boolean(i.evidenciaFotoDataUrl))
      .map((i) => ({
        fecha: i.fechaVerificacion || data.planillaBpa?.fechaUltimaRevision || '',
        titulo: `[BPA ${i.codigo}] ${i.seccion}`,
        detalle: i.requisito,
        dataUrl: i.evidenciaFotoDataUrl as string,
      })),
  ];

  b.addPhotoGallery('EVIDENCIA FOTOGRÁFICA DE AUDITORÍA Y CALIBRACIONES', fotosBpa, [6, 78, 59]);
  b.addSignatures([
    {
      role: 'Auditor / Responsable Calidad',
      name: str(data.planillaBpa?.auditorResponsable || data.activeUserName, 'Firma y Fecha'),
    },
    {
      role: 'Administrador del Predio',
      name: str(data.explotacion?.representanteLegal || data.fundoNombre, 'V°B° y Timbre'),
    },
  ]);

  const predioNombre = data.explotacion?.nombreFundo || data.fundoNombre || 'Huerto';
  exportReportDocument(
    {
      title: 'INFORME DE CUMPLIMIENTO & AUDITORÍA BPA / GLOBALGAP',
      subtitle: `Planilla ${data.planillaBpa?.tipoAuditoria || 'SAG / GlobalGAP'} · Temporada ${
        data.planillaBpa?.temporada || 'Actual'
      }`,
      footerLabel: predioNombre,
      extraMeta: `${items.length} puntos BPA · ${pct}% cumplimiento`,
      accentRgb: [6, 78, 59],
      explotacion: data.explotacion,
      blocks: b.blocks,
    },
    `auditoria_bpa_${sanitizeDocFileName(predioNombre)}`,
    format
  );
}

// ==================== EXPORTADOR MAESTRO INTEGRAL DEL HUERTO ====================

export function exportLibroCompletoPDF(
  data: Partial<AppStateData>,
  selectedSections?: PdfSectionKey[],
  sectoresRiego: SectorRiego[] = [],
  format: DocExportFormat = 'pdf'
): void {
  const sectionsToInclude =
    selectedSections && selectedSections.length > 0
      ? selectedSections
      : PDF_SECTIONS_META.map((s) => s.key);

  const b = new ReportBuilder();
  const inventario = data.inventario || [];

  b.addKpiStrip(
    [
      { label: 'Módulos Incluidos', value: `${sectionsToInclude.length} / ${PDF_SECTIONS_META.length}` },
      { label: 'Cuarteles Productivos', value: `${data.parcelas?.length || 0}` },
      { label: 'Labores Registradas', value: `${data.labores?.length || 0}` },
      {
        label: 'Temporada Agrícola',
        value: str(
          data.planillaBpa?.temporada || data.resumenesTemporada?.[0]?.temporada || 'Actual'
        ),
      },
    ],
    [6, 78, 59]
  );

  b.addBanner(
    'RESUMEN EJECUTIVO DE MÓDULOS EXPORTADOS',
    `${sectionsToInclude.length} secciones`,
    [6, 78, 59]
  );

  b.addTable({
    head: ['#', 'Módulo / Registro', 'Contenido Incluido', 'Cantidad'],
    body: PDF_SECTIONS_META.filter((m) => sectionsToInclude.includes(m.key)).map((m, idx) => [
      `${idx + 1}`,
      m.label,
      m.description,
      `${m.countResolver(data, sectoresRiego)} reg.`,
    ]),
    emptyText: 'No se seleccionaron módulos.',
    accentRgb: [6, 78, 59],
    colWidthsMm: [10, 56, 98, 24],
    colAligns: ['center', 'left', 'left', 'right'],
  });

  for (const section of sectionsToInclude) {
    switch (section) {
      case 'bodega_fito':
        buildBodegaFitoSection(b, inventario.filter(esItemFitosanitario));
        break;
      case 'bodega_riego':
        buildBodegaMaterialesSection(b, inventario.filter(esItemMaterialRiego));
        break;
      case 'maquinaria':
        buildMaquinariaSection(b, data.maquinarias || [], data.registrosMantencion || []);
        break;
      case 'cuarteles':
        buildCuartelesSection(b, data);
        break;
      case 'pozo':
        buildPozoSection(b, data.registrosPozo || [], sectoresRiego);
        break;
      case 'riego':
        buildRiegoSection(b, data.turnosRiego || [], sectoresRiego);
        break;
      case 'ordenes':
        buildOrdenesSection(b, data.ordenesTrabajo || []);
        break;
      case 'labores':
        buildLaboresSection(b, data.labores || []);
        break;
      case 'clima_frio':
        buildClimaFrioSection(b, data);
        break;
      case 'control_heladas':
        buildControlHeladasSection(b, data.controlesHelada || [], data.configControlHeladas);
        break;
      case 'fenologia':
        buildFenologiaSection(b, data);
        break;
      case 'reproductivo':
        buildReproductivoSection(b, data);
        break;
      case 'cosecha':
        buildCosechaSection(b, data);
        break;
      case 'sanidad_psa':
        buildPsaBioseguridadSection(
          b,
          data.planillaBpa?.focosPsa || [],
          data.planillaBpa?.bioseguridadLogs || [],
          data.parcelas || []
        );
        break;
      case 'laboratorio_bpa':
        buildLaboratorioBpaSection(b, data);
        break;
      case 'tareas_temporadas':
        buildTareasTemporadasSection(b, data);
        break;
    }
  }

  const fotosConsolidadas: DocPhotoGalleryItem[] = [];
  if (sectionsToInclude.includes('labores')) {
    (data.labores || []).forEach((l) => {
      const fotos = collectLaborFotos(l);
      fotos.forEach((dataUrl, idx) => {
        fotosConsolidadas.push({
          fecha: l.fecha,
          titulo: `[Labor ${l.tipoLabor}] ${l.parcelaNombre}${
            l.hileraSector ? ` (${l.hileraSector})` : ''
          }${fotos.length > 1 ? ` · Foto ${idx + 1}/${fotos.length}` : ''}`,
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
          detalle: `${ev.parcelasNombres?.join(', ') || 'Todo el predio'}. ${str(
            ev.medidaMitigacion,
            ''
          )}`,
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

  b.addPhotoGallery(
    'ANEXO CONSOLIDADO DE EVIDENCIA FOTOGRÁFICA EN TERRENO',
    fotosConsolidadas,
    [6, 78, 59]
  );

  b.addSignatures([
    {
      role: 'Ingeniero Agrónomo Asesor',
      name: str(data.explotacion?.asesorAgronomo, 'Firma y Registro'),
    },
    {
      role: 'Representante Legal del Predio',
      name: str(data.explotacion?.representanteLegal, 'Firma y Timbre'),
    },
  ]);

  const today = new Date().toISOString().split('T')[0];
  exportReportDocument(
    {
      title: 'REPORTE INTEGRAL DE TRAZABILIDAD DEL HUERTO',
      subtitle:
        'Exportación Completa de Bodegas, Maquinaria, Riego, Campo, Fenología, Cosecha, Laboratorio y Auditoría BPA',
      footerLabel: data.explotacion?.nombreFundo || 'Reporte Integral del Huerto',
      extraMeta: `${sectionsToInclude.length} módulos incluidos`,
      accentRgb: [6, 78, 59],
      explotacion: data.explotacion,
      blocks: b.blocks,
    },
    `reporte_completo_${sanitizeDocFileName(data.explotacion?.nombreFundo || 'huerto')}_${today}`,
    format
  );
}
