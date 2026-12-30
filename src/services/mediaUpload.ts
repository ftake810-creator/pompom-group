import { API_CONFIG } from './apiConfig';
import { apiRequest, notifyUnauthorized } from './apiClient';

export type MediaAssetType = 'video' | 'thumbnail' | 'banner' | 'logo';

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

/**
 * Uploads a real video or image file from the user's device in 512 KB chunks
 * directly to the Cloudflare Worker storage backend (R2 if bound, otherwise D1).
 * Reports accurate byte-level progress (0 -> 100%).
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

  const init = await apiRequest<{
    assetId: string;
    chunkSizeBytes: number;
    totalChunks: number;
    storageBackend: 'd1' | 'r2';
    url: string;
  }>(initPath, {
    method: 'POST',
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
    const start = i * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const blob = file.slice(start, end);
    const chunkBuf = await blob.arrayBuffer();

    let attempts = 0;
    let uploaded = false;
    let lastErr: Error | null = null;
    while (attempts < 2 && !uploaded) {
      attempts++;
      try {
        const res = await fetch(`${API_CONFIG.baseUrl}${chunkPath(init.assetId, i)}`, {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: chunkBuf,
          signal,
        });
        if (!res.ok) {
          let message = `Chunk upload failed (HTTP ${res.status})`;
          try {
            const payload = (await res.json()) as { error?: string; code?: string };
            if (payload.error) message = payload.error;
            if (res.status === 401) {
              notifyUnauthorized(payload.code, message);
              throw new Error(message || 'Your session has expired. Please sign in again.');
            }
          } catch (innerErr) {
            if (res.status === 401) {
              notifyUnauthorized(undefined, 'Your session has expired. Please sign in again.');
              throw innerErr instanceof Error ? innerErr : new Error('Your session has expired. Please sign in again.');
            }
          }
          throw new Error(message);
        }
        uploaded = true;
      } catch (err) {
        if (signal?.aborted) throw new Error('Upload cancelled.');
        lastErr = err instanceof Error ? err : new Error('Network upload error.');
        if (lastErr.message.toLowerCase().includes('session') || lastErr.message.toLowerCase().includes('authentication')) {
          throw lastErr;
        }
      }
    }
    if (!uploaded) {
      throw lastErr ?? new Error('Failed to upload file chunk.');
    }

    uploadedBytes = end;
    const pct = Math.min(99, Math.round((uploadedBytes / file.size) * 100));
    onProgress?.(pct, uploadedBytes, file.size);
  }

  const completed = await apiRequest<{ asset: UploadedMediaAsset }>(completePath(init.assetId), {
    method: 'POST',
    signal,
  });

  onProgress?.(100, file.size, file.size);
  return completed.asset;
}
