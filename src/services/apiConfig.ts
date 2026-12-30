/**
 * POM POM GROUP — Independent Cloudflare Worker + D1 API Configuration
 *
 * Uses same-origin `/api/*` routes served by `./worker/index.ts` alongside
 * Cloudflare Workers Static Assets (no external project, no third-party auth).
 *
 * Optionally set `VITE_API_BASE_URL` only if hosting the Worker on a separate origin.
 */

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

export const API_CONFIG = {
  /** Empty by default for same-origin `/api/*` Cloudflare Worker routing. */
  baseUrl: rawBaseUrl.replace(/\/+$/, ''),

  /** True when an explicit external base URL is configured; same-origin `/api/*` is always enabled. */
  hasCustomBaseUrl: rawBaseUrl.trim().length > 0,

  /** Timeout for API requests in milliseconds. */
  timeoutMs: 12000,

  endpoints: {
    health: '/api/health',

    // Independent POM POM GROUP Auth (Cloudflare D1 + HTTP-only session cookies)
    auth: {
      login: '/api/auth/login',
      register: '/api/auth/register',
      logout: '/api/auth/logout',
      me: '/api/auth/session',
      refresh: '/api/auth/refresh',
      adminSetupStatus: '/api/auth/admin-setup-status',
      setupAdmin: '/api/auth/setup-admin',
    },

    // Authenticated user profile & library persistence
    user: {
      profile: '/api/user/profile',
      library: '/api/user/library',
    },

    // Public catalog & user interactions
    settings: '/api/settings',
    media: (id: string) => `/api/media/${encodeURIComponent(id)}`,
    mediaInit: '/api/media/init',
    mediaChunk: (id: string, index: number) =>
      `/api/media/${encodeURIComponent(id)}/chunk/${index}`,
    mediaComplete: (id: string) => `/api/media/${encodeURIComponent(id)}/complete`,
    videos: {
      list: '/api/videos',
      create: '/api/videos',
      detail: (id: string) => `/api/videos/${encodeURIComponent(id)}`,
      view: (id: string) => `/api/videos/${encodeURIComponent(id)}/view`,
      parts: (id: string) => `/api/videos/${encodeURIComponent(id)}/parts`,
      ads: (id: string) => `/api/videos/${encodeURIComponent(id)}/ads`,
      streamToken: (id: string) => `/api/videos/${encodeURIComponent(id)}/stream-token`,
      like: (id: string) => `/api/videos/${encodeURIComponent(id)}/like`,
      save: (id: string) => `/api/videos/${encodeURIComponent(id)}/save`,
      history: (id: string) => `/api/videos/${encodeURIComponent(id)}/history`,
      comments: (id: string) => `/api/videos/${encodeURIComponent(id)}/comments`,
    },

    // Authenticated creator post management (owner-verified on backend)
    creator: {
      posts: '/api/creator/posts',
      post: (id: string) => `/api/creator/posts/${encodeURIComponent(id)}`,
    },

    // Five-ad link-visit unlock flow (recorded transparently on D1)
    adUnlock: {
      startStep: '/api/ad-unlock/step/start',
      verifyStep: '/api/ad-unlock/step/verify',
      sessionStatus: (videoId: string) => `/api/ad-unlock/session/${encodeURIComponent(videoId)}`,
    },

    // Payments & premium content entitlement
    payments: {
      createCheckout: '/api/payments/checkout',
      verify: '/api/payments/verify',
      history: '/api/payments/history',
    },

    // Admin routes (strictly require backend-verified role === 'admin')
    admin: {
      overview: '/api/admin/overview',
      status: '/api/admin/status',
      storage: '/api/admin/storage',
      mediaInit: '/api/admin/media/init',
      mediaChunk: (id: string, index: number) =>
        `/api/admin/media/${encodeURIComponent(id)}/chunk/${index}`,
      mediaComplete: (id: string) => `/api/admin/media/${encodeURIComponent(id)}/complete`,
      mediaDelete: (id: string, force = false) =>
        `/api/admin/media/${encodeURIComponent(id)}${force ? '?force=1' : ''}`,
      videos: '/api/admin/videos',
      video: (id: string) => `/api/admin/videos/${encodeURIComponent(id)}`,
      users: '/api/admin/users',
      deleteUser: (id: string) => `/api/admin/users/${encodeURIComponent(id)}`,
      updateUserStatus: (id: string) => `/api/admin/users/${encodeURIComponent(id)}/status`,
      updateUserUploadPermission: (id: string) =>
        `/api/admin/users/${encodeURIComponent(id)}/upload-permission`,
      userVideos: (id: string) => `/api/admin/users/${encodeURIComponent(id)}/videos`,
      creators: '/api/admin/creators',
      creatorStatus: (id: string) => `/api/admin/creators/${encodeURIComponent(id)}/status`,
      ads: '/api/admin/ads',
      adsSummary: '/api/admin/ads/summary',
      banners: '/api/admin/banners',
      banner: (id: string) => `/api/admin/banners/${encodeURIComponent(id)}`,
      settings: '/api/admin/settings',
      databaseStatus: '/api/admin/database-status',
      databaseVerify: '/api/admin/database-verify',
      security: '/api/admin/security',
      revokeOtherSessions: '/api/admin/security/revoke-other-sessions',
    },
  },
} as const;
