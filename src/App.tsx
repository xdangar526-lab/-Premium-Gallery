import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearAllMedia,
  deleteAlbumRecord,
  deleteManyMediaRecords,
  deleteMediaRecord,
  getAllAlbums,
  getAllMediaRecords,
  getMediaById,
  loadSettings,
  putAlbum,
  putManyMediaRecords,
  putMediaRecord,
  saveSettings,
  updateMediaRecord,
} from './lib/db';
import {
  detectMediaCategory,
  extractImageMetaAndThumb,
  extractVideoMetaAndThumb,
  getCategoryLabel,
  makeEnhancedFilename,
  triggerBlobDownload,
  uid,
} from './lib/mediaUtils';
import {
  checkNativeMediaPermission,
  convertNativeMediaUrl,
  isNativeAndroidGallery,
  loadNativeDeviceMedia,
  requestNativeMediaPermission,
} from './lib/nativeGallery';
import type {
  Album,
  CategoryId,
  GallerySettings,
  MediaItem,
  MediaItemMeta,
  SortOption,
  TabId,
} from './types/gallery';
import { DEFAULT_SETTINGS } from './types/gallery';
import { HomeView } from './components/HomeView';
import { MediaGridView } from './components/MediaGridView';
import { AlbumsView } from './components/AlbumsView';
import { PhotoViewer } from './components/PhotoViewer';
import { AIEnhancerView } from './components/AIEnhancerView';
import { SettingsView } from './components/SettingsView';
import { BottomNav } from './components/BottomNav';
import {
  AlbumNameModal,
  ConfirmModal,
  MoveToAlbumModal,
  SearchModal,
} from './components/Modals';
import { AdminPanel } from './components/AdminPanel';
import { loadAdminConfig, saveAdminConfig } from './lib/adminStore';
import {
  loadAdminConfigFromCloud,
  saveAdminConfigToCloud,
  testConnection,
} from './lib/firebase';
import type { AdminConfig } from './types/admin';

type ActiveRoute =
  | { kind: 'tab'; tab: TabId }
  | { kind: 'category'; category: CategoryId }
  | { kind: 'album'; albumId: string }
  | { kind: 'enhancer'; preselectedIds: string[] };

function toMeta(item: MediaItem, existingUrl?: string): MediaItemMeta {
  const { blob, thumbnailBlob, ...rest } = item;
  const thumbnailUrl = existingUrl || URL.createObjectURL(thumbnailBlob || blob);
  return { ...rest, thumbnailUrl };
}

function sortMedia(list: MediaItemMeta[], sortBy: SortOption): MediaItemMeta[] {
  const copy = [...list];
  switch (sortBy) {
    case 'oldest':
      return copy.sort((a, b) => a.createdAt - b.createdAt);
    case 'name':
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case 'largest':
      return copy.sort((a, b) => b.size - a.size);
    case 'newest':
    default:
      return copy.sort((a, b) => b.createdAt - a.createdAt);
  }
}

