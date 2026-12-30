import React, { useEffect, useState } from 'react';
import { FolderPlus, Search, X } from 'lucide-react';
import type { Album, MediaItemMeta } from '../types/gallery';
import { formatShortDate, getCategoryLabel } from '../lib/mediaUtils';

export function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#131e18] text-[#11181c] dark:text-[#eef5f0] p-5 pb-safe shadow-2xl animate-sheet-up border border-[#e6efe9] dark:border-[#23362b]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold font-display">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-[#f1f6f3] dark:bg-[#1d2d24] text-[#334155] dark:text-[#cbd5e1] hover:bg-[#e4efe7] dark:hover:bg-[#253b2f] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function AlbumNameModal({
  title,
  initialName = '',
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  initialName?: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    onClose();
  };

  return (
    <ModalShell title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Album name (e.g. Travel, Family)"
          maxLength={48}
          autoFocus
          className="w-full px-4 py-3 rounded-2xl bg-[#f4f8f5] dark:bg-[#1a2921] border border-[#dce8df] dark:border-[#2a4033] text-[15px] focus:outline-none focus:ring-2 focus:ring-[#16b83e]"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#475569] dark:text-[#cbd5e1] hover:bg-[#f1f5f3] dark:hover:bg-[#1d2d24]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#16b83e] hover:bg-[#139f35] disabled:opacity-45 text-white transition-colors"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function MoveToAlbumModal({
  albums,
  count,
  onClose,
  onMove,
  onCreateNew,
}: {
  albums: Album[];
  count: number;
  onClose: () => void;
  onMove: (albumId: string) => void;
  onCreateNew: (name: string) => void;
}) {
  const [newName, setNewName] = useState('');

  return (
    <ModalShell title={`Move ${count} ${count === 1 ? 'item' : 'items'} to Album`} onClose={onClose}>
      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
        {albums.length === 0 ? (
          <p className="text-sm text-[#64748b] dark:text-[#94a3b8] py-4 text-center">
            No custom albums yet. Create one below.
          </p>
        ) : (
          albums.map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => {
                onMove(album.id);
                onClose();
              }}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#f4f8f5] dark:bg-[#1a2921] hover:bg-[#e5f5ea] dark:hover:bg-[#21382a] transition text-left"
            >
              <span className="font-semibold text-sm">{album.name}</span>
              <span className="text-xs font-medium text-[#16a34a] dark:text-[#4ade80]">Move</span>
            </button>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = newName.trim();
          if (!trimmed) return;
          onCreateNew(trimmed);
          setNewName('');
          onClose();
        }}
        className="mt-4 pt-4 border-t border-[#e8f0ea] dark:border-[#24362c] flex items-center gap-2"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Or create new album..."
          maxLength={48}
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#f4f8f5] dark:bg-[#1a2921] border border-[#dce8df] dark:border-[#2a4033] text-sm focus:outline-none focus:ring-2 focus:ring-[#16b83e]"
        />
        <button
          type="submit"
          disabled={!newName.trim()}
          className="px-3.5 py-2.5 rounded-xl bg-[#16b83e] disabled:opacity-45 text-white text-sm font-semibold flex items-center gap-1.5 shrink-0"
        >
          <FolderPlus className="w-4 h-4" />
          Add
        </button>
      </form>
    </ModalShell>
  );
}

export function ConfirmModal({
  title,
  message,
  confirmLabel,
  destructive = false,
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalShell title={title} onClose={onClose}>
      <p className="text-sm text-[#475569] dark:text-[#a7b9ae] leading-relaxed mb-5">{message}</p>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#475569] dark:text-[#cbd5e1] hover:bg-[#f1f5f3] dark:hover:bg-[#1d2d24]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-colors ${
            destructive
              ? 'bg-[#e11d48] hover:bg-[#be123c]'
              : 'bg-[#16b83e] hover:bg-[#139f35]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

export function SearchModal({
  media,
  onClose,
  onOpenItem,
}: {
  media: MediaItemMeta[];
  onClose: () => void;
  onOpenItem: (item: MediaItemMeta) => void;
}) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim().toLowerCase();

  const matches = media
    .filter((m) => !m.isDeleted)
    .filter((m) => {
      if (!trimmed) return true;
      return (
        m.name.toLowerCase().includes(trimmed) ||
        getCategoryLabel(m.category).toLowerCase().includes(trimmed) ||
        m.type.toLowerCase().includes(trimmed) ||
        (m.isEnhanced && 'enhanced hd'.includes(trimmed))
      );
    })
    .slice(0, 36);

  return (
    <ModalShell title="Search Gallery" onClose={onClose}>
      <div className="relative mb-4">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748b]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search filename, Camera, WhatsApp, GIF, HD..."
          autoFocus
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#f4f8f5] dark:bg-[#1a2921] border border-[#dce8df] dark:border-[#2a4033] text-sm focus:outline-none focus:ring-2 focus:ring-[#16b83e]"
        />
      </div>

      {matches.length === 0 ? (
        <p className="text-sm text-[#64748b] dark:text-[#94a3b8] text-center py-8">
          {media.filter((m) => !m.isDeleted).length === 0
            ? 'Your gallery is empty. Import photos or videos to search them.'
            : 'No matching photos or videos found.'}
        </p>
      ) : (
        <div className="space-y-1.5 max-h-[55vh] overflow-y-auto pr-1">
          {matches.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onClose();
                onOpenItem(item);
              }}
              className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-[#f1f7f3] dark:hover:bg-[#1d2d24] transition text-left"
            >
              <img
                src={item.thumbnailUrl}
                alt={item.name}
                className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#e9f0ec] dark:bg-[#1a2921]"
              />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm truncate">{item.name}</div>
                <div className="text-xs text-[#64748b] dark:text-[#94a3b8] flex items-center gap-1.5">
                  <span>{getCategoryLabel(item.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatShortDate(item.createdAt)}</span>
                  {item.isEnhanced && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#16a34a] font-semibold">HD</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </ModalShell>
  );
}
