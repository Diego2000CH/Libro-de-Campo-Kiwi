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

export interface ServerQrResolveResult {
  identificado: boolean;
  nombreComercial?: string;
  numeroRegistroSAG?: string;
  ingredienteActivo?: string;
  composicionFertilizante?: string;
  categoriaSugerida?: string;
  fabricanteSugerido?: string;
  dosisRecomendadaHa?: string;
  unidadSugerida?: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos';
  cantidadSugerida?: number;
  carenciaDias?: number;
  reingresoHoras?: number;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';
  autorizadoKiwiDetalle?: string;
  lote?: string;
  fechaVencimiento?: string;
}

const qrResolveCache = new Map<string, ServerQrResolveResult>();

function normalizeUnidadSugerida(raw?: string): ServerQrResolveResult['unidadSugerida'] | undefined {
  if (!raw) return undefined;
  const low = raw.trim().toLowerCase();
  if (low === 'kg' || low.includes('kilo')) return 'Kg';
  if (low === 'l' || low === 'lt' || low === 'lts' || low.includes('litro')) return 'Litros';
  if (low === 'cc') return 'cc';
  if (low === 'ml' || low.includes('mililitro')) return 'ml';
  if (low === 'g' || low === 'gr' || low.includes('gramo')) return 'gramos';
  return undefined;
}

