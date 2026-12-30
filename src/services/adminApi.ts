import { API_CONFIG } from './apiConfig';
import { apiRequest } from './apiClient';
import type { SiteSettings } from '../types';

export interface AdminStorageSummary {
  provider: 'r2' | 'd1';
  providerLabel: string;
  quotaBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
  videoBytes: number;
  thumbnailBytes: number;
  bannerBytes: number;
  logoBytes: number;
  assetCount: number;
  videoFileCount: number;
  thumbnailFileCount: number;
  bannerFileCount: number;
  logoFileCount: number;
  chunkSizeBytes: number;
  maxVideoBytes: number;
  status: 'healthy' | 'warning' | 'critical';
}

export interface AdminStatusData {
  totalUsers: number;
  totalVideos: number;
  totalPosts?: number;
  publishedVideos: number;
  publishedPosts?: number;
  pendingVideos: number;
  pendingPosts?: number;
  rejectedVideos: number;
  rejectedPosts?: number;
  totalVideoViews: number;
  totalContentViews?: number;
  totalCreators: number;
  totalAdVisits: number;
  totalAdvertisementViews?: number;
  protectedAdPoolCount: number;
  activeAdPoolCount: number;
  adsPerVideo: number;
  storage: AdminStorageSummary;
  database: {
    name: string;
    binding: string;
    schemaReady: boolean;
    missingTables: string[];
  };
}

export interface AdminMediaAsset {
  id: string;
  assetType: 'video' | 'thumbnail' | 'banner' | 'logo';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  totalChunks: number;
  uploadedChunks: number;
  storageBackend: 'd1' | 'r2';
  status: 'uploading' | 'ready' | 'failed';
  inUse: boolean;
  url: string | null;
  createdAt: string;
}

export interface AdminVideoRow {
  id: string;
  channelId: string;
  creatorName: string;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  thumbnailAssetId?: string;
  bannerAssetId?: string;
  durationSec: number;
  views: number;
  likes: number;
  categorySlug: string;
  accessType: 'free' | 'ad_gated' | 'premium';
  priceBdt?: number;
  ageRestricted: boolean;
  status: 'approved' | 'pending' | 'rejected' | 'removed';
  featuredHero: boolean;
  contentType?: 'image_post' | 'video';
  partsCount: number;
  assignedAdsCount: number;
  uploadDate: string;
}

export interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  role: 'user' | 'creator' | 'admin';
  status: 'active' | 'suspended' | 'pending';
  canUpload: boolean;
  videosCount: number;
  avatarTone: string;
  joinedAt: string;
}

export interface AdminCreatorRow {
  id: string;
  ownerUserId?: string;
  name: string;
  handle: string;
  ownerName: string;
  status: 'active' | 'suspended' | 'pending';
  verified: boolean;
  canUpload: boolean;
  postsCount: number;
  totalViews: number;
  createdAt: string;
}

export interface AdminAdsSummary {
  locked: boolean;
  totalSlots: number;
  activeSlots: number;
  adsPerVideo: number;
  totalVisits: number;
  slots: Array<{
    slotNumber: number;
    label: string;
    enabled: boolean;
    visits: number;
  }>;
}

export interface AdminBannerRow {
  id: string;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  imageAssetId?: string;
  imageUrl: string;
  linkTo: string;
  active: boolean;
  order: number;
  createdAt?: string;
}

export interface AdminDatabaseStatus {
  databaseName: string;
  binding: string;
  connected: boolean;
  schemaReady: boolean;
  missingTables: string[];
  storageProvider: string;
  tables: Array<{ name: string; exists: boolean; rowCount: number }>;
}

export interface AdminSecurityStatus {
  adminSecretConfigured: boolean;
  adminPasswordSecretSet: boolean;
  d1Bound: boolean;
  r2Bound: boolean;
  httpsRequest: boolean;
  cookiePolicy: string;
  passwordHashing: string;
  sessionTokenStorage: string;
  csrfProtection: boolean;
  adPoolLocked: boolean;
  activeAdPoolSlots: number;
  totalAdPoolSlots: number;
  activeSessionsTotal: number;
  activeAdminSessions: number;
  hasCurrentSessionHash: boolean;
}

