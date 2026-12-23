/**
 * Safe media URL validation and client-side image upload helper.
 * Rejects javascript:, data:text/html, svg script payloads, and oversized files.
 */

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeImageSrc(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  if (/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export function readImageFileAsDataUrl(file: File): Promise<{ dataUrl?: string; error?: string }> {
  return new Promise((resolve) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      resolve({ error: 'Please select a PNG, JPG, or WebP image.' });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      resolve({ error: 'Image must be smaller than 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (isSafeImageSrc(result)) {
        resolve({ dataUrl: result });
      } else {
        resolve({ error: 'Unable to process this image file.' });
      }
    };
    reader.onerror = () => resolve({ error: 'Failed to read image file.' });
    reader.readAsDataURL(file);
  });
}
