import React from 'react';
import { Download, FileText } from 'lucide-react';
import type { DocExportFormat } from '../utils/pdfExport';

interface ExportDocButtonsProps {
  onExport: (format: DocExportFormat) => void;
  count?: number;
  compact?: boolean;
  accentClassName?: string;
}

export const ExportDocButtons: React.FC<ExportDocButtonsProps> = ({
  onExport,
  count,
  compact = false,
  accentClassName = 'text-emerald-800 dark:text-emerald-300',
}) => {
  const padClass = compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs';

  return (
    <div className="inline-flex items-center rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 overflow-hidden shadow-2xs shrink-0">
      <button
        type="button"
        onClick={() => onExport('pdf')}
        title="Descargar documento PDF en tamaño Carta listo para imprimir"
        className={`${padClass} font-bold text-stone-800 dark:text-stone-100 hover:bg-stone-200 dark:hover:bg-stone-700 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0`}
      >
        <Download className={`w-3.5 h-3.5 ${accentClassName}`} />
        <span>PDF Carta{typeof count === 'number' ? ` (${count})` : ''}</span>
      </button>
      <div className="w-px self-stretch bg-stone-300 dark:bg-stone-700" aria-hidden="true" />
      <button
        type="button"
        onClick={() => onExport('word')}
        title="Descargar documento editable en Word (.doc) tamaño Carta listo para imprimir"
        className={`${padClass} font-bold text-blue-900 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950/60 flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0`}
      >
        <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
        <span>Word</span>
      </button>
    </div>
  );
};
