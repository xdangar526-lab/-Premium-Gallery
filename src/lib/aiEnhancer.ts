import * as tf from '@tensorflow/tfjs';
import Upscaler from 'upscaler';

export interface EnhanceOptions {
  scale: 2 | 4;
  noiseReduction?: boolean;
  onStatus?: (status: 'loading-model' | 'enhancing') => void;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface EnhanceResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  backend: string;
  elapsedMs: number;
  inputWidth: number;
  inputHeight: number;
}

type UpscalerInstance = InstanceType<typeof Upscaler>;

const upscalerCache: Partial<Record<2 | 4, UpscalerInstance>> = {};

function createLocalModelDefinition(scale: 2 | 4) {
  return {
    path: `/models/esrgan-slim/x${scale}/model.json`,
    scale,
    modelType: 'layers' as const,
    inputRange: [0, 255] as [number, number],
    outputRange: [0, 255] as [number, number],
    meta: {
      C: 1,
      D: 2,
      G: 4,
      G0: 64,
      T: 10,
      architecture: 'rdn',
      patchSize: 128,
      size: 'slim',
      artifactReducing: false,
      sharpening: false,
      dataset: 'div2k',
    },
  };
}

export async function getActiveBackendName(): Promise<string> {
  try {
    await tf.ready();
    const b = tf.getBackend();
    if (b === 'webgl') return 'WebGL GPU';
    if (b === 'cpu') return 'CPU Fallback';
    return b || 'On-Device';
  } catch {
    return 'On-Device';
  }
}

async function getUpscaler(scale: 2 | 4): Promise<UpscalerInstance> {
  await tf.ready();
  // Prefer WebGL for fast Android mobile inference; fall back gracefully to CPU.
  if (tf.getBackend() !== 'webgl') {
    try {
      await tf.setBackend('webgl');
    } catch {
      await tf.setBackend('cpu');
    }
  }

  if (!upscalerCache[scale]) {
    upscalerCache[scale] = new Upscaler({
      model: createLocalModelDefinition(scale),
    });
  }
  return upscalerCache[scale]!;
}

/**
 * Light edge-preserving chroma/luma denoise pass before neural super-resolution
 * so JPEG block artifacts aren't amplified by ESRGAN.
 */
function applyGentleDenoise(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const src = imageData.data;
  const out = new Uint8ClampedArray(src);
  const threshold = 22;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];

      let sr = cr * 2;
      let sg = cg * 2;
      let sb = cb * 2;
      let wSum = 2;

      const neighbors = [
        idx - 4,
        idx + 4,
        idx - width * 4,
        idx + width * 4,
      ];

      for (let i = 0; i < neighbors.length; i++) {
        const n = neighbors[i];
        const dr = Math.abs(src[n] - cr);
        const dg = Math.abs(src[n + 1] - cg);
        const db = Math.abs(src[n + 2] - cb);
        const diff = (dr + dg + db) / 3;
        if (diff < threshold) {
          const w = 1 - diff / threshold;
          sr += src[n] * w;
          sg += src[n + 1] * w;
          sb += src[n + 2] * w;
          wSum += w;
        }
      }

      out[idx] = Math.round(sr / wSum);
      out[idx + 1] = Math.round(sg / wSum);
      out[idx + 2] = Math.round(sb / wSum);
    }
  }

  imageData.data.set(out);
  ctx.putImageData(imageData, 0, 0);
}

async function prepareInputCanvas(
  blob: Blob,
  scale: 2 | 4,
  noiseReduction: boolean
): Promise<{ canvas: HTMLCanvasElement; inputWidth: number; inputHeight: number; origWidth: number; origHeight: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file'));
      el.src = url;
    });

    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;
    // Cap input tensor dimensions for Android memory safety while delivering crisp HD / Ultra-HD output.
    const maxInputDim = scale === 4 ? 384 : 640;
    const ratio = Math.min(1, maxInputDim / Math.max(origWidth, origHeight));
    const inputWidth = Math.max(16, Math.round(origWidth * ratio));
    const inputHeight = Math.max(16, Math.round(origHeight * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = inputWidth;
    canvas.height = inputHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: noiseReduction });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, inputWidth, inputHeight);

    if (noiseReduction) {
      applyGentleDenoise(ctx, inputWidth, inputHeight);
    }

    return { canvas, inputWidth, inputHeight, origWidth, origHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function enhancePhotoWithESRGAN(
  sourceBlob: Blob,
  options: EnhanceOptions
): Promise<EnhanceResult> {
  const start = performance.now();
  const { scale, noiseReduction = true, onStatus, onProgress, signal } = options;

  if (signal?.aborted) {
    throw new DOMException('Enhancement cancelled', 'AbortError');
  }

  onStatus?.('loading-model');
  onProgress?.(4);

  const upscaler = await getUpscaler(scale);

  if (signal?.aborted) {
    throw new DOMException('Enhancement cancelled', 'AbortError');
  }

  const { canvas, inputWidth, inputHeight } = await prepareInputCanvas(
    sourceBlob,
    scale,
    noiseReduction
  );

  onStatus?.('enhancing');
  onProgress?.(8);

  const outputDataUrl = await upscaler.upscale(canvas, {
    output: 'base64',
    patchSize: 64,
    padding: 4,
    awaitNextFrame: true,
    progress: (rate: number) => {
      if (signal?.aborted) {
        upscaler.abort();
        return;
      }
      const mapped = Math.min(99, Math.max(8, Math.round(8 + rate * 90)));
      onProgress?.(mapped);
    },
  });

  if (signal?.aborted) {
    throw new DOMException('Enhancement cancelled', 'AbortError');
  }

  const res = await fetch(outputDataUrl);
  const blob = await res.blob();
  const backend = await getActiveBackendName();

  // Measure actual enhanced output resolution
  const outImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to measure enhanced image'));
    el.src = outputDataUrl;
  });

  onProgress?.(100);

  return {
    dataUrl: outputDataUrl,
    blob,
    width: outImg.naturalWidth || inputWidth * scale,
    height: outImg.naturalHeight || inputHeight * scale,
    backend,
    elapsedMs: Math.round(performance.now() - start),
    inputWidth,
    inputHeight,
  };
}

export function disposeUpscalers(): void {
  Object.values(upscalerCache).forEach((u) => {
    try {
      u?.dispose();
    } catch {
      // ignore disposal errors
    }
  });
  delete upscalerCache[2];
  delete upscalerCache[4];
}
