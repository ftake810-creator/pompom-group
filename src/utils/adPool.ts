import type { AdSlot } from '../types';

/** Sole authorized administrator Gmail for POM POM GROUP. */
export const AUTHORIZED_ADMIN_EMAIL = 'ftake810@gmail.com';

/** Number of unique ads automatically assigned to every video. */
export const ADS_PER_VIDEO = 5;

/** Platform pool of 11 configured advertisement URLs. */
export const PLATFORM_AD_URLS: readonly string[] = [
  'https://arwf.org/4/268e1645e2ede4000fc61453e86fca74',
  'https://auctionr.org/4/931f2541af80c6c6e5d06dd24fcadfb4',
  'https://auctionr.org/4/9d52a84cdfb6ee6230ce78f4c984391c',
  'https://asiafilm.org/4/2c1e1bb91c12e81780e7491f051473df',
  'https://auctionr.org/4/1a25dcded776850c679bf930fef410ce',
  'https://asiafilm.org/4/c133f85ee844bb9b38d4ba07495b9f30',
  'https://asiafilm.org/4/3bd80e4a46fc298c2401cc0798e0e870',
  'https://asiafilm.org/4/4afe6519d68bdd1362edcd80ecfa3057',
  'https://asiafilm.org/4/0c01dd0141ed410962c5b4a9eb0a86c8',
  'https://auctionr.org/4/93b175fb00b5407f2dfa6456ae852e7c',
  'https://asiafilm.org/4/2f2c61836d6e9328ab3485b65d8b3fae',
];

function getHostnameLabel(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'Partner Link';
  }
}

/** Randomly selects `count` unique advertisement URLs using Fisher-Yates shuffle. */
export function selectRandomUniqueAdUrls(
  count = ADS_PER_VIDEO,
  pool: readonly string[] = PLATFORM_AD_URLS
): string[] {
  const uniquePool = Array.from(new Set(pool));
  const arr = [...uniquePool];
  for (let i = arr.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      j = buf[0] % (i + 1);
    }
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(count, arr.length));
}

/** Deterministically selects `count` unique ads for a given video ID so existing catalog items stay consistent. */
export function selectConsistentAdUrlsForVideo(
  videoId: string,
  count = ADS_PER_VIDEO,
  pool: readonly string[] = PLATFORM_AD_URLS
): string[] {
  const uniquePool = Array.from(new Set(pool));
  let seed = 2166136261;
  for (let i = 0; i < videoId.length; i++) {
    seed ^= videoId.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) % 1_000_000) / 1_000_000;
  };
  const arr = [...uniquePool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(count, arr.length));
}

/** Maps a video's assigned ad URLs to AdSlot records for the 5-step gate modal. */
export function buildAdSlotsFromUrls(urls: readonly string[]): AdSlot[] {
  return urls.map((url, idx) => {
    const poolIndex = PLATFORM_AD_URLS.indexOf(url);
    const id = poolIndex >= 0 ? `ad-pool-${String(poolIndex + 1).padStart(2, '0')}` : `ad-custom-${idx + 1}`;
    const num = String(idx + 1).padStart(2, '0');
    return {
      id,
      groupId: 'grp-standard',
      order: idx + 1,
      titleEn: `Sponsor Link ${num}`,
      titleBn: `স্পনসর লিংক ${num}`,
      networkName: getHostnameLabel(url),
      targetUrl: url,
      enabled: true,
      impressions: 0,
      verifiedCompletions: 0,
      policyCompliant: true,
    };
  });
}
