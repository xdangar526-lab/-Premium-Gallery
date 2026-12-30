import type { MediaItem } from '../types/gallery';

/**
 * Automatically categorize imported media using Android folder conventions,
 * MIME type, and filename patterns.
 */
export function detectMediaCategory(
  fileName: string,
  mimeType: string,
  relativePath = '',
  autoCategorize = true
): {
  type: MediaItem['type'];
  category: MediaItem['category'];
} {
  const lowerMime = (mimeType || '').toLowerCase();
  const lowerName = (fileName || '').toLowerCase();
  const lowerPath = (relativePath || '').toLowerCase();
  const combined = `${lowerPath}/${lowerName}`;

  const isGif = lowerMime === 'image/gif' || lowerName.endsWith('.gif');
  const isVideo =
    lowerMime.startsWith('video/') ||
    /\.(mp4|webm|mov|mkv|3gp|m4v|avi)$/i.test(lowerName);

  const type: MediaItem['type'] = isGif ? 'gif' : isVideo ? 'video' : 'photo';

  if (isGif) {
    return { type, category: 'gifs' };
  }

  if (!autoCategorize) {
    return { type, category: 'camera' };
  }

  if (
    combined.includes('whatsapp') ||
    /img-\d{8}-wa\d+/i.test(lowerName) ||
    /vid-\d{8}-wa\d+/i.test(lowerName) ||
    /ptt-\d{8}-wa\d+/i.test(lowerName)
  ) {
    return { type, category: 'whatsapp' };
  }

  if (
    combined.includes('screenshot') ||
    combined.includes('screen_shot') ||
    combined.includes('screenrecord') ||
    combined.includes('screen_record') ||
    /^ss[_-]/i.test(lowerName)
  ) {
    return { type, category: 'screenshots' };
  }

  if (
    combined.includes('download') ||
    lowerPath.startsWith('dl/') ||
    /^(download|save|export|image_\d+_copy)/i.test(lowerName)
  ) {
    return { type, category: 'downloads' };
  }

  if (
    combined.includes('dcim') ||
    combined.includes('camera') ||
    /^(img|pxl|dsc|mvimg|vid)[_-]?\d{6,}/i.test(lowerName)
  ) {
    return { type, category: 'camera' };
  }

  // Fallback for general web/browser downloads vs camera items
  if (lowerName.includes('enhanced') || lowerName.includes('hd')) {
    return { type, category: 'downloads' };
  }

  return { type, category: 'camera' };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatDate(epochMs: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toLocaleDateString();
  }
}

export function formatShortDate(epochMs: number): string {
  const now = new Date();
  const d = new Date(epochMs);
  const sameDay =
    now.getFullYear() === d.getFullYear() &&
    now.getMonth() === d.getMonth() &&
    now.getDate() === d.getDate();
  if (sameDay) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    yesterday.getFullYear() === d.getFullYear() &&
    yesterday.getMonth() === d.getMonth() &&
    yesterday.getDate() === d.getDate()
  ) {
    return 'Yesterday';
  }
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

export function uid(prefix = 'm'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Generates a lightweight WebP/JPEG thumbnail so large galleries stay fast
 * on low-end Android devices.
 */
export async function extractImageMetaAndThumb(
  blob: Blob,
  maxThumbSize = 420
): Promise<{ width: number; height: number; thumbnailBlob?: Blob }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';

    const cleanup = () => URL.revokeObjectURL(url);

    img.onload = () => {
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      if (blob.type === 'image/gif' || (width <= maxThumbSize && height <= maxThumbSize)) {
        cleanup();
        resolve({ width, height, thumbnailBlob: blob });
        return;
      }
      try {
        const scale = Math.min(maxThumbSize / Math.max(width, height), 1);
        const tw = Math.max(1, Math.round(width * scale));
        const th = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve({ width, height });
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(img, 0, 0, tw, th);
        canvas.toBlob(
          (thumb) => {
            cleanup();
            resolve({ width, height, thumbnailBlob: thumb || undefined });
          },
          'image/jpeg',
          0.78
        );
      } catch {
        cleanup();
        resolve({ width, height });
      }
    };

    img.onerror = () => {
      cleanup();
      resolve({ width: 0, height: 0 });
    };

    img.src = url;
  });
}

export async function extractVideoMetaAndThumb(
  blob: Blob,
  maxThumbSize = 420
): Promise<{ width: number; height: number; duration: number; thumbnailBlob?: Blob }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (res: { width: number; height: number; duration: number; thumbnailBlob?: Blob }) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      video.src = '';
      resolve(res);
    };

    const timer = window.setTimeout(() => {
      finish({ width: video.videoWidth || 0, height: video.videoHeight || 0, duration: video.duration || 0 });
    }, 4500);

    video.onloadedmetadata = () => {
      const targetTime = Math.min(0.8, (video.duration || 0) * 0.15);
      if (Number.isFinite(targetTime) && targetTime > 0) {
        video.currentTime = targetTime;
      } else {
        capture();
      }
    };

    const capture = () => {
      window.clearTimeout(timer);
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      if (width === 0 || height === 0) {
        finish({ width, height, duration });
        return;
      }
      try {
        const scale = Math.min(maxThumbSize / Math.max(width, height), 1);
        const tw = Math.max(1, Math.round(width * scale));
        const th = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ width, height, duration });
          return;
        }
        ctx.drawImage(video, 0, 0, tw, th);
        canvas.toBlob(
          (thumb) => {
            finish({ width, height, duration, thumbnailBlob: thumb || undefined });
          },
          'image/jpeg',
          0.76
        );
      } catch {
        finish({ width, height, duration });
      }
    };

    video.onseeked = capture;
    video.onerror = () => {
      window.clearTimeout(timer);
      finish({ width: 0, height: 0, duration: 0 });
    };

    video.src = url;
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function isLowQualityPhoto(width: number, height: number): boolean {
  if (!width || !height) return false;
  return Math.max(width, height) < 1280 || Math.min(width, height) < 720;
}

export function getCategoryLabel(id: string): string {
  const labels: Record<string, string> = {
    all: 'All Media',
    photos: 'Photos',
    videos: 'Videos',
    camera: 'Camera',
    downloads: 'Downloads',
    whatsapp: 'WhatsApp Media',
    screenshots: 'Screenshots',
    gifs: 'GIFs',
    favorites: 'Favorites',
    deleted: 'Recently Deleted',
    enhanced: 'AI Enhanced',
  };
  return labels[id] || id;
}

export function makeEnhancedFilename(originalName: string, scale: 2 | 4): string {
  const dot = originalName.lastIndexOf('.');
  const base = dot > 0 ? originalName.slice(0, dot) : originalName;
  return `${base}_HD_${scale}x.png`;
}
