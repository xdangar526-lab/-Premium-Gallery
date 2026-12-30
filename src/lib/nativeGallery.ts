export interface NativeMediaEntry {
  id: string;
  uri: string;
  path: string;
  name: string;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  duration?: number;
  createdAt: number;
  bucket: string;
  isVideo: boolean;
}

interface NativeGalleryPluginInterface {
  checkMediaPermissions(): Promise<{ granted: boolean }>;
  requestMediaPermissions(): Promise<{ granted: boolean }>;
  getAllMedia(): Promise<{ items: NativeMediaEntry[] }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  convertFileSrc?: (filePath: string) => string;
  Plugins?: {
    NativeGallery?: NativeGalleryPluginInterface;
  };
}

function getCapacitor(): CapacitorGlobal | undefined {
  return (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor;
}

export function isNativeAndroidGallery(): boolean {
  const cap = getCapacitor();
  return Boolean(cap?.isNativePlatform?.() && cap.Plugins?.NativeGallery);
}

export function convertNativeMediaUrl(entry: NativeMediaEntry): string {
  const cap = getCapacitor();
  const target = entry.path || entry.uri;
  if (cap?.convertFileSrc && target) {
    return cap.convertFileSrc(target);
  }
  return entry.uri;
}

export async function checkNativeMediaPermission(): Promise<boolean> {
  const plugin = getCapacitor()?.Plugins?.NativeGallery;
  if (!plugin) return false;
  try {
    const res = await plugin.checkMediaPermissions();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function requestNativeMediaPermission(): Promise<boolean> {
  const plugin = getCapacitor()?.Plugins?.NativeGallery;
  if (!plugin) return false;
  try {
    const res = await plugin.requestMediaPermissions();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function loadNativeDeviceMedia(): Promise<NativeMediaEntry[]> {
  const plugin = getCapacitor()?.Plugins?.NativeGallery;
  if (!plugin) return [];
  const res = await plugin.getAllMedia();
  return Array.isArray(res.items) ? res.items : [];
}
