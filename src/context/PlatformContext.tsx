import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEMO_AD_GROUPS,
  DEMO_ADS,
  DEMO_CATEGORIES,
  DEMO_PLANS,
  DEMO_SITE_SETTINGS,
} from '../services/demoData';
import { API_CONFIG } from '../services/apiConfig';
import { apiRequest } from '../services/apiClient';
import {
  ADS_PER_VIDEO,
  selectConsistentAdUrlsForVideo,
  selectRandomUniqueAdUrls,
} from '../utils/adPool';
import type {
  AccountStatus,
  AdGroup,
  AdSlot,
  AdUnlockSession,
  CategoryItem,
  ConfirmOptions,
  ContentReport,
  ContentStatus,
  CreatorChannel,
  MembershipPlan,
  NotificationItem,
  PaymentRecord,
  SiteBanner,
  SiteSettings,
  ToastMessage,
  TransactionRecord,
  UserProfile,
  VideoComment,
  VideoItem,
} from '../types';

interface ApiVideoPayload {
  id: string;
  channelId: string;
  creatorName: string;
  creatorHandle?: string;
  titleEn: string;
  titleBn?: string;
  descriptionEn?: string;
  descriptionBn?: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  durationSec?: number;
  views?: number;
  likes?: number;
  categorySlug?: string;
  accessType?: 'free' | 'ad_gated' | 'premium';
  priceBdt?: number;
  ageRestricted?: boolean;
  status?: ContentStatus;
  featuredHero?: boolean;
  partsCount?: number;
  assignedAdsCount?: number;
  contentType?: 'image_post' | 'video';
  uploadDate?: string;
  createdAt?: string;
}

const FALLBACK_GRADIENTS = [
  'from-[#260812] via-[#101627] to-[#060912]',
  'from-[#1E0C1D] via-[#0F1524] to-[#060912]',
  'from-[#2B0A15] via-[#12192C] to-[#060912]',
  'from-[#1B1228] via-[#0D1322] to-[#060912]',
];

function mapApiVideoToItem(row: ApiVideoPayload, idx: number, savedAdsMap: Record<string, string[]>): VideoItem {
  const savedAds = savedAdsMap[row.id];
  const assignedAdUrls =
    savedAds && savedAds.length === ADS_PER_VIDEO
      ? savedAds
      : selectConsistentAdUrlsForVideo(row.id, ADS_PER_VIDEO);
  const accessType =
    row.accessType === 'premium' || row.accessType === 'free' ? row.accessType : 'ad_gated';
  return {
    id: row.id,
    titleEn: row.titleEn,
    titleBn: row.titleBn || row.titleEn,
    descriptionEn: row.descriptionEn || '',
    descriptionBn: row.descriptionBn || row.descriptionEn || '',
    thumbnailUrl: row.thumbnailUrl ?? row.bannerUrl,
    bannerUrl: row.bannerUrl ?? row.thumbnailUrl,
    fallbackGradient: FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length],
    durationSec: Number(row.durationSec ?? 0),
    views: Number(row.views ?? 0),
    likes: Number(row.likes ?? 0),
    uploadDate: row.uploadDate || new Date().toISOString().slice(0, 10),
    createdAt: row.createdAt || row.uploadDate || new Date().toISOString(),
    categorySlug: row.categorySlug || 'entertainment',
    channelId: row.channelId,
    creatorName: row.creatorName || 'POM POM GROUP',
    hd: true,
    qualityOptions: [],
    accessType,
    priceBdt: row.priceBdt,
    downloadAllowed: false,
    ageRestricted: Boolean(row.ageRestricted),
    adGroupId: 'grp-standard',
    assignedAdUrls,
    status: row.status ?? 'approved',
    featuredHero: Boolean(row.featuredHero),
    trending: true,
    commentsCount: 0,
    consentDeclared: true,
    contentType: row.contentType === 'video' ? 'video' : 'image_post',
    protectedStreamRequired: accessType !== 'free',
  };
}

