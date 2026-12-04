import type { ClimaCondiciones } from '../types/campo';

export interface EstacionKcPreset {
  id: string;
  estacion: string;
  etiqueta: string;
  meses: string;
  kc: number;
  descripcion: string;
}

/**
 * Coeficientes de cultivo (Kc) recomendados para Kiwi Hayward (Actinidia deliciosa)
 * bajo parrón español en zona centro-sur de Chile (FAO-56 / INIA).
 * Varia según la estación y cobertura foliar del huerto.
 */
export const ESTACIONES_KC_KIWI: EstacionKcPreset[] = [
  {
    id: 'invierno_receso',
    estacion: 'Invierno',
    etiqueta: 'Invierno · Receso Invernal',
    meses: 'Jun – Ago',
    kc: 0.25,
    descripcion: 'Plantas sin hojas en latencia invernal; solo evaporación base de suelo.',
  },
  {
    id: 'primavera_brotacion',
    estacion: 'Primavera Temprana',
    etiqueta: 'Primavera · Brotación y Brotes Tiernos',
    meses: 'Sep – Oct',
    kc: 0.50,
    descripcion: 'Inicio de brotación y expansión temprana de hojas.',
  },
  {
    id: 'primavera_floracion',
    estacion: 'Primavera Tardía',
    etiqueta: 'Primavera · Floración y Cuaja',
    meses: 'Nov',
    kc: 0.85,
    descripcion: 'Cierre acelerado del parrón, floración y división celular inicial.',
  },
  {
    id: 'verano_pleno',
    estacion: 'Verano',
    etiqueta: 'Verano · Plena Canopia / Crecimiento Fruto',
    meses: 'Dic – Feb',
    kc: 1.20,
    descripcion: 'Parrón cerrado a máxima cobertura y demanda máxima de verano (~1,20).',
  },
  {
    id: 'otono_cosecha',
    estacion: 'Otoño Temprano',
    etiqueta: 'Otoño · Madurez, Cosecha y Postcosecha',
    meses: 'Mar – Abr',
    kc: 0.90,
    descripcion: 'Acumulación final de sólidos solubles, cosecha y mantención foliar.',
  },
  {
    id: 'otono_senescencia',
    estacion: 'Otoño Tardío',
    etiqueta: 'Otoño · Senescencia y Caída de Hoja',
    meses: 'May',
    kc: 0.45,
    descripcion: 'Reducción gradual de transpiración previo a entrada en receso.',
  },
];

/**
 * Determina el Kc estacional sugerido para Chile (hemisferio sur) según el mes calendario.
 */
export function getDefaultSeasonalKc(date: Date = new Date()): EstacionKcPreset {
  const month = date.getMonth() + 1; // 1..12
  if (month === 12 || month === 1 || month === 2) {
    return ESTACIONES_KC_KIWI.find((e) => e.id === 'verano_pleno')!;
  }
  if (month === 3 || month === 4) {
    return ESTACIONES_KC_KIWI.find((e) => e.id === 'otono_cosecha')!;
  }
  if (month === 5) {
    return ESTACIONES_KC_KIWI.find((e) => e.id === 'otono_senescencia')!;
  }
  if (month >= 6 && month <= 8) {
    return ESTACIONES_KC_KIWI.find((e) => e.id === 'invierno_receso')!;
  }
  if (month === 9 || month === 10) {
    return ESTACIONES_KC_KIWI.find((e) => e.id === 'primavera_brotacion')!;
  }
  return ESTACIONES_KC_KIWI.find((e) => e.id === 'primavera_floracion')!;
}

/**
 * Resuelve el Kc activo del huerto: usa el configurado en Clima si existe,
 * o bien el coeficiente estacional sugerido para la época actual.
 */
export function resolveClimaKc(
  clima?: Pick<ClimaCondiciones, 'kcCultivo' | 'kcEstacionLabel'>
): {
  kc: number;
  label: string;
  presetId: string;
  esPersonalizado: boolean;
} {
  const seasonalDefault = getDefaultSeasonalKc();
  const rawKc = clima?.kcCultivo;
  if (typeof rawKc === 'number' && Number.isFinite(rawKc) && rawKc > 0 && rawKc <= 2.5) {
    const rounded = Number(rawKc.toFixed(2));
    const matchedPreset = ESTACIONES_KC_KIWI.find((p) => Math.abs(p.kc - rounded) < 0.005);
    return {
      kc: rounded,
      label:
        clima?.kcEstacionLabel?.trim() ||
        matchedPreset?.etiqueta ||
        `Kc Personalizado (${rounded.toFixed(2)})`,
      presetId: matchedPreset?.id || 'custom',
      esPersonalizado: !matchedPreset,
    };
  }
  return {
    kc: seasonalDefault.kc,
    label: seasonalDefault.etiqueta,
    presetId: seasonalDefault.id,
    esPersonalizado: false,
  };
}

/**
 * Calcula la Evapotranspiración del Cultivo (ETc = ETo × Kc) en mm/día.
 */
export function calcularETc(etoMmDia: number, kc: number): number {
  const safeEto = Number.isFinite(etoMmDia) && etoMmDia > 0 ? etoMmDia : 0;
  const safeKc = Number.isFinite(kc) && kc > 0 ? kc : 0;
  return Number((safeEto * safeKc).toFixed(2));
}
