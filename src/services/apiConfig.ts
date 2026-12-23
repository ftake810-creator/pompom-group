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
      adminSetupStatus: '/api/auth/admin-setup-status',
      setupAdmin: '/api/auth/setup-admin',
    },

    // Authenticated user profile & library persistence
    user: {
      profile: '/api/user/profile',
      library: '/api/user/library',
    },

    // Public catalog & user interactions
    videos: {
      list: '/api/videos',
      create: '/api/videos',
      detail: (id: string) => `/api/videos/${encodeURIComponent(id)}`,
      ads: (id: string) => `/api/videos/${encodeURIComponent(id)}/ads`,
      streamToken: (id: string) => `/api/videos/${encodeURIComponent(id)}/stream-token`,
      like: (id: string) => `/api/videos/${encodeURIComponent(id)}/like`,
      save: (id: string) => `/api/videos/${encodeURIComponent(id)}/save`,
      history: (id: string) => `/api/videos/${encodeURIComponent(id)}/history`,
      comments: (id: string) => `/api/videos/${encodeURIComponent(id)}/comments`,
    },

    // Five-ad link-visit unlock flow (recorded transparently on D1)
    adUnlock: {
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
      users: '/api/admin/users',
      updateUserStatus: (id: string) => `/api/admin/users/${encodeURIComponent(id)}/status`,
      ads: '/api/admin/ads',
    },
  },
} as const;
