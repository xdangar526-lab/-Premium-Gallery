import React, { useEffect, useState } from 'react';
import {
  FolderCheck,
  Grid,
  HardDrive,
  Lock,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import type { GallerySettings, GridSize, MediaItemMeta, SortOption } from '../types/gallery';
import { formatBytes } from '../lib/mediaUtils';

interface SettingsViewProps {
  settings: GallerySettings;
  media: MediaItemMeta[];
  onUpdateSettings: (patch: Partial<GallerySettings>) => void;
  onEmptyTrash: () => void;
  onClearLibrary: () => void;
  onRequestPermission: () => void;
}

const SORT_OPTIONS: Array<{ id: SortOption; label: string }> = [
  { id: 'newest', label: 'Newest First' },
  { id: 'oldest', label: 'Oldest First' },
  { id: 'name', label: 'Name (A–Z)' },
  { id: 'largest', label: 'Largest Size' },
];

export function SettingsView({
  settings,
  media,
  onUpdateSettings,
  onEmptyTrash,
  onClearLibrary,
  onRequestPermission,
}: SettingsViewProps) {
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setQuota({ usage: est.usage || 0, quota: est.quota || 0 });
        })
        .catch(() => {});
    }
  }, [media.length]);

  const photosBytes = media
    .filter((m) => !m.isDeleted && m.type !== 'video')
    .reduce((sum, m) => sum + m.size, 0);
  const videosBytes = media
    .filter((m) => !m.isDeleted && m.type === 'video')
    .reduce((sum, m) => sum + m.size, 0);
  const enhancedBytes = media
    .filter((m) => !m.isDeleted && m.isEnhanced)
    .reduce((sum, m) => sum + m.size, 0);
  const trashBytes = media
    .filter((m) => m.isDeleted)
    .reduce((sum, m) => sum + m.size, 0);
  const totalBytes = photosBytes + videosBytes + trashBytes;

  return (
    <div className="min-h-screen gallery-canvas pb-28">
      <header className="sticky top-0 z-30 bg-white/[0.94] dark:bg-[#0d1611]/[0.94] border-b border-[#e2ece5] dark:border-[#1f3025] pt-safe">
        <div className="mx-auto max-w-3xl px-4 md:px-6 h-14 flex items-center">
          <h1 className="font-display font-bold text-[22px]">Settings</h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 md:px-6 pt-5 space-y-5">
        {/* Appearance & Display */}
        <section className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-4 space-y-4 shadow-sm">
          <h2 className="font-display font-bold text-sm text-[#0ea832] dark:text-[#4ade80] flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4" />
            Display & Sorting
          </h2>

          {/* Theme Switch */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {settings.theme === 'dark' ? (
                <Moon className="w-5 h-5 text-[#4ade80]" />
              ) : (
                <Sun className="w-5 h-5 text-[#f59e0b]" />
              )}
              <div>
                <div className="font-semibold text-sm">Theme</div>
                <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                  {settings.theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </div>
              </div>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-[#f1f6f3] dark:bg-[#1b2c22]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  settings.theme === 'light'
                    ? 'bg-white text-[#0f172a] shadow-sm'
                    : 'text-[#64748b] dark:text-[#98afa0]'
                }`}
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  settings.theme === 'dark'
                    ? 'bg-[#16b83e] text-white shadow-sm'
                    : 'text-[#64748b] dark:text-[#98afa0]'
                }`}
              >
                Dark
              </button>
            </div>
          </div>

          {/* Sort Order */}
          <div className="pt-3 border-t border-[#edf4ef] dark:border-[#1f3127] flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-sm">Gallery Sorting</div>
              <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                Default order across all folders
              </div>
            </div>
            <select
              value={settings.sortBy}
              onChange={(e) => onUpdateSettings({ sortBy: e.target.value as SortOption })}
              aria-label="Gallery sorting"
              className="px-3 py-2 rounded-xl bg-[#f1f6f3] dark:bg-[#1b2c22] border border-[#dce8df] dark:border-[#2a4033] text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#16b83e]"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Grid Size */}
          <div className="pt-3 border-t border-[#edf4ef] dark:border-[#1f3127] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Grid className="w-5 h-5 text-[#16a34a] dark:text-[#4ade80]" />
              <div>
                <div className="font-semibold text-sm">Grid Size</div>
                <div className="text-xs text-[#64748b] dark:text-[#98afa0] tabular-nums">
                  {settings.gridSize} columns per row
                </div>
              </div>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-[#f1f6f3] dark:bg-[#1b2c22] self-start sm:self-auto">
              {([2, 3, 4, 5] as GridSize[]).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => onUpdateSettings({ gridSize: col })}
                  className={`w-10 py-1.5 rounded-lg text-xs font-bold tabular-nums transition ${
                    settings.gridSize === col
                      ? 'bg-[#16b83e] text-white shadow-sm'
                      : 'text-[#475569] dark:text-[#98afa0]'
                  }`}
                >
                  {col}
                </button>
              ))}
            </div>
          </div>

          {/* Auto-Categorize */}
          <div className="pt-3 border-t border-[#edf4ef] dark:border-[#1f3127] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FolderCheck className="w-5 h-5 text-[#0ea5e9]" />
              <div>
                <div className="font-semibold text-sm">Auto-Organize Categories</div>
                <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                  Detect Camera, WhatsApp, Downloads, Screenshots, GIFs
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoCategorize}
              onClick={() => onUpdateSettings({ autoCategorize: !settings.autoCategorize })}
              className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
                settings.autoCategorize ? 'bg-[#16b83e]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  settings.autoCategorize ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Storage Information */}
        <section className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-4 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#0ea832] dark:text-[#4ade80] flex items-center gap-2">
              <HardDrive className="w-4 h-4" />
              Storage Information
            </h2>
            <span className="text-xs font-bold tabular-nums">{formatBytes(totalBytes)}</span>
          </div>

          {/* Storage Bar */}
          {quota && quota.quota > 0 && (
            <div className="space-y-1.5">
              <div className="h-2.5 rounded-full bg-[#edf4ef] dark:bg-[#1e3126] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#22c55e] to-[#0ea832]"
                  style={{
                    width: `${Math.min(100, Math.max(totalBytes > 0 ? 2 : 0, (quota.usage / quota.quota) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-[#64748b] dark:text-[#98afa0] tabular-nums">
                <span>Browser storage used: {formatBytes(quota.usage)}</span>
                <span>Available quota: {formatBytes(quota.quota)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            {[
              { label: 'Photos & GIFs', bytes: photosBytes },
              { label: 'Videos', bytes: videosBytes },
              { label: 'AI Enhanced', bytes: enhancedBytes },
              { label: 'Trash', bytes: trashBytes },
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-2xl bg-[#f5faf6] dark:bg-[#18271f] p-3"
              >
                <div className="text-[11px] text-[#64748b] dark:text-[#98afa0]">{row.label}</div>
                <div className="font-display font-bold text-sm mt-0.5 tabular-nums">
                  {formatBytes(row.bytes)}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#edf4ef] dark:border-[#1f3127]">
            <button
              type="button"
              disabled={trashBytes === 0}
              onClick={onEmptyTrash}
              className="btn-3d-card inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 text-xs font-bold disabled:opacity-40 disabled:shadow-none"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Empty Trash
            </button>
            <button
              type="button"
              disabled={media.length === 0}
              onClick={onClearLibrary}
              className="btn-3d-card inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f1f6f3] dark:bg-[#1b2c22] text-[#475569] dark:text-[#cbd5e1] text-xs font-bold disabled:opacity-40 disabled:shadow-none"
            >
              Clear Local Library
            </button>
          </div>
        </section>

        {/* Privacy Settings */}
        <section className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-4 space-y-4 shadow-sm">
          <h2 className="font-display font-bold text-sm text-[#0ea832] dark:text-[#4ade80] flex items-center gap-2">
            <Shield className="w-4 h-4" />
            Privacy & Permissions
          </h2>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-[#16a34a] dark:text-[#4ade80]" />
              <div>
                <div className="font-semibold text-sm">On-Device AI Processing Only</div>
                <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                  Never send private photos to external servers
                </div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#0ea832] dark:text-[#4ade80] shrink-0">
              Always On
            </span>
          </div>

          <div className="pt-3 border-t border-[#edf4ef] dark:border-[#1f3127] flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-sm">Confirm Before External Share</div>
              <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                Require explicit consent before opening device share sheet
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.askBeforeExternalShare}
              onClick={() =>
                onUpdateSettings({ askBeforeExternalShare: !settings.askBeforeExternalShare })
              }
              className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
                settings.askBeforeExternalShare ? 'bg-[#16b83e]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  settings.askBeforeExternalShare ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="pt-3 border-t border-[#edf4ef] dark:border-[#1f3127] flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-sm">Media Access Permission</div>
              <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                {settings.permissionGranted ? 'Allowed' : 'Android storage permission'}
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestPermission}
              className="btn-3d-card px-4 py-2 rounded-xl bg-[#e9f9ed] dark:bg-[#152d1c] text-[#0ea832] dark:text-[#4ade80] text-xs font-bold shrink-0 border border-[#cdeed4] dark:border-[#24472f]"
            >
              {settings.permissionGranted ? 'Refresh' : 'Allow'}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
