import { API_CONFIG } from './apiConfig';

/**
 * In-memory session token storage.
 * Keeping tokens in JS memory (instead of localStorage/sessionStorage) reduces
 * exposure to cross-site scripting token extraction.
 */
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export class ApiUnavailableError extends Error {
  public readonly code = 'API_UNAVAILABLE';
  constructor(message = 'Backend Cloudflare Worker endpoint is not configured yet.') {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

export class ApiRequestError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!API_CONFIG.isConfigured) {
    throw new ApiUnavailableError(
      'Cloudflare Worker API base URL (VITE_API_BASE_URL) is not configured. Using clearly separated frontend preview mode.'
    );
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);

  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  try {
    const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
      ...options,
      headers,
      credentials: 'include',
      signal: controller.signal,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (!response.ok) {
      let message = `Request failed with status ${response.status}`;
      try {
        const errPayload = (await response.json()) as { message?: string; error?: string };
        message = errPayload.message || errPayload.error || message;
      } catch {
        // Fallback to status message
      }
      throw new ApiRequestError(message, response.status);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface AdVerificationResult {
  verified: boolean;
  error?: string;
  serverTimestamp?: string;
  unlockedUntil?: string;
  completedStepCount?: number;
}

/**
 * Calls the backend Worker endpoint to verify an advertisement step.
 * Never returns verified=true purely from a client-side timer.
 */
export async function verifyAdStepOnServer(params: {
  videoId: string;
  adId: string;
  stepOrder: number;
}): Promise<AdVerificationResult> {
  if (!API_CONFIG.isConfigured) {
    return {
      verified: false,
      error:
        'Verification service unavailable: Connect VITE_API_BASE_URL to the DIGITAL HUB BD Cloudflare Worker to verify completed ad views server-side.',
    };
  }

  try {
    const result = await apiRequest<AdVerificationResult>(API_CONFIG.endpoints.adUnlock.verifyStep, {
      method: 'POST',
      body: params,
    });
    return result;
  } catch (err) {
    return {
      verified: false,
      error: err instanceof Error ? err.message : 'Unable to verify advertisement completion.',
    };
  }
}
