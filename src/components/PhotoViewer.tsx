import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderInput,
  Heart,
  Info,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Album, MediaItemMeta } from '../types/gallery';
import { getMediaById } from '../lib/db';
import {
  formatBytes,
  formatDate,
  formatDuration,
  getCategoryLabel,
  triggerBlobDownload,
} from '../lib/mediaUtils';

interface PhotoViewerProps {
  items: MediaItemMeta[];
  initialIndex: number;
  albums: Album[];
  isTrash?: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
  onRestore?: (id: string) => void;
  onMoveToAlbum: (id: string) => void;
  onEnhance: (id: string) => void;
  onShare: (item: MediaItemMeta, blob: Blob) => void;
}

export function PhotoViewer({
  items,
  initialIndex,
  albums,
  isTrash = false,
  onClose,
  onToggleFavorite,
  onDelete,
  onRestore,
  onMoveToAlbum,
  onEnhance,
  onShare,
}: PhotoViewerProps) {
  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, items.length - 1)));
  const [blob, setBlob] = useState<Blob | null>(null);
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [showInfo, setShowInfo] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Video state
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  // Touch swipe & pinch tracking
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const currentItem = items[index];

  useEffect(() => {
    if (!currentItem) {
      onClose();
      return;
    }
    let cancelled = false;
    let createdUrl = '';

    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(currentItem.duration || 0);

    if (currentItem.nativeUrl) {
      setObjectUrl(currentItem.nativeUrl);
      fetch(currentItem.nativeUrl)
        .then((r) => r.blob())
        .then((b) => {
          if (!cancelled) setBlob(b);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    getMediaById(currentItem.id).then((rec) => {
      if (cancelled || !rec) return;
      createdUrl = URL.createObjectURL(rec.blob);
      setBlob(rec.blob);
      setObjectUrl(createdUrl);
    });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [currentItem?.id]);

  // Keep index valid if items shrink after delete
  useEffect(() => {
    if (items.length === 0) {
      onClose();
    } else if (index >= items.length) {
      setIndex(items.length - 1);
    }
  }, [items.length, index, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showInfo) setShowInfo(false);
        else onClose();
      } else if (e.key === 'ArrowRight' && index < items.length - 1) {
        setIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && index > 0) {
        setIndex((i) => i - 1);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(4, +(z + 0.5).toFixed(2)));
      } else if (e.key === '-') {
        setZoom((z) => {
          const next = Math.max(1, +(z - 0.5).toFixed(2));
          if (next === 1) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, showInfo, onClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (!currentItem) return null;

  const isVideo = currentItem.type === 'video';
  const albumNames = currentItem.albumIds
    .map((id) => albums.find((a) => a.id === id)?.name)
    .filter(Boolean) as string[];

  const goPrev = () => {
    if (index > 0) setIndex((i) => i - 1);
  };
  const goNext = () => {
    if (index < items.length - 1) setIndex((i) => i + 1);
  };

  const toggleZoom = () => {
    if (zoom > 1) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } else {
      setZoom(2.2);
    }
  };

  const zoomIn = () => setZoom((z) => Math.min(4, +(z + 0.6).toFixed(2)));
  const zoomOut = () =>
    setZoom((z) => {
      const next = Math.max(1, +(z - 0.6).toFixed(2));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isVideo) return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy), zoom };
      return;
    }
    if (e.touches.length === 1) {
      const t = e.touches[0];
      if (zoom > 1) {
        dragStartRef.current = { x: t.clientX, y: t.clientY, panX: pan.x, panY: pan.y };
      } else {
        touchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isVideo) return;
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = Math.max(1, Math.min(4, (dist / pinchStartRef.current.dist) * pinchStartRef.current.zoom));
      setZoom(next);
      if (next <= 1.02) setPan({ x: 0, y: 0 });
      return;
    }
    if (e.touches.length === 1 && dragStartRef.current && zoom > 1) {
      const t = e.touches[0];
      setPan({
        x: dragStartRef.current.panX + (t.clientX - dragStartRef.current.x),
        y: dragStartRef.current.panY + (t.clientY - dragStartRef.current.y),
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    pinchStartRef.current = null;
    dragStartRef.current = null;
    if (!touchStartRef.current || zoom > 1) {
      touchStartRef.current = null;
      return;
    }
    const endTouch = e.changedTouches[0];
    const dx = endTouch.clientX - touchStartRef.current.x;
    const dy = endTouch.clientY - touchStartRef.current.y;
    const dt = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 500) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (isVideo) return;
    if (e.deltaY < 0) zoomIn();
    else zoomOut();
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !muted;
    setMuted(!muted);
  };

  const cycleSpeed = () => {
    const speeds = [0.5, 1, 1.5, 2];
    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && viewerRef.current) {
      viewerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      ref={viewerRef}
      className="fixed inset-0 z-[55] bg-black text-white flex flex-col select-none animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.name}
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 pt-safe bg-gradient-to-b from-black/80 via-black/40 to-transparent z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close viewer"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/15 shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{currentItem.name}</div>
            <div className="text-[11px] text-white/70 tabular-nums">
              {index + 1} / {items.length}
              {currentItem.isEnhanced ? ' · AI Enhanced HD' : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isVideo && (
            <>
              <button
                type="button"
                onClick={zoomOut}
                disabled={zoom <= 1}
                aria-label="Zoom out"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={zoomIn}
                disabled={zoom >= 4}
                aria-label="Zoom in"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowInfo((v) => !v)}
            aria-label="Media info"
            className={`w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 ${
              showInfo ? 'bg-white/20 text-[#4ade80]' : ''
            }`}
          >
            <Info className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Media Stage */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
      >
        {/* Desktop prev/next arrows */}
        {index > 0 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous media"
            className="hidden sm:flex absolute left-4 z-20 w-11 h-11 rounded-full bg-black/45 hover:bg-black/70 items-center justify-center transition"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
        {index < items.length - 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next media"
            className="hidden sm:flex absolute right-4 z-20 w-11 h-11 rounded-full bg-black/45 hover:bg-black/70 items-center justify-center transition"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {isVideo ? (
          <div className="relative w-full h-full flex flex-col items-center justify-center">
            <video
              ref={videoRef}
              src={objectUrl || undefined}
              poster={currentItem.thumbnailUrl}
              playsInline
              onClick={togglePlay}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || currentItem.duration || 0)}
              onEnded={() => setIsPlaying(false)}
              className="max-w-full max-h-full w-auto h-auto object-contain"
            />
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label="Play video"
                className="absolute w-16 h-16 rounded-full bg-[#16b83e]/95 hover:bg-[#19cf46] text-white flex items-center justify-center shadow-2xl transition-transform active:scale-95"
              >
                <Play className="w-7 h-7 fill-white ml-0.5" />
              </button>
            )}
          </div>
        ) : (
          <img
            src={objectUrl || currentItem.thumbnailUrl}
            alt={currentItem.name}
            onDoubleClick={toggleZoom}
            draggable={false}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transition: dragStartRef.current ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="max-w-full max-h-full object-contain cursor-zoom-in"
          />
        )}

        {zoom > 1 && !isVideo && (
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/65 text-xs font-semibold tabular-nums backdrop-blur"
          >
            {Math.round(zoom * 100)}% · Reset
          </button>
        )}
      </div>

      {/* Video Player Controls */}
      {isVideo && (
        <div className="px-4 sm:px-6 pb-2 pt-2 bg-gradient-to-t from-black/80 to-transparent">
          <div className="mx-auto max-w-2xl space-y-2">
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono tabular-nums text-white/85 w-10 text-right">
                {formatDuration(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration)}
                step={0.1}
                value={Math.min(currentTime, duration || 0)}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  setCurrentTime(t);
                  if (videoRef.current) videoRef.current.currentTime = t;
                }}
                aria-label="Seek video"
                className="gallery-range flex-1"
              />
              <span className="text-[11px] font-mono tabular-nums text-white/75 w-10">
                {formatDuration(duration)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="px-2.5 h-8 rounded-full hover:bg-white/15 text-xs font-bold tabular-nums"
                >
                  {playbackRate}×
                </button>
              </div>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
                className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Action Bar */}
      <footer className="px-2 pb-safe pt-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent z-20">
        <div className="mx-auto max-w-xl flex items-center justify-around gap-1">
          {isTrash ? (
            <>
              <button
                type="button"
                onClick={() => onRestore?.(currentItem.id)}
                className="flex flex-col items-center gap-1 px-4 py-2 rounded-2xl hover:bg-white/10 text-[#4ade80] text-[11px] font-semibold"
              >
                <RotateCcw className="w-5 h-5" />
                Restore
              </button>
              <button
                type="button"
                onClick={() => onDelete(currentItem.id)}
                className="flex flex-col items-center gap-1 px-4 py-2 rounded-2xl hover:bg-white/10 text-rose-400 text-[11px] font-semibold"
              >
                <Trash2 className="w-5 h-5" />
                Delete Forever
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onToggleFavorite(currentItem.id)}
                className="flex flex-col items-center gap-1 px-2.5 py-2 rounded-2xl hover:bg-white/10 text-[11px] font-medium"
              >
                <Heart
                  className={`w-5 h-5 ${
                    currentItem.isFavorite ? 'text-rose-400 fill-rose-400' : 'text-white'
                  }`}
                />
                Favorite
              </button>
              {currentItem.type === 'photo' && (
                <button
                  type="button"
                  onClick={() => onEnhance(currentItem.id)}
                  className="flex flex-col items-center gap-1 px-2.5 py-2 rounded-2xl hover:bg-white/10 text-[#4ade80] text-[11px] font-semibold"
                >
                  <Wand2 className="w-5 h-5" />
                  Enhance
                </button>
              )}
              <button
                type="button"
                onClick={() => onMoveToAlbum(currentItem.id)}
                className="flex flex-col items-center gap-1 px-2.5 py-2 rounded-2xl hover:bg-white/10 text-[11px] font-medium"
              >
                <FolderInput className="w-5 h-5" />
                Album
              </button>
              <button
                type="button"
                onClick={() => {
                  if (blob) onShare(currentItem, blob);
                }}
                className="flex flex-col items-center gap-1 px-2.5 py-2 rounded-2xl hover:bg-white/10 text-[11px] font-medium"
              >
                <Share2 className="w-5 h-5" />
                Share
              </button>
              <button
                type="button"
                onClick={() => {
                  if (blob) triggerBlobDownload(blob, currentItem.name);
                }}
                className="hidden sm:flex flex-col items-center gap-1 px-2.5 py-2 rounded-2xl hover:bg-white/10 text-[11px] font-medium"
              >
                <Download className="w-5 h-5" />
                Save
              </button>
              <button
                type="button"
                onClick={() => onDelete(currentItem.id)}
                className="flex flex-col items-center gap-1 px-2.5 py-2 rounded-2xl hover:bg-white/10 text-rose-400 text-[11px] font-medium"
              >
                <Trash2 className="w-5 h-5" />
                Delete
              </button>
            </>
          )}
        </div>
      </footer>

      {/* Info Sheet Overlay */}
      {showInfo && (
        <div
          className="fixed inset-0 z-30 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowInfo(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-[26px] sm:rounded-[26px] bg-[#131e18] text-white p-5 pb-safe border border-white/10 shadow-2xl animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-base">Details</h3>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-white/60">Name</dt>
                <dd className="font-medium truncate text-right">{currentItem.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/60">Date</dt>
                <dd className="font-medium text-right">{formatDate(currentItem.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/60">Folder</dt>
                <dd className="font-medium text-right">{getCategoryLabel(currentItem.category)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/60">Dimensions</dt>
                <dd className="font-medium tabular-nums text-right">
                  {currentItem.width && currentItem.height
                    ? `${currentItem.width} × ${currentItem.height}`
                    : 'Unknown'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/60">Size</dt>
                <dd className="font-medium tabular-nums text-right">
                  {formatBytes(currentItem.size)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/60">Format</dt>
                <dd className="font-medium text-right">{currentItem.mimeType || 'Unknown'}</dd>
              </div>
              {isVideo && (
                <div className="flex justify-between gap-4">
                  <dt className="text-white/60">Duration</dt>
                  <dd className="font-medium tabular-nums text-right">
                    {formatDuration(currentItem.duration)}
                  </dd>
                </div>
              )}
              {albumNames.length > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-white/60">Albums</dt>
                  <dd className="font-medium text-right">{albumNames.join(', ')}</dd>
                </div>
              )}
              {currentItem.isEnhanced && (
                <div className="flex justify-between gap-4">
                  <dt className="text-white/60">Enhancement</dt>
                  <dd className="font-semibold text-[#4ade80] text-right">
                    ESRGAN-RDN {currentItem.enhancedScale || 2}× HD
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
