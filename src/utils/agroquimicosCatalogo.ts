import type {
  CategoriaFitosanitario,
  EstadoAutorizacionKiwi,
  InsumoInventario,
  OrdenTrabajoFitosanitaria,
  RegistroLabor,
} from '../types/campo';

export interface AgroquimicoCatalogEntry {
  aliases: string[];
  nombreComercial?: string;
  ingredienteActivo: string;
  composicionFertilizante?: string;
  categoria?: CategoriaFitosanitario;
  fabricante?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
  fuenteCatalogo?: 'sag_oficial' | 'kiwi_no_sag';
  numeroRegistroRef?: string;
  esOrganico?: boolean;
  dosisSugerida?: string;
  unidadSugerida?: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
}

export interface SagProductoOficial {
  registroSag: string;
  numeroRegistroFormateado: string;
  nombreComercial: string;
  titular: string;
  sustanciasActivas: string;
  concentracion: string;
  ingredienteActivoFormateado: string;
  composicionFertilizante?: string;
  anioPrimeraAutorizacion?: number;
  anioVencimiento?: number;
  esOrganico: boolean;
  categoriaSugerida?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
  origenRegistro?: 'sag_oficial' | 'kiwi_no_sag';
  dosisSugerida?: string;
  unidadSugerida?: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
}

export interface SagRegistryStatus {
  loaded: boolean;
  loading: boolean;
  totalProductos: number;
  sourceUrl: string;
  archivoSag: string;
  syncedAtIso: string | null;
  fromCache: boolean;
  lastError: string | null;
}

export interface IngredienteLookupResult {
  ingredienteActivo: string;
  composicionFertilizante?: string;
  categoriaSugerida?: string;
  fabricanteSugerido?: string;
  numeroRegistroSAG?: string;
  nombreComercialOficial?: string;
  anioVencimiento?: number;
  esOrganico?: boolean;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
  dosisSugerida?: string;
  unidadSugerida?: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
  fuente: 'inventario_local' | 'sag_oficial' | 'catalogo_sag' | 'gemini_ai';
}

