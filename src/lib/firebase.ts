import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_EMAIL,
  DEFAULT_ADMIN_CONFIG,
  type AdminConfig,
  type CloudMediaRecord,
  type DeviceRecord,
} from '../types/admin';
import type { MediaItemMeta } from '../types/gallery';
import { getMediaById } from './db';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function isAuthorizedAdminUser(user: User | null): boolean {
  if (!user) return false;
  return (
    Boolean(user.emailVerified) &&
    (user.email || '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function signInAdminWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  const user = cred.user;
  if (!isAuthorizedAdminUser(user)) {
    await signOut(auth);
    throw new Error(`UNAUTHORIZED_ADMIN:${user.email || 'unknown'}`);
  }
  return user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

const ADMIN_CONFIG_DOC_PATH = 'adminConfig/gallery';

function clampString(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLen);
}

function toSafeId(raw: string, maxLen = 128): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'item').slice(0, maxLen);
}

function timestampToMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export async function loadAdminConfigFromCloud(): Promise<AdminConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'gallery'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      tagline: clampString(d.tagline, DEFAULT_ADMIN_CONFIG.tagline, 80),
      showHdBanner: typeof d.showHdBanner === 'boolean' ? d.showHdBanner : DEFAULT_ADMIN_CONFIG.showHdBanner,
      hdBannerTitle: clampString(d.hdBannerTitle, DEFAULT_ADMIN_CONFIG.hdBannerTitle, 60),
      hdBannerSubtitle: clampString(d.hdBannerSubtitle, DEFAULT_ADMIN_CONFIG.hdBannerSubtitle, 140),
      hdBorderAnimation:
        typeof d.hdBorderAnimation === 'boolean'
          ? d.hdBorderAnimation
          : DEFAULT_ADMIN_CONFIG.hdBorderAnimation,
      enhancerEnabled:
        typeof d.enhancerEnabled === 'boolean'
          ? d.enhancerEnabled
          : DEFAULT_ADMIN_CONFIG.enhancerEnabled,
      maintenanceMode:
        typeof d.maintenanceMode === 'boolean'
          ? d.maintenanceMode
          : DEFAULT_ADMIN_CONFIG.maintenanceMode,
      maintenanceMessage: clampString(
        d.maintenanceMessage,
        DEFAULT_ADMIN_CONFIG.maintenanceMessage,
        200
      ),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ADMIN_CONFIG_DOC_PATH);
  }
}

