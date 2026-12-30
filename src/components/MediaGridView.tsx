import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  CheckSquare,
  Download,
  FolderInput,
  Heart,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { GridSize, MediaItemMeta, SortOption } from '../types/gallery';
import { formatDuration, isLowQualityPhoto } from '../lib/mediaUtils';

interface MediaGridViewProps {
  title: string;
  items: MediaItemMeta[];
  gridSize: GridSize;
  sortBy: SortOption;
  isTrash?: boolean;
  showBack?: boolean;
  onBack?: () => void;
  onChangeSort: (sort: SortOption) => void;
  onOpenItem: (item: MediaItemMeta) => void;
  onToggleFavoriteMany: (ids: string[]) => void;
  onMoveMany: (ids: string[]) => void;
  onDeleteMany: (ids: string[]) => void;
  onRestoreMany?: (ids: string[]) => void;
  onEmptyTrash?: () => void;
  onDownloadMany: (ids: string[]) => void;
  onEnhanceMany: (ids: string[]) => void;
}

const SORT_LABELS: Record<SortOption, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  name: 'Name A–Z',
  largest: 'Largest',
};

const GRID_CLASS_MAP: Record<GridSize, string> = {
  2: 'grid-cols-2 gap-2.5',
  3: 'grid-cols-3 gap-1.5 sm:gap-2',
  4: 'grid-cols-4 gap-1 sm:gap-1.5',
  5: 'grid-cols-5 gap-1',
};

