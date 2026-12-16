import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  GlobalHistogramBinarizer,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  ImageUp,
  Keyboard,
  Loader2,
  PackagePlus,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  Search,
  ShieldCheck,
  Sparkles,
  SwitchCamera,
  Undo2,
  X,
} from 'lucide-react';
import type { CategoriaFitosanitario, InsumoInventario } from '../types/campo';
import {
  findMatchingInsumoInInventario,
  parseAgroQrPayload,
  type FitoUnidad,
  type ParsedAgroQrData,
} from '../utils/qrAgroParser';
import {
  evaluateAutorizacionKiwiPorTexto,
  searchSagOfficialProducts,
  type SagProductoOficial,
} from '../utils/agroquimicosCatalogo';
import { SagAutocompleteList } from './SagAutocompleteList';
import { NumericInput } from './NumericInput';

export interface QrAutoCreateResult {
  createdInsumo: InsumoInventario;
}

export interface QrAutoReplenishResult {
  updatedInsumo: InsumoInventario;
  previousStock: number;
  addedAmount: number;
}

interface QrScannerModalProps {
  isOpen: boolean;
  initialMode?: 'qr' | 'photo';
  onClose: () => void;
  inventario: InsumoInventario[];
  onAutoCreateInsumo: (
    scanned: ParsedAgroQrData,
    initialQty: number,
    unidad: FitoUnidad,
    overrides?: { lote?: string; fechaElaboracion?: string; fechaVencimiento?: string }
  ) => QrAutoCreateResult;
  onAutoReplenishInsumo: (
    insumo: InsumoInventario,
    addedQty: number,
    scanned: ParsedAgroQrData
  ) => QrAutoReplenishResult;
  onAutoUpdateInsumo: (
    insumoId: string,
    patch: {
      stockActual?: number;
      unidad?: FitoUnidad;
      lote?: string;
      fechaElaboracion?: string;
      fechaVencimiento?: string;
      codigoQR?: string;
    }
  ) => void;
  onAutoUndoCreate: (insumoId: string) => void;
  onCreateNewFromQr: (scanned: ParsedAgroQrData) => void;
  onEditExistingFromQr: (insumo: InsumoInventario, scanned: ParsedAgroQrData) => void;
}

type AutoActionState =
  | {
      mode: 'created';
      insumoId: string;
      addedAmount: number;
    }
  | {
      mode: 'replenished';
      insumoId: string;
      previousStock: number;
      addedAmount: number;
    }
  | null;

const AUTO_ADD_PREF_KEY = 'fito_qr_auto_add_v1';
const UNIDADES_OPCIONES: FitoUnidad[] = ['Kg', 'Litros', 'cc', 'ml', 'gramos'];

const BARCODE_DETECTOR_FORMATS = [
  'qr_code',
  'data_matrix',
  'aztec',
  'pdf417',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'code_93',
  'codabar',
  'itf',
];

const FORMAT_LABELS: Record<string, string> = {
  qr_code: 'QR',
  QR_CODE: 'QR',
  MICRO_QR_CODE: 'Micro QR',
  data_matrix: 'DataMatrix GS1',
  DATA_MATRIX: 'DataMatrix GS1',
  aztec: 'Aztec',
  AZTEC: 'Aztec',
  pdf417: 'PDF417',
  PDF_417: 'PDF417',
  ean_13: 'EAN-13',
  EAN_13: 'EAN-13',
  ean_8: 'EAN-8',
  EAN_8: 'EAN-8',
  upc_a: 'UPC-A',
  UPC_A: 'UPC-A',
  upc_e: 'UPC-E',
  UPC_E: 'UPC-E',
  code_128: 'Code 128',
  CODE_128: 'Code 128',
  code_39: 'Code 39',
  CODE_39: 'Code 39',
  code_93: 'Code 93',
  CODE_93: 'Code 93',
  codabar: 'Codabar',
  CODABAR: 'Codabar',
  itf: 'ITF-14',
  ITF: 'ITF-14',
};

function createZxingReader(): MultiFormatReader {
  const reader = new MultiFormatReader();
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.MICRO_QR_CODE,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.AZTEC,
    BarcodeFormat.PDF_417,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.CODE_93,
    BarcodeFormat.CODABAR,
    BarcodeFormat.ITF,
  ]);
  reader.setHints(hints);
  return reader;
}

function rgbaToLuminance(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const len = width * height;
  const lum = new Uint8ClampedArray(len);
  for (let i = 0, p = 0; i < len; i += 1, p += 4) {
    lum[i] = (rgba[p] * 306 + rgba[p + 1] * 601 + rgba[p + 2] * 117) >> 10;
  }
  return lum;
}

function decodeWithZxing(
  reader: MultiFormatReader,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tryExtendedPasses = false
): { raw: string; format?: string } | null {
  const lum = rgbaToLuminance(rgba, width, height);
  const source = new RGBLuminanceSource(lum, width, height);

  const attemptSource = (src: RGBLuminanceSource | ReturnType<RGBLuminanceSource['invert']>, useGlobal = false) => {
    try {
      const bitmap = new BinaryBitmap(
        useGlobal ? new GlobalHistogramBinarizer(src) : new HybridBinarizer(src)
      );
      const res = reader.decodeWithState(bitmap);
      const text = res?.getText?.();
      if (text && text.trim()) {
        const fmtEnum = res.getBarcodeFormat?.();
        const fmtName =
          typeof fmtEnum === 'number' && BarcodeFormat[fmtEnum]
            ? FORMAT_LABELS[BarcodeFormat[fmtEnum]] || BarcodeFormat[fmtEnum]
            : undefined;
        return { raw: text.trim(), format: fmtName };
      }
    } catch {
      // Expected NotFoundException when frame has no code
    } finally {
      try {
        reader.reset();
      } catch {
        // Ignore reset errors
      }
    }
    return null;
  };

  const pass1 = attemptSource(source, false);
  if (pass1) return pass1;

  if (tryExtendedPasses) {
    const pass2 = attemptSource(source, true);
    if (pass2) return pass2;

    const pass3 = attemptSource(source.invert(), false);
    if (pass3) return pass3;
  }

  return null;
}

function normalizeUnidadFromAny(raw?: string): FitoUnidad {
  if (!raw) return 'Kg';
  const low = raw.trim().toLowerCase();
  if (low === 'kg' || low.includes('kilo')) return 'Kg';
  if (low === 'l' || low === 'lt' || low === 'lts' || low.includes('litro')) return 'Litros';
  if (low === 'cc') return 'cc';
  if (low === 'ml' || low.includes('mililitro')) return 'ml';
  if (low === 'g' || low === 'gr' || low.includes('gramo')) return 'gramos';
  return 'Kg';
}

function exportCanvasAsJpegDataUrl(
  sourceCanvas: HTMLCanvasElement,
  maxDim = 1600,
  quality = 0.86
): string {
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(1, Math.round(sourceCanvas.width * scale));
  const h = Math.max(1, Math.round(sourceCanvas.height * scale));
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas.toDataURL('image/jpeg', 0.82);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  let dataUrl = out.toDataURL('image/jpeg', quality);
  if (dataUrl.length > 4_000_000) {
    dataUrl = out.toDataURL('image/jpeg', 0.72);
  }
  return dataUrl;
}

