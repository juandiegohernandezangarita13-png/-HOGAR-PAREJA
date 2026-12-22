import { Capacitor, registerPlugin } from '@capacitor/core';
import { createWorker } from 'tesseract.js';

/**
 * Abstracción opcional para Google ML Kit Text Recognition en entorno nativo Capacitor (Android/iOS).
 * Si el plugin nativo no está instalado o corre en PWA/Web, hace fallback automático
 * al Web Worker dedicado de Tesseract.js.
 */
const NativeMlKitTextRecognition = registerPlugin('MlKitTextRecognition');

let sharedWorkerPromise = null;

/**
 * Reconstruye líneas de texto agrupando palabras de Tesseract por coordenadas verticales (bbox Y)
 * y ordenándolas de izquierda a derecha (x0).
 * Resuelve el problema de tickets arrugados o anchos donde el nombre (izquierda) y el precio (derecha)
 * tienen un ligero desfase en el eje Y.
 *
 * @param {any} data - Objeto `data` devuelto por `worker.recognize()`
 * @returns {string[]}
 */
export function reconstructLinesFromTesseractData(data) {
  const words = [];

  if (Array.isArray(data?.words) && data.words.length > 0) {
    for (const w of data.words) {
      if (w?.text && w?.bbox) words.push(w);
    }
  } else if (Array.isArray(data?.blocks)) {
    for (const block of data.blocks) {
      for (const para of block?.paragraphs || []) {
        for (const line of para?.lines || []) {
          for (const w of line?.words || []) {
            if (w?.text && w?.bbox) words.push(w);
          }
        }
      }
    }
  }

  if (words.length === 0) {
    return String(data?.text || '')
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line.length > 1);
  }

  const enriched = words
    .map((w) => {
      const text = String(w.text || '').trim();
      const { x0 = 0, y0 = 0, x1 = 0, y1 = 0 } = w.bbox || {};
      const height = Math.max(8, y1 - y0);
      const yCenter = (y0 + y1) / 2;
      return { text, x0, x1, yCenter, height };
    })
    .filter((w) => w.text.length > 0);

  enriched.sort((a, b) => a.yCenter - b.yCenter || a.x0 - b.x0);

  const rows = [];
  for (const word of enriched) {
    let bestRow = null;
    let bestDist = Infinity;

    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 6); i--) {
      const row = rows[i];
      const tolerance = Math.max(8, Math.min(row.avgH, word.height) * 0.75);
      const dist = Math.abs(word.yCenter - row.avgY);
      if (dist <= tolerance && dist < bestDist) {
        bestDist = dist;
        bestRow = row;
      }
    }

    if (bestRow) {
      bestRow.words.push(word);
      const n = bestRow.words.length;
      bestRow.avgY = (bestRow.avgY * (n - 1) + word.yCenter) / n;
      bestRow.avgH = (bestRow.avgH * (n - 1) + word.height) / n;
    } else {
      rows.push({
        avgY: word.yCenter,
        avgH: word.height,
        words: [word],
      });
    }
  }

  rows.sort((a, b) => a.avgY - b.avgY);

  return rows
    .map((row) => {
      row.words.sort((a, b) => a.x0 - b.x0);
      return row.words
        .map((w) => w.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    })
    .filter((line) => line.length > 1);
}

/**
 * Preprocesa la imagen del ticket en memoria usando HTML5 Canvas:
 * 1. Auto-rota 90° si el ticket fue fotografiado en horizontal (landscape).
 * 2. Escala preservando proporciones hasta MAX_WIDTH = 2200px para nitidez en fuentes térmicas.
 * 3. Aplica normalización adaptativa local en O(1) por píxel mediante tabla integral
 *    (elimina sombras desiguales sin destruir antialiasing para Tesseract LSTM).
 * 4. Devuelve directamente el HTMLCanvasElement para evitar re-compresión JPEG antes del OCR.
 *
 * @param {File | Blob | string} imageSource
 * @returns {Promise<{ canvas: HTMLCanvasElement, dataUrl: string, width: number, height: number, preprocessTimeMs: number }>}
 */
