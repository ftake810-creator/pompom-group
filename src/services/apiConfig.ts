/**
 * DIGITAL HUB BD — Cloudflare Worker API Integration Configuration
 *
 * IMPORTANT:
 * - No existing Worker endpoint URLs or backend source files were provided in this workspace.
 * - All paths below are documented PLACEHOLDERS intended to be mapped to the existing
 *   DIGITAL HUB BD Cloudflare Worker and database.
 * - Do NOT create a second database, replace existing user IDs/password hashes, or use
 *   Firebase / Google OAuth.
 * - Configure VITE_API_BASE_URL in your deployment environment once endpoints are verified.
 */

const rawBaseUrl =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  (import.meta.env.VITE_WORKER_API_BASE_URL as string | undefined) ??
  '';

export const API_CONFIG = {
  /** Base URL of the existing DIGITAL HUB BD Cloudflare Worker (empty until configured). */
  baseUrl: rawBaseUrl.replace(/\/+$/, ''),

  /** Whether a live Cloudflare Worker API endpoint has been configured. */
  isConfigured: rawBaseUrl.trim().length > 0,

  /** Timeout for API requests in milliseconds. */
  timeoutMs: 12000,

  /**
   * Placeholder endpoint routes — update each path to match your existing
   * Cloudflare Worker router before deploying to production.
   */
  endpoints: {
    // Existing DIGITAL HUB BD Auth endpoints (must preserve existing users/hashes/roles)
    auth: {
      login: '/api/auth/login',
      register: '/api/auth/register',
      logout: '/api/auth/logout',
      me: '/api/auth/session',
      refresh: '/api/auth/refresh',
    },

    // Public catalog & channels
    videos: {
      list: '/api/videos',
      detail: (id: string) => `/api/videos/${encodeURIComponent(id)}`,
      streamToken: (id: string) => `/api/videos/${encodeURIComponent(id)}/stream-token`,
      like: (id: string) => `/api/videos/${encodeURIComponent(id)}/like`,
      comments: (id: string) => `/api/videos/${encodeURIComponent(id)}/comments`,
    },

    // Five-ad unlock server verification (MUST validate server-side; never trust client timer)
    adUnlock: {
      startSession: '/api/ad-unlock/session/start',
      verifyStep: '/api/ad-unlock/step/verify',
      sessionStatus: (videoId: string) => `/api/ad-unlock/session/${encodeURIComponent(videoId)}`,
      groups: '/api/ad-unlock/groups',
    },

    // Creator studio & channel management
    creator: {
      applyChannel: '/api/creator/channels',
      uploadVideo: '/api/creator/videos',
      analytics: '/api/creator/analytics',
      earnings: '/api/creator/earnings',
      plans: '/api/membership/plans',
    },

    // Payments & premium content entitlement
    payments: {
      createCheckout: '/api/payments/checkout',
      verify: '/api/payments/verify',
      history: '/api/payments/history',
    },

    // Moderation & safety reports
    reports: {
      submit: '/api/reports',
    },

    // Admin routes (MUST verify admin role server-side — never trust frontend email string)
    admin: {
      overview: '/api/admin/overview',
      users: '/api/admin/users',
      updateUserStatus: (id: string) => `/api/admin/users/${encodeURIComponent(id)}/status`,
      channels: '/api/admin/channels',
      approveChannel: (id: string) => `/api/admin/channels/${encodeURIComponent(id)}/decision`,
      videos: '/api/admin/videos',
      approveVideo: (id: string) => `/api/admin/videos/${encodeURIComponent(id)}/decision`,
      ads: '/api/admin/ads',
      adGroups: '/api/admin/ad-groups',
      categories: '/api/admin/categories',
      plans: '/api/admin/plans',
      payments: '/api/admin/payments',
      reports: '/api/admin/reports',
      settings: '/api/admin/settings',
    },
  },
} as const;