function buildOcrAuxCropDataUrls(sourceCanvas: HTMLCanvasElement): string[] {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  if (sw < 120 || sh < 120) return [];
  const cw = Math.round(sw * 0.68);
  const ch = Math.round(sh * 0.72);
  const sx = Math.round((sw - cw) / 2);
  const sy = Math.round((sh - ch) / 2);

  const scale = Math.min(2, Math.max(1, 1100 / Math.max(cw, ch)));
  const w = Math.max(1, Math.round(cw * scale));
  const h = Math.max(1, Math.round(ch * scale));

  const out: string[] = [];

  // 1) Recorte central normalizado a escala de grises y alto contraste por píxeles (compatible con todos los navegadores móviles)
  const contrastCanvas = document.createElement('canvas');
  contrastCanvas.width = w;
  contrastCanvas.height = h;
  const cCtx = contrastCanvas.getContext('2d', { willReadFrequently: true });
  if (!cCtx) return [];

  cCtx.fillStyle = '#ffffff';
  cCtx.fillRect(0, 0, w, h);
  cCtx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, w, h);

  try {
    const imgData = cCtx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const totalPixels = w * h;
    const lum = new Uint8Array(totalPixels);
    let minL = 255;
    let maxL = 0;

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const y = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      lum[p] = y;
      if (y < minL) minL = y;
      if (y > maxL) maxL = y;
    }

    const span = Math.max(30, maxL - minL);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const stretched = Math.min(255, Math.max(0, Math.round(((lum[p] - minL) * 255) / span)));
      const boosted = Math.min(255, Math.max(0, Math.round((stretched - 128) * 1.45 + 134)));
      data[i] = boosted;
      data[i + 1] = boosted;
      data[i + 2] = boosted;
      data[i + 3] = 255;
    }
    cCtx.putImageData(imgData, 0, 0);
    const contrastUrl = contrastCanvas.toDataURL('image/jpeg', 0.88);
    if (contrastUrl.length <= 2_200_000) out.push(contrastUrl);

    // 2) Binarización adaptativa local sobre recorte más ceñido (ideal para envases cilíndricos blancos con texto verde/oscuro y brillos)
    const bx = Math.round(w * 0.12);
    const by = Math.round(h * 0.15);
    const bw = Math.max(60, Math.round(w * 0.76));
    const bh = Math.max(60, Math.round(h * 0.7));
    const binCanvas = document.createElement('canvas');
    binCanvas.width = bw;
    binCanvas.height = bh;
    const bCtx = binCanvas.getContext('2d', { willReadFrequently: true });
    if (bCtx) {
      bCtx.drawImage(contrastCanvas, bx, by, bw, bh, 0, 0, bw, bh);
      const bImg = bCtx.getImageData(0, 0, bw, bh);
      const bData = bImg.data;
      const gray = new Uint8Array(bw * bh);
      const integral = new Float64Array((bw + 1) * (bh + 1));

      for (let y = 0; y < bh; y += 1) {
        let rowSum = 0;
        for (let x = 0; x < bw; x += 1) {
          const idx = (y * bw + x) * 4;
          const v = bData[idx];
          gray[y * bw + x] = v;
          rowSum += v;
          integral[(y + 1) * (bw + 1) + (x + 1)] =
            integral[y * (bw + 1) + (x + 1)] + rowSum;
        }
      }

      const radius = Math.max(10, Math.round(Math.min(bw, bh) * 0.04));
      for (let y = 0; y < bh; y += 1) {
        const y0 = Math.max(0, y - radius);
        const y1 = Math.min(bh - 1, y + radius);
        for (let x = 0; x < bw; x += 1) {
          const x0 = Math.max(0, x - radius);
          const x1 = Math.min(bw - 1, x + radius);
          const area = (x1 - x0 + 1) * (y1 - y0 + 1);
          const sum =
            integral[(y1 + 1) * (bw + 1) + (x1 + 1)] -
            integral[y0 * (bw + 1) + (x1 + 1)] -
            integral[(y1 + 1) * (bw + 1) + x0] +
            integral[y0 * (bw + 1) + x0];
          const localMean = sum / Math.max(1, area);
          const val = gray[y * bw + x] < localMean * 0.87 ? 0 : 255;
          const idx = (y * bw + x) * 4;
          bData[idx] = val;
          bData[idx + 1] = val;
          bData[idx + 2] = val;
          bData[idx + 3] = 255;
        }
      }
      bCtx.putImageData(bImg, 0, 0);
      const binUrl = binCanvas.toDataURL('image/png');
      if (binUrl.length <= 2_200_000) out.push(binUrl);
    }
  } catch {
    const fallbackUrl = contrastCanvas.toDataURL('image/jpeg', 0.86);
    if (fallbackUrl.length <= 2_200_000) out.push(fallbackUrl);
  }

  return out;
}

