export interface AdminConfig {
  tagline: string;
  showHdBanner: boolean;
  hdBannerTitle: string;
  hdBannerSubtitle: string;
  hdBorderAnimation: boolean;
  enhancerEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  tagline: 'All Your Media in One Place',
  showHdBanner: true,
  hdBannerTitle: 'HD Enhance',
  hdBannerSubtitle: 'Turn Low Quality Photos into HD Quality',
  hdBorderAnimation: true,
  enhancerEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: 'Gallery is temporarily under maintenance. Please check back soon.',
};

export const ADMIN_EMAIL = 'mdnirobi34@gmail.com';

export interface AdminCredentials {
  username: string;
  passwordHash: string;
  updatedAt: number;
}

export interface DeviceRecord {
  deviceId: string;
  name: string;
  platform: string;
  itemCount: number;
  totalBytes: number;
  lastActiveAt: number;
  ownerUid: string;
}

export interface CloudMediaRecord {
  id: string;
  deviceId: string;
  name: string;
  mimeType: string;
  type: 'photo' | 'video' | 'gif';
  category: string;
  size: number;
  width: number;
  height: number;
  duration?: number;
  createdAt: number;
  isFavorite: boolean;
  isEnhanced: boolean;
  isDeleted: boolean;
  downloadUrl?: string;
  storagePath?: string;
}
