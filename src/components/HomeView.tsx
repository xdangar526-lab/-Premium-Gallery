import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Clock,
  FolderPlus,
  Heart,
  Image as ImageIcon,
  MoreVertical,
  Play,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { CategoryId, MediaItemMeta } from '../types/gallery';
import type { AdminConfig } from '../types/admin';
import {
  AssetIcon,
  DownloadsIcon,
  GalleryBrandIcon,
  GENERATED_ASSETS,
  GifIcon,
  WhatsAppIcon,
} from './CategoryIcons';
import { formatDuration } from '../lib/mediaUtils';

interface HomeViewProps {
  media: MediaItemMeta[];
  counts: Record<CategoryId, number>;
  albumsCount: number;
  adminConfig: AdminConfig;
  onOpenCategory: (category: CategoryId) => void;
  onOpenAlbums: () => void;
  onOpenEnhancer: () => void;
  onOpenSearch: () => void;
  onCaptureCamera: () => void;
  onCreateAlbum: () => void;
  onOpenMedia: (item: MediaItemMeta) => void;
  onUnlockAdmin: () => void;
}

export function HomeView({
  media,
  counts,
  albumsCount,
  adminConfig,
  onOpenCategory,
  onOpenAlbums,
  onOpenEnhancer,
  onOpenSearch,
  onCaptureCamera,
  onCreateAlbum,
  onOpenMedia,
  onUnlockAdmin,
}: HomeViewProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Ref-based secret 3-loop gesture around the HD Enhance rotating red border
  const [traceLoops, setTraceLoops] = useState(0);
  const traceRef = useRef<{
    active: boolean;
    pointerId: number | null;
    cx: number;
    cy: number;
    minRadius: number;
    lastAngle: number;
    totalAngle: number;
    lastLoop: number;
    didTrace: boolean;
    unlocked: boolean;
  }>({
    active: false,
    pointerId: null,
    cx: 0,
    cy: 0,
    minRadius: 28,
    lastAngle: 0,
    totalAngle: 0,
    lastLoop: 0,
    didTrace: false,
    unlocked: false,
  });

  const handleBorderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    traceRef.current = {
      active: true,
      pointerId: e.pointerId,
      cx,
      cy,
      minRadius: Math.min(28, Math.min(rect.width, rect.height) * 0.25),
      lastAngle: Math.atan2(e.clientY - cy, e.clientX - cx),
      totalAngle: 0,
      lastLoop: 0,
      didTrace: false,
      unlocked: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues
    }
  };

  const handleBorderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = traceRef.current;
    if (!st.active || st.pointerId !== e.pointerId || st.unlocked) return;

    const dx = e.clientX - st.cx;
    const dy = e.clientY - st.cy;
    // Ignore tiny center taps; measure tracing moving around the border
    if (Math.hypot(dx, dy) < st.minRadius) return;

    const angle = Math.atan2(dy, dx);
    let delta = angle - st.lastAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;

    if (Math.abs(delta) > 0.01 && Math.abs(delta) < 1.2) {
      st.totalAngle += Math.abs(delta);
      st.lastAngle = angle;

      if (st.totalAngle > 0.75) {
        st.didTrace = true;
      }

      const fullCircle = Math.PI * 2 * 0.88;
      const completed = Math.min(3, Math.floor(st.totalAngle / fullCircle));
      if (completed > st.lastLoop) {
        st.lastLoop = completed;
        setTraceLoops(completed);
      }

      if (completed >= 3) {
        st.unlocked = true;
        st.active = false;
        st.lastLoop = 0;
        setTraceLoops(0);
        try {
          navigator.vibrate?.([35, 30, 55]);
        } catch {
          // ignore vibrate unsupported
        }
        onUnlockAdmin();
      }
    }
  };

  const handleBorderPointerEnd = () => {
    const st = traceRef.current;
    st.active = false;
    st.pointerId = null;
    st.lastLoop = 0;
    setTraceLoops(0);
    // Keep didTrace briefly so synthetic click event right after pointerup is suppressed
    if (st.didTrace) {
      window.setTimeout(() => {
        traceRef.current.didTrace = false;
      }, 120);
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const recentItems = media.filter((m) => !m.isDeleted).slice(0, 6);

  const categoryCards: Array<{
    id: string;
    label: string;
    count: number;
    bgClass: string;
    icon: React.ReactNode;
    onClick: () => void;
    multiline?: boolean;
  }> = [
    {
      id: 'photos',
      label: 'Photos',
      count: counts.photos,
      bgClass: 'bg-[#dff1ff] dark:bg-[#13293a]',
      icon: <AssetIcon src={GENERATED_ASSETS.photosIcon} alt="Photos" className="w-[54px] h-[54px]" />,
      onClick: () => onOpenCategory('photos'),
    },
    {
      id: 'videos',
      label: 'Videos',
      count: counts.videos,
      bgClass: 'bg-[#ffe4ec] dark:bg-[#331a23]',
      icon: <AssetIcon src={GENERATED_ASSETS.videosIcon} alt="Videos" className="w-[54px] h-[54px]" />,
      onClick: () => onOpenCategory('videos'),
    },
    {
      id: 'downloads',
      label: 'Downloads',
      count: counts.downloads,
      bgClass: 'bg-[#dcfaf0] dark:bg-[#122e24]',
      icon: <DownloadsIcon className="w-[48px] h-[48px] shrink-0" />,
      onClick: () => onOpenCategory('downloads'),
    },
    {
      id: 'camera',
      label: 'Camera',
      count: counts.camera,
      bgClass: 'bg-[#fff3cf] dark:bg-[#2f2612]',
      icon: <AssetIcon src={GENERATED_ASSETS.cameraIcon} alt="Camera" className="w-[54px] h-[54px]" />,
      onClick: () => onOpenCategory('camera'),
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      count: counts.whatsapp,
      bgClass: 'bg-[#e3fad8] dark:bg-[#172e19]',
      icon: <WhatsAppIcon className="w-[48px] h-[48px] shrink-0" />,
      onClick: () => onOpenCategory('whatsapp'),
    },
    {
      id: 'gifs',
      label: 'GIFs',
      count: counts.gifs,
      bgClass: 'bg-[#f1e6ff] dark:bg-[#281b3a]',
      icon: <GifIcon className="w-[48px] h-[48px] shrink-0" />,
      onClick: () => onOpenCategory('gifs'),
    },
    {
      id: 'albums',
      label: 'Albums',
      count: albumsCount,
      bgClass: 'bg-[#e1f0ff] dark:bg-[#142738]',
      icon: <AssetIcon src={GENERATED_ASSETS.albumsIcon} alt="Albums" className="w-[54px] h-[54px]" />,
      onClick: onOpenAlbums,
    },
    {
      id: 'deleted',
      label: 'Recently Deleted',
      count: counts.deleted,
      bgClass: 'bg-[#eef0f5] dark:bg-[#1f262d]',
      icon: <AssetIcon src={GENERATED_ASSETS.trashIcon} alt="Recently Deleted" className="w-[52px] h-[52px]" />,
      onClick: () => onOpenCategory('deleted'),
      multiline: true,
    },
  ];

  return (
    <div className="relative min-h-screen gallery-canvas pb-28 overflow-x-clip">
      {/* Top-right sweeping light green wave accent matching reference */}
      <svg
        viewBox="0 0 430 130"
        preserveAspectRatio="none"
        className="pointer-events-none absolute top-0 right-0 w-full h-[120px] md:h-[145px] z-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="topWaveMain" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#65f26d" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#16c43e" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#099c28" stopOpacity="0.96" />
          </linearGradient>
          <linearGradient id="topWaveSoft" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="#c7fad0" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#4ade80" stopOpacity="0.38" />
          </linearGradient>
        </defs>
        <path
          d="M110,0 L430,0 L430,96 C385,78 338,108 288,58 C242,12 188,24 110,0 Z"
          fill="url(#topWaveSoft)"
          className="dark:opacity-45"
        />
        <path
          d="M195,0 L430,0 L430,84 C382,66 346,82 310,44 C282,14 242,10 195,0 Z"
          fill="url(#topWaveMain)"
          className="dark:opacity-65"
        />
      </svg>

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 md:px-6 pt-safe">
        {/* Header */}
        <header className="flex items-center justify-between gap-3 pt-2 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={!adminConfig.showHdBanner ? 'touch-none select-none shrink-0' : 'shrink-0'}
              onPointerDown={!adminConfig.showHdBanner ? handleBorderPointerDown : undefined}
              onPointerMove={!adminConfig.showHdBanner ? handleBorderPointerMove : undefined}
              onPointerUp={!adminConfig.showHdBanner ? handleBorderPointerEnd : undefined}
              onPointerCancel={!adminConfig.showHdBanner ? handleBorderPointerEnd : undefined}
            >
              <GalleryBrandIcon className="w-[50px] h-[50px]" />
            </div>
            <div className="h-9 w-[1.5px] bg-[#1e293b]/75 dark:bg-white/25 rounded-full shrink-0" />
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-[26px] leading-none tracking-tight text-[#086b1a] dark:text-[#4ade80]">
                Gallery
              </h1>
              <p className="text-[12px] font-semibold text-[#1e293b] dark:text-[#b7cbbe] truncate mt-1">
                {adminConfig.tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search media"
              className="btn-3d-icon w-10 h-10 rounded-full bg-white dark:bg-[#18281f] text-[#0f172a] dark:text-[#eef5f0] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16b83e]"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={2.3} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="More options"
                aria-expanded={menuOpen}
                className="btn-3d-icon w-10 h-10 rounded-full bg-white dark:bg-[#18281f] text-[#0f172a] dark:text-[#eef5f0] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16b83e]"
              >
                <MoreVertical className="w-[18px] h-[18px]" strokeWidth={2.3} />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-white dark:bg-[#16221b] shadow-xl border border-[#e3ede6] dark:border-[#24382c] py-1.5 z-50 animate-scale-in">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCaptureCamera();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-medium flex items-center gap-2.5 hover:bg-[#effaf2] dark:hover:bg-[#1e3226]"
                  >
                    <Camera className="w-4 h-4 text-[#f59e0b]" />
                    Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCreateAlbum();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-medium flex items-center gap-2.5 hover:bg-[#effaf2] dark:hover:bg-[#1e3226]"
                  >
                    <FolderPlus className="w-4 h-4 text-[#0ea5e9]" />
                    Create New Album
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenEnhancer();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-medium flex items-center gap-2.5 hover:bg-[#effaf2] dark:hover:bg-[#1e3226]"
                  >
                    <Wand2 className="w-4 h-4 text-[#16a34a]" />
                    AI Photo Enhancer
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* HD Enhance Hero Banner with smooth rotating red border + secret 3-loop Admin unlock */}
        {adminConfig.showHdBanner && (
          <div
            className={`${
              adminConfig.hdBorderAnimation
                ? 'hd-rotating-border'
                : 'rounded-[26px] p-[2.5px] bg-rose-500/35 shadow-[0_8px_22px_rgba(225,29,72,0.14)]'
            } mb-4 touch-none select-none`}
            onPointerDown={handleBorderPointerDown}
            onPointerMove={handleBorderPointerMove}
            onPointerUp={handleBorderPointerEnd}
            onPointerCancel={handleBorderPointerEnd}
          >
            <section
              className="relative z-10 rounded-[23.5px] overflow-hidden bg-gradient-to-r from-[#7fd944] via-[#d9f9c7] to-[#ebfde4] dark:from-[#16361c] dark:via-[#17301e] dark:to-[#132619] cursor-pointer group"
              onClick={() => {
                if (traceRef.current.didTrace || traceRef.current.unlocked) return;
                if (adminConfig.enhancerEnabled) onOpenEnhancer();
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (adminConfig.enhancerEnabled) onOpenEnhancer();
                }
              }}
            >
              {traceLoops > 0 && (
                <span className="absolute top-2 right-2 z-30 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold shadow-md tabular-nums">
                  {traceLoops}/3
                </span>
              )}
              <div className="flex flex-row items-center justify-between gap-2 sm:gap-5 px-3 sm:px-6 py-3 sm:py-4">
                {/* Before / After tilted portraits */}
                <div className="relative flex items-center shrink-0 py-0.5">
                  {/* SD blurry card */}
                  <div className="relative w-[76px] h-[98px] sm:w-[100px] sm:h-[126px] rounded-[12px] overflow-hidden border-[2.5px] border-white shadow-md -rotate-[7deg] bg-[#1d2e1b]">
                    <img
                      src={GENERATED_ASSETS.hdPortrait}
                      alt="Standard quality photo preview"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover sd-preview-blur scale-[1.03]"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold leading-none">
                      SD
                    </span>
                  </div>

                  {/* Curved green arrow */}
                  <svg
                    viewBox="0 0 44 28"
                    className="w-8 h-6 sm:w-10 sm:h-7 -mx-2.5 z-20 drop-shadow-[0_2px_4px_rgba(0,0,0,0.2)]"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 22 C12 6, 26 6, 33 12 L34 6 L42 18 L28 21 L30 16 C23 11, 14 12, 6 24 Z"
                      fill="#22c55e"
                      stroke="#ffffff"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>

                  {/* HD sharp card */}
                  <div className="relative w-[82px] h-[104px] sm:w-[108px] sm:h-[132px] rounded-[12px] overflow-hidden border-[2.5px] border-white shadow-lg rotate-[4deg] bg-[#1d2e1b] z-10 transition-transform duration-200 group-hover:rotate-[2deg] group-hover:scale-[1.03]">
                    <img
                      src={GENERATED_ASSETS.hdPortrait}
                      alt="Enhanced HD photo preview"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover contrast-[1.05] saturate-[1.08]"
                    />
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#0ea832] text-white text-[10px] font-extrabold leading-none shadow">
                      HD
                    </span>
                  </div>
                </div>

                {/* Right copy & CTA */}
                <div className="flex-1 min-w-0 flex flex-col items-center text-center pl-1 sm:pl-2">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="px-2 py-0.5 rounded-md bg-[#0ea832] text-white text-[11px] font-extrabold tracking-wide shadow-sm">
                      HD
                    </span>
                    <Sparkles className="w-4 h-4 text-[#eab308]" fill="#facc15" />
                  </div>
                  <h2 className="font-display font-extrabold text-[19px] sm:text-[26px] leading-[1.08] text-[#0b1f10] dark:text-[#f0fdf4] tracking-tight">
                    {adminConfig.hdBannerTitle}
                  </h2>
                  <p className="text-[11px] sm:text-[13px] font-medium text-[#1b3a22] dark:text-[#ccebd4] leading-snug mt-1 max-w-[210px]">
                    {adminConfig.hdBannerSubtitle}
                  </p>
                  <span className="btn-3d-green mt-2.5 inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-full bg-gradient-to-b from-[#2be057] via-[#17c13f] to-[#0ca12d] text-white text-[12px] sm:text-[13px] font-bold group-hover:brightness-105 whitespace-nowrap">
                    <Wand2 className="w-3.5 h-3.5" />
                    Enhance Now
                    <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.8} />
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}

        {adminConfig.maintenanceMode && (
          <div className="mb-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 px-4 py-2.5 text-center text-xs font-bold text-rose-700 dark:text-rose-300">
            Maintenance Mode Active
          </div>
        )}

        {/* 2x4 Category Grid (4 cols on lg desktop) */}
        <section aria-label="Media categories" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-5">
          {categoryCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className={`${card.bgClass} gpu-scroll-item btn-3d-card rounded-[18px] px-2.5 sm:px-3.5 py-2 min-h-[72px] sm:min-h-[78px] flex items-center justify-between gap-2 text-left border border-white/60 dark:border-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16b83e]`}
            >
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <div className="w-[48px] h-[48px] sm:w-[54px] sm:h-[54px] flex items-center justify-center shrink-0">
                  {card.icon}
                </div>
                <div className="min-w-0">
                  <div
                    className={`font-display font-bold text-[#101828] dark:text-[#f1f5f9] leading-tight ${
                      card.multiline ? 'text-[14px] sm:text-[15px]' : 'text-[15px] sm:text-[16px] truncate'
                    }`}
                  >
                    {card.label}
                  </div>
                  {card.count > 0 && (
                    <div className="text-[11px] font-medium text-[#475569] dark:text-[#98afa0] tabular-nums mt-0.5">
                      {card.count}
                    </div>
                  )}
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-[#0f172a]/70 dark:text-[#cbd5e1]/75 shrink-0"
                strokeWidth={2.5}
              />
            </button>
          ))}
        </section>

        {/* Recent Media Section */}
        <section aria-label="Recent media">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-[#16b83e] text-white flex items-center justify-center shadow-sm">
                <Clock className="w-4 h-4" strokeWidth={2.4} />
              </span>
              <h2 className="font-display font-bold text-[19px] text-[#0f172a] dark:text-[#f1f5f9]">
                Recent Media
              </h2>
              {counts.all > 0 && (
                <span className="text-xs font-medium text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                  {counts.all}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenCategory('all')}
              className="inline-flex items-center gap-0.5 text-[14px] font-bold text-[#0da330] dark:text-[#4ade80] hover:opacity-80 whitespace-nowrap py-1 pl-2"
            >
              See All
              <ChevronRight className="w-4 h-4" strokeWidth={2.6} />
            </button>
          </div>

          {recentItems.length > 0 ? (
            <div className="grid grid-cols-3 md:grid-cols-6 gap-2 sm:gap-2.5">
              {recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenMedia(item)}
                  className="group relative aspect-[4/3] sm:aspect-square rounded-[14px] overflow-hidden bg-[#e9f2ec] dark:bg-[#16231c] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16b83e]"
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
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
                  {item.isEnhanced && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#0ea832]/90 text-white text-[9px] font-extrabold">
                      HD
                    </span>
                  )}
                  {item.isFavorite && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/45 flex items-center justify-center">
                      <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-[20px] bg-white/85 dark:bg-[#121e17]/85 border border-[#e0ece3] dark:border-[#21382a] py-8 px-4 flex flex-col items-center justify-center text-center shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
              <ImageIcon className="w-8 h-8 text-[#16b83e]/55 mb-2" />
              <p className="text-sm font-semibold text-[#475569] dark:text-[#9cb2a4]">
                No recent media
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
