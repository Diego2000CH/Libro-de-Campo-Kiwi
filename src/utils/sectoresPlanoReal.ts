import { SectorRiego } from '../types/campo';

export const PLANO_RIEGO_REAL_URL =
  '/assets/aistudio/Gemini_Generated_Image_9b97143ea4cb58b2_cccc0b2e.jpeg';

export const PLANO_RIEGO_TOTAL_HA = 13.95;

export const SECTORES_RIEGO_PLANO_REAL: SectorRiego[] = [
  {
    id: 1,
    nombre: 'Sector 1',
    ha: 3.3,
    caudalDisenoLs: 0,
    colorHex: '#16a34a',
    descripcion:
      'Microaspersión · Zona norte / noreste (incluye ala noroeste). Referencia plano real Fundo La Cabaña.',
  },
  {
    id: 2,
    nombre: 'Sector 2',
    ha: 3.42,
    caudalDisenoLs: 0,
    colorHex: '#7e22ce',
    descripcion:
      'Microaspersión · Zona sureste junto a la línea matriz desde Sala de Riego. Referencia plano real Fundo La Cabaña.',
  },
  {
    id: 3,
    nombre: 'Sector 3',
    ha: 3.53,
    caudalDisenoLs: 0,
    colorHex: '#ea580c',
    descripcion:
      'Microaspersión · Franja central NO–SE entre Sector 1 y Sector 4. Referencia plano real Fundo La Cabaña.',
  },
  {
    id: 4,
    nombre: 'Sector 4',
    ha: 3.7,
    caudalDisenoLs: 0,
    colorHex: '#ca8a04',
    descripcion:
      'Microaspersión · Zona sur / suroeste (2 sub-bloques separados por camino interior, 3.70 ha totales). Referencia plano real Fundo La Cabaña.',
  },
];

export const PLANO_RIEGO_NOTAS = {
  titulo: 'Plano Real de Riego · Fundo La Cabaña',
  sistema: 'Riego por Microaspersión',
  infraestructura: 'Sala de riego (sur-sureste), válvulas eléctricas, matrices y submatrices',
  advertenciaCuarteles:
    'Los límites internos de los cuarteles dibujados en este plano no están especificados correctamente. Úsalo como referencia de los 4 sectores de riego (13.95 ha) y asigna cada cuartel real manualmente.',
};

export function getSectorRealColor(sector: { id?: number | string; colorHex?: string }): string {
  if (sector.colorHex) return sector.colorHex;
  const idStr = String(sector.id ?? '').trim();
  const match = SECTORES_RIEGO_PLANO_REAL.find((s) => String(s.id) === idStr);
  return match?.colorHex || '#0891b2';
}

export function coincideConPlanoReal(sectores: SectorRiego[]): boolean {
  if (sectores.length !== SECTORES_RIEGO_PLANO_REAL.length) return false;
  return SECTORES_RIEGO_PLANO_REAL.every((real) => {
    const found = sectores.find((s) => String(s.id) === String(real.id));
    if (!found) return false;
    return Math.abs((Number(found.ha) || 0) - (real.ha || 0)) < 0.01;
  });
}

export function mergeSectoresConPlanoReal(actuales: SectorRiego[]): SectorRiego[] {
  return SECTORES_RIEGO_PLANO_REAL.map((real) => {
    const existente = actuales.find((s) => String(s.id) === String(real.id));
    if (!existente) return { ...real };
    return {
      ...real,
      // Preservar caudal de diseño ingresado por el usuario si ya existe
      caudalDisenoLs:
        existente.caudalDisenoLs && existente.caudalDisenoLs > 0
          ? existente.caudalDisenoLs
          : real.caudalDisenoLs,
      // Preservar nombre personalizado si no era un nombre demo genérico viejo
      nombre:
        existente.nombre &&
        !existente.nombre.includes('Parrón Español') &&
        !existente.nombre.includes('Espaldera T-Bar')
          ? existente.nombre
          : real.nombre,
    };
  });
}
