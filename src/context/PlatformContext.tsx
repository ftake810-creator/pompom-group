import React, { createContext, useContext, useState } from 'react';
import {
  DEMO_AD_GROUPS,
  DEMO_ADS,
  DEMO_CATEGORIES,
  DEMO_COMMENTS,
  DEMO_CREATORS,
  DEMO_NOTIFICATIONS,
  DEMO_PAYMENTS,
  DEMO_PLANS,
  DEMO_REPORTS,
  DEMO_SITE_SETTINGS,
  DEMO_TRANSACTIONS,
  DEMO_CATALOG_USERS,
  DEMO_VIDEOS,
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
  SiteSettings,
  ToastMessage,
  TransactionRecord,
  UserProfile,
  VideoComment,
  VideoItem,
} from '../types';

interface PlatformContextValue {
  // Catalog & entities
  videos: VideoItem[];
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

  // User interactions (client-side preview state)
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

  // Admin actions (UI preview mutations; require live Worker role verification in production)
  updateUserStatus: (userId: string, status: AccountStatus) => void;
  updateChannelStatus: (channelId: string, status: AccountStatus) => void;
  updateVideoStatus: (videoId: string, status: ContentStatus) => void;
  deleteVideo: (videoId: string) => void;
  upsertAdSlot: (slot: AdSlot) => void;
  deleteAdSlot: (adId: string) => void;
  upsertAdGroup: (group: AdGroup) => void;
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
const UPLOADED_VIDEOS_KEY = 'ppg_uploaded_videos_v1';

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
      const cleaned = Array.from(new Set(urls.filter((u): u is string => typeof u === 'string' && u.startsWith('https://'))));
      if (cleaned.length > 0) {
        safe[id] = cleaned.slice(0, ADS_PER_VIDEO);
      }
    }
  }
  return safe;
}

