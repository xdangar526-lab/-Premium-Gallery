import type { Album, GallerySettings, MediaItem } from '../types/gallery';
import { DEFAULT_SETTINGS } from '../types/gallery';

const DB_NAME = 'gallery-android-db';
const DB_VERSION = 1;
const STORE_MEDIA = 'media';
const STORE_ALBUMS = 'albums';
const STORE_SETTINGS = 'settings';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        const mediaStore = db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
        mediaStore.createIndex('createdAt', 'createdAt', { unique: false });
        mediaStore.createIndex('category', 'category', { unique: false });
        mediaStore.createIndex('isDeleted', 'isDeleted', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ALBUMS)) {
        db.createObjectStore(STORE_ALBUMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllMediaRecords(): Promise<MediaItem[]> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readonly');
  const store = tx.objectStore(STORE_MEDIA);
  return reqToPromise(store.getAll() as IDBRequest<MediaItem[]>);
}

export async function getMediaById(id: string): Promise<MediaItem | undefined> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readonly');
  return reqToPromise(tx.objectStore(STORE_MEDIA).get(id) as IDBRequest<MediaItem | undefined>);
}

export async function putMediaRecord(item: MediaItem): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  await reqToPromise(tx.objectStore(STORE_MEDIA).put(item));
}

export async function putManyMediaRecords(items: MediaItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  const store = tx.objectStore(STORE_MEDIA);
  await new Promise<void>((resolve, reject) => {
    items.forEach((item) => store.put(item));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateMediaRecord(
  id: string,
  updater: (item: MediaItem) => MediaItem
): Promise<MediaItem | undefined> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  const store = tx.objectStore(STORE_MEDIA);
  const existing = (await reqToPromise(store.get(id))) as MediaItem | undefined;
  if (!existing) return undefined;
  const updated = updater(existing);
  await reqToPromise(store.put(updated));
  return updated;
}

export async function deleteMediaRecord(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  await reqToPromise(tx.objectStore(STORE_MEDIA).delete(id));
}

export async function deleteManyMediaRecords(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  const store = tx.objectStore(STORE_MEDIA);
  await new Promise<void>((resolve, reject) => {
    ids.forEach((id) => store.delete(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllMedia(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  await reqToPromise(tx.objectStore(STORE_MEDIA).clear());
}

export async function getAllAlbums(): Promise<Album[]> {
  const db = await openDB();
  const tx = db.transaction(STORE_ALBUMS, 'readonly');
  return reqToPromise(tx.objectStore(STORE_ALBUMS).getAll() as IDBRequest<Album[]>);
}

export async function putAlbum(album: Album): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_ALBUMS, 'readwrite');
  await reqToPromise(tx.objectStore(STORE_ALBUMS).put(album));
}

export async function deleteAlbumRecord(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_ALBUMS, 'readwrite');
  await reqToPromise(tx.objectStore(STORE_ALBUMS).delete(id));
}

export async function loadSettings(): Promise<GallerySettings> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const row = (await reqToPromise(tx.objectStore(STORE_SETTINGS).get('prefs'))) as
      | { key: string; value: Partial<GallerySettings> }
      | undefined;
    return { ...DEFAULT_SETTINGS, ...(row?.value || {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: GallerySettings): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    await reqToPromise(tx.objectStore(STORE_SETTINGS).put({ key: 'prefs', value: settings }));
  } catch {
    // ignore storage errors
  }
}
