import { ExplotacionAgricola } from '../types/campo';

export type DocExportFormat = 'pdf' | 'word';

export interface DocKpiItem {
  label: string;
  value: string;
  sublabel?: string;
}

export interface DocBannerBlock {
  kind: 'banner';
  title: string;
  countText: string;
  accentRgb: [number, number, number];
}

export interface DocKpiBlock {
  kind: 'kpi';
  items: DocKpiItem[];
  accentRgb?: [number, number, number];
}

export interface DocTableBlock {
  kind: 'table';
  head: string[];
  body: (string | number)[][];
  emptyText: string;
  accentRgb: [number, number, number];
  colWidthsMm?: number[];
  colAligns?: Array<'left' | 'center' | 'right'>;
}

export interface DocCalloutBlock {
  kind: 'callout';
  title: string;
  lines: Array<{ label?: string; text: string }>;
  tone: 'neutral' | 'info' | 'warning';
}

export interface DocPhotoGalleryItem {
  fecha: string;
  titulo: string;
  detalle: string;
  dataUrl: string;
}

export interface DocPhotoGalleryBlock {
  kind: 'photos';
  title: string;
  items: DocPhotoGalleryItem[];
  accentRgb: [number, number, number];
}

export interface DocSignatureBlock {
  kind: 'signatures';
  items: Array<{ role: string; name: string }>;
}

export type DocBlock =
  | DocBannerBlock
  | DocKpiBlock
  | DocTableBlock
  | DocCalloutBlock
  | DocPhotoGalleryBlock
  | DocSignatureBlock;

export interface DocReportModel {
  kicker?: string;
  title: string;
  subtitle: string;
  footerLabel: string;
  extraMeta?: string;
  accentRgb?: [number, number, number];
  explotacion?: ExplotacionAgricola;
  customHeaderRows?: Array<{ label: string; value: string }>;
  blocks: DocBlock[];
}

export class ReportBuilder {
  public readonly blocks: DocBlock[] = [];

  addBanner(
    title: string,
    countText: string,
    accentRgb: [number, number, number] = [6, 78, 59]
  ): void {
    this.blocks.push({ kind: 'banner', title, countText, accentRgb });
  }

  addKpiStrip(
    items: DocKpiItem[],
    accentRgb: [number, number, number] = [6, 78, 59]
  ): void {
    if (items.length === 0) return;
    this.blocks.push({ kind: 'kpi', items, accentRgb });
  }

  addTable(options: Omit<DocTableBlock, 'kind'>): void {
    this.blocks.push({ kind: 'table', ...options });
  }

  addCallout(
    title: string,
    lines: Array<{ label?: string; text: string }>,
    tone: 'neutral' | 'info' | 'warning' = 'neutral'
  ): void {
    this.blocks.push({ kind: 'callout', title, lines, tone });
  }

  addPhotoGallery(
    title: string,
    items: DocPhotoGalleryItem[],
    accentRgb: [number, number, number] = [6, 78, 59]
  ): void {
    const valid = items.filter((item) => item.dataUrl && item.dataUrl.startsWith('data:image/'));
    if (valid.length === 0) return;
    this.blocks.push({ kind: 'photos', title, items: valid, accentRgb });
  }

  addSignatures(items: Array<{ role: string; name: string }>): void {
    if (items.length === 0) return;
    this.blocks.push({ kind: 'signatures', items });
  }
}

export function sanitizeDocFileName(raw: string): string {
  return (raw || 'huerto')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