export async function saveAdminConfigToCloud(config: AdminConfig): Promise<void> {
  const user = auth.currentUser;
  if (!isAuthorizedAdminUser(user) || !user) return;
  try {
    await setDoc(doc(db, 'adminConfig', 'gallery'), {
      tagline: config.tagline.slice(0, 80),
      showHdBanner: Boolean(config.showHdBanner),
      hdBannerTitle: config.hdBannerTitle.slice(0, 60),
      hdBannerSubtitle: config.hdBannerSubtitle.slice(0, 140),
      hdBorderAnimation: Boolean(config.hdBorderAnimation),
      enhancerEnabled: Boolean(config.enhancerEnabled),
      maintenanceMode: Boolean(config.maintenanceMode),
      maintenanceMessage: config.maintenanceMessage.slice(0, 200),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ADMIN_CONFIG_DOC_PATH);
  }
}

// ---------- Multi-device personal sync (strictly owner-only) ----------

export interface DeviceSyncResult {
  syncedCount: number;
  uploadedFiles: number;
  storageBlocked: boolean;
}

export async function registerOrUpdateDevice(params: {
  deviceId: string;
  name: string;
  platform: string;
  itemCount: number;
  totalBytes: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!isAuthorizedAdminUser(user) || !user) return;

  const safeDeviceId = toSafeId(params.deviceId, 64);
  const path = `devices/${safeDeviceId}`;
  try {
    await setDoc(doc(db, 'devices', safeDeviceId), {
      deviceId: safeDeviceId,
      name: (params.name.trim() || 'My Device').slice(0, 60),
      platform: (params.platform.trim() || 'Web').slice(0, 32),
      itemCount: Math.max(0, Math.floor(params.itemCount)),
      totalBytes: Math.max(0, Math.floor(params.totalBytes)),
      ownerUid: user.uid,
      lastActiveAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCurrentDeviceToCloud(params: {
  deviceId: string;
  name: string;
  platform: string;
  media: MediaItemMeta[];
  onProgress?: (current: number, total: number) => void;
}): Promise<DeviceSyncResult> {
  const user = auth.currentUser;
  if (!isAuthorizedAdminUser(user) || !user) {
    throw new Error('Admin login required');
  }

  const safeDeviceId = toSafeId(params.deviceId, 64);
  const activeMedia = params.media.slice(0, 200);
  const totalBytes = activeMedia.reduce((sum, m) => sum + Math.max(0, m.size || 0), 0);

  await registerOrUpdateDevice({
    deviceId: safeDeviceId,
    name: params.name,
    platform: params.platform,
    itemCount: activeMedia.length,
    totalBytes,
  });

  // Load existing cloud media docs so we avoid re-uploading files already in Storage
  const existingMap = new Map<string, { downloadUrl?: string; storagePath?: string }>();
  const mediaColPath = `devices/${safeDeviceId}/media`;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'devices', safeDeviceId, 'media'),
        where('ownerUid', '==', user.uid),
        limit(200)
      )
    );
    existingSnap.forEach((docSnap) => {
      const d = docSnap.data();
      existingMap.set(docSnap.id, {
        downloadUrl: typeof d.downloadUrl === 'string' ? d.downloadUrl : undefined,
        storagePath: typeof d.storagePath === 'string' ? d.storagePath : undefined,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, mediaColPath);
  }

  let uploadedFiles = 0;
  let storageBlocked = false;

  for (let i = 0; i < activeMedia.length; i++) {
    const item = activeMedia[i];
    const safeMediaId = toSafeId(item.id, 128);
    const prev = existingMap.get(safeMediaId);
    let downloadUrl = prev?.downloadUrl;
    let storagePath = prev?.storagePath;

    // Upload actual file blob once to Firebase Storage (only if not yet uploaded and Storage is available)
    if (!downloadUrl && !storageBlocked) {
      try {
        let blob: Blob | null = null;
        if (item.nativeUrl) {
          const res = await fetch(item.nativeUrl);
          if (res.ok) blob = await res.blob();
        } else {
          const rec = await getMediaById(item.id);
          blob = rec?.thumbnailBlob || rec?.blob || null;
        }

        if (blob) {
          // Upload full blob if <= 15MB, otherwise skip huge video files in quick sync
          if (blob.size <= 15 * 1024 * 1024) {
            const path = `owners/${user.uid}/devices/${safeDeviceId}/${safeMediaId}`;
            const sRef = storageRef(storage, path);
            await uploadBytes(sRef, blob, {
              contentType: blob.type || item.mimeType || 'image/jpeg',
            });
            downloadUrl = await getDownloadURL(sRef);
            storagePath = path;
            uploadedFiles += 1;
          }
        }
      } catch (err) {
        // Storage bucket not enabled or storage.rules not yet published in Firebase Console
        console.warn('Storage upload unavailable, syncing metadata index only:', err);
        storageBlocked = true;
      }
    }

    const payload: Record<string, unknown> = {
      mediaId: safeMediaId,
      deviceId: safeDeviceId,
      ownerUid: user.uid,
      name: (item.name || 'Untitled').slice(0, 180),
      mimeType: (item.mimeType || 'image/jpeg').slice(0, 80),
      type: item.type === 'video' ? 'video' : item.type === 'gif' ? 'gif' : 'photo',
      category: (item.category || 'photos').slice(0, 40),
      size: Math.max(0, Math.floor(item.size || 0)),
      width: Math.max(0, Math.floor(item.width || 0)),
      height: Math.max(0, Math.floor(item.height || 0)),
      createdAt: Math.max(0, Math.floor(item.createdAt || Date.now())),
      isFavorite: Boolean(item.isFavorite),
      isEnhanced: Boolean(item.isEnhanced),
      isDeleted: Boolean(item.isDeleted),
      updatedAt: serverTimestamp(),
    };
    if (typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration >= 0) {
      payload.duration = item.duration;
    }
    if (downloadUrl) payload.downloadUrl = downloadUrl.slice(0, 2048);
    if (storagePath) payload.storagePath = storagePath.slice(0, 400);

    try {
      await setDoc(doc(db, 'devices', safeDeviceId, 'media', safeMediaId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${mediaColPath}/${safeMediaId}`);
    }

    params.onProgress?.(i + 1, activeMedia.length);
  }

  return {
    syncedCount: activeMedia.length,
    uploadedFiles,
    storageBlocked,
  };
}

export async function fetchSyncedDevices(): Promise<DeviceRecord[]> {
  const user = auth.currentUser;
  if (!isAuthorizedAdminUser(user) || !user) return [];

  try {
    const q = query(
      collection(db, 'devices'),
      where('ownerUid', '==', user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const devices: DeviceRecord[] = [];
    snap.forEach((d) => {
      const data = d.data();
      devices.push({
        deviceId: String(data.deviceId || d.id),
        name: String(data.name || 'Device'),
        platform: String(data.platform || 'Web'),
        itemCount: Number(data.itemCount || 0),
        totalBytes: Number(data.totalBytes || 0),
        lastActiveAt: timestampToMs(data.lastActiveAt),
        ownerUid: String(data.ownerUid || user.uid),
      });
    });
    return devices.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'devices');
  }
}

export async function fetchDeviceMedia(deviceId: string): Promise<CloudMediaRecord[]> {
  const user = auth.currentUser;
  if (!isAuthorizedAdminUser(user) || !user) return [];

  const safeDeviceId = toSafeId(deviceId, 64);
  const path = `devices/${safeDeviceId}/media`;
  try {
    const q = query(
      collection(db, 'devices', safeDeviceId, 'media'),
      where('ownerUid', '==', user.uid),
      limit(200)
    );
    const snap = await getDocs(q);
    const items: CloudMediaRecord[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        id: String(data.mediaId || d.id),
        deviceId: String(data.deviceId || safeDeviceId),
        name: String(data.name || 'Untitled'),
        mimeType: String(data.mimeType || 'image/jpeg'),
        type: data.type === 'video' ? 'video' : data.type === 'gif' ? 'gif' : 'photo',
        category: String(data.category || 'photos'),
        size: Number(data.size || 0),
        width: Number(data.width || 0),
        height: Number(data.height || 0),
        duration: typeof data.duration === 'number' ? data.duration : undefined,
        createdAt: Number(data.createdAt || Date.now()),
        isFavorite: Boolean(data.isFavorite),
        isEnhanced: Boolean(data.isEnhanced),
        isDeleted: Boolean(data.isDeleted),
        downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : undefined,
        storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
      });
    });
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteDeviceFromCloud(deviceId: string): Promise<void> {
  const user = auth.currentUser;
  if (!isAuthorizedAdminUser(user) || !user) return;

  const safeDeviceId = toSafeId(deviceId, 64);
  const mediaPath = `devices/${safeDeviceId}/media`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'devices', safeDeviceId, 'media'),
        where('ownerUid', '==', user.uid),
        limit(200)
      )
    );
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.storagePath === 'string' && data.storagePath) {
        try {
          await deleteObject(storageRef(storage, data.storagePath));
        } catch {
          // ignore if storage file already absent or unavailable
        }
      }
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, mediaPath);
  }

  try {
    await deleteDoc(doc(db, 'devices', safeDeviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `devices/${safeDeviceId}`);
  }
}