export const adminApi = {
  getStatus: () => apiRequest<AdminStatusData>(API_CONFIG.endpoints.admin.status),
  getStorage: () =>
    apiRequest<{ summary: AdminStorageSummary; assets: AdminMediaAsset[] }>(
      API_CONFIG.endpoints.admin.storage
    ),
  deleteMediaAsset: (id: string, force = false) =>
    apiRequest<{ ok: boolean; freedBytes: number }>(
      API_CONFIG.endpoints.admin.mediaDelete(id, force),
      { method: 'DELETE' }
    ),
  getVideos: () => apiRequest<{ videos: AdminVideoRow[] }>(API_CONFIG.endpoints.admin.videos),
  createVideo: (payload: {
    titleEn: string;
    titleBn?: string;
    descriptionEn?: string;
    descriptionBn?: string;
    creatorName?: string;
    categorySlug: string;
    accessType: 'free' | 'ad_gated' | 'premium';
    priceBdt?: number;
    featuredHero?: boolean;
    ageRestricted?: boolean;
    consentDeclared?: boolean;
    contentType?: 'image_post' | 'video';
    publishStatus: 'approved' | 'pending';
    thumbnailAssetId?: string;
    bannerAssetId?: string;
    parts?: Array<{
      partNumber: number;
      title: string;
      mediaAssetId: string;
      durationSec?: number;
    }>;
  }) =>
    apiRequest<{ video: AdminVideoRow }>(API_CONFIG.endpoints.videos.create, {
      method: 'POST',
      body: payload,
      timeoutMs: 30000,
    }),
  updateVideo: (
    id: string,
    patch: {
      titleEn?: string;
      titleBn?: string;
      descriptionEn?: string;
      descriptionBn?: string;
      creatorName?: string;
      categorySlug?: string;
      accessType?: 'free' | 'ad_gated' | 'premium';
      priceBdt?: number;
      status?: 'approved' | 'pending' | 'rejected' | 'removed';
      featuredHero?: boolean;
      thumbnailAssetId?: string;
      bannerAssetId?: string;
    }
  ) =>
    apiRequest<{ ok: boolean; id: string }>(API_CONFIG.endpoints.admin.video(id), {
      method: 'PATCH',
      body: patch,
    }),
  deleteVideo: (id: string) =>
    apiRequest<{ ok: boolean; id: string }>(API_CONFIG.endpoints.admin.video(id), {
      method: 'DELETE',
    }),
  getUsers: () => apiRequest<{ users: AdminUserRow[] }>(API_CONFIG.endpoints.admin.users),
  deleteUser: (id: string) =>
    apiRequest<{ ok: boolean; id: string }>(API_CONFIG.endpoints.admin.deleteUser(id), {
      method: 'DELETE',
    }),
  updateUserStatus: (id: string, status: 'active' | 'suspended') =>
    apiRequest<{ ok: boolean }>(API_CONFIG.endpoints.admin.updateUserStatus(id), {
      method: 'PATCH',
      body: { status },
    }),
  updateUserUploadPermission: (id: string, canUpload: boolean) =>
    apiRequest<{ ok: boolean; canUpload: boolean }>(
      API_CONFIG.endpoints.admin.updateUserUploadPermission(id),
      { method: 'PATCH', body: { canUpload } }
    ),
  getUserVideos: (id: string) =>
    apiRequest<{
      videos: Array<{
        id: string;
        titleEn: string;
        status: string;
        views: number;
        partsCount: number;
        uploadDate: string;
      }>;
    }>(API_CONFIG.endpoints.admin.userVideos(id)),
  getCreators: () => apiRequest<{ creators: AdminCreatorRow[] }>(API_CONFIG.endpoints.admin.creators),
  updateCreatorStatus: (id: string, patch: { status?: 'active' | 'suspended' | 'pending'; verified?: boolean }) =>
    apiRequest<{ ok: boolean; id: string }>(API_CONFIG.endpoints.admin.creatorStatus(id), {
      method: 'PATCH',
      body: patch,
    }),
  getAdsSummary: () => apiRequest<AdminAdsSummary>(API_CONFIG.endpoints.admin.adsSummary),
  getBanners: () => apiRequest<{ banners: AdminBannerRow[] }>(API_CONFIG.endpoints.admin.banners),
  saveBanner: (payload: {
    id?: string;
    titleEn: string;
    titleBn?: string;
    subtitleEn?: string;
    subtitleBn?: string;
    imageAssetId?: string;
    imageUrl?: string;
    linkTo: string;
    active: boolean;
    order?: number;
  }) =>
    apiRequest<{ ok: boolean; id: string; imageUrl: string }>(API_CONFIG.endpoints.admin.banners, {
      method: 'POST',
      body: payload,
    }),
  deleteBanner: (id: string) =>
    apiRequest<{ ok: boolean }>(API_CONFIG.endpoints.admin.banner(id), { method: 'DELETE' }),
  getSettings: () =>
    apiRequest<{ settings: Partial<SiteSettings> | null; updatedAt: string | null }>(
      API_CONFIG.endpoints.admin.settings
    ),
  saveSettings: (settings: SiteSettings) =>
    apiRequest<{ ok: boolean; updatedAt: string }>(API_CONFIG.endpoints.admin.settings, {
      method: 'PATCH',
      body: { settings },
    }),
  getDatabaseStatus: () =>
    apiRequest<AdminDatabaseStatus>(API_CONFIG.endpoints.admin.databaseStatus),
  verifyDatabase: () =>
    apiRequest<{ ok: boolean; schemaReady: boolean; missingTables: string[] }>(
      API_CONFIG.endpoints.admin.databaseVerify,
      { method: 'POST' }
    ),
  getSecurityStatus: () => apiRequest<AdminSecurityStatus>(API_CONFIG.endpoints.admin.security),
  revokeOtherSessions: () =>
    apiRequest<{ ok: boolean; revokedCount: number }>(
      API_CONFIG.endpoints.admin.revokeOtherSessions,
      { method: 'POST' }
    ),
};