function ensureVideosHaveAds(list: VideoItem[], savedMap: Record<string, string[]>): VideoItem[] {
  return list.map((video) => {
    const saved = savedMap[video.id];
    const existing = Array.isArray(video.assignedAdUrls) && video.assignedAdUrls.length === ADS_PER_VIDEO
      ? video.assignedAdUrls
      : saved && saved.length === ADS_PER_VIDEO
        ? saved
        : selectConsistentAdUrlsForVideo(video.id, ADS_PER_VIDEO);
    return {
      ...video,
      assignedAdUrls: existing,
    };
  });
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [videos, setVideos] = useState<VideoItem[]>(() => {
    const savedMap = normalizeVideoAdsMap(readJsonStorage<Record<string, string[]>>(VIDEO_ADS_KEY, {}));
    const savedUploads = readJsonStorage<VideoItem[]>(UPLOADED_VIDEOS_KEY, []);
    const mergedUploads = Array.isArray(savedUploads) ? savedUploads : [];
    const seen = new Set(mergedUploads.map((v) => v.id));
    const combined = [...mergedUploads, ...DEMO_VIDEOS.filter((v) => !seen.has(v.id))];
    return ensureVideosHaveAds(combined, savedMap);
  });
  const [categories, setCategories] = useState<CategoryItem[]>(DEMO_CATEGORIES);
  const [channels, setChannels] = useState<CreatorChannel[]>(DEMO_CREATORS);
  const [users, setUsers] = useState<UserProfile[]>(DEMO_CATALOG_USERS);
  const [comments, setComments] = useState<VideoComment[]>(DEMO_COMMENTS);
  const [ads, setAds] = useState<AdSlot[]>(DEMO_ADS);
  const [adGroups, setAdGroups] = useState<AdGroup[]>(DEMO_AD_GROUPS);
  const [plans, setPlans] = useState<MembershipPlan[]>(DEMO_PLANS);
  const [payments, setPayments] = useState<PaymentRecord[]>(DEMO_PAYMENTS);
  const [transactions] = useState<TransactionRecord[]>(DEMO_TRANSACTIONS);
  const [reports, setReports] = useState<ContentReport[]>(DEMO_REPORTS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(DEMO_NOTIFICATIONS);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEMO_SITE_SETTINGS);

  const [likedVideoIds, setLikedVideoIds] = useState<string[]>(['vid-3']);
  const [savedVideoIds, setSavedVideoIds] = useState<string[]>(['vid-1', 'vid-5']);
  const [watchHistoryIds, setWatchHistoryIds] = useState<string[]>(['vid-3', 'vid-4', 'vid-2']);
  const [subscribedChannelIds, setSubscribedChannelIds] = useState<string[]>(['ch-1']);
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

  const toggleLikeVideo = (videoId: string) => {
    const alreadyLiked = likedVideoIds.includes(videoId);
    setLikedVideoIds((prev) =>
      alreadyLiked ? prev.filter((id) => id !== videoId) : [...prev, videoId]
    );
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId ? { ...v, likes: Math.max(0, v.likes + (alreadyLiked ? -1 : 1)) } : v
      )
    );
  };

  const toggleSaveVideo = (videoId: string) => {
    const alreadySaved = savedVideoIds.includes(videoId);
    setSavedVideoIds((prev) =>
      alreadySaved ? prev.filter((id) => id !== videoId) : [videoId, ...prev]
    );
    pushToast({
      variant: 'success',
      title: alreadySaved ? 'Removed from saved list' : 'Saved for later',
    });
  };

  const recordWatchHistory = (videoId: string) => {
    setWatchHistoryIds((prev) => [videoId, ...prev.filter((id) => id !== videoId)].slice(0, 30));
  };

  const toggleSubscribeChannel = (channelId: string) => {
    const already = subscribedChannelIds.includes(channelId);
    setSubscribedChannelIds((prev) =>
      already ? prev.filter((id) => id !== channelId) : [...prev, channelId]
    );
    setChannels((prev) =>
      prev.map((c) =>
        c.id === channelId
          ? { ...c, subscribers: Math.max(0, c.subscribers + (already ? -1 : 1)) }
          : c
      )
    );
    pushToast({
      variant: 'info',
      title: already ? 'Unsubscribed from channel' : 'Subscribed to channel',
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
      authorTone: 'from-[#ED073B] to-[#3B0816]',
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

    const currentMap = normalizeVideoAdsMap(readJsonStorage<Record<string, string[]>>(VIDEO_ADS_KEY, {}));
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
    setChannels((prev) => [newChannel, ...prev]);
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
      uploadDate: new Date().toISOString().slice(0, 10),
    };

    const currentMap = normalizeVideoAdsMap(readJsonStorage<Record<string, string[]>>(VIDEO_ADS_KEY, {}));
    currentMap[videoId] = assignedAdUrls;
    writeJsonStorage(VIDEO_ADS_KEY, currentMap);

    const savedUploads = readJsonStorage<VideoItem[]>(UPLOADED_VIDEOS_KEY, []);
    writeJsonStorage(UPLOADED_VIDEOS_KEY, [newVideo, ...(Array.isArray(savedUploads) ? savedUploads : [])]);

    setVideos((prev) => [newVideo, ...prev]);

    // Sync to independent Cloudflare D1 backend when user session is active.
    void apiRequest<{ video?: { id: string; assignedAdUrls?: string[] } }>(
      API_CONFIG.endpoints.videos.create,
      {
        method: 'POST',
        body: {
          titleEn: newVideo.titleEn,
          titleBn: newVideo.titleBn,
          descriptionEn: newVideo.descriptionEn,
          descriptionBn: newVideo.descriptionBn,
          categorySlug: newVideo.categorySlug,
          channelId: newVideo.channelId,
          accessType: newVideo.accessType,
          priceBdt: newVideo.priceBdt,
          durationSec: newVideo.durationSec,
          downloadAllowed: newVideo.downloadAllowed,
          ageRestricted: newVideo.ageRestricted,
          consentDeclared: newVideo.consentDeclared,
        },
      }
    )
      .then((res) => {
        if (res?.video?.assignedAdUrls && res.video.assignedAdUrls.length === ADS_PER_VIDEO) {
          setVideoAssignedAds(videoId, res.video.assignedAdUrls);
        }
      })
      .catch(() => {
        // Keep locally persisted video & 5 unique random ads when offline/preview
      });

    pushToast({
      variant: 'success',
      title: 'Video submitted for review',
      description: '5 unique advertisement links were automatically assigned.',
    });
  };

  const updateUserStatus = (userId: string, status: AccountStatus) => {
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, status } : u)));
    pushToast({ variant: 'info', title: `User account marked as ${status}` });
  };

  const updateChannelStatus = (channelId: string, status: AccountStatus) => {
    setChannels((prev) =>
      prev.map((c) => (c.id === channelId ? { ...c, status, verified: status === 'active' } : c))
    );
    pushToast({ variant: 'success', title: `Channel status updated to ${status}` });
  };

  const updateVideoStatus = (videoId: string, status: ContentStatus) => {
    setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, status } : v)));
    pushToast({ variant: 'success', title: `Video marked as ${status}` });
  };

  const deleteVideo = (videoId: string) => {
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    pushToast({ variant: 'warning', title: 'Video removed from catalog' });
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

  const upsertAdGroup = (group: AdGroup) => {
    setAdGroups((prev) => {
      const exists = prev.some((g) => g.id === group.id);
      return exists ? prev.map((g) => (g.id === group.id ? group : g)) : [...prev, group];
    });
    pushToast({ variant: 'success', title: 'Advertisement group saved' });
  };

  const upsertCategory = (cat: CategoryItem) => {
    setCategories((prev) => {
      const exists = prev.some((c) => c.id === cat.id);
      return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
    });
    pushToast({ variant: 'success', title: 'Category saved' });
  };

  const deleteCategory = (catId: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== catId));
    pushToast({ variant: 'warning', title: 'Category deleted' });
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
    setSiteSettings((prev) => ({ ...prev, ...patch }));
    pushToast({ variant: 'success', title: 'Website settings saved' });
  };

  return (
    <PlatformContext.Provider
      value={{
        videos,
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
        updateChannelStatus,
        updateVideoStatus,
        deleteVideo,
        upsertAdSlot,
        deleteAdSlot,
        upsertAdGroup,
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
