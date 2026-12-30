import { API_CONFIG } from './apiConfig';
import type { UserProfile } from '../types';

export class ApiUnavailableError extends Error {
  public readonly code = 'API_UNAVAILABLE';
  constructor(
    message = 'POM POM GROUP backend API is unreachable. Run with Cloudflare Workers (`npx wrangler dev`) and D1 migrations applied.'
  ) {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

/**
 * In-memory session token ONLY (never persisted to localStorage or sessionStorage).
 * Paired with the server's HttpOnly cookie so uploads stay authenticated even when
 * mobile WebViews, Safari, or cross-site iframes drop cookies on binary PUT requests.
 */
let inMemorySessionToken: string | null = null;
let lastSessionVerifiedAt = 0;

export function setSessionToken(token: string | null | undefined): void {
  inMemorySessionToken = typeof token === 'string' && token.trim() ? token.trim() : null;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

export function setLastSessionVerifiedAt(ts: number): void {
  lastSessionVerifiedAt = ts;
}

export function getLastSessionVerifiedAt(): number {
  return lastSessionVerifiedAt;
}

export function buildAuthHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (inMemorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }
  return headers;
}

type UnauthorizedHandler = (code: string | undefined, message: string) => void;
type SessionRefreshedHandler = (user: UserProfile, expiresAt?: string) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let sessionRefreshedHandler: SessionRefreshedHandler | null = null;
let lastUnauthorizedAt = 0;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function registerSessionRefreshedHandler(handler: SessionRefreshedHandler | null): void {
  sessionRefreshedHandler = handler;
}

export function notifyUnauthorized(code: string | undefined, message: string): void {
  const now = Date.now();
  // Deduplicate rapid parallel 401 notifications within 1.5s
  if (now - lastUnauthorizedAt < 1500) return;
  lastUnauthorizedAt = now;
  setSessionToken(null);
  unauthorizedHandler?.(code, message);
}

export type RefreshOutcome = 'refreshed' | 'invalid' | 'unavailable';

let inFlightRefresh: Promise<RefreshOutcome> | null = null;

/**
 * Single-flight session refresh lock: ensures simultaneous 401s or proactive
 * keep-alive checks trigger ONLY ONE `/api/auth/refresh` request.
 * Never logs out users on transient network or 5xx server failures.
 */
export function attemptSessionRefresh(): Promise<RefreshOutcome> {
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async (): Promise<RefreshOutcome> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${API_CONFIG.baseUrl}${API_CONFIG.endpoints.auth.refresh}`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(),
        signal: controller.signal,
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          return 'unavailable';
        }
        const data = (await res.json()) as {
          user?: UserProfile;
          sessionToken?: string;
          expiresAt?: string;
        };
        if (data.sessionToken) {
          setSessionToken(data.sessionToken);
        }
        if (data.user) {
          lastSessionVerifiedAt = Date.now();
          sessionRefreshedHandler?.(data.user, data.expiresAt);
          return 'refreshed';
        }
        return 'invalid';
      }

      if (res.status === 401) {
        setSessionToken(null);
        return 'invalid';
      }

      // Transient 5xx / 429 / 403 / non-auth error: DO NOT invalidate active user state
      return 'unavailable';
    } catch {
      return 'unavailable';
    } finally {
      window.clearTimeout(timer);
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
  /** Internal flag to prevent infinite retry loops after a single refresh attempt. */
  _skipAuthRefresh?: boolean;
}

function isAuthLifecyclePath(path: string): boolean {
  return (
    path.startsWith('/api/auth/login') ||
    path.startsWith('/api/auth/register') ||
    path.startsWith('/api/auth/setup-admin') ||
    path.startsWith('/api/auth/session') ||
    path.startsWith('/api/auth/refresh') ||
    path.startsWith('/api/auth/logout')
  );
}

/**
 * Same-origin fetch wrapper using both HttpOnly session cookies (`credentials: 'include'`)
 * and in-memory `Authorization: Bearer` tokens with single-flight automatic refresh.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { timeoutMs = API_CONFIG.timeoutMs, _skipAuthRefresh = false, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  // Respect caller-provided AbortSignal while enforcing request timeout
  const externalSignal = fetchOptions.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const headers = buildAuthHeaders(fetchOptions.headers);
  const rawBody = fetchOptions.body;
  let serializedBody: BodyInit | undefined;

  if (rawBody !== undefined && rawBody !== null) {
    if (typeof FormData !== 'undefined' && rawBody instanceof FormData) {
      // Never set Content-Type manually for FormData — browser generates multipart boundary
      headers.delete('Content-Type');
      serializedBody = rawBody;
    } else if (typeof Blob !== 'undefined' && rawBody instanceof Blob) {
      serializedBody = rawBody;
    } else if (rawBody instanceof ArrayBuffer || ArrayBuffer.isView(rawBody)) {
      serializedBody = rawBody as BodyInit;
    } else if (typeof URLSearchParams !== 'undefined' && rawBody instanceof URLSearchParams) {
      serializedBody = rawBody;
    } else if (typeof rawBody === 'string') {
      serializedBody = rawBody;
    } else {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      serializedBody = JSON.stringify(rawBody);
    }
  }

  try {
    let response: Response;
    try {
      response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
        ...fetchOptions,
        headers,
        credentials: 'include',
        signal: controller.signal,
        body: serializedBody,
      });
    } catch (fetchErr) {
      if (externalSignal?.aborted) {
        throw new ApiRequestError('Request cancelled.', 0, 'CANCELLED');
      }
      if (fetchErr instanceof DOMException && fetchErr.name === 'AbortError') {
        throw new ApiUnavailableError('Request timed out. Please check your connection and try again.');
      }
      throw new ApiUnavailableError(
        'Unable to reach the POM POM GROUP API server. Ensure the Cloudflare Worker and D1 database are running.'
      );
    }

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');

    if (!response.ok) {
      let message = `Request failed with status ${response.status}`;
      let code: string | undefined;
      if (isJson) {
        try {
          const errPayload = (await response.json()) as {
            message?: string;
            error?: string;
            code?: string;
          };
          message = errPayload.message || errPayload.error || message;
          code = errPayload.code;
        } catch {
          // Keep status message
        }
      } else if (response.status === 404) {
        throw new ApiUnavailableError(
          'API route not found. Start the app with `npx wrangler dev` (or deploy with `wrangler deploy`) so `/api/*` connects to the D1 Worker.'
        );
      }

      if (response.status === 401 && !isAuthLifecyclePath(path)) {
        if (!_skipAuthRefresh) {
          const refreshOutcome = await attemptSessionRefresh();
          if (refreshOutcome === 'refreshed') {
            return apiRequest<T>(path, { ...options, _skipAuthRefresh: true });
          }
          if (refreshOutcome === 'invalid') {
            notifyUnauthorized(code ?? 'SESSION_EXPIRED', message);
            throw new ApiRequestError(
              'Your session has expired. Please sign in again.',
              401,
              code ?? 'SESSION_EXPIRED'
            );
          }
          // Transient server/network issue during refresh: DO NOT log the user out
          throw new ApiRequestError(
            'Could not verify your session due to a temporary server connection issue. Your work is preserved — please retry.',
            503,
            'REFRESH_UNAVAILABLE'
          );
        }
        notifyUnauthorized(code ?? 'SESSION_EXPIRED', message);
      }

      throw new ApiRequestError(message, response.status, code);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    if (!isJson) {
      throw new ApiUnavailableError(
        'Backend Worker API is not active on this server. Run `npx wrangler dev` locally or deploy to Cloudflare Workers with D1.'
      );
    }

    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export interface AdVerificationResult {
  verified: boolean;
  recorded?: boolean;
  verifiedView?: boolean;
  verificationMode?: string;
  error?: string;
  serverTimestamp?: string;
  unlockedUntil?: string;
  completedStepCount?: number;
}

export async function startAdStepOnServer(params: {
  videoId: string;
  adId: string;
  adUrl?: string;
  stepOrder: number;
}): Promise<{ ok: boolean; startedAt?: string; countdownSeconds?: number; error?: string }> {
  try {
    return await apiRequest<{ ok: boolean; startedAt?: string; countdownSeconds?: number }>(
      API_CONFIG.endpoints.adUnlock.startStep,
      { method: 'POST', body: params }
    );
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to start countdown step.',
    };
  }
}

export async function fetchAdUnlockSession(videoId: string): Promise<{
  completedAdIds: string[];
  unlockedUntil: string | null;
}> {
  try {
    const res = await apiRequest<{
      completedAdIds?: string[];
      unlockedUntil?: string | null;
    }>(API_CONFIG.endpoints.adUnlock.sessionStatus(videoId));
    return {
      completedAdIds: Array.isArray(res.completedAdIds) ? res.completedAdIds : [],
      unlockedUntil: res.unlockedUntil ?? null,
    };
  } catch {
    return { completedAdIds: [], unlockedUntil: null };
  }
}

export async function verifyAdStepOnServer(params: {
  videoId: string;
  adId: string;
  adUrl?: string;
  stepOrder: number;
}): Promise<AdVerificationResult> {
  try {
    return await apiRequest<AdVerificationResult>(API_CONFIG.endpoints.adUnlock.verifyStep, {
      method: 'POST',
      body: params,
    });
  } catch (err) {
    return {
      verified: false,
      recorded: false,
      verifiedView: false,
      error: err instanceof Error ? err.message : 'Unable to record advertisement step.',
    };
  }
}

export async function recordVideoViewOnServer(videoId: string): Promise<number | null> {
  try {
    const res = await apiRequest<{ ok: boolean; views?: number }>(
      API_CONFIG.endpoints.videos.view(videoId),
      { method: 'POST' }
    );
    return typeof res.views === 'number' ? res.views : null;
  } catch {
    return null;
  }
}
