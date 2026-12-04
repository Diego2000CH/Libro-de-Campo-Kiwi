import type { ClimaCondiciones } from '../types/campo';

export interface EstacionKcPreset {
  id: string;
  month: number; // 1..12
  mesNombre: string;
  estacion: string;
  etiqueta: string;
  meses: string;
  kc: number;
  descripcion: string;
}

/**
 * Curva mensual oficial de Coeficientes de Cultivo (Kc) para Kiwi del huerto:
 * Ene: 1,4 | Feb: 1,4 | Mar: 1,1 | Abr: 1,0 | May: 0,6 | Jun: 0,4
 * Jul: 0,4 | Ago: 0,5 | Sep: 0,5 | Oct: 0,6 | Nov: 1,1 | Dic: 1,2
 */
export const ESTACIONES_KC_KIWI: EstacionKcPreset[] = [
  {
    id: 'mes_01_enero',
    month: 1,
    mesNombre: 'Enero',
    estacion: 'Enero · Pleno Verano',
    etiqueta: 'Enero · Pleno Verano / Máxima Demanda',
    meses: 'Ene',
    kc: 1.4,
    descripcion: 'Máxima demanda hídrica de verano y expansión de fruto.',
  },
  {
    id: 'mes_02_febrero',
    month: 2,
    mesNombre: 'Febrero',
    estacion: 'Febrero · Llenado Máximo',
    etiqueta: 'Febrero · Llenado de Fruto / Verano',
    meses: 'Feb',
    kc: 1.4,
    descripcion: 'Parrón a plena cobertura y demanda máxima sostenida.',
  },
  {
    id: 'mes_03_marzo',
    month: 3,
    mesNombre: 'Marzo',
    estacion: 'Marzo · Madurez / Cosecha',
    etiqueta: 'Marzo · Madurez y Pre-cosecha',
    meses: 'Mar',
    kc: 1.1,
    descripcion: 'Acumulación de materia seca y descenso moderado de demanda.',
  },
  {
    id: 'mes_04_abril',
    month: 4,
    mesNombre: 'Abril',
    estacion: 'Abril · Cosecha / Otoño',
    etiqueta: 'Abril · Cosecha y Postcosecha Temprana',
    meses: 'Abr',
    kc: 1.0,
    descripcion: 'Cosecha y mantención foliar otoñal.',
  },
  {
    id: 'mes_05_mayo',
    month: 5,
    mesNombre: 'Mayo',
    estacion: 'Mayo · Senescencia',
    etiqueta: 'Mayo · Senescencia y Caída de Hoja',
    meses: 'May',
    kc: 0.6,
    descripcion: 'Descenso marcado de transpiración previo al receso.',
  },
  {
    id: 'mes_06_junio',
    month: 6,
    mesNombre: 'Junio',
    estacion: 'Junio · Invierno',
    etiqueta: 'Junio · Receso Invernal',
    meses: 'Jun',
    kc: 0.4,
    descripcion: 'Latencia invernal con follaje mínimo o nulo.',
  },
  {
    id: 'mes_07_julio',
    month: 7,
    mesNombre: 'Julio',
    estacion: 'Julio · Invierno',
    etiqueta: 'Julio · Receso Invernal',
    meses: 'Jul',
    kc: 0.4,
    descripcion: 'Latencia invernal; reposición hídrica base de suelo.',
  },
  {
    id: 'mes_08_agosto',
    month: 8,
    mesNombre: 'Agosto',
    estacion: 'Agosto · Fin Invierno',
    etiqueta: 'Agosto · Fin de Receso / Yema Hinchada',
    meses: 'Ago',
    kc: 0.5,
    descripcion: 'Reactivación radical e inicio de hinchamiento de yemas.',
  },
  {
    id: 'mes_09_septiembre',
    month: 9,
    mesNombre: 'Septiembre',
    estacion: 'Septiembre · Brotación',
    etiqueta: 'Septiembre · Brotación',
    meses: 'Sep',
    kc: 0.5,
    descripcion: 'Inicio de brotación y primeras hojas desplegadas.',
  },
  {
    id: 'mes_10_octubre',
    month: 10,
    mesNombre: 'Octubre',
    estacion: 'Octubre · Pre-floración',
    etiqueta: 'Octubre · Desarrollo Vegetativo y Botón',
    meses: 'Oct',
    kc: 0.6,
    descripcion: 'Elongación de brotes y crecimiento inicial de canopia.',
  },
  {
    id: 'mes_11_noviembre',
    month: 11,
    mesNombre: 'Noviembre',
    estacion: 'Noviembre · Floración / Cuaja',
    etiqueta: 'Noviembre · Floración, Cuaja y Cierre Parrón',
    meses: 'Nov',
    kc: 1.1,
    descripcion: 'Cierre acelerado del parrón, floración y división celular.',
  },
  {
    id: 'mes_12_diciembre',
    month: 12,
    mesNombre: 'Diciembre',
    estacion: 'Diciembre · Inicio Verano',
    etiqueta: 'Diciembre · Crecimiento Activo de Fruto',
    meses: 'Dic',
    kc: 1.2,
    descripcion: 'Cobertura completa del parrón y alta demanda de fruto.',
  },
];

/**
 * Determina el Kc mensual sugerido según el mes calendario (1..12).
 */
export function getDefaultSeasonalKc(date: Date = new Date()): EstacionKcPreset {
  const month = date.getMonth() + 1;
  return ESTACIONES_KC_KIWI.find((e) => e.month === month) || ESTACIONES_KC_KIWI[11];
}

/**
 * Busca el preset mensual que mejor corresponde a un valor/etiqueta dados.
 */
export function findPresetForKc(
  kcValue: number,
  labelHint?: string,
  fallbackDate: Date = new Date()
): EstacionKcPreset | undefined {
  if (labelHint) {
    const cleanHint = labelHint.trim().toLowerCase();
    const byExactLabel = ESTACIONES_KC_KIWI.find(
      (p) =>
        p.etiqueta.toLowerCase() === cleanHint ||
        p.estacion.toLowerCase() === cleanHint ||
        cleanHint.startsWith(p.mesNombre.toLowerCase())
    );
    if (byExactLabel && Math.abs(byExactLabel.kc - kcValue) < 0.005) {
      return byExactLabel;
    }
  }
  const currentMonth = fallbackDate.getMonth() + 1;
  const currentPreset = ESTACIONES_KC_KIWI.find((p) => p.month === currentMonth);
  if (currentPreset && Math.abs(currentPreset.kc - kcValue) < 0.005) {
    return currentPreset;
  }
  return ESTACIONES_KC_KIWI.find((p) => Math.abs(p.kc - kcValue) < 0.005);
}

/**
 * Resuelve el Kc activo del huerto: usa el configurado en Clima si existe,
 * o bien el coeficiente mensual automático para el mes actual.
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
    const matchedPreset = findPresetForKc(rounded, clima?.kcEstacionLabel);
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
