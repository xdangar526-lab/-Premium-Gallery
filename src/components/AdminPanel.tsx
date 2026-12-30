import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  ChevronRight,
  CloudUpload,
  Folder,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Laptop,
  Lock,
  LogOut,
  Mail,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Video,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  DEFAULT_ADMIN_CONFIG,
  type AdminConfig,
  type CloudMediaRecord,
  type DeviceRecord,
} from '../types/admin';
import {
  auth,
  deleteDeviceFromCloud,
  fetchDeviceMedia,
  fetchSyncedDevices,
  isAuthorizedAdminUser,
  signInAdminWithGoogle,
  signOutAdmin,
  syncCurrentDeviceToCloud,
} from '../lib/firebase';
import {
  getDeviceName,
  getDevicePlatform,
  getOrCreateDeviceId,
  saveDeviceName,
} from '../lib/deviceId';
import type { CategoryId, MediaItemMeta } from '../types/gallery';
import { formatBytes, formatDate, formatDuration } from '../lib/mediaUtils';

type AdminTab = 'overview' | 'devices' | 'media';
type MediaFilter = 'all' | 'photos' | 'videos' | 'favorites' | 'enhanced' | 'trash';

interface AdminPanelProps {
  config: AdminConfig;
  media: MediaItemMeta[];
  counts: Record<CategoryId, number>;
  albumsCount: number;
  onUpdateConfig: (patch: Partial<AdminConfig>) => void;
  onEmptyTrash: () => void;
  onOpenMedia: (list: MediaItemMeta[], item: MediaItemMeta, isTrash?: boolean) => void;
  onRestoreMedia: (id: string) => void;
  onDeleteMedia: (id: string, isTrash?: boolean) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function DeviceIcon({ platform }: { platform: string }) {
  const lower = platform.toLowerCase();
  const isPhone = lower.includes('android') || lower.includes('ios');
  return isPhone ? (
    <Smartphone className="w-5 h-5" />
  ) : (
    <Laptop className="w-5 h-5" />
  );
}

function cloudItemToMeta(item: CloudMediaRecord): MediaItemMeta {
  const url = item.downloadUrl || '';
  return {
    id: item.id,
    name: item.name,
    mimeType: item.mimeType,
    type: item.type,
    category: (item.category as MediaItemMeta['category']) || 'photos',
    size: item.size,
    width: item.width,
    height: item.height,
    duration: item.duration,
    createdAt: item.createdAt,
    importedAt: item.createdAt,
    albumIds: [],
    isFavorite: item.isFavorite,
    isDeleted: item.isDeleted,
    isEnhanced: item.isEnhanced,
    thumbnailUrl: url,
    nativeUrl: url || undefined,
  };
}

export function AdminPanel({
  config,
  media,
  counts,
  albumsCount,
  onUpdateConfig,
  onEmptyTrash,
  onOpenMedia,
  onRestoreMedia,
  onDeleteMedia,
  onClose,
  onNotify,
}: AdminPanelProps) {
  const [authReady, setAuthReady] = useState(false);
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Multi-device state
  const currentDeviceId = useMemo(() => getOrCreateDeviceId(), []);
  const currentPlatform = useMemo(() => getDevicePlatform(), []);
  const [deviceNameInput, setDeviceNameInput] = useState(() => getDeviceName());
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ current: number; total: number } | null>(null);
  const [storageBlocked, setStorageBlocked] = useState(false);

