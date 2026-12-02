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

function extractJsonObject(raw: string): Partial<ServerIngredienteLookupResult> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Partial<ServerIngredienteLookupResult>;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      return JSON.parse(fenced[1].trim()) as Partial<ServerIngredienteLookupResult>;
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Partial<ServerIngredienteLookupResult>;
    }
    throw new Error('INVALID_JSON_RESPONSE');
  }
}

export async function lookupIngredienteActivoWithGemini(params: {
  nombreComercial: string;
  categoria?: string;
  ingredienteConocido?: string;
}): Promise<ServerIngredienteLookupResult> {
  const cleanName = params.nombreComercial.trim();
  const cleanCat = (params.categoria || '').trim();
  const cleanIng = (params.ingredienteConocido || '').trim();
  const cacheKey = `v2::${cleanName.toLowerCase()}::${cleanCat.toLowerCase()}::${cleanIng.toLowerCase()}`;

  const cached = lookupCache.get(cacheKey);
  if (cached) return cached;

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const prompt = `Eres un ingeniero agrónomo especialista en registro fitosanitario oficial del SAG (Servicio Agrícola y Ganadero de Chile), LMR de exportación de fruta chilena (Comité del Kiwi / Frutas de Chile), enmiendas y fertilizantes.

Producto comercial ingresado: "${cleanName}"
${cleanCat ? `Categoría seleccionada en bodega: "${cleanCat}"` : ''}
${cleanIng ? `Ingrediente activo registrado en SAG Chile: "${cleanIng}"` : ''}

Consulta información oficial vigente en Chile (etiqueta SAG en sag.gob.cl o fichas técnicas oficiales de fabricantes en Chile) y devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "ingredienteActivo": "string",
  "composicionFertilizante": "string",
  "categoriaSugerida": "herbicida | fungicida | acaricida | insecticida | coadyuvante | bactericida | bioestimulante | fitorregulador | fungicida_bactericida | elicitor_psa | enmienda | fertilizante | ''",
  "fabricanteSugerido": "string",
  "carenciaDias": number,
  "reingresoHoras": number,
  "autorizadoKiwi": boolean,
  "estadoAutorizacionKiwi": "autorizado | no_autorizado | revisar_etiqueta | exento",
  "autorizadoKiwiDetalle": "string"
}

REGLAS CRÍTICAS ANTI-FALSOS-POSITIVOS (MUY ESTRICTAS):
1. Responde en español técnico agronómico. Si el texto no corresponde a un producto agrícola real o es demasiado ambiguo, devuelve "" en textos y -1 en carenciaDias/reingresoHoras (no inventes ni adivines).
2. En "estadoAutorizacionKiwi":
   - Usa "autorizado" (y "autorizadoKiwi": true) ÚNICAMENTE si confirmas explícitamente que la etiqueta oficial SAG vigente en Chile de ESTE producto comercial incluye el cultivo "Kiwi" (Actinidia deliciosa / chinensis) sin prohibición ni cancelación LMR.
   - Usa "no_autorizado" (y "autorizadoKiwi": false) si:
     a) Está prohibido o cancelado por el SAG en Chile (ej. clorpirifos, paraquat, carbendazima, metamidofos, carbofurano), O
     b) Tiene LMR rechazado/cancelado para kiwi de exportación (ej. mancozeb, iprodiona, clorotalonilo, tiametoxam, imidacloprid, nonilfenol), O
     c) La etiqueta SAG de este producto comercial solo autoriza otros cultivos (ej. manzano, vides, cerezo, hortalizas, cereales, praderas) y NO incluye kiwi. En "autorizadoKiwiDetalle" indica claramente para qué cultivos sí está autorizado o por qué no aplica en kiwi.
   - Usa "exento" (y "autorizadoKiwi": true) SOLO para fertilizantes minerales o enmiendas nutricionales puras sin plaguicidas restringidos. NUNCA marques coadyuvantes ni bioestimulantes como "exento" automáticamente (para ellos usa "revisar_etiqueta" o "no_autorizado" si contiene nonilfenol).
   - Usa "revisar_etiqueta" (y "autorizadoKiwi": false) si no existe certeza verificable de que el cultivo "Kiwi" figure en su etiqueta SAG vigente en Chile. NUNCA adivines "autorizado" por tratarse de frutales genéricos o productos orgánicos.
3. Para fertilizantes, coloca la fórmula N-P-K/nutrientes en "composicionFertilizante".`;

  let rawText = '{}';
  try {
    const groundedRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
    rawText = (groundedRes.text ?? '{}').trim();
  } catch {
    const fallbackRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ingredienteActivo: { type: Type.STRING },
            composicionFertilizante: { type: Type.STRING },
            categoriaSugerida: { type: Type.STRING },
            fabricanteSugerido: { type: Type.STRING },
            carenciaDias: { type: Type.INTEGER },
            reingresoHoras: { type: Type.INTEGER },
            autorizadoKiwi: { type: Type.BOOLEAN },
            estadoAutorizacionKiwi: { type: Type.STRING },
            autorizadoKiwiDetalle: { type: Type.STRING },
          },
          required: ['ingredienteActivo'],
        },
      },
    });
    rawText = (fallbackRes.text ?? '{}').trim();
  }

  let parsed: Partial<ServerIngredienteLookupResult> = {};
  try {
    parsed = extractJsonObject(rawText);
  } catch {
    parsed = {};
  }

  const carenciaNum = typeof parsed.carenciaDias === 'number' ? parsed.carenciaDias : -1;
  const reingresoNum = typeof parsed.reingresoHoras === 'number' ? parsed.reingresoHoras : -1;
  const validStates = ['autorizado', 'no_autorizado', 'revisar_etiqueta', 'exento'] as const;
  const estadoAuth = validStates.includes(parsed.estadoAutorizacionKiwi as any)
    ? (parsed.estadoAutorizacionKiwi as ServerIngredienteLookupResult['estadoAutorizacionKiwi'])
    : undefined;

  const isAuthBoolean =
    estadoAuth === 'autorizado' || estadoAuth === 'exento'
      ? true
      : estadoAuth === 'no_autorizado' || estadoAuth === 'revisar_etiqueta'
      ? false
      : typeof parsed.autorizadoKiwi === 'boolean'
      ? parsed.autorizadoKiwi
      : undefined;

  const result: ServerIngredienteLookupResult = {
    ingredienteActivo: String(parsed.ingredienteActivo || cleanIng || '').trim(),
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
    autorizadoKiwi: isAuthBoolean,
    estadoAutorizacionKiwi: estadoAuth,
    autorizadoKiwiDetalle: parsed.autorizadoKiwiDetalle
      ? String(parsed.autorizadoKiwiDetalle).trim()
      : undefined,
  };

  if (result.ingredienteActivo || result.composicionFertilizante || result.estadoAutorizacionKiwi) {
    lookupCache.set(cacheKey, result);
  }

  return result;
}
