import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  Flashlight,
  ImageUp,
  Keyboard,
  PackagePlus,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { InsumoInventario } from '../types/campo';
import { parseAgroQrPayload, type ParsedAgroQrData } from '../utils/qrAgroParser';
import { NumericInput } from './NumericInput';

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventario: InsumoInventario[];
  onQuickReplenish: (insumo: InsumoInventario, amount: number, scanned: ParsedAgroQrData) => void;
  onCreateNewFromQr: (scanned: ParsedAgroQrData) => void;
  onEditExistingFromQr: (insumo: InsumoInventario, scanned: ParsedAgroQrData) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  inventario,
  onQuickReplenish,
  onCreateNewFromQr,
  onEditExistingFromQr,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanMsRef = useRef<number>(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [manualText, setManualText] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [parsedResult, setParsedResult] = useState<ParsedAgroQrData | null>(null);
  const [replenishAmount, setReplenishAmount] = useState<number | ''>(1);
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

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

  const handleDecodedRaw = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    stopCamera();
    const parsed = parseAgroQrPayload(clean, inventario);
    setParsedResult(parsed);
    setReplenishAmount(parsed.matchedInsumo ? 1 : '');
    setPhotoError(null);
  };

  const startCamera = async () => {
    setCameraError(null);
    setPhotoError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Tu navegador no permite cámara en vivo aquí. Usa "Tomar o Subir Foto del QR" o ingresa el código manualmente.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities ? (track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean }) : undefined;
      setTorchSupported(Boolean(caps?.torch));

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const scanLoop = (ts: number) => {
        if (!streamRef.current || !videoRef.current || !canvasRef.current) return;
        if (ts - lastScanMsRef.current >= 120) {
          lastScanMsRef.current = ts;
          const video = videoRef.current;
          if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
            const canvas = canvasRef.current;
            const targetW = Math.min(960, video.videoWidth);
            const scale = targetW / video.videoWidth;
            const targetH = Math.round(video.videoHeight * scale);
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, targetW, targetH);
              const imgData = ctx.getImageData(0, 0, targetW, targetH);
              const code = jsQR(imgData.data, targetW, targetH, {
                inversionAttempts: 'attemptBoth',
              });
              if (code && code.data) {
                handleDecodedRaw(code.data);
                return;
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanLoop);
      };

      rafRef.current = requestAnimationFrame(scanLoop);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setCameraError(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
          ? 'Permiso de cámara denegado. Puedes usar "Tomar / Subir Foto del QR" abajo sin problemas.'
          : 'No se pudo iniciar la cámara trasera. Usa "Tomar / Subir Foto del QR" o pega el código.'
      );
      stopCamera();
    }
  };

  useEffect(() => {
    if (isOpen) {
      setParsedResult(null);
      setManualText('');
      setPhotoError(null);
      setCameraError(null);
      void startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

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

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsReadingPhoto(true);
    setPhotoError(null);
    try {
      // Intentar BarcodeDetector nativo primero si existe (Chrome/Android) y luego jsQR (iOS/Desktop universal)
      const imgBitmap = await createImageBitmap(file);
      const maxDim = 1400;
      const ratio = Math.min(1, maxDim / Math.max(imgBitmap.width, imgBitmap.height));
      const w = Math.max(1, Math.round(imgBitmap.width * ratio));
      const h = Math.max(1, Math.round(imgBitmap.height * ratio));

      const canvas = canvasRef.current || document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('No se pudo analizar la imagen');

      ctx.drawImage(imgBitmap, 0, 0, w, h);
      imgBitmap.close();

      const imgData = ctx.getImageData(0, 0, w, h);
      const code = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (code?.data) {
        handleDecodedRaw(code.data);
        return;
      }

      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        const DetectorCtor = (window as unknown as {
          BarcodeDetector: new (opts?: { formats?: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
          };
        }).BarcodeDetector;
        const detector = new DetectorCtor({
          formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'data_matrix'],
        });
        const detected = await detector.detect(canvas);
        if (detected[0]?.rawValue) {
          handleDecodedRaw(detected[0].rawValue);
          return;
        }
      }

      setPhotoError(
        'No se detectó un código QR legible en la imagen. Acerca más el código QR con buena luz o ingrésalo manualmente.'
      );
    } catch {
      setPhotoError('Error leyendo la imagen del código QR. Intenta nuevamente con otra foto.');
    } finally {
      setIsReadingPhoto(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-stone-900/70 dark:bg-black/80 backdrop-blur-xs">
      <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-2xl w-full max-w-lg border border-stone-200 dark:border-stone-800 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-emerald-950 text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-800 flex items-center justify-center">
              <QrCode className="w-4 h-4 text-emerald-300" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Escanear QR de Producto Fitosanitario</h3>
              <p className="text-[11px] text-emerald-200">
                Identifica envases nuevos o suma stock a tu bodega al instante
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-emerald-200 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-xs overflow-y-auto flex-1">
          {!parsedResult ? (
            <>
              {/* Visor de Cámara */}
              <div className="relative rounded-xl overflow-hidden bg-stone-950 border border-stone-800 aspect-[4/3] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {cameraActive && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 border-2 border-emerald-400/90 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                  </div>
                )}
                {!cameraActive && (
                  <div className="p-5 text-center space-y-2 text-stone-300">
                    <Camera className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
                    <p className="font-semibold text-xs">
                      {cameraError || 'Iniciando cámara para leer el código QR...'}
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
                {cameraActive && torchSupported && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    className={`absolute bottom-3 right-3 px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer ${
                      torchOn
                        ? 'bg-amber-400 text-stone-950'
                        : 'bg-stone-900/80 text-white border border-stone-700'
                    }`}
                  >
                    <Flashlight className="w-3.5 h-3.5" />
                    {torchOn ? 'Luz ON' : 'Linterna'}
                  </button>
                )}
              </div>

              <canvas ref={canvasRef} className="hidden" />

              {photoError && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-medium">
                  {photoError}
                </div>
              )}

              {/* Opciones alternativas iPhone / Escritorio */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="px-3 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100 font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <ImageUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>{isReadingPhoto ? 'Leyendo QR...' : 'Tomar / Subir Foto QR'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setShowManualInput((prev) => !prev)}
                  className="px-3 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Keyboard className="w-4 h-4 text-stone-600 dark:text-stone-400" />
                  <span>Pegar Texto o Código QR</span>
                </button>
              </div>

              {showManualInput && (
                <div className="p-3 bg-stone-50 dark:bg-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-700 space-y-2">
                  <label className="block font-bold text-stone-700 dark:text-stone-300">
                    Contenido del QR, enlace o N° Registro SAG:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualText}
                      onChange={(e) => setManualText(e.target.value)}
                      placeholder="Ej. Switch 62.5 WG SAG 1682 Lote L2409 o URL del envase"
                      className="flex-1 p-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-xs dark:text-stone-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleDecodedRaw(manualText)}
                      disabled={!manualText.trim()}
                      className="px-3 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                    >
                      Procesar
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Resultado del escaneo QR */
            <div className="space-y-3.5">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    Código QR Leído Correctamente
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setParsedResult(null);
                      void startCamera();
                    }}
                    className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    Escanear Otro
                  </button>
                </div>
                <div className="font-mono text-[10px] text-stone-600 dark:text-stone-300 bg-white/80 dark:bg-stone-900/70 p-2 rounded-lg border border-emerald-200/70 dark:border-emerald-800/60 break-all">
                  {parsedResult.rawText}
                </div>
              </div>

              {/* Campos extraídos */}
              <div className="grid grid-cols-2 gap-2 bg-stone-50 dark:bg-stone-800/60 p-3 rounded-xl border border-stone-200 dark:border-stone-800 text-[11px]">
                <div>
                  <span className="text-stone-400 block text-[10px] uppercase font-bold">Producto detectado:</span>
                  <strong className="text-stone-900 dark:text-stone-100">
                    {parsedResult.matchedInsumo?.nombreComercial || parsedResult.nombreComercial || 'Sin nombre en QR'}
                  </strong>
                </div>
                <div>
                  <span className="text-stone-400 block text-[10px] uppercase font-bold">Registro SAG:</span>
                  <strong className="font-mono text-stone-900 dark:text-stone-100">
                    {parsedResult.numeroRegistroSAG || parsedResult.matchedInsumo?.numeroRegistroSAG || 'No incluido'}
                  </strong>
                </div>
                <div>
                  <span className="text-stone-400 block text-[10px] uppercase font-bold">Lote:</span>
                  <strong className="font-mono text-stone-900 dark:text-stone-100">
                    {parsedResult.lote || parsedResult.matchedInsumo?.lote || 'No incluido'}
                  </strong>
                </div>
                <div>
                  <span className="text-stone-400 block text-[10px] uppercase font-bold">Vencimiento:</span>
                  <strong className="font-mono text-stone-900 dark:text-stone-100">
                    {parsedResult.fechaVencimiento || parsedResult.matchedInsumo?.fechaVencimiento || 'No incluido'}
                  </strong>
                </div>
              </div>

              {parsedResult.matchedInsumo ? (
                <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-stone-900 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Producto Encontrado en Bodega
                      </span>
                      <h4 className="font-black text-sm text-stone-900 dark:text-stone-100">
                        {parsedResult.matchedInsumo.nombreComercial}
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                        Stock actual: {parsedResult.matchedInsumo.stockActual} {parsedResult.matchedInsumo.unidad}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Cantidad que llega ({parsedResult.matchedInsumo.unidad}, admite 2, 3 o más decimales):
                    </label>
                    <NumericInput
                      min="0.0001"
                      value={replenishAmount}
                      onValueChange={setReplenishAmount}
                      placeholder="ej. 2,985"
                      className="w-full p-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono font-bold text-sm text-emerald-900 dark:text-emerald-200 tabular-nums"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onEditExistingFromQr(parsedResult.matchedInsumo!, parsedResult);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      Editar Ficha
                    </button>
                    <button
                      type="button"
                      disabled={replenishAmount === '' || Number(replenishAmount) <= 0}
                      onClick={() => {
                        onQuickReplenish(
                          parsedResult.matchedInsumo!,
                          Number(replenishAmount),
                          parsedResult
                        );
                        onClose();
                      }}
                      className="px-4 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Sumar al Stock
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-2.5">
                  <p className="text-stone-600 dark:text-stone-300">
                    Este código QR no coincide todavía con un envase registrado en tu bodega. Puedes crear el producto con estos datos pre-cargados y completar su ingrediente activo automáticamente.
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onCreateNewFromQr(parsedResult);
                        onClose();
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <PackagePlus className="w-4 h-4" />
                      Ingresar Producto con Datos del QR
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
