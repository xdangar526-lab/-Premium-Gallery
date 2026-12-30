import { DEFAULT_ADMIN_CONFIG, type AdminConfig, type AdminCredentials } from '../types/admin';

const CONFIG_KEY = 'gallery_admin_config_v1';
const CREDS_KEY = 'gallery_admin_creds_v1';

export function loadAdminConfig(): AdminConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_ADMIN_CONFIG;
    return { ...DEFAULT_ADMIN_CONFIG, ...(JSON.parse(raw) as Partial<AdminConfig>) };
  } catch {
    return DEFAULT_ADMIN_CONFIG;
  }
}

export function saveAdminConfig(config: AdminConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function loadAdminCredentials(): AdminCredentials | null {
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminCredentials>;
    if (!parsed.username || !parsed.passwordHash) return null;
    return {
      username: parsed.username,
      passwordHash: parsed.passwordHash,
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

export async function hashPassword(plain: string): Promise<string> {
  const data = new TextEncoder().encode(`gallery_admin_salt_v1:${plain}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function saveAdminCredentials(username: string, password: string): Promise<AdminCredentials> {
  const creds: AdminCredentials = {
    username: username.trim(),
    passwordHash: await hashPassword(password),
    updatedAt: Date.now(),
  };
  localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
  return creds;
}

export async function verifyAdminCredentials(username: string, password: string): Promise<boolean> {
  const stored = loadAdminCredentials();
  if (!stored) return false;
  const candidateHash = await hashPassword(password);
  return (
    stored.username.toLowerCase() === username.trim().toLowerCase() &&
    stored.passwordHash === candidateHash
  );
}