interface PlatformContextValue {
  // Catalog & entities
  videos: VideoItem[];
  isCatalogLoading: boolean;
  categories: CategoryItem[];
  channels: CreatorChannel[];
  users: UserProfile[];
  comments: VideoComment[];
  ads: AdSlot[];
  adGroups: AdGroup[];
  plans: MembershipPlan[];
  payments: PaymentRecord[];
  transactions: TransactionRecord[];
  reports: ContentReport[];
  notifications: NotificationItem[];
  siteSettings: SiteSettings;
  refreshCatalog: () => Promise<void>;
  updateVideoViewsLocal: (videoId: string, views: number) => void;

  // User interactions (persisted locally for preferences/guest unlocks)
  likedVideoIds: string[];
  savedVideoIds: string[];
  watchHistoryIds: string[];
  subscribedChannelIds: string[];
  unlockedSessions: Record<string, AdUnlockSession>;
  ageVerified: boolean;
  setAgeVerified: (ok: boolean) => void;

  // Global UI overlays
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  confirmDialog: ConfirmOptions | null;
  requestConfirm: (options: ConfirmOptions) => void;
  closeConfirm: () => void;

  // User actions
  toggleLikeVideo: (videoId: string) => void;
  toggleSaveVideo: (videoId: string) => void;
  recordWatchHistory: (videoId: string) => void;
  toggleSubscribeChannel: (channelId: string) => void;
  addComment: (videoId: string, authorName: string, userId: string, content: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  submitReport: (report: Omit<ContentReport, 'id' | 'status' | 'createdAt'>) => void;
  setUnlockSession: (session: AdUnlockSession) => void;
  setVideoAssignedAds: (videoId: string, adUrls: string[]) => void;

  // Creator actions
  createChannel: (channel: Omit<CreatorChannel, 'id' | 'subscribers' | 'totalViews' | 'videosCount' | 'status' | 'verified' | 'createdAt'>) => void;
  uploadVideo: (video: Omit<VideoItem, 'id' | 'views' | 'likes' | 'commentsCount' | 'status' | 'uploadDate'>) => void;

  // Admin actions
  updateUserStatus: (userId: string, status: AccountStatus) => void;
  toggleUserUploadPermission: (userId: string) => void;
  updateChannelStatus: (channelId: string, status: AccountStatus) => void;
  updateVideoStatus: (videoId: string, status: ContentStatus) => void;
  updateVideo: (videoId: string, patch: Partial<VideoItem>) => void;
  deleteVideo: (videoId: string) => void;
  upsertAdSlot: (slot: AdSlot) => void;
  deleteAdSlot: (adId: string) => void;
  recordAdVisit: (targetUrl: string) => void;
  upsertAdGroup: (group: AdGroup) => void;
  upsertBanner: (banner: SiteBanner) => void;
  deleteBanner: (bannerId: string) => void;
  upsertCategory: (cat: CategoryItem) => void;
  deleteCategory: (catId: string) => void;
  upsertPlan: (plan: MembershipPlan) => void;
  updateReportStatus: (reportId: string, status: ContentReport['status']) => void;
  moderateComment: (commentId: string, status: VideoComment['status']) => void;
  updatePaymentStatus: (paymentId: string, status: PaymentRecord['status']) => void;
  broadcastNotification: (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => void;
  updateSiteSettings: (patch: Partial<SiteSettings>) => void;
}

const PlatformContext = createContext<PlatformContextValue | undefined>(undefined);

const AGE_KEY = 'ppg_age_confirmed_v1';
const UNLOCK_KEY = 'ppg_unlocked_videos_v1';
const VIDEO_ADS_KEY = 'ppg_video_ads_v1';
const SITE_SETTINGS_KEY = 'ppg_site_settings_v1';
const LIKED_KEY = 'ppg_liked_posts_v1';
const SAVED_KEY = 'ppg_saved_posts_v1';
const HISTORY_KEY = 'ppg_view_history_v1';
const SUBS_KEY = 'ppg_subscribed_channels_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage failures (private browsing/quota)
  }
}

