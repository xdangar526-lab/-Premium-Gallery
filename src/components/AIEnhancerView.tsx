import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  MoveHorizontal,
  Save,
  Sparkles,
  StopCircle,
  Wand2,
} from 'lucide-react';
import type { EnhanceJob, MediaItemMeta } from '../types/gallery';
import { getMediaById } from '../lib/db';
import { enhancePhotoWithESRGAN, getActiveBackendName } from '../lib/aiEnhancer';
import {
  isLowQualityPhoto,
  makeEnhancedFilename,
  triggerDataUrlDownload,
} from '../lib/mediaUtils';

interface AIEnhancerViewProps {
  photos: MediaItemMeta[];
  preselectedIds?: string[];
  defaultScale: 2 | 4;
  defaultNoiseReduction: boolean;
  onBack: () => void;
  onSaveEnhanced: (params: {
    sourceId: string;
    originalName: string;
    blob: Blob;
    width: number;
    height: number;
    scale: 2 | 4;
  }) => Promise<void>;
  onUploadDirect: (files: FileList) => Promise<string[]>;
  onNotify: (msg: string) => void;
}

export function AIEnhancerView({
  photos,
  preselectedIds = [],
  defaultScale,
  defaultNoiseReduction,
  onBack,
  onSaveEnhanced,
  onUploadDirect,
  onNotify,
}: AIEnhancerViewProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(preselectedIds));
  const [lowResOnly, setLowResOnly] = useState(false);
  const [scale, setScale] = useState<2 | 4>(defaultScale);
  const [noiseReduction, setNoiseReduction] = useState(defaultNoiseReduction);
  const [backendName, setBackendName] = useState('WebGL GPU');

  const [jobs, setJobs] = useState<EnhanceJob[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [activeCompareId, setActiveCompareId] = useState<string | null>(null);
  const [comparePos, setComparePos] = useState(50);

  const abortRef = useRef<AbortController | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const compareContainerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    getActiveBackendName().then(setBackendName);
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Keep preselected photos in sync when opened directly from viewer or grid
  useEffect(() => {
    if (preselectedIds.length > 0) {
      setSelectedIds(new Set(preselectedIds));
    }
  }, [preselectedIds]);

  const selectablePhotos = useMemo(() => {
    return photos
      .filter((p) => p.type === 'photo' && !p.isDeleted)
      .filter((p) => (lowResOnly ? isLowQualityPhoto(p.width, p.height) : true));
  }, [photos, lowResOnly]);

  const togglePhoto = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectablePhotos.length === 0) return;
    const allSelected = selectablePhotos.every((p) => selectedIds.has(p.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectablePhotos.map((p) => p.id)));
    }
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const addedIds = await onUploadDirect(files);
    if (addedIds.length > 0) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        addedIds.forEach((id) => next.add(id));
        return next;
      });
      onNotify(`Added ${addedIds.length} ${addedIds.length === 1 ? 'photo' : 'photos'} for enhancement`);
    }
    e.target.value = '';
  };

  const startBatchEnhancement = async () => {
    const targets = photos.filter((p) => selectedIds.has(p.id) && p.type === 'photo' && !p.isDeleted);
    if (targets.length === 0) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);

    // Prepare initial jobs with real object URLs
    const initialJobs: EnhanceJob[] = [];
    for (const item of targets) {
      if (item.nativeUrl) {
        initialJobs.push({
          mediaId: item.id,
          name: item.name,
          originalUrl: item.nativeUrl,
          originalWidth: item.width,
          originalHeight: item.height,
          scale,
          status: 'queued',
          progress: 0,
        });
        continue;
      }
      const rec = await getMediaById(item.id);
      if (!rec) continue;
      initialJobs.push({
        mediaId: item.id,
        name: item.name,
        originalUrl: URL.createObjectURL(rec.blob),
        originalWidth: item.width,
        originalHeight: item.height,
        scale,
        status: 'queued',
        progress: 0,
      });
    }

    setJobs(initialJobs);
    if (initialJobs[0]) setActiveCompareId(initialJobs[0].mediaId);

    for (let i = 0; i < initialJobs.length; i++) {
      const job = initialJobs[i];
      if (controller.signal.aborted) {
        setJobs((prev) =>
          prev.map((j) => (j.mediaId === job.mediaId ? { ...j, status: 'cancelled' } : j))
        );
        continue;
      }

      try {
        const metaItem = targets.find((t) => t.id === job.mediaId);
        let sourceBlob: Blob | undefined;
        if (metaItem?.nativeUrl) {
          const res = await fetch(metaItem.nativeUrl);
          if (res.ok) sourceBlob = await res.blob();
        } else {
          const rec = await getMediaById(job.mediaId);
          sourceBlob = rec?.blob;
        }
        if (!sourceBlob) throw new Error('Source photo not found');

        const result = await enhancePhotoWithESRGAN(sourceBlob, {
          scale,
          noiseReduction,
          signal: controller.signal,
          onStatus: (status) => {
            setJobs((prev) =>
              prev.map((j) => (j.mediaId === job.mediaId ? { ...j, status } : j))
            );
          },
          onProgress: (progress) => {
            setJobs((prev) =>
              prev.map((j) => (j.mediaId === job.mediaId ? { ...j, progress } : j))
            );
          },
        });

        setJobs((prev) =>
          prev.map((j) =>
            j.mediaId === job.mediaId
              ? {
                  ...j,
                  status: 'done',
                  progress: 100,
                  enhancedDataUrl: result.dataUrl,
                  enhancedBlob: result.blob,
                  enhancedWidth: result.width,
                  enhancedHeight: result.height,
                  originalWidth: j.originalWidth || result.inputWidth,
                  originalHeight: j.originalHeight || result.inputHeight,
                  elapsedMs: result.elapsedMs,
                }
              : j
          )
        );
        setActiveCompareId(job.mediaId);
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError');
        setJobs((prev) =>
          prev.map((j) =>
            j.mediaId === job.mediaId
              ? {
                  ...j,
                  status: isAbort ? 'cancelled' : 'error',
                  error: isAbort
                    ? 'Cancelled'
                    : err instanceof Error
                    ? err.message
                    : 'Enhancement failed',
                }
              : j
          )
        );
      }
    }

    setIsRunning(false);
    abortRef.current = null;
  };

  const stopEnhancement = () => {
    abortRef.current?.abort();
  };

  const saveOneJob = async (job: EnhanceJob) => {
    if (!job.enhancedBlob || job.savedToGallery) return;
    await onSaveEnhanced({
      sourceId: job.mediaId,
      originalName: job.name,
      blob: job.enhancedBlob,
      width: job.enhancedWidth || job.originalWidth * job.scale,
      height: job.enhancedHeight || job.originalHeight * job.scale,
      scale: job.scale,
    });
    setJobs((prev) =>
      prev.map((j) => (j.mediaId === job.mediaId ? { ...j, savedToGallery: true } : j))
    );
  };

  const saveAllDone = async () => {
    const unsaved = jobs.filter((j) => j.status === 'done' && j.enhancedBlob && !j.savedToGallery);
    for (const j of unsaved) {
      await saveOneJob(j);
    }
    if (unsaved.length > 0) {
      onNotify(`Saved ${unsaved.length} HD ${unsaved.length === 1 ? 'photo' : 'photos'} to Gallery`);
    }
  };

  const updateCompareFromClientX = (clientX: number) => {
    const el = compareContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setComparePos(Math.max(2, Math.min(98, pct)));
  };

  const completedJobs = jobs.filter((j) => j.status === 'done');
  const activeJob = jobs.find((j) => j.mediaId === activeCompareId) || completedJobs[0] || jobs[0];
  const overallProgress =
    jobs.length > 0
      ? Math.round(jobs.reduce((acc, j) => acc + (j.status === 'done' ? 100 : j.progress), 0) / jobs.length)
      : 0;

  return (
    <div className="min-h-screen gallery-canvas pb-24">
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleUploadPhotos}
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/[0.94] dark:bg-[#0d1611]/[0.94] border-b border-[#e2ece5] dark:border-[#1f3025] pt-safe">
        <div className="mx-auto max-w-5xl px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (isRunning) stopEnhancement();
                if (jobs.length > 0 && !isRunning) {
                  setJobs([]);
                  setActiveCompareId(null);
                } else {
                  onBack();
                }
              }}
              aria-label="Back"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#eef7f0] dark:hover:bg-[#19281f]"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-[19px] leading-tight flex items-center gap-1.5">
                AI Photo Enhancer
                <span className="px-1.5 py-0.5 rounded bg-[#0ea832] text-white text-[10px] font-extrabold">
                  HD
                </span>
              </h1>
              <p className="text-[11px] text-[#475569] dark:text-[#98afa0] truncate">
                On-device ESRGAN-RDN neural model · {backendName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="btn-3d-card inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#e9f9ed] dark:bg-[#162d1e] text-[#0ea832] dark:text-[#4ade80] text-xs font-bold whitespace-nowrap border border-[#cdeed4] dark:border-[#24472f]"
          >
            <ImagePlus className="w-4 h-4" />
            Add Photo
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-4 space-y-5">
        {/* RESULTS / PROCESSING VIEW */}
        {jobs.length > 0 ? (
          <div className="space-y-5">
            {/* Overall Batch Progress */}
            <div className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-4 shadow-sm">
              <div className="flex items-center justify-between gap-3 mb-2.5">
                <div className="min-w-0">
                  <div className="font-display font-bold text-base flex items-center gap-2">
                    {isRunning ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#16b83e]" />
                        Enhancing {jobs.length} {jobs.length === 1 ? 'photo' : 'photos'}...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#16b83e]" />
                        Finished ({completedJobs.length}/{jobs.length} enhanced)
                      </>
                    )}
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-[#0ea832] dark:text-[#4ade80] tabular-nums">
                  {overallProgress}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#eaf3ec] dark:bg-[#1e3126] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#22c55e] to-[#0ea832] transition-all duration-200"
                  style={{ width: `${overallProgress}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-3.5">
                {isRunning ? (
                  <button
                    type="button"
                    onClick={stopEnhancement}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold"
                  >
                    <StopCircle className="w-4 h-4" />
                    Cancel Batch
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setJobs([]);
                        setActiveCompareId(null);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#f1f6f3] dark:bg-[#1c2d23] text-xs font-bold hover:bg-[#e4efe7]"
                    >
                      Select More Photos
                    </button>
                    {completedJobs.some((j) => !j.savedToGallery) && (
                      <button
                        type="button"
                        onClick={saveAllDone}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16b83e] hover:bg-[#139f35] text-white text-xs font-bold shadow-sm"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save All to Gallery
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Interactive Before / After Comparison Slider */}
            {activeJob && activeJob.enhancedDataUrl && (
              <div className="rounded-[24px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] overflow-hidden shadow-sm">
                <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#edf4ef] dark:border-[#1f3127]">
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-sm truncate">{activeJob.name}</h2>
                    <p className="text-[11px] text-[#64748b] dark:text-[#98afa0] tabular-nums">
                      {activeJob.originalWidth}×{activeJob.originalHeight} →{' '}
                      <span className="text-[#0ea832] dark:text-[#4ade80] font-semibold">
                        {activeJob.enhancedWidth}×{activeJob.enhancedHeight}
                      </span>{' '}
                      · {activeJob.scale}× ESRGAN-RDN
                      {activeJob.elapsedMs ? ` · ${(activeJob.elapsedMs / 1000).toFixed(1)}s` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={activeJob.savedToGallery}
                      onClick={() => saveOneJob(activeJob)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                        activeJob.savedToGallery
                          ? 'bg-[#e7f9ec] dark:bg-[#142d1c] text-[#0ea832] dark:text-[#4ade80]'
                          : 'bg-[#16b83e] hover:bg-[#139f35] text-white'
                      }`}
                    >
                      {activeJob.savedToGallery ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Saved
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          Save
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDataUrlDownload(
                          activeJob.enhancedDataUrl!,
                          makeEnhancedFilename(activeJob.name, activeJob.scale)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f172a] dark:bg-white text-white dark:text-[#0f172a] text-xs font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                </div>

                {/* Draggable split comparison viewport */}
                <div
                  ref={compareContainerRef}
                  className="relative w-full h-[320px] sm:h-[440px] bg-[#0b120e] touch-none cursor-ew-resize overflow-hidden select-none"
                  onPointerDown={(e) => {
                    draggingRef.current = true;
                    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                    updateCompareFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!draggingRef.current) return;
                    updateCompareFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    draggingRef.current = false;
                  }}
                >
                  {/* Enhanced HD (full background) */}
                  <img
                    src={activeJob.enhancedDataUrl}
                    alt="Enhanced HD result"
                    draggable={false}
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  />

                  {/* Original SD (clipped to slider left) */}
                  <div
                    className="absolute inset-0 overflow-hidden pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }}
                  >
                    <img
                      src={activeJob.originalUrl}
                      alt="Original photo before enhancement"
                      draggable={false}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  {/* Labels */}
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/70 text-white text-[11px] font-bold pointer-events-none">
                    Before
                  </span>
                  <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-[#0ea832]/90 text-white text-[11px] font-bold pointer-events-none">
                    After · {activeJob.scale}× HD
                  </span>

                  {/* Divider handle */}
                  <div
                    className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_10px_rgba(0,0,0,0.65)] pointer-events-none"
                    style={{ left: `${comparePos}%` }}
                  >
                    <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white text-[#0ea832] shadow-lg flex items-center justify-center border-2 border-[#16b83e]">
                      <MoveHorizontal className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Job Queue List */}
            <div className="space-y-2">
              {jobs.map((job) => (
                <button
                  key={job.mediaId}
                  type="button"
                  onClick={() => setActiveCompareId(job.mediaId)}
                  className={`w-full flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-[#131e18] border transition text-left ${
                    activeCompareId === job.mediaId
                      ? 'border-[#16b83e] shadow-sm'
                      : 'border-[#e5efe8] dark:border-[#22352a]'
                  }`}
                >
                  <img
                    src={job.enhancedDataUrl || job.originalUrl}
                    alt={job.name}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#eef4f0]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm truncate">{job.name}</div>
                    <div className="text-[11px] text-[#64748b] dark:text-[#98afa0] mt-0.5">
                      {job.status === 'queued' && 'Waiting in queue...'}
                      {job.status === 'loading-model' && 'Loading local ESRGAN model...'}
                      {job.status === 'enhancing' && `Enhancing pixels · ${job.progress}%`}
                      {job.status === 'done' &&
                        `Enhanced ${job.originalWidth}×${job.originalHeight} → ${job.enhancedWidth}×${job.enhancedHeight}`}
                      {job.status === 'cancelled' && 'Cancelled'}
                      {job.status === 'error' && (job.error || 'Failed')}
                    </div>
                    {(job.status === 'loading-model' || job.status === 'enhancing') && (
                      <div className="mt-1.5 h-1.5 rounded-full bg-[#e9f2ec] dark:bg-[#1e3126] overflow-hidden">
                        <div
                          className="h-full bg-[#16b83e] transition-all duration-150"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="shrink-0">
                    {job.status === 'done' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0ea832] dark:text-[#4ade80]">
                        <CheckCircle2 className="w-4 h-4" />
                        {job.savedToGallery ? 'Saved' : 'Ready'}
                      </span>
                    )}
                    {(job.status === 'loading-model' || job.status === 'enhancing') && (
                      <Loader2 className="w-4 h-4 animate-spin text-[#16b83e]" />
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* SELECTION VIEW */
          <div className="space-y-4">
            {/* Enhancement Options */}
            <div className="rounded-[22px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-4 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-display font-bold text-sm">Upscale Resolution</div>
                  <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                    Choose real ESRGAN neural network scale
                  </div>
                </div>
                <div className="inline-flex p-1 rounded-xl bg-[#f1f6f3] dark:bg-[#1b2c22]">
                  {([2, 4] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScale(s)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                        scale === s
                          ? 'bg-[#16b83e] text-white shadow-sm'
                          : 'text-[#475569] dark:text-[#9cb2a4]'
                      }`}
                    >
                      {s}× {s === 2 ? 'HD' : 'Ultra HD'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-[#edf4ef] dark:border-[#1f3127]">
                <div>
                  <div className="font-semibold text-sm">Edge-Preserving Noise Reduction</div>
                  <div className="text-xs text-[#64748b] dark:text-[#98afa0]">
                    Smooths compression blocks before super-resolution
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={noiseReduction}
                  onClick={() => setNoiseReduction((v) => !v)}
                  className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
                    noiseReduction ? 'bg-[#16b83e]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      noiseReduction ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </label>
            </div>

            {/* Selection Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  disabled={selectablePhotos.length === 0}
                  className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#131e18] border border-[#dce8df] dark:border-[#24382c] text-xs font-bold hover:bg-[#eefaf1] disabled:opacity-40"
                >
                  {selectablePhotos.length > 0 &&
                  selectablePhotos.every((p) => selectedIds.has(p.id))
                    ? 'Clear All'
                    : 'Select All'}
                </button>
                <button
                  type="button"
                  onClick={() => setLowResOnly((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    lowResOnly
                      ? 'bg-[#e7f9ec] dark:bg-[#152d1d] border-[#16b83e] text-[#0ea832] dark:text-[#4ade80]'
                      : 'bg-white dark:bg-[#131e18] border-[#dce8df] dark:border-[#24382c] text-[#475569] dark:text-[#98afa0]'
                  }`}
                >
                  Low-Res Only
                </button>
              </div>
              <span className="text-xs font-semibold text-[#64748b] dark:text-[#98afa0] tabular-nums">
                {selectedIds.size} selected
              </span>
            </div>

            {/* Photo Grid */}
            {selectablePhotos.length === 0 ? (
              <div className="rounded-[24px] bg-white dark:bg-[#131e18] border border-[#e3efe6] dark:border-[#22352a] p-10 text-center">
                <Sparkles className="w-9 h-9 text-[#16b83e] mx-auto mb-3" />
                <h2 className="font-display font-bold text-base">
                  {lowResOnly ? 'No low-resolution photos found' : 'Select photos to enhance'}
                </h2>
                <p className="text-xs sm:text-sm text-[#64748b] dark:text-[#94a3b8] mt-1 max-w-sm mx-auto">
                  {lowResOnly
                    ? 'Disable the Low-Res filter to enhance any photo in your gallery.'
                    : 'Upload one or multiple blurry or low-resolution photos straight from your device.'}
                </p>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16b83e] hover:bg-[#139f35] text-white text-sm font-semibold shadow-sm"
                >
                  <ImagePlus className="w-4 h-4" />
                  Choose Photos
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {selectablePhotos.map((item) => {
                  const checked = selectedIds.has(item.id);
                  const low = isLowQualityPhoto(item.width, item.height);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => togglePhoto(item.id)}
                      className={`relative aspect-square rounded-[14px] overflow-hidden bg-[#edf3ef] dark:bg-[#16231c] transition-transform ${
                        checked ? 'ring-[3px] ring-[#16b83e] scale-[0.95]' : ''
                      }`}
                    >
                      <img
                        src={item.thumbnailUrl}
                        alt={item.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                      <span
                        className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full border-2 flex items-center justify-center transition ${
                          checked
                            ? 'bg-[#16b83e] border-white text-white'
                            : 'bg-black/35 border-white/90 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                      {item.width > 0 && (
                        <span
                          className={`absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold tabular-nums ${
                            low ? 'bg-amber-500/90 text-white' : 'bg-black/60 text-white'
                          }`}
                        >
                          {item.width}×{item.height}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Sticky Bottom Enhance CTA */}
      {jobs.length === 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 p-3 pb-safe bg-gradient-to-t from-[#f4fbf6]/95 via-[#f6faf7]/85 to-transparent dark:from-[#0b130f]/95 dark:via-[#0b130f]/80">
          <div className="mx-auto max-w-md">
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={startBatchEnhancement}
              className="btn-3d-green w-full h-12 rounded-2xl bg-gradient-to-b from-[#2be057] via-[#17c13f] to-[#0ca12d] hover:brightness-105 disabled:opacity-45 disabled:grayscale disabled:shadow-none text-white font-display font-bold text-[15px] flex items-center justify-center gap-2"
            >
              <Wand2 className="w-5 h-5" />
              {selectedIds.size === 0
                ? 'Select Photos to Enhance'
                : `Enhance ${selectedIds.size} ${selectedIds.size === 1 ? 'Photo' : 'Photos'} (${scale}× HD)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
