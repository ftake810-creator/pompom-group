import { API_CONFIG } from './apiConfig';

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

type UnauthorizedHandler = (code: string | undefined, message: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function notifyUnauthorized(code: string | undefined, message: string): void {
  unauthorizedHandler?.(code, message);
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

/**
 * Same-origin fetch wrapper using HTTP-only session cookies (`credentials: 'include'`).
 * Never stores tokens or credentials in localStorage/sessionStorage.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);

  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');

  try {
    let response: Response;
    try {
      response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
        ...options,
        headers,
        credentials: 'include',
        signal: controller.signal,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch {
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

      if (
        response.status === 401 &&
        !path.startsWith('/api/auth/login') &&
        !path.startsWith('/api/auth/register') &&
        !path.startsWith('/api/auth/session')
      ) {
        notifyUnauthorized(code, message);
      }

      throw new ApiRequestError(message, response.status, code);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    if (!isJson) {
      // e.g., Vite static preview returning index.html for /api/* when Worker isn't running
      throw new ApiUnavailableError(
        'Backend Worker API is not active on this server. Run `npx wrangler dev` locally or deploy to Cloudflare Workers with D1.'
      );
    }

    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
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

/**
 * Records an advertisement link-visit step with the backend Worker + D1.
 * Transparently distinguishes link-visit recording from verified provider ad views.
 */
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