function normalizeVideoAdsMap(map: Record<string, string[]>): Record<string, string[]> {
  const safe: Record<string, string[]> = {};
  for (const [id, urls] of Object.entries(map ?? {})) {
    if (Array.isArray(urls)) {
      const cleaned = Array.from(
        new Set(urls.filter((u): u is string => typeof u === 'string' && u.startsWith('https://')))
      );
      if (cleaned.length > 0) {
        safe[id] = cleaned.slice(0, ADS_PER_VIDEO);
      }
    }
  }
  return safe;
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(true);
  const [baseCategories, setBaseCategories] = useState<CategoryItem[]>(DEMO_CATEGORIES);
  const [customChannels, setCustomChannels] = useState<CreatorChannel[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [ads, setAds] = useState<AdSlot[]>(DEMO_ADS);
  const [adGroups, setAdGroups] = useState<AdGroup[]>(DEMO_AD_GROUPS);
  const [plans, setPlans] = useState<MembershipPlan[]>(DEMO_PLANS);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [transactions] = useState<TransactionRecord[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    const saved = readJsonStorage<Partial<SiteSettings>>(SITE_SETTINGS_KEY, {});
    return {
      ...DEMO_SITE_SETTINGS,
      ...saved,
      banners: Array.isArray(saved.banners) ? saved.banners : [],
      appDownload: saved.appDownload
        ? { ...DEMO_SITE_SETTINGS.appDownload!, ...saved.appDownload }
        : DEMO_SITE_SETTINGS.appDownload,
    };
  });

  const [likedVideoIds, setLikedVideoIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(LIKED_KEY, [])
  );
  const [savedVideoIds, setSavedVideoIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(SAVED_KEY, [])
  );
  const [watchHistoryIds, setWatchHistoryIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(HISTORY_KEY, [])
  );
  const [subscribedChannelIds, setSubscribedChannelIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(SUBS_KEY, [])
  );
  const [unlockedSessions, setUnlockedSessions] = useState<Record<string, AdUnlockSession>>(() => {
    const raw = readJsonStorage<Record<string, AdUnlockSession>>(UNLOCK_KEY, {});
    const now = Date.now();
    const active: Record<string, AdUnlockSession> = {};
    for (const [vidId, session] of Object.entries(raw ?? {})) {
      if (session?.unlockedUntil && new Date(session.unlockedUntil).getTime() > now) {
        active[vidId] = session;
      }
    }
    return active;
  });

  const [ageVerified, setAgeVerifiedState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(AGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);

  const refreshCatalog = useCallback(async () => {
    try {
      const savedMap = normalizeVideoAdsMap(
        readJsonStorage<Record<string, string[]>>(VIDEO_ADS_KEY, {})
      );
      const [videosRes, settingsRes] = await Promise.all([
        apiRequest<{ videos?: ApiVideoPayload[] }>(API_CONFIG.endpoints.videos.list).catch(() => null),
        apiRequest<{ settings?: Partial<SiteSettings> | null; banners?: SiteBanner[] }>(
          API_CONFIG.endpoints.settings
        ).catch(() => null),
      ]);

      if (videosRes && Array.isArray(videosRes.videos)) {
        setVideos(videosRes.videos.map((row, idx) => mapApiVideoToItem(row, idx, savedMap)));
      }

      if (settingsRes) {
        if (
          Array.isArray(settingsRes.settings?.customCategories) &&
          settingsRes.settings.customCategories.length > 0
        ) {
          setBaseCategories(settingsRes.settings.customCategories);
        }
        setSiteSettings((prev) => {
          const next: SiteSettings = {
            ...prev,
            ...(settingsRes.settings ?? {}),
            banners: Array.isArray(settingsRes.banners) ? settingsRes.banners : prev.banners,
            appDownload: settingsRes.settings?.appDownload
              ? { ...(prev.appDownload ?? DEMO_SITE_SETTINGS.appDownload!), ...settingsRes.settings.appDownload }
              : prev.appDownload,
          };
          writeJsonStorage(SITE_SETTINGS_KEY, next);
          return next;
        });
      }
    } finally {
      setIsCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshCatalog();
      }
    }, 30000);
    const onFocus = () => {
      void refreshCatalog();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshCatalog]);

  // Derive real category counts from live published ('approved') posts only
  const categories = useMemo<CategoryItem[]>(() => {
    const approved = videos.filter((v) => v.status === 'approved');
    return baseCategories.map((cat) => ({
      ...cat,
      videoCount:
        cat.slug === 'trending'
          ? approved.length
          : cat.slug === 'premium'
            ? approved.filter((v) => v.categorySlug === 'premium' || v.accessType === 'premium').length
            : approved.filter((v) => v.categorySlug === cat.slug).length,
    }));
  }, [baseCategories, videos]);

  // Derive real creator channels from live approved posts (plus any pending creator applications)
  const channels = useMemo<CreatorChannel[]>(() => {
    const map = new Map<string, CreatorChannel>();
    for (const v of videos) {
      if (v.status !== 'approved') continue;
      const existing = map.get(v.channelId);
      if (existing) {
        existing.videosCount += 1;
        existing.totalViews += v.views;
      } else {
        map.set(v.channelId, {
          id: v.channelId,
          ownerId: v.channelId,
          name: v.creatorName || 'POM POM GROUP',
          handle: `@${(v.creatorName || 'creator').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'creator'}`,
          description: '',
          bannerUrl: v.thumbnailUrl,
          accentTone: 'from-[#D90429] to-[#260812]',
          subscribers: 0,
          totalViews: v.views,
          videosCount: 1,
          status: 'active',
          verified: false,
          createdAt: v.uploadDate,
          consentDeclared: true,
        });
      }
    }
    for (const c of customChannels) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [videos, customChannels]);

  const setAgeVerified = (ok: boolean) => {
    setAgeVerifiedState(ok);
    try {
      if (ok) window.localStorage.setItem(AGE_KEY, 'true');
      else window.localStorage.removeItem(AGE_KEY);
    } catch {
      // Ignore storage failures
    }
  };

  const pushToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  const requestConfirm = (options: ConfirmOptions) => setConfirmDialog(options);
  const closeConfirm = () => setConfirmDialog(null);

  const updateVideoViewsLocal = useCallback((videoId: string, views: number) => {
    setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, views } : v)));
  }, []);

  const toggleLikeVideo = (videoId: string) => {
    const alreadyLiked = likedVideoIds.includes(videoId);
    setLikedVideoIds((prev) => {
      const next = alreadyLiked ? prev.filter((id) => id !== videoId) : [...prev, videoId];
      writeJsonStorage(LIKED_KEY, next);
      return next;
    });
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId ? { ...v, likes: Math.max(0, v.likes + (alreadyLiked ? -1 : 1)) } : v
      )
    );
  };

  const toggleSaveVideo = (videoId: string) => {
    const alreadySaved = savedVideoIds.includes(videoId);
    setSavedVideoIds((prev) => {
      const next = alreadySaved ? prev.filter((id) => id !== videoId) : [videoId, ...prev];
      writeJsonStorage(SAVED_KEY, next);
      return next;
    });
    pushToast({
      variant: 'success',
      title: alreadySaved ? 'Removed from saved list' : 'Saved for later',
    });
  };

  const recordWatchHistory = (videoId: string) => {
    setWatchHistoryIds((prev) => {
      const next = [videoId, ...prev.filter((id) => id !== videoId)].slice(0, 30);
      writeJsonStorage(HISTORY_KEY, next);
      return next;
    });
  };

  const toggleSubscribeChannel = (channelId: string) => {
    const already = subscribedChannelIds.includes(channelId);
    setSubscribedChannelIds((prev) => {
      const next = already ? prev.filter((id) => id !== channelId) : [...prev, channelId];
      writeJsonStorage(SUBS_KEY, next);
      return next;
    });
    pushToast({
      variant: 'info',
      title: already ? 'Unfollowed creator' : 'Following creator',
    });
  };

  const addComment = (videoId: string, authorName: string, userId: string, content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    const newComment: VideoComment = {
      id: `cmt-${Date.now()}`,
      videoId,
      userId,
      authorName,
      authorTone: 'from-[#D90429] to-[#260812]',
      content: trimmed,
      createdAt: new Date().toISOString().slice(0, 10),
      likes: 0,
      status: 'visible',
    };
    setComments((prev) => [newComment, ...prev]);
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, commentsCount: v.commentsCount + 1 } : v))
    );
    pushToast({ variant: 'success', title: 'Comment posted' });
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const submitReport = (report: Omit<ContentReport, 'id' | 'status' | 'createdAt'>) => {
    const created: ContentReport = {
      ...report,
      id: `rep-${Date.now()}`,
      status: 'open',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setReports((prev) => [created, ...prev]);
    pushToast({
      variant: 'success',
      title: 'Report submitted for moderation',
      description: 'Our safety team will review this report promptly.',
    });
  };

  const setUnlockSession = (session: AdUnlockSession) => {
    setUnlockedSessions((prev) => {
      const next = { ...prev, [session.videoId]: session };
      writeJsonStorage(UNLOCK_KEY, next);
      return next;
    });
  };

  const setVideoAssignedAds = (videoId: string, adUrls: string[]) => {
    const uniqueUrls = Array.from(
      new Set(adUrls.filter((u): u is string => typeof u === 'string' && u.startsWith('https://')))
    ).slice(0, ADS_PER_VIDEO);
    if (uniqueUrls.length === 0) return;

    const currentMap = normalizeVideoAdsMap(
      readJsonStorage<Record<string, string[]>>(VIDEO_ADS_KEY, {})
    );
    currentMap[videoId] = uniqueUrls;
    writeJsonStorage(VIDEO_ADS_KEY, currentMap);

    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, assignedAdUrls: uniqueUrls } : v))
    );
  };

  const createChannel: PlatformContextValue['createChannel'] = (input) => {
    const newChannel: CreatorChannel = {
      ...input,
      id: `ch-${Date.now()}`,
      subscribers: 0,
      totalViews: 0,
      videosCount: 0,
      status: 'pending',
      verified: false,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setCustomChannels((prev) => [newChannel, ...prev]);
    pushToast({
      variant: 'success',
      title: 'Channel application submitted',
      description: 'Pending administrator review and approval.',
    });
  };

  const uploadVideo: PlatformContextValue['uploadVideo'] = (input) => {
    const videoId = `vid-${Date.now()}`;
    const assignedAdUrls = selectRandomUniqueAdUrls(ADS_PER_VIDEO);
    const newVideo: VideoItem = {
      ...input,
      id: videoId,
      assignedAdUrls,
      views: 0,
      likes: 0,
      commentsCount: 0,
      status: 'pending',
      contentType: input.contentType ?? 'image_post',
      uploadDate: new Date().toISOString().slice(0, 10),
    };

    setVideos((prev) => [newVideo, ...prev]);

    void apiRequest<{ video?: { id: string; assignedAdUrls?: string[] } }>(
      API_CONFIG.endpoints.videos.create,
      {
        method: 'POST',
        body: {
          titleEn: newVideo.titleEn,
          titleBn: newVideo.titleBn,
          descriptionEn: newVideo.descriptionEn,
          descriptionBn: newVideo.descriptionBn,
          creatorName: newVideo.creatorName,
          categorySlug: newVideo.categorySlug,
          channelId: newVideo.channelId,
          accessType: newVideo.accessType,
          priceBdt: newVideo.priceBdt,
          ageRestricted: newVideo.ageRestricted,
          consentDeclared: newVideo.consentDeclared,
          contentType: 'image_post',
        },
      }
    )
      .then((res) => {
        if (res?.video?.assignedAdUrls && res.video.assignedAdUrls.length === ADS_PER_VIDEO) {
          setVideoAssignedAds(res.video.id || videoId, res.video.assignedAdUrls);
        }
        void refreshCatalog();
      })
      .catch(() => {
        // Keep local feedback silent on offline preview
      });

    pushToast({
      variant: 'success',
      title: 'Post submitted for review',
      description: '5 unique advertisement links were automatically assigned.',
    });
  };

  const updateUserStatus = (userId: string, status: AccountStatus) => {
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, status } : u)));
    pushToast({ variant: 'info', title: `User account marked as ${status}` });
  };

  const toggleUserUploadPermission = (userId: string) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== userId) return u;
        const nextAllowed = !(u.canUpload ?? u.role !== 'user');
        pushToast({
          variant: 'info',
          title: nextAllowed ? 'Upload permission enabled' : 'Upload permission paused',
        });
        return { ...u, canUpload: nextAllowed };
      })
    );
  };

  const updateChannelStatus = (channelId: string, status: AccountStatus) => {
    setCustomChannels((prev) =>
      prev.map((c) => (c.id === channelId ? { ...c, status, verified: status === 'active' } : c))
    );
    pushToast({ variant: 'success', title: `Creator status updated to ${status}` });
  };

  const updateVideoStatus = (videoId: string, status: ContentStatus) => {
    setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, status } : v)));
    pushToast({ variant: 'success', title: `Post marked as ${status}` });
  };

  const updateVideo = (videoId: string, patch: Partial<VideoItem>) => {
    setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, ...patch } : v)));
    pushToast({ variant: 'success', title: 'Post details updated' });
  };

  const deleteVideo = (videoId: string) => {
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    pushToast({ variant: 'warning', title: 'Post removed from feed' });
  };

  const upsertAdSlot = (slot: AdSlot) => {
    setAds((prev) => {
      const exists = prev.some((a) => a.id === slot.id);
      return exists ? prev.map((a) => (a.id === slot.id ? slot : a)) : [...prev, slot];
    });
    pushToast({ variant: 'success', title: 'Advertisement slot saved' });
  };

  const deleteAdSlot = (adId: string) => {
    setAds((prev) => prev.filter((a) => a.id !== adId));
    pushToast({ variant: 'warning', title: 'Advertisement slot deleted' });
  };

  const recordAdVisit = (targetUrl: string) => {
    setAds((prev) =>
      prev.map((a) => (a.targetUrl === targetUrl ? { ...a, impressions: a.impressions + 1 } : a))
    );
  };

  const upsertAdGroup = (group: AdGroup) => {
    setAdGroups((prev) => {
      const exists = prev.some((g) => g.id === group.id);
      return exists ? prev.map((g) => (g.id === group.id ? group : g)) : [...prev, group];
    });
    pushToast({ variant: 'success', title: 'Advertisement group saved' });
  };

  const upsertBanner = (banner: SiteBanner) => {
    setSiteSettings((prev) => {
      const list = prev.banners ?? [];
      const exists = list.some((b) => b.id === banner.id);
      const nextBanners = (exists
        ? list.map((b) => (b.id === banner.id ? banner : b))
        : [...list, banner]
      ).sort((a, b) => a.order - b.order);
      const next = { ...prev, banners: nextBanners };
      writeJsonStorage(SITE_SETTINGS_KEY, next);
      return next;
    });
    pushToast({ variant: 'success', title: 'Banner saved' });
  };

  const deleteBanner = (bannerId: string) => {
    setSiteSettings((prev) => {
      const nextBanners = (prev.banners ?? []).filter((b) => b.id !== bannerId);
      const next = { ...prev, banners: nextBanners };
      writeJsonStorage(SITE_SETTINGS_KEY, next);
      return next;
    });
    pushToast({ variant: 'warning', title: 'Banner deleted' });
  };

  const upsertCategory = (cat: CategoryItem) => {
    setBaseCategories((prev) => {
      const exists = prev.some((c) => c.id === cat.id);
      const nextCats = exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
      setSiteSettings((sPrev) => {
        const nextSettings = { ...sPrev, customCategories: nextCats };
        writeJsonStorage(SITE_SETTINGS_KEY, nextSettings);
        return nextSettings;
      });
      return nextCats;
    });
    pushToast({ variant: 'success', title: 'Category updated' });
  };

  const deleteCategory = (catId: string) => {
    setBaseCategories((prev) => {
      const nextCats = prev.filter((c) => c.id !== catId);
      setSiteSettings((sPrev) => {
        const nextSettings = { ...sPrev, customCategories: nextCats };
        writeJsonStorage(SITE_SETTINGS_KEY, nextSettings);
        return nextSettings;
      });
      return nextCats;
    });
    pushToast({ variant: 'warning', title: 'Category removed' });
  };

  const upsertPlan = (plan: MembershipPlan) => {
    setPlans((prev) => {
      const exists = prev.some((p) => p.id === plan.id);
      return exists ? prev.map((p) => (p.id === plan.id ? plan : p)) : [...prev, plan];
    });
    pushToast({ variant: 'success', title: 'Membership plan updated' });
  };

  const updateReportStatus = (reportId: string, status: ContentReport['status']) => {
    setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
    pushToast({ variant: 'success', title: `Report updated to ${status}` });
  };

  const moderateComment = (commentId: string, status: VideoComment['status']) => {
    setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, status } : c)));
    pushToast({ variant: 'info', title: `Comment marked ${status}` });
  };

  const updatePaymentStatus = (paymentId: string, status: PaymentRecord['status']) => {
    setPayments((prev) => prev.map((p) => (p.id === paymentId ? { ...p, status } : p)));
    pushToast({ variant: 'success', title: `Payment marked ${status}` });
  };

  const broadcastNotification = (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => {
    setNotifications((prev) => [
      { ...item, id: `not-${Date.now()}`, timestamp: 'Just now', read: false },
      ...prev,
    ]);
    pushToast({ variant: 'success', title: 'Announcement sent' });
  };

  const updateSiteSettings = (patch: Partial<SiteSettings>) => {
    setSiteSettings((prev) => {
      const next = {
        ...prev,
        ...patch,
        appDownload: patch.appDownload
          ? { ...(prev.appDownload ?? DEMO_SITE_SETTINGS.appDownload!), ...patch.appDownload }
          : prev.appDownload,
      };
      writeJsonStorage(SITE_SETTINGS_KEY, next);
      return next;
    });
    pushToast({ variant: 'success', title: 'Website settings saved' });
  };

  return (
    <PlatformContext.Provider
      value={{
        videos,
        isCatalogLoading,
        categories,
        channels,
        users,
        comments,
        ads,
        adGroups,
        plans,
        payments,
        transactions,
        reports,
        notifications,
        siteSettings,
        refreshCatalog,
        updateVideoViewsLocal,
        likedVideoIds,
        savedVideoIds,
        watchHistoryIds,
        subscribedChannelIds,
        unlockedSessions,
        ageVerified,
        setAgeVerified,
        searchQuery,
        setSearchQuery,
        toasts,
        pushToast,
        dismissToast,
        confirmDialog,
        requestConfirm,
        closeConfirm,
        toggleLikeVideo,
        toggleSaveVideo,
        recordWatchHistory,
        toggleSubscribeChannel,
        addComment,
        markNotificationRead,
        markAllNotificationsRead,
        submitReport,
        setUnlockSession,
        setVideoAssignedAds,
        createChannel,
        uploadVideo,
        updateUserStatus,
        toggleUserUploadPermission,
        updateChannelStatus,
        updateVideoStatus,
        updateVideo,
        deleteVideo,
        upsertAdSlot,
        deleteAdSlot,
        recordAdVisit,
        upsertAdGroup,
        upsertBanner,
        deleteBanner,
        upsertCategory,
        deleteCategory,
        upsertPlan,
        updateReportStatus,
        moderateComment,
        updatePaymentStatus,
        broadcastNotification,
        updateSiteSettings,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
