export type MediaType = 'photo' | 'video' | 'gif';

export type CategoryId =
  | 'all'
  | 'photos'
  | 'videos'
  | 'camera'
  | 'downloads'
  | 'whatsapp'
  | 'screenshots'
  | 'gifs'
  | 'favorites'
  | 'deleted'
  | 'enhanced';

export type TabId = 'gallery' | 'folders' | 'favorites' | 'settings';

export type SortOption = 'newest' | 'oldest' | 'name' | 'largest';

export type GridSize = 2 | 3 | 4 | 5;

export interface MediaItem {
  id: string;
  name: string;
  mimeType: string;
  type: MediaType;
  category: Exclude<CategoryId, 'all' | 'photos' | 'videos' | 'favorites' | 'deleted' | 'enhanced'>;
  relativePath?: string;
  size: number;
  width: number;
  height: number;
  duration?: number; // seconds, for videos
  createdAt: number; // epoch ms
  importedAt: number; // epoch ms
  albumIds: string[];
  isFavorite: boolean;
  isDeleted: boolean;
  deletedAt?: number;
  isEnhanced?: boolean;
  enhancedFromId?: string;
  enhancedScale?: 2 | 4;
  blob: Blob;
  thumbnailBlob?: Blob;
}

/** Lightweight metadata record kept in React state (no raw full Blob in memory) */
export interface MediaItemMeta extends Omit<MediaItem, 'blob' | 'thumbnailBlob'> {
  thumbnailUrl: string;
  nativeUrl?: string;
}

export interface Album {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface GallerySettings {
  theme: 'light' | 'dark';
  sortBy: SortOption;
  gridSize: GridSize;
  autoCategorize: boolean;
  onDeviceOnlyAI: boolean;
  askBeforeExternalShare: boolean;
  defaultEnhanceScale: 2 | 4;
  noiseReductionPass: boolean;
  permissionGranted: boolean;
}

export const DEFAULT_SETTINGS: GallerySettings = {
  theme: 'light',
  sortBy: 'newest',
  gridSize: 3,
  autoCategorize: true,
  onDeviceOnlyAI: true,
  askBeforeExternalShare: true,
  defaultEnhanceScale: 2,
  noiseReductionPass: true,
  permissionGranted: false,
};

export interface EnhanceJob {
  mediaId: string;
  name: string;
  originalUrl: string;
  originalWidth: number;
  originalHeight: number;
  enhancedDataUrl?: string;
  enhancedBlob?: Blob;
  enhancedWidth?: number;
  enhancedHeight?: number;
  scale: 2 | 4;
  status: 'queued' | 'loading-model' | 'enhancing' | 'done' | 'error' | 'cancelled';
  progress: number; // 0..100
  error?: string;
  savedToGallery?: boolean;
  elapsedMs?: number;
}