export async function resolveQrAgroWithGemini(params: {
  rawText: string;
  formatHint?: string;
  url?: string;
  gtin?: string;
  numeroRegistroSAG?: string;
  nombreHint?: string;
  pageTitle?: string;
  pageSnippet?: string;
}): Promise<ServerQrResolveResult> {
  const cleanRaw = params.rawText.trim();
  const cacheKey = `qr_v1::${cleanRaw.toLowerCase()}::${(params.gtin || '').toLowerCase()}::${(params.pageTitle || '').toLowerCase()}`;
  const cached = qrResolveCache.get(cacheKey);
  if (cached) return cached;

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const contextLines = [
    `Contenido bruto decodificado: "${cleanRaw}"`,
    params.formatHint ? `Formato de código detectado: ${params.formatHint}` : '',
    params.gtin ? `GTIN / EAN / Código numérico extraído: ${params.gtin}` : '',
    params.numeroRegistroSAG ? `Posible N° Registro SAG detectado: ${params.numeroRegistroSAG}` : '',
    params.url ? `URL contenida en el QR: ${params.url}` : '',
    params.nombreHint ? `Texto/nombre candidato: ${params.nombreHint}` : '',
    params.pageTitle ? `Título de la página web destino: ${params.pageTitle}` : '',
    params.pageSnippet ? `Extracto de la página destino: ${params.pageSnippet.slice(0, 900)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `Eres un ingeniero agrónomo experto en insumos agrícolas, fitosanitarios, fertilizantes, códigos EAN/GTIN/GS1, etiquetas SAG de Chile (sag.gob.cl) y distribuidores chilenos (Anasac, Bayer, Syngenta, BASF, Copeval, Martínez y Valdivieso, Tattersall, Corteva, FMC, UPL, Adama, Agroconn).

Se escaneó un código QR o código de barras de un envase que llegó a la bodega de un huerto en Chile:
${contextLines}

Tu tarea es buscar e identificar EXACTAMENTE qué producto agrícola comercial corresponde a ese código/GTIN/URL/SAG y devolver ÚNICAMENTE un objeto JSON válido con esta estructura:
{
  "identificado": boolean,
  "nombreComercial": "string",
  "numeroRegistroSAG": "string",
  "ingredienteActivo": "string",
  "composicionFertilizante": "string",
  "categoriaSugerida": "herbicida | fungicida | acaricida | insecticida | coadyuvante | bactericida | bioestimulante | fitorregulador | fungicida_bactericida | elicitor_psa | enmienda | fertilizante | ''",
  "fabricanteSugerido": "string",
  "dosisRecomendadaHa": "string",
  "unidadSugerida": "Kg | Litros | cc | ml | gramos | ''",
  "cantidadSugerida": number,
  "carenciaDias": number,
  "reingresoHoras": number,
  "autorizadoKiwi": boolean,
  "estadoAutorizacionKiwi": "autorizado | no_autorizado | revisar_etiqueta | exento",
  "autorizadoKiwiDetalle": "string",
  "lote": "string",
  "fechaVencimiento": "YYYY-MM-DD o YYYY-MM o ''"
}

REGLAS ESTRICTAS ANTI-INVENCIONES:
1. Si el código es un EAN/GTIN numérico (por ejemplo 780...) o una URL de fabricante/distribuidor, busca en la web ese código EAN/GTIN, URL o N° SAG para identificar el producto comercial exacto y su presentación (ej. bidón 5 Litros, bolsa 1 Kg).
2. NUNCA inventes ni adivines un nombre comercial si los resultados de búsqueda no confirman el producto real para ese código o URL. Si no hay coincidencia real verificable en la web o es solo un número de serie interno, devuelve "identificado": false y "nombreComercial": "".
3. En "cantidadSugerida" indica el volumen o peso del envase si se conoce (ej. 1, 5, 0.5, 250) y en "unidadSugerida" elige exactamente una de: "Kg", "Litros", "cc", "ml", "gramos". Si no conoces la presentación del envase, usa 1.
4. En "estadoAutorizacionKiwi", usa "autorizado" solo si el cultivo Kiwi está en su etiqueta SAG en Chile, "exento" solo para fertilizantes/enmiendas minerales puras, "no_autorizado" si está prohibido o excluido por LMR de kiwi, o "revisar_etiqueta" si falta confirmación.`;

  let rawResponse = '{}';
  try {
    const tools: Array<Record<string, unknown>> = params.url
      ? [{ googleSearch: {} }, { urlContext: {} }]
      : [{ googleSearch: {} }];
    const grounded = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: { tools },
    });
    rawResponse = (grounded.text ?? '{}').trim();
  } catch {
    try {
      const fallback = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      rawResponse = (fallback.text ?? '{}').trim();
    } catch {
      rawResponse = '{}';
    }
  }

  let parsed: Partial<ServerQrResolveResult> & { identificado?: boolean } = {};
  try {
    parsed = extractJsonObject(rawResponse) as Partial<ServerQrResolveResult> & {
      identificado?: boolean;
    };
  } catch {
    parsed = {};
  }

  const nombre = String(parsed.nombreComercial || '').trim();
  const validStates = ['autorizado', 'no_autorizado', 'revisar_etiqueta', 'exento'] as const;
  const estadoAuth = validStates.includes(parsed.estadoAutorizacionKiwi as any)
    ? (parsed.estadoAutorizacionKiwi as ServerQrResolveResult['estadoAutorizacionKiwi'])
    : undefined;
  const carenciaNum = typeof parsed.carenciaDias === 'number' ? parsed.carenciaDias : -1;
  const reingresoNum = typeof parsed.reingresoHoras === 'number' ? parsed.reingresoHoras : -1;
  const cantNum = typeof parsed.cantidadSugerida === 'number' ? parsed.cantidadSugerida : NaN;

  const identificado = Boolean(parsed.identificado && nombre.length >= 2);
  const resObj: ServerQrResolveResult = {
    identificado,
    nombreComercial: identificado ? nombre : undefined,
    numeroRegistroSAG:
      identificado && parsed.numeroRegistroSAG
        ? String(parsed.numeroRegistroSAG).trim()
        : undefined,
    ingredienteActivo:
      identificado && parsed.ingredienteActivo
        ? String(parsed.ingredienteActivo).trim()
        : undefined,
    composicionFertilizante:
      identificado && parsed.composicionFertilizante
        ? String(parsed.composicionFertilizante).trim()
        : undefined,
    categoriaSugerida:
      identificado && parsed.categoriaSugerida
        ? String(parsed.categoriaSugerida).trim()
        : undefined,
    fabricanteSugerido:
      identificado && parsed.fabricanteSugerido
        ? String(parsed.fabricanteSugerido).trim()
        : undefined,
    dosisRecomendadaHa:
      identificado && parsed.dosisRecomendadaHa
        ? String(parsed.dosisRecomendadaHa).trim()
        : undefined,
    unidadSugerida: identificado ? normalizeUnidadSugerida(parsed.unidadSugerida) : undefined,
    cantidadSugerida:
      identificado && Number.isFinite(cantNum) && cantNum > 0 ? cantNum : undefined,
    carenciaDias: Number.isFinite(carenciaNum) && carenciaNum >= 0 ? carenciaNum : undefined,
    reingresoHoras: Number.isFinite(reingresoNum) && reingresoNum >= 0 ? reingresoNum : undefined,
    autorizadoKiwi:
      estadoAuth === 'autorizado' || estadoAuth === 'exento'
        ? true
        : estadoAuth === 'no_autorizado' || estadoAuth === 'revisar_etiqueta'
        ? false
        : typeof parsed.autorizadoKiwi === 'boolean'
        ? parsed.autorizadoKiwi
        : undefined,
    estadoAutorizacionKiwi: estadoAuth,
    autorizadoKiwiDetalle: parsed.autorizadoKiwiDetalle
      ? String(parsed.autorizadoKiwiDetalle).trim()
      : undefined,
    lote: parsed.lote ? String(parsed.lote).trim() : undefined,
    fechaVencimiento: parsed.fechaVencimiento
      ? String(parsed.fechaVencimiento).trim()
      : undefined,
  };

  qrResolveCache.set(cacheKey, resObj);
  return resObj;
}

export async function identificarProductoPorFotoWithGemini(params: {
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}): Promise<ServerQrResolveResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const prompt = `Eres un ingeniero agrónomo especialista en insumos agrícolas, fitosanitarios, fertilizantes, enmiendas y etiquetas oficiales del SAG en Chile.

Analiza cuidadosamente esta fotografía de un envase, botella, bidón, saco o etiqueta de un producto agrícola que llegó a bodega.
Lee todo el texto visible (marca comercial, formulación, concentración, ingrediente activo o fórmula N-P-K, N° de autorización/registro SAG, fabricante/titular, contenido neto en Kg/Litros/cc/ml/gramos, número de lote y fecha de vencimiento si aparecen impresos).

Devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "identificado": boolean,
  "nombreComercial": "string",
  "numeroRegistroSAG": "string",
  "ingredienteActivo": "string",
  "composicionFertilizante": "string",
  "categoriaSugerida": "herbicida | fungicida | acaricida | insecticida | coadyuvante | bactericida | bioestimulante | fitorregulador | fungicida_bactericida | elicitor_psa | enmienda | fertilizante | ''",
  "fabricanteSugerido": "string",
  "dosisRecomendadaHa": "string",
  "unidadSugerida": "Kg | Litros | cc | ml | gramos | ''",
  "cantidadSugerida": number,
  "carenciaDias": number,
  "reingresoHoras": number,
  "autorizadoKiwi": boolean,
  "estadoAutorizacionKiwi": "autorizado | no_autorizado | revisar_etiqueta | exento",
  "autorizadoKiwiDetalle": "string",
  "lote": "string",
  "fechaVencimiento": "YYYY-MM-DD o YYYY-MM o ''"
}

REGLAS ESTRICTAS:
1. Usa "identificado": true ÚNICAMENTE si en la foto se distingue claramente un producto agrícola real o su etiqueta con nombre comercial legible. Si la foto está borrosa, no muestra un producto agrícola o no se puede leer la marca, devuelve "identificado": false y "nombreComercial": "".
2. En "cantidadSugerida" coloca el contenido neto del envase visible (ej. 1, 5, 10, 20, 250, 500) y en "unidadSugerida" elige exactamente una de: "Kg", "Litros", "cc", "ml", "gramos". Si el contenido neto no es visible, usa 1.
3. Si aparece N° Registro SAG (ej. "2357", "SAG 1842"), devuélvelo como "SAG XXXX".
4. Si la categoría es "fertilizante", coloca su fórmula N-P-K / nutrientes en "composicionFertilizante".
5. En "estadoAutorizacionKiwi", usa "autorizado" solo si confirmas etiqueta SAG vigente para Kiwi en Chile, "exento" solo para fertilizantes/enmiendas minerales puras, "no_autorizado" si está prohibido/excluido por LMR de kiwi, o "revisar_etiqueta" si falta confirmación.`;

  let rawResponse = '{}';
  const imagePart = {
    inlineData: {
      mimeType: params.mimeType,
      data: params.base64Data,
    },
  };
  const textPart = { text: prompt };

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts: [imagePart, textPart] },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            identificado: { type: Type.BOOLEAN },
            nombreComercial: { type: Type.STRING },
            numeroRegistroSAG: { type: Type.STRING },
            ingredienteActivo: { type: Type.STRING },
            composicionFertilizante: { type: Type.STRING },
            categoriaSugerida: { type: Type.STRING },
            fabricanteSugerido: { type: Type.STRING },
            dosisRecomendadaHa: { type: Type.STRING },
            unidadSugerida: { type: Type.STRING },
            cantidadSugerida: { type: Type.NUMBER },
            carenciaDias: { type: Type.INTEGER },
            reingresoHoras: { type: Type.INTEGER },
            autorizadoKiwi: { type: Type.BOOLEAN },
            estadoAutorizacionKiwi: { type: Type.STRING },
            autorizadoKiwiDetalle: { type: Type.STRING },
            lote: { type: Type.STRING },
            fechaVencimiento: { type: Type.STRING },
          },
          required: ['identificado'],
        },
      },
    });
    rawResponse = (res.text ?? '{}').trim();
  } catch {
    const fallback = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts: [imagePart, textPart] },
    });
    rawResponse = (fallback.text ?? '{}').trim();
  }

  let parsed: Partial<ServerQrResolveResult> & { identificado?: boolean } = {};
  try {
    parsed = extractJsonObject(rawResponse) as Partial<ServerQrResolveResult> & {
      identificado?: boolean;
    };
  } catch {
    parsed = {};
  }

  const nombre = String(parsed.nombreComercial || '').trim();
  const validStates = ['autorizado', 'no_autorizado', 'revisar_etiqueta', 'exento'] as const;
  const estadoAuth = validStates.includes(parsed.estadoAutorizacionKiwi as any)
    ? (parsed.estadoAutorizacionKiwi as ServerQrResolveResult['estadoAutorizacionKiwi'])
    : undefined;
  const carenciaNum = typeof parsed.carenciaDias === 'number' ? parsed.carenciaDias : -1;
  const reingresoNum = typeof parsed.reingresoHoras === 'number' ? parsed.reingresoHoras : -1;
  const cantNum = typeof parsed.cantidadSugerida === 'number' ? parsed.cantidadSugerida : NaN;
  const identificado = Boolean(parsed.identificado && nombre.length >= 2);

  return {
    identificado,
    nombreComercial: identificado ? nombre : undefined,
    numeroRegistroSAG:
      identificado && parsed.numeroRegistroSAG
        ? String(parsed.numeroRegistroSAG).trim()
        : undefined,
    ingredienteActivo:
      identificado && parsed.ingredienteActivo
        ? String(parsed.ingredienteActivo).trim()
        : undefined,
    composicionFertilizante:
      identificado && parsed.composicionFertilizante
        ? String(parsed.composicionFertilizante).trim()
        : undefined,
    categoriaSugerida:
      identificado && parsed.categoriaSugerida
        ? String(parsed.categoriaSugerida).trim()
        : undefined,
    fabricanteSugerido:
      identificado && parsed.fabricanteSugerido
        ? String(parsed.fabricanteSugerido).trim()
        : undefined,
    dosisRecomendadaHa:
      identificado && parsed.dosisRecomendadaHa
        ? String(parsed.dosisRecomendadaHa).trim()
        : undefined,
    unidadSugerida: identificado ? normalizeUnidadSugerida(parsed.unidadSugerida) : undefined,
    cantidadSugerida:
      identificado && Number.isFinite(cantNum) && cantNum > 0 ? cantNum : undefined,
    carenciaDias: Number.isFinite(carenciaNum) && carenciaNum >= 0 ? carenciaNum : undefined,
    reingresoHoras: Number.isFinite(reingresoNum) && reingresoNum >= 0 ? reingresoNum : undefined,
    autorizadoKiwi:
      estadoAuth === 'autorizado' || estadoAuth === 'exento'
        ? true
        : estadoAuth === 'no_autorizado' || estadoAuth === 'revisar_etiqueta'
        ? false
        : typeof parsed.autorizadoKiwi === 'boolean'
        ? parsed.autorizadoKiwi
        : undefined,
    estadoAutorizacionKiwi: estadoAuth,
    autorizadoKiwiDetalle: parsed.autorizadoKiwiDetalle
      ? String(parsed.autorizadoKiwiDetalle).trim()
      : undefined,
    lote: parsed.lote ? String(parsed.lote).trim() : undefined,
    fechaVencimiento: parsed.fechaVencimiento
      ? String(parsed.fechaVencimiento).trim()
      : undefined,
  };
}
