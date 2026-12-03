/**
 * Utilidades de precisión decimal para productos fitosanitarios, dosis y stocks.
 * Soporta entrada con coma (",") o punto (".") y preserva 4+ decimales sin errores
 * de punto flotante (ej. 2.98, 2.985, 0.0025).
 */

export const DEFAULT_AGRO_DECIMALS = 4;

export function roundAgroDecimal(value: number, maxDecimals = DEFAULT_AGRO_DECIMALS): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizeDecimalInputText(raw: string): string {
  return raw.replace(/,/g, '.').trim();
}

export function parseAgroDecimal(raw: string | number | null | undefined, integer = false): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return integer ? Math.trunc(raw) : raw;
  }
  const normalized = normalizeDecimalInputText(raw);
  if (!normalized || normalized === '-' || normalized === '.' || normalized === '-.') {
    return null;
  }
  const parsed = integer ? parseInt(normalized, 10) : Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return integer ? Math.trunc(parsed) : parsed;
}

export function formatAgroDecimal(value: number | '' | null | undefined, maxDecimals = DEFAULT_AGRO_DECIMALS): string {
  if (value === '' || value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '';
  }
  const rounded = roundAgroDecimal(Number(value), maxDecimals);
  return String(rounded);
}