export function MediaGridView({
  title,
  items,
  gridSize,
  sortBy,
  isTrash = false,
  showBack = true,
  onBack,
  onChangeSort,
  onOpenItem,
  onToggleFavoriteMany,
  onMoveMany,
  onDeleteMany,
  onRestoreMany,
  onEmptyTrash,
  onDownloadMany,
  onEnhanceMany,
}: MediaGridViewProps) {
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortOpen, setSortOpen] = useState(false);

  const selectedArray = useMemo(() => Array.from(selectedIds), [selectedIds]);
  const selectedPhotos = useMemo(
    () => items.filter((i) => selectedIds.has(i.id) && i.type === 'photo'),
    [items, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  return (
    <div className="min-h-screen gallery-canvas pb-32">
      {/* Compact Sticky App Bar */}
      <header className="sticky top-0 z-30 bg-white/[0.94] dark:bg-[#0d1611]/[0.94] border-b border-[#e2ece5] dark:border-[#1f3025] pt-safe">
        <div className="mx-auto max-w-6xl px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {showBack && onBack && (
              <button
                type="button"
                onClick={selectMode ? clearSelection : onBack}
                aria-label={selectMode ? 'Cancel selection' : 'Go back'}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#eff6f1] dark:hover:bg-[#19281f] shrink-0"
              >
                {selectMode ? <X className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-display font-bold text-[18px] leading-tight truncate">
                {selectMode ? `${selectedIds.size} selected` : title}
              </h1>
              {!selectMode && (
                <p className="text-[11px] text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                  {isTrash && items.length > 0 ? ' · Tap to restore or delete permanently' : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 relative">
            {selectMode ? (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#0ea832] dark:text-[#4ade80] bg-[#ebfaee] dark:bg-[#152d1c] whitespace-nowrap"
              >
                {selectedIds.size === items.length ? 'Clear All' : 'Select All'}
              </button>
            ) : (
              <>
                {items.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSortOpen((v) => !v)}
                      aria-label="Sort items"
                      className="inline-flex items-center gap-1 px-2.5 h-9 rounded-xl text-xs font-semibold text-[#334155] dark:text-[#cbd5e1] hover:bg-[#eff6f1] dark:hover:bg-[#19281f]"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{SORT_LABELS[sortBy]}</span>
                    </button>
                    {sortOpen && (
                      <div className="absolute right-10 top-11 w-40 rounded-2xl bg-white dark:bg-[#15221a] shadow-xl border border-[#e3ede6] dark:border-[#24382c] py-1 z-40">
                        {(Object.keys(SORT_LABELS) as SortOption[]).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              onChangeSort(opt);
                              setSortOpen(false);
                            }}
                            className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center justify-between hover:bg-[#effaf2] dark:hover:bg-[#1e3226] ${
                              sortBy === opt ? 'text-[#0ea832] dark:text-[#4ade80]' : ''
                            }`}
                          >
                            {SORT_LABELS[opt]}
                            {sortBy === opt && <Check className="w-3.5 h-3.5" />}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectMode(true)}
                      aria-label="Select multiple"
                      className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[#eff6f1] dark:hover:bg-[#19281f]"
                    >
                      <CheckSquare className="w-[18px] h-[18px]" />
                    </button>
                  </>
                )}
                {isTrash && items.length > 0 && onEmptyTrash && (
                  <button
                    type="button"
                    onClick={onEmptyTrash}
                    className="px-2.5 h-9 rounded-xl text-xs font-bold text-[#e11d48] hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
                  >
                    Empty
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Media Grid */}
      <main className="mx-auto max-w-6xl px-2.5 sm:px-6 pt-3">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-24 px-6">
            <div className="w-16 h-16 rounded-3xl bg-[#eefaf1] dark:bg-[#162a1d] text-[#16b83e]/75 dark:text-[#4ade80]/75 flex items-center justify-center mb-3.5">
              {isTrash ? <Trash2 className="w-8 h-8" /> : <ImageIcon className="w-8 h-8" />}
            </div>
            <h2 className="font-display font-bold text-base text-[#334155] dark:text-[#cbd5e1]">
              {isTrash ? 'Recently Deleted is Empty' : `No items in ${title}`}
            </h2>
          </div>
        ) : (
          <div className={`grid ${GRID_CLASS_MAP[gridSize]}`}>
            {items.map((item) => {
              const isSelected = selectedIds.has(item.id);
              const lowRes = item.type === 'photo' && isLowQualityPhoto(item.width, item.height);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (selectMode) {
                      toggleSelect(item.id);
                    } else {
                      onOpenItem(item);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (!selectMode) setSelectMode(true);
                    toggleSelect(item.id);
                  }}
                  className={`group relative aspect-square rounded-[12px] overflow-hidden bg-[#edf3ef] dark:bg-[#16231c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16b83e] transition-transform ${
                    isSelected ? 'ring-[3px] ring-[#16b83e] scale-[0.95]' : ''
                  }`}
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />

                  {selectMode && (
                    <span
                      className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors ${
                        isSelected
                          ? 'bg-[#16b83e] border-white text-white'
                          : 'bg-black/35 border-white/90 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    </span>
                  )}

                  {!selectMode && item.isFavorite && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/45 flex items-center justify-center">
                      <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
                    </span>
                  )}

                  {item.type === 'video' && (
                    <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold tabular-nums">
                      <Play className="w-2.5 h-2.5 fill-white" />
                      {formatDuration(item.duration)}
                    </span>
                  )}

                  {item.type === 'gif' && (
                    <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#7c3aed]/90 text-white text-[9px] font-extrabold">
                      GIF
                    </span>
                  )}

                  {item.isEnhanced ? (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#0ea832]/90 text-white text-[9px] font-extrabold">
                      HD
                    </span>
                  ) : (
                    lowRes &&
                    gridSize <= 3 &&
                    !isTrash && (
                      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/55 text-white/90 text-[9px] font-semibold">
                        SD
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* Multi-select Action Bar */}
      {selectMode && selectedArray.length > 0 && (
        <div className="fixed bottom-20 left-3 right-3 z-40 animate-sheet-up">
          <div className="mx-auto max-w-lg rounded-2xl bg-[#101c15] text-white shadow-2xl px-2 py-2 flex items-center justify-around gap-1">
            {isTrash ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreMany?.(selectedArray);
                    clearSelection();
                  }}
                  className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl hover:bg-white/10 text-[#4ade80] text-[11px] font-semibold"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMany(selectedArray);
                    clearSelection();
                  }}
                  className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl hover:bg-white/10 text-rose-400 text-[11px] font-semibold"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Forever
                </button>
              </>
            ) : (
              <>
                {selectedPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onEnhanceMany(selectedPhotos.map((p) => p.id));
                      clearSelection();
                    }}
                    className="flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-[#4ade80] text-[10px] font-semibold"
                  >
                    <Wand2 className="w-4 h-4" />
                    Enhance
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onToggleFavoriteMany(selectedArray);
                    clearSelection();
                  }}
                  className="flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-[10px] font-semibold"
                >
                  <Heart className="w-4 h-4" />
                  Favorite
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onMoveMany(selectedArray);
                    clearSelection();
                  }}
                  className="flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-[10px] font-semibold"
                >
                  <FolderInput className="w-4 h-4" />
                  Move
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDownloadMany(selectedArray);
                    clearSelection();
                  }}
                  className="flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-[10px] font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMany(selectedArray);
                    clearSelection();
                  }}
                  className="flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-rose-400 text-[10px] font-semibold"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
