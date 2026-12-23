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
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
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
      if (isJson) {
        try {
          const errPayload = (await response.json()) as { message?: string; error?: string };
          message = errPayload.message || errPayload.error || message;
        } catch {
          // Keep status message
        }
      } else if (response.status === 404) {
        throw new ApiUnavailableError(
          'API route not found. Start the app with `npx wrangler dev` (or deploy with `wrangler deploy`) so `/api/*` connects to the D1 Worker.'
        );
      }
      throw new ApiRequestError(message, response.status);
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