  // Selected device drill-down
  const [selectedDevice, setSelectedDevice] = useState<DeviceRecord | null>(null);
  const [selectedDeviceMedia, setSelectedDeviceMedia] = useState<CloudMediaRecord[]>([]);
  const [loadingDeviceMedia, setLoadingDeviceMedia] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (isAuthorizedAdminUser(user)) {
        setAdminUser(user);
        setError(null);
      } else {
        setAdminUser(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!isAuthorizedAdminUser(auth.currentUser)) return;
    setLoadingDevices(true);
    try {
      const list = await fetchSyncedDevices();
      setDevices(list);
    } catch {
      onNotify('Could not load devices');
    } finally {
      setLoadingDevices(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (adminUser && activeTab === 'devices') {
      refreshDevices();
    }
  }, [adminUser, activeTab, refreshDevices]);

  const handleOpenDevice = async (device: DeviceRecord) => {
    setSelectedDevice(device);
    if (device.deviceId === currentDeviceId) {
      setSelectedDeviceMedia([]);
      return;
    }
    setLoadingDeviceMedia(true);
    try {
      const items = await fetchDeviceMedia(device.deviceId);
      setSelectedDeviceMedia(items);
    } catch {
      onNotify('Could not load device media');
      setSelectedDeviceMedia([]);
    } finally {
      setLoadingDeviceMedia(false);
    }
  };

  const handleSyncCurrentDevice = async () => {
    const cleanName = saveDeviceName(deviceNameInput);
    setDeviceNameInput(cleanName);
    setSyncing(true);
    setSyncProgress({ current: 0, total: Math.min(media.length, 200) });
    setStorageBlocked(false);
    try {
      const result = await syncCurrentDeviceToCloud({
        deviceId: currentDeviceId,
        name: cleanName,
        platform: currentPlatform,
        media,
        onProgress: (current, total) => setSyncProgress({ current, total }),
      });
      setStorageBlocked(result.storageBlocked);
      await refreshDevices();
      if (result.storageBlocked) {
        onNotify(`Device registered (${result.syncedCount} items indexed). Enable Firebase Storage for file previews.`);
      } else {
        onNotify(`Synced "${cleanName}" (${result.syncedCount} items)`);
      }
    } catch {
      onNotify('Sync failed. Please check connection.');
    } finally {
      setSyncing(false);
      setSyncProgress(null);
    }
  };

  const handleRemoveDevice = async (device: DeviceRecord) => {
    try {
      await deleteDeviceFromCloud(device.deviceId);
      setDevices((prev) => prev.filter((d) => d.deviceId !== device.deviceId));
      if (selectedDevice?.deviceId === device.deviceId) {
        setSelectedDevice(null);
        setSelectedDeviceMedia([]);
      }
      onNotify(`Removed "${device.name}"`);
    } catch {
      onNotify('Could not remove device');
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSigningIn(true);
    try {
      const user = await signInAdminWithGoogle();
      setAdminUser(user);
      onNotify('Admin signed in');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('UNAUTHORIZED_ADMIN:')) {
        const attempted = msg.replace('UNAUTHORIZED_ADMIN:', '');
        setError(`${attempted} is not authorized. Please sign in with ${ADMIN_EMAIL}`);
      } else if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setError(null);
      } else {
        setError('Google sign-in failed. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOutAdmin();
    setAdminUser(null);
    setSelectedDevice(null);
    onClose();
  };

  const authenticated = Boolean(adminUser);
  const totalBytes = media.reduce((sum, m) => sum + m.size, 0);

  const filteredMedia = useMemo(() => {
    switch (mediaFilter) {
      case 'photos':
        return media.filter((m) => !m.isDeleted && m.type !== 'video');
      case 'videos':
        return media.filter((m) => !m.isDeleted && m.type === 'video');
      case 'favorites':
        return media.filter((m) => !m.isDeleted && m.isFavorite);
      case 'enhanced':
        return media.filter((m) => !m.isDeleted && Boolean(m.isEnhanced));
      case 'trash':
        return media.filter((m) => m.isDeleted);
      case 'all':
      default:
        return media.filter((m) => !m.isDeleted);
    }
  }, [media, mediaFilter]);

  const filterOptions: Array<{ id: MediaFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'photos', label: 'Photos', count: counts.photos + counts.gifs },
    { id: 'videos', label: 'Videos', count: counts.videos },
    { id: 'favorites', label: 'Favorites', count: counts.favorites },
    { id: 'enhanced', label: 'HD', count: counts.enhanced },
    { id: 'trash', label: 'Trash', count: counts.deleted },
  ];

  const remoteViewableMetas = useMemo(
    () => selectedDeviceMedia.filter((m) => Boolean(m.downloadUrl)).map(cloudItemToMeta),
    [selectedDeviceMedia]
  );

  return (
    <div className="fixed inset-0 z-50 gallery-canvas overflow-y-auto animate-fade-in">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/[0.95] dark:bg-[#0d1611]/[0.95] border-b border-[#e2ece5] dark:border-[#1f3025] pt-safe">
        <div className="mx-auto max-w-5xl px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (selectedDevice) {
                  setSelectedDevice(null);
                  return;
                }
                onClose();
              }}
              aria-label="Back"
              className="btn-3d-icon w-9 h-9 rounded-full bg-white dark:bg-[#18281f] flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-gradient-to-b from-rose-500 to-rose-600 text-white flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </span>
              <h1 className="font-display font-bold text-[18px] truncate">
                {selectedDevice
                  ? selectedDevice.name
                  : authenticated
                  ? 'Admin Panel'
                  : 'Admin Login'}
              </h1>
            </div>
          </div>

          {authenticated && (
            <button
              type="button"
              onClick={handleLogout}
              className="btn-3d-card inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 pb-20">
        {!authReady ? (
          <div className="min-h-[50vh] flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-[3px] border-[#16b83e]/25 border-t-[#16b83e] animate-spin" />
          </div>
        ) : !authenticated ? (
          <div className="mx-auto max-w-sm pt-10">
            <div className="hd-rotating-border">
              <div className="relative z-10 rounded-[23.5px] bg-white dark:bg-[#131e18] p-6 space-y-5 text-center">
                <div className="flex flex-col items-center">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-[#2be057] to-[#0ca12d] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(16,185,64,0.3)] mb-3">
                    <Lock className="w-7 h-7" />
                  </div>
                  <h2 className="font-display font-extrabold text-xl">
                    Admin Login
                  </h2>
                  <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#effaf2] dark:bg-[#1a2e22] border border-[#cdebd6] dark:border-[#2a4a35] text-[12px] font-bold text-[#0c7a26] dark:text-[#6ee797] max-w-full">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{ADMIN_EMAIL}</span>
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleGoogleLogin}
                  className="btn-3d-card w-full h-12 rounded-2xl bg-white dark:bg-[#1c2c23] border border-[#d6e4da] dark:border-[#2f4938] text-[#0f172a] dark:text-[#f1f5f9] font-display font-bold text-sm inline-flex items-center justify-center gap-2.5 disabled:opacity-50"
                >
                  <GoogleMark />
                  {signingIn ? 'Signing in...' : 'Continue with Google'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Admin Identity Bar & Navigation Tabs */}
            {!selectedDevice && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-[#131e18] border border-[#dceade] dark:border-[#243b2c] text-xs font-bold shadow-sm">
                  <Mail className="w-3.5 h-3.5 text-[#0ea832]" />
                  <span>{adminUser?.email || ADMIN_EMAIL}</span>
                </div>

                <div className="inline-flex p-1 rounded-2xl bg-white dark:bg-[#131e18] border border-[#dceade] dark:border-[#243b2c] shadow-sm gap-1">
                  {(
                    [
                      { id: 'overview', label: 'Overview' },
                      { id: 'devices', label: 'Devices' },
                      { id: 'media', label: `All Media (${media.length})` },
                    ] as Array<{ id: AdminTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                        activeTab === t.id
                          ? 'btn-3d-green bg-gradient-to-b from-[#2be057] to-[#0ca12d] text-white'
                          : 'text-[#475569] dark:text-[#98afa0]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Device Drill-down View */}
            {selectedDevice ? (
              <section className="space-y-4">
                <div className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#dceade] dark:border-[#243b2c] p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#effaf2] dark:bg-[#1a2e22] text-[#0ea832] flex items-center justify-center shrink-0">
                      <DeviceIcon platform={selectedDevice.platform} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-base truncate flex items-center gap-2">
                        {selectedDevice.name}
                        {selectedDevice.deviceId === currentDeviceId && (
                          <span className="px-2 py-0.5 rounded-full bg-[#0ea832] text-white text-[10px] font-bold">
                            This Device
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#64748b] dark:text-[#98afa0] tabular-nums">
                        {selectedDevice.platform} · {selectedDevice.itemCount} items · {formatBytes(selectedDevice.totalBytes)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedDevice.deviceId === currentDeviceId ? (
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={handleSyncCurrentDevice}
                        className="btn-3d-green inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#2be057] to-[#0ca12d] text-white text-xs font-bold disabled:opacity-50"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        {syncing ? 'Syncing...' : 'Sync Now'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRemoveDevice(selectedDevice)}
                        className="btn-3d-card inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 text-xs font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {selectedDevice.deviceId === currentDeviceId ? (
                  media.length > 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                      {media.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onOpenMedia(media, item, item.isDeleted)}
                          className="relative aspect-square rounded-2xl overflow-hidden bg-[#e9f2ec] dark:bg-[#16231c] shadow-sm"
                        >
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                          {item.type === 'video' && (
                            <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-semibold tabular-nums">
                              <Play className="w-2.5 h-2.5 fill-white" />
                              {formatDuration(item.duration)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-[22px] bg-white/85 dark:bg-[#131e18]/85 border border-[#dceade] dark:border-[#243b2c] py-12 text-center">
                      <ImageIcon className="w-9 h-9 text-[#16b83e]/50 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-[#475569] dark:text-[#98afa0]">
                        No media on this device
                      </p>
                    </div>
                  )
                ) : loadingDeviceMedia ? (
                  <div className="py-16 flex items-center justify-center">
                    <div className="w-8 h-8 rounded-full border-[3px] border-[#16b83e]/25 border-t-[#16b83e] animate-spin" />
                  </div>
                ) : selectedDeviceMedia.length > 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                    {selectedDeviceMedia.map((item) =>
                      item.downloadUrl ? (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            onOpenMedia(
                              remoteViewableMetas,
                              cloudItemToMeta(item),
                              item.isDeleted
                            )
                          }
                          className="relative aspect-square rounded-2xl overflow-hidden bg-[#e9f2ec] dark:bg-[#16231c] shadow-sm"
                        >
                          <img
                            src={item.downloadUrl}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                          {item.type === 'video' && (
                            <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-semibold tabular-nums">
                              <Play className="w-2.5 h-2.5 fill-white" />
                              {formatDuration(item.duration)}
                            </span>
                          )}
                        </button>
                      ) : (
                        <div
                          key={item.id}
                          className="aspect-square rounded-2xl bg-white dark:bg-[#131e18] border border-[#dceade] dark:border-[#243b2c] p-2.5 flex flex-col items-center justify-center text-center gap-1"
                        >
                          {item.type === 'video' ? (
                            <Video className="w-6 h-6 text-rose-500" />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-[#0ea832]" />
                          )}
                          <span className="text-[11px] font-semibold truncate w-full">
                            {item.name}
                          </span>
                          <span className="text-[10px] text-[#64748b] dark:text-[#98afa0] tabular-nums">
                            {formatBytes(item.size)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="rounded-[22px] bg-white/85 dark:bg-[#131e18]/85 border border-[#dceade] dark:border-[#243b2c] py-12 text-center">
                    <ImageIcon className="w-9 h-9 text-[#16b83e]/50 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-[#475569] dark:text-[#98afa0]">
                      No synced media for this device yet
                    </p>
                  </div>
                )}
              </section>
            ) : activeTab === 'devices' ? (
              /* Devices Registry Tab */
              <section className="space-y-4">
                {/* Current Device Sync Card */}
                <div className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#dceade] dark:border-[#243b2c] p-4 sm:p-5 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-sm text-[#0ea832] dark:text-[#4ade80] flex items-center gap-2">
                      <Smartphone className="w-4 h-4" />
                      This Device ({currentPlatform})
                    </h2>
                    <button
                      type="button"
                      disabled={loadingDevices}
                      onClick={refreshDevices}
                      className="btn-3d-card inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f1f6f3] dark:bg-[#1b2c22] text-[11px] font-bold"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingDevices ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={60}
                      value={deviceNameInput}
                      onChange={(e) => setDeviceNameInput(e.target.value)}
                      placeholder="Device name"
                      className="flex-1 min-w-[180px] px-3.5 py-2.5 rounded-xl bg-[#f4f8f5] dark:bg-[#1a2921] border border-[#d6e4da] dark:border-[#2a4033] text-sm font-medium"
                    />
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={handleSyncCurrentDevice}
                      className="btn-3d-green inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#2be057] to-[#0ca12d] text-white text-xs font-bold disabled:opacity-50"
                    >
                      <CloudUpload className="w-4 h-4" />
                      {syncing
                        ? syncProgress
                          ? `Syncing ${syncProgress.current}/${syncProgress.total}`
                          : 'Syncing...'
                        : 'Sync This Device'}
                    </button>
                  </div>

                  {storageBlocked && (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl px-3 py-2">
                      Device & media list synced. To preview full photos/videos from other devices, enable Firebase Storage in Firebase Console and apply <code className="font-mono">storage.rules</code>.
                    </p>
                  )}
                </div>

                {/* All Synced Devices List */}
                <div className="space-y-2.5">
                  <h2 className="font-display font-bold text-sm text-[#0f172a] dark:text-[#eef5f0] px-1">
                    Connected Devices ({devices.length})
                  </h2>

                  {loadingDevices && devices.length === 0 ? (
                    <div className="py-12 flex items-center justify-center">
                      <div className="w-8 h-8 rounded-full border-[3px] border-[#16b83e]/25 border-t-[#16b83e] animate-spin" />
                    </div>
                  ) : devices.length > 0 ? (
                    <div className="grid sm:grid-cols-2 gap-3">
                      {devices.map((device) => {
                        const isCurrent = device.deviceId === currentDeviceId;
                        return (
                          <button
                            key={device.deviceId}
                            type="button"
                            onClick={() => handleOpenDevice(device)}
                            className="btn-3d-card rounded-[20px] bg-white dark:bg-[#131e18] border border-white/70 dark:border-[#243b2c] p-4 flex items-center justify-between gap-3 text-left"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-2xl bg-[#effaf2] dark:bg-[#1a2e22] text-[#0ea832] flex items-center justify-center shrink-0">
                                <DeviceIcon platform={device.platform} />
                              </div>
                              <div className="min-w-0">
                                <div className="font-display font-bold text-[15px] truncate flex items-center gap-1.5">
                                  <span className="truncate">{device.name}</span>
                                  {isCurrent && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#0ea832] text-white text-[9px] font-extrabold shrink-0">
                                      THIS
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-medium text-[#64748b] dark:text-[#98afa0] tabular-nums mt-0.5">
                                  {device.platform} · {device.itemCount} items · {formatBytes(device.totalBytes)}
                                </div>
                                <div className="text-[10px] text-[#94a3b8] dark:text-[#6f8677] mt-0.5">
                                  Last sync: {formatDate(device.lastActiveAt)}
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#64748b] shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-[22px] bg-white/85 dark:bg-[#131e18]/85 border border-[#dceade] dark:border-[#243b2c] py-10 px-4 text-center">
                      <Smartphone className="w-8 h-8 text-[#16b83e]/50 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-[#475569] dark:text-[#98afa0]">
                        Tap &ldquo;Sync This Device&rdquo; to register it here
                      </p>
                    </div>
                  )}
                </div>
              </section>
            ) : activeTab === 'overview' ? (
              <>
                {/* Live Gallery Overview Stats */}
                <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Media', value: counts.all, icon: <ImageIcon className="w-4 h-4 text-[#0ea832]" /> },
                    { label: 'Videos', value: counts.videos, icon: <Video className="w-4 h-4 text-rose-500" /> },
                    { label: 'Favorites', value: counts.favorites, icon: <Star className="w-4 h-4 text-amber-500" /> },
                    { label: 'Albums', value: albumsCount, icon: <Folder className="w-4 h-4 text-sky-500" /> },
                    { label: 'AI Enhanced', value: counts.enhanced, icon: <Sparkles className="w-4 h-4 text-[#16a34a]" /> },
                    { label: 'Trash', value: counts.deleted, icon: <Trash2 className="w-4 h-4 text-slate-500" /> },
                    { label: 'Storage', value: formatBytes(totalBytes), icon: <HardDrive className="w-4 h-4 text-violet-500" /> },
                    { label: 'WhatsApp', value: counts.whatsapp, icon: <ImageIcon className="w-4 h-4 text-emerald-500" /> },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="btn-3d-card rounded-[18px] bg-white dark:bg-[#131e18] p-3.5 border border-white/70 dark:border-[#22352a]"
                    >
                      <div className="flex items-center justify-between text-[#64748b] dark:text-[#98afa0] text-[11px] font-semibold">
                        <span>{stat.label}</span>
                        {stat.icon}
                      </div>
                      <div className="font-display font-extrabold text-xl mt-1 tabular-nums">
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </section>

                {/* Preview of all gallery media */}
                <section className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-4 sm:p-5 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-sm text-[#0ea832] dark:text-[#4ade80] flex items-center gap-2">
                      <ImageIcon className="w-4 h-4" />
                      Gallery Photos & Videos
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('media')}
                      className="text-xs font-bold text-[#0da330] dark:text-[#4ade80] hover:opacity-80"
                    >
                      View All ({media.length})
                    </button>
                  </div>
                  {media.length > 0 ? (
                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                      {media.slice(0, 12).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onOpenMedia(media, item, item.isDeleted)}
                          className="relative aspect-square rounded-xl overflow-hidden bg-[#e9f2ec] dark:bg-[#16231c] shadow-sm"
                        >
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                          {item.type === 'video' && (
                            <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-black/65 flex items-center justify-center">
                              <Play className="w-2.5 h-2.5 text-white fill-white" />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-[#64748b] dark:text-[#98afa0] py-4 text-center">
                      No media in Gallery yet
                    </p>
                  )}
                </section>

                {/* Live App Controls */}
                <section className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-4 sm:p-5 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-sm text-[#0ea832] dark:text-[#4ade80] flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4" />
                      Gallery Controls
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateConfig(DEFAULT_ADMIN_CONFIG);
                        onNotify('Reset to defaults');
                      }}
                      className="btn-3d-card inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f1f6f3] dark:bg-[#1b2c22] text-[11px] font-bold"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] dark:text-[#98afa0] mb-1">
                        App Tagline
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={config.tagline}
                        onChange={(e) => onUpdateConfig({ tagline: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#f4f8f5] dark:bg-[#1a2921] border border-[#d6e4da] dark:border-[#2a4033] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] dark:text-[#98afa0] mb-1">
                        HD Banner Title
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={config.hdBannerTitle}
                        onChange={(e) => onUpdateConfig({ hdBannerTitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#f4f8f5] dark:bg-[#1a2921] border border-[#d6e4da] dark:border-[#2a4033] text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569] dark:text-[#98afa0] mb-1">
                      HD Banner Subtitle
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={config.hdBannerSubtitle}
                      onChange={(e) => onUpdateConfig({ hdBannerSubtitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#f4f8f5] dark:bg-[#1a2921] border border-[#d6e4da] dark:border-[#2a4033] text-sm"
                    />
                  </div>

                  <div className="space-y-3 pt-2 border-t border-[#edf4ef] dark:border-[#1f3127]">
                    {[
                      {
                        label: 'Show HD Enhance Banner',
                        checked: config.showHdBanner,
                        onToggle: () => onUpdateConfig({ showHdBanner: !config.showHdBanner }),
                      },
                      {
                        label: 'Rotating Red Border Animation',
                        checked: config.hdBorderAnimation,
                        onToggle: () => onUpdateConfig({ hdBorderAnimation: !config.hdBorderAnimation }),
                      },
                      {
                        label: 'Enable AI Photo Enhancer',
                        checked: config.enhancerEnabled,
                        onToggle: () => onUpdateConfig({ enhancerEnabled: !config.enhancerEnabled }),
                      },
                      {
                        label: 'Maintenance Mode',
                        checked: config.maintenanceMode,
                        onToggle: () => onUpdateConfig({ maintenanceMode: !config.maintenanceMode }),
                      },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-sm">{item.label}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.checked}
                          onClick={item.onToggle}
                          className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
                            item.checked ? 'bg-[#16b83e]' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                              item.checked ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[#edf4ef] dark:border-[#1f3127] flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={counts.deleted === 0}
                      onClick={onEmptyTrash}
                      className="btn-3d-card inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 text-xs font-bold disabled:opacity-40 disabled:shadow-none"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Empty Trash
                    </button>
                  </div>
                </section>
              </>
            ) : (
              /* Full Gallery Media Browser inside Admin Panel */
              <section className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {filterOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMediaFilter(opt.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold tabular-nums transition-colors ${
                        mediaFilter === opt.id
                          ? 'btn-3d-green bg-gradient-to-b from-[#2be057] to-[#0ca12d] text-white'
                          : 'btn-3d-card bg-white dark:bg-[#131e18] text-[#475569] dark:text-[#cbd5e1] border border-[#dceade] dark:border-[#243b2c]'
                      }`}
                    >
                      {opt.label} ({opt.count})
                    </button>
                  ))}
                </div>

                {filteredMedia.length > 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                    {filteredMedia.map((item) => (
                      <div
                        key={item.id}
                        className="group relative aspect-square rounded-2xl overflow-hidden bg-[#e9f2ec] dark:bg-[#16231c] shadow-sm border border-white/60 dark:border-white/[0.06]"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenMedia(filteredMedia, item, mediaFilter === 'trash')}
                          className="w-full h-full block"
                          aria-label={item.name}
                        >
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </button>

                        {item.type === 'video' && (
                          <span className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-semibold tabular-nums">
                            <Play className="w-2.5 h-2.5 fill-white" />
                            {formatDuration(item.duration)}
                          </span>
                        )}
                        {item.isEnhanced && (
                          <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#0ea832]/90 text-white text-[9px] font-extrabold">
                            HD
                          </span>
                        )}
                        {item.isFavorite && !item.isDeleted && (
                          <span className="pointer-events-none absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/45 flex items-center justify-center">
                            <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
                          </span>
                        )}

                        <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          {item.isDeleted && (
                            <button
                              type="button"
                              onClick={() => onRestoreMedia(item.id)}
                              aria-label="Restore"
                              className="w-6 h-6 rounded-full bg-[#0ea832] text-white flex items-center justify-center shadow"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteMedia(item.id, item.isDeleted)}
                            aria-label={item.isDeleted ? 'Delete forever' : 'Move to trash'}
                            className="w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-[22px] bg-white/85 dark:bg-[#131e18]/85 border border-[#dceade] dark:border-[#243b2c] py-12 px-4 text-center">
                    <ImageIcon className="w-9 h-9 text-[#16b83e]/50 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-[#475569] dark:text-[#98afa0]">
                      No items in this view
                    </p>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