export async function preprocessReceiptImage(imageSource) {
  const startTime = performance.now();
  const img = await loadImageElement(imageSource);

  const rawW = img.naturalWidth || img.width;
  const rawH = img.naturalHeight || img.height;
  const needsRotate90 = rawW > rawH * 1.25;

  const orientedW = needsRotate90 ? rawH : rawW;
  const orientedH = needsRotate90 ? rawW : rawH;

  const MAX_WIDTH = 2200;
  let targetWidth = orientedW;
  let targetHeight = orientedH;

  if (targetWidth > MAX_WIDTH) {
    const scale = MAX_WIDTH / targetWidth;
    targetWidth = MAX_WIDTH;
    targetHeight = Math.round(targetHeight * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto 2D del Canvas para preprocesar el ticket.');
  }

  if (needsRotate90) {
    ctx.save();
    ctx.translate(targetWidth / 2, targetHeight / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, -targetHeight / 2, -targetWidth / 2, targetHeight, targetWidth);
    ctx.restore();
  } else {
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  }

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = imageData.data;
  const pixelCount = targetWidth * targetHeight;

  // Paso 1: Escala de grises + Tabla Integral (Summed-Area Table) para media local O(1)
  const gray = new Uint8Array(pixelCount);
  const integral = new Uint32Array((targetWidth + 1) * (targetHeight + 1));
  const stride = targetWidth + 1;

  for (let y = 0; y < targetHeight; y++) {
    let rowSum = 0;
    const rowOffset = y * targetWidth;
    const intRow = (y + 1) * stride;
    const intPrevRow = y * stride;

    for (let x = 0; x < targetWidth; x++) {
      const idx = (rowOffset + x) * 4;
      const lum = (77 * data[idx] + 150 * data[idx + 1] + 29 * data[idx + 2]) >> 8;
      gray[rowOffset + x] = lum;
      rowSum += lum;
      integral[intRow + x + 1] = integral[intPrevRow + x + 1] + rowSum;
    }
  }

  // Paso 2: Contraste adaptativo local suave + ligero realce de nitidez (preserva tinta matricial tenue)
  const radius = Math.max(18, Math.round(targetWidth * 0.02));
  for (let y = 0; y < targetHeight; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(targetHeight - 1, y + radius);
    const rowOffset = y * targetWidth;

    for (let x = 0; x < targetWidth; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(targetWidth - 1, x + radius);

      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];

      const localMean = sum / area;
      const lum = gray[rowOffset + x];

      // Ligero unsharp mask 4-vecinos sobre bordes de tinta
      let sharpLum = lum;
      if (x > 0 && x < targetWidth - 1 && y > 0 && y < targetHeight - 1) {
        const neighbors =
          (gray[rowOffset + x - 1] +
            gray[rowOffset + x + 1] +
            gray[rowOffset - targetWidth + x] +
            gray[rowOffset + targetWidth + x]) *
          0.25;
        sharpLum = lum + (lum - neighbors) * 0.45;
      }

      // Realce adaptativo continuo sin corte duro: preserva tinta tenue grisácea (Biedronka)
      const delta = localMean - sharpLum;
      let outVal;
      if (delta <= 0.5) {
        outVal = Math.min(255, Math.round(238 + (Math.max(0, sharpLum) / 255) * 17));
      } else {
        const inkStrength = Math.min(1, delta / Math.max(22, localMean * 0.34));
        outVal = Math.max(0, Math.round(244 * Math.pow(1 - inkStrength, 1.45)));
      }

      const idx = (rowOffset + x) * 4;
      data[idx] = outVal;
      data[idx + 1] = outVal;
      data[idx + 2] = outVal;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Preview visual ligero para el usuario (Tesseract recibe directamente el canvas sin pérdida)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const preprocessTimeMs = Math.round(performance.now() - startTime);

  return {
    canvas,
    dataUrl,
    width: targetWidth,
    height: targetHeight,
    preprocessTimeMs,
  };
}

function loadImageElement(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let objectUrl = null;

    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo cargar la imagen del ticket para OCR: ' + String(err)));
    };

    if (typeof source === 'string') {
      img.src = source;
    } else {
      objectUrl = URL.createObjectURL(source);
      img.src = objectUrl;
    }
  });
}

