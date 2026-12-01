import type { CategoriaFitosanitario, InsumoInventario } from '../types/campo';

export interface AgroquimicoCatalogEntry {
  aliases: string[];
  ingredienteActivo: string;
  composicionFertilizante?: string;
  categoria?: CategoriaFitosanitario;
  fabricante?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
}

export interface SagProductoOficial {
  registroSag: string;
  numeroRegistroFormateado: string;
  nombreComercial: string;
  titular: string;
  sustanciasActivas: string;
  concentracion: string;
  ingredienteActivoFormateado: string;
  anioPrimeraAutorizacion?: number;
  anioVencimiento?: number;
  esOrganico: boolean;
  categoriaSugerida?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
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
  },
  {
    aliases: ['luna tranquility', 'luna'],
    ingredienteActivo: 'Fluopyram 12.5% + Pyrimethanil 37.5%',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['moon privilege', 'luna privilege'],
    ingredienteActivo: 'Fluopyram 50.0% SC',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['scala', 'scala 40', 'scala 400', 'pyrimethanil'],
    ingredienteActivo: 'Pyrimethanil 40.0% SC',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['teldor', 'teldor 50', 'teldor com', 'fenhexamid'],
    ingredienteActivo: 'Fenhexamid 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 3,
    reingresoHoras: 12,
  },
  {
    aliases: ['rovral', 'rovral 50', 'rovral aquaflo', 'iprodiona', 'iprodione'],
    ingredienteActivo: 'Iprodiona 50.0%',
    categoria: 'fungicida',
    fabricante: 'FMC / Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['captan', 'captan 80', 'merpan', 'orthocide'],
    ingredienteActivo: 'Captan 80.0% WP/WG',
    categoria: 'fungicida',
    fabricante: 'Adama / Arysta',
    carenciaDias: 14,
    reingresoHoras: 48,
  },
  {
    aliases: ['bellis'],
    ingredienteActivo: 'Boscalid 25.2% + Pyraclostrobin 12.8%',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['cantus', 'boscalid'],
    ingredienteActivo: 'Boscalid 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['cabrio', 'comet', 'pyraclostrobin'],
    ingredienteActivo: 'Pyraclostrobin 25.0% EC',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['flint', 'trifloxistrobin', 'trifloxystrobin'],
    ingredienteActivo: 'Trifloxistrobin 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['stroby', 'kresoxim'],
    ingredienteActivo: 'Kresoxim-metil 50.0% SC',
    categoria: 'fungicida',
    fabricante: 'BASF',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['score', 'score 250', 'difenoconazol'],
    ingredienteActivo: 'Difenoconazol 25.0% EC',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['folicur', 'horizont', 'tebuconazol', 'tebuconazole'],
    ingredienteActivo: 'Tebuconazol 25.0% / 43.0%',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['topas', 'penconazol'],
    ingredienteActivo: 'Penconazol 10.0% EC',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['serenade', 'serenade max', 'serenade aso'],
    ingredienteActivo: 'Bacillus subtilis cepa QST 713',
    categoria: 'fungicida_bactericida',
    fabricante: 'Bayer',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['nacillus', 'bacillus'],
    ingredienteActivo: 'Bacillus subtilis / Bacillus velezensis + Bacillus pumilus',
    categoria: 'fungicida_bactericida',
    fabricante: 'Anasac / Bio Insumos Nativa',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['timorex', 'timorex gold'],
    ingredienteActivo: 'Extracto de Melaleuca alternifolia (Árbol del Té) 23.8%',
    categoria: 'fungicida',
    fabricante: 'Stockton / Syngenta',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['botryfun', 'trichonativa', 'trichoderma'],
    ingredienteActivo: 'Trichoderma spp. (cepas nativas antagonistas)',
    categoria: 'fungicida',
    fabricante: 'Bio Insumos Nativa',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['botector'],
    ingredienteActivo: 'Aureobasidium pullulans cepas DSM 14940 y DSM 14941',
    categoria: 'fungicida',
    fabricante: 'bio-ferm / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['polyversum'],
    ingredienteActivo: 'Pythium oligandrum cepa M1',
    categoria: 'fungicida',
    fabricante: 'Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['ziram', 'ziram 90'],
    ingredienteActivo: 'Ziram 76.0% - 90.0% WG',
    categoria: 'fungicida',
    carenciaDias: 21,
    reingresoHoras: 48,
  },
  {
    aliases: ['thiram', 'pomarsol', 'tiram'],
    ingredienteActivo: 'Thiram 80.0% WG/WP',
    categoria: 'fungicida',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['mancozeb', 'dithane', 'manzate', 'penncozeb'],
    ingredienteActivo: 'Mancozeb 75.0% - 80.0% WP/WG',
    categoria: 'fungicida',
    carenciaDias: 21,
    reingresoHoras: 24,
  },
  {
    aliases: ['aliette', 'fosetil', 'fosetil aluminio', 'fosetyl'],
    ingredienteActivo: 'Fosetil-Aluminio 80.0% WG',
    categoria: 'fungicida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['ridomil', 'ridomil gold'],
    ingredienteActivo: 'Metalaxil-M 4.0% + Mancozeb 64.0%',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 21,
    reingresoHoras: 24,
  },
  {
    aliases: ['kumulus', 'tiovit', 'azufre mojable', 'microthiol', 'cosavet'],
    ingredienteActivo: 'Azufre Micronizado 80.0% WG',
    categoria: 'fungicida',
    carenciaDias: 0,
    reingresoHoras: 24,
  },
  {
    aliases: ['bravo', 'daconil', 'clorotalonil', 'clorotalonilo'],
    ingredienteActivo: 'Clorotalonilo 50.0% - 72.0%',
    categoria: 'fungicida',
    fabricante: 'Syngenta / Adama',
    carenciaDias: 14,
    reingresoHoras: 48,
  },
  {
    aliases: ['benlate', 'benomilo', 'carbendazim', 'bavistin'],
    ingredienteActivo: 'Carbendazima 50.0% SC',
    categoria: 'fungicida',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['prolectus', 'fenpirazamina'],
    ingredienteActivo: 'Fenpirazamina 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 3,
    reingresoHoras: 12,
  },
  {
    aliases: ['geoxe'],
    ingredienteActivo: 'Fludioxonil 50.0% WG',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['kenja'],
    ingredienteActivo: 'Isofetamida 40.0% SC',
    categoria: 'fungicida',
    fabricante: 'Summit Agro',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['miravis'],
    ingredienteActivo: 'Pidiflumetofen 20.0% SC',
    categoria: 'fungicida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['mycoshield'],
    ingredienteActivo: 'Oxitetraciclina Clorhidrato 17.0%',
    categoria: 'bactericida',
    carenciaDias: 30,
    reingresoHoras: 12,
  },
  {
    aliases: ['strepto', 'agrimicina', 'streptomicina', 'streptomycin'],
    ingredienteActivo: 'Estreptomicina Sulfato + Oxitetraciclina',
    categoria: 'bactericida',
    carenciaDias: 30,
    reingresoHoras: 12,
  },

  // ================= COBRES, BACTERICIDAS & CONTROL PSA =================
  {
    aliases: ['cuprocol', 'cuproflow', 'cuprox', 'oxicloruro de cobre', 'oxicloruro'],
    ingredienteActivo: 'Oxicloruro de Cobre 70.0% SC (50% Cu metálico)',
    categoria: 'fungicida_bactericida',
    fabricante: 'Anasac / Adama',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['mastercop'],
    ingredienteActivo: 'Sulfato de Cobre Pentahidratado 6.6% SL',
    categoria: 'fungicida_bactericida',
    fabricante: 'Adama',
    carenciaDias: 7,
    reingresoHoras: 24,
  },
  {
    aliases: ['phyton', 'phyton 27'],
    ingredienteActivo: 'Sulfato de Cobre Pentahidratado 21.36% SL',
    categoria: 'fungicida_bactericida',
    fabricante: 'Phyton Corp / Agroconex',
    carenciaDias: 7,
    reingresoHoras: 24,
  },
  {
    aliases: ['kocide', 'kocide 2000', 'kocide opti', 'champ', 'badge', 'hidroxido de cobre'],
    ingredienteActivo: 'Hidróxido de Cobre 35.0% - 53.8% WG',
    categoria: 'fungicida_bactericida',
    fabricante: 'Corteva / Nufarm',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['nordox', 'nordox 75', 'nordox super', 'oxido cuproso'],
    ingredienteActivo: 'Óxido Cuproso 75.0% - 86.0% WG',
    categoria: 'fungicida_bactericida',
    fabricante: 'Nordox / Anasac',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['caldo bordeles', 'bordeles', 'cuprocaffaro', 'bordeaux'],
    ingredienteActivo: 'Sulfato Cuprocálcico (Caldo Bordelés) 20% Cu',
    categoria: 'fungicida_bactericida',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['kasumin', 'kasugamicina', 'kasumin 2l'],
    ingredienteActivo: 'Kasugamicina 2.0% SL',
    categoria: 'bactericida',
    fabricante: 'Arysta / UPL',
    carenciaDias: 21,
    reingresoHoras: 12,
  },
  {
    aliases: ['problatt', 'bactrione', 'cobre sistemico'],
    ingredienteActivo: 'Complejo Orgánico de Cobre + Extractos Vegetales',
    categoria: 'bactericida',
  },
  {
    aliases: ['fosfito de potasio', 'phosgard', 'nutriphite', 'agri-fos', 'k-phite'],
    ingredienteActivo: 'Fosfito de Potasio (Ácido Fosforoso 30-50%)',
    categoria: 'elicitor_psa',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['bion', 'bion 50', 'actigard', 'acibenzolar'],
    ingredienteActivo: 'Acibenzolar-S-metil 50.0% WG',
    categoria: 'elicitor_psa',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['vacciplant', 'laminarina'],
    ingredienteActivo: 'Laminarina 4.5% SL',
    categoria: 'elicitor_psa',
    fabricante: 'UPL / Arysta',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['quitosano', 'chitosan', 'biorend'],
    ingredienteActivo: 'Quitosano (Poli-D-Glucosamina)',
    categoria: 'elicitor_psa',
    carenciaDias: 0,
    reingresoHoras: 4,
  },

  // ================= INSECTICIDAS & ACARICIDAS =================
  {
    aliases: ['envidor', 'spirodiclofen'],
    ingredienteActivo: 'Spirodiclofen 24.0% SC',
    categoria: 'acaricida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['oberon', 'spiromesifen'],
    ingredienteActivo: 'Spiromesifen 24.0% SC',
    categoria: 'acaricida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['abamectina', 'vertimec', 'abamex', 'acaramik', 'fast', 'dynamec'],
    ingredienteActivo: 'Abamectina 1.8% EC',
    categoria: 'acaricida',
    fabricante: 'Syngenta / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['zoom', 'etoxazol'],
    ingredienteActivo: 'Etoxazol 11.0% SC',
    categoria: 'acaricida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['ortus', 'fenpiroximato'],
    ingredienteActivo: 'Fenpiroximato 5.0% SC',
    categoria: 'acaricida',
    fabricante: 'Nichino / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['danitol', 'fenpropatrin'],
    ingredienteActivo: 'Fenpropatrin 10.0% - 30.0% EC',
    categoria: 'acaricida',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['movento', 'spirotetramat'],
    ingredienteActivo: 'Spirotetramat 15.0% OD',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['coragen', 'clorantraniliprol', 'altacor'],
    ingredienteActivo: 'Clorantraniliprol 20.0% SC / 35% WG',
    categoria: 'insecticida',
    fabricante: 'FMC',
    carenciaDias: 14,
    reingresoHoras: 4,
  },
  {
    aliases: ['delegate', 'spinetoram', 'radiant'],
    ingredienteActivo: 'Spinetoram 25.0% WG',
    categoria: 'insecticida',
    fabricante: 'Corteva',
    carenciaDias: 7,
    reingresoHoras: 4,
  },
  {
    aliases: ['success', 'entrust', 'spinosad'],
    ingredienteActivo: 'Spinosad 48.0% SC',
    categoria: 'insecticida',
    fabricante: 'Corteva',
    carenciaDias: 7,
    reingresoHoras: 4,
  },
  {
    aliases: ['karate', 'karate zeon', 'lambda cihalotrina', 'lambdacihalotrina', 'zero'],
    ingredienteActivo: 'Lambda-cihalotrina 5.0% CS',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['engeo'],
    ingredienteActivo: 'Thiamethoxam 14.1% + Lambda-cihalotrina 10.6%',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 21,
    reingresoHoras: 24,
  },
  {
    aliases: ['calypso', 'thiacloprid'],
    ingredienteActivo: 'Thiacloprid 48.0% SC',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['confidor', 'imidacloprid', 'punto', 'gaucho'],
    ingredienteActivo: 'Imidacloprid 35.0% SC / 70% WP',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 21,
    reingresoHoras: 12,
  },
  {
    aliases: ['mospilan', 'acetamiprid', 'rescate'],
    ingredienteActivo: 'Acetamiprid 20.0% SP / 70% WP',
    categoria: 'insecticida',
    fabricante: 'Anasac / Summit Agro',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['sivanto', 'flupyradifurona'],
    ingredienteActivo: 'Flupyradifurona 20.0% SL',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 4,
  },
  {
    aliases: ['actara', 'thiamethoxam'],
    ingredienteActivo: 'Thiamethoxam 25.0% WG',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 21,
    reingresoHoras: 12,
  },
  {
    aliases: ['proclaim', 'benzoato de emamectina', 'emamectina'],
    ingredienteActivo: 'Benzoato de Emamectina 5.0% SG',
    categoria: 'insecticida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['dipel', 'bacillus thuringiensis', 'thuricide', 'javeln', 'xentari'],
    ingredienteActivo: 'Bacillus thuringiensis var. kurstaki',
    categoria: 'insecticida',
    fabricante: 'Valent / Sumitomo',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['aceite agricola', 'aceite mineral', 'citroliv', 'sunspray', 'triunfo', 'aceite parafinico'],
    ingredienteActivo: 'Aceite Mineral Parafínico 80.0% - 98.0% EC',
    categoria: 'insecticida',
    carenciaDias: 1,
    reingresoHoras: 12,
  },
  {
    aliases: ['applaud', 'buprofezin'],
    ingredienteActivo: 'Buprofezin 25.0% WP',
    categoria: 'insecticida',
    fabricante: 'Nichino / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['admiral', 'pyriproxyfen'],
    ingredienteActivo: 'Piriproxifeno 10.0% EC',
    categoria: 'insecticida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['lorsban', 'clorpirifos', 'pirinex', 'clorpirifos metil'],
    ingredienteActivo: 'Clorpirifos 48.0% EC / 75% WG',
    categoria: 'insecticida',
    carenciaDias: 21,
    reingresoHoras: 24,
  },
  {
    aliases: ['decis', 'deltametrina'],
    ingredienteActivo: 'Deltametrina 2.5% - 10.0% EC',
    categoria: 'insecticida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },

  // ================= HERBICIDAS =================
  {
    aliases: ['roundup', 'glifosato', 'ranger', 'touchdown', 'credit', 'glifo', 'panzer', 'faena'],
    ingredienteActivo: 'Glifosato (Sal isopropilamina / potásica) 48.0% - 74.7%',
    categoria: 'herbicida',
    fabricante: 'Bayer / Syngenta / Anasac',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['gramoxone', 'paraquat', 'cerillo', 'parakill'],
    ingredienteActivo: 'Paraquat Dicloruro 20.0% - 27.6% SL',
    categoria: 'herbicida',
    fabricante: 'Syngenta',
    carenciaDias: 7,
    reingresoHoras: 24,
  },
  {
    aliases: ['basta', 'glufosinato', 'liberty', 'finale', 'ignite'],
    ingredienteActivo: 'Glufosinato de Amonio 15.0% - 20.0% SL',
    categoria: 'herbicida',
    fabricante: 'BASF / Bayer',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['alion', 'indaziflam', 'esplanade'],
    ingredienteActivo: 'Indaziflam 50.0% SC',
    categoria: 'herbicida',
    fabricante: 'Bayer',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['goal', 'oxifluorfen', 'oxyfluorfen', 'galigan', 'kobe'],
    ingredienteActivo: 'Oxyfluorfen 24.0% EC / 48.0% SC',
    categoria: 'herbicida',
    fabricante: 'Corteva / Adama',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['simazina', 'gesatop', 'simazin'],
    ingredienteActivo: 'Simazina 50.0% SC / 90.0% WG',
    categoria: 'herbicida',
    fabricante: 'Syngenta / Adama',
    carenciaDias: 30,
    reingresoHoras: 12,
  },
  {
    aliases: ['shark', 'spotlight', 'carfentrazone', 'aurora'],
    ingredienteActivo: 'Carfentrazone-etil 24.0% - 40.0%',
    categoria: 'herbicida',
    fabricante: 'FMC',
    carenciaDias: 7,
    reingresoHoras: 12,
  },
  {
    aliases: ['pledge', 'flumioxazin', 'sumisoya'],
    ingredienteActivo: 'Flumioxazin 50.0% WP/WG',
    categoria: 'herbicida',
    fabricante: 'Sumitomo / Valent',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['select', 'cletodim', 'centurion'],
    ingredienteActivo: 'Cletodim 24.0% EC',
    categoria: 'herbicida',
    fabricante: 'UPL / Arysta',
    carenciaDias: 14,
    reingresoHoras: 24,
  },
  {
    aliases: ['h1 super', 'galant', 'haloxifop', 'verdict'],
    ingredienteActivo: 'Haloxifop-R-metil 10.4% - 54.0% EC',
    categoria: 'herbicida',
    fabricante: 'Corteva / Anasac',
    carenciaDias: 14,
    reingresoHoras: 12,
  },
  {
    aliases: ['prowl', 'stomp', 'pendimetalina', 'pendimethalin'],
    ingredienteActivo: 'Pendimetalina 33.0% - 45.5%',
    categoria: 'herbicida',
    fabricante: 'BASF',
    carenciaDias: 30,
    reingresoHoras: 24,
  },
  {
    aliases: ['mcpa', 'hierbax'],
    ingredienteActivo: 'Ácido MCPA 75.0% SL',
    categoria: 'herbicida',
    carenciaDias: 14,
    reingresoHoras: 48,
  },
  {
    aliases: ['2,4-d', '2 4 d', 'amina', 'esteron'],
    ingredienteActivo: '2,4-D (Sal Amina) 48.0% - 72.0% SL',
    categoria: 'herbicida',
    carenciaDias: 14,
    reingresoHoras: 48,
  },
  {
    aliases: ['diuron', 'karmex'],
    ingredienteActivo: 'Diurón 80.0% WG/WP',
    categoria: 'herbicida',
    carenciaDias: 30,
    reingresoHoras: 12,
  },
  {
    aliases: ['heat', 'saflufenacil'],
    ingredienteActivo: 'Saflufenacil 70.0% WG',
    categoria: 'herbicida',
    fabricante: 'BASF',
    carenciaDias: 14,
    reingresoHoras: 12,
  },

  // ================= FITORREGULADORES & ROMPEDORES DE DORMANCIA =================
  {
    aliases: ['dormex', 'cianamida', 'cianamida hidrogenada'],
    ingredienteActivo: 'Cianamida Hidrogenada 52.0% SL',
    categoria: 'fitorregulador',
    fabricante: 'AlzChem / Bayer / Anasac',
    carenciaDias: 90,
    reingresoHoras: 48,
  },
  {
    aliases: ['erger', 'erger g'],
    ingredienteActivo: 'Nitrógeno Inorgánico 15% + Polisacáridos y Compuestos Reactivadores',
    categoria: 'fitorregulador',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 12,
  },
  {
    aliases: ['siberio'],
    ingredienteActivo: 'Factores nitrogenados orgánicos + polisacáridos bioestimulantes',
    categoria: 'fitorregulador',
    fabricante: 'Green Has',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['sitofex', 'cppu', 'forclorfenuron', 'prestize', 'capo'],
    ingredienteActivo: 'Forclorfenurón (CPPU) 1.0% SL',
    categoria: 'fitorregulador',
    fabricante: 'AlzChem / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['progibb', 'giberelico', 'acido giberelico', 'ga3', 'gibb', 'activol'],
    ingredienteActivo: 'Ácido Giberélico (GA3) 10.0% - 40.0% SG/SL',
    categoria: 'fitorregulador',
    fabricante: 'Valent / Sumitomo',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['promalin', 'perlan', 'maxcel'],
    ingredienteActivo: '6-Benciladenina 1.8% + Giberelinas (GA4+GA7) 1.8%',
    categoria: 'fitorregulador',
    fabricante: 'Valent / Fine Agrochemicals',
    carenciaDias: 0,
    reingresoHoras: 12,
  },
  {
    aliases: ['benefit', 'benefit pz'],
    ingredienteActivo: 'Nucleótidos + Aminoácidos + Ácidos Orgánicos (Bio-promotor de calibre)',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['ethrel', 'etefon', 'ethephon'],
    ingredienteActivo: 'Etefón 48.0% SL',
    categoria: 'fitorregulador',
    fabricante: 'Bayer',
    carenciaDias: 7,
    reingresoHoras: 48,
  },
  {
    aliases: ['ana', 'acido naftalenacetico', 'fruitone'],
    ingredienteActivo: 'Ácido Alfa-Naftalenacético (ANA)',
    categoria: 'fitorregulador',
    carenciaDias: 7,
    reingresoHoras: 12,
  },

  // ================= COADYUVANTES =================
  {
    aliases: ['break-thru', 'break thru', 'breakthru'],
    ingredienteActivo: 'Poliéter-polimetilsiloxano copolímero 100%',
    categoria: 'coadyuvante',
    fabricante: 'Evonik / BASF',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['silwet', 'silwet l-77'],
    ingredienteActivo: 'Heptametiltrisiloxano polialquileno óxido modificado 100%',
    categoria: 'coadyuvante',
    fabricante: 'UPL / Momentive',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['agral', 'agral 90'],
    ingredienteActivo: 'Nonilfenol polietoxilado 90.0%',
    categoria: 'coadyuvante',
    fabricante: 'Syngenta',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['inex-a', 'inex a', 'inex'],
    ingredienteActivo: 'Alcohol graso etoxilado + Poliéter siloxano',
    categoria: 'coadyuvante',
    fabricante: 'Cosmocel',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['li-700', 'li 700'],
    ingredienteActivo: 'Fosfatidilcolina + Ácido Propiónico 70%',
    categoria: 'coadyuvante',
    fabricante: 'Loveland / Anasac',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['nu-film', 'nu film', 'pinolene'],
    ingredienteActivo: 'Di-1-p-menteno (Resina de pino) 96.0%',
    categoria: 'coadyuvante',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['bond', 'tactil', 'lander', 'surfactante', 'acidificante'],
    ingredienteActivo: 'Látex sintético / Alcohol etoxilado / Regulador de pH',
    categoria: 'coadyuvante',
    carenciaDias: 0,
    reingresoHoras: 4,
  },

  // ================= BIOESTIMULANTES =================
  {
    aliases: ['kelpak'],
    ingredienteActivo: 'Extracto de algas marinas Ecklonia maxima (Auxinas y Citoquininas naturales)',
    categoria: 'bioestimulante',
    fabricante: 'BASF / Kelp Products',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['acadian', 'stimplex', 'algamar', 'seaweed', 'marino'],
    ingredienteActivo: 'Extracto puro de algas marinas Ascophyllum nodosum',
    categoria: 'bioestimulante',
    fabricante: 'Acadian Plant Health',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['megafol'],
    ingredienteActivo: 'Aminoácidos vegetales + Betaínas + Extracto de Ascophyllum nodosum',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['isabion'],
    ingredienteActivo: 'Aminoácidos libres y péptidos de cadena corta (N 10%)',
    categoria: 'bioestimulante',
    fabricante: 'Syngenta',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['kendal'],
    ingredienteActivo: 'Oligosacáridos + Saponinas vegetales + L-Glutatión (Bioinductor)',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['radifarm'],
    ingredienteActivo: 'Polisacáridos + Aminoácidos + Saponinas + Betaínas (Enraizante)',
    categoria: 'bioestimulante',
    fabricante: 'Valagro',
    carenciaDias: 0,
    reingresoHoras: 4,
  },
  {
    aliases: ['terra-sorb', 'terrasorb', 'aminoquelant', 'aminoterra', 'basfoliar kelp'],
    ingredienteActivo: 'L-α-Aminoácidos libres de hidrólisis enzimática + Microelementos',
    categoria: 'bioestimulante',
    carenciaDias: 0,
    reingresoHoras: 4,
  },

  // ================= ENMIENDAS =================
  {
    aliases: ['yeso', 'yeso agricola', 'sulfato de calcio', 'sopical', 'gypsum'],
    ingredienteActivo: 'Sulfato de Calcio Dihidratado (CaSO4·2H2O) 90–95%',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
  },
  {
    aliases: ['cal', 'cal agricola', 'carbonato de calcio', 'calcita'],
    ingredienteActivo: 'Carbonato de Calcio (CaCO3) 90–98%',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
  },
  {
    aliases: ['dolomita', 'cal dolomitica'],
    ingredienteActivo: 'Carbonato de Calcio y Magnesio (CaMg(CO3)2)',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
  },
  {
    aliases: ['azufre agricola', 'azufre elemental', 'azufre suelo', 'azufre granular', 'tiger 90'],
    ingredienteActivo: 'Azufre Elemental (S) 90.0% - 99.0%',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
  },
  {
    aliases: ['acido humico', 'acidos humicos', 'humic', 'leonardita', 'powhumus', 'humita', 'blackjak'],
    ingredienteActivo: 'Ácidos Húmicos y Fúlvicos de Leonardita (Extracto Húmico Total)',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
  },
  {
    aliases: ['compost', 'guano', 'humus de lombriz', 'bocashi'],
    ingredienteActivo: 'Materia Orgánica Estabilizada + Ácidos Húmicos y Microbiología Benéfica',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 0,
  },
  {
    aliases: ['kaolin', 'caolin', 'surround', 'pantalla solar'],
    ingredienteActivo: 'Caolín Calcinado (Silicato de Aluminio Hidratado) 95.0%',
    categoria: 'enmienda',
    carenciaDias: 0,
    reingresoHoras: 4,
  },

  // ================= FERTILIZANTES COMUNES =================
  {
    aliases: ['nitrato de calcio', 'calcinit', 'yara calcinit', 'tropicote'],
    ingredienteActivo: 'Nitrato de Calcio (N 15.5% + CaO 26.5%)',
    composicionFertilizante: '15.5-0-0 + 26.5 CaO',
    categoria: 'fertilizante',
    fabricante: 'Yara / SQM',
  },
  {
    aliases: ['nitrato de potasio', 'ultrasol k', 'multi-k', 'krista k'],
    ingredienteActivo: 'Nitrato de Potasio (13-0-46)',
    composicionFertilizante: '13-0-46 (13% N-NO3 + 46% K2O)',
    categoria: 'fertilizante',
    fabricante: 'SQM / Haifa / Yara',
  },
  {
    aliases: ['urea', 'urea granulada', 'urea perlada'],
    ingredienteActivo: 'Urea Agrícola (N 46%)',
    composicionFertilizante: '46-0-0 (46% Nitrógeno Ureico)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['sulfato de amonio', 'sam'],
    ingredienteActivo: 'Sulfato de Amonio (21-0-0 + 24S)',
    composicionFertilizante: '21-0-0 + 24 S (21% N-NH4 + 24% S)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['map', 'fosfato monoamonico', 'ultrasol map', 'krista map'],
    ingredienteActivo: 'Fosfato Monoamónico Soluble (12-61-0)',
    composicionFertilizante: '12-61-0 (12% N-NH4 + 61% P2O5)',
    categoria: 'fertilizante',
    fabricante: 'SQM / Yara',
  },
  {
    aliases: ['dap', 'fosfato diamonico'],
    ingredienteActivo: 'Fosfato Diamónico Granulado (18-46-0)',
    composicionFertilizante: '18-46-0 (18% N + 46% P2O5)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['sulfato de potasio', 'sop', 'ultrasol sop', 'krista sop'],
    ingredienteActivo: 'Sulfato de Potasio Soluble (0-0-50 + 18S)',
    composicionFertilizante: '0-0-50 + 18 S (50% K2O + 18% S)',
    categoria: 'fertilizante',
    fabricante: 'SQM / Yara',
  },
  {
    aliases: ['cloruro de potasio', 'kcl', 'muriato de potasio'],
    ingredienteActivo: 'Cloruro de Potasio (0-0-60)',
    composicionFertilizante: '0-0-60 (60% K2O)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['nitrato de magnesio', 'magnisal', 'krista mg'],
    ingredienteActivo: 'Nitrato de Magnesio Hexahidratado (11-0-0 + 15.8 MgO)',
    composicionFertilizante: '11-0-0 + 15.8 MgO',
    categoria: 'fertilizante',
    fabricante: 'Haifa / Yara',
  },
  {
    aliases: ['sulfato de magnesio', 'epsomita', 'kieserita', 'ultrasol mg'],
    ingredienteActivo: 'Sulfato de Magnesio Heptahidratado (16 MgO + 32 SO3)',
    composicionFertilizante: '0-0-0 + 16 MgO + 13 S',
    categoria: 'fertilizante',
  },
  {
    aliases: ['solubor', 'borax', 'octaborato', 'acido borico', 'borsat'],
    ingredienteActivo: 'Octaborato Disódico Tetrahidratado / Boro Soluble (B 20.5%)',
    composicionFertilizante: 'B 20.5% soluble (Boro foliar / suelo)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['sulfato de zinc', 'zinc quelatado', 'quelato de zinc'],
    ingredienteActivo: 'Sulfato / Quelato de Zinc (Zn)',
    composicionFertilizante: 'Zn 22% - 35% (Zinc + Azufre)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['sequestrene', 'quelato de hierro', 'hierro eddha', 'ferrostrene', 'fe eddha'],
    ingredienteActivo: 'Hierro Quelatado EDDHA 6.0% (Isómero orto-orto)',
    composicionFertilizante: 'Fe EDDHA 6.0% soluble',
    categoria: 'fertilizante',
    fabricante: 'Syngenta',
  },
  {
    aliases: ['ultrasol multiproposito', 'kristalon', 'hakaphos', '18-18-18'],
    ingredienteActivo: 'NPK Completo Balanceado + Microelementos Quelatados',
    composicionFertilizante: '18-18-18 + 2 MgO + B, Cu, Fe, Mn, Mo, Zn',
    categoria: 'fertilizante',
  },
  {
    aliases: ['basacote', 'osmocote', 'multicote'],
    ingredienteActivo: 'NPK de Liberación Controlada Recubierto + Microelementos',
    composicionFertilizante: '16-8-12 + 2 MgO + Microelementos',
    categoria: 'fertilizante',
  },
  {
    aliases: ['acido fosforico'],
    ingredienteActivo: 'Ácido Fosfórico Agrícola 75% - 85% (P2O5 54-61%)',
    composicionFertilizante: '0-54-0 / 0-61-0 (Fertirriego + Acidificante)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['acido nitrico'],
    ingredienteActivo: 'Ácido Nítrico Agrícola 55% - 62% (N 12-13%)',
    composicionFertilizante: '12-0-0 (Fertirriego + Acidificante)',
    categoria: 'fertilizante',
  },
  {
    aliases: ['nitromag', 'nitromix', 'amoniaco', 'nitrato de amonio', 'nitram', 'can 27'],
    ingredienteActivo: 'Nitrato de Amonio Calcáreo (27-0-0 + 6 CaO)',
    composicionFertilizante: '27-0-0 (13.5% N-NO3 + 13.5% N-NH4) + CaO',
    categoria: 'fertilizante',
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
      return {
        ingredienteActivo: ing || comp,
        composicionFertilizante: comp || undefined,
        categoriaSugerida: item.categoriaFito || item.categoria,
        fabricanteSugerido: item.fabricante,
        numeroRegistroSAG:
          item.numeroRegistroSAG && item.numeroRegistroSAG !== 'N/A'
            ? item.numeroRegistroSAG
            : undefined,
        carenciaDias:
          typeof item.periodoCarenciaDias === 'number' ? item.periodoCarenciaDias : undefined,
        reingresoHoras:
          typeof item.tiempoReingresoHoras === 'number' ? item.tiempoReingresoHoras : undefined,
        fuente: 'inventario_local',
      };
    }
  }

  // 2. Coincidencia exacta contra alias del catálogo chileno
  for (const entry of CATALOGO_AGROQUIMICOS_CHILE) {
    for (const alias of entry.aliases) {
      const normAlias = normalizeText(alias);
      if (normAlias === normInput || (strippedInput && normAlias === strippedInput)) {
        return {
          ingredienteActivo: entry.ingredienteActivo,
          composicionFertilizante: entry.composicionFertilizante,
          categoriaSugerida: entry.categoria,
          fabricanteSugerido: entry.fabricante,
          carenciaDias: entry.carenciaDias ?? (entry.categoria === 'fertilizante' ? 0 : undefined),
          reingresoHoras:
            entry.reingresoHoras ?? (entry.categoria === 'fertilizante' ? 0 : undefined),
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
    return {
      ingredienteActivo: bestEntry.ingredienteActivo,
      composicionFertilizante: bestEntry.composicionFertilizante,
      categoriaSugerida: bestEntry.categoria,
      fabricanteSugerido: bestEntry.fabricante,
      carenciaDias:
        bestEntry.carenciaDias ?? (bestEntry.categoria === 'fertilizante' ? 0 : undefined),
      reingresoHoras:
        bestEntry.reingresoHoras ?? (bestEntry.categoria === 'fertilizante' ? 0 : undefined),
      fuente: 'catalogo_sag',
    };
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
  { keywords: ['bacillus', 'trichoderma', 'aureobasidium', 'pythium', 'melaleuca', 'laminarina', 'quitosano', 'extracto'], carenciaDias: 0, reingresoHoras: 4 },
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
  if (categoria === 'fertilizante' || categoria === 'enmienda') {
    return { carenciaDias: 0, reingresoHoras: 0 };
  }
  if (categoria === 'coadyuvante' || categoria === 'bioestimulante') {
    return { carenciaDias: 0, reingresoHoras: 4 };
  }
  return {};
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

export async function searchSagOfficialProducts(
  query: string,
  limit = 10,
  signal?: AbortSignal
): Promise<{ status: SagRegistryStatus | null; items: SagProductoOficial[] }> {
  const clean = query.trim();
  if (clean.length < 2) {
    return { status: null, items: [] };
  }
  try {
    const res = await fetch(
      `/api/sag/search?q=${encodeURIComponent(clean)}&limit=${encodeURIComponent(String(limit))}`,
      { signal }
    );
    if (!res.ok) return { status: null, items: [] };
    const data = await res.json();
    return {
      status: data?.status || null,
      items: Array.isArray(data?.items) ? data.items : [],
    };
  } catch {
    return { status: null, items: [] };
  }
}
