import { API_CONFIG } from './apiConfig';
import {
  apiRequest,
  attemptSessionRefresh,
  buildAuthHeaders,
  getLastSessionVerifiedAt,
  notifyUnauthorized,
} from './apiClient';

export type MediaAssetType = 'video' | 'thumbnail' | 'banner' | 'logo';

const UPLOAD_REQUEST_TIMEOUT_MS = 60_000;

export const ACCEPTED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/3gpp',
  'video/ogg',
];

export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export interface UploadedMediaAsset {
  id: string;
  assetType: MediaAssetType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageBackend: 'd1' | 'r2';
  url: string;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(2)} ${units[idx]}`;
}

export function validateVideoFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const validExt = ['mp4', 'webm', 'mov', 'mkv', '3gp', 'ogv', 'ogg'].includes(ext);
  if (!ACCEPTED_VIDEO_TYPES.includes(mime) && !validExt) {
    return 'Unsupported video format. Please select MP4, WebM, MOV, MKV, or 3GP.';
  }
  if (file.size <= 0) {
    return 'The selected video file is empty.';
  }
  return null;
}

export function validateImageFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
  if (!ACCEPTED_IMAGE_TYPES.includes(mime) && !validExt) {
    return 'Unsupported image format. Please select JPG, PNG, or WebP.';
  }
  if (file.size <= 0) {
    return 'The selected image file is empty.';
  }
  if (file.size > 10 * 1024 * 1024) {
    return 'Image file must be smaller than 10 MB.';
  }
  return null;
}

function inferMimeType(file: File, assetType: MediaAssetType): string {
  const raw = (file.type || '').toLowerCase();
  if (raw) return raw === 'image/jpg' ? 'image/jpeg' : raw;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (assetType === 'video') {
    if (ext === 'webm') return 'video/webm';
    if (ext === 'mov') return 'video/quicktime';
    if (ext === 'mkv') return 'video/x-matroska';
    if (ext === '3gp') return 'video/3gpp';
    if (ext === 'ogv' || ext === 'ogg') return 'video/ogg';
    return 'video/mp4';
  }
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function uploadChunkWithAuthRetry(
  url: string,
  chunkBuf: ArrayBuffer,
  externalSignal?: AbortSignal
): Promise<void> {
  let refreshedOnce = false;
  let attempts = 0;
  let lastErr: Error | null = null;

  while (attempts < 3) {
    if (externalSignal?.aborted) {
      throw new Error('Upload cancelled.');
    }
    attempts++;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), UPLOAD_REQUEST_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const headers = buildAuthHeaders({ 'Content-Type': 'application/octet-stream' });
      const res = await fetch(url, {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: chunkBuf,
        signal: controller.signal,
      });

      if (res.ok) return;

      let message = `Chunk upload failed (HTTP ${res.status})`;
      let code: string | undefined;
      try {
        const payload = (await res.json()) as { error?: string; code?: string };
        if (payload.error) message = payload.error;
        code = payload.code;
      } catch {
        // Keep HTTP status message
      }

      if (res.status === 401) {
        if (!refreshedOnce) {
          refreshedOnce = true;
          const outcome = await attemptSessionRefresh();
          if (outcome === 'refreshed') {
            // Do not count a successful auth recovery against transient network retries
            attempts = Math.max(0, attempts - 1);
            continue;
          }
          if (outcome === 'unavailable') {
            throw new Error(
              'Could not verify your session due to a temporary server connection issue. Your form data is preserved — please retry.'
            );
          }
        }
        notifyUnauthorized(code ?? 'SESSION_EXPIRED', message);
        throw new Error('Your session has expired. Please sign in again.');
      }

      // Non-retryable client errors (400/403/404/409/413) should fail cleanly without logging out
      if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
        throw new Error(message);
      }

      lastErr = new Error(message);
    } catch (err) {
      if (externalSignal?.aborted) {
        throw new Error('Upload cancelled.');
      }
      const asErr = err instanceof Error ? err : new Error('Network upload error.');
      // Re-throw fatal auth/client validation messages immediately without retrying
      if (
        asErr.message.includes('session has expired') ||
        asErr.message.includes('temporary server connection issue') ||
        asErr.message.includes('Access Denied') ||
        asErr.message.includes('Upload session') ||
        asErr.message.includes('Unsupported') ||
        asErr.message.includes('exceeds')
      ) {
        throw asErr;
      }
      lastErr = asErr;
    } finally {
      window.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }

    if (attempts < 3) {
      await delay(attempts === 1 ? 300 : 800);
    }
  }

  throw lastErr ?? new Error('Failed to upload file chunk. Please retry.');
}

/**
 * Uploads a real video or image file from the user's device in 512 KB chunks
 * directly to the Cloudflare Worker storage backend (R2 if bound, otherwise D1).
 * Uses Bearer + Cookie dual auth with proactive session keep-alive and safe retry.
 */
export async function uploadMediaFile(
  file: File,
  assetType: MediaAssetType,
  onProgress?: (percent: number, uploadedBytes: number, totalBytes: number) => void,
  signal?: AbortSignal,
  scope: 'admin' | 'creator' = 'admin'
): Promise<UploadedMediaAsset> {
  const validationError =
    assetType === 'video' ? validateVideoFile(file) : validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const initPath =
    scope === 'creator' ? API_CONFIG.endpoints.mediaInit : API_CONFIG.endpoints.admin.mediaInit;
  const chunkPath = (assetId: string, idx: number) =>
    scope === 'creator'
      ? API_CONFIG.endpoints.mediaChunk(assetId, idx)
      : API_CONFIG.endpoints.admin.mediaChunk(assetId, idx);
  const completePath = (assetId: string) =>
    scope === 'creator'
      ? API_CONFIG.endpoints.mediaComplete(assetId)
      : API_CONFIG.endpoints.admin.mediaComplete(assetId);

  const mimeType = inferMimeType(file, assetType);
  onProgress?.(0, 0, file.size);

  // Proactive session keep-alive only when last verification is older than 5 minutes
  if (file.size > 512 * 1024 && Date.now() - getLastSessionVerifiedAt() > 5 * 60 * 1000) {
    const refreshCheck = await attemptSessionRefresh();
    if (refreshCheck === 'invalid') {
      notifyUnauthorized('SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
      throw new Error('Your session has expired. Please sign in again.');
    }
    // If refreshCheck === 'unavailable', proceed with active credentials rather than aborting
  }

  const init = await apiRequest<{
    assetId: string;
    chunkSizeBytes: number;
    totalChunks: number;
    storageBackend: 'd1' | 'r2';
    url: string;
  }>(initPath, {
    method: 'POST',
    timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
    body: {
      assetType,
      fileName: file.name,
      mimeType,
      sizeBytes: file.size,
    },
    signal,
  });

  const chunkSize = init.chunkSizeBytes || 512 * 1024;
  const totalChunks = init.totalChunks;
  let uploadedBytes = 0;

  for (let i = 0; i < totalChunks; i++) {
    if (signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    // Keep long uploads seamlessly refreshed every 10 chunks if last check is > 5 minutes old
    if (i > 0 && i % 10 === 0 && Date.now() - getLastSessionVerifiedAt() > 5 * 60 * 1000) {
      await attemptSessionRefresh();
    }

    const start = i * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const blob = file.slice(start, end);
    const chunkBuf = await blob.arrayBuffer();

    await uploadChunkWithAuthRetry(
      `${API_CONFIG.baseUrl}${chunkPath(init.assetId, i)}`,
      chunkBuf,
      signal
    );

    uploadedBytes = end;
    const pct = Math.min(99, Math.round((uploadedBytes / file.size) * 100));
    onProgress?.(pct, uploadedBytes, file.size);
  }

  const completed = await apiRequest<{ asset: UploadedMediaAsset }>(completePath(init.assetId), {
    method: 'POST',
    timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
    signal,
  });

  if (!completed?.asset?.id || !completed?.asset?.url) {
    throw new Error('Upload finalization did not return a valid media record. Please retry.');
  }

  onProgress?.(100, file.size, file.size);
  return completed.asset;
}