async function drawFileToCanvas(file: File, targetCanvas: HTMLCanvasElement, maxDim = 1600): Promise<boolean> {
  try {
    if (typeof createImageBitmap === 'function') {
      const imgBitmap = await createImageBitmap(file);
      const ratio = Math.min(1, maxDim / Math.max(imgBitmap.width, imgBitmap.height));
      const w = Math.max(1, Math.round(imgBitmap.width * ratio));
      const h = Math.max(1, Math.round(imgBitmap.height * ratio));
      targetCanvas.width = w;
      targetCanvas.height = h;
      const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        imgBitmap.close();
        return false;
      }
      ctx.drawImage(imgBitmap, 0, 0, w, h);
      imgBitmap.close();
      return true;
    }
  } catch {
    // Fallback to HTMLImageElement below
  }

  return new Promise<boolean>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 1;
        const natH = img.naturalHeight || img.height || 1;
        const ratio = Math.min(1, maxDim / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * ratio));
        const h = Math.max(1, Math.round(natH * ratio));
        targetCanvas.width = w;
        targetCanvas.height = h;
        const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(objectUrl);
          resolve(true);
          return;
        }
      } catch {
        // Ignore canvas draw failure
      }
      URL.revokeObjectURL(objectUrl);
      resolve(false);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(false);
    };
    img.src = objectUrl;
  });
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  initialMode = 'qr',
  onClose,
  inventario,
  onAutoCreateInsumo,
  onAutoReplenishInsumo,
  onAutoUpdateInsumo,
  onAutoUndoCreate,
  onCreateNewFromQr,
  onEditExistingFromQr,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanMsRef = useRef<number>(0);
  const lastZxingMsRef = useRef<number>(0);
  const lastCropScanMsRef = useRef<number>(0);
  const zxingReaderRef = useRef<MultiFormatReader | null>(null);
  const detectorRef = useRef<{
    detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string; format?: string }>>;
  } | null>(null);
  const scanSessionRef = useRef<number>(0);
  const inventarioRef = useRef<InsumoInventario[]>(inventario);
  const autoAddRef = useRef<boolean>(true);
  const scanModeRef = useRef<'qr' | 'photo'>(initialMode);
  const pendingLinkQrRef = useRef<string | null>(null);
  const lastImageDataUrlRef = useRef<string | null>(null);
  const lastRawCodeRef = useRef<{ raw: string; format?: string } | null>(null);

  const [scanMode, setScanMode] = useState<'qr' | 'photo'>(initialMode);
  const [autoAddEnabled, setAutoAddEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem(AUTO_ADD_PREF_KEY);
    return saved === null ? true : saved === 'true';
  });

  useEffect(() => {
    inventarioRef.current = inventario;
  }, [inventario]);

  useEffect(() => {
    autoAddRef.current = autoAddEnabled;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(AUTO_ADD_PREF_KEY, String(autoAddEnabled));
    }
  }, [autoAddEnabled]);

  useEffect(() => {
    scanModeRef.current = scanMode;
  }, [scanMode]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);

  const [manualText, setManualText] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [isResolvingServer, setIsResolvingServer] = useState(false);
  const [resolvingLabel, setResolvingLabel] = useState('Identificando producto fitosanitario...');
  const [capturedPhotoThumb, setCapturedPhotoThumb] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<ParsedAgroQrData | null>(null);
  const [pendingLinkQrCode, setPendingLinkQrCode] = useState<string | null>(null);
  const [serverRetryKind, setServerRetryKind] = useState<'photo' | 'qr' | null>(null);

  const [qtyInput, setQtyInput] = useState<number | ''>(1);
  const [unidadInput, setUnidadInput] = useState<FitoUnidad>('Kg');
  const [loteInput, setLoteInput] = useState('');
  const [elaboracionInput, setElaboracionInput] = useState('');
  const [vencimientoInput, setVencimientoInput] = useState('');
  const [autoAction, setAutoAction] = useState<AutoActionState>(null);
  const [adjustSavedMsg, setAdjustSavedMsg] = useState<string | null>(null);
  const [undoneMessage, setUndoneMessage] = useState<string | null>(null);

  // Fallback rápido si no figura en registros públicos
  const [unknownQuery, setUnknownQuery] = useState('');
  const [unknownSagResults, setUnknownSagResults] = useState<SagProductoOficial[]>([]);
  const [isSearchingUnknownSag, setIsSearchingUnknownSag] = useState(false);
  const [selectedUnknownSag, setSelectedUnknownSag] = useState<SagProductoOficial | null>(null);

  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const getZxingReader = () => {
    if (!zxingReaderRef.current) {
      zxingReaderRef.current = createZxingReader();
    }
    return zxingReaderRef.current;
  };

  const getNativeDetector = () => {
    if (detectorRef.current) return detectorRef.current;
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        const Ctor = (window as unknown as {
          BarcodeDetector: new (opts?: { formats?: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string; format?: string }>>;
          };
        }).BarcodeDetector;
        detectorRef.current = new Ctor({ formats: BARCODE_DETECTOR_FORMATS });
        return detectorRef.current;
      } catch {
        return null;
      }
    }
    return null;
  };

  const decodeFrameMultiPass = async (
    canvas: HTMLCanvasElement,
    thoroughMode = false
  ): Promise<{ raw: string; format?: string } | null> => {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || w <= 0 || h <= 0) return null;

    const nativeDet = getNativeDetector();
    if (nativeDet) {
      try {
        const found = await nativeDet.detect(canvas);
        if (found[0]?.rawValue) {
          const fmt = found[0].format
            ? FORMAT_LABELS[found[0].format] || found[0].format
            : undefined;
          return { raw: found[0].rawValue.trim(), format: fmt };
        }
      } catch {
        // Fallback to JS decoders
      }
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    const qrCode = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
    if (qrCode?.data) {
      return { raw: qrCode.data.trim(), format: 'QR' };
    }

    const zxing = getZxingReader();
    const zxFull = decodeWithZxing(zxing, imgData.data, w, h, thoroughMode);
    if (zxFull?.raw) return zxFull;

    // Recorte central (donde apunta el recuadro de la guía) para QRs/barras pequeños rodeados de texto
    const cw = Math.max(1, Math.round(w * 0.72));
    const ch = Math.max(1, Math.round(h * 0.72));
    const sx = Math.round((w - cw) / 2);
    const sy = Math.round((h - ch) / 2);
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = cw;
    cropCanvas.height = ch;
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
    if (cropCtx) {
      cropCtx.drawImage(canvas, sx, sy, cw, ch, 0, 0, cw, ch);
      const cropData = cropCtx.getImageData(0, 0, cw, ch);
      const qrCrop = jsQR(cropData.data, cw, ch, { inversionAttempts: 'attemptBoth' });
      if (qrCrop?.data) {
        return { raw: qrCrop.data.trim(), format: 'QR' };
      }
      const zxCrop = decodeWithZxing(zxing, cropData.data, cw, ch, thoroughMode);
      if (zxCrop?.raw) return zxCrop;
    }

    // Pase rotado 90° para códigos de barras verticales en botellas
    if (thoroughMode) {
      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = h;
      rotCanvas.height = w;
      const rotCtx = rotCanvas.getContext('2d', { willReadFrequently: true });
      if (rotCtx) {
        rotCtx.translate(h / 2, w / 2);
        rotCtx.rotate(Math.PI / 2);
        rotCtx.drawImage(canvas, -w / 2, -h / 2);
        const rotData = rotCtx.getImageData(0, 0, h, w);
        const zxRot = decodeWithZxing(zxing, rotData.data, h, w, true);
        if (zxRot?.raw) return zxRot;
      }
    }

    return null;
  };

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setTorchSupported(false);
    setTorchOn(false);
  };

  const triggerAutoBodegaIfReady = (
    finalParsed: ParsedAgroQrData,
    initialQty: number,
    unidad: FitoUnidad
  ) => {
    if (!autoAddRef.current) return;

    if (finalParsed.matchedInsumo) {
      const res = onAutoReplenishInsumo(finalParsed.matchedInsumo, initialQty, finalParsed);
      setAutoAction({
        mode: 'replenished',
        insumoId: res.updatedInsumo.id,
        previousStock: res.previousStock,
        addedAmount: res.addedAmount,
      });
      setQtyInput(res.addedAmount);
      setUnidadInput(normalizeUnidadFromAny(res.updatedInsumo.unidad));
      return;
    }

    if (finalParsed.nombreComercial && finalParsed.nombreComercial.trim().length >= 2) {
      const res = onAutoCreateInsumo(finalParsed, initialQty, unidad, {
        lote: finalParsed.lote,
        fechaElaboracion: finalParsed.fechaElaboracion,
        fechaVencimiento: finalParsed.fechaVencimiento,
      });
      setAutoAction({
        mode: 'created',
        insumoId: res.createdInsumo.id,
        addedAmount: res.createdInsumo.stockActual,
      });
      setQtyInput(res.createdInsumo.stockActual);
      setUnidadInput(normalizeUnidadFromAny(res.createdInsumo.unidad));
    }
  };

  const lastAuxCropUrlsRef = useRef<string[]>([]);

  const handleIdentifyProductFromImageDataUrl = async (
    imageDataUrl: string,
    ocrAuxDataUrls?: string[]
  ) => {
    const mySession = ++scanSessionRef.current;
    lastImageDataUrlRef.current = imageDataUrl;
    if (ocrAuxDataUrls) {
      lastAuxCropUrlsRef.current = ocrAuxDataUrls;
    }
    const auxToSend = ocrAuxDataUrls ?? lastAuxCropUrlsRef.current;
    stopCamera();
    setPhotoError(null);
    setServerRetryKind(null);
    setAutoAction(null);
    setAdjustSavedMsg(null);
    setUndoneMessage(null);
    setUnknownQuery('');
    setUnknownSagResults([]);
    setSelectedUnknownSag(null);
    setCapturedPhotoThumb(imageDataUrl);

    const linkedQr = pendingLinkQrRef.current || '';
    const baseParsed: ParsedAgroQrData = {
      rawText: linkedQr || 'Fotografía de envase / etiqueta',
      codigoQR: linkedQr,
      formatoCodigo: linkedQr ? 'QR + Foto de Producto (IA)' : 'Foto de Producto (IA)',
      needsServerLookup: true,
    };
    setParsedResult(baseParsed);
    setQtyInput(1);
    setUnidadInput('Kg');
    setLoteInput('');
    setVencimientoInput('');
    setResolvingLabel('Leyendo etiqueta del envase y verificando Registro SAG...');
    setIsResolvingServer(true);

    try {
      const resp = await fetch('/api/agroquimicos/identificar-foto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          ocrAuxDataUrls: auxToSend,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (mySession !== scanSessionRef.current) return;

      if (data?.missingKey) {
        setPhotoError(
          'El servidor no tiene configurada la clave de IA visual y no se logró leer texto suficiente en la foto. Acerca la etiqueta o busca el producto abajo en el Registro SAG Chile.'
        );
        setParsedResult({
          ...baseParsed,
          resolvedBy: 'no_identificado',
          needsServerLookup: false,
        });
        return;
      }

      if (data?.quotaExceeded) {
        setPhotoError(
          'Se alcanzó el límite temporal del análisis visual automático y no se pudo leer el envase por texto directo. Acerca bien la etiqueta de frente o selecciona el producto abajo en el Registro SAG Chile.'
        );
        setParsedResult({
          ...baseParsed,
          resolvedBy: 'no_identificado',
          needsServerLookup: false,
        });
        return;
      }

      if (data?.busy || data?.retryable) {
        setServerRetryKind('photo');
        setPhotoError(
          'El servicio de lectura visual está temporalmente saturado. Presiona "Reintentar Lectura de Foto" en un par de segundos o busca el producto abajo en el Registro SAG.'
        );
        setParsedResult({
          ...baseParsed,
          resolvedBy: 'no_identificado',
          needsServerLookup: false,
        });
        return;
      }

      if (
        data?.permissionDenied ||
        resp.status === 403 ||
        /PERMISSION_DENIED|ACCESS_DENIED|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED/i.test(
          `${String(data?.error || '')} ${String(data?.details || '')}`
        )
      ) {
        setPhotoError(
          'No se pudo completar la identificación automática con esta fotografía (revisa que la etiqueta se vea nítida y de frente, o busca el producto abajo en el Registro SAG Chile).'
        );
        setParsedResult({
          ...baseParsed,
          resolvedBy: 'no_identificado',
          needsServerLookup: false,
        });
        return;
      }

      if (!resp.ok) {
        setServerRetryKind('photo');
        setPhotoError(
          typeof data?.error === 'string' && data.error
            ? data.error
            : `No se pudo procesar la imagen (HTTP ${resp.status}). Intenta nuevamente.`
        );
        setParsedResult({
          ...baseParsed,
          resolvedBy: 'no_identificado',
          needsServerLookup: false,
        });
        return;
      }

      if (!data?.ok || !data?.resolved || !data?.nombreComercial) {
        setParsedResult({
          ...baseParsed,
          resolvedBy: 'no_identificado',
          needsServerLookup: false,
        });
        return;
      }

      pendingLinkQrRef.current = null;
      setPendingLinkQrCode(null);

      const merged: ParsedAgroQrData = {
        rawText: linkedQr || `Foto envase: ${String(data.nombreComercial).trim()}`,
        codigoQR: linkedQr,
        formatoCodigo: linkedQr ? 'QR + Foto de Producto (IA)' : 'Foto de Producto (IA)',
        nombreComercial: String(data.nombreComercial).trim(),
        numeroRegistroSAG: data.numeroRegistroSAG || undefined,
        ingredienteActivo: data.ingredienteActivo || undefined,
        composicionFertilizante: data.composicionFertilizante || undefined,
        categoriaSugerida: data.categoriaSugerida as CategoriaFitosanitario | undefined,
        fabricante: data.fabricanteSugerido || undefined,
        dosisRecomendadaHa: data.dosisRecomendadaHa || undefined,
        unidadSugerida: data.unidadSugerida,
        cantidadSugerida:
          typeof data.cantidadSugerida === 'number' && data.cantidadSugerida > 0
            ? data.cantidadSugerida
            : 1,
        carenciaDias: typeof data.carenciaDias === 'number' ? data.carenciaDias : undefined,
        reingresoHoras: typeof data.reingresoHoras === 'number' ? data.reingresoHoras : undefined,
        autorizadoKiwi: typeof data.autorizadoKiwi === 'boolean' ? data.autorizadoKiwi : undefined,
        estadoAutorizacionKiwi: data.estadoAutorizacionKiwi,
        autorizadoKiwiDetalle: data.autorizadoKiwiDetalle,
        lote: data.lote || undefined,
        fechaElaboracion: data.fechaElaboracion || undefined,
        fechaVencimiento: data.fechaVencimiento || undefined,
        resolvedBy:
          data.fuente === 'sag_oficial' || data.fuente === 'ocr_sag'
            ? 'sag_oficial'
            : data.fuente === 'ocr_catalogo'
            ? 'catalogo_local'
            : 'web_ia',
        needsServerLookup: false,
      };

      const rematch = findMatchingInsumoInInventario(merged, inventarioRef.current);
      if (rematch) {
        merged.matchedInsumo = rematch.insumo;
        merged.matchReason = rematch.reason;
      }

      const finalUnit: FitoUnidad = merged.matchedInsumo
        ? normalizeUnidadFromAny(merged.matchedInsumo.unidad)
        : merged.unidadSugerida || 'Kg';
      const finalQty =
        merged.cantidadSugerida && merged.cantidadSugerida > 0 ? merged.cantidadSugerida : 1;

      setParsedResult(merged);
      setQtyInput(finalQty);
      setUnidadInput(finalUnit);
      setLoteInput(merged.lote || merged.matchedInsumo?.lote || '');
      setElaboracionInput(merged.fechaElaboracion || merged.matchedInsumo?.fechaElaboracion || '');
      setVencimientoInput(merged.fechaVencimiento || merged.matchedInsumo?.fechaVencimiento || '');

      triggerAutoBodegaIfReady(merged, finalQty, finalUnit);
    } catch {
      if (mySession !== scanSessionRef.current) return;
      setServerRetryKind('photo');
      setPhotoError('Error de conexión enviando la fotografía al servidor. Intenta nuevamente.');
      setParsedResult({
        ...baseParsed,
        resolvedBy: 'no_identificado',
        needsServerLookup: false,
      });
    } finally {
      if (mySession === scanSessionRef.current) {
        setIsResolvingServer(false);
      }
    }
  };

  const handleDecodedRaw = async (rawText: string, formatHint?: string) => {
    const clean = rawText.trim();
    if (!clean) return;

    const mySession = ++scanSessionRef.current;
    lastRawCodeRef.current = { raw: clean, format: formatHint };
    pendingLinkQrRef.current = null;
    setPendingLinkQrCode(null);
    stopCamera();
    setPhotoError(null);
    setServerRetryKind(null);
    setCapturedPhotoThumb(null);
    setAutoAction(null);
    setAdjustSavedMsg(null);
    setUndoneMessage(null);
    setUnknownQuery('');
    setUnknownSagResults([]);
    setSelectedUnknownSag(null);

    const currentInv = inventarioRef.current;
    const localParsed = parseAgroQrPayload(clean, currentInv, formatHint);
    setParsedResult(localParsed);

    const initialUnit: FitoUnidad = localParsed.matchedInsumo
      ? normalizeUnidadFromAny(localParsed.matchedInsumo.unidad)
      : localParsed.unidadSugerida || 'Kg';
    const initialQty =
      localParsed.cantidadSugerida && localParsed.cantidadSugerida > 0
        ? localParsed.cantidadSugerida
        : 1;
    setQtyInput(initialQty);
    setUnidadInput(initialUnit);
    setLoteInput(localParsed.lote || localParsed.matchedInsumo?.lote || '');
    setElaboracionInput(
      localParsed.fechaElaboracion || localParsed.matchedInsumo?.fechaElaboracion || ''
    );
    setVencimientoInput(
      localParsed.fechaVencimiento || localParsed.matchedInsumo?.fechaVencimiento || ''
    );

    if (!localParsed.needsServerLookup) {
      triggerAutoBodegaIfReady(localParsed, initialQty, initialUnit);
      return;
    }

    setResolvingLabel('Consultando Registro Oficial SAG Chile, código EAN/GTIN y etiqueta...');
    setIsResolvingServer(true);
    try {
      const resp = await fetch('/api/agroquimicos/resolve-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: clean,
          formatHint,
          url: localParsed.url,
          gtin: localParsed.gtin,
          numeroRegistroSAG: localParsed.numeroRegistroSAG,
          nombreHint: localParsed.nombreComercial,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (mySession !== scanSessionRef.current) return;

      if (
        data?.permissionDenied ||
        resp.status === 403 ||
        /PERMISSION_DENIED|ACCESS_DENIED|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED/i.test(
          `${String(data?.error || '')} ${String(data?.details || '')}`
        )
      ) {
        setPhotoError(
          'La consulta externa del código no estuvo disponible. Selecciona el producto abajo en el Registro Oficial SAG Chile.'
        );
      } else if (data?.quotaExceeded) {
        setPhotoError(
          'Límite temporal de consultas externas alcanzado. Selecciona el producto abajo en el Registro Oficial SAG Chile.'
        );
      } else if (data?.busy) {
        setServerRetryKind('qr');
      }

      let merged: ParsedAgroQrData = {
        ...localParsed,
        resolvedBy: data?.resolved
          ? data.fuente === 'sag_oficial'
            ? 'sag_oficial'
            : data.fuente === 'catalogo_local'
            ? 'catalogo_local'
            : 'web_ia'
          : 'no_identificado',
        needsServerLookup: false,
      };

      if (resp.ok && data?.ok && data?.resolved && data?.nombreComercial) {
        merged = {
          ...merged,
          nombreComercial: String(data.nombreComercial).trim(),
          numeroRegistroSAG: data.numeroRegistroSAG || merged.numeroRegistroSAG,
          ingredienteActivo: data.ingredienteActivo || merged.ingredienteActivo,
          composicionFertilizante:
            data.composicionFertilizante || merged.composicionFertilizante,
          categoriaSugerida:
            (data.categoriaSugerida as CategoriaFitosanitario) || merged.categoriaSugerida,
          fabricante: data.fabricanteSugerido || merged.fabricante,
          dosisRecomendadaHa: data.dosisRecomendadaHa || merged.dosisRecomendadaHa,
          unidadSugerida: data.unidadSugerida || merged.unidadSugerida,
          cantidadSugerida:
            typeof data.cantidadSugerida === 'number' && data.cantidadSugerida > 0
              ? data.cantidadSugerida
              : merged.cantidadSugerida,
          carenciaDias:
            typeof data.carenciaDias === 'number' ? data.carenciaDias : merged.carenciaDias,
          reingresoHoras:
            typeof data.reingresoHoras === 'number' ? data.reingresoHoras : merged.reingresoHoras,
          autorizadoKiwi:
            typeof data.autorizadoKiwi === 'boolean' ? data.autorizadoKiwi : merged.autorizadoKiwi,
          estadoAutorizacionKiwi: data.estadoAutorizacionKiwi || merged.estadoAutorizacionKiwi,
          autorizadoKiwiDetalle: data.autorizadoKiwiDetalle || merged.autorizadoKiwiDetalle,
          lote: data.lote || merged.lote,
          fechaElaboracion: data.fechaElaboracion || merged.fechaElaboracion,
          fechaVencimiento: data.fechaVencimiento || merged.fechaVencimiento,
        };

        const rematch = findMatchingInsumoInInventario(merged, inventarioRef.current);
        if (rematch) {
          merged.matchedInsumo = rematch.insumo;
          merged.matchReason = rematch.reason;
        }
      } else if (data?.nombreComercial && !merged.nombreComercial) {
        setUnknownQuery(String(data.nombreComercial).slice(0, 80));
      }

      const finalUnit: FitoUnidad = merged.matchedInsumo
        ? normalizeUnidadFromAny(merged.matchedInsumo.unidad)
        : merged.unidadSugerida || initialUnit;
      const finalQty =
        merged.cantidadSugerida && merged.cantidadSugerida > 0 ? merged.cantidadSugerida : initialQty;

      setParsedResult(merged);
      setQtyInput(finalQty);
      setUnidadInput(finalUnit);
      setLoteInput(merged.lote || merged.matchedInsumo?.lote || '');
      setElaboracionInput(merged.fechaElaboracion || merged.matchedInsumo?.fechaElaboracion || '');
      setVencimientoInput(merged.fechaVencimiento || merged.matchedInsumo?.fechaVencimiento || '');

      triggerAutoBodegaIfReady(merged, finalUnit ? finalQty : initialQty, finalUnit);
    } catch {
      if (mySession !== scanSessionRef.current) return;
      setServerRetryKind('qr');
      const fallbackResult: ParsedAgroQrData = {
        ...localParsed,
        resolvedBy: localParsed.nombreComercial ? 'catalogo_local' : 'no_identificado',
        needsServerLookup: false,
      };
      setParsedResult(fallbackResult);
      triggerAutoBodegaIfReady(fallbackResult, initialQty, initialUnit);
    } finally {
      if (mySession === scanSessionRef.current) {
        setIsResolvingServer(false);
      }
    }
  };

  const startCamera = async (overrideDeviceId?: string | null) => {
    stopCamera();
    setCameraError(null);
    setPhotoError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Tu navegador no permite cámara en vivo aquí. Usa "Tomar Foto con Cámara" o "Subir desde Galería".'
      );
      return;
    }

    try {
      const targetDeviceId = overrideDeviceId !== undefined ? overrideDeviceId : selectedDeviceId;
      const videoConstraints: MediaTrackConstraints = targetDeviceId
        ? {
            deviceId: { exact: targetDeviceId },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          }
        : {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities
        ? (track.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
            focusMode?: string[];
          })
        : undefined;
      setTorchSupported(Boolean(caps?.torch));

      if (caps?.focusMode?.includes('continuous')) {
        try {
          await track.applyConstraints({
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          });
        } catch {
          // Ignore focus constraint error on unsupported devices
        }
      }

      if (navigator.mediaDevices.enumerateDevices) {
        try {
          const allDevs = await navigator.mediaDevices.enumerateDevices();
          const cams = allDevs.filter((d) => d.kind === 'videoinput');
          setVideoDevices(cams);
          const activeId = track?.getSettings?.().deviceId;
          if (activeId) {
            setSelectedDeviceId(activeId);
          }
        } catch {
          // Ignore device list error
        }
      }

      if (videoRef.current) {
        const video = videoRef.current;
        video.srcObject = stream;
        try {
          await Promise.race([
            video.play(),
            new Promise((resolve) => setTimeout(resolve, 1200)),
          ]);
        } catch {
          // Algunos navegadores móviles resuelven el stream con muted + playsInline sin esperar promesa de play()
        }
      }
      setCameraActive(true);

      const scanLoop = async (ts: number) => {
        if (!streamRef.current || !videoRef.current || !canvasRef.current) return;

        if (scanModeRef.current === 'qr' && ts - lastScanMsRef.current >= 110) {
          lastScanMsRef.current = ts;
          const video = videoRef.current;
          if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
            const canvas = canvasRef.current;
            const targetW = Math.min(1280, video.videoWidth);
            const scale = targetW / video.videoWidth;
            const targetH = Math.round(video.videoHeight * scale);
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, targetW, targetH);

              const nativeDet = getNativeDetector();
              if (nativeDet) {
                try {
                  const found = await nativeDet.detect(canvas);
                  if (!streamRef.current) return;
                  if (found[0]?.rawValue) {
                    const fmt = found[0].format
                      ? FORMAT_LABELS[found[0].format] || found[0].format
                      : undefined;
                    void handleDecodedRaw(found[0].rawValue, fmt);
                    return;
                  }
                } catch {
                  // Continue to JS decoders
                }
              }

              const imgData = ctx.getImageData(0, 0, targetW, targetH);
              const qrCode = jsQR(imgData.data, targetW, targetH, {
                inversionAttempts: 'attemptBoth',
              });
              if (qrCode?.data) {
                void handleDecodedRaw(qrCode.data, 'QR');
                return;
              }

              // Escaneo del recuadro central para QRs pequeños en el visor
              if (ts - lastCropScanMsRef.current >= 220) {
                lastCropScanMsRef.current = ts;
                const cw = Math.max(1, Math.round(targetW * 0.68));
                const ch = Math.max(1, Math.round(targetH * 0.68));
                const sx = Math.round((targetW - cw) / 2);
                const sy = Math.round((targetH - ch) / 2);
                const cropImg = ctx.getImageData(sx, sy, cw, ch);
                const qrCrop = jsQR(cropImg.data, cw, ch, {
                  inversionAttempts: 'attemptBoth',
                });
                if (qrCrop?.data) {
                  void handleDecodedRaw(qrCrop.data, 'QR');
                  return;
                }
                const zxCrop = decodeWithZxing(getZxingReader(), cropImg.data, cw, ch, false);
                if (zxCrop?.raw) {
                  void handleDecodedRaw(zxCrop.raw, zxCrop.format);
                  return;
                }
              }

              if (ts - lastZxingMsRef.current >= 260) {
                lastZxingMsRef.current = ts;
                const zx = decodeWithZxing(getZxingReader(), imgData.data, targetW, targetH, false);
                if (zx?.raw) {
                  void handleDecodedRaw(zx.raw, zx.format);
                  return;
                }
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame((nextTs) => {
          void scanLoop(nextTs);
        });
      };

      rafRef.current = requestAnimationFrame((nextTs) => {
        void scanLoop(nextTs);
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setCameraError(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
          ? 'Permiso de cámara bloqueado aquí. Usa "Tomar Foto con Cámara" o "Subir desde Galería" abajo.'
          : 'No se pudo iniciar la cámara en vivo. Usa "Tomar Foto con Cámara" o "Subir desde Galería".'
      );
      stopCamera();
    }
  };

  useEffect(() => {
    if (isOpen) {
      scanSessionRef.current += 1;
      pendingLinkQrRef.current = null;
      setPendingLinkQrCode(null);
      setServerRetryKind(null);
      setScanMode(initialMode);
      scanModeRef.current = initialMode;
      setParsedResult(null);
      setCapturedPhotoThumb(null);
      setAutoAction(null);
      setAdjustSavedMsg(null);
      setUndoneMessage(null);
      setIsResolvingServer(false);
      setManualText('');
      setPhotoError(null);
      setCameraError(null);
      void startCamera();
    } else {
      scanSessionRef.current += 1;
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, initialMode]);

  useEffect(() => {
    const q = unknownQuery.trim();
    if (!parsedResult || parsedResult.matchedInsumo || parsedResult.nombreComercial || q.length < 2) {
      setUnknownSagResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setIsSearchingUnknownSag(true);
      void searchSagOfficialProducts(q, 8)
        .then((res) => setUnknownSagResults(res.items || []))
        .catch(() => setUnknownSagResults([]))
        .finally(() => setIsSearchingUnknownSag(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [unknownQuery, parsedResult]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchCamera = () => {
    if (videoDevices.length < 2) return;
    const currentIdx = videoDevices.findIndex((d) => d.deviceId === selectedDeviceId);
    const nextIdx = (currentIdx + 1) % videoDevices.length;
    const nextId = videoDevices[nextIdx].deviceId;
    setSelectedDeviceId(nextId);
    void startCamera(nextId);
  };

  const handleCaptureLiveFrame = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setPhotoError('Espera un segundo a que la cámara enfoque antes de capturar.');
      return;
    }
    const canvas = canvasRef.current || document.createElement('canvas');
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // En modo QR (si no venimos vinculando un QR pendiente por foto), intentar decodificación multipase de alta resolución
    if (scanModeRef.current === 'qr' && !pendingLinkQrRef.current) {
      const decoded = await decodeFrameMultiPass(canvas, true);
      if (decoded?.raw) {
        void handleDecodedRaw(decoded.raw, decoded.format);
        return;
      }
    }

    const dataUrl = exportCanvasAsJpegDataUrl(canvas, 1600, 0.86);
    const auxCrops = buildOcrAuxCropDataUrls(canvas);
    void handleIdentifyProductFromImageDataUrl(dataUrl, auxCrops);
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    forceProductVision = false
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsReadingPhoto(true);
    setPhotoError(null);
    try {
      const canvas = canvasRef.current || document.createElement('canvas');
      const ok = await drawFileToCanvas(file, canvas, 1600);
      if (!ok) {
        throw new Error('No se pudo decodificar la imagen seleccionada.');
      }

      // Si no se fuerza modo foto del envase, intentar primero decodificar QR / Barras / DataMatrix en multipase
      if (!forceProductVision && scanMode !== 'photo' && !pendingLinkQrRef.current) {
        const decoded = await decodeFrameMultiPass(canvas, true);
        if (decoded?.raw) {
          await handleDecodedRaw(decoded.raw, decoded.format);
          return;
        }
      }

      // Analizar etiqueta / envase del producto con IA visual + OCR local + SAG
      const jpegDataUrl = exportCanvasAsJpegDataUrl(canvas, 1600, 0.86);
      const auxCrops = buildOcrAuxCropDataUrls(canvas);
      await handleIdentifyProductFromImageDataUrl(jpegDataUrl, auxCrops);
    } catch {
      setPhotoError(
        'No se pudo leer ese archivo de imagen. Prueba con una fotografía JPG o PNG nítida del envase.'
      );
    } finally {
      setIsReadingPhoto(false);
    }
  };

  const resetForNextScan = (nextMode?: 'qr' | 'photo') => {
    scanSessionRef.current += 1;
    pendingLinkQrRef.current = null;
    setPendingLinkQrCode(null);
    setServerRetryKind(null);
    if (nextMode) {
      setScanMode(nextMode);
      scanModeRef.current = nextMode;
    }
    setParsedResult(null);
    setCapturedPhotoThumb(null);
    setAutoAction(null);
    setAdjustSavedMsg(null);
    setUndoneMessage(null);
    setLoteInput('');
    setElaboracionInput('');
    setVencimientoInput('');
    setIsResolvingServer(false);
    setUnknownQuery('');
    setUnknownSagResults([]);
    setSelectedUnknownSag(null);
    void startCamera();
  };

  const handleSwitchToPhotoAndLinkQr = () => {
    const codeToLink = parsedResult?.codigoQR || parsedResult?.rawText || '';
    pendingLinkQrRef.current = codeToLink || null;
    setPendingLinkQrCode(codeToLink || null);
    setServerRetryKind(null);
    setScanMode('photo');
    scanModeRef.current = 'photo';
    setParsedResult(null);
    setCapturedPhotoThumb(null);
    setAutoAction(null);
    setPhotoError(null);
    void startCamera();
  };

  if (!isOpen) return null;

  const liveInsumoInBodega = autoAction
    ? inventario.find((i) => i.id === autoAction.insumoId) || parsedResult?.matchedInsumo
    : parsedResult?.matchedInsumo;

  const displayName =
    liveInsumoInBodega?.nombreComercial || parsedResult?.nombreComercial || undefined;

  const displayIngrediente =
    liveInsumoInBodega?.ingredienteActivo ||
    liveInsumoInBodega?.composicionFertilizante ||
    parsedResult?.ingredienteActivo ||
    parsedResult?.composicionFertilizante;

  const displaySag = liveInsumoInBodega?.numeroRegistroSAG || parsedResult?.numeroRegistroSAG;

  const kiwiStatus =
    liveInsumoInBodega?.estadoAutorizacionKiwi || parsedResult?.estadoAutorizacionKiwi;

  const handleConfirmManualOrUnautoAdd = () => {
    if (!parsedResult) return;
    const qty = Number(qtyInput);
    if (!Number.isFinite(qty) || qty <= 0) return;

    const enrichedDates: ParsedAgroQrData = {
      ...parsedResult,
      lote: loteInput.trim() || parsedResult.lote,
      fechaElaboracion: elaboracionInput.trim() || parsedResult.fechaElaboracion,
      fechaVencimiento: vencimientoInput.trim() || parsedResult.fechaVencimiento,
    };

    if (parsedResult.matchedInsumo) {
      const res = onAutoReplenishInsumo(parsedResult.matchedInsumo, qty, enrichedDates);
      setAutoAction({
        mode: 'replenished',
        insumoId: res.updatedInsumo.id,
        previousStock: res.previousStock,
        addedAmount: res.addedAmount,
      });
      setAdjustSavedMsg('Stock sumado correctamente a Bodega Fitosanitaria.');
      return;
    }

    if (parsedResult.nombreComercial) {
      const res = onAutoCreateInsumo(enrichedDates, qty, unidadInput, {
        lote: loteInput.trim() || undefined,
        fechaElaboracion: elaboracionInput.trim() || undefined,
        fechaVencimiento: vencimientoInput.trim() || undefined,
      });
      setAutoAction({
        mode: 'created',
        insumoId: res.createdInsumo.id,
        addedAmount: res.createdInsumo.stockActual,
      });
      setAdjustSavedMsg('Producto guardado en Bodega Fitosanitaria.');
    }
  };

  const handleSaveUnknownCodeToBodega = () => {
    if (!parsedResult) return;
    const chosenName = (selectedUnknownSag?.nombreComercial || unknownQuery).trim();
    if (chosenName.length < 2) return;
    const qty = Number(qtyInput);
    const validQty = Number.isFinite(qty) && qty > 0 ? qty : 1;

    const isNoSag = selectedUnknownSag?.origenRegistro === 'kiwi_no_sag';
    const resolvedSagReg = selectedUnknownSag
      ? isNoSag && (!selectedUnknownSag.registroSag || selectedUnknownSag.registroSag === 'NO-SAG')
        ? 'Sin registro (Uso Huerto)'
        : selectedUnknownSag.numeroRegistroFormateado
      : parsedResult.numeroRegistroSAG;

    const existing = findMatchingInsumoInInventario(
      {
        rawText: parsedResult.codigoQR ? parsedResult.rawText : '',
        gtin: parsedResult.gtin,
        numeroRegistroSAG: isNoSag ? undefined : resolvedSagReg,
        nombreComercial: chosenName,
        lote: loteInput.trim() || parsedResult.lote,
      },
      inventario
    );

    const enriched: ParsedAgroQrData = {
      ...parsedResult,
      nombreComercial: chosenName,
      numeroRegistroSAG: resolvedSagReg,
      ingredienteActivo:
        selectedUnknownSag?.ingredienteActivoFormateado || parsedResult.ingredienteActivo,
      composicionFertilizante:
        selectedUnknownSag?.composicionFertilizante || parsedResult.composicionFertilizante,
      fabricante: selectedUnknownSag?.titular || parsedResult.fabricante,
      categoriaSugerida:
        (selectedUnknownSag?.categoriaSugerida as CategoriaFitosanitario) ||
        parsedResult.categoriaSugerida,
      carenciaDias: selectedUnknownSag?.carenciaDias ?? parsedResult.carenciaDias,
      reingresoHoras: selectedUnknownSag?.reingresoHoras ?? parsedResult.reingresoHoras,
      autorizadoKiwi: selectedUnknownSag?.autorizadoKiwi,
      estadoAutorizacionKiwi: selectedUnknownSag?.estadoAutorizacionKiwi,
      autorizadoKiwiDetalle: selectedUnknownSag?.autorizadoKiwiDetalle,
      lote: loteInput.trim() || parsedResult.lote,
      fechaElaboracion: elaboracionInput.trim() || parsedResult.fechaElaboracion,
      fechaVencimiento: vencimientoInput.trim() || parsedResult.fechaVencimiento,
      resolvedBy: selectedUnknownSag && !isNoSag ? 'sag_oficial' : 'catalogo_local',
    };

    if (existing) {
      const res = onAutoReplenishInsumo(existing.insumo, validQty, enriched);
      setParsedResult({ ...enriched, matchedInsumo: res.updatedInsumo });
      setAutoAction({
        mode: 'replenished',
        insumoId: res.updatedInsumo.id,
        previousStock: res.previousStock,
        addedAmount: res.addedAmount,
      });
      setAdjustSavedMsg(
        `+${res.addedAmount} ${res.updatedInsumo.unidad} sumado en ${res.updatedInsumo.nombreComercial}.`
      );
      return;
    }

    const res = onAutoCreateInsumo(enriched, validQty, unidadInput, {
      lote: loteInput.trim() || undefined,
      fechaElaboracion: elaboracionInput.trim() || undefined,
      fechaVencimiento: vencimientoInput.trim() || undefined,
    });
    setParsedResult(enriched);
    setAutoAction({
      mode: 'created',
      insumoId: res.createdInsumo.id,
      addedAmount: res.createdInsumo.stockActual,
    });
    setAdjustSavedMsg(`✓ ${res.createdInsumo.nombreComercial} guardado en Bodega.`);
  };

  const handleApplyInlineAdjustment = () => {
    if (!autoAction) return;
    const qty = Number(qtyInput);
    if (!Number.isFinite(qty) || qty <= 0) return;

    const newTotalStock =
      autoAction.mode === 'created' ? qty : autoAction.previousStock + qty;

    onAutoUpdateInsumo(autoAction.insumoId, {
      stockActual: newTotalStock,
      unidad: autoAction.mode === 'created' ? unidadInput : undefined,
      lote: loteInput.trim() || undefined,
      fechaElaboracion: elaboracionInput.trim(),
      fechaVencimiento: vencimientoInput.trim(),
    });
    setAutoAction((prev) => (prev ? { ...prev, addedAmount: qty } : prev));
    setAdjustSavedMsg('✓ Ajuste guardado en Bodega.');
  };

  const handleUndoAutoAction = () => {
    if (!autoAction) return;
    if (autoAction.mode === 'created') {
      onAutoUndoCreate(autoAction.insumoId);
      setUndoneMessage('Ingreso automático deshecho (producto retirado de Bodega).');
    } else {
      onAutoUpdateInsumo(autoAction.insumoId, {
        stockActual: autoAction.previousStock,
      });
      setUndoneMessage(`Stock restaurado a ${autoAction.previousStock}.`);
    }
    setAutoAction(null);
    setAdjustSavedMsg(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/70 dark:bg-black/80 backdrop-blur-xs">
      <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-2xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-emerald-950 text-white p-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-800 flex items-center justify-center shrink-0">
              {scanMode === 'photo' ? (
                <Camera className="w-4 h-4 text-emerald-300" />
              ) : (
                <QrCode className="w-4 h-4 text-emerald-300" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm truncate">
                Ingreso Inteligente por QR, Barras o Foto del Producto
              </h3>
              <p className="text-[11px] text-emerald-200 truncate">
                Escanea códigos o saca foto directo al envase y súmalo solo a Bodega
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-emerald-200 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs overflow-y-auto flex-1">
          {/* Selector rápido QR/Barras vs Foto de Envase */}
          {!parsedResult && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
              <button
                type="button"
                onClick={() => {
                  pendingLinkQrRef.current = null;
                  setPendingLinkQrCode(null);
                  setScanMode('qr');
                }}
                className={`py-1.5 px-2.5 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  scanMode === 'qr'
                    ? 'bg-white dark:bg-stone-900 text-emerald-900 dark:text-emerald-300 shadow-2xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>QR / Código Barras</span>
              </button>
              <button
                type="button"
                onClick={() => setScanMode('photo')}
                className={`py-1.5 px-2.5 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  scanMode === 'photo'
                    ? 'bg-white dark:bg-stone-900 text-emerald-900 dark:text-emerald-300 shadow-2xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Foto del Envase / Etiqueta</span>
              </button>
            </div>
          )}

          {pendingLinkQrCode && !parsedResult && (
            <div className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-[11px] flex items-center justify-between gap-2">
              <span className="truncate">
                <strong>Vinculando código:</strong> <span className="font-mono">{pendingLinkQrCode}</span> — enfoca la etiqueta frontal del envase.
              </span>
              <button
                type="button"
                onClick={() => {
                  pendingLinkQrRef.current = null;
                  setPendingLinkQrCode(null);
                }}
                className="text-sky-700 dark:text-sky-300 font-bold hover:underline shrink-0 cursor-pointer"
              >
                Quitar
              </button>
            </div>
          )}

          {/* Preferencia de ingreso automático */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="font-bold text-stone-800 dark:text-stone-200 text-[11px]">
                Agregar automáticamente a Bodega al identificar producto
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoAddEnabled}
              onClick={() => setAutoAddEnabled((prev) => !prev)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                autoAddEnabled ? 'bg-emerald-700' : 'bg-stone-300 dark:bg-stone-600'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  autoAddEnabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {!parsedResult ? (
            <>
              {/* Visor de Cámara */}
              <div className="relative rounded-xl overflow-hidden bg-stone-950 border border-stone-800 aspect-[4/3] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover transition-opacity duration-150 ${
                    cameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
                  }`}
                />
                {cameraActive && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <div
                      className={`border-2 border-emerald-400/90 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] ${
                        scanMode === 'photo' ? 'w-64 h-48' : 'w-56 h-40'
                      }`}
                    />
                    <span className="mt-2 px-2.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-emerald-200 text-center max-w-[90%]">
                      {scanMode === 'photo'
                        ? 'Enfoca el nombre y etiqueta del producto y presiona Capturar'
                        : 'Apunta al QR o código de barras (o presiona Capturar Foto)'}
                    </span>
                  </div>
                )}
                {!cameraActive && (
                  <div className="p-5 text-center space-y-2 text-stone-300">
                    <Camera className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
                    <p className="font-semibold text-xs">
                      {cameraError || 'Iniciando cámara para capturar...'}
                    </p>
                    <button
                      type="button"
                      onClick={() => void startCamera()}
                      className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reintentar Cámara
                    </button>
                  </div>
                )}
                {cameraActive && (
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCaptureLiveFrame()}
                      className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] shadow-lg flex items-center gap-1.5 cursor-pointer border border-emerald-400/40"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {scanMode === 'qr' ? 'Capturar y Leer Código/Envase' : 'Capturar Foto del Envase'}
                      </span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      {videoDevices.length > 1 && (
                        <button
                          type="button"
                          onClick={handleSwitchCamera}
                          title="Cambiar lente / cámara"
                          className="px-2.5 py-2 rounded-xl bg-stone-900/85 text-white border border-stone-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <SwitchCamera className="w-3.5 h-3.5" />
                          <span>Lente</span>
                        </button>
                      )}
                      {torchSupported && (
                        <button
                          type="button"
                          onClick={() => void handleToggleTorch()}
                          className={`px-2.5 py-2 rounded-xl font-bold text-[11px] flex items-center gap-1 cursor-pointer ${
                            torchOn
                              ? 'bg-amber-400 text-stone-950'
                              : 'bg-stone-900/85 text-white border border-stone-700'
                          }`}
                        >
                          <Flashlight className="w-3.5 h-3.5" />
                          {torchOn ? 'Luz ON' : 'Linterna'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <canvas ref={canvasRef} className="hidden" />

              {photoError && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-medium">
                  {photoError}
                </div>
              )}

              {/* Opciones alternativas cámara nativa / galería / ingreso manual */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="px-3 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors text-center">
                  <Camera className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>{isReadingPhoto ? 'Leyendo...' : 'Cámara del Teléfono'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(ev) => void handlePhotoUpload(ev, scanMode === 'photo')}
                    className="hidden"
                  />
                </label>

                <label className="px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800 text-sky-950 dark:text-sky-100 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors text-center">
                  <ImageUp className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                  <span>Subir Foto / Galería</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(ev) => void handlePhotoUpload(ev, scanMode === 'photo')}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setShowManualInput((prev) => !prev)}
                  className="px-3 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Keyboard className="w-4 h-4 text-stone-600 dark:text-stone-400 shrink-0" />
                  <span>Ingresar Código</span>
                </button>
              </div>

              {showManualInput && (
                <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-700 space-y-2">
                  <label className="block font-bold text-stone-700 dark:text-stone-300">
                    Código de barras EAN/GTIN, enlace QR, texto o N° Registro SAG:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualText}
                      onChange={(e) => setManualText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && manualText.trim()) {
                          e.preventDefault();
                          void handleDecodedRaw(manualText, 'Manual');
                        }
                      }}
                      placeholder="Ej. 7804612345678, SAG 2357, o URL del envase"
                      className="flex-1 p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDecodedRaw(manualText, 'Manual')}
                      disabled={!manualText.trim()}
                      className="px-3 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                    >
                      Identificar
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3.5">
              {/* Cabecera del código o fotografía procesada */}
              <div className="p-3 bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                    {capturedPhotoThumb ? (
                      <Camera className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <ScanBarcode className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    )}
                    {capturedPhotoThumb ? 'Fotografía Analizada' : 'Código Leído'}
                    {parsedResult.formatoCodigo && (
                      <span className="px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-mono text-[10px]">
                        {parsedResult.formatoCodigo}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => resetForNextScan()}
                    className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Escanear / Fotografiar Otro
                  </button>
                </div>

                {capturedPhotoThumb ? (
                  <div className="flex items-center gap-2.5 bg-white dark:bg-stone-900 p-2 rounded-lg border border-stone-200 dark:border-stone-700">
                    <img
                      src={capturedPhotoThumb}
                      alt="Foto del envase capturado"
                      className="h-14 w-14 rounded-lg object-cover border border-stone-300 dark:border-stone-700 shrink-0"
                    />
                    <div className="text-[11px] text-stone-600 dark:text-stone-300">
                      {parsedResult.nombreComercial
                        ? `Etiqueta detectada: ${parsedResult.nombreComercial}`
                        : 'Imagen del envase analizada.'}
                    </div>
                  </div>
                ) : (
                  <div className="font-mono text-[10px] text-stone-600 dark:text-stone-300 bg-white dark:bg-stone-900 p-2 rounded-lg border border-stone-200 dark:border-stone-700 break-all">
                    {parsedResult.rawText}
                  </div>
                )}
              </div>

              {photoError && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-medium flex flex-col gap-2">
                  <span>{photoError}</span>
                  {serverRetryKind === 'photo' && lastImageDataUrlRef.current && (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          if (lastImageDataUrlRef.current) {
                            void handleIdentifyProductFromImageDataUrl(lastImageDataUrlRef.current);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Reintentar Lectura de Foto
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Estado de identificación en curso */}
              {isResolvingServer ? (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 flex items-center gap-3">
                  <Loader2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 animate-spin shrink-0" />
                  <div>
                    <div className="font-bold text-emerald-950 dark:text-emerald-100">
                      {resolvingLabel}
                    </div>
                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      Extrayendo producto, ingrediente activo, presentación y verificación SAG Chile.
                    </div>
                  </div>
                </div>
              ) : autoAction ? (
                /* CONFIRMACIÓN DE INGRESO AUTOMÁTICO DIRECTO A BODEGA */
                <div className="p-3.5 rounded-xl border-2 border-emerald-500/70 dark:border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {autoAction.mode === 'created'
                          ? 'Agregado Automáticamente a Bodega Fitosanitaria'
                          : 'Stock Sumado Automáticamente en Bodega'}
                      </span>
                      <h4 className="font-black text-base text-stone-900 dark:text-stone-100">
                        {displayName}
                      </h4>
                      {displayIngrediente && (
                        <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">
                          {displayIngrediente}
                        </p>
                      )}
                    </div>
                    {kiwiStatus && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                          kiwiStatus === 'autorizado' || kiwiStatus === 'exento'
                            ? 'bg-emerald-200/80 dark:bg-emerald-900 text-emerald-950 dark:text-emerald-200'
                            : kiwiStatus === 'no_autorizado'
                            ? 'bg-red-100 dark:bg-red-950 text-red-900 dark:text-red-200'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        {kiwiStatus === 'autorizado'
                          ? '✓ Autorizado Kiwi'
                          : kiwiStatus === 'exento'
                          ? '✓ Exento (Nutrición)'
                          : kiwiStatus === 'no_autorizado'
                          ? '✕ No Autorizado Kiwi'
                          : '⚠ Revisar Etiqueta'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-white/80 dark:bg-stone-900/70 p-2.5 rounded-lg border border-emerald-200/70 dark:border-emerald-800/60">
                    <div>
                      <span className="text-stone-400 block text-[10px] uppercase font-bold">
                        Registro SAG:
                      </span>
                      <strong className="font-mono text-stone-900 dark:text-stone-100">
                        {displaySag || 'No incluido'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[10px] uppercase font-bold">
                        Stock actual en Bodega:
                      </span>
                      <strong className="font-mono text-emerald-800 dark:text-emerald-300">
                        {liveInsumoInBodega?.stockActual ?? qtyInput}{' '}
                        {liveInsumoInBodega?.unidad || unidadInput}
                      </strong>
                    </div>
                  </div>

                  {/* Ajuste rápido opcional sin salir del escáner */}
                  <div className="pt-1 border-t border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                    <div className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
                      Ajustar cantidad ingresada, lote o vencimiento (opcional):
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                          Cantidad que llegó
                        </label>
                        <NumericInput
                          min="0.0001"
                          value={qtyInput}
                          onValueChange={setQtyInput}
                          className="w-full p-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-xs tabular-nums dark:text-stone-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                          Unidad
                        </label>
                        <select
                          value={unidadInput}
                          disabled={autoAction.mode === 'replenished'}
                          onChange={(e) => setUnidadInput(e.target.value as FitoUnidad)}
                          className="w-full p-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs disabled:opacity-60 dark:text-stone-100"
                        >
                          {UNIDADES_OPCIONES.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                          Lote
                        </label>
                        <input
                          type="text"
                          value={loteInput}
                          onChange={(e) => setLoteInput(e.target.value)}
                          placeholder="Ej. L2409"
                          className="w-full p-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                          F. Fabricación <span className="font-normal">(opcional)</span>
                        </label>
                        <input
                          type="text"
                          value={elaboracionInput}
                          onChange={(e) => setElaboracionInput(e.target.value)}
                          placeholder="No incluye o AAAA-MM"
                          className="w-full p-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                          F. Vencimiento
                        </label>
                        <input
                          type="text"
                          value={vencimientoInput}
                          onChange={(e) => setVencimientoInput(e.target.value)}
                          placeholder="AAAA-MM o AAAA-MM-DD"
                          className="w-full p-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                        />
                      </div>
                    </div>

                    {adjustSavedMsg && (
                      <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        {adjustSavedMsg}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleUndoAutoAction}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          Deshacer
                        </button>
                        {liveInsumoInBodega && (
                          <button
                            type="button"
                            onClick={() => {
                              onEditExistingFromQr(liveInsumoInBodega, {
                                ...parsedResult,
                                lote: loteInput.trim() || parsedResult.lote,
                                fechaElaboracion:
                                  elaboracionInput.trim() || parsedResult.fechaElaboracion,
                                fechaVencimiento:
                                  vencimientoInput.trim() || parsedResult.fechaVencimiento,
                              });
                              onClose();
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 font-bold cursor-pointer"
                          >
                            Editar Ficha
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleApplyInlineAdjustment}
                          className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-700 hover:bg-stone-800 text-white font-bold cursor-pointer"
                        >
                          Guardar Ajuste
                        </button>
                        <button
                          type="button"
                          onClick={() => resetForNextScan()}
                          className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          Otro Producto
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : displayName ? (
                /* Producto identificado pero auto-ingreso apagado o deshecho */
                <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-stone-900 space-y-3">
                  {undoneMessage && (
                    <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-semibold">
                      {undoneMessage}
                    </div>
                  )}
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {parsedResult.matchedInsumo
                        ? 'Producto Encontrado en Bodega'
                        : 'Producto Fitosanitario Identificado'}
                    </span>
                    <h4 className="font-black text-sm text-stone-900 dark:text-stone-100">
                      {displayName}
                    </h4>
                    {displayIngrediente && (
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                        {displayIngrediente}
                      </p>
                    )}
                    {displaySag && (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                        {displaySag}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Cantidad que llega:
                      </label>
                      <NumericInput
                        min="0.0001"
                        value={qtyInput}
                        onValueChange={setQtyInput}
                        placeholder="ej. 5"
                        className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-sm text-emerald-900 dark:text-emerald-200 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Unidad:
                      </label>
                      <select
                        value={unidadInput}
                        disabled={Boolean(parsedResult.matchedInsumo)}
                        onChange={(e) => setUnidadInput(e.target.value as FitoUnidad)}
                        className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                      >
                        {UNIDADES_OPCIONES.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Lote:
                      </label>
                      <input
                        type="text"
                        value={loteInput}
                        onChange={(e) => setLoteInput(e.target.value)}
                        placeholder="Ej. L2409"
                        className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        F. Fabricación <span className="font-normal text-stone-500">(opcional)</span>:
                      </label>
                      <input
                        type="text"
                        value={elaboracionInput}
                        onChange={(e) => setElaboracionInput(e.target.value)}
                        placeholder="No incluye o AAAA-MM"
                        className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        F. Vencimiento:
                      </label>
                      <input
                        type="text"
                        value={vencimientoInput}
                        onChange={(e) => setVencimientoInput(e.target.value)}
                        placeholder="AAAA-MM o AAAA-MM-DD"
                        className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const withEdits: ParsedAgroQrData = {
                          ...parsedResult,
                          lote: loteInput.trim() || parsedResult.lote,
                          fechaElaboracion: elaboracionInput.trim() || parsedResult.fechaElaboracion,
                          fechaVencimiento: vencimientoInput.trim() || parsedResult.fechaVencimiento,
                        };
                        if (parsedResult.matchedInsumo) {
                          onEditExistingFromQr(parsedResult.matchedInsumo, withEdits);
                        } else {
                          onCreateNewFromQr(withEdits);
                        }
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      Abrir Ficha Completa
                    </button>
                    <button
                      type="button"
                      disabled={qtyInput === '' || Number(qtyInput) <= 0}
                      onClick={handleConfirmManualOrUnautoAdd}
                      className="px-4 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {parsedResult.matchedInsumo ? 'Sumar Stock a Bodega' : 'Agregar a Bodega'}
                    </button>
                  </div>
                </div>
              ) : (
                /* No se pudo identificar automáticamente: foto de envase o asignación rápida SAG / nombre */
                <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/25 space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <h4 className="font-bold text-amber-950 dark:text-amber-100">
                        {capturedPhotoThumb
                          ? 'No se alcanzó a leer con claridad el nombre del envase'
                          : `Código sin coincidencia automática (${parsedResult.gtin || parsedResult.rawText})`}
                      </h4>
                      <p className="text-[11px] text-amber-900/85 dark:text-amber-200/85">
                        {capturedPhotoThumb
                          ? 'Asegúrate de encuadrar la etiqueta frontal con el nombre comercial legible, o búscalo abajo en el Registro SAG Chile.'
                          : 'Este código numérico/interno no figura con nombre en registros públicos. Saca una foto al frente del envase para vincularlo automáticamente, o búscalo en SAG Chile:'}
                      </p>
                    </div>
                  </div>

                  {capturedPhotoThumb ? (
                    <div className="flex flex-wrap gap-2">
                      <label className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Tomar Nueva Foto</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(ev) => void handlePhotoUpload(ev, true)}
                          className="hidden"
                        />
                      </label>
                      <label className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        <ImageUp className="w-3.5 h-3.5" />
                        <span>Subir Otra Foto</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(ev) => void handlePhotoUpload(ev, true)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleSwitchToPhotoAndLinkQr}
                        className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Sacar Foto al Envase y Vincular QR
                      </button>
                      {serverRetryKind === 'qr' && lastRawCodeRef.current && (
                        <button
                          type="button"
                          onClick={() => {
                            if (lastRawCodeRef.current) {
                              void handleDecodedRaw(
                                lastRawCodeRef.current.raw,
                                lastRawCodeRef.current.format
                              );
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Reintentar Consulta
                        </button>
                      )}
                    </div>
                  )}

                  <div className="relative">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Buscar producto en SAG Chile o escribir nombre comercial:
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={unknownQuery}
                        onChange={(e) => {
                          setUnknownQuery(e.target.value);
                          setSelectedUnknownSag(null);
                        }}
                        placeholder="Ej. Switch, Nordox, Boronatrocalcita, Urea..."
                        className="w-full pl-8 pr-3 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-semibold dark:text-stone-100"
                      />
                    </div>
                    <SagAutocompleteList
                      items={unknownSagResults}
                      visible={Boolean(unknownQuery.trim().length >= 2 && !selectedUnknownSag)}
                      isSearching={isSearchingUnknownSag}
                      onSelect={(item) => {
                        setSelectedUnknownSag(item);
                        setUnknownQuery(item.nombreComercial);
                        setUnknownSagResults([]);
                      }}
                    />
                  </div>

                  {selectedUnknownSag && (
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px]">
                      <strong className="text-emerald-950 dark:text-emerald-100">
                        {selectedUnknownSag.nombreComercial}
                      </strong>{' '}
                      <span className="font-mono text-stone-500">
                        ({selectedUnknownSag.numeroRegistroFormateado})
                      </span>
                      <div className="text-emerald-800 dark:text-emerald-300">
                        {selectedUnknownSag.ingredienteActivoFormateado}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Cantidad que llega:
                      </label>
                      <NumericInput
                        min="0.0001"
                        value={qtyInput}
                        onValueChange={setQtyInput}
                        className="w-full p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-sm dark:text-stone-100"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Unidad:
                      </label>
                      <select
                        value={unidadInput}
                        onChange={(e) => setUnidadInput(e.target.value as FitoUnidad)}
                        className="w-full p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-bold text-xs dark:text-stone-100"
                      >
                        {UNIDADES_OPCIONES.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const isNoSag = selectedUnknownSag?.origenRegistro === 'kiwi_no_sag';
                        const kiwiPreview = selectedUnknownSag
                          ? {
                              autorizadoKiwi: Boolean(selectedUnknownSag.autorizadoKiwi),
                              estadoAutorizacionKiwi: selectedUnknownSag.estadoAutorizacionKiwi,
                              autorizadoKiwiDetalle: selectedUnknownSag.autorizadoKiwiDetalle,
                            }
                          : unknownQuery.trim()
                          ? evaluateAutorizacionKiwiPorTexto(unknownQuery.trim(), '', 'fungicida')
                          : undefined;
                        onCreateNewFromQr({
                          ...parsedResult,
                          nombreComercial:
                            selectedUnknownSag?.nombreComercial || unknownQuery.trim() || undefined,
                          numeroRegistroSAG: selectedUnknownSag
                            ? isNoSag &&
                              (!selectedUnknownSag.registroSag ||
                                selectedUnknownSag.registroSag === 'NO-SAG')
                              ? 'Sin registro (Uso Huerto)'
                              : selectedUnknownSag.numeroRegistroFormateado
                            : undefined,
                          ingredienteActivo: selectedUnknownSag?.ingredienteActivoFormateado,
                          composicionFertilizante: selectedUnknownSag?.composicionFertilizante,
                          fabricante: selectedUnknownSag?.titular || parsedResult.fabricante,
                          categoriaSugerida:
                            (selectedUnknownSag?.categoriaSugerida as CategoriaFitosanitario) ||
                            parsedResult.categoriaSugerida,
                          carenciaDias: selectedUnknownSag?.carenciaDias ?? parsedResult.carenciaDias,
                          reingresoHoras:
                            selectedUnknownSag?.reingresoHoras ?? parsedResult.reingresoHoras,
                          autorizadoKiwi: kiwiPreview?.autorizadoKiwi,
                          estadoAutorizacionKiwi: kiwiPreview?.estadoAutorizacionKiwi,
                          autorizadoKiwiDetalle: kiwiPreview?.autorizadoKiwiDetalle,
                        });
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold hover:bg-white dark:hover:bg-stone-800 cursor-pointer"
                    >
                      Editar Ficha Completa
                    </button>
                    <button
                      type="button"
                      disabled={
                        (selectedUnknownSag?.nombreComercial || unknownQuery).trim().length < 2 ||
                        qtyInput === '' ||
                        Number(qtyInput) <= 0
                      }
                      onClick={handleSaveUnknownCodeToBodega}
                      className="px-4 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      Agregar a Bodega
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
