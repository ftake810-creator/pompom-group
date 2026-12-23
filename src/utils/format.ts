import type { Language } from '../types';

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatCompactNumber(num: number, lang: Language = 'en'): string {
  const safe = Math.max(0, num);
  if (lang === 'bn') {
    if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')} মি.`;
    if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')} হা.`;
    return safe.toLocaleString('bn-BD');
  }
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return safe.toLocaleString('en-US');
}

export function formatCurrencyBdt(amount: number, lang: Language = 'en'): string {
  const formatted = lang === 'bn'
    ? amount.toLocaleString('bn-BD')
    : amount.toLocaleString('en-US');
  return `৳${formatted}`;
}

export function formatDateShort(isoDate: string, lang: Language = 'en'): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Validates that a dynamic URL uses strictly http: or https: schemes,
 * blocking javascript:, data:, and vbscript: links.
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeExternalUrl(rawUrl: string): string | null {
  return isSafeHttpUrl(rawUrl) ? rawUrl.trim() : null;
}

export function getRemainingMinutes(isoUntil?: string): number {
  if (!isoUntil) return 0;
  const diff = new Date(isoUntil).getTime() - Date.now();
  return diff > 0 ? Math.ceil(diff / 60000) : 0;
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'U';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidMobile(mobile: string): boolean {
  const digits = mobile.replace(/[\s\-+()]/g, '');
  return digits.length >= 10 && digits.length <= 15 && /^\d+$/.test(digits);
}
