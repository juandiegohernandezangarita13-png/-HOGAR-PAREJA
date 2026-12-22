import React, { useState, useRef } from 'react';
import {
  Camera,
  Upload,
  CheckCircle,
  Loader2,
  Cpu,
  ShieldCheck,
  AlertTriangle,
  Eye,
  ScanLine,
  X,
} from 'lucide-react';
import { ScannedReceiptResult } from '../types';
import { ReceiptReviewModal } from './ReceiptReviewModal';
import { takeNativeReceiptPhoto, isNativePlatform } from '../services/nativePlugins';
import { extractReceiptTextOnDevice } from '../services/ocr-service';
import { parsePolishReceipt, mapPolishTicketToScannedResult } from '../services/ticket-parser';
import { useApp } from '../context/AppContext';

export const ReceiptScanner: React.FC = () => {
  const { t, language } = useApp();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [preprocessedUrl, setPreprocessedUrl] = useState<string | null>(null);
  const [showPreprocessed, setShowPreprocessed] = useState(false);
  const [preprocessTimeMs, setPreprocessTimeMs] = useState<number | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressStatus, setProgressStatus] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [scannedResult, setScannedResult] = useState<ScannedReceiptResult | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleCaptureCamera = async () => {
    setErrorMessage(null);
    if (isNativePlatform) {
      const result = await takeNativeReceiptPhoto();
      if (result) {
        if (result.file) setSelectedFile(result.file);
        setPreviewUrl(result.previewUrl);
        setPreprocessedUrl(null);
        setScannedResult(null);
        return;
      }
    }
    cameraInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setPreprocessedUrl(null);
      setScannedResult(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setPreprocessedUrl(null);
      setScannedResult(null);
    }
  };

  const runOnDeviceOcrPipeline = async () => {
    const sourceToProcess = selectedFile || previewUrl;
    if (!sourceToProcess) return;

    setIsProcessing(true);
    setErrorMessage(null);
    setProgressPercent(5);
    setProgressStatus(t.ocrStep1);

    try {
      const ocrResult = await extractReceiptTextOnDevice(sourceToProcess, {
        onProgress: ({ step, progress }) => {
          setProgressStatus(step);
          setProgressPercent(progress);
        },
      });

      setPreprocessedUrl(ocrResult.preprocessedDataUrl);
      setPreprocessTimeMs(ocrResult.preprocessTimeMs);

      setProgressStatus(t.ocrStep3);
      setProgressPercent(96);

      const parsedTicket = await parsePolishReceipt(ocrResult.lines);
      const result = mapPolishTicketToScannedResult(
        parsedTicket,
        ocrResult.rawText,
        ocrResult.totalTimeMs,
        language
      );

      setScannedResult(result);
      setProgressPercent(100);
      setShowReviewModal(true);
    } catch (err: any) {
      console.error('Error en pipeline OCR On-Device:', err);
      const detail =
        err?.message ||
        (typeof err === 'string' ? err : err?.type ? `Event(${err.type})` : '');
      setErrorMessage(
        detail
          ? `No se pudo procesar el ticket (${detail}).`
          : 'No se pudo procesar la imagen del ticket. Intenta tomar una foto más nítida con buena iluminación.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabecera limpia y técnica */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-subtle border border-hairline text-[11px] font-medium text-muted">
            <Cpu className="w-3 h-3 text-accent" strokeWidth={1.75} />
            <span>{t.scannerHeaderBadgeOcr}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent-soft border border-accent-border text-[11px] font-medium text-accent">
            <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
            <span>{t.scannerHeaderBadgePoland}</span>
          </span>
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-ink">
          {t.scannerTitle}
        </h1>
        <p className="text-xs text-muted leading-relaxed">{t.scannerSubtitle}</p>
      </div>

      {/* Mensaje de Error */}
      {errorMessage && (
        <div className="bg-danger-soft border border-danger-border rounded-row px-3.5 py-3 flex items-start gap-2.5 text-danger text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="min-w-0">
            <strong className="font-semibold block">{t.ocrErrorTitle}</strong>
            <span className="text-ink/80">{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Zona de Captura de Cámara y Galería */}
      <div className="bg-surface rounded-sheet p-4 sm:p-6 border border-hairline text-center relative">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        {previewUrl ? (
          <div className="space-y-4 max-w-md mx-auto">
            <div className="relative rounded-row overflow-hidden border border-hairline max-h-80 bg-ink flex items-center justify-center">
              <img
                src={showPreprocessed && preprocessedUrl ? preprocessedUrl : previewUrl}
                alt="Ticket seleccionado"
                className="max-h-80 object-contain"
              />
              <div className="absolute top-2 right-2 flex items-center gap-1.5">
                {preprocessedUrl && (
                  <button
                    type="button"
                    onClick={() => setShowPreprocessed(!showPreprocessed)}
                    className="min-h-[36px] bg-surface/90 hover:bg-surface text-ink text-xs font-medium px-2.5 py-1 rounded-row border border-hairline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
                    <span>{showPreprocessed ? t.seeOriginalBtn : t.seeBinarizedBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setPreviewUrl(null);
                    setPreprocessedUrl(null);
                    setScannedResult(null);
                  }}
                  className="min-w-[36px] min-h-[36px] bg-surface/90 hover:bg-surface text-ink text-xs font-medium px-2.5 py-1 rounded-row border border-hairline inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t.changePhotoBtn}</span>
                </button>
              </div>
            </div>

            {preprocessTimeMs !== null && (
              <p className="text-[11px] text-accent font-medium tabular-nums">
                {t.binarizedSuccessHint} {preprocessTimeMs} ms
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2 justify-center">
              <button
                type="button"
                onClick={runOnDeviceOcrPipeline}
                disabled={isProcessing}
                className="min-h-[44px] flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-row text-sm active:scale-[0.98] transition-colors duration-150 cursor-pointer"
              >
                <ScanLine className="w-4 h-4" strokeWidth={1.75} />
                <span>{t.scanPolishReceiptBtn}</span>
              </button>

              {scannedResult && (
                <button
                  type="button"
                  onClick={() => setShowReviewModal(true)}
                  className="min-h-[44px] flex items-center justify-center gap-2 bg-paper hover:bg-subtle text-ink border border-hairline font-medium px-4 py-2.5 rounded-row text-sm transition-colors duration-150 cursor-pointer tabular-nums"
                >
                  <span>
                    {t.reopenVerificationBtn} ({scannedResult.items.length})
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="space-y-4 py-6 border border-dashed border-hairline rounded-row bg-paper/60 px-4"
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-accent-soft border border-accent-border flex items-center justify-center text-accent">
              <Camera className="w-6 h-6" strokeWidth={1.75} />
            </div>

            <div>
              <h3 className="font-semibold text-sm text-ink">{t.scannerDropOrChoose}</h3>
              <p className="text-xs text-muted mt-1 max-w-sm mx-auto leading-relaxed">
                {t.scannerFormatHint}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCaptureCamera}
                className="min-h-[44px] inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-white font-semibold px-5 py-2.5 rounded-row text-sm active:scale-[0.98] transition-colors duration-150 cursor-pointer"
              >
                <Camera className="w-4 h-4" strokeWidth={1.75} />
                <span>{t.takePhotoCameraBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-2 bg-surface hover:bg-subtle text-ink font-medium px-5 py-2.5 rounded-row text-sm border border-hairline active:scale-[0.98] transition-colors duration-150 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-muted" strokeWidth={1.75} />
                <span>{t.chooseGalleryBtn}</span>
              </button>
            </div>
          </div>
        )}

        {/* Estado visual de procesamiento local limpio */}
        {isProcessing && (
          <div className="mt-4 pt-4 border-t border-hairline space-y-3 text-left max-w-md mx-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0" strokeWidth={2} />
                <span className="text-xs font-semibold text-ink truncate">
                  {t.ocrProcessingTitle}
                </span>
              </div>
              <span className="text-xs font-semibold text-accent tabular-nums">
                {Math.round(progressPercent)}%
              </span>
            </div>

            <div className="w-full bg-subtle h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-accent h-full transition-all duration-200 ease-out"
                style={{ width: `${Math.max(8, progressPercent)}%` }}
              />
            </div>

            <p className="text-[11px] text-muted truncate">{progressStatus}</p>

            <div className="space-y-1 text-[11px] text-muted">
              <div className="flex items-center gap-2">
                <CheckCircle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    progressPercent >= 15 ? 'text-accent' : 'text-muted/40'
                  }`}
                  strokeWidth={1.75}
                />
                <span>{t.ocrStep1}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    progressPercent >= 50 ? 'text-accent' : 'text-muted/40'
                  }`}
                  strokeWidth={1.75}
                />
                <span>{t.ocrStep2}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    progressPercent >= 95 ? 'text-accent' : 'text-muted/40'
                  }`}
                  strokeWidth={1.75}
                />
                <span>{t.ocrStep3}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal de Verificación Rápida */}
      {showReviewModal && scannedResult && (
        <ReceiptReviewModal
          receiptData={scannedResult}
          onClose={() => setShowReviewModal(false)}
        />
      )}
    </div>
  );
};