export default function App() {
  const [media, setMedia] = useState<MediaItemMeta[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [settings, setSettings] = useState<GallerySettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const [route, setRoute] = useState<ActiveRoute>({ kind: 'tab', tab: 'gallery' });
  const [viewerState, setViewerState] = useState<{ items: MediaItemMeta[]; index: number; isTrash?: boolean } | null>(null);

  // Modals & sheets
  const [showSearch, setShowSearch] = useState(false);
  const [showCreateAlbum, setShowCreateAlbum] = useState(false);
  const [renameTarget, setRenameTarget] = useState<Album | null>(null);
  const [moveTargetIds, setMoveTargetIds] = useState<string[] | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminConfig, setAdminConfig] = useState<AdminConfig>(() => loadAdminConfig());
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const adminSyncTimerRef = useRef<number | null>(null);
  const thumbUrlsRef = useRef<Map<string, string>>(new Map());
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Load persisted data from IndexedDB
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [savedSettings, savedAlbums, savedMedia] = await Promise.all([
          loadSettings(),
          getAllAlbums(),
          getAllMediaRecords(),
        ]);
        if (!active) return;

        setSettings(savedSettings);
        setAlbums(savedAlbums.sort((a, b) => b.updatedAt - a.updatedAt));

        const metas = savedMedia.map((rec) => {
          const url = URL.createObjectURL(rec.thumbnailBlob || rec.blob);
          thumbUrlsRef.current.set(rec.id, url);
          return toMeta(rec, url);
        });

        // If packaged as a native Android APK via Capacitor, automatically load device MediaStore
        let nativeMetas: MediaItemMeta[] = [];
        if (isNativeAndroidGallery()) {
          let granted = await checkNativeMediaPermission();
          if (!granted) {
            granted = await requestNativeMediaPermission();
          }
          if (granted) {
            const entries = await loadNativeDeviceMedia();
            nativeMetas = entries.map((entry) => {
              const detected = detectMediaCategory(
                entry.name,
                entry.mimeType,
                `${entry.bucket}/${entry.path}`,
                savedSettings.autoCategorize
              );
              const url = convertNativeMediaUrl(entry);
              return {
                id: entry.id,
                name: entry.name,
                mimeType: entry.mimeType,
                type: entry.isVideo ? 'video' : detected.type,
                category: detected.category,
                relativePath: entry.path || entry.bucket,
                size: entry.size,
                width: entry.width,
                height: entry.height,
                duration: entry.duration,
                createdAt: entry.createdAt || Date.now(),
                importedAt: entry.createdAt || Date.now(),
                albumIds: [],
                isFavorite: false,
                isDeleted: false,
                thumbnailUrl: url,
                nativeUrl: url,
              };
            });
            if (!savedSettings.permissionGranted) {
              const nextSettings = { ...savedSettings, permissionGranted: true };
              setSettings(nextSettings);
              saveSettings(nextSettings);
            }
          }
        }

        if (active) setMedia([...metas, ...nativeMetas]);
      } finally {
        if (active) setLoaded(true);
      }
    })();

    return () => {
      active = false;
      thumbUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      thumbUrlsRef.current.clear();
    };
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const updateSettings = useCallback((patch: Partial<GallerySettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  // Boot Firestore connectivity check and pull latest cloud admin config
  useEffect(() => {
    let active = true;
    testConnection();
    loadAdminConfigFromCloud()
      .then((cloudConfig) => {
        if (!active || !cloudConfig) return;
        setAdminConfig(cloudConfig);
        saveAdminConfig(cloudConfig);
      })
      .catch(() => {
        // Offline or permission fallback keeps localStorage config
      });
    return () => {
      active = false;
      if (adminSyncTimerRef.current) window.clearTimeout(adminSyncTimerRef.current);
    };
  }, []);

  const updateAdminConfig = useCallback((patch: Partial<AdminConfig>) => {
    setAdminConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAdminConfig(next);
      if (adminSyncTimerRef.current) window.clearTimeout(adminSyncTimerRef.current);
      adminSyncTimerRef.current = window.setTimeout(() => {
        saveAdminConfigToCloud(next).catch(() => {});
      }, 1000);
      return next;
    });
  }, []);

  const importFiles = useCallback(
    async (files: FileList | File[], forceCategory?: MediaItem['category']): Promise<string[]> => {
      const fileArray = Array.from(files).filter((f) => {
        const mime = (f.type || '').toLowerCase();
        const name = (f.name || '').toLowerCase();
        return (
          mime.startsWith('image/') ||
          mime.startsWith('video/') ||
          /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|mp4|webm|mov|mkv|3gp|m4v)$/i.test(name)
        );
      });

      if (fileArray.length === 0) {
        notify('No supported image or video files found');
        return [];
      }

      setIsImporting(true);
      const newRecords: MediaItem[] = [];
      const newMetas: MediaItemMeta[] = [];

      try {
        for (const file of fileArray) {
          const relPath =
            'webkitRelativePath' in file ? (file as File & { webkitRelativePath?: string }).webkitRelativePath || '' : '';
          const detected = detectMediaCategory(file.name, file.type, relPath, settings.autoCategorize);
          const category = forceCategory || detected.category;
          const type = detected.type;
          const id = uid('m');

          let width = 0;
          let height = 0;
          let duration: number | undefined;
          let thumbnailBlob: Blob | undefined;

          if (type === 'video') {
            const meta = await extractVideoMetaAndThumb(file);
            width = meta.width;
            height = meta.height;
            duration = meta.duration;
            thumbnailBlob = meta.thumbnailBlob;
          } else {
            const meta = await extractImageMetaAndThumb(file);
            width = meta.width;
            height = meta.height;
            thumbnailBlob = meta.thumbnailBlob;
          }

          const record: MediaItem = {
            id,
            name: file.name,
            mimeType: file.type || (type === 'video' ? 'video/mp4' : 'image/jpeg'),
            type,
            category,
            relativePath: relPath || undefined,
            size: file.size,
            width,
            height,
            duration,
            createdAt: file.lastModified || Date.now(),
            importedAt: Date.now(),
            albumIds: [],
            isFavorite: false,
            isDeleted: false,
            blob: file,
            thumbnailBlob,
          };

          newRecords.push(record);
          const url = URL.createObjectURL(thumbnailBlob || file);
          thumbUrlsRef.current.set(id, url);
          newMetas.push(toMeta(record, url));
        }

        await putManyMediaRecords(newRecords);
        setMedia((prev) => [...newMetas, ...prev]);

        if (!settings.permissionGranted) {
          updateSettings({ permissionGranted: true });
        }

        notify(`Added ${newRecords.length} ${newRecords.length === 1 ? 'item' : 'items'} to Gallery`);
        return newRecords.map((r) => r.id);
      } catch {
        notify('Some files could not be saved locally');
        return [];
      } finally {
        setIsImporting(false);
      }
    },
    [notify, settings.autoCategorize, settings.permissionGranted, updateSettings]
  );

  // Derived sorted & counted lists
  const sortedMedia = useMemo(() => sortMedia(media, settings.sortBy), [media, settings.sortBy]);

  const counts = useMemo<Record<CategoryId, number>>(() => {
    const active = media.filter((m) => !m.isDeleted);
    return {
      all: active.length,
      photos: active.filter((m) => m.type === 'photo').length,
      videos: active.filter((m) => m.type === 'video').length,
      camera: active.filter((m) => m.category === 'camera').length,
      downloads: active.filter((m) => m.category === 'downloads').length,
      whatsapp: active.filter((m) => m.category === 'whatsapp').length,
      screenshots: active.filter((m) => m.category === 'screenshots').length,
      gifs: active.filter((m) => m.type === 'gif').length,
      favorites: active.filter((m) => m.isFavorite).length,
      deleted: media.filter((m) => m.isDeleted).length,
      enhanced: active.filter((m) => Boolean(m.isEnhanced)).length,
    };
  }, [media]);

  const getItemsForCategory = useCallback(
    (category: CategoryId) => {
      switch (category) {
        case 'all':
          return sortedMedia.filter((m) => !m.isDeleted);
        case 'photos':
          return sortedMedia.filter((m) => !m.isDeleted && m.type === 'photo');
        case 'videos':
          return sortedMedia.filter((m) => !m.isDeleted && m.type === 'video');
        case 'gifs':
          return sortedMedia.filter((m) => !m.isDeleted && m.type === 'gif');
        case 'favorites':
          return sortedMedia.filter((m) => !m.isDeleted && m.isFavorite);
        case 'deleted':
          return sortedMedia.filter((m) => m.isDeleted);
        case 'enhanced':
          return sortedMedia.filter((m) => !m.isDeleted && Boolean(m.isEnhanced));
        default:
          return sortedMedia.filter((m) => !m.isDeleted && m.category === category);
      }
    },
    [sortedMedia]
  );

  // Actions
  const handleToggleFavoriteMany = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = media.filter((m) => idSet.has(m.id));
      const nextFav = targets.some((t) => !t.isFavorite);
      await Promise.all(
        ids.map((id) => updateMediaRecord(id, (rec) => ({ ...rec, isFavorite: nextFav })))
      );
      setMedia((prev) => prev.map((m) => (idSet.has(m.id) ? { ...m, isFavorite: nextFav } : m)));
      setViewerState((prev) =>
        prev
          ? { ...prev, items: prev.items.map((m) => (idSet.has(m.id) ? { ...m, isFavorite: nextFav } : m)) }
          : null
      );
      notify(nextFav ? 'Added to Favorites' : 'Removed from Favorites');
    },
    [media, notify]
  );

  const handleMoveToTrash = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids);
      const now = Date.now();
      await Promise.all(
        ids.map((id) => updateMediaRecord(id, (rec) => ({ ...rec, isDeleted: true, deletedAt: now })))
      );
      setMedia((prev) => prev.map((m) => (idSet.has(m.id) ? { ...m, isDeleted: true, deletedAt: now } : m)));
      setViewerState((prev) =>
        prev ? { ...prev, items: prev.items.filter((m) => !idSet.has(m.id)) } : null
      );
      notify(`Moved ${ids.length} ${ids.length === 1 ? 'item' : 'items'} to Recently Deleted`);
    },
    [notify]
  );

  const handleRestoreMany = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids);
      await Promise.all(
        ids.map((id) => updateMediaRecord(id, (rec) => ({ ...rec, isDeleted: false, deletedAt: undefined })))
      );
      setMedia((prev) => prev.map((m) => (idSet.has(m.id) ? { ...m, isDeleted: false, deletedAt: undefined } : m)));
      setViewerState((prev) =>
        prev ? { ...prev, items: prev.items.filter((m) => !idSet.has(m.id)) } : null
      );
      notify(`Restored ${ids.length} ${ids.length === 1 ? 'item' : 'items'}`);
    },
    [notify]
  );

  const handleDeletePermanently = useCallback(
    (ids: string[]) => {
      setConfirmState({
        title: `Delete ${ids.length} ${ids.length === 1 ? 'item' : 'items'} forever?`,
        message: 'This action cannot be undone and removes the selected files from local storage.',
        confirmLabel: 'Delete Forever',
        destructive: true,
        onConfirm: async () => {
          const idSet = new Set(ids);
          if (ids.length === 1) await deleteMediaRecord(ids[0]);
          else await deleteManyMediaRecords(ids);
          ids.forEach((id) => {
            const url = thumbUrlsRef.current.get(id);
            if (url) {
              URL.revokeObjectURL(url);
              thumbUrlsRef.current.delete(id);
            }
          });
          setMedia((prev) => prev.filter((m) => !idSet.has(m.id)));
          setViewerState((prev) =>
            prev ? { ...prev, items: prev.items.filter((m) => !idSet.has(m.id)) } : null
          );
          notify('Deleted permanently');
        },
      });
    },
    [notify]
  );

  const handleEmptyTrash = useCallback(() => {
    const trashIds = media.filter((m) => m.isDeleted).map((m) => m.id);
    if (trashIds.length === 0) return;
    handleDeletePermanently(trashIds);
  }, [media, handleDeletePermanently]);

  const handleClearLibrary = useCallback(() => {
    setConfirmState({
      title: 'Clear all local gallery data?',
      message: 'All imported photos and videos stored in this browser will be removed. Your original device files are untouched.',
      confirmLabel: 'Clear Library',
      destructive: true,
      onConfirm: async () => {
        await clearAllMedia();
        thumbUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
        thumbUrlsRef.current.clear();
        setMedia([]);
        notify('Local library cleared');
      },
    });
  }, [notify]);

  const handleDownloadMany = useCallback(
    async (ids: string[]) => {
      for (const id of ids) {
        const rec = await getMediaById(id);
        if (rec) triggerBlobDownload(rec.blob, rec.name);
      }
      notify(`Downloading ${ids.length} ${ids.length === 1 ? 'file' : 'files'}`);
    },
    [notify]
  );

  const handleShare = useCallback(
    async (item: MediaItemMeta, blob: Blob) => {
      const performShare = async () => {
        const file = new File([blob], item.name, { type: item.mimeType });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          try {
            await navigator.share({ title: item.name, files: [file] });
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') return;
          }
        }
        triggerBlobDownload(blob, item.name);
        notify('Saved copy for sharing');
      };

      if (settings.askBeforeExternalShare) {
        setConfirmState({
          title: 'Share this media?',
          message: `You are about to share "${item.name}" outside Gallery using your device share sheet or download.`,
          confirmLabel: 'Continue',
          onConfirm: performShare,
        });
      } else {
        performShare();
      }
    },
    [notify, settings.askBeforeExternalShare]
  );

  // Albums CRUD
  const handleCreateAlbum = useCallback(
    async (name: string): Promise<Album> => {
      const now = Date.now();
      const album: Album = { id: uid('alb'), name, createdAt: now, updatedAt: now };
      await putAlbum(album);
      setAlbums((prev) => [album, ...prev]);
      notify(`Created album "${name}"`);
      return album;
    },
    [notify]
  );

  const handleRenameAlbum = useCallback(
    async (album: Album, newName: string) => {
      const updated = { ...album, name: newName, updatedAt: Date.now() };
      await putAlbum(updated);
      setAlbums((prev) => prev.map((a) => (a.id === album.id ? updated : a)));
      notify('Album renamed');
    },
    [notify]
  );

  const handleDeleteAlbum = useCallback(
    (album: Album) => {
      setConfirmState({
        title: `Delete album "${album.name}"?`,
        message: 'Photos and videos inside this album will remain safely in your main Gallery.',
        confirmLabel: 'Delete Album',
        destructive: true,
        onConfirm: async () => {
          await deleteAlbumRecord(album.id);
          const affected = media.filter((m) => m.albumIds.includes(album.id));
          await Promise.all(
            affected.map((m) =>
              updateMediaRecord(m.id, (rec) => ({
                ...rec,
                albumIds: rec.albumIds.filter((id) => id !== album.id),
              }))
            )
          );
          setMedia((prev) =>
            prev.map((m) =>
              m.albumIds.includes(album.id)
                ? { ...m, albumIds: m.albumIds.filter((id) => id !== album.id) }
                : m
            )
          );
          setAlbums((prev) => prev.filter((a) => a.id !== album.id));
          if (route.kind === 'album' && route.albumId === album.id) {
            setRoute({ kind: 'tab', tab: 'folders' });
          }
          notify('Album deleted');
        },
      });
    },
    [media, notify, route]
  );

  const handleMoveItemsToAlbum = useCallback(
    async (ids: string[], albumId: string) => {
      const idSet = new Set(ids);
      await Promise.all(
        ids.map((id) =>
          updateMediaRecord(id, (rec) => ({
            ...rec,
            albumIds: rec.albumIds.includes(albumId) ? rec.albumIds : [...rec.albumIds, albumId],
          }))
        )
      );
      setMedia((prev) =>
        prev.map((m) =>
          idSet.has(m.id) && !m.albumIds.includes(albumId)
            ? { ...m, albumIds: [...m.albumIds, albumId] }
            : m
        )
      );
      const albumName = albums.find((a) => a.id === albumId)?.name || 'Album';
      notify(`Moved to ${albumName}`);
    },
    [albums, notify]
  );

  // Save AI-enhanced image to Gallery
  const handleSaveEnhanced = useCallback(
    async ({
      sourceId,
      originalName,
      blob,
      width,
      height,
      scale,
    }: {
      sourceId: string;
      originalName: string;
      blob: Blob;
      width: number;
      height: number;
      scale: 2 | 4;
    }) => {
      const id = uid('hd');
      const name = makeEnhancedFilename(originalName, scale);
      const { thumbnailBlob } = await extractImageMetaAndThumb(blob);
      const record: MediaItem = {
        id,
        name,
        mimeType: 'image/png',
        type: 'photo',
        category: 'downloads',
        size: blob.size,
        width,
        height,
        createdAt: Date.now(),
        importedAt: Date.now(),
        albumIds: [],
        isFavorite: false,
        isDeleted: false,
        isEnhanced: true,
        enhancedFromId: sourceId,
        enhancedScale: scale,
        blob,
        thumbnailBlob,
      };
      await putMediaRecord(record);
      const url = URL.createObjectURL(thumbnailBlob || blob);
      thumbUrlsRef.current.set(id, url);
      setMedia((prev) => [toMeta(record, url), ...prev]);
      notify(`Saved ${name} to Gallery`);
    },
    [notify]
  );

  const openViewerFor = useCallback((list: MediaItemMeta[], item: MediaItemMeta, isTrash = false) => {
    const idx = Math.max(0, list.findIndex((x) => x.id === item.id));
    setViewerState({ items: list, index: idx, isTrash });
  }, []);

  const handleRequestNativePermission = useCallback(async () => {
    if (!isNativeAndroidGallery()) {
      notify('Auto-sync activates in the Android APK');
      return;
    }
    const granted = await requestNativeMediaPermission();
    if (!granted) {
      notify('Media permission denied');
      return;
    }
    const entries = await loadNativeDeviceMedia();
    const nativeMetas: MediaItemMeta[] = entries.map((entry) => {
      const detected = detectMediaCategory(
        entry.name,
        entry.mimeType,
        `${entry.bucket}/${entry.path}`,
        settings.autoCategorize
      );
      const url = convertNativeMediaUrl(entry);
      return {
        id: entry.id,
        name: entry.name,
        mimeType: entry.mimeType,
        type: entry.isVideo ? 'video' : detected.type,
        category: detected.category,
        relativePath: entry.path || entry.bucket,
        size: entry.size,
        width: entry.width,
        height: entry.height,
        duration: entry.duration,
        createdAt: entry.createdAt || Date.now(),
        importedAt: entry.createdAt || Date.now(),
        albumIds: [],
        isFavorite: false,
        isDeleted: false,
        thumbnailUrl: url,
        nativeUrl: url,
      };
    });
    setMedia((prev) => {
      const localOnly = prev.filter((m) => !m.nativeUrl);
      return [...localOnly, ...nativeMetas];
    });
    updateSettings({ permissionGranted: true });
    notify(`Synced ${nativeMetas.length} items`);
  }, [notify, settings.autoCategorize, updateSettings]);

  const currentTab: TabId =
    route.kind === 'tab'
      ? route.tab
      : route.kind === 'album'
      ? 'folders'
      : 'gallery';

  const showBottomNav = route.kind !== 'enhancer';
  const activeAlbum = route.kind === 'album' ? albums.find((a) => a.id === route.albumId) : undefined;

  return (
    <div className="min-h-screen gallery-canvas text-[#11181c] dark:text-[#eef5f0] transition-colors">
      {/* Native camera capture input */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) importFiles(e.target.files, 'camera');
          e.target.value = '';
        }}
      />

      {/* Active Route View */}
      {!loaded ? (
        <div className="min-h-screen flex items-center justify-center">
          <div className="w-9 h-9 rounded-full border-[3px] border-[#16b83e]/25 border-t-[#16b83e] animate-spin" />
        </div>
      ) : route.kind === 'tab' && route.tab === 'gallery' ? (
        <HomeView
          media={sortedMedia}
          counts={counts}
          albumsCount={albums.length}
          adminConfig={adminConfig}
          onOpenCategory={(category) => setRoute({ kind: 'category', category })}
          onOpenAlbums={() => setRoute({ kind: 'tab', tab: 'folders' })}
          onOpenEnhancer={() => setRoute({ kind: 'enhancer', preselectedIds: [] })}
          onOpenSearch={() => setShowSearch(true)}
          onCaptureCamera={() => cameraInputRef.current?.click()}
          onCreateAlbum={() => setShowCreateAlbum(true)}
          onOpenMedia={(item) => openViewerFor(getItemsForCategory('all'), item)}
          onUnlockAdmin={() => setShowAdmin(true)}
        />
      ) : route.kind === 'tab' && route.tab === 'folders' ? (
        <AlbumsView
          media={sortedMedia}
          albums={albums}
          counts={counts}
          onOpenCategory={(category) => setRoute({ kind: 'category', category })}
          onOpenAlbum={(album) => setRoute({ kind: 'album', albumId: album.id })}
          onCreateAlbum={() => setShowCreateAlbum(true)}
          onRenameAlbum={(album) => setRenameTarget(album)}
          onDeleteAlbum={handleDeleteAlbum}
        />
      ) : route.kind === 'tab' && route.tab === 'favorites' ? (
        <MediaGridView
          title="Favorites"
          items={getItemsForCategory('favorites')}
          gridSize={settings.gridSize}
          sortBy={settings.sortBy}
          showBack={false}
          onChangeSort={(sortBy) => updateSettings({ sortBy })}
          onOpenItem={(item) => openViewerFor(getItemsForCategory('favorites'), item)}
          onToggleFavoriteMany={handleToggleFavoriteMany}
          onMoveMany={(ids) => setMoveTargetIds(ids)}
          onDeleteMany={handleMoveToTrash}
          onDownloadMany={handleDownloadMany}
          onEnhanceMany={(ids) => setRoute({ kind: 'enhancer', preselectedIds: ids })}
        />
      ) : route.kind === 'tab' && route.tab === 'settings' ? (
        <SettingsView
          settings={settings}
          media={media}
          onUpdateSettings={updateSettings}
          onEmptyTrash={handleEmptyTrash}
          onClearLibrary={handleClearLibrary}
          onRequestPermission={handleRequestNativePermission}
        />
      ) : route.kind === 'category' ? (
        <MediaGridView
          title={getCategoryLabel(route.category)}
          items={getItemsForCategory(route.category)}
          gridSize={settings.gridSize}
          sortBy={settings.sortBy}
          isTrash={route.category === 'deleted'}
          onBack={() => setRoute({ kind: 'tab', tab: 'gallery' })}
          onChangeSort={(sortBy) => updateSettings({ sortBy })}
          onOpenItem={(item) =>
            openViewerFor(
              getItemsForCategory(route.category),
              item,
              route.category === 'deleted'
            )
          }
          onToggleFavoriteMany={handleToggleFavoriteMany}
          onMoveMany={(ids) => setMoveTargetIds(ids)}
          onDeleteMany={
            route.category === 'deleted' ? handleDeletePermanently : handleMoveToTrash
          }
          onRestoreMany={handleRestoreMany}
          onEmptyTrash={handleEmptyTrash}
          onDownloadMany={handleDownloadMany}
          onEnhanceMany={(ids) => setRoute({ kind: 'enhancer', preselectedIds: ids })}
        />
      ) : route.kind === 'album' && activeAlbum ? (
        <MediaGridView
          title={activeAlbum.name}
          items={sortedMedia.filter((m) => !m.isDeleted && m.albumIds.includes(activeAlbum.id))}
          gridSize={settings.gridSize}
          sortBy={settings.sortBy}
          onBack={() => setRoute({ kind: 'tab', tab: 'folders' })}
          onChangeSort={(sortBy) => updateSettings({ sortBy })}
          onOpenItem={(item) =>
            openViewerFor(
              sortedMedia.filter((m) => !m.isDeleted && m.albumIds.includes(activeAlbum.id)),
              item
            )
          }
          onToggleFavoriteMany={handleToggleFavoriteMany}
          onMoveMany={(ids) => setMoveTargetIds(ids)}
          onDeleteMany={handleMoveToTrash}
          onDownloadMany={handleDownloadMany}
          onEnhanceMany={(ids) => setRoute({ kind: 'enhancer', preselectedIds: ids })}
        />
      ) : route.kind === 'enhancer' ? (
        <AIEnhancerView
          photos={sortedMedia}
          preselectedIds={route.preselectedIds}
          defaultScale={settings.defaultEnhanceScale}
          defaultNoiseReduction={settings.noiseReductionPass}
          onBack={() => setRoute({ kind: 'tab', tab: 'gallery' })}
          onSaveEnhanced={handleSaveEnhanced}
          onUploadDirect={(files) => importFiles(files)}
          onNotify={notify}
        />
      ) : null}

      {/* Floating Bottom Navigation */}
      {showBottomNav && (
        <BottomNav
          activeTab={currentTab}
          favoritesCount={counts.favorites}
          onSelect={(tab) => setRoute({ kind: 'tab', tab })}
        />
      )}

      {/* Full-Screen Photo Viewer & Video Player */}
      {viewerState && (
        <PhotoViewer
          items={viewerState.items}
          initialIndex={viewerState.index}
          albums={albums}
          isTrash={viewerState.isTrash}
          onClose={() => setViewerState(null)}
          onToggleFavorite={(id) => handleToggleFavoriteMany([id])}
          onDelete={(id) =>
            viewerState.isTrash ? handleDeletePermanently([id]) : handleMoveToTrash([id])
          }
          onRestore={(id) => handleRestoreMany([id])}
          onMoveToAlbum={(id) => setMoveTargetIds([id])}
          onEnhance={(id) => {
            setViewerState(null);
            setRoute({ kind: 'enhancer', preselectedIds: [id] });
          }}
          onShare={handleShare}
        />
      )}

      {/* Modals */}
      {showSearch && (
        <SearchModal
          media={sortedMedia}
          onClose={() => setShowSearch(false)}
          onOpenItem={(item) => openViewerFor(getItemsForCategory('all'), item)}
        />
      )}

      {showCreateAlbum && (
        <AlbumNameModal
          title="Create New Album"
          submitLabel="Create"
          onClose={() => setShowCreateAlbum(false)}
          onSubmit={(name) => handleCreateAlbum(name)}
        />
      )}

      {renameTarget && (
        <AlbumNameModal
          title="Rename Album"
          initialName={renameTarget.name}
          submitLabel="Save"
          onClose={() => setRenameTarget(null)}
          onSubmit={(name) => handleRenameAlbum(renameTarget, name)}
        />
      )}

      {moveTargetIds && (
        <MoveToAlbumModal
          albums={albums}
          count={moveTargetIds.length}
          onClose={() => setMoveTargetIds(null)}
          onMove={(albumId) => handleMoveItemsToAlbum(moveTargetIds, albumId)}
          onCreateNew={async (name) => {
            const album = await handleCreateAlbum(name);
            await handleMoveItemsToAlbum(moveTargetIds, album.id);
          }}
        />
      )}

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          onClose={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}

      {showAdmin && (
        <AdminPanel
          config={adminConfig}
          media={sortedMedia}
          counts={counts}
          albumsCount={albums.length}
          onUpdateConfig={updateAdminConfig}
          onEmptyTrash={handleEmptyTrash}
          onOpenMedia={(list, item, isTrash) => openViewerFor(list, item, isTrash)}
          onRestoreMedia={(id) => handleRestoreMany([id])}
          onDeleteMedia={(id, isTrash) =>
            isTrash ? handleDeletePermanently([id]) : handleMoveToTrash([id])
          }
          onClose={() => setShowAdmin(false)}
          onNotify={notify}
        />
      )}

      {/* Importing indicator */}
      {isImporting && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#101c15] text-white text-xs font-semibold shadow-xl flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-[#4ade80] animate-spin" />
          Organizing media...
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-2xl bg-[#101c15]/95 text-white text-xs font-semibold shadow-2xl whitespace-nowrap animate-fade-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