async function getOrCreateTesseractWorker(onProgress) {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = (async () => {
      const worker = await createWorker('pol', 1, {
        logger: (m) => {
          if (onProgress && typeof m.progress === 'number') {
            onProgress({
              progress: Math.round(m.progress * 100),
              status: m.status || 'Procesando OCR en el dispositivo...',
            });
          }
        },
      });

      await worker.setParameters({
        tessedit_pageseg_mode: '6',
        preserve_interword_spaces: '1',
      });

      return worker;
    })().catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

export async function extractReceiptTextOnDevice(imageSource, options = {}) {
  const totalStart = performance.now();
  const { onProgress } = options;

  if (onProgress) {
    onProgress({
      step: 'Preprocesando imagen (contraste adaptativo local)...',
      progress: 10,
    });
  }

  const preprocessed = await preprocessReceiptImage(imageSource);

  if (Capacitor.isNativePlatform()) {
    try {
      if (onProgress) {
        onProgress({
          step: 'Ejecutando Google ML Kit Text Recognition en el dispositivo...',
          progress: 40,
        });
      }
      const base64Image = preprocessed.dataUrl.split(',')[1];
      const nativeResult = await NativeMlKitTextRecognition.recognizeText({
        base64Image,
        language: 'latin',
      });

      if (nativeResult && typeof nativeResult.text === 'string' && nativeResult.text.trim()) {
        const lines = nativeResult.text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        return {
          rawText: nativeResult.text,
          lines,
          confidence: 95,
          engine: 'mlkit-native',
          preprocessedDataUrl: preprocessed.dataUrl,
          preprocessTimeMs: preprocessed.preprocessTimeMs,
          totalTimeMs: Math.round(performance.now() - totalStart),
        };
      }
    } catch {
      // Fallback transparente al Web Worker dedicado de Tesseract.js
    }
  }

  if (onProgress) {
    onProgress({
      step: 'Iniciando motor OCR polaco (Tesseract Web Worker)...',
      progress: 25,
    });
  }

  const worker = await getOrCreateTesseractWorker(({ progress, status }) => {
    if (onProgress) {
      const mappedProgress = 25 + Math.round(progress * 0.7);
      onProgress({
        step:
          status === 'recognizing text'
            ? `Extrayendo líneas del ticket (${progress}%)...`
            : `Preparando OCR local (${status})...`,
        progress: Math.min(95, mappedProgress),
      });
    }
  });

  // Pasar HTMLCanvasElement directamente si soporta toBlob, o fallback a dataUrl
  let recognizeInput = preprocessed.canvas;
  if (typeof preprocessed.canvas?.toBlob !== 'function') {
    recognizeInput = preprocessed.dataUrl;
  }
  const { data } = await worker.recognize(recognizeInput);

  const rawText = data?.text || '';
  const lines = reconstructLinesFromTesseractData(data);

  if (onProgress) {
    onProgress({
      step: 'Texto extraído correctamente.',
      progress: 100,
    });
  }

  return {
    rawText,
    lines,
    confidence: Math.round(data?.confidence || 0),
    engine: 'tesseract-worker',
    preprocessedDataUrl: preprocessed.dataUrl,
    preprocessTimeMs: preprocessed.preprocessTimeMs,
    totalTimeMs: Math.round(performance.now() - totalStart),
  };
}