export const CATALOGO_AGROQUIMICOS_CHILE: AgroquimicoCatalogEntry[] = [
  // ================= FUNGICIDAS & BOTRITICIDAS =================
  {
    aliases: ['switch', 'switch 62.5', 'switch 62.5 wg', 'switch wg'],
    ingredienteActivo: 'Cyprodinil 37.5% + Fludioxonil 25.0%',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.8 - 1.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['luna tranquility', 'luna'],
    ingredienteActivo: 'Fluopyram 12.5% + Pyrimethanil 37.5%',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.8 - 1.2 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['moon privilege', 'luna privilege'],
    ingredienteActivo: 'Fluopyram 50.0% SC',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.3 - 0.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['scala', 'scala 40', 'scala 400', 'pyrimethanil'],
    ingredienteActivo: 'Pyrimethanil 40.0% SC',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '1.5 - 2.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['teldor', 'teldor 50', 'teldor com', 'fenhexamid'],
    ingredienteActivo: 'Fenhexamid 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 3,
    reingresoHoras: 12,
    dosisSugerida: '1.0 - 1.5 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['rovral', 'rovral 50', 'rovral aquaflo', 'iprodiona', 'iprodione'],
    ingredienteActivo: 'Iprodiona 50.0%',
    categoria: 'fungicida',
    fabricante: 'FMC / Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '1.0 - 1.5 kg/ha',
  },
  {
    aliases: ['captan', 'captan 80', 'merpan', 'orthocide'],
    ingredienteActivo: 'Captan 80.0% WP/WG',
    categoria: 'fungicida',
    fabricante: 'Adama / Arysta',
    carenciaDias: 14,
    reingresoHoras: 48,
    dosisSugerida: '2.0 - 3.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['bellis'],
    ingredienteActivo: 'Boscalid 25.2% + Pyraclostrobin 12.8%',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.8 - 1.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['cantus', 'boscalid'],
    ingredienteActivo: 'Boscalid 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '1.0 - 1.2 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['cabrio', 'comet', 'pyraclostrobin'],
    ingredienteActivo: 'Pyraclostrobin 25.0% EC',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.4 - 0.6 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['flint', 'trifloxistrobin', 'trifloxystrobin'],
    ingredienteActivo: 'Trifloxistrobin 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.15 - 0.2 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['stroby', 'kresoxim'],
    ingredienteActivo: 'Kresoxim-metil 50.0% SC',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.2 - 0.3 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['score', 'score 250', 'difenoconazol'],
    ingredienteActivo: 'Difenoconazol 25.0% EC',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.2 - 0.35 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['folicur', 'horizont', 'tebuconazol', 'tebuconazole'],
    ingredienteActivo: 'Tebuconazol 25.0% / 43.0%',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 0.75 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['topas', 'penconazol'],
    ingredienteActivo: 'Penconazol 10.0% EC',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.25 - 0.4 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['serenade', 'serenade max', 'serenade aso'],
    ingredienteActivo: 'Bacillus subtilis cepa QST 713',
    categoria: 'fungicida_bactericida',
    fabricante: 'Bayer',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '2.0 - 4.0 L/ha',
  },
  {
    aliases: ['nacillus', 'bacillus'],
    ingredienteActivo: 'Bacillus subtilis / Bacillus velezensis + Bacillus pumilus',
    categoria: 'fungicida_bactericida',
    fabricante: 'Anasac / Bio Insumos Nativa',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '1.0 - 2.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['timorex', 'timorex gold'],
    ingredienteActivo: 'Extracto de Melaleuca alternifolia (Árbol del Té) 23.8%',
    categoria: 'fungicida',
    fabricante: 'Stockton / Syngenta',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '1.5 - 2.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['botryfun', 'trichonativa', 'trichoderma'],
    ingredienteActivo: 'Trichoderma spp. (cepas nativas antagonistas)',
    categoria: 'fungicida',
    fabricante: 'Bio Insumos Nativa',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '1.0 - 2.0 L/ha',
  },
  {
    aliases: ['botector'],
    ingredienteActivo: 'Aureobasidium pullulans cepas DSM 14940 y DSM 14941',
    categoria: 'fungicida',
    fabricante: 'bio-ferm / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '0.4 - 1.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['polyversum'],
    ingredienteActivo: 'Pythium oligandrum cepa M1',
    categoria: 'fungicida',
    fabricante: 'Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '0.15 - 0.25 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['ziram', 'ziram 90'],
    ingredienteActivo: 'Ziram 76.0% - 90.0% WG',
    categoria: 'fungicida',
    carenciaDias: 21,
    reingresoHoras: 48,
    dosisSugerida: '2.0 - 3.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['thiram', 'pomarsol', 'tiram'],
    ingredienteActivo: 'Thiram 80.0% WG/WP',
    categoria: 'fungicida',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '2.0 - 3.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['mancozeb', 'dithane', 'manzate', 'penncozeb'],
    ingredienteActivo: 'Mancozeb 75.0% - 80.0% WP/WG',
    categoria: 'fungicida',
    carenciaDias: 21,
    reingresoHoras: 24,
    dosisSugerida: '2.0 - 2.5 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['aliette', 'fosetil', 'fosetil aluminio', 'fosetyl'],
    ingredienteActivo: 'Fosetil-Aluminio 80.0% WG',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '2.5 - 3.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['ridomil', 'ridomil gold'],
    ingredienteActivo: 'Metalaxil-M 4.0% + Mancozeb 64.0%',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 21,
    reingresoHoras: 24,
    dosisSugerida: '2.0 - 2.5 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['kumulus', 'tiovit', 'azufre mojable', 'microthiol', 'cosavet'],
    ingredienteActivo: 'Azufre Micronizado 80.0% WG',
    categoria: 'fungicida',
    carenciaDias: 0,
    reingresoHoras: 24,
    dosisSugerida: '3.0 - 5.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['bravo', 'daconil', 'clorotalonil', 'clorotalonilo'],
    ingredienteActivo: 'Clorotalonilo 50.0% - 72.0%',
    categoria: 'fungicida',
    fabricante: 'Syngenta / Adama',
    carenciaDias: 14,
    reingresoHoras: 48,
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['benlate', 'benomilo', 'carbendazim', 'bavistin'],
    ingredienteActivo: 'Carbendazima 50.0% SC',
    categoria: 'fungicida',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['prolectus', 'fenpirazamina'],
    ingredienteActivo: 'Fenpirazamina 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 3,
    reingresoHoras: 12,
    dosisSugerida: '0.8 - 1.2 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['geoxe'],
    ingredienteActivo: 'Fludioxonil 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.4 - 0.6 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['kenja'],
    ingredienteActivo: 'Isofetamida 40.0% SC',
    categoria: 'fungicida',
    fabricante: 'Summit Agro',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.8 - 1.2 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['miravis'],
    ingredienteActivo: 'Pidiflumetofen 20.0% SC',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.4 - 0.6 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['mycoshield'],
    ingredienteActivo: 'Oxitetraciclina Clorhidrato 17.0%',
    categoria: 'bactericida',
    carenciaDias: 30,
    reingresoHoras: 12,
    dosisSugerida: '0.6 - 1.0 kg/ha (80 - 120 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['strepto', 'agrimicina', 'streptomicina', 'streptomycin'],
    ingredienteActivo: 'Estreptomicina Sulfato + Oxitetraciclina',
    categoria: 'bactericida',
    carenciaDias: 30,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 1.0 kg/ha (60 - 100 g/hL)',
    unidadSugerida: 'Kg',
  },

  // ================= COBRES, BACTERICIDAS & CONTROL PSA =================
  {
    aliases: [
      'oxicloruro de cobre anasac',
      'oxicloruro anasac',
      'cobre anasac',
      'oxicloruro de cobre wp',
      'oxicloruro de cobre',
      'oxicloruro',
    ],
    nombreComercial: 'Oxicloruro de Cobre Anasac (Polvo Mojable WP)',
    ingredienteActivo: 'Oxicloruro de Cobre 87.0% p/p (equiv. 50% Cobre metálico) WP',
    categoria: 'fungicida_bactericida',
    fabricante: 'Anasac Chile S.A.',
    numeroRegistroRef: 'ISP P-817/23 / Ref. Anasac',
    carenciaDias: 14,
    reingresoHoras: 24,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Oxicloruro de cobre Anasac WP para control preventivo de hongos y bacteriosis (Psa). En huerto comercial de kiwi verificar etiqueta agrícola vigente (ej. Koper 87 WP / equivalentes SAG); máximo 6-8 kg Cu metal/ha/año y evitar en brotes sensibles con >28 °C.',
    dosisSugerida: '2.0 - 3.0 kg/ha (200 - 300 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['koper', 'koper 87', 'koper 87 wp', 'koper wp', 'oxicloruro de cobre koper'],
    nombreComercial: 'Koper 87 WP (Oxicloruro de Cobre 87% Anasac)',
    ingredienteActivo: 'Oxicloruro de Cobre 87.0% p/p (equiv. 50% Cu metálico) WP',
    categoria: 'fungicida_bactericida',
    fabricante: 'Anasac Chile S.A.',
    numeroRegistroRef: 'SAG 2455 (Ref. Anasac)',
    carenciaDias: 14,
    reingresoHoras: 24,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Fungicida y bactericida cúprico de contacto línea agrícola Anasac (Ref. SAG 2455; no figura en planilla vigente 2026). Uso preventivo en caída de hojas, receso y brotación temprana; confirmar etiqueta vigente y tolerancia en kiwi.',
    dosisSugerida: '2.0 - 3.0 kg/ha (150 - 300 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['cuprocol', 'cuprocol 70', 'cuprocol 70 sc', 'cuprocol sc'],
    nombreComercial: 'Cuprocol 70% SC (Oxicloruro de Cobre Líquido)',
    ingredienteActivo: 'Oxicloruro de Cobre 70.0% SC (equiv. 50% Cu metálico)',
    categoria: 'fungicida_bactericida',
    fabricante: 'Anasac / Adama / Corteva',
    numeroRegistroRef: 'SAG 1987 (Ref. Comercial)',
    carenciaDias: 14,
    reingresoHoras: 24,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Suspensión concentrada de oxicloruro de cobre usada en sellado preventivo post-poda, otoño y brotación en kiwi. Verificar registro SAG vigente en etiqueta del lote y LMR.',
    dosisSugerida: '2.0 - 3.0 L/ha (150 - 250 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['cuproflow', 'cuproflow sc', 'cuprox', 'cuprox sc', 'oxicloruro liquido'],
    nombreComercial: 'Cuproflow / Cuprox SC (Oxicloruro de Cobre Líquido)',
    ingredienteActivo: 'Oxicloruro de Cobre 50.0% - 70.0% p/v SC',
    categoria: 'fungicida_bactericida',
    fabricante: 'Adama / Varios Formuladores',
    carenciaDias: 14,
    reingresoHoras: 24,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Formulación líquida SC de oxicloruro de cobre equivalente para prevención de bacteriosis (Psa) y hongos. Confirmar registro SAG vigente en etiqueta y límite anual de cobre.',
    dosisSugerida: '2.0 - 3.5 L/ha (200 - 300 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['cupravit', 'cupravit 50', 'cupravit 50 wp', 'cupravit blue', 'cupravit wg'],
    nombreComercial: 'Cupravit 50 WP / Blue WG (Oxicloruro de Cobre)',
    ingredienteActivo: 'Oxicloruro de Cobre 85.0% - 87.0% p/p (equiv. 50% Cu metálico)',
    categoria: 'fungicida_bactericida',
    fabricante: 'Bayer / Formuladores',
    carenciaDias: 14,
    reingresoHoras: 24,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Oxicloruro de cobre clásico 50% Cu metálico en polvo mojable o gránulo dispersable. Verificar registro SAG vigente en Chile y límite anual acumulado en kiwi (6-8 kg Cu/ha/año).',
    dosisSugerida: '2.0 - 3.0 kg/ha (200 - 300 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['oxicron', 'oxicron 50', 'oxicron 50 wp', 'oxicob', 'cuprex', 'cobrex', 'blitox'],
    nombreComercial: 'Oxicron 50 WP / Oxicob / Cuprex (Oxicloruro 50% Cu)',
    ingredienteActivo: 'Oxicloruro de Cobre 87.0% p/p (equiv. 50% Cu metálico) WP',
    categoria: 'fungicida_bactericida',
    fabricante: 'Formuladores Varios (Oxicloruro 50% Cu)',
    carenciaDias: 14,
    reingresoHoras: 24,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Oxicloruro de cobre equivalente al 50% de cobre metálico. Confirmar etiqueta SAG vigente y compatibilidad en kiwi antes de aplicar.',
    dosisSugerida: '2.0 - 3.0 kg/ha (150 - 300 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['cuprocaffaro', 'cuprocaffaro wg', 'cuprocaffaro 37.5', 'cuprocaffaro micro'],
    nombreComercial: 'Cuprocaffaro WG (Oxicloruro de Cobre Microgranulado)',
    ingredienteActivo: 'Oxicloruro de Cobre 37.5% - 50.0% Cu metálico WG',
    categoria: 'fungicida_bactericida',
    fabricante: 'SumiAgro / Isagro',
    carenciaDias: 14,
    reingresoHoras: 24,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Oxicloruro de cobre microgranulado de alta dispersión para prevención bacteriana y fúngica; verificar registro SAG vigente en Chile.',
    dosisSugerida: '1.5 - 3.0 kg/ha (150 - 250 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['fungicup', 'fungicup wg', 'fungicup 87 wg', 'fungicup wp'],
    ingredienteActivo: 'Oxicloruro de Cobre 87.0% p/p (50% Cu metálico)',
    categoria: 'fungicida_bactericida',
    fabricante: 'UPL Chile S.A. / Quimetal',
    carenciaDias: 14,
    reingresoHoras: 24,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'autorizado',
    autorizadoKiwiDetalle:
      'Bactericida cúprico a base de oxicloruro de cobre autorizado en programa oficial SAG (Res. 3200) para control de Psa en Kiwi Chile.',
    dosisSugerida: '1.5 - 3.0 kg/ha (150 - 300 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['oxicup', 'oxi-cup', 'oxicup wg', 'oxicup wp', 'oxi cup'],
    ingredienteActivo: 'Oxicloruro de Cobre 87.0% p/p (50% Cu metálico)',
    categoria: 'fungicida_bactericida',
    fabricante: 'Quimetal Industrial S.A.',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '1.5 - 3.0 kg/ha (150 - 300 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['recop', 'super cu', 'super-cu-wg', 'super cu wg', 'agrocup', 'coc 35', 'coc 35 wp'],
    ingredienteActivo: 'Oxicloruro de Cobre 58.8% - 88.0% p/p',
    categoria: 'fungicida_bactericida',
    fabricante: 'Albaugh / New Tech Agro / Quimetal',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '1.5 - 3.0 kg/ha (150 - 300 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['mastercop'],
    ingredienteActivo: 'Sulfato de Cobre Pentahidratado 6.6% SL',
    categoria: 'fungicida_bactericida',
    fabricante: 'Adama',
    carenciaDias: 7,
    reingresoHoras: 24,
    dosisSugerida: '1.0 - 2.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['phyton', 'phyton 27'],
    ingredienteActivo: 'Sulfato de Cobre Pentahidratado 21.36% SL',
    categoria: 'fungicida_bactericida',
    fabricante: 'Phyton Corp / Agroconex',
    carenciaDias: 7,
    reingresoHoras: 24,
    dosisSugerida: '1.5 - 2.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['kocide', 'kocide 2000', 'kocide opti', 'champ', 'badge', 'hidroxido de cobre'],
    ingredienteActivo: 'Hidróxido de Cobre 35.0% - 53.8% WG',
    categoria: 'fungicida_bactericida',
    fabricante: 'Corteva / Nufarm',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '1.5 - 2.5 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['nordox', 'nordox 75', 'nordox super', 'oxido cuproso'],
    ingredienteActivo: 'Óxido Cuproso 75.0% - 86.0% WG',
    categoria: 'fungicida_bactericida',
    fabricante: 'Nordox / Anasac',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '1.0 - 2.0 kg/ha (150 - 250 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['caldo bordeles', 'bordeles', 'bordeaux'],
    ingredienteActivo: 'Sulfato Cuprocálcico (Caldo Bordelés) 20% Cu',
    categoria: 'fungicida_bactericida',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '4.0 - 6.0 kg/ha (500 g/hL)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['kasumin', 'kasugamicina', 'kasumin 2l'],
    ingredienteActivo: 'Kasugamicina 2.0% SL',
    categoria: 'bactericida',
    fabricante: 'Arysta / UPL',
    carenciaDias: 21,
    reingresoHoras: 12,
    dosisSugerida: '1.5 - 2.0 L/ha (150 - 200 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['problatt', 'bactrione', 'cobre sistemico'],
    ingredienteActivo: 'Complejo Orgánico de Cobre + Extractos Vegetales',
    categoria: 'bactericida',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['alexin', 'alexin 95', 'fosfito de potasio', 'fosfito potasico', 'phosgard', 'nutriphite', 'nutri-phite', 'agri-fos', 'k-phite'],
    nombreComercial: 'Alexin / Fosfito de Potasio Nutricional',
    ingredienteActivo: 'Fosfito de Potasio (Ácido Fosforoso 30-50% / P2O5 + K2O)',
    categoria: 'elicitor_psa',
    fabricante: 'Bioamerica / Nutri-Phite / Varios',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwi: false,
    autorizadoKiwiDetalle:
      'Fosfito nutricional fuera de listado de plaguicidas SAG (excepto Phostrol SAG 2485). En kiwi de exportación revisar tolerancia/LMR de fosfonatos (evaluado como Fosetil-Al en UE).',
    dosisSugerida: '2.5 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['bion', 'bion 50', 'actigard', 'acibenzolar'],
    ingredienteActivo: 'Acibenzolar-S-metil 50.0% WG',
    categoria: 'elicitor_psa',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '50 - 100 g/ha',
    unidadSugerida: 'gramos',
  },
  {
    aliases: ['vacciplant', 'laminarina'],
    ingredienteActivo: 'Laminarina 4.5% SL',
    categoria: 'elicitor_psa',
    fabricante: 'UPL / Arysta',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '1.0 - 1.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['quitosano', 'chitosan', 'biorend'],
    ingredienteActivo: 'Quitosano (Poli-D-Glucosamina)',
    categoria: 'elicitor_psa',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },

  // ================= INSECTICIDAS & ACARICIDAS =================
  {
    aliases: ['envidor', 'spirodiclofen'],
    ingredienteActivo: 'Spirodiclofen 24.0% SC',
    categoria: 'acaricida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.4 - 0.5 L/ha (40 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['oberon', 'spiromesifen'],
    ingredienteActivo: 'Spiromesifen 24.0% SC',
    categoria: 'acaricida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 0.6 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['abamectina', 'vertimec', 'vermitec', 'abamex', 'acaramik', 'fast', 'dynamec'],
    ingredienteActivo: 'Abamectina 1.8% EC',
    categoria: 'acaricida',
    fabricante: 'Syngenta / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 1.0 L/ha (50 - 75 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['zoom', 'etoxazol'],
    ingredienteActivo: 'Etoxazol 11.0% SC',
    categoria: 'acaricida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.35 - 0.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['ortus', 'fenpiroximato'],
    ingredienteActivo: 'Fenpiroximato 5.0% SC',
    categoria: 'acaricida',
    fabricante: 'Nichino / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.8 - 1.2 L/ha (80 - 100 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['danitol', 'fenpropatrin'],
    ingredienteActivo: 'Fenpropatrin 10.0% - 30.0% EC',
    categoria: 'acaricida',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '0.5 - 0.8 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['movento', 'spirotetramat'],
    ingredienteActivo: 'Spirotetramat 15.0% OD',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.75 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['coragen', 'clorantraniliprol', 'altacor'],
    ingredienteActivo: 'Clorantraniliprol 20.0% SC / 35% WG',
    categoria: 'insecticida',
    fabricante: 'FMC',
    carenciaDias: 14,
    reingresoHoras: 4,
    dosisSugerida: '0.15 - 0.25 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['delegate', 'spinetoram', 'radiant'],
    ingredienteActivo: 'Spinetoram 25.0% WG',
    categoria: 'insecticida',
    fabricante: 'Corteva',
    carenciaDias: 7,
    reingresoHoras: 4,
    dosisSugerida: '0.2 - 0.3 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['success', 'entrust', 'spinosad'],
    ingredienteActivo: 'Spinosad 48.0% SC',
    categoria: 'insecticida',
    fabricante: 'Corteva',
    carenciaDias: 7,
    reingresoHoras: 4,
    dosisSugerida: '0.15 - 0.3 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['karate', 'karate zeon', 'lambda cihalotrina', 'lambdacihalotrina', 'zero'],
    ingredienteActivo: 'Lambda-cihalotrina 5.0% CS',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '0.2 - 0.3 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['engeo'],
    ingredienteActivo: 'Thiamethoxam 14.1% + Lambda-cihalotrina 10.6%',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 21,
    reingresoHoras: 24,
    dosisSugerida: '0.2 - 0.3 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['calypso', 'thiacloprid'],
    ingredienteActivo: 'Thiacloprid 48.0% SC',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.2 - 0.3 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['confidor', 'imidacloprid', 'punto', 'gaucho'],
    ingredienteActivo: 'Imidacloprid 35.0% SC / 70% WP',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 21,
    reingresoHoras: 12,
    dosisSugerida: '0.3 - 0.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['mospilan', 'acetamiprid', 'rescate'],
    ingredienteActivo: 'Acetamiprid 20.0% SP / 70% WP',
    categoria: 'insecticida',
    fabricante: 'Anasac / Summit Agro',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.25 - 0.4 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['sivanto', 'flupyradifurona'],
    ingredienteActivo: 'Flupyradifurona 20.0% SL',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 4,
    dosisSugerida: '0.5 - 0.75 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['actara', 'thiamethoxam'],
    ingredienteActivo: 'Thiamethoxam 25.0% WG',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 21,
    reingresoHoras: 12,
    dosisSugerida: '0.2 - 0.4 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['proclaim', 'benzoato de emamectina', 'emamectina'],
    ingredienteActivo: 'Benzoato de Emamectina 5.0% SG',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.2 - 0.3 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['dipel', 'bacillus thuringiensis', 'thuricide', 'javeln', 'xentari'],
    ingredienteActivo: 'Bacillus thuringiensis var. kurstaki',
    categoria: 'insecticida',
    fabricante: 'Valent / Sumitomo',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '0.5 - 1.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['aceite agricola', 'aceite mineral', 'citroliv', 'sunspray', 'triunfo', 'aceite parafinico'],
    ingredienteActivo: 'Aceite Mineral Parafínico 80.0% - 98.0% EC',
    categoria: 'insecticida',
    carenciaDias: 1,
    reingresoHoras: 12,
    dosisSugerida: '1.0 - 2.0 L/100 L agua (1% - 2%)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['applaud', 'buprofezin'],
    ingredienteActivo: 'Buprofezin 25.0% WP',
    categoria: 'insecticida',
    fabricante: 'Nichino / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.8 - 1.2 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['admiral', 'pyriproxyfen'],
    ingredienteActivo: 'Piriproxifeno 10.0% EC',
    categoria: 'insecticida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 0.75 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['lorsban', 'clorpirifos', 'pirinex', 'clorpirifos metil'],
    ingredienteActivo: 'Clorpirifos 48.0% EC / 75% WG',
    categoria: 'insecticida',
    carenciaDias: 21,
    reingresoHoras: 24,
    dosisSugerida: '1.0 - 1.5 L/ha (Prohibido SAG)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['decis', 'deltametrina'],
    ingredienteActivo: 'Deltametrina 2.5% - 10.0% EC',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.25 - 0.5 L/ha',
    unidadSugerida: 'Litros',
  },

  // ================= HERBICIDAS =================
  {
    aliases: ['roundup', 'glifosato', 'ranger', 'touchdown', 'credit', 'glifo', 'panzer', 'faena'],
    ingredienteActivo: 'Glifosato (Sal isopropilamina / potásica) 48.0% - 74.7%',
    categoria: 'herbicida',
    fabricante: 'Bayer / Syngenta / Anasac',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '2.0 - 4.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['gramoxone', 'paraquat', 'cerillo', 'parakill'],
    ingredienteActivo: 'Paraquat Dicloruro 20.0% - 27.6% SL',
    categoria: 'herbicida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 24,
    dosisSugerida: '1.5 - 3.0 L/ha (Prohibido SAG)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['basta', 'glufosinato', 'liberty', 'finale', 'ignite'],
    ingredienteActivo: 'Glufosinato de Amonio 15.0% - 20.0% SL',
    categoria: 'herbicida',
    fabricante: 'BASF / Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['alion', 'indaziflam', 'esplanade'],
    ingredienteActivo: 'Indaziflam 50.0% SC',
    categoria: 'herbicida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.1 - 0.15 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['goal', 'oxifluorfen', 'oxyfluorfen', 'galigan', 'kobe'],
    ingredienteActivo: 'Oxyfluorfen 24.0% EC / 48.0% SC',
    categoria: 'herbicida',
    fabricante: 'Corteva / Adama',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '1.0 - 2.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['simazina', 'gesatop', 'simazin'],
    ingredienteActivo: 'Simazina 50.0% SC / 90.0% WG',
    categoria: 'herbicida',
    fabricante: 'Syngenta / Adama',
    carenciaDias: 30,
    reingresoHoras: 12,
    dosisSugerida: '2.0 - 4.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['shark', 'spotlight', 'carfentrazone', 'aurora'],
    ingredienteActivo: 'Carfentrazone-etil 24.0% - 40.0%',
    categoria: 'herbicida',
    fabricante: 'FMC',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '0.05 - 0.1 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['pledge', 'flumioxazin', 'sumisoya'],
    ingredienteActivo: 'Flumioxazin 50.0% WP/WG',
    categoria: 'herbicida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.15 - 0.3 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['select', 'cletodim', 'centurion'],
    ingredienteActivo: 'Cletodim 24.0% EC',
    categoria: 'herbicida',
    fabricante: 'UPL / Arysta',
    carenciaDias: 14,
    reingresoHoras: 24,
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['h1 super', 'galant', 'haloxifop', 'verdict'],
    ingredienteActivo: 'Haloxifop-R-metil 10.4% - 54.0% EC',
    categoria: 'herbicida',
    fabricante: 'Corteva / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['prowl', 'stomp', 'pendimetalina', 'pendimethalin'],
    ingredienteActivo: 'Pendimetalina 33.0% - 45.5%',
    categoria: 'herbicida',
    fabricante: 'BASF',
    carenciaDias: 30,
    reingresoHoras: 24,
    dosisSugerida: '2.5 - 4.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['mcpa', 'hierbax'],
    ingredienteActivo: 'Ácido MCPA 75.0% SL',
    categoria: 'herbicida',
    carenciaDias: 14,
    reingresoHoras: 48,
    dosisSugerida: '1.0 - 1.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['2,4-d', '2 4 d', 'amina', 'esteron'],
    ingredienteActivo: '2,4-D (Sal Amina) 48.0% - 72.0% SL',
    categoria: 'herbicida',
    carenciaDias: 14,
    reingresoHoras: 48,
    dosisSugerida: '1.0 - 1.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['diuron', 'karmex'],
    ingredienteActivo: 'Diurón 80.0% WG/WP',
    categoria: 'herbicida',
    carenciaDias: 30,
    reingresoHoras: 12,
    dosisSugerida: '1.5 - 3.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['heat', 'saflufenacil'],
    ingredienteActivo: 'Saflufenacil 70.0% WG',
    categoria: 'herbicida',
    fabricante: 'BASF',
    carenciaDias: 14,
    reingresoHoras: 12,
    dosisSugerida: '35 - 70 g/ha',
    unidadSugerida: 'gramos',
  },

  // ================= FITORREGULADORES & ROMPEDORES DE DORMANCIA =================
  {
    aliases: ['dormex', 'cianamida', 'cianamida hidrogenada'],
    ingredienteActivo: 'Cianamida Hidrogenada 52.0% SL',
    categoria: 'fitorregulador',
    fabricante: 'AlzChem / Bayer / Anasac',
    carenciaDias: 90,
    reingresoHoras: 48,
    dosisSugerida: '2.0 - 3.0 L/100 L agua (2% - 3%)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['erger', 'erger g', 'activ erger'],
    nombreComercial: 'Erger / Erger G (Promotor de Brotación)',
    ingredienteActivo: 'Nitrógeno Inorgánico 15% + Polisacáridos y Compuestos Reactivadores',
    categoria: 'fitorregulador',
    fabricante: 'Valagro / Syngenta',
    carenciaDias: 0,
    reingresoHoras: 12,
    fuenteCatalogo: 'kiwi_no_sag',
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwi: false,
    autorizadoKiwiDetalle:
      'Bioestimulante rompedor de dormancia alternativo a cianamida (fuera de listado plaguicidas SAG). Verificar ficha técnica, dosis con nitrato de calcio y programa de exportadora.',
    dosisSugerida: '3 - 5 L/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['siberio'],
    nombreComercial: 'Siberio (Promotor de Brotación)',
    ingredienteActivo: 'Factores nitrogenados orgánicos + polisacáridos bioestimulantes',
    categoria: 'fitorregulador',
    fabricante: 'Green Has',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwi: false,
    autorizadoKiwiDetalle:
      'Bioestimulante promotor de brotación en kiwi (fuera de listado plaguicidas SAG). Confirmar dosis y compatibilidad fenológica.',
    dosisSugerida: '3 - 5 L/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['sitofex', 'cppu', 'forclorfenuron', 'prestize', 'capo'],
    ingredienteActivo: 'Forclorfenurón (CPPU) 1.0% SL',
    categoria: 'fitorregulador',
    fabricante: 'AlzChem / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '0.5 - 1.0 L/ha (50 - 100 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['progibb', 'giberelico', 'acido giberelico', 'ga3', 'gibb', 'activol'],
    ingredienteActivo: 'Ácido Giberélico (GA3) 10.0% - 40.0% SG/SL',
    categoria: 'fitorregulador',
    fabricante: 'Valent / Sumitomo',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '20 - 50 g/ha',
    unidadSugerida: 'gramos',
  },
  {
    aliases: ['promalin', 'perlan', 'maxcel'],
    ingredienteActivo: '6-Benciladenina 1.8% + Giberelinas (GA4+GA7) 1.8%',
    categoria: 'fitorregulador',
    fabricante: 'Valent / Fine Agrochemicals',
    carenciaDias: 0,
    reingresoHoras: 12,
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['benefit', 'benefit pz'],
    nombreComercial: 'Benefit PZ (Promotor de Calibre)',
    ingredienteActivo: 'Nucleótidos + Aminoácidos + Ácidos Orgánicos (Bio-promotor de calibre)',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['ethrel', 'etefon', 'ethephon'],
    ingredienteActivo: 'Etefón 48.0% SL',
    categoria: 'fitorregulador',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 48,
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['ana', 'acido naftalenacetico', 'fruitone'],
    ingredienteActivo: 'Ácido Alfa-Naftalenacético (ANA)',
    categoria: 'fitorregulador',
    carenciaDias: 7,
    reingresoHoras: 12,
    dosisSugerida: '20 - 40 g/ha (10 - 20 ppm)',
  },

  // ================= COADYUVANTES =================
  {
    aliases: ['break-thru', 'break thru', 'breakthru'],
    ingredienteActivo: 'Poliéter-polimetilsiloxano copolímero 100%',
    categoria: 'coadyuvante',
    fabricante: 'Evonik / BASF',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '25 - 50 cc/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['silwet', 'silwet l-77'],
    ingredienteActivo: 'Heptametiltrisiloxano polialquileno óxido modificado 100%',
    categoria: 'coadyuvante',
    fabricante: 'UPL / Momentive',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '25 - 50 cc/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['agral', 'agral 90'],
    ingredienteActivo: 'Nonilfenol polietoxilado 90.0%',
    categoria: 'coadyuvante',
    fabricante: 'Syngenta',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '50 - 100 cc/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['inex-a', 'inex a', 'inex'],
    ingredienteActivo: 'Alcohol graso etoxilado + Poliéter siloxano',
    categoria: 'coadyuvante',
    fabricante: 'Cosmocel',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '50 - 100 cc/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['li-700', 'li 700'],
    ingredienteActivo: 'Fosfatidilcolina + Ácido Propiónico 70%',
    categoria: 'coadyuvante',
    fabricante: 'Loveland / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '100 - 250 cc/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['nu-film', 'nu film', 'pinolene'],
    ingredienteActivo: 'Di-1-p-menteno (Resina de pino) 96.0%',
    categoria: 'coadyuvante',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '50 - 100 cc/100 L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['bond', 'tactil', 'lander', 'surfactante', 'acidificante'],
    ingredienteActivo: 'Látex sintético / Alcohol etoxilado / Regulador de pH',
    categoria: 'coadyuvante',
    carenciaDias: 0,
    reingresoHoras: 4,
    dosisSugerida: '50 - 150 cc/100 L agua',
    unidadSugerida: 'Litros',
  },

  // ================= BIOESTIMULANTES KIWI CHILE (FUERA DE LISTADO PLAGUICIDAS SAG) =================
  {
    aliases: ['kelpak', 'ecklonia maxima'],
    nombreComercial: 'Kelpak (Extracto de Algas Ecklonia maxima)',
    ingredienteActivo: 'Extracto de algas marinas Ecklonia maxima (Auxinas y Citoquininas naturales)',
    categoria: 'bioestimulante',
    fabricante: 'BASF / Kelp Products',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante de algas Ecklonia maxima con visado orgánico (0 días carencia, 4h reingreso). Muy usado en kiwi desde inicio de floración hasta cuaja cada 10-12 días para desarrollo radicular, retención y calibre (dilución máx. 1:300).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['stimplex', 'acadian', 'ascophyllum nodosum', 'algamar', 'seaweed', 'marino'],
    nombreComercial: 'Stimplex / Acadian (Ascophyllum nodosum)',
    ingredienteActivo: 'Extracto puro de algas marinas Ascophyllum nodosum',
    categoria: 'bioestimulante',
    fabricante: 'Acadian Plant Health',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante puro de Ascophyllum nodosum (0 días carencia, 4h reingreso, apto manejo orgánico). Potencia floración, cuaja, calibre y tolerancia a estrés térmico e hídrico en kiwi.',
    dosisSugerida: '1.5 - 2.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['qelpo'],
    nombreComercial: 'Qelpo (Triple Extracto de Algas Marinas)',
    ingredienteActivo: 'Extractos puros de Ascophyllum nodosum + Durvillaea potatorum + Ecklonia maxima (Auxinas, Citoquininas, Manitol)',
    categoria: 'bioestimulante',
    fabricante: 'Agri Technovation / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante concentrado de triple alga usado en kiwi en Chile vía fertirriego (4 - 7 L/ha) o foliar (2 - 5 L/ha) para flujos radiculares, cuaja y mitigación de estrés (0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 5.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['kelpura'],
    nombreComercial: 'Kelpura (Extracto Frío Ecklonia maxima)',
    ingredienteActivo: 'Extracto líquido concentrado en frío de Ecklonia maxima (Auxinas naturales)',
    categoria: 'bioestimulante',
    fabricante: 'Agri Technovation / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante foliar y radicular de Ecklonia maxima distribuido por Anasac en Chile; indicado en kiwi en floración, cuaja y calibre (3.0 L/ha; evitar sobreconcentración con >30 °C). 0 días carencia, 4h reingreso.',
    dosisSugerida: '3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['carbofuel'],
    nombreComercial: 'Carbofuel (Algas Pardas + Zn, Mn, P, K)',
    ingredienteActivo: 'Extracto fresco de algas pardas + Compuestos bioactivos + Zn, Mn, P y K',
    composicionFertilizante: 'Extracto de algas pardas + Ortofosfato potásico + Sulfato de Zn y Mn',
    categoria: 'bioestimulante',
    fabricante: 'Agri Technovation / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante metabólico en base a algas pardas y nutrientes (0 días carencia, 4h reingreso; fuera de listado plaguicidas SAG). Usado en kiwi para brotación, floración y llenado de frutos; revisar compatibilidad de mezcla.',
    dosisSugerida: '1.5 - 5.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['release lph', 'release', 'release l ph'],
    nombreComercial: 'Release LPH (Algas + Ácidos Fúlvicos)',
    ingredienteActivo: 'Extracto de algas marinas 10% + Ácido fúlvico 6.1–7.0% + Ácido algínico y Manitol',
    composicionFertilizante: 'Algas marinas 10% p/v + Ác. Fúlvico ~6.5% + Manitol',
    categoria: 'bioestimulante',
    fabricante: 'Agri Technovation / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante líquido radicular vía fertirriego (programa estacional hasta 30 L/ha en 2-4 parcialidades durante flujos de raíces en kiwi). 0 días carencia, 4h reingreso.',
    dosisSugerida: '7.5 - 10.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['basfoliar algae', 'basfoliar algae sl', 'durvillaea'],
    nombreComercial: 'Basfoliar Algae SL (Durvillaea antarctica)',
    ingredienteActivo: 'Extracto de alga chilena Durvillaea antarctica + Auxinas, Citoquininas, Aminoácidos y Micronutrientes',
    composicionFertilizante: 'Alga Durvillaea antarctica + N-P-K + Micronutrientes',
    categoria: 'bioestimulante',
    fabricante: 'COMPO EXPERT',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante foliar indicado en Chile para kiwi desde brotes de 15 cm, crecimiento vegetativo y recuperación de heladas/fiebre de primavera (100-200 cc/100 L o 2 L/ha; 0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 L/ha (100 - 200 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['basfoliar amino', 'basfoliar kelp', 'basfoliar size', 'basfoliar avant', 'basfoliar'],
    nombreComercial: 'Basfoliar Amino / Kelp / Size (Compo Expert)',
    ingredienteActivo: 'L-Aminoácidos libres vegetales + Extracto de algas / Bioestimulante foliar SL',
    categoria: 'bioestimulante',
    fabricante: 'COMPO EXPERT',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Línea bioestimulante Compo Expert (fuera de listado plaguicidas SAG; 0 días carencia, 4h reingreso). Aplicada en kiwi para estrés abiótico, cuaja y calibre; verificar ficha específica de mezcla.',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['greenweed'],
    nombreComercial: 'Greenweed (Ascophyllum nodosum)',
    ingredienteActivo: 'Extracto natural de alga Ascophyllum nodosum (Fitohormonas naturales + Betaínas)',
    categoria: 'bioestimulante',
    fabricante: 'Green Has',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante foliar de Ascophyllum nodosum usado en kiwi desde inicio de brotación, plena floración, cuaja y prevención de estrés térmico estival (200-300 cc/100 L; 0 días carencia).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['algaren', 'algaren twin'],
    nombreComercial: 'Algaren Twin (Ecklonia maxima + Poliaminas)',
    ingredienteActivo: 'Extracto de algas Ecklonia maxima + Aminoácidos y Poliaminas de levadura',
    categoria: 'bioestimulante',
    fabricante: 'Green Has',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante de cuaja, desarrollo radicular y calibre en kiwi (0 días carencia, 4h reingreso). Verificar pH y compatibilidad antes de mezclar con cúpricos.',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['phylgreen'],
    nombreComercial: 'Phylgreen (Extracto Frío Ascophyllum nodosum 100%)',
    ingredienteActivo: 'Extracto puro 100% de Ascophyllum nodosum obtenido en frío (Manitol, Alginatos, Polifenoles)',
    categoria: 'bioestimulante',
    fabricante: 'Tradecorp / Rovensa Next',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante puro 100% de algas marinas (0 días carencia, 4h reingreso). Mejora tolerancia a heladas primaverales, floración, cuaja y calibre en kiwi.',
    dosisSugerida: '1.5 - 2.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['alga 600', 'alga600', 'sargassum'],
    nombreComercial: 'Alga 600 WG (Extracto de Sargassum)',
    ingredienteActivo: 'Extracto soluble enzimático de algas marinas Sargassum (Polisacáridos, Citoquininas, K)',
    composicionFertilizante: 'Extracto de Sargassum + K2O soluble + Materia orgánica',
    categoria: 'bioestimulante',
    fabricante: 'Bioamérica / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante en polvo soluble WG de Sargassum (0 días carencia, 4h reingreso). En kiwi: 0.5-1.0 kg/ha foliar o 2-3 kg/ha vía riego desde brotación a llenado de fruta.',
    dosisSugerida: '0.5 - 1.0 kg/ha foliar (2 - 3 kg/ha riego)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['ecklomax', 'comagro ecklomax'],
    nombreComercial: 'Comagro Ecklomax (Ecklonia maxima)',
    ingredienteActivo: 'Extracto concentrado de algas Ecklonia maxima (Auxinas y Citoquininas naturales)',
    categoria: 'bioestimulante',
    fabricante: 'Comagro',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante de algas Ecklonia maxima utilizado en kiwi en Chile para emisión radicular, floración y cuaja (0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['fitomare'],
    nombreComercial: 'Fitomare (Ascophyllum nodosum + Aminoácidos + NPK)',
    ingredienteActivo: 'Extracto de Ascophyllum nodosum 15% + Aminoácidos libres + N-P-K + Boro y Molibdeno',
    composicionFertilizante: '5.5-3.0-3.5 + Ascophyllum nodosum 15% + B + Mo',
    categoria: 'bioestimulante',
    fabricante: 'Atlántica Agrícola / SQM',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante distribuido por SQM en Chile (200-300 cc/100 L foliar o 2-4 L/ha riego; 0 días carencia, 4h reingreso). Potencia floración, división celular y cuaja en kiwi.',
    dosisSugerida: '2.0 - 4.0 L/ha (200 - 300 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['speedfol marine', 'speedfol algas'],
    nombreComercial: 'Speedfol Marine (Algas Marinas + NPK Foliar)',
    ingredienteActivo: 'Extracto de algas marinas + Macro y micronutrientes bioestimulantes',
    composicionFertilizante: 'Extracto de algas + NPK soluble + Microelementos',
    categoria: 'bioestimulante',
    fabricante: 'SQM (Soquimich Comercial)',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante foliar SQM con extracto de algas para brotación, cuaja y estrés en kiwi (150-300 cc/100 L o 2-3 L/ha; 0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['goemar', 'goemar bm 86', 'bm 86', 'bm86'],
    nombreComercial: 'Goemar / BM-86 (Filtrado Crema Ascophyllum + B, Mg, Mo)',
    ingredienteActivo: 'Filtrado crema de Ascophyllum nodosum (Oligosacáridos/Laminarina) + Boro, Magnesio y Molibdeno',
    composicionFertilizante: 'Filtrado Ascophyllum nodosum + N + MgO + B + Mo',
    categoria: 'bioestimulante',
    fabricante: 'UPL / Goëmar',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante de prefloración, floración y cuaja en kiwi (200-300 cc/100 L o 2-3 L/ha; 0 días carencia, 4h reingreso). Revisar compatibilidad con aceites y cúpricos.',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['maxicrop'],
    nombreComercial: 'Maxicrop (Extracto de Algas + Microelementos)',
    ingredienteActivo: 'Extracto puro de algas Ascophyllum nodosum + Micronutrientes quelatados (Fe, Mg, Zn, Mo)',
    categoria: 'bioestimulante',
    fabricante: 'Maxicrop / Agrhusa',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante orgánico de algas marinas para floración, amarre y tolerancia a estrés abiótico en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '0.5 - 1.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['megafol'],
    nombreComercial: 'Megafol (Antiestrés / Heladas)',
    ingredienteActivo: 'Aminoácidos vegetales + Glicina Betaína + Extracto de Ascophyllum nodosum',
    composicionFertilizante: '3.0-0-8.0 + Aminoácidos + Betaínas + Ascophyllum',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante antiestrés referente en Chile para heladas primaverales, golpes de calor, sequía y recuperación de fitotoxicidad en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['isabion'],
    nombreComercial: 'Isabion (Aminoácidos Libres)',
    ingredienteActivo: 'Aminoácidos libres y péptidos de cadena corta (N 10%)',
    composicionFertilizante: '10-0-0 + 62.5% Aminoácidos y Péptidos',
    categoria: 'bioestimulante',
    fabricante: 'Syngenta',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante de aminoácidos y péptidos usado en kiwi durante brotación, floración y post-heladas/estrés (2-3 L/ha; 0 días carencia, 4h reingreso; evitar mezcla con cobres/aceites).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['kendal'],
    nombreComercial: 'Kendal (Bioinductor de Defensas)',
    ingredienteActivo: 'Oligosacáridos + Saponinas vegetales + L-Glutatión (Bioinductor)',
    composicionFertilizante: '3.5-0-15.5 + Oligosacáridos + Glutatión',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante inductor de defensas endógenas en kiwi para vigor ante estrés ambiental y presión sanitaria (0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['radifarm'],
    nombreComercial: 'Radifarm (Enraizante)',
    ingredienteActivo: 'Polisacáridos + Aminoácidos + Saponinas + Betaínas + Zn quelatado (Enraizante)',
    composicionFertilizante: '3.0-0-8.0 + Zn EDTA + Polisacáridos y Betaínas',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Enraizante líquido para establecimiento y reactivación radicular en fertirriego de kiwi (3-5 L/ha; 0 días carencia, 4h reingreso).',
    dosisSugerida: '3.0 - 5.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['terra-sorb', 'terrasorb', 'terra sorb', 'terrasorb foliar', 'terra-sorb foliar', 'terrasorb complex'],
    nombreComercial: 'Terra-Sorb Foliar / Complex (L-Aminoácidos)',
    ingredienteActivo: 'L-α-Aminoácidos libres de hidrólisis enzimática + B, Mn, Zn y Microelementos',
    composicionFertilizante: 'Aminoácidos libres 9.3–20% + N orgánico + Microelementos',
    categoria: 'bioestimulante',
    fabricante: 'Bioibérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante enzimático antiestrés (heladas, calor, trasplante y cuaja) en kiwi (0 días carencia, 4h reingreso; confirmar compatibilidad con cúpricos).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['aminoquelant', 'aminoquelant k', 'aminoquelant ca', 'aminoquelant b', 'aminoterra'],
    nombreComercial: 'Aminoquelant (L-Aminoácidos + Nutrientes)',
    ingredienteActivo: 'L-α-Aminoácidos libres + Nutrientes quelatados/complejados (Ca, B, Mg, K o Minors)',
    composicionFertilizante: 'L-Aminoácidos libres + K2O / Ca / B / Mg según formulación',
    categoria: 'bioestimulante',
    fabricante: 'Bioibérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante nutricional foliar para etapas de cuaja, firmeza y llenado en kiwi (0 días carencia, 4h reingreso). Verificar variante (K, Ca, Minors) en bodega.',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['duoforte', 'duoforte ft', 'duo forte', 'duo forte ft'],
    nombreComercial: 'DuoForte FT (Bacillus + Bacteriófagos)',
    ingredienteActivo: 'Bacillus velezensis cepa ExBc1 + Bacteriófagos Autographiviridae (ExR101, ExC102, ExD103)',
    categoria: 'bioestimulante',
    fabricante: 'Exacta BioScience / Bio Insumos Nativa',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante microbiano foliar SC usado en kiwi (fuera de listado plaguicidas SAG; 0 días carencia, 4h reingreso). Incompatible con cobres, antibióticos y mancozeb; verificar compatibilidad antes de mezclar.',
    dosisSugerida: '100 - 150 mL/hL',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['bioadvance kw', 'bioadvance', 'bio advance kw', 'bio advance', 'ghunavirus'],
    nombreComercial: 'BioAdvance KW (Trichoderma + Bacillus + Ghunavirus)',
    ingredienteActivo: 'Trichoderma atroviride AA218 + Bacillus velezensis G0524 + Ghunavirus',
    categoria: 'bioestimulante',
    fabricante: 'Agroadvance',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante microbiano WP formulado específicamente para Kiwi en Chile (fuera de listado plaguicidas SAG; 0 días carencia, 4h reingreso). No mezclar con cobres, antibióticos ni fungicidas sintéticos.',
    dosisSugerida: '200 - 300 g/hL (1 kg/ha)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['taniri', 'taniri wp', 'pseudomonas protegens'],
    nombreComercial: 'Taniri WP (Pseudomonas protegens)',
    ingredienteActivo: 'Pseudomonas protegens cepas ChC7 y CA2 (Bioestimulante Elicitor)',
    categoria: 'bioestimulante',
    fabricante: 'Bio Insumos Nativa',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante/elicitor microbiano WP con visado orgánico SAG recomendado en kiwi para tolerancia a estrés abiótico (0 días carencia, sin LMR; evitar mezcla con cobres o antibióticos).',
    dosisSugerida: '1.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['fitobac', 'fitobac kiwi', 'kiwiphage', 'bacteriofagos'],
    nombreComercial: 'FitoBac KIWI (Bacteriófagos / Consorcio Foliar)',
    ingredienteActivo: 'Consorcio de Bacteriófagos específicos para kiwi / Microorganismos benéficos foliares',
    categoria: 'elicitor_psa',
    fabricante: 'Exacta BioScience',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwi: false,
    autorizadoKiwiDetalle:
      'Bioinsumo biotecnológico de bacteriófagos para kiwi en Chile (fuera de listado general SAG; 0 días carencia, 4h reingreso). No mezclar con bactericidas, cobres o antibióticos.',
    dosisSugerida: '1.0 - 2.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['fitoroot', 'fito root'],
    nombreComercial: 'FitoRoot (Consorcio Microbiano Radicular)',
    ingredienteActivo: 'Bacillus velezensis / PGPR encapsulado promotor de raíces',
    categoria: 'bioestimulante',
    fabricante: 'Agroadvance / Exacta BioScience',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwi: false,
    autorizadoKiwiDetalle:
      'Bioestimulante microbiano radicular para kiwi vía fertirriego/drench (0 días carencia, 4h reingreso). Evitar aplicación simultánea con bactericidas o fungicidas de suelo.',
    dosisSugerida: '1.0 - 2.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['centeon max', 'centeon'],
    nombreComercial: 'Centeon Max (Consorcio Trichoderma + Bacillus)',
    ingredienteActivo: 'Consorcio microbiano Trichoderma spp. + Bacillus spp. promotor de raíces',
    categoria: 'bioestimulante',
    fabricante: 'Bio Insumos Nativa',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Consorcio biológico radicular usado en kiwi vía riego/drench (0 días carencia, 4h reingreso). No mezclar en estanque con fungicidas o bactericidas.',
    dosisSugerida: '1.0 - 2.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['vitasoil'],
    nombreComercial: 'Vitasoil (Regenerador Biológico Rizosférico)',
    ingredienteActivo: 'Consorcio de microorganismos rizosféricos fijadores de N y solubilizadores de P',
    categoria: 'bioestimulante',
    fabricante: 'Symborg / Corteva',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante probiótico de suelo vía fertirriego para activar rizósfera y absorción nutricional en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '1.0 - 2.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['biolife expert', 'biolife', 'biolife expert foliar'],
    nombreComercial: 'BioLife Expert / Foliar (Consorcio Fúngico Orgánico)',
    ingredienteActivo: 'Consorcio biológico de hongos benéficos (Metarhizium / Beauveria / Lecanicillium / Paecilomyces)',
    categoria: 'bioestimulante',
    fabricante: 'ADAMA Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Consorcio biológico autorizado orgánico SAG en Chile para suelo (250-500 g/ha) o foliar (0.25-0.5 kg/ha) en kiwi (0 días carencia, sin LMR; evitar mezcla directa con fungicidas).',
    dosisSugerida: '0.25 - 0.5 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['resisgard'],
    nombreComercial: 'Resisgard (Bioactivador Inmunológico Vegetal)',
    ingredienteActivo: 'Complejo bioestimulante activador de defensas naturales e inmunidad vegetal',
    categoria: 'bioestimulante',
    fabricante: 'Bioamérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante recomendado en kiwi en Chile vía riego (4 L/ha sobre raíces activas) para reforzar la respuesta inmunológica ante estrés biótico y abiótico (0 días carencia, 4h reingreso).',
    dosisSugerida: '4.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['vintac', 'vintac 80sp', 'vintac 80 sp', 'vintac sp'],
    nombreComercial: 'Vintac 80 SP (L-Aminoácidos Vegetales 82%)',
    ingredienteActivo: 'L-Aminoácidos libres de origen vegetal 82% p/p (Polvo Soluble SP)',
    composicionFertilizante: 'L-Aminoácidos vegetales 82% p/p + Nitrógeno orgánico 13%',
    categoria: 'bioestimulante',
    fabricante: 'Bioamérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante vegetal en polvo soluble (0 días carencia, 4h reingreso). En kiwi favorece recuperación ante heladas, estrés hídrico/térmico y mejor asimilación foliar.',
    dosisSugerida: '0.5 - 1.5 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['zoberaminol', 'zoberaminol 80sp', 'zoberaminol 80 sp'],
    nombreComercial: 'Zoberaminol 80 SP (L-Aminoácidos 80%)',
    ingredienteActivo: 'L-Aminoácidos libres solubles 80% p/p (Polvo Soluble SP)',
    composicionFertilizante: 'Aminoácidos libres 80% p/p + Nitrógeno orgánico 12.8%',
    categoria: 'bioestimulante',
    fabricante: 'Bioamérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante sólido de aminoácidos libres solubles para estrés abiótico, brotación y cuaja en kiwi (0 días carencia, 4h reingreso). Revisar compatibilidad con cobres.',
    dosisSugerida: '0.5 - 1.5 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['delfan', 'delfan plus'],
    nombreComercial: 'Delfan Plus (L-α-Aminoácidos 24%)',
    ingredienteActivo: 'L-α-Aminoácidos libres 24% p/v de hidrólisis enzimática',
    composicionFertilizante: 'L-α-Aminoácidos libres 24% p/v + N total 9% p/v',
    categoria: 'bioestimulante',
    fabricante: 'Tradecorp / Rovensa Next',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante enzimático antiestrés térmico, hídrico y post-heladas en kiwi (0 días carencia, 4h reingreso). Evitar mezcla con aceites minerales o cobres sin prueba previa.',
    dosisSugerida: '1.5 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['trainer'],
    nombreComercial: 'Trainer (Péptidos + L-Aminoácidos Vegetales)',
    ingredienteActivo: 'Aminoácidos y Péptidos de origen vegetal 31% (Hidrólisis enzimática)',
    composicionFertilizante: 'Péptidos y Aminoácidos vegetales 31% + N orgánico 5%',
    categoria: 'bioestimulante',
    fabricante: 'Hello Nature / Italpollina',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante 100% vegetal apto agricultura orgánica (0 días carencia, 4h reingreso). Mejora fotosíntesis, calibre y recuperación de estrés en kiwi.',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['siapton', 'siapton 10l'],
    nombreComercial: 'Siapton (Aminoácidos y Péptidos)',
    ingredienteActivo: 'Aminoácidos y Péptidos totales 54% p/v (N orgánico bioestimulante)',
    composicionFertilizante: 'Nitrógeno orgánico 8.5% p/p + Aminoácidos y Péptidos 54% p/v',
    categoria: 'bioestimulante',
    fabricante: 'Isagro / UPL',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante clásico de aminoácidos y péptidos usado en kiwi en brotación, floración y post-heladas (0 días carencia, 4h reingreso; evitar mezcla con cobres/azufre).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['naturamin', 'naturamin wsp', 'naturamin-wsp'],
    nombreComercial: 'Naturamin WSP (L-Aminoácidos Libres 80%)',
    ingredienteActivo: 'L-Aminoácidos libres de alto contenido en prolina y serina 80% p/p',
    composicionFertilizante: 'Aminoácidos libres 80% p/p + N orgánico 12.8%',
    categoria: 'bioestimulante',
    fabricante: 'Daymsa / Tattersall Agroinsumos',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante sólido soluble antiestrés hídrico, térmico y salino en kiwi (0 días carencia, 4h reingreso). Revisar compatibilidad de mezcla.',
    dosisSugerida: '0.5 - 1.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['aminomax'],
    nombreComercial: 'Aminomax (Aminoácidos Libres + NPK)',
    ingredienteActivo: 'Aminoácidos libres vegetales 10% p/p (11% p/v) + N-P-K',
    composicionFertilizante: '3-1-1 + Aminoácidos libres 10% p/p',
    categoria: 'bioestimulante',
    fabricante: 'Anasac Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante Anasac a base de aminoácidos vegetales para recuperación de estrés y vigor en kiwi: 200-300 cc/100 L foliar o 2-8 L/ha vía riego (0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 5.0 L/ha (200 - 300 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['humiforte'],
    nombreComercial: 'Humiforte (Oligopéptidos + Aminoácidos + NPK)',
    ingredienteActivo: 'Aminoácidos libres 3% + Oligopéptidos de bajo peso molecular + N-P-K',
    composicionFertilizante: '6.4-3.5-5.8 + Aminoácidos + Oligopéptidos',
    categoria: 'bioestimulante',
    fabricante: 'Inagrosa / UPL',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante metabólico foliar (100 cc/hL) y fertirriego (2-3.5 L/ha) para brotación, recuperación de heladas y llenado de fruta en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 3.5 L/ha (100 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['citofour'],
    nombreComercial: 'Citofour (Bioestimulante Calibre División Celular)',
    ingredienteActivo: 'L-Aminoácidos vegetales + Fósforo + Potasio (Promotor división celular)',
    composicionFertilizante: 'L-Aminoácidos + P2O5 + K2O',
    categoria: 'bioestimulante',
    fabricante: 'Bioamérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante no microbiano Bioamérica indicado en kiwi vía foliar (0.25-0.5 L/ha) en post-cuaja y crecimiento de fruto para estimular división celular y calibre (0 días carencia, 4h reingreso).',
    dosisSugerida: '0.25 - 0.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['bioradicante', 'bioradicante wg'],
    nombreComercial: 'Bioradicante (L-Aminoácidos Enraizante)',
    ingredienteActivo: 'L-Aminoácidos libres específicos + Microelementos promotores radiculares',
    composicionFertilizante: 'L-Aminoácidos libres + N + Micronutrientes',
    categoria: 'bioestimulante',
    fabricante: 'Bioamérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Enraizante Bioamérica recomendado en kiwi vía fertirriego (5 L/ha) en plantaciones nuevas o flujos activos de raíces para mejorar densidad radicular y mitigar asfixia/estrés (0 días carencia).',
    dosisSugerida: '5.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['aminocup'],
    nombreComercial: 'Aminocup (Complejo Aminoácidos Bioestimulante)',
    ingredienteActivo: 'L-Aminoácidos libres vegetales + Micronutrientes bioactivos',
    categoria: 'bioestimulante',
    fabricante: 'Bioamérica',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante foliar de aminoácidos Bioamérica para recuperación metabólica y estrés en frutales de kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '1.5 - 2.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['aminocat', 'aminocat 30', 'aminocat ca'],
    nombreComercial: 'Aminocat 30 (L-Aminoácidos Libres 30%)',
    ingredienteActivo: 'L-Aminoácidos libres 30% + Nitrógeno orgánico',
    composicionFertilizante: '3-0-0 + L-Aminoácidos libres 30%',
    categoria: 'bioestimulante',
    fabricante: 'Atlántica Agrícola / SQM',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante de aminoácidos libres de alta solubilidad para estrés abiótico, cuaja y desarrollo vegetativo en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '1.5 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['ruter aa', 'ruter'],
    nombreComercial: 'Ruter AA (Enraizante Aminoácidos + NPK + Micros)',
    ingredienteActivo: 'Aminoácidos libres 7–8.4% (Arginina y Metionina) + N-P-K + Fe, Mn, Zn y Mo quelatados',
    composicionFertilizante: '5.5-5.0-3.5 + Aminoácidos 7% + Fe/Mn/Zn/Mo',
    categoria: 'bioestimulante',
    fabricante: 'Tradecorp / Rovensa Next',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante radicular vía fertirriego (3-6 L/ha) desde salida de receso y plantación para emitir raíces nuevas en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '3.0 - 6.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['raiza', 'raiza mix'],
    nombreComercial: 'Raiza Mix (Aminoácidos + Ascophyllum Enraizante)',
    ingredienteActivo: 'Aminoácidos libres 10.7% + Extracto de Ascophyllum nodosum + N 4% + Materia Orgánica 36%',
    composicionFertilizante: '4-0-0 + Aminoácidos 10.7% + Ascophyllum nodosum',
    categoria: 'bioestimulante',
    fabricante: 'Daymsa / Tattersall Agroinsumos',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Enraizante vía fertirriego (5 L/ha al inicio del ciclo en frutales de kiwi; 0 días carencia, 4h reingreso) que activa rizogénesis y vigor inicial.',
    dosisSugerida: '4.0 - 5.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['codamin', 'codamin radicular'],
    nombreComercial: 'Codamin Radicular (Aminoácidos + P + K)',
    ingredienteActivo: 'L-Aminoácidos vegetales específicos + Fósforo y Potasio radicular',
    composicionFertilizante: 'Aminoácidos vegetales + P2O5 + K2O',
    categoria: 'bioestimulante',
    fabricante: 'Sustane / Coda Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante radicular y antiestrés vía fertirriego (5-10 L/ha por aplicación en brotación y crecimiento de fruto en kiwi; 0 días carencia, 4h reingreso).',
    dosisSugerida: '5.0 - 10.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['kaliter', 'kaliter gb30', 'gb30', 'glicina betaina'],
    nombreComercial: 'Kaliter GB30 (Glicina Betaína 30% Antiestrés)',
    ingredienteActivo: 'Glicina Betaína natural osmoprotectora 30–35% + Nitrógeno orgánico 6.5%',
    composicionFertilizante: 'Glicina Betaína 30-35% + N orgánico 6.5%',
    categoria: 'bioestimulante',
    fabricante: 'Agrostock / Martínez y Valdivieso / Agribalance',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Osmoprotector natural de Glicina Betaína para golpes de calor, estrés hídrico y radiación solar en kiwi (250-500 cc/hL o 2.5-5.0 L/ha; 0 días carencia, 4h reingreso).',
    dosisSugerida: '2.5 - 5.0 L/ha (250 - 500 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['beta protect', 'betaprotect', 'glimax'],
    nombreComercial: 'Beta Protect / Glimax (Glicina Betaína Osmoprotectora)',
    ingredienteActivo: 'Glicina Betaína natural concentrada (Osmoprotector celular)',
    composicionFertilizante: 'Glicina Betaína + Nitrógeno orgánico',
    categoria: 'bioestimulante',
    fabricante: 'Copeval / Varios',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante osmoprotector contra golpe de calor, deshidratación estival y aborto frutal en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 4.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['fertiactyl', 'fertiactil', 'fertiactyl gz', 'fertiactyl radical', 'complejo gza'],
    nombreComercial: 'Fertiactyl GZ / Radical (Complejo GZA Timac Agro)',
    ingredienteActivo: 'Complejo GZA (Glicina Betaína + Zeatina natural + Ácidos Húmicos y Fúlvicos)',
    composicionFertilizante: 'Complejo GZA + N-P-K según formulación',
    categoria: 'bioestimulante',
    fabricante: 'Timac Agro Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante radicular y antiestrés de Timac Agro para flujos de raíces, estrés salino/hídrico y activación de brotes en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '3.0 - 5.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['yaravita biotrac', 'biotrac', 'yaraamplix', 'yara amplix', 'biotryg'],
    nombreComercial: 'YaraVita Biotrac / YaraAmplix (Tecnología BIOTRYG)',
    ingredienteActivo: 'Compuestos bioactivos vegetales (BIOTRYG) + Aminoácidos + B, Zn y Nutrientes foliares',
    composicionFertilizante: 'Complejo bioactivo BIOTRYG + N + K2O + B + Zn',
    categoria: 'bioestimulante',
    fabricante: 'Yara Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante Yara para salida de receso, brote activo y mitigación de estrés abiótico en kiwi (2-3 L/ha; 0 días carencia, 4h reingreso).',
    dosisSugerida: '2.0 - 3.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['vitazyme'],
    nombreComercial: 'Vitazyme (Brassinoesteroides + Triacontanol + Vitaminas)',
    ingredienteActivo: 'Brassinoesteroides + Triacontanol + Vitaminas del complejo B + Cofactores metabólicos',
    categoria: 'bioestimulante',
    fabricante: 'Vital Earth / AFIPA Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante metabólico no microbiano aplicado en programas de 2-4 aplicaciones en kiwi (1.0 L/ha) desde floración/cuaja hasta llenado para calibre, uniformidad y condición de pedicelo.',
    dosisSugerida: '1.0 L/ha (50 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['stimulate', 'stoller stimulate', 'stimulate fruit sizer', 'fruit sizer'],
    nombreComercial: 'Stimulate / Fruit Sizer (Citoquinina + GA3 + IBA)',
    ingredienteActivo: 'Complejo bioestimulante tri-hormonal (Kinetina/Citoquinina + Ác. Giberélico + Ác. Indolbutírico)',
    categoria: 'bioestimulante',
    fabricante: 'Stoller Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante Stoller para división celular, enraizamiento, cuaja y crecimiento de fruto en kiwi (0.5-1.0 L/ha; Fruit Sizer 0.25-0.5 L/ha). Verificar dosis y ventana fenológica.',
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['bio-hold', 'biohold', 'bio hold'],
    nombreComercial: 'Bio-Hold (Modulador de Etileno y Cuaja)',
    ingredienteActivo: 'Cofactores reguladores moduladores de etileno + Micronutrientes (Zn, B, Mo, Co)',
    composicionFertilizante: 'Cofactores antietileno + Zn + B + Mo + Co',
    categoria: 'bioestimulante',
    fabricante: 'Stoller Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante Stoller para reducir síntesis de etileno, evitar aborto floral y mejorar retención/cuaja de frutos (0 días carencia, 4h reingreso). Revisar etiqueta local.',
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['agriful'],
    nombreComercial: 'Agriful (Ácidos Fúlvicos 25% + Materia Orgánica)',
    ingredienteActivo: 'Ácidos fúlvicos líquidos 25% p/p + Materia orgánica 45% + N-P-K (4.5-1-1)',
    composicionFertilizante: '4.5-1-1 + Ácidos fúlvicos 25% + M.O. 45%',
    categoria: 'bioestimulante',
    fabricante: 'Agritecno Fertilizantes',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante húmico-fúlvico vía fertirriego en frutales (7-10 L/ha desde inicio de temporada cada 15-30 días) para activar microbiota y absorción radicular en kiwi.',
    dosisSugerida: '7.0 - 10.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['sugar fulvic', 'sugarfulvic'],
    nombreComercial: 'Sugar Fulvic (Ácidos Fúlvicos + Azúcares/Oligosacáridos)',
    ingredienteActivo: 'Ácidos fúlvicos altamente solubles + Extractos ricos en azúcares bioasimilables',
    composicionFertilizante: 'Ácidos fúlvicos + Extracto orgánico de carbono asimilable',
    categoria: 'bioestimulante',
    fabricante: 'Nutrifert / Especialidades Chile',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante para activar microbiología de suelo y translocación de fotoasimilados/Brix en llenado y maduración de kiwi (200-300 cc/hL foliar o 2-5 L/ha riego; 0 días carencia).',
    dosisSugerida: '2.0 - 5.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['siliforce', 'barrier', 'silicio foliar', 'acido ortosilicico', 'silicato de potasio'],
    nombreComercial: 'Siliforce / Barrier (Silicio Bioasimilable)',
    ingredienteActivo: 'Ácido ortosilícico estabilizado / Silicio soluble + Calcio y Potasio',
    composicionFertilizante: 'Silicio soluble (SiO2) + Ca / K según formulación',
    categoria: 'bioestimulante',
    fabricante: 'Agro-Solutions / Cosmocel / Varios',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Bioestimulante estructural de silicio que refuerza pared celular, firmeza de fruto, resistencia a patógenos/insectos y reduce transpiración en verano en kiwi (0 días carencia, 4h reingreso).',
    dosisSugerida: '1.0 - 2.5 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['crop-set', 'cropset', 'agro-mos', 'agromos', 'alltech'],
    nombreComercial: 'Crop-Set / Agro-Mos (Extractos Vegetales + Fermentación)',
    ingredienteActivo: 'Extractos vegetales fermentados + Manano-oligosacáridos + Cu, Mn y Fe quelatados',
    categoria: 'bioestimulante',
    fabricante: 'Alltech Crop Science',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bioestimulante metabólico e inductor de defensas para vigor, cuaja y uniformidad en frutales de kiwi (0 días carencia, 4h reingreso). Revisar compatibilidad si contiene micronutrientes.',
    dosisSugerida: '0.5 - 1.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['mycoapply', 'myco apply', 'endosmart', 'mycoapply endosmart', 'mycoapply dr'],
    nombreComercial: 'MycoApply EndoSmart / DR (Hongos Micorrícicos)',
    ingredienteActivo: 'Endomicorrizas arbusculares (Glomus intraradices, G. mosseae, G. aggregatum, G. etunicatum) + Kelp y Húmicos',
    categoria: 'bioestimulante',
    fabricante: 'Mycorrhizal Applications / Sumitomo Chemical',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Inoculante biológico de micorrizas arbusculares para expansión radicular, absorción de fósforo/agua y tolerancia a estrés en kiwi (0 días carencia; evitar fungicidas sistémicos al suelo en la ventana de inoculación).',
    dosisSugerida: '0.5 - 2.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['aegis', 'aegis irriga', 'aegis sym', 'micorrizas aegis', 'rhizoglomus'],
    nombreComercial: 'Aegis Irriga / Sym Gel (Micorrizas Arbusculares)',
    ingredienteActivo: 'Hongos micorrícicos arbusculares (Rhizoglomus irregularis BEG 72 + Funneliformis mosseae BEG 234)',
    categoria: 'bioestimulante',
    fabricante: 'Atens / Italpollina / In-pacta',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Inoculante micorrícico soluble para fertirriego/establecimiento en kiwi (0 días carencia). Expande exploración radicular, mejora eficiencia de fósforo y resiliencia frente a Phytophthora/asfixia.',
    dosisSugerida: '1.0 - 2.0 kg/ha',
    unidadSugerida: 'Kg',
  },

  // ================= ENMIENDAS & PROTECTORES SOLARES =================
  {
    aliases: ['yeso', 'yeso agricola', 'sulfato de calcio', 'sopical', 'gypsum'],
    nombreComercial: 'Yeso Agrícola (Sulfato de Calcio)',
    ingredienteActivo: 'Sulfato de Calcio Dihidratado (CaSO4·2H2O) 90–95%',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '500 - 1500 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['cal', 'cal agricola', 'carbonato de calcio', 'calcita'],
    nombreComercial: 'Cal Agrícola (Carbonato de Calcio)',
    ingredienteActivo: 'Carbonato de Calcio (CaCO3) 90–98%',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '500 - 1500 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['dolomita', 'cal dolomitica'],
    nombreComercial: 'Dolomita (Carbonato de Ca y Mg)',
    ingredienteActivo: 'Carbonato de Calcio y Magnesio (CaMg(CO3)2)',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '500 - 1200 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['azufre agricola', 'azufre elemental', 'azufre suelo', 'azufre granular', 'tiger 90'],
    ingredienteActivo: 'Azufre Elemental (S) 90.0% - 99.0%',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
    dosisSugerida: '150 - 400 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['acido humico', 'acidos humicos', 'humic', 'leonardita', 'powhumus', 'humita', 'blackjak'],
    nombreComercial: 'Ácidos Húmicos y Fúlvicos (Powhumus / Blackjak)',
    ingredienteActivo: 'Ácidos Húmicos y Fúlvicos de Leonardita (Extracto Húmico Total)',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '2.0 - 5.0 kg/ha (fertirriego)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['compost', 'guano', 'humus de lombriz', 'bocashi'],
    ingredienteActivo: 'Materia Orgánica Estabilizada + Ácidos Húmicos y Microbiología Benéfica',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
    dosisSugerida: '5 - 15 ton/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['surround', 'surround wp', 'caolin', 'kaolin', 'pantalla solar caolin'],
    nombreComercial: 'Surround WP (Protector Solar Caolín 95%)',
    ingredienteActivo: 'Caolín Calcinado (Silicato de Aluminio Hidratado) 95.0%',
    categoria: 'enmienda',
    fabricante: 'Tessenderlo Kerley / Agroinsumos',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Protector solar mineral reflectante (caolín calcinado, visación orgánica) para reducir golpe de sol y estrés térmico en kiwi. Sin residuo plaguicida.',
    dosisSugerida: '25 - 50 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['protector solar', 'bloqueador solar', 'purshade', 'screen duo', 'reflect', 'carbonato de calcio micronizado'],
    nombreComercial: 'Protector Solar Carbonato de Calcio (Purshade / Screen)',
    ingredienteActivo: 'Carbonato de Calcio Micronizado Reflectante (Bloqueador Solar)',
    categoria: 'enmienda',
    fabricante: 'NovaSource / Varios',
    carenciaDias: 0,
    reingresoHoras: 4,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Barrera mineral reflectante contra golpe de sol y daño térmico en fruta/follaje de kiwi (fuera de listado plaguicidas SAG).',
    dosisSugerida: '15 - 25 L/ha',
    unidadSugerida: 'Litros',
  },

  // ================= FERTILIZANTES COMUNES =================
  {
    aliases: ['nitrato de calcio', 'calcinit', 'yara calcinit', 'tropicote'],
    nombreComercial: 'Nitrato de Calcio Soluble (Calcinit)',
    ingredienteActivo: 'Nitrato de Calcio (N 15.5% + CaO 26.5%)',
    composicionFertilizante: '15.5-0-0 + 26.5 CaO',
    categoria: 'fertilizante',
    fabricante: 'Yara / SQM',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '50 - 80 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['nitrato de potasio', 'ultrasol k', 'multi-k', 'krista k'],
    nombreComercial: 'Nitrato de Potasio (Ultrasol K / Multi-K)',
    ingredienteActivo: 'Nitrato de Potasio (13-0-46)',
    composicionFertilizante: '13-0-46 (13% N-NO3 + 46% K2O)',
    categoria: 'fertilizante',
    fabricante: 'SQM / Haifa / Yara',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '30 - 60 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['urea', 'urea granulada', 'urea perlada'],
    ingredienteActivo: 'Urea Agrícola (N 46%)',
    composicionFertilizante: '46-0-0 (46% Nitrógeno Ureico)',
    categoria: 'fertilizante',
    dosisSugerida: '40 - 80 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['sulfato de amonio', 'sam'],
    ingredienteActivo: 'Sulfato de Amonio (21-0-0 + 24S)',
    composicionFertilizante: '21-0-0 + 24 S (21% N-NH4 + 24% S)',
    categoria: 'fertilizante',
    dosisSugerida: '50 - 100 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['map', 'fosfato monoamonico', 'ultrasol map', 'krista map'],
    ingredienteActivo: 'Fosfato Monoamónico Soluble (12-61-0)',
    composicionFertilizante: '12-61-0 (12% N-NH4 + 61% P2O5)',
    categoria: 'fertilizante',
    fabricante: 'SQM / Yara',
    dosisSugerida: '20 - 40 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['dap', 'fosfato diamonico'],
    ingredienteActivo: 'Fosfato Diamónico Granulado (18-46-0)',
    composicionFertilizante: '18-46-0 (18% N + 46% P2O5)',
    categoria: 'fertilizante',
    dosisSugerida: '50 - 100 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['sulfato de potasio', 'sop', 'ultrasol sop', 'krista sop'],
    nombreComercial: 'Sulfato de Potasio Soluble (SOP)',
    ingredienteActivo: 'Sulfato de Potasio Soluble (0-0-50 + 18S)',
    composicionFertilizante: '0-0-50 + 18 S (50% K2O + 18% S)',
    categoria: 'fertilizante',
    fabricante: 'SQM / Yara',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '40 - 60 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['cloruro de potasio', 'kcl', 'muriato de potasio'],
    ingredienteActivo: 'Cloruro de Potasio (0-0-60)',
    composicionFertilizante: '0-0-60 (60% K2O)',
    categoria: 'fertilizante',
    dosisSugerida: '50 - 100 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['nitrato de magnesio', 'magnisal', 'krista mg'],
    nombreComercial: 'Nitrato de Magnesio (Magnisal)',
    ingredienteActivo: 'Nitrato de Magnesio Hexahidratado (11-0-0 + 15.8 MgO)',
    composicionFertilizante: '11-0-0 + 15.8 MgO',
    categoria: 'fertilizante',
    fabricante: 'Haifa / Yara',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '25 - 50 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['sulfato de magnesio', 'epsomita', 'kieserita', 'ultrasol mg'],
    nombreComercial: 'Sulfato de Magnesio / Kieserita',
    ingredienteActivo: 'Sulfato de Magnesio Heptahidratado (16 MgO + 32 SO3)',
    composicionFertilizante: '0-0-0 + 16 MgO + 13 S',
    categoria: 'fertilizante',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '30 - 60 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['boro etanolamina', 'bortrac', 'folibor', 'boro liquido'],
    nombreComercial: 'Boro Etanolamina / Bortrac (Boro Foliar)',
    ingredienteActivo: 'Boro Etanolamina 11% - 15% p/v (Boro Foliar Líquido)',
    composicionFertilizante: 'B 11% - 15% p/v (Floración y Cuaja)',
    categoria: 'fertilizante',
    fabricante: 'Yara / SQM / Varios',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '1.0 - 2.0 L/ha',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['solubor', 'borax', 'octaborato', 'acido borico', 'borsat'],
    nombreComercial: 'Solubor / Octaborato de Sodio (B 20.5%)',
    ingredienteActivo: 'Octaborato Disódico Tetrahidratado / Boro Soluble (B 20.5%)',
    composicionFertilizante: 'B 20.5% soluble (Boro foliar / suelo)',
    categoria: 'fertilizante',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '1.0 - 2.0 kg/ha foliar (5 - 10 kg/ha riego)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['sulfato de zinc', 'zinc quelatado', 'quelato de zinc'],
    nombreComercial: 'Quelato / Sulfato de Zinc (Zn)',
    ingredienteActivo: 'Sulfato / Quelato de Zinc (Zn)',
    composicionFertilizante: 'Zn 22% - 35% (Zinc + Azufre)',
    categoria: 'fertilizante',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '1.0 - 2.0 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['sequestrene', 'quelato de hierro', 'hierro eddha', 'ferrostrene', 'fe eddha'],
    nombreComercial: 'Quelato de Hierro EDDHA 6% (Sequestrene)',
    ingredienteActivo: 'Hierro Quelatado EDDHA 6.0% (Isómero orto-orto)',
    composicionFertilizante: 'Fe EDDHA 6.0% soluble',
    categoria: 'fertilizante',
    fabricante: 'Syngenta',
    carenciaDias: 0,
    reingresoHoras: 0,
    fuenteCatalogo: 'kiwi_no_sag',
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    dosisSugerida: '5 - 15 kg/ha (fertirriego)',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['ultrasol multiproposito', 'kristalon', 'hakaphos', '18-18-18'],
    ingredienteActivo: 'NPK Completo Balanceado + Microelementos Quelatados',
    composicionFertilizante: '18-18-18 + 2 MgO + B, Cu, Fe, Mn, Mo, Zn',
    categoria: 'fertilizante',
    dosisSugerida: '20 - 40 kg/ha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['basacote', 'osmocote', 'multicote'],
    ingredienteActivo: 'NPK de Liberación Controlada Recubierto + Microelementos',
    composicionFertilizante: '16-8-12 + 2 MgO + Microelementos',
    categoria: 'fertilizante',
    dosisSugerida: '40 - 80 g/planta',
    unidadSugerida: 'Kg',
  },
  {
    aliases: ['acido fosforico'],
    ingredienteActivo: 'Ácido Fosfórico Agrícola 75% - 85% (P2O5 54-61%)',
    composicionFertilizante: '0-54-0 / 0-61-0 (Fertirriego + Acidificante)',
    categoria: 'fertilizante',
    dosisSugerida: '10 - 25 L/ha (fertirriego)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['acido nitrico'],
    ingredienteActivo: 'Ácido Nítrico Agrícola 55% - 62% (N 12-13%)',
    composicionFertilizante: '12-0-0 (Fertirriego + Acidificante)',
    categoria: 'fertilizante',
    dosisSugerida: '10 - 20 L/ha (fertirriego)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['nitromag', 'nitromix', 'amoniaco', 'nitrato de amonio', 'nitram', 'can 27'],
    ingredienteActivo: 'Nitrato de Amonio Calcáreo (27-0-0 + 6 CaO)',
    composicionFertilizante: '27-0-0 (13.5% N-NO3 + 13.5% N-NH4) + CaO',
    categoria: 'fertilizante',
    dosisSugerida: '60 - 120 kg/ha',
    unidadSugerida: 'Kg',
  },
  // Desinfectantes y Sanitizantes Agrícolas (herramientas de poda Psa, equipos, cajas y packing)
  {
    aliases: [
      'permanganato de potasio',
      'permanganato potasico',
      'permanganato',
      'kmno4',
    ],
    nombreComercial: 'Permanganato de Potasio (KMnO4)',
    ingredienteActivo: 'Permanganato de Potasio (KMnO4) — Desinfectante oxidante de tijeras y herramientas de poda',
    categoria: 'desinfectante',
    carenciaDias: 0,
    reingresoHoras: 0,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Desinfectante oxidante de uso en herramientas de poda (tijeras, serruchos) para prevención de diseminación de Psa en kiwi (sin residuo en fruta / 0 días de carencia).',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: '1 - 2 g/L agua',
    unidadSugerida: 'gramos',
  },
  {
    aliases: [
      'podastik max',
      'podastik',
    ],
    ingredienteActivo: 'Pasta protectora y sellante de cortes de poda (barrera física + fungicida/cúprico)',
    categoria: 'protector_poda',
    carenciaDias: 0,
    reingresoHoras: 4,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'autorizado',
    autorizadoKiwiDetalle:
      'Pasta sellante protectora de heridas de poda recomendada en kiwis para prevenir ingreso de Psa y hongos de madera.',
    dosisSugerida: 'Aplicación directa con brocha en corte',
    unidadSugerida: 'Kg',
  },
  {
    aliases: [
      'biopoda',
      'podasell',
      'podacur',
      'lacapoda',
      'pasta poda',
      'pasta podar',
      'sellador poda',
      'pintura poda',
      'pasta cuprica',
    ],
    nombreComercial: 'Biopoda / Podasell / Lacapoda (Pasta Sellante de Poda)',
    ingredienteActivo: 'Pasta sellante/cicatrizante de cortes de poda (resina acrílica / barrera física)',
    categoria: 'protector_poda',
    carenciaDias: 0,
    reingresoHoras: 4,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Protector y sellante de cortes de poda en kiwi para bloquear entrada de Psa y pudrición de madera (0 días de carencia).',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: 'Aplicación directa con brocha',
    unidadSugerida: 'Kg',
  },
  {
    aliases: [
      'alcohol 70',
      'alcohol etilico',
      'alcohol etilico 70',
      'etanol 70',
      'alcohol desinfectante',
    ],
    nombreComercial: 'Alcohol Etílico 70% (Desinfectante Tijeras)',
    ingredienteActivo: 'Alcohol Etílico 70% — Desinfectante rápido de tijeras y herramientas de corte',
    categoria: 'desinfectante',
    carenciaDias: 0,
    reingresoHoras: 0,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Desinfectante rápido para tijeras de poda y herramientas entre plantas/cuarteles para control de Psa en kiwi.',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: 'Uso directo (aspersión/inmersión)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: [
      'amonio cuaternario',
      'cloruro de benzalconio',
      'saniquat',
      'timsen',
      'bactoquat',
      'desinfectante amonio',
    ],
    nombreComercial: 'Amonio Cuaternario (Saniquat / Timsen / Bactoquat)',
    ingredienteActivo: 'Amonio Cuaternario (Cloruro de Benzalconio / Didecildimetilamonio)',
    categoria: 'desinfectante',
    carenciaDias: 0,
    reingresoHoras: 0,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Sanitizante/desinfectante agrícola de herramientas de poda (control Psa), calzado, maquinaria y bins en huerto de kiwi (0 días carencia).',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: '1 - 4 ml/L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['hipoclorito de sodio', 'cloro agricola', 'hipoclorito'],
    nombreComercial: 'Hipoclorito de Sodio Agrícola',
    ingredienteActivo: 'Hipoclorito de Sodio',
    categoria: 'desinfectante',
    carenciaDias: 0,
    reingresoHoras: 0,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Desinfectante agrícola para herramientas de poda, agua de lavado, bins y maquinaria en huerto de kiwi.',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: '2 - 5 ml/L agua (100 - 200 ppm)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['oxidate', 'oxidate 2.0', 'sanidate', 'acido peracetico', 'peroxido de hidrogeno', 'jet 5', 'tsunami'],
    nombreComercial: 'Oxidate / Sanidate (Ác. Peracético + Peróxido H2O2)',
    ingredienteActivo: 'Ácido Peracético + Peróxido de Hidrógeno',
    categoria: 'desinfectante',
    carenciaDias: 0,
    reingresoHoras: 0,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Desinfectante agrícola biodegradable para herramientas, pediluvios, líneas de riego e higiene en huerto/packing de kiwi.',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: '2 - 5 ml/L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['dioxido de cloro', 'diocide', 'twinoxide', 'clorito de sodio activado'],
    nombreComercial: 'Dióxido de Cloro Agrícola',
    ingredienteActivo: 'Dióxido de Cloro (ClO2) — Sanitizante y desinfectante de herramientas/riego',
    categoria: 'desinfectante',
    carenciaDias: 0,
    reingresoHoras: 0,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Desinfectante oxidante de amplio espectro para bioseguridad Psa en herramientas, pediluvios y líneas de agua (0 días carencia).',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: '1 - 3 ml/L agua',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['kilol', 'citrex', 'biocitro', 'bc 1000', 'bc-1000'],
    ingredienteActivo: 'Extracto de Semillas Cítricas / Ácido Ascórbico-Cítrico',
    categoria: 'fungicida_bactericida',
    carenciaDias: 0,
    reingresoHoras: 4,
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Bactericida/desinfectante de origen cítrico; confirmar etiqueta oficial SAG vigente para aplicación en Kiwi.',
    dosisSugerida: '1.0 - 2.0 L/ha (150 - 200 cc/hL)',
    unidadSugerida: 'Litros',
  },
  {
    aliases: ['sporekill', 'didecil dimetil amonio'],
    nombreComercial: 'Sporekill (Cloruro de Didecildimetilamonio)',
    ingredienteActivo: 'Cloruro de Didecildimetilamonio',
    categoria: 'desinfectante',
    carenciaDias: 0,
    reingresoHoras: 0,
    autorizadoKiwi: true,
    estadoAutorizacionKiwi: 'exento',
    autorizadoKiwiDetalle:
      'Desinfectante agrícola para herramientas de poda, cajas e instalaciones de huerto/packing de kiwi.',
    fuenteCatalogo: 'kiwi_no_sag',
    dosisSugerida: '1 - 2 ml/L agua',
    unidadSugerida: 'Litros',
  },
];

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_/.,()+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripFormulationTokens(normalized: string): string {
  return normalized
    .replace(/\b(\d+(?:\.\d+)?%?)\b/g, ' ')
    .replace(/\b(wg|wp|sc|sl|ec|ew|od|sp|df|sg|cs|me|fs|gr|wp|l|kg|ml|g|plus|ultra|pro|max|extra|forte|super|gold|com|aso|opti)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function damerauBoundedCatalog(a: string, b: string, maxDist = 1): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const m = a.length;
  const n = b.length;
  let twoBack = new Array<number>(n + 1).fill(0);
  let oneBack = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i += 1) {
    const curr = new Array<number>(n + 1);
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(oneBack[j] + 1, curr[j - 1] + 1, oneBack[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, twoBack[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    twoBack = oneBack;
    oneBack = curr;
  }
  return oneBack[n];
}

export function matchesInventorySearch(haystackRaw: string, queryRaw: string): boolean {
  const cleanQ = queryRaw.trim();
  if (!cleanQ) return true;
  const haystack = normalizeText(haystackRaw);
  const query = normalizeText(cleanQ);
  if (!query) return true;
  if (haystack.includes(query)) return true;

  const qTokens = query.split(' ').filter((t) => t.length >= 2);
  if (qTokens.length === 0) return true;
  const hTokens = haystack.split(' ').filter((t) => t.length >= 2);

  return qTokens.every((qt) => {
    if (haystack.includes(qt)) return true;
    if (qt.length < 5) return false;
    const maxD = qt.length >= 7 ? 2 : 1;
    return hTokens.some(
      (ht) =>
        ht.length >= 5 &&
        (maxD === 1 || qt[0] === ht[0]) &&
        damerauBoundedCatalog(qt, ht, maxD) <= maxD
    );
  });
}

export function lookupCatalogoAgroquimico(
  nombreComercial: string,
  _categoriaActual?: string,
  inventarioExistente: InsumoInventario[] = []
): IngredienteLookupResult | null {
  const normInput = normalizeText(nombreComercial);
  if (!normInput || normInput.length < 2) return null;
  const strippedInput = stripFormulationTokens(normInput);

  // 1. Buscar primero en productos ya guardados del propio huerto (coincidencia exacta o raíz)
  for (const item of inventarioExistente) {
    const ing = (item.ingredienteActivo || '').trim();
    const comp = (item.composicionFertilizante || '').trim();
    if (!ing && !comp) continue;
    const itemNorm = normalizeText(item.nombreComercial || '');
    const itemStripped = stripFormulationTokens(itemNorm);
    if (
      itemNorm === normInput ||
      (strippedInput.length >= 3 && itemStripped && itemStripped === strippedInput)
    ) {
      const kiwiEval =
        typeof item.autorizadoKiwi === 'boolean' && item.estadoAutorizacionKiwi
          ? {
              autorizadoKiwi: item.autorizadoKiwi,
              estadoAutorizacionKiwi: item.estadoAutorizacionKiwi,
              autorizadoKiwiDetalle: item.autorizadoKiwiDetalle,
            }
          : evaluateAutorizacionKiwiPorTexto(
              item.nombreComercial,
              ing || comp,
              item.categoriaFito || item.categoria
            );
      return {
        ingredienteActivo: ing || comp,
        composicionFertilizante: comp || undefined,
        categoriaSugerida: item.categoriaFito || item.categoria,
        fabricanteSugerido: item.fabricante,
        numeroRegistroSAG:
          item.numeroRegistroSAG && item.numeroRegistroSAG !== 'N/A'
            ? item.numeroRegistroSAG
            : undefined,
        dosisSugerida: !isGenericLegacyDosis(item.dosisRecomendadaHa)
          ? item.dosisRecomendadaHa?.trim()
          : lookupDosisRecomendadaChile(
              item.nombreComercial,
              ing || comp,
              item.categoriaFito || item.categoria
            ),
        carenciaDias:
          typeof item.periodoCarenciaDias === 'number' ? item.periodoCarenciaDias : undefined,
        reingresoHoras:
          typeof item.tiempoReingresoHoras === 'number' ? item.tiempoReingresoHoras : undefined,
        autorizadoKiwi: kiwiEval.autorizadoKiwi,
        estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
        fuente: 'inventario_local',
      };
    }
  }

  // 2. Coincidencia exacta contra alias del catálogo chileno
  for (const entry of CATALOGO_AGROQUIMICOS_CHILE) {
    for (const alias of entry.aliases) {
      const normAlias = normalizeText(alias);
      if (normAlias === normInput || (strippedInput && normAlias === strippedInput)) {
        const kiwiEval =
          typeof entry.autorizadoKiwi === 'boolean' && entry.estadoAutorizacionKiwi
            ? {
                autorizadoKiwi: entry.autorizadoKiwi,
                estadoAutorizacionKiwi: entry.estadoAutorizacionKiwi,
                autorizadoKiwiDetalle: entry.autorizadoKiwiDetalle,
              }
            : evaluateAutorizacionKiwiPorTexto(
                nombreComercial,
                entry.ingredienteActivo,
                entry.categoria
              );
        return {
          ingredienteActivo: entry.ingredienteActivo,
          composicionFertilizante: entry.composicionFertilizante,
          categoriaSugerida: entry.categoria,
          fabricanteSugerido: entry.fabricante,
          numeroRegistroSAG: entry.numeroRegistroRef,
          dosisSugerida:
            entry.dosisSugerida ??
            lookupDosisRecomendadaChile(
              nombreComercial,
              entry.ingredienteActivo,
              entry.categoria
            ),
          unidadSugerida: entry.unidadSugerida,
          carenciaDias: entry.carenciaDias ?? (entry.categoria === 'fertilizante' ? 0 : undefined),
          reingresoHoras:
            entry.reingresoHoras ?? (entry.categoria === 'fertilizante' ? 0 : undefined),
          autorizadoKiwi: kiwiEval.autorizadoKiwi,
          estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
          fuente: 'catalogo_sag',
        };
      }
    }
  }

  // 3. Coincidencia por frase contenida (ej. "Switch 62.5 WG Syngenta" -> "switch")
  let bestEntry: AgroquimicoCatalogEntry | null = null;
  let bestLen = 0;

  for (const entry of CATALOGO_AGROQUIMICOS_CHILE) {
    for (const alias of entry.aliases) {
      const normAlias = normalizeText(alias);
      if (normAlias.length < 3) continue;

      const boundaryRegex = new RegExp(`(^|\\s)${normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
      if (boundaryRegex.test(normInput) || (strippedInput && boundaryRegex.test(strippedInput))) {
        if (normAlias.length > bestLen) {
          bestLen = normAlias.length;
          bestEntry = entry;
        }
      }
    }
  }

  if (bestEntry) {
    const kiwiEval =
      typeof bestEntry.autorizadoKiwi === 'boolean' && bestEntry.estadoAutorizacionKiwi
        ? {
            autorizadoKiwi: bestEntry.autorizadoKiwi,
            estadoAutorizacionKiwi: bestEntry.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: bestEntry.autorizadoKiwiDetalle,
          }
        : evaluateAutorizacionKiwiPorTexto(
            nombreComercial,
            bestEntry.ingredienteActivo,
            bestEntry.categoria
          );
    return {
      ingredienteActivo: bestEntry.ingredienteActivo,
      composicionFertilizante: bestEntry.composicionFertilizante,
      categoriaSugerida: bestEntry.categoria,
      fabricanteSugerido: bestEntry.fabricante,
      numeroRegistroSAG: bestEntry.numeroRegistroRef,
      dosisSugerida:
        bestEntry.dosisSugerida ??
        lookupDosisRecomendadaChile(
          nombreComercial,
          bestEntry.ingredienteActivo,
          bestEntry.categoria
        ),
      unidadSugerida: bestEntry.unidadSugerida,
      carenciaDias:
        bestEntry.carenciaDias ?? (bestEntry.categoria === 'fertilizante' ? 0 : undefined),
      reingresoHoras:
        bestEntry.reingresoHoras ?? (bestEntry.categoria === 'fertilizante' ? 0 : undefined),
      autorizadoKiwi: kiwiEval.autorizadoKiwi,
      estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
      autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
      fuente: 'catalogo_sag',
    };
  }

  // 4. Tolerancia tipográfica / transposición Damerau-Levenshtein (ej. "vermitec 018 EC" -> "vertimec")
  const inputWords = (strippedInput || normInput).split(' ').filter((w) => w.length >= 5);
  if (inputWords.length > 0) {
    let fuzzyEntry: AgroquimicoCatalogEntry | null = null;
    let fuzzyLen = 0;
    for (const entry of CATALOGO_AGROQUIMICOS_CHILE) {
      for (const alias of entry.aliases) {
        const normAlias = normalizeText(alias);
        if (normAlias.length < 5 || normAlias.includes(' ')) continue;
        if (
          inputWords.some((iw) => {
            const maxD = iw.length >= 7 && normAlias.length >= 7 ? 2 : 1;
            return (
              (maxD === 1 || iw[0] === normAlias[0]) &&
              damerauBoundedCatalog(iw, normAlias, maxD) <= maxD
            );
          })
        ) {
          if (normAlias.length > fuzzyLen) {
            fuzzyLen = normAlias.length;
            fuzzyEntry = entry;
          }
        }
      }
    }
    if (fuzzyEntry) {
      const kiwiEval =
        typeof fuzzyEntry.autorizadoKiwi === 'boolean' && fuzzyEntry.estadoAutorizacionKiwi
          ? {
              autorizadoKiwi: fuzzyEntry.autorizadoKiwi,
              estadoAutorizacionKiwi: fuzzyEntry.estadoAutorizacionKiwi,
              autorizadoKiwiDetalle: fuzzyEntry.autorizadoKiwiDetalle,
            }
          : evaluateAutorizacionKiwiPorTexto(
              nombreComercial,
              fuzzyEntry.ingredienteActivo,
              fuzzyEntry.categoria
            );
      return {
        ingredienteActivo: fuzzyEntry.ingredienteActivo,
        composicionFertilizante: fuzzyEntry.composicionFertilizante,
        categoriaSugerida: fuzzyEntry.categoria,
        fabricanteSugerido: fuzzyEntry.fabricante,
        numeroRegistroSAG: fuzzyEntry.numeroRegistroRef,
        dosisSugerida:
          fuzzyEntry.dosisSugerida ??
          lookupDosisRecomendadaChile(
            nombreComercial,
            fuzzyEntry.ingredienteActivo,
            fuzzyEntry.categoria
          ),
        unidadSugerida: fuzzyEntry.unidadSugerida,
        carenciaDias:
          fuzzyEntry.carenciaDias ?? (fuzzyEntry.categoria === 'fertilizante' ? 0 : undefined),
        reingresoHoras:
          fuzzyEntry.reingresoHoras ?? (fuzzyEntry.categoria === 'fertilizante' ? 0 : undefined),
        autorizadoKiwi: kiwiEval.autorizadoKiwi,
        estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
        fuente: 'catalogo_sag',
      };
    }
  }

  return null;
}

const SUBSTANCE_CARENCIA_RULES: Array<{
  keywords: string[];
  carenciaDias: number;
  reingresoHoras: number;
}> = [
  { keywords: ['ciprodinil', 'fludioxonil', 'fluopyram', 'pirimetanil', 'pyrimethanil', 'boscalid', 'piraclostrobin', 'trifloxistrobin', 'fenpirazamina', 'isofetamida', 'pidiflumetofen', 'iprodiona'], carenciaDias: 7, reingresoHoras: 12 },
  { keywords: ['fenhexamid', 'fenhexamida'], carenciaDias: 3, reingresoHoras: 12 },
  { keywords: ['captan', 'clorotalonil'], carenciaDias: 14, reingresoHoras: 48 },
  { keywords: ['ziram'], carenciaDias: 21, reingresoHoras: 48 },
  { keywords: ['mancozeb', 'metiram', 'metalaxil', 'propineb'], carenciaDias: 21, reingresoHoras: 24 },
  { keywords: ['difenoconazol', 'tebuconazol', 'penconazol', 'miclobutanil', 'kresoxim', 'azoxistrobin', 'fosetil', 'thiram', 'tiram', 'carbendazim'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['sulfato de cobre'], carenciaDias: 7, reingresoHoras: 24 },
  { keywords: ['oxicloruro de cobre', 'hidroxido de cobre', 'oxido cuproso', 'cuprocalcico', 'cobre'], carenciaDias: 14, reingresoHoras: 24 },
  { keywords: ['kasugamicina'], carenciaDias: 21, reingresoHoras: 12 },
  { keywords: ['oxitetraciclina', 'estreptomicina'], carenciaDias: 30, reingresoHoras: 12 },
  { keywords: ['acibenzolar'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['bacillus', 'trichoderma', 'aureobasidium', 'pythium', 'pseudomonas protegens', 'ghunavirus', 'bacteriofagos', 'melaleuca', 'laminarina', 'quitosano', 'extracto', 'aminoacidos', 'ecklonia', 'ascophyllum', 'durvillaea', 'sargassum', 'glicina betaina', 'betaina', 'silicio', 'ortosilicico', 'micorrizas', 'glomus', 'rhizoglomus', 'triacontanol', 'brassinoesteroides', 'acidos fulvicos', 'poliaminas', 'bioestimulante'], carenciaDias: 0, reingresoHoras: 4 },
  { keywords: ['azufre'], carenciaDias: 0, reingresoHoras: 24 },
  { keywords: ['abamectina', 'espirodiclofen', 'spirodiclofen', 'spiromesifen', 'espiromesifeno', 'etoxazol', 'fenpiroximato', 'spirotetramat', 'espirotetramat', 'acetamiprid', 'tiacloprid', 'buprofezin', 'piriproxifen', 'deltametrina'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['clorantraniliprol', 'spinetoram', 'spinosad', 'flupyradifurona'], carenciaDias: 7, reingresoHoras: 4 },
  { keywords: ['imidacloprid', 'tiametoxam', 'thiamethoxam'], carenciaDias: 21, reingresoHoras: 12 },
  { keywords: ['lambda cihalotrina', 'lambdacihalotrina', 'clorpirifos'], carenciaDias: 21, reingresoHoras: 24 },
  { keywords: ['emamectina'], carenciaDias: 7, reingresoHoras: 12 },
  { keywords: ['aceite mineral', 'aceite parafinico'], carenciaDias: 1, reingresoHoras: 12 },
  { keywords: ['glifosato', 'glufosinato', 'carfentrazone'], carenciaDias: 7, reingresoHoras: 12 },
  { keywords: ['paraquat', 'cletodim'], carenciaDias: 14, reingresoHoras: 24 },
  { keywords: ['oxifluorfen', 'oxyfluorfen', 'pendimetalina'], carenciaDias: 14, reingresoHoras: 24 },
  { keywords: ['indaziflam', 'flumioxazin', 'haloxifop', 'saflufenacil'], carenciaDias: 14, reingresoHoras: 12 },
  { keywords: ['simazina', 'diuron'], carenciaDias: 30, reingresoHoras: 12 },
  { keywords: ['mcpa', '2 4 d'], carenciaDias: 14, reingresoHoras: 48 },
  { keywords: ['cianamida'], carenciaDias: 90, reingresoHoras: 48 },
  { keywords: ['forclorfenuron', 'giberelico', 'giberelinas'], carenciaDias: 0, reingresoHoras: 4 },
  { keywords: ['etefon'], carenciaDias: 7, reingresoHoras: 48 },
  { keywords: ['permanganato', 'amonio cuaternario', 'benzalconio', 'hipoclorito', 'peracetico', 'alcohol'], carenciaDias: 0, reingresoHoras: 0 },
  { keywords: ['podastik', 'podasell', 'podacur', 'lacapoda', 'pasta poda'], carenciaDias: 0, reingresoHoras: 4 },
];

export function lookupCarenciaPorTexto(
  texto: string,
  categoria?: string
): { carenciaDias?: number; reingresoHoras?: number } {
  const norm = normalizeText(texto);
  if (norm) {
    for (const rule of SUBSTANCE_CARENCIA_RULES) {
      if (rule.keywords.some((kw) => norm.includes(kw))) {
        return { carenciaDias: rule.carenciaDias, reingresoHoras: rule.reingresoHoras };
      }
    }
  }
  if (
    categoria === 'fertilizante' ||
    categoria === 'enmienda' ||
    categoria === 'desinfectante' ||
    categoria === 'otro_kiwi'
  ) {
    return { carenciaDias: 0, reingresoHoras: 0 };
  }
  if (categoria === 'protector_poda' || categoria === 'coadyuvante' || categoria === 'bioestimulante') {
    return { carenciaDias: 0, reingresoHoras: 4 };
  }
  return {};
}

const SUBSTANCE_DOSIS_RULES: Array<{
  keywords: string[];
  dosisSugerida: string;
}> = [
  { keywords: ['ciprodinil', 'fludioxonil', 'cyprodinil'], dosisSugerida: '0.8 - 1.0 kg/ha' },
  { keywords: ['fluopyram'], dosisSugerida: '0.8 - 1.2 L/ha' },
  { keywords: ['pirimetanil', 'pyrimethanil'], dosisSugerida: '1.5 - 2.0 L/ha' },
  { keywords: ['fenhexamid', 'fenhexamida'], dosisSugerida: '1.0 - 1.5 kg/ha' },
  { keywords: ['boscalid'], dosisSugerida: '0.8 - 1.2 kg/ha' },
  { keywords: ['piraclostrobin', 'pyraclostrobin'], dosisSugerida: '0.4 - 0.6 L/ha' },
  { keywords: ['trifloxistrobin', 'trifloxystrobin'], dosisSugerida: '0.15 - 0.2 kg/ha' },
  { keywords: ['kresoxim'], dosisSugerida: '0.2 - 0.3 L/ha' },
  { keywords: ['fenpirazamina'], dosisSugerida: '0.8 - 1.2 kg/ha' },
  { keywords: ['isofetamida'], dosisSugerida: '0.8 - 1.2 L/ha' },
  { keywords: ['pidiflumetofen'], dosisSugerida: '0.4 - 0.6 L/ha' },
  { keywords: ['captan'], dosisSugerida: '2.0 - 3.0 kg/ha' },
  { keywords: ['iprodiona', 'iprodione'], dosisSugerida: '1.0 - 1.5 kg/ha' },
  { keywords: ['clorotalonil', 'clorotalonilo'], dosisSugerida: '2.0 - 3.0 L/ha' },
  { keywords: ['ziram', 'thiram', 'tiram', 'mancozeb', 'metiram', 'propineb', 'metalaxil'], dosisSugerida: '2.0 - 3.0 kg/ha' },
  { keywords: ['difenoconazol', 'penconazol', 'miclobutanil'], dosisSugerida: '0.2 - 0.4 L/ha' },
  { keywords: ['tebuconazol', 'tebuconazole'], dosisSugerida: '0.5 - 0.75 L/ha' },
  { keywords: ['fosetil'], dosisSugerida: '2.5 - 3.0 kg/ha' },
  { keywords: ['azufre'], dosisSugerida: '3.0 - 5.0 kg/ha' },
  { keywords: ['hidroxido de cobre'], dosisSugerida: '1.5 - 2.5 kg/ha' },
  { keywords: ['oxido cuproso'], dosisSugerida: '1.0 - 2.0 kg/ha (150 - 250 g/hL)' },
  { keywords: ['oxicloruro de cobre'], dosisSugerida: '2.0 - 3.0 L/ha' },
  { keywords: ['sulfato de cobre'], dosisSugerida: '1.0 - 2.0 L/ha' },
  { keywords: ['cuprocalcico', 'caldo bordeles'], dosisSugerida: '4.0 - 6.0 kg/ha' },
  { keywords: ['kasugamicina'], dosisSugerida: '1.5 - 2.0 L/ha (150 - 200 cc/hL)' },
  { keywords: ['oxitetraciclina', 'estreptomicina'], dosisSugerida: '0.6 - 1.0 kg/ha (80 - 120 g/hL)' },
  { keywords: ['acibenzolar'], dosisSugerida: '50 - 100 g/ha' },
  { keywords: ['laminarina'], dosisSugerida: '1.0 - 1.5 L/ha' },
  { keywords: ['quitosano', 'chitosan'], dosisSugerida: '2.0 - 3.0 L/ha' },
  { keywords: ['aureobasidium'], dosisSugerida: '0.4 - 1.0 kg/ha' },
  { keywords: ['bacillus subtilis', 'bacillus velezensis'], dosisSugerida: '2.0 - 4.0 L/ha' },
  { keywords: ['trichoderma'], dosisSugerida: '1.0 - 2.0 L/ha' },
  { keywords: ['abamectina'], dosisSugerida: '0.5 - 1.0 L/ha (50 - 75 cc/hL)' },
  { keywords: ['espirodiclofen', 'spirodiclofen'], dosisSugerida: '0.4 - 0.5 L/ha (40 cc/hL)' },
  { keywords: ['spiromesifen', 'espiromesifeno', 'etoxazol'], dosisSugerida: '0.4 - 0.6 L/ha' },
  { keywords: ['fenpiroximato'], dosisSugerida: '0.8 - 1.2 L/ha (80 - 100 cc/hL)' },
  { keywords: ['spirotetramat', 'espirotetramat'], dosisSugerida: '0.75 - 1.0 L/ha' },
  { keywords: ['clorantraniliprol'], dosisSugerida: '0.15 - 0.25 L/ha' },
  { keywords: ['spinetoram', 'spinosad'], dosisSugerida: '0.15 - 0.3 kg/ha' },
  { keywords: ['emamectina', 'acetamiprid', 'thiamethoxam', 'tiametoxam', 'lambda cihalotrina', 'lambdacihalotrina', 'deltametrina'], dosisSugerida: '0.2 - 0.35 L/ha' },
  { keywords: ['imidacloprid', 'tiacloprid', 'thiacloprid'], dosisSugerida: '0.25 - 0.5 L/ha' },
  { keywords: ['flupyradifurona', 'piriproxifen'], dosisSugerida: '0.5 - 0.75 L/ha' },
  { keywords: ['bacillus thuringiensis'], dosisSugerida: '0.5 - 1.0 kg/ha' },
  { keywords: ['aceite mineral', 'aceite parafinico'], dosisSugerida: '1.0 - 2.0 L/100 L agua (1% - 2%)' },
  { keywords: ['glifosato'], dosisSugerida: '2.0 - 4.0 L/ha' },
  { keywords: ['glufosinato'], dosisSugerida: '2.0 - 3.0 L/ha' },
  { keywords: ['oxyfluorfen', 'oxifluorfen', 'cletodim', 'haloxifop'], dosisSugerida: '0.75 - 1.5 L/ha' },
  { keywords: ['indaziflam'], dosisSugerida: '0.1 - 0.15 L/ha' },
  { keywords: ['saflufenacil'], dosisSugerida: '35 - 70 g/ha' },
  { keywords: ['pendimetalina'], dosisSugerida: '2.5 - 4.0 L/ha' },
  { keywords: ['cianamida'], dosisSugerida: '2.0 - 3.0 L/100 L agua (2% - 3%)' },
  { keywords: ['forclorfenuron', 'cppu'], dosisSugerida: '0.5 - 1.0 L/ha (50 - 100 cc/hL)' },
  { keywords: ['giberelico', 'giberelinas'], dosisSugerida: '20 - 50 g/ha' },
  { keywords: ['ecklonia', 'ascophyllum', 'durvillaea', 'aminoacidos', 'glicina betaina'], dosisSugerida: '2.0 - 3.0 L/ha' },
  { keywords: ['nitrato de calcio'], dosisSugerida: '50 - 80 kg/ha' },
  { keywords: ['nitrato de potasio', 'sulfato de potasio'], dosisSugerida: '40 - 60 kg/ha' },
  { keywords: ['permanganato'], dosisSugerida: '1 - 2 g/L agua' },
  { keywords: ['amonio cuaternario', 'benzalconio', 'peracetico', 'dioxido de cloro', 'hipoclorito'], dosisSugerida: '1 - 4 ml/L agua' },
  { keywords: ['pasta poda', 'podastik', 'podasell', 'lacapoda', 'sellante'], dosisSugerida: 'Aplicación directa con brocha en corte' },
];

export function isGenericLegacyDosis(dosis?: string): boolean {
  const clean = (dosis || '').trim().toLowerCase();
  return !clean || clean === '1.0 kg/ha' || clean === '1 kg/ha' || clean === 'por definir' || clean === 'n/a';
}

export function lookupDosisRecomendadaChile(
  nombreComercial: string,
  ingredienteActivo = '',
  categoria?: string
): string | undefined {
  const catMatch = lookupCatalogoAgroquimico(nombreComercial, categoria, []);
  if (catMatch?.dosisSugerida) {
    return catMatch.dosisSugerida;
  }

  const norm = normalizeText(`${nombreComercial} ${ingredienteActivo}`);
  if (norm) {
    for (const rule of SUBSTANCE_DOSIS_RULES) {
      if (rule.keywords.some((kw) => norm.includes(kw))) {
        return rule.dosisSugerida;
      }
    }
  }

  if (categoria === 'desinfectante') return '1 - 4 ml/L agua (herramientas y equipos)';
  if (categoria === 'protector_poda') return 'Aplicación directa con brocha en corte';
  if (categoria === 'coadyuvante') return '25 - 100 cc/100 L agua';
  if (categoria === 'bioestimulante') return '1.5 - 3.0 L/ha';
  if (categoria === 'enmienda') return 'Según análisis de suelo / etiqueta';
  return undefined;
}

export function normalizeUbicacionBodegaFito(ubicacion?: string): string {
  const raw = (ubicacion || '').trim();
  if (!raw) return 'Bodega Fitosanitaria';
  const norm = normalizeText(raw);
  if (
    norm.startsWith('bodega quimicos sag') ||
    norm === 'bodega quimicos' ||
    norm === 'bodega fertilizantes' ||
    norm.startsWith('bodega fertilizantes ') ||
    norm === 'bodega general'
  ) {
    return 'Bodega Fitosanitaria';
  }
  return raw;
}

export async function lookupIngredienteViaApi(
  nombreComercial: string,
  categoria?: string,
  signal?: AbortSignal,
  numeroRegistroSAG?: string
): Promise<IngredienteLookupResult | null> {
  const cleanName = nombreComercial.trim();
  if (cleanName.length < 2) return null;

  try {
    const res = await fetch('/api/agroquimicos/lookup-ingrediente', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombreComercial: cleanName, categoria, numeroRegistroSAG }),
      signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok && (data.ingredienteActivo || data.composicionFertilizante)) {
      const fuente: IngredienteLookupResult['fuente'] =
        data.fuente === 'sag_oficial' ? 'sag_oficial' : 'gemini_ai';
      return {
        ingredienteActivo: String(data.ingredienteActivo || '').trim(),
        composicionFertilizante: data.composicionFertilizante
          ? String(data.composicionFertilizante).trim()
          : undefined,
        categoriaSugerida: data.categoriaSugerida
          ? String(data.categoriaSugerida).trim()
          : undefined,
        fabricanteSugerido: data.fabricanteSugerido
          ? String(data.fabricanteSugerido).trim()
          : undefined,
        numeroRegistroSAG: data.numeroRegistroSAG
          ? String(data.numeroRegistroSAG).trim()
          : undefined,
        nombreComercialOficial: data.nombreComercialOficial
          ? String(data.nombreComercialOficial).trim()
          : undefined,
        anioVencimiento:
          typeof data.anioVencimiento === 'number' ? data.anioVencimiento : undefined,
        esOrganico: typeof data.esOrganico === 'boolean' ? data.esOrganico : undefined,
        carenciaDias: typeof data.carenciaDias === 'number' ? data.carenciaDias : undefined,
        reingresoHoras:
          typeof data.reingresoHoras === 'number' ? data.reingresoHoras : undefined,
        autorizadoKiwi:
          typeof data.autorizadoKiwi === 'boolean' ? data.autorizadoKiwi : undefined,
        estadoAutorizacionKiwi: data.estadoAutorizacionKiwi
          ? (String(data.estadoAutorizacionKiwi).trim() as EstadoAutorizacionKiwi)
          : undefined,
        autorizadoKiwiDetalle: data.autorizadoKiwiDetalle
          ? String(data.autorizadoKiwiDetalle).trim()
          : undefined,
        dosisSugerida: data.dosisSugerida ? String(data.dosisSugerida).trim() : undefined,
        fuente,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchSagStatus(): Promise<SagRegistryStatus | null> {
  try {
    const res = await fetch('/api/sag/status', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.status || null;
  } catch {
    return null;
  }
}

export async function syncSagOfficialRegistry(): Promise<SagRegistryStatus | null> {
  try {
    const res = await fetch('/api/sag/sync', { method: 'POST' });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.status || null;
  } catch {
    return null;
  }
}

export function searchNonSagKiwiCatalogProducts(
  query: string,
  limit = 8,
  categoriaFilter?: string
): SagProductoOficial[] {
  const normQ = normalizeText(query);
  if (!normQ || normQ.length < 2) return [];

  const stopWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'o', 'en', 'con', 'para']);
  const rawTokens = normQ.split(' ').filter((t) => t.length >= 2);
  const meaningfulTokens = rawTokens.filter((t) => !stopWords.has(t));
  const qTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;
  const wantsAllKiwiNoSag =
    normQ === 'kiwi' ||
    normQ.includes('no sag') ||
    normQ.includes('sin sag') ||
    normQ.includes('fuera sag') ||
    normQ.includes('sin registro');

  const scored: Array<{ item: SagProductoOficial; score: number }> = [];

  for (const entry of CATALOGO_AGROQUIMICOS_CHILE) {
    if (entry.fuenteCatalogo !== 'kiwi_no_sag') continue;

    const displayName =
      entry.nombreComercial ||
      entry.aliases[0].replace(/\b\w/g, (c) => c.toUpperCase());

    const normName = normalizeText(displayName);
    const normIng = normalizeText(
      `${entry.ingredienteActivo} ${entry.composicionFertilizante || ''}`
    );
    const normCat = normalizeText(entry.categoria || '');
    const normFab = normalizeText(entry.fabricante || '');
    const normDet = normalizeText(entry.autorizadoKiwiDetalle || '');
    const aliasList = entry.aliases.map((a) => normalizeText(a)).filter(Boolean);

    let score = 0;

    if (wantsAllKiwiNoSag) {
      score = 220;
    } else if (normName === normQ || aliasList.some((a) => a === normQ)) {
      score = 1000;
    } else if (normName.startsWith(normQ) || aliasList.some((a) => a.startsWith(normQ))) {
      score = 820;
    } else if (normName.includes(normQ) || aliasList.some((a) => a.includes(normQ))) {
      score = 680;
    } else {
      const fullHaystack = `${normName} ${aliasList.join(' ')} ${normIng} ${normCat} ${normFab} ${normDet}`;
      const hayTokens = fullHaystack.split(' ').filter((t) => t.length >= 2);
      let hits = 0;
      let fuzzyPenalty = 0;
      for (const qt of qTokens) {
        const stemQt =
          qt.endsWith('es') && qt.length >= 6
            ? qt.slice(0, -2)
            : qt.endsWith('s') && qt.length >= 5
              ? qt.slice(0, -1)
              : '';
        if (fullHaystack.includes(qt) || (stemQt && fullHaystack.includes(stemQt))) {
          hits += 1;
        } else if (qt.length >= 5) {
          const maxD = qt.length >= 7 ? 2 : 1;
          const fuzzyHit = hayTokens.some(
            (ht) =>
              ht.length >= 5 &&
              (maxD === 1 || qt[0] === ht[0]) &&
              damerauBoundedCatalog(qt, ht, maxD) <= maxD
          );
          if (fuzzyHit) {
            hits += 1;
            fuzzyPenalty += 60;
          }
        }
      }
      if (hits === qTokens.length && hits > 0) {
        score = 520 + hits * 40 - fuzzyPenalty;
      }
    }

    if (score <= 0) continue;
    if (categoriaFilter && entry.categoria === categoriaFilter) {
      score += 90;
    }

    const kiwiEval =
      typeof entry.autorizadoKiwi === 'boolean' && entry.estadoAutorizacionKiwi
        ? {
            autorizadoKiwi: entry.autorizadoKiwi,
            estadoAutorizacionKiwi: entry.estadoAutorizacionKiwi,
            autorizadoKiwiDetalle: entry.autorizadoKiwiDetalle || '',
          }
        : evaluateAutorizacionKiwiPorTexto(
            displayName,
            entry.ingredienteActivo,
            entry.categoria
          );

    const isOrg =
      Boolean(entry.esOrganico) ||
      normIng.includes('ecklonia') ||
      normIng.includes('ascophyllum') ||
      normIng.includes('caolin') ||
      normDet.includes('organica');

    scored.push({
      score,
      item: {
        registroSag: entry.numeroRegistroRef || 'NO-SAG',
        numeroRegistroFormateado: entry.numeroRegistroRef || 'Fuera de listado SAG',
        nombreComercial: displayName,
        titular: entry.fabricante || 'Insumo Kiwi / Bioseguridad / Nutrición',
        sustanciasActivas: entry.composicionFertilizante || entry.ingredienteActivo,
        concentracion: '',
        ingredienteActivoFormateado: entry.ingredienteActivo,
        composicionFertilizante: entry.composicionFertilizante,
        esOrganico: isOrg,
        categoriaSugerida: entry.categoria,
        carenciaDias: entry.carenciaDias ?? 0,
        reingresoHoras: entry.reingresoHoras ?? 0,
        autorizadoKiwi: kiwiEval.autorizadoKiwi,
        estadoAutorizacionKiwi: kiwiEval.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: kiwiEval.autorizadoKiwiDetalle,
        origenRegistro: 'kiwi_no_sag',
        dosisSugerida: entry.dosisSugerida,
        unidadSugerida: entry.unidadSugerida,
      },
    });
  }

  scored.sort((a, b) => b.score - a.score || a.item.nombreComercial.localeCompare(b.item.nombreComercial, 'es'));
  return scored.slice(0, limit).map((s) => s.item);
}

export async function searchSagOfficialProducts(
  query: string,
  limit = 10,
  signal?: AbortSignal,
  options?: { categoria?: string; includeNonSagKiwi?: boolean }
): Promise<{ status: SagRegistryStatus | null; items: SagProductoOficial[] }> {
  const clean = query.trim();
  if (clean.length < 2) {
    return { status: null, items: [] };
  }

  const includeNonSag = options?.includeNonSagKiwi !== false;
  const nonSagItems = includeNonSag
    ? searchNonSagKiwiCatalogProducts(clean, Math.max(4, limit), options?.categoria)
    : [];

  let status: SagRegistryStatus | null = null;
  let sagItems: SagProductoOficial[] = [];

  try {
    const res = await fetch(
      `/api/sag/search?q=${encodeURIComponent(clean)}&limit=${encodeURIComponent(String(limit))}`,
      { signal }
    );
    if (res.ok) {
      const data = await res.json();
      status = data?.status || null;
      if (Array.isArray(data?.items)) {
        sagItems = (data.items as SagProductoOficial[]).map((item) => ({
          ...item,
          origenRegistro: item.origenRegistro || 'sag_oficial',
        }));
      }
    }
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      return { status: null, items: [] };
    }
  }

  // Combinar registro oficial SAG + catálogo Kiwi fuera de listado plaguicidas SAG sin duplicar nombres ya oficiales
  const sagNormSet = new Set(
    sagItems.map((it) => stripFormulationTokens(normalizeText(it.nombreComercial)))
  );
  const filteredNonSag = nonSagItems.filter((ns) => {
    const stripped = stripFormulationTokens(normalizeText(ns.nombreComercial));
    return !sagNormSet.has(stripped);
  });

  const normClean = normalizeText(clean);
  const hasDirectSagMatch = sagItems.some((it) => {
    const nn = normalizeText(it.nombreComercial);
    return nn.includes(normClean) || (normClean.length >= 4 && nn.startsWith(normClean.split(' ')[0]));
  });
  const hasDirectNonSagMatch = filteredNonSag.some((ns) => {
    const nn = normalizeText(ns.nombreComercial);
    return nn.includes(normClean) || (normClean.length >= 4 && nn.startsWith(normClean.split(' ')[0]));
  });

  const isNonSagCategoryPriority =
    options?.categoria === 'fertilizante' ||
    options?.categoria === 'enmienda' ||
    options?.categoria === 'desinfectante' ||
    options?.categoria === 'bioestimulante' ||
    options?.categoria === 'protector_poda' ||
    options?.categoria === 'otro_kiwi';

  let combined: SagProductoOficial[];
  if (isNonSagCategoryPriority || (hasDirectNonSagMatch && !hasDirectSagMatch)) {
    combined = [...filteredNonSag, ...sagItems];
  } else if (filteredNonSag.length > 0 && sagItems.length > 0) {
    const nonSagHead = filteredNonSag.slice(0, Math.min(3, filteredNonSag.length));
    const sagHead = sagItems.slice(0, Math.max(1, limit - nonSagHead.length));
    combined = [...sagHead, ...nonSagHead, ...sagItems.slice(sagHead.length), ...filteredNonSag.slice(nonSagHead.length)];
  } else {
    combined = [...sagItems, ...filteredNonSag];
  }

  return {
    status,
    items: combined.slice(0, limit),
  };
}

// ==================== CLASIFICACIÓN KIWI + ACTUALIZACIÓN RETROACTIVA DE REGISTROS ====================

export const MANUAL_KIWI_PREFIX = '[Manual]';

export function isManualKiwiDetalle(detalle?: string): boolean {
  return typeof detalle === 'string' && detalle.trim().startsWith(MANUAL_KIWI_PREFIX);
}

function escapeRegexKiwi(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasKiwiKeywordToken(normalizedHaystack: string, rawKeyword: string): boolean {
  const kw = normalizeText(rawKeyword);
  if (!kw || !normalizedHaystack) return false;
  const rx = new RegExp(`(?:^|\\s)${escapeRegexKiwi(kw)}(?:\\s|$)`);
  return rx.test(normalizedHaystack);
}

const KIWI_PROHIBIDOS_KEYWORDS: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: ['clorpirifos', 'chlorpyrifos', 'clorpirifos metil', 'lorsban', 'pyrinex', 'troya'],
    detalle: 'Prohibido por SAG Chile (Res. Ex. 4149) y sin LMR para exportación de kiwi.',
  },
  {
    keywords: ['carbendazim', 'carbendazima', 'benomilo', 'benomyl', 'bavistin', 'benlate'],
    detalle: 'Uso cancelado/restringido SAG y rechazado en LMR de kiwi de exportación.',
  },
  {
    keywords: [
      'metamidofos',
      'monocrotofos',
      'endosulfan',
      'azinfos',
      'carbofurano',
      'furadan',
      'aldicarb',
      'lindano',
      'paraquat',
      'gramoxone',
      'dicofol',
      'propargite',
      'omite',
      'metidation',
      'diazinon',
      'fention',
      'triclorfon',
      'pentaclorofenol',
      'bromuro de metilo',
      'clordano',
    ],
    detalle: 'Plaguicida prohibido o cancelado en Chile por SAG; no autorizado en Kiwi.',
  },
  {
    keywords: ['mancozeb', 'dithane', 'manzate', 'penncozeb', 'metiram', 'polyram', 'propineb', 'antracol'],
    detalle: 'Ditiocarbamato sin aprobación/LMR vigente en UE y restringido en kiwi de exportación.',
  },
  {
    keywords: ['iprodiona', 'iprodione', 'rovral'],
    detalle: 'Iprodiona con LMR cancelado/restringido en UE y rechazada en programas de kiwi de exportación.',
  },
  {
    keywords: ['clorotalonil', 'clorotalonilo', 'bravo', 'daconil'],
    detalle: 'Clorotalonilo sin LMR vigente en mercados de exportación de kiwi.',
  },
  {
    keywords: ['tiametoxam', 'thiamethoxam', 'actara', 'imidacloprid', 'confidor', 'clotianidina', 'cruiser', 'engeo'],
    detalle: 'Neonicotinoide restringido/sin LMR UE y altamente tóxico para polinizadores en kiwi.',
  },
  {
    keywords: ['nonilfenol', 'octilfenol', 'agral'],
    detalle: 'Coadyuvante con alquilfenol etoxilado restringido/rechazado en mercados de exportación.',
  },
  {
    keywords: ['2 4 d', 'mcpa', 'picloram', 'tordon', 'dicamba', 'triclopyr', 'garlon', 'diuron', 'simazina', 'atrazina', 'terbutilazina'],
    detalle: 'Herbicida hormonal o residual de alto riesgo fitotóxico en huerto de kiwi.',
  },
  {
    keywords: ['promalin', '6 benciladenina', 'benciladenina', 'etefon', 'ethephon', 'ethrel', 'paclobutrazol', 'cultar'],
    detalle: 'Fitorregulador de otros cultivos no autorizado ni recomendado para uso en kiwi.',
  },
];

// Únicamente marcas/formulaciones con autorización explícita verificada para Kiwi en etiquetas SAG Chile
const KIWI_AUTORIZADO_KEYWORDS: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: ['switch'],
    detalle: 'Botriticida autorizado en Kiwi Chile según etiqueta oficial SAG (Cyprodinil + Fludioxonil).',
  },
  {
    keywords: ['teldor'],
    detalle: 'Botriticida autorizado en Kiwi Chile según etiqueta oficial SAG (Fenhexamida).',
  },
  {
    keywords: ['moon privilege'],
    detalle: 'Fungicida con extensión/autorización SAG vigente para Kiwi en Chile (Fluopyram).',
  },
  {
    keywords: ['botector'],
    detalle: 'Fungicida biológico autorizado en Kiwi Chile según etiqueta SAG (Aureobasidium pullulans).',
  },
  {
    keywords: ['serenade'],
    detalle: 'Bactericida/fungicida biológico autorizado en programa oficial Psa/Botrytis en Kiwi Chile.',
  },
  {
    keywords: ['nordox'],
    detalle: 'Bactericida cúprico autorizado en programa sanitario Psa de Kiwi en Chile (Óxido cuproso).',
  },
  {
    keywords: ['fungicup'],
    detalle: 'Bactericida cúprico a base de oxicloruro de cobre autorizado en programa oficial SAG (Res. 3200) para Kiwi Chile.',
  },
  {
    keywords: ['kocide'],
    detalle: 'Bactericida cúprico autorizado en manejo preventivo de Kiwi en Chile (Hidróxido de cobre).',
  },
  {
    keywords: ['phyton', 'phyton 27'],
    detalle: 'Bactericida cúprico autorizado en control oficial Psa de Kiwi en Chile.',
  },
  {
    keywords: ['kasumin'],
    detalle: 'Bactericida autorizado en control integrado de bacteriosis/Psa en Kiwi Chile (Kasugamicina).',
  },
  {
    keywords: ['bion'],
    detalle: 'Elicitor SAR autorizado en manejo preventivo de Psa en Kiwi Chile (Acibenzolar-S-metil).',
  },
  {
    keywords: ['vacciplant'],
    detalle: 'Elicitor biológico autorizado en Kiwi Chile según etiqueta oficial SAG (Laminarina).',
  },
  {
    keywords: ['envidor'],
    detalle: 'Acaricida autorizado explícitamente en Kiwi Chile según etiqueta SAG (Espirodiclofeno).',
  },
  {
    keywords: ['dormex'],
    detalle: 'Fitorregulador rompedor de dormancia autorizado en Kiwi Chile según etiqueta SAG (Cianamida hidrogenada).',
  },
  {
    keywords: ['sitofex'],
    detalle: 'Fitorregulador autorizado en Kiwi Chile según etiqueta SAG para calibre (Forclorfenurón / CPPU).',
  },
];

const KIWI_ADVERTENCIA_REVISAR_KEYWORDS: Array<{ keywords: string[]; detalle: string }> = [
  {
    keywords: ['aceite mineral', 'aceite parafinico', 'citroliv'],
    detalle: 'Riesgo de fitotoxicidad/necrosis en yemas y hojas de kiwi; verificar etiqueta SAG y estado fenológico.',
  },
  {
    keywords: ['giberelico', 'giberelinas', 'progibb'],
    detalle: 'Ácido giberélico no es de uso universal en Kiwi Hayward; verificar etiqueta SAG y variedad antes de aplicar.',
  },
  {
    keywords: ['captan', 'merpan', 'orthocide'],
    detalle: 'Captan requiere confirmar si su etiqueta SAG vigente incluye Kiwi y tolerancia LMR del recibidor.',
  },
];

export function evaluateAutorizacionKiwiPorTexto(
  nombreComercial: string,
  ingredienteActivo = '',
  categoria?: string,
  _esOrganico?: boolean
): {
  autorizadoKiwi: boolean;
  estadoAutorizacionKiwi: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle: string;
} {
  const normProd = normalizeText(nombreComercial);
  const normAll = normalizeText(`${nombreComercial} ${ingredienteActivo}`);

  for (const prohibido of KIWI_PROHIBIDOS_KEYWORDS) {
    if (prohibido.keywords.some((kw) => hasKiwiKeywordToken(normAll, kw))) {
      return {
        autorizadoKiwi: false,
        estadoAutorizacionKiwi: 'no_autorizado',
        autorizadoKiwiDetalle: prohibido.detalle,
      };
    }
  }

  // Fertilizantes minerales, enmiendas nutricionales, desinfectantes de herramientas, protectores de poda u otros insumos sin residuo en fruta
  if (categoria === 'fertilizante' || categoria === 'enmienda') {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'exento',
      autorizadoKiwiDetalle: 'Fertilizante o enmienda nutricional apto para programa de Kiwi (sin carencia SAG).',
    };
  }

  if (categoria === 'desinfectante') {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'exento',
      autorizadoKiwiDetalle:
        'Desinfectante de herramientas de poda, maquinaria o superficies (control Psa). Sin residuo directo en fruta ni carencia SAG.',
    };
  }

  if (categoria === 'protector_poda') {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'exento',
      autorizadoKiwiDetalle:
        'Pasta/protector sellante de cortes de poda en kiwi para prevenir Psa y hongos de madera (uso en madera, 0 días carencia).',
    };
  }

  if (categoria === 'otro_kiwi') {
    return {
      autorizadoKiwi: true,
      estadoAutorizacionKiwi: 'exento',
      autorizadoKiwiDetalle:
        'Insumo auxiliar de manejo en huerto de kiwi sin plaguicidas restringidos (verificar ficha de uso en bodega).',
    };
  }

  // Coadyuvantes y bioestimulantes requieren verificación de etiqueta/LMR (nunca se aprueban a ciegas)
  if (categoria === 'coadyuvante' || categoria === 'bioestimulante') {
    return {
      autorizadoKiwi: false,
      estadoAutorizacionKiwi: 'revisar_etiqueta',
      autorizadoKiwiDetalle:
        'Coadyuvante/bioestimulante: verificar en etiqueta tolerancia en Kiwi, compatibilidad y LMR de exportadora antes de mezclar.',
    };
  }

  for (const advertencia of KIWI_ADVERTENCIA_REVISAR_KEYWORDS) {
    if (advertencia.keywords.some((kw) => hasKiwiKeywordToken(normAll, kw))) {
      return {
        autorizadoKiwi: false,
        estadoAutorizacionKiwi: 'revisar_etiqueta',
        autorizadoKiwiDetalle: advertencia.detalle,
      };
    }
  }

  // Coincidencia estricta por producto comercial confirmado para Kiwi en Chile
  for (const rule of KIWI_AUTORIZADO_KEYWORDS) {
    if (rule.keywords.some((kw) => hasKiwiKeywordToken(normProd, kw))) {
      return {
        autorizadoKiwi: true,
        estadoAutorizacionKiwi: 'autorizado',
        autorizadoKiwiDetalle: rule.detalle,
      };
    }
  }

  return {
    autorizadoKiwi: false,
    estadoAutorizacionKiwi: 'revisar_etiqueta',
    autorizadoKiwiDetalle:
      'Producto sin confirmación automática para cultivo Kiwi; verifica que la etiqueta oficial SAG del producto comercial incluya "Kiwi" y revisa LMR.',
  };
}

export function isWeakIngredienteValue(val: string | undefined, productName = ''): boolean {
  const trimmed = (val || '').trim();
  if (!trimmed) return true;
  const norm = normalizeText(trimmed);
  if (
    norm === 'n a' ||
    norm === 'na' ||
    norm === 's i' ||
    norm === 'si' ||
    norm === 'sin especificar' ||
    norm === 'no especificado' ||
    norm === 'por definir' ||
    norm === 'desconocido' ||
    norm === 'ingrediente activo' ||
    norm === 'varios' ||
    norm === 'pendiente'
  ) {
    return true;
  }
  const normName = normalizeText(productName);
  if (normName && norm === normName && trimmed.length < 30 && !/%|g\/l|g\/kg|npk|\d+-\d+-\d+/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function shouldUpgradeIngredienteActivo(
  currentVal: string | undefined,
  candidateVal: string | undefined,
  productName = ''
): boolean {
  const cand = (candidateVal || '').trim();
  if (!cand || isWeakIngredienteValue(cand, productName)) return false;

  const curr = (currentVal || '').trim();
  if (isWeakIngredienteValue(curr, productName)) return true;

  // Si el actual no trae concentración (% / g/L / g/Kg) pero el oficial SAG/catálogo sí trae concentración detallada, mejorar
  const currHasConc = /(%|\d+\s*(?:g\/l|g\/kg|ml|cc|ppm)|\d+-\d+-\d+)/i.test(curr);
  const candHasConc = /(%|\d+\s*(?:g\/l|g\/kg|ml|cc|ppm)|\d+-\d+-\d+)/i.test(cand);
  if (!currHasConc && candHasConc) {
    const normCurr = normalizeText(curr);
    const normCand = normalizeText(cand);
    const firstWordCurr = normCurr.split(' ')[0];
    if (
      normCand.includes(normCurr) ||
      (firstWordCurr && firstWordCurr.length >= 4 && normCand.includes(firstWordCurr))
    ) {
      return true;
    }
  }

  return false;
}

export interface RetroactiveEnrichDataset {
  inventario: InsumoInventario[];
  labores: RegistroLabor[];
  ordenesTrabajo: OrdenTrabajoFitosanitaria[];
}

export interface RetroactiveEnrichResult extends RetroactiveEnrichDataset {
  changedCount: number;
  changedInventoryCount: number;
  changedLaboresCount: number;
  changedOrdenesCount: number;
}

function isFitoOrFertInventory(item: InsumoInventario): boolean {
  if (item.categoriaBodega === 'material_riego') return false;
  if (item.categoriaBodega === 'fitosanitario') return true;
  return item.categoria === 'fitosanitario' || item.categoria === 'fertilizante';
}

export function enrichRecordsOfflineDeterministic(
  dataset: RetroactiveEnrichDataset
): RetroactiveEnrichResult {
  let changedInventoryCount = 0;
  let changedLaboresCount = 0;
  let changedOrdenesCount = 0;

  // 1. Inventario primero
  const nextInventario: InsumoInventario[] = dataset.inventario.map((item) => {
    if (!isFitoOrFertInventory(item)) return item;

    const match = lookupCatalogoAgroquimico(
      item.nombreComercial,
      item.categoriaFito || item.categoria,
      [] // consultar catálogo oficial base primero para no re-leer valores débiles
    );

    const next = { ...item };
    let changed = false;

    const currentIng =
      item.categoria === 'fertilizante'
        ? item.composicionFertilizante || item.ingredienteActivo
        : item.ingredienteActivo;

    if (match) {
      if (item.categoria === 'fertilizante') {
        const candComp = match.composicionFertilizante || match.ingredienteActivo;
        if (shouldUpgradeIngredienteActivo(item.composicionFertilizante, candComp, item.nombreComercial)) {
          next.composicionFertilizante = candComp;
          changed = true;
        }
        if (shouldUpgradeIngredienteActivo(item.ingredienteActivo, match.ingredienteActivo, item.nombreComercial)) {
          next.ingredienteActivo = match.ingredienteActivo;
          changed = true;
        }
      } else if (
        shouldUpgradeIngredienteActivo(currentIng, match.ingredienteActivo, item.nombreComercial)
      ) {
        next.ingredienteActivo = match.ingredienteActivo;
        changed = true;
      }

      if ((!next.fabricante || next.fabricante === 'Por definir' || next.fabricante === 'N/A') && match.fabricanteSugerido) {
        next.fabricante = match.fabricanteSugerido;
        changed = true;
      }
      if (
        (!next.numeroRegistroSAG || next.numeroRegistroSAG === 'N/A') &&
        match.numeroRegistroSAG
      ) {
        next.numeroRegistroSAG = match.numeroRegistroSAG;
        changed = true;
      }
      if (
        typeof next.periodoCarenciaDias !== 'number' &&
        typeof match.carenciaDias === 'number'
      ) {
        next.periodoCarenciaDias = match.carenciaDias;
        next.tieneCarencia = match.carenciaDias > 0;
        changed = true;
      }
      if (
        typeof next.tiempoReingresoHoras !== 'number' &&
        typeof match.reingresoHoras === 'number'
      ) {
        next.tiempoReingresoHoras = match.reingresoHoras;
        changed = true;
      }
    }

    // Completar carencia/reingreso faltante por texto si aún no tiene
    if (
      typeof next.periodoCarenciaDias !== 'number' ||
      typeof next.tiempoReingresoHoras !== 'number'
    ) {
      const carenciaRef = lookupCarenciaPorTexto(
        `${next.ingredienteActivo || ''} ${next.nombreComercial}`,
        next.categoriaFito || next.categoria
      );
      if (typeof next.periodoCarenciaDias !== 'number' && typeof carenciaRef.carenciaDias === 'number') {
        next.periodoCarenciaDias = carenciaRef.carenciaDias;
        next.tieneCarencia = carenciaRef.carenciaDias > 0;
        changed = true;
      }
      if (typeof next.tiempoReingresoHoras !== 'number' && typeof carenciaRef.reingresoHoras === 'number') {
        next.tiempoReingresoHoras = carenciaRef.reingresoHoras;
        changed = true;
      }
    }

    // Recalcular dosis recomendada cuando falte o tenga el valor genérico antiguo '1.0 kg/ha'
    const dosisSugeridaCatalogo =
      match?.dosisSugerida ||
      lookupDosisRecomendadaChile(
        next.nombreComercial,
        next.ingredienteActivo || next.composicionFertilizante || '',
        next.categoriaFito || next.categoria
      );
    if (
      dosisSugeridaCatalogo &&
      isGenericLegacyDosis(next.dosisRecomendadaHa) &&
      next.dosisRecomendadaHa?.trim() !== dosisSugeridaCatalogo
    ) {
      next.dosisRecomendadaHa = dosisSugeridaCatalogo;
      changed = true;
    }

    // Normalizar ubicación heredada a "Bodega Fitosanitaria"
    const ubicacionNormalizada = normalizeUbicacionBodegaFito(next.ubicacionBodega);
    if (next.ubicacionBodega !== ubicacionNormalizada) {
      next.ubicacionBodega = ubicacionNormalizada;
      changed = true;
    }

    // Recalcular etiqueta Kiwi automática estricta salvo ajuste manual explícito
    if (!isManualKiwiDetalle(next.autorizadoKiwiDetalle)) {
      const kiwiEval =
        match && typeof match.autorizadoKiwi === 'boolean' && match.estadoAutorizacionKiwi
          ? {
              autorizadoKiwi: match.autorizadoKiwi,
              estadoAutorizacionKiwi: match.estadoAutorizacionKiwi,
              autorizadoKiwiDetalle: match.autorizadoKiwiDetalle,
            }
          : evaluateAutorizacionKiwiPorTexto(
              next.nombreComercial,
              next.ingredienteActivo || next.composicionFertilizante || '',
              next.categoriaFito || next.categoria
            );
      if (
        next.autorizadoKiwi !== kiwiEval.autorizadoKiwi ||
        next.estadoAutorizacionKiwi !== kiwiEval.estadoAutorizacionKiwi ||
        next.autorizadoKiwiDetalle !== (kiwiEval.autorizadoKiwiDetalle || next.autorizadoKiwiDetalle)
      ) {
        next.autorizadoKiwi = kiwiEval.autorizadoKiwi;
        next.estadoAutorizacionKiwi = kiwiEval.estadoAutorizacionKiwi;
        if (kiwiEval.autorizadoKiwiDetalle) {
          next.autorizadoKiwiDetalle = kiwiEval.autorizadoKiwiDetalle;
        }
        changed = true;
      }
    }

    if (changed) changedInventoryCount++;
    return changed ? next : item;
  });

  const findInvMatch = (insumoId?: string, nombreInsumo?: string): InsumoInventario | undefined => {
    if (insumoId) {
      const byId = nextInventario.find((i) => i.id === insumoId);
      if (byId) return byId;
    }
    const norm = normalizeText(nombreInsumo || '');
    if (!norm) return undefined;
    return nextInventario.find(
      (i) =>
        isFitoOrFertInventory(i) &&
        (normalizeText(i.nombreComercial) === norm ||
          (stripFormulationTokens(norm).length >= 3 &&
            stripFormulationTokens(normalizeText(i.nombreComercial)) === stripFormulationTokens(norm)))
    );
  };

  // 2. Labores (fitosanitario y fertilizacion)
  const nextLabores: RegistroLabor[] = dataset.labores.map((labor) => {
    if (labor.tipoLabor !== 'fitosanitario' && labor.tipoLabor !== 'fertilizacion') {
      return labor;
    }
    const nombre = (labor.nombreInsumo || '').trim();
    if (!nombre && !labor.insumoId) return labor;

    const inv = findInvMatch(labor.insumoId, nombre);
    const catHint = labor.tipoLabor === 'fertilizacion' ? 'fertilizante' : inv?.categoriaFito || 'fitosanitario';
    const catMatch = lookupCatalogoAgroquimico(
      inv?.nombreComercial || nombre,
      catHint,
      nextInventario
    );

    const next = { ...labor };
    let changed = false;

    if (!next.nombreInsumo && inv?.nombreComercial) {
      next.nombreInsumo = inv.nombreComercial;
      changed = true;
    }

    if (labor.tipoLabor === 'fertilizacion') {
      const candidateComp =
        inv?.composicionFertilizante ||
        catMatch?.composicionFertilizante ||
        inv?.ingredienteActivo ||
        catMatch?.ingredienteActivo;
      if (shouldUpgradeIngredienteActivo(next.composicionQuimica, candidateComp, nombre)) {
        next.composicionQuimica = candidateComp;
        changed = true;
      }
      if (shouldUpgradeIngredienteActivo(next.ingredienteActivo, inv?.ingredienteActivo || catMatch?.ingredienteActivo, nombre)) {
        next.ingredienteActivo = inv?.ingredienteActivo || catMatch?.ingredienteActivo;
        changed = true;
      }
    } else {
      const candidateIng = inv?.ingredienteActivo || catMatch?.ingredienteActivo;
      if (shouldUpgradeIngredienteActivo(next.ingredienteActivo, candidateIng, nombre)) {
        next.ingredienteActivo = candidateIng;
        changed = true;
      }
    }

    if (!isManualKiwiDetalle(next.autorizadoKiwiDetalle)) {
      const kiwiEval =
        inv && typeof inv.autorizadoKiwi === 'boolean' && inv.estadoAutorizacionKiwi
          ? {
              autorizadoKiwi: inv.autorizadoKiwi,
              estadoAutorizacionKiwi: inv.estadoAutorizacionKiwi,
              autorizadoKiwiDetalle: inv.autorizadoKiwiDetalle,
            }
          : evaluateAutorizacionKiwiPorTexto(
              next.nombreInsumo || nombre,
              next.ingredienteActivo || next.composicionQuimica || '',
              catHint
            );
      if (
        next.autorizadoKiwi !== kiwiEval.autorizadoKiwi ||
        next.estadoAutorizacionKiwi !== kiwiEval.estadoAutorizacionKiwi ||
        next.autorizadoKiwiDetalle !== (kiwiEval.autorizadoKiwiDetalle || next.autorizadoKiwiDetalle)
      ) {
        next.autorizadoKiwi = kiwiEval.autorizadoKiwi;
        next.estadoAutorizacionKiwi = kiwiEval.estadoAutorizacionKiwi;
        if (kiwiEval.autorizadoKiwiDetalle) {
          next.autorizadoKiwiDetalle = kiwiEval.autorizadoKiwiDetalle;
        }
        changed = true;
      }
    }

    if (changed) changedLaboresCount++;
    return changed ? next : labor;
  });

  // 3. Órdenes de trabajo fitosanitarias
  const nextOrdenes: OrdenTrabajoFitosanitaria[] = dataset.ordenesTrabajo.map((orden) => {
    if (orden.tipoOrden === 'entrega_material_riego') return orden;
    const next = { ...orden };
    let changed = false;

    const mainInv = findInvMatch(orden.insumoId, orden.nombreInsumo);
    const mainMatch = lookupCatalogoAgroquimico(
      mainInv?.nombreComercial || orden.nombreInsumo,
      mainInv?.categoriaFito || mainInv?.categoria,
      nextInventario
    );
    const mainCandidateIng = mainInv?.ingredienteActivo || mainInv?.composicionFertilizante || mainMatch?.ingredienteActivo;
    if (shouldUpgradeIngredienteActivo(next.ingredienteActivo, mainCandidateIng, orden.nombreInsumo)) {
      next.ingredienteActivo = mainCandidateIng || next.ingredienteActivo;
      changed = true;
    }
    const mainCandidateSag =
      (mainInv?.numeroRegistroSAG && mainInv.numeroRegistroSAG !== 'N/A'
        ? mainInv.numeroRegistroSAG
        : undefined) || mainMatch?.numeroRegistroSAG;
    if (
      (!next.numeroRegistroSAG || next.numeroRegistroSAG === 'N/A' || next.numeroRegistroSAG === 'S/I') &&
      mainCandidateSag
    ) {
      next.numeroRegistroSAG = mainCandidateSag;
      changed = true;
    }

    if (Array.isArray(orden.productos) && orden.productos.length > 0) {
      let productsChanged = false;
      const nextProductos = orden.productos.map((prod) => {
        const pInv = findInvMatch(prod.insumoId, prod.nombreInsumo);
        const pMatch = lookupCatalogoAgroquimico(
          pInv?.nombreComercial || prod.nombreInsumo,
          pInv?.categoriaFito || prod.categoria,
          nextInventario
        );
        const pNext = { ...prod };
        let pChanged = false;

        const candIng =
          pInv?.ingredienteActivo ||
          pInv?.composicionFertilizante ||
          pMatch?.ingredienteActivo;
        if (
          shouldUpgradeIngredienteActivo(
            pNext.ingredienteActivoOComposicion,
            candIng,
            prod.nombreInsumo
          )
        ) {
          pNext.ingredienteActivoOComposicion = candIng;
          pChanged = true;
        }
        const candSag =
          (pInv?.numeroRegistroSAG && pInv.numeroRegistroSAG !== 'N/A'
            ? pInv.numeroRegistroSAG
            : undefined) || pMatch?.numeroRegistroSAG;
        if ((!pNext.numeroRegistroSAG || pNext.numeroRegistroSAG === 'N/A') && candSag) {
          pNext.numeroRegistroSAG = candSag;
          pChanged = true;
        }
        if (!isManualKiwiDetalle(pNext.autorizadoKiwiDetalle)) {
          const kiwiEval =
            pInv && typeof pInv.autorizadoKiwi === 'boolean' && pInv.estadoAutorizacionKiwi
              ? {
                  autorizadoKiwi: pInv.autorizadoKiwi,
                  estadoAutorizacionKiwi: pInv.estadoAutorizacionKiwi,
                  autorizadoKiwiDetalle: pInv.autorizadoKiwiDetalle,
                }
              : evaluateAutorizacionKiwiPorTexto(
                  prod.nombreInsumo,
                  pNext.ingredienteActivoOComposicion || '',
                  pInv?.categoriaFito || prod.categoria
                );
          if (
            pNext.autorizadoKiwi !== kiwiEval.autorizadoKiwi ||
            pNext.estadoAutorizacionKiwi !== kiwiEval.estadoAutorizacionKiwi ||
            pNext.autorizadoKiwiDetalle !== (kiwiEval.autorizadoKiwiDetalle || pNext.autorizadoKiwiDetalle)
          ) {
            pNext.autorizadoKiwi = kiwiEval.autorizadoKiwi;
            pNext.estadoAutorizacionKiwi = kiwiEval.estadoAutorizacionKiwi;
            if (kiwiEval.autorizadoKiwiDetalle) {
              pNext.autorizadoKiwiDetalle = kiwiEval.autorizadoKiwiDetalle;
            }
            pChanged = true;
          }
        }
        if (pChanged) productsChanged = true;
        return pChanged ? pNext : prod;
      });
      if (productsChanged) {
        next.productos = nextProductos;
        changed = true;
      }
    }

    if (changed) changedOrdenesCount++;
    return changed ? next : orden;
  });

  return {
    inventario: nextInventario,
    labores: nextLabores,
    ordenesTrabajo: nextOrdenes,
    changedCount: changedInventoryCount + changedLaboresCount + changedOrdenesCount,
    changedInventoryCount,
    changedLaboresCount,
    changedOrdenesCount,
  };
}

interface ServerBatchItemResult {
  ingredienteActivo?: string;
  composicionFertilizante?: string;
  categoriaSugerida?: string;
  fabricanteSugerido?: string;
  numeroRegistroSAG?: string;
  nombreComercialOficial?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
  dosisSugerida?: string;
  fuente: string;
}

export async function enrichRecordsViaServerBatch(
  dataset: RetroactiveEnrichDataset,
  forceRefreshAll = false
): Promise<RetroactiveEnrichResult> {
  // Primero aplicar pasada determinista local
  const offlinePass = enrichRecordsOfflineDeterministic(dataset);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return offlinePass;
  }

  // Recopilar productos únicos para consultar SAG oficial (+ Gemini si falta ingrediente)
  const itemsMap = new Map<
    string,
    {
      key: string;
      nombreComercial: string;
      categoria?: string;
      numeroRegistroSAG?: string;
      currentIngrediente?: string;
      needsIngrediente?: boolean;
    }
  >();

  const registerQuery = (
    nombreComercial: string,
    categoria?: string,
    numeroRegistroSAG?: string,
    currentIngrediente?: string
  ) => {
    const clean = nombreComercial.trim();
    if (clean.length < 2) return;
    const key = normalizeText(clean);
    if (!key) return;
    const weak = isWeakIngredienteValue(currentIngrediente, clean);
    const existing = itemsMap.get(key);
    if (!existing) {
      itemsMap.set(key, {
        key,
        nombreComercial: clean,
        categoria,
        numeroRegistroSAG,
        currentIngrediente: currentIngrediente || '',
        needsIngrediente: weak || forceRefreshAll,
      });
    } else if (weak && !existing.needsIngrediente) {
      existing.needsIngrediente = true;
    }
  };

  for (const item of offlinePass.inventario) {
    if (!isFitoOrFertInventory(item)) continue;
    const curr =
      item.categoria === 'fertilizante'
        ? item.composicionFertilizante || item.ingredienteActivo
        : item.ingredienteActivo;
    registerQuery(
      item.nombreComercial,
      item.categoriaFito || item.categoria,
      item.numeroRegistroSAG,
      curr
    );
  }
  for (const labor of offlinePass.labores) {
    if (labor.tipoLabor !== 'fitosanitario' && labor.tipoLabor !== 'fertilizacion') continue;
    if (!labor.nombreInsumo) continue;
    const curr =
      labor.tipoLabor === 'fertilizacion'
        ? labor.composicionQuimica || labor.ingredienteActivo
        : labor.ingredienteActivo;
    registerQuery(
      labor.nombreInsumo,
      labor.tipoLabor === 'fertilizacion' ? 'fertilizante' : undefined,
      undefined,
      curr
    );
  }
  for (const orden of offlinePass.ordenesTrabajo) {
    if (orden.tipoOrden === 'entrega_material_riego') continue;
    if (orden.nombreInsumo) {
      registerQuery(
        orden.nombreInsumo,
        undefined,
        orden.numeroRegistroSAG,
        orden.ingredienteActivo
      );
    }
    if (Array.isArray(orden.productos)) {
      for (const p of orden.productos) {
        registerQuery(
          p.nombreInsumo,
          p.categoria,
          p.numeroRegistroSAG,
          p.ingredienteActivoOComposicion
        );
      }
    }
  }

  if (itemsMap.size === 0) {
    return offlinePass;
  }

  let serverResults: Record<string, ServerBatchItemResult> = {};
  try {
    const res = await fetch('/api/agroquimicos/enrich-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: Array.from(itemsMap.values()),
        allowGemini: Boolean(forceRefreshAll),
      }),
    });
    if (!res.ok) return offlinePass;
    const json = await res.json();
    if (!json?.ok || !json?.results) return offlinePass;
    serverResults = json.results as Record<string, ServerBatchItemResult>;
  } catch {
    return offlinePass;
  }

  let extraInv = 0;
  let extraLab = 0;
  let extraOrd = 0;

  const finalInventario = offlinePass.inventario.map((item) => {
    if (!isFitoOrFertInventory(item)) return item;
    const key = normalizeText(item.nombreComercial);
    const srv = serverResults[key];
    if (!srv) return item;

    const next = { ...item };
    let changed = false;

    if (item.categoria === 'fertilizante') {
      const candComp = srv.composicionFertilizante || srv.ingredienteActivo;
      if (shouldUpgradeIngredienteActivo(next.composicionFertilizante, candComp, item.nombreComercial)) {
        next.composicionFertilizante = candComp;
        changed = true;
      }
      if (shouldUpgradeIngredienteActivo(next.ingredienteActivo, srv.ingredienteActivo, item.nombreComercial)) {
        next.ingredienteActivo = srv.ingredienteActivo;
        changed = true;
      }
    } else if (
      shouldUpgradeIngredienteActivo(next.ingredienteActivo, srv.ingredienteActivo, item.nombreComercial) ||
      (forceRefreshAll &&
        srv.fuente === 'sag_oficial' &&
        srv.ingredienteActivo &&
        next.ingredienteActivo !== srv.ingredienteActivo)
    ) {
      next.ingredienteActivo = srv.ingredienteActivo;
      changed = true;
    }

    if (
      srv.numeroRegistroSAG &&
      (!next.numeroRegistroSAG ||
        next.numeroRegistroSAG === 'N/A' ||
        (srv.fuente === 'sag_oficial' && next.numeroRegistroSAG !== srv.numeroRegistroSAG))
    ) {
      next.numeroRegistroSAG = srv.numeroRegistroSAG;
      changed = true;
    }
    if (
      srv.fabricanteSugerido &&
      (!next.fabricante || next.fabricante === 'Por definir' || next.fabricante === 'N/A')
    ) {
      next.fabricante = srv.fabricanteSugerido;
      changed = true;
    }
    if (typeof next.periodoCarenciaDias !== 'number' && typeof srv.carenciaDias === 'number') {
      next.periodoCarenciaDias = srv.carenciaDias;
      next.tieneCarencia = srv.carenciaDias > 0;
      changed = true;
    }
    if (typeof next.tiempoReingresoHoras !== 'number' && typeof srv.reingresoHoras === 'number') {
      next.tiempoReingresoHoras = srv.reingresoHoras;
      changed = true;
    }
    if (
      isGenericLegacyDosis(next.dosisRecomendadaHa) &&
      (srv.dosisSugerida ||
        lookupDosisRecomendadaChile(
          next.nombreComercial,
          next.ingredienteActivo || srv.ingredienteActivo || '',
          next.categoriaFito || srv.categoriaSugerida
        ))
    ) {
      const nextDosis =
        srv.dosisSugerida ||
        lookupDosisRecomendadaChile(
          next.nombreComercial,
          next.ingredienteActivo || srv.ingredienteActivo || '',
          next.categoriaFito || srv.categoriaSugerida
        );
      if (nextDosis && next.dosisRecomendadaHa?.trim() !== nextDosis) {
        next.dosisRecomendadaHa = nextDosis;
        changed = true;
      }
    }

    if (
      typeof srv.autorizadoKiwi === 'boolean' &&
      !isManualKiwiDetalle(next.autorizadoKiwiDetalle)
    ) {
      if (
        next.autorizadoKiwi !== srv.autorizadoKiwi ||
        next.estadoAutorizacionKiwi !== srv.estadoAutorizacionKiwi ||
        (srv.autorizadoKiwiDetalle && next.autorizadoKiwiDetalle !== srv.autorizadoKiwiDetalle)
      ) {
        next.autorizadoKiwi = srv.autorizadoKiwi;
        next.estadoAutorizacionKiwi =
          srv.estadoAutorizacionKiwi || (srv.autorizadoKiwi ? 'autorizado' : 'revisar_etiqueta');
        if (srv.autorizadoKiwiDetalle) {
          next.autorizadoKiwiDetalle = srv.autorizadoKiwiDetalle;
        }
        changed = true;
      }
    }

    if (changed) extraInv++;
    return changed ? next : item;
  });

  const finalLabores = offlinePass.labores.map((labor) => {
    if (labor.tipoLabor !== 'fitosanitario' && labor.tipoLabor !== 'fertilizacion') return labor;
    const nombre = (labor.nombreInsumo || '').trim();
    if (!nombre) return labor;
    const srv = serverResults[normalizeText(nombre)];
    const inv = finalInventario.find(
      (i) => i.id === labor.insumoId || normalizeText(i.nombreComercial) === normalizeText(nombre)
    );
    if (!srv && !inv) return labor;

    const next = { ...labor };
    let changed = false;

    if (labor.tipoLabor === 'fertilizacion') {
      const candComp =
        inv?.composicionFertilizante || srv?.composicionFertilizante || srv?.ingredienteActivo;
      if (shouldUpgradeIngredienteActivo(next.composicionQuimica, candComp, nombre)) {
        next.composicionQuimica = candComp;
        changed = true;
      }
      const candIng = inv?.ingredienteActivo || srv?.ingredienteActivo;
      if (shouldUpgradeIngredienteActivo(next.ingredienteActivo, candIng, nombre)) {
        next.ingredienteActivo = candIng;
        changed = true;
      }
    } else {
      const candIng = inv?.ingredienteActivo || srv?.ingredienteActivo;
      if (
        shouldUpgradeIngredienteActivo(next.ingredienteActivo, candIng, nombre) ||
        (forceRefreshAll &&
          srv?.fuente === 'sag_oficial' &&
          candIng &&
          next.ingredienteActivo !== candIng)
      ) {
        next.ingredienteActivo = candIng;
        changed = true;
      }
    }

    const authKiwi = inv?.autorizadoKiwi ?? srv?.autorizadoKiwi;
    const estadoKiwi = inv?.estadoAutorizacionKiwi ?? srv?.estadoAutorizacionKiwi;
    const detalleKiwi = inv?.autorizadoKiwiDetalle ?? srv?.autorizadoKiwiDetalle;
    if (typeof authKiwi === 'boolean' && !isManualKiwiDetalle(next.autorizadoKiwiDetalle)) {
      if (
        next.autorizadoKiwi !== authKiwi ||
        next.estadoAutorizacionKiwi !== estadoKiwi ||
        (detalleKiwi && next.autorizadoKiwiDetalle !== detalleKiwi)
      ) {
        next.autorizadoKiwi = authKiwi;
        next.estadoAutorizacionKiwi = estadoKiwi;
        if (detalleKiwi) next.autorizadoKiwiDetalle = detalleKiwi;
        changed = true;
      }
    }

    if (changed) extraLab++;
    return changed ? next : labor;
  });

  const finalOrdenes = offlinePass.ordenesTrabajo.map((orden) => {
    if (orden.tipoOrden === 'entrega_material_riego') return orden;
    const next = { ...orden };
    let changed = false;

    const mainKey = normalizeText(orden.nombreInsumo || '');
    const mainSrv = mainKey ? serverResults[mainKey] : undefined;
    const mainInv = finalInventario.find(
      (i) => i.id === orden.insumoId || normalizeText(i.nombreComercial) === mainKey
    );
    const mainCandIng =
      mainInv?.ingredienteActivo ||
      mainInv?.composicionFertilizante ||
      mainSrv?.ingredienteActivo;
    if (
      shouldUpgradeIngredienteActivo(next.ingredienteActivo, mainCandIng, orden.nombreInsumo) ||
      (forceRefreshAll &&
        mainSrv?.fuente === 'sag_oficial' &&
        mainCandIng &&
        next.ingredienteActivo !== mainCandIng)
    ) {
      next.ingredienteActivo = mainCandIng || next.ingredienteActivo;
      changed = true;
    }
    const mainCandSag =
      (mainInv?.numeroRegistroSAG && mainInv.numeroRegistroSAG !== 'N/A'
        ? mainInv.numeroRegistroSAG
        : undefined) || mainSrv?.numeroRegistroSAG;
    if (
      mainCandSag &&
      (!next.numeroRegistroSAG || next.numeroRegistroSAG === 'N/A' || next.numeroRegistroSAG === 'S/I')
    ) {
      next.numeroRegistroSAG = mainCandSag;
      changed = true;
    }

    if (Array.isArray(orden.productos) && orden.productos.length > 0) {
      let productsChanged = false;
      const nextProductos = orden.productos.map((prod) => {
        const pKey = normalizeText(prod.nombreInsumo || '');
        const pSrv = pKey ? serverResults[pKey] : undefined;
        const pInv = finalInventario.find(
          (i) => i.id === prod.insumoId || normalizeText(i.nombreComercial) === pKey
        );
        const pNext = { ...prod };
        let pChanged = false;

        const candIng =
          pInv?.ingredienteActivo ||
          pInv?.composicionFertilizante ||
          pSrv?.ingredienteActivo;
        if (
          shouldUpgradeIngredienteActivo(
            pNext.ingredienteActivoOComposicion,
            candIng,
            prod.nombreInsumo
          ) ||
          (forceRefreshAll &&
            pSrv?.fuente === 'sag_oficial' &&
            candIng &&
            pNext.ingredienteActivoOComposicion !== candIng)
        ) {
          pNext.ingredienteActivoOComposicion = candIng;
          pChanged = true;
        }
        const candSag =
          (pInv?.numeroRegistroSAG && pInv.numeroRegistroSAG !== 'N/A'
            ? pInv.numeroRegistroSAG
            : undefined) || pSrv?.numeroRegistroSAG;
        if (candSag && (!pNext.numeroRegistroSAG || pNext.numeroRegistroSAG === 'N/A')) {
          pNext.numeroRegistroSAG = candSag;
          pChanged = true;
        }
        const authKiwi = pInv?.autorizadoKiwi ?? pSrv?.autorizadoKiwi;
        const estadoKiwi = pInv?.estadoAutorizacionKiwi ?? pSrv?.estadoAutorizacionKiwi;
        const detalleKiwi = pInv?.autorizadoKiwiDetalle ?? pSrv?.autorizadoKiwiDetalle;
        if (typeof authKiwi === 'boolean' && !isManualKiwiDetalle(pNext.autorizadoKiwiDetalle)) {
          if (
            pNext.autorizadoKiwi !== authKiwi ||
            pNext.estadoAutorizacionKiwi !== estadoKiwi ||
            (detalleKiwi && pNext.autorizadoKiwiDetalle !== detalleKiwi)
          ) {
            pNext.autorizadoKiwi = authKiwi;
            pNext.estadoAutorizacionKiwi = estadoKiwi;
            if (detalleKiwi) pNext.autorizadoKiwiDetalle = detalleKiwi;
            pChanged = true;
          }
        }
        if (pChanged) productsChanged = true;
        return pChanged ? pNext : prod;
      });
      if (productsChanged) {
        next.productos = nextProductos;
        changed = true;
      }
    }

    if (changed) extraOrd++;
    return changed ? next : orden;
  });

  const changedInventoryCount = offlinePass.changedInventoryCount + extraInv;
  const changedLaboresCount = offlinePass.changedLaboresCount + extraLab;
  const changedOrdenesCount = offlinePass.changedOrdenesCount + extraOrd;

  return {
    inventario: finalInventario,
    labores: finalLabores,
    ordenesTrabajo: finalOrdenes,
    changedCount: changedInventoryCount + changedLaboresCount + changedOrdenesCount,
    changedInventoryCount,
    changedLaboresCount,
    changedOrdenesCount,
  };
}

