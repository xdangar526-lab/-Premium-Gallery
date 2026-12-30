const DEVICE_ID_KEY = 'gallery_device_id_v1';
const DEVICE_NAME_KEY = 'gallery_device_name_v1';

export function detectDefaultDeviceInfo(): { name: string; platform: string } {
  if (typeof navigator === 'undefined') {
    return { name: 'My Device', platform: 'Web' };
  }
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) {
    const match = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
    const model = match?.[1]?.replace(/Build\/.*/i, '').trim();
    return {
      name: model && model.length <= 36 ? model : 'Android Phone',
      platform: 'Android',
    };
  }
  if (/iPhone/i.test(ua)) return { name: 'iPhone', platform: 'iOS' };
  if (/iPad/i.test(ua)) return { name: 'iPad', platform: 'iOS' };
  if (/Windows/i.test(ua)) return { name: 'Windows PC', platform: 'Windows' };
  if (/Macintosh|Mac OS X/i.test(ua)) return { name: 'Mac', platform: 'macOS' };
  if (/Linux/i.test(ua)) return { name: 'Linux PC', platform: 'Linux' };
  return { name: 'Web Device', platform: 'Web' };
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) return existing;
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : Math.random().toString(36).slice(2, 18);
    const id = `dev_${rand}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return 'dev_local_session';
  }
}

export function getDeviceName(): string {
  try {
    const saved = localStorage.getItem(DEVICE_NAME_KEY);
    if (saved && saved.trim().length > 0) return saved.trim().slice(0, 60);
  } catch {
    // ignore storage errors
  }
  return detectDefaultDeviceInfo().name;
}

export function saveDeviceName(name: string): string {
  const clean = name.trim().slice(0, 60) || detectDefaultDeviceInfo().name;
  try {
    localStorage.setItem(DEVICE_NAME_KEY, clean);
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function getDevicePlatform(): string {
  return detectDefaultDeviceInfo().platform;
}
