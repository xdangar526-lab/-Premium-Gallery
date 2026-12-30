import React, { useState } from 'react';
import {
  Camera,
  Download,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  MessageCircle,
  MoreVertical,
  Pencil,
  Smartphone,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import type { Album, CategoryId, MediaItemMeta } from '../types/gallery';

interface AlbumsViewProps {
  media: MediaItemMeta[];
  albums: Album[];
  counts: Record<CategoryId, number>;
  onOpenCategory: (category: CategoryId) => void;
  onOpenAlbum: (album: Album) => void;
  onCreateAlbum: () => void;
  onRenameAlbum: (album: Album) => void;
  onDeleteAlbum: (album: Album) => void;
}

export function AlbumsView({
  media,
  albums,
  counts,
  onOpenCategory,
  onOpenAlbum,
  onCreateAlbum,
  onRenameAlbum,
  onDeleteAlbum,
}: AlbumsViewProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const activeMedia = media.filter((m) => !m.isDeleted);

  const getCover = (filterFn: (m: MediaItemMeta) => boolean) => {
    return activeMedia.find(filterFn)?.thumbnailUrl;
  };

  const smartFolders: Array<{
    id: CategoryId;
    label: string;
    count: number;
    cover?: string;
    tint: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'all',
      label: 'All Media',
      count: counts.all,
      cover: activeMedia[0]?.thumbnailUrl,
      tint: 'bg-[#e6f7ea] dark:bg-[#142c1c] text-[#0ea832]',
      icon: <ImageIcon className="w-6 h-6" />,
    },
    {
      id: 'camera',
      label: 'Camera',
      count: counts.camera,
      cover: getCover((m) => m.category === 'camera'),
      tint: 'bg-[#fff4d4] dark:bg-[#2f2612] text-[#d97706]',
      icon: <Camera className="w-6 h-6" />,
    },
    {
      id: 'videos',
      label: 'Videos',
      count: counts.videos,
      cover: getCover((m) => m.type === 'video'),
      tint: 'bg-[#ffe4ec] dark:bg-[#331a23] text-[#e11d48]',
      icon: <Video className="w-6 h-6" />,
    },
    {
      id: 'screenshots',
      label: 'Screenshots',
      count: counts.screenshots,
      cover: getCover((m) => m.category === 'screenshots'),
      tint: 'bg-[#e0f2fe] dark:bg-[#122838] text-[#0284c7]',
      icon: <Smartphone className="w-6 h-6" />,
    },
    {
      id: 'downloads',
      label: 'Downloads',
      count: counts.downloads,
      cover: getCover((m) => m.category === 'downloads'),
      tint: 'bg-[#dcfaf0] dark:bg-[#122e24] text-[#059669]',
      icon: <Download className="w-6 h-6" />,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp Media',
      count: counts.whatsapp,
      cover: getCover((m) => m.category === 'whatsapp'),
      tint: 'bg-[#e3fad8] dark:bg-[#172e19] text-[#16a34a]',
      icon: <MessageCircle className="w-6 h-6" />,
    },
    {
      id: 'gifs',
      label: 'GIFs',
      count: counts.gifs,
      cover: getCover((m) => m.type === 'gif'),
      tint: 'bg-[#f1e6ff] dark:bg-[#281b3a] text-[#7c3aed]',
      icon: <span className="text-xs font-extrabold">GIF</span>,
    },
    {
      id: 'enhanced',
      label: 'AI Enhanced',
      count: counts.enhanced,
      cover: getCover((m) => Boolean(m.isEnhanced)),
      tint: 'bg-[#e5f9e7] dark:bg-[#142d1a] text-[#0ea832]',
      icon: <Sparkles className="w-6 h-6" />,
    },
    {
      id: 'deleted',
      label: 'Recently Deleted',
      count: counts.deleted,
      cover: media.find((m) => m.isDeleted)?.thumbnailUrl,
      tint: 'bg-[#eef0f5] dark:bg-[#1f262d] text-[#64748b]',
      icon: <Trash2 className="w-6 h-6" />,
    },
  ];

  return (
    <div className="min-h-screen gallery-canvas pb-28">
      <header className="sticky top-0 z-30 bg-white/[0.94] dark:bg-[#0d1611]/[0.94] border-b border-[#e2ece5] dark:border-[#1f3025] pt-safe">
        <div className="mx-auto max-w-6xl px-4 md:px-6 h-14 flex items-center justify-between">
          <h1 className="font-display font-bold text-[22px]">Folders & Albums</h1>
          <button
            type="button"
            onClick={onCreateAlbum}
            className="btn-3d-green inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#2be057] to-[#0ca12d] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            New Album
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 md:px-6 pt-5 space-y-7">
        {/* Custom Albums */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-[16px] text-[#0f172a] dark:text-[#f1f5f9]">
              My Albums
            </h2>
            <span className="text-xs text-[#64748b] dark:text-[#94a3b8] tabular-nums">
              {albums.length}
            </span>
          </div>

          {albums.length === 0 ? (
            <button
              type="button"
              onClick={onCreateAlbum}
              className="w-full rounded-2xl border-2 border-dashed border-[#cde6d3] dark:border-[#243d2d] p-6 flex flex-col items-center justify-center text-center hover:bg-[#f4fbf6] dark:hover:bg-[#132018] transition"
            >
              <FolderPlus className="w-7 h-7 text-[#16b83e] dark:text-[#4ade80] mb-2" />
              <div className="font-semibold text-sm">Create your first album</div>
              <div className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-0.5">
                Organize trips, family moments, or enhanced favorites
              </div>
            </button>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {albums.map((album) => {
                const itemsInAlbum = activeMedia.filter((m) => m.albumIds.includes(album.id));
                const cover = itemsInAlbum[0]?.thumbnailUrl;
                return (
                  <div
                    key={album.id}
                    className="relative group rounded-[18px] bg-[#f7fbf8] dark:bg-[#132019] border border-[#e3efe6] dark:border-[#21352a] overflow-hidden shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenAlbum(album)}
                      className="w-full text-left block"
                    >
                      <div className="aspect-[4/3] w-full bg-[#e9f5ec] dark:bg-[#1b2e22] flex items-center justify-center overflow-hidden">
                        {cover ? (
                          <img
                            src={cover}
                            alt={album.name}
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <Folder className="w-10 h-10 text-[#16b83e]/50" />
                        )}
                      </div>
                      <div className="px-3 py-2.5 pr-9">
                        <div className="font-semibold text-sm truncate">{album.name}</div>
                        <div className="text-[11px] text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                          {itemsInAlbum.length} {itemsInAlbum.length === 1 ? 'item' : 'items'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={`Album options for ${album.name}`}
                      onClick={() => setOpenMenuId(openMenuId === album.id ? null : album.id)}
                      className="absolute bottom-2 right-1.5 w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {openMenuId === album.id && (
                      <div className="absolute bottom-11 right-2 w-36 rounded-xl bg-white dark:bg-[#1a2b22] shadow-xl border border-[#e3ede6] dark:border-[#2a4033] py-1 z-30">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onRenameAlbum(album);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-semibold flex items-center gap-2 hover:bg-[#effaf2] dark:hover:bg-[#233a2c]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onDeleteAlbum(album);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-semibold text-[#e11d48] flex items-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Smart Folders */}
        <section>
          <h2 className="font-display font-bold text-[16px] text-[#0f172a] dark:text-[#f1f5f9] mb-3">
            Smart Folders
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {smartFolders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => onOpenCategory(folder.id)}
                className="btn-3d-card group rounded-[18px] bg-[#f7fbf8] dark:bg-[#132019] border border-white/70 dark:border-[#21352a] overflow-hidden text-left"
              >
                <div className={`aspect-[4/3] w-full flex items-center justify-center overflow-hidden ${folder.tint}`}>
                  {folder.cover ? (
                    <img
                      src={folder.cover}
                      alt={folder.label}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    folder.icon
                  )}
                </div>
                <div className="px-3 py-2.5">
                  <div className="font-semibold text-sm truncate">{folder.label}</div>
                  <div className="text-[11px] text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                    {folder.count} {folder.count === 1 ? 'item' : 'items'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
