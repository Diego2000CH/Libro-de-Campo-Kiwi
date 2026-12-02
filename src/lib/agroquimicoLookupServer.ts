import { GoogleGenAI, Type } from '@google/genai';

export interface ServerIngredienteLookupResult {
  ingredienteActivo: string;
  composicionFertilizante?: string;
  categoriaSugerida?: string;
  fabricanteSugerido?: string;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';
  autorizadoKiwiDetalle?: string;
}

const lookupCache = new Map<string, ServerIngredienteLookupResult>();

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

export async function lookupIngredienteActivoWithGemini(params: {
  nombreComercial: string;
  categoria?: string;
}): Promise<ServerIngredienteLookupResult> {
  const cleanName = params.nombreComercial.trim();
  const cleanCat = (params.categoria || '').trim();
  const cacheKey = `${cleanName.toLowerCase()}::${cleanCat.toLowerCase()}`;

  const cached = lookupCache.get(cacheKey);
  if (cached) return cached;

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const prompt = `Eres un ingeniero agrónomo especialista en registro fitosanitario SAG (Servicio Agrícola y Ganadero de Chile), enmiendas y fertilizantes frutales (especialmente Kiwi Hayward y frutales de hoja caduca).

Producto comercial ingresado: "${cleanName}"
${cleanCat ? `Categoría seleccionada en bodega: "${cleanCat}"` : ''}

Devuelve en JSON el ingrediente activo oficial (con su concentración porcentual típica si es conocida en Chile), la composición N-P-K/mineral si corresponde a fertilizante o enmienda, el fabricante comercial más común en Chile, la carencia referencial en días para kiwi/frutales (0 si exento, o -1 si se desconoce), las horas de reingreso REI referenciales (-1 si se desconoce), y si el producto está autorizado/apto para usarse en cultivo de Kiwi en Chile.
Reglas estrictas:
- Responde en español técnico agronómico.
- Si el texto no corresponde a ningún producto agrícola real o es demasiado ambiguo para saber con certeza su ingrediente activo, devuelve cadenas vacías "" en los campos de texto y -1 en carenciaDias/reingresoHoras (no inventes ni adivines).
- Para fertilizantes, coloca la fórmula N-P-K / nutrientes en "composicionFertilizante" y el nombre químico en "ingredienteActivo".
- En "estadoAutorizacionKiwi": usa "autorizado" si el plaguicida tiene uso autorizado SAG en kiwi en Chile; "exento" si es fertilizante, enmienda, coadyuvante o bioestimulante apto; "no_autorizado" si está prohibido/cancelado por SAG (ej. clorpirifos) o es incompatible/no recomendado en kiwi; o "revisar_etiqueta" si depende de etiqueta específica.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          ingredienteActivo: {
            type: Type.STRING,
            description:
              'Ingrediente(s) activo(s) oficial(es) y concentración típica (ej. "Cyprodinil 37.5% + Fludioxonil 25.0%"). Vacío si no es identificable.',
          },
          composicionFertilizante: {
            type: Type.STRING,
            description:
              'Composición N-P-K y elementos secundarios/micros si es fertilizante o enmienda mineral (ej. "15.5-0-0 + 26.5 CaO"). Vacío si no aplica.',
          },
          categoriaSugerida: {
            type: Type.STRING,
            description:
              'Una de: herbicida, fungicida, acaricida, insecticida, coadyuvante, bactericida, bioestimulante, fitorregulador, fungicida_bactericida, elicitor_psa, enmienda, fertilizante, o vacío.',
          },
          fabricanteSugerido: {
            type: Type.STRING,
            description: 'Fabricante o distribuidor principal en Chile (ej. Syngenta, Bayer, BASF, Anasac). Vacío si no se conoce.',
          },
          carenciaDias: {
            type: Type.INTEGER,
            description: 'Días de carencia referencial SAG en frutales/kiwi (0 si exento, -1 si no aplica o desconocido).',
          },
          reingresoHoras: {
            type: Type.INTEGER,
            description: 'Horas de reingreso REI referenciales en etiqueta SAG (ej. 4, 12, 24, 48; -1 si desconocido).',
          },
          autorizadoKiwi: {
            type: Type.BOOLEAN,
            description: 'true si el producto está autorizado o es apto (exento/nutrición) para cultivo de Kiwi en Chile.',
          },
          estadoAutorizacionKiwi: {
            type: Type.STRING,
            description: 'Una de: autorizado, no_autorizado, revisar_etiqueta, exento.',
          },
          autorizadoKiwiDetalle: {
            type: Type.STRING,
            description: 'Nota técnica breve en español sobre su autorización SAG/LMR en kiwi.',
          },
        },
        required: ['ingredienteActivo'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Partial<ServerIngredienteLookupResult>;

  const carenciaNum = typeof parsed.carenciaDias === 'number' ? parsed.carenciaDias : -1;
  const reingresoNum = typeof parsed.reingresoHoras === 'number' ? parsed.reingresoHoras : -1;
  const validStates = ['autorizado', 'no_autorizado', 'revisar_etiqueta', 'exento'] as const;
  const estadoAuth = validStates.includes(parsed.estadoAutorizacionKiwi as any)
    ? (parsed.estadoAutorizacionKiwi as ServerIngredienteLookupResult['estadoAutorizacionKiwi'])
    : undefined;

  const result: ServerIngredienteLookupResult = {
    ingredienteActivo: String(parsed.ingredienteActivo || '').trim(),
    composicionFertilizante: parsed.composicionFertilizante
      ? String(parsed.composicionFertilizante).trim()
      : undefined,
    categoriaSugerida: parsed.categoriaSugerida
      ? String(parsed.categoriaSugerida).trim()
      : undefined,
    fabricanteSugerido: parsed.fabricanteSugerido
      ? String(parsed.fabricanteSugerido).trim()
      : undefined,
    carenciaDias: Number.isFinite(carenciaNum) && carenciaNum >= 0 ? carenciaNum : undefined,
    reingresoHoras: Number.isFinite(reingresoNum) && reingresoNum >= 0 ? reingresoNum : undefined,
    autorizadoKiwi:
      typeof parsed.autorizadoKiwi === 'boolean'
        ? parsed.autorizadoKiwi
        : estadoAuth === 'autorizado' || estadoAuth === 'exento'
        ? true
        : estadoAuth === 'no_autorizado'
        ? false
        : undefined,
    estadoAutorizacionKiwi: estadoAuth,
    autorizadoKiwiDetalle: parsed.autorizadoKiwiDetalle
      ? String(parsed.autorizadoKiwiDetalle).trim()
      : undefined,
  };

  if (result.ingredienteActivo || result.composicionFertilizante) {
    lookupCache.set(cacheKey, result);
  }

  return result;
}
