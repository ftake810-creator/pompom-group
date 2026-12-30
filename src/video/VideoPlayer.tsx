import { useEffect, useRef, useState } from 'react';
import {
  Crown,
  Eye,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../context/LanguageContext';
import { formatCurrencyBdt, formatDuration, getRemainingMinutes } from '../utils/format';
import type { AdUnlockSession, VideoItem } from '../types';

export interface VideoPlaybackPart {
  id: string;
  partNumber: number;
  title: string;
  streamUrl: string;
  mimeType?: string;
}

interface VideoPlayerProps {
  video: VideoItem;
  isUnlocked: boolean;
  unlockSession?: AdUnlockSession;
  parts?: VideoPlaybackPart[];
  onRequestUnlock: () => void;
  onRequestPurchase: () => void;
}

const IMAGE_SESSION_SECONDS = 30;

/**
 * Video-Style Post Viewer.
 * - For legacy multi-part video rows with uploaded `/api/media/*` parts, plays via native `<video>`.
 * - For single-image posts, renders the uploaded image prominently in a cinematic frame
 *   with an honest viewing session progress bar (never pretends a static image is a video stream).
 */
export function VideoPlayer({
  video,
  isUnlocked,
  unlockSession,
  parts = [],
  onRequestUnlock,
  onRequestPurchase,
}: VideoPlayerProps) {
  const { lang } = useLanguage();
  const [elapsedSec, setElapsedSec] = useState(0);
  const [activePartIndex, setActivePartIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const safeParts = parts.filter(
    (p) => typeof p.streamUrl === 'string' && /^\/api\/media\/[A-Za-z0-9_-]+$/.test(p.streamUrl)
  );
  const activePart = safeParts[activePartIndex] ?? safeParts[0];

  const title = lang === 'bn' ? video.titleBn : video.titleEn;
  const remainingMins = getRemainingMinutes(unlockSession?.unlockedUntil);
  const displayImage = video.thumbnailUrl || video.bannerUrl;

  useEffect(() => {
    setElapsedSec(0);
    setActivePartIndex(0);
  }, [video.id]);

  // Honest viewing session elapsed bar for unlocked image posts
  useEffect(() => {
    if (!isUnlocked || activePart) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => (prev < IMAGE_SESSION_SECONDS ? prev + 1 : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isUnlocked, activePart, video.id]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (isFullscreen) {
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => undefined);
      }
      setIsFullscreen(false);
      return;
    }
    if (el && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        setIsFullscreen(true);
        return;
      } catch {
        // Fallback to CSS fullscreen mode for restricted iframes / iOS Safari
      }
    }
    setIsFullscreen(true);
  };

  if (isUnlocked && activePart) {
    return (
      <div className="space-y-3">
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#050507] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]">
          <div className="relative aspect-video w-full bg-black">
            <video
              key={activePart.id}
              controls
              playsInline
              preload="metadata"
              poster={displayImage || undefined}
              src={activePart.streamUrl}
              className="h-full w-full bg-black object-contain"
            />
          </div>
        </div>
        {safeParts.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {safeParts.map((part, idx) => {
              const selected = idx === activePartIndex;
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => setActivePartIndex(idx)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? 'bg-gradient-to-r from-[#D90429] to-[#FF1E42] text-white'
                      : 'border border-white/10 bg-[#15151D] text-[#CBD5E1] hover:border-white/25 hover:text-white'
                  }`}
                >
                  {part.title || `Part ${part.partNumber}`}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const sessionPercent = Math.min(100, Math.round((elapsedSec / IMAGE_SESSION_SECONDS) * 100));

  return (
    <div
      ref={containerRef}
      className={`overflow-hidden rounded-3xl border border-[#1B253A] bg-[#060912] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] ${
        isFullscreen
          ? 'fixed inset-0 z-[80] flex flex-col justify-center rounded-none border-0 bg-black p-2 sm:p-4'
          : ''
      }`}
    >
      <MediaFrame
        src={displayImage}
        alt={title}
        fallbackGradient={video.fallbackGradient}
        aspectClass={isFullscreen ? 'h-full w-full' : 'aspect-video'}
        imgClassName={isUnlocked ? 'object-contain bg-black' : 'brightness-50 blur-[6px] scale-[1.03]'}
      >
        {/* Subtle top gradient scrim */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/80 to-transparent" />

        {/* Top status row */}
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {isUnlocked && unlockSession && remainingMins > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/75 px-3 py-1 text-xs font-medium text-emerald-400 ring-1 ring-emerald-500/30 backdrop-blur-md tabular-nums">
                {lang === 'bn'
                  ? `আনলকড · ${remainingMins} মিনিট বাকি`
                  : `Unlocked · ${remainingMins}m remaining`}
              </span>
            )}
          </div>
          <span className="rounded-md bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white ring-1 ring-white/10 backdrop-blur-md">
            {lang === 'bn' ? 'ইমেজ পোস্ট' : 'Image Post'}
          </span>
        </div>

        {/* Locked Overlay */}
        {!isUnlocked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_center,rgba(217,4,41,0.22)_0%,rgba(6,9,18,0.88)_65%)] p-4 text-center backdrop-blur-[3px] sm:p-6">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#FF1E42]/60 bg-[#FF1E42]/20 text-[#FF3B5C] sm:h-16 sm:w-16">
              {video.accessType === 'premium' ? (
                <Crown className="h-5 w-5 sm:h-8 sm:w-8" />
              ) : (
                <Lock className="h-5 w-5 sm:h-8 sm:w-8" />
              )}
            </span>

            <h3 className="mt-3 max-w-md text-base font-bold text-white text-balance sm:mt-4 sm:text-xl md:text-2xl">
              {video.accessType === 'premium'
                ? lang === 'bn'
                  ? 'প্রিমিয়াম পোস্ট লক করা আছে'
                  : 'Premium Post Locked'
                : lang === 'bn'
                  ? 'পোস্টটি দেখতে আনলক করুন'
                  : 'Unlock to View Post'}
            </h3>

            <p className="mt-1.5 line-clamp-2 max-w-md text-xs text-[#CBD5E1] sm:mt-2 sm:line-clamp-none sm:text-sm">
              {video.accessType === 'premium'
                ? lang === 'bn'
                  ? 'এই এক্সক্লুসিভ পোস্টটি দেখতে ভেরিফায়েড পেমেন্টের মাধ্যমে অ্যাক্সেস কিনুন।'
                  : 'Purchase access to view this exclusive creator image post.'
                : lang === 'bn'
                  ? 'এই ইমেজ পোস্টটি আনলক করতে ৫টি বিজ্ঞাপন ধাপ (প্রতিটি ৫ সেকেন্ড কাউন্টডাউন) সম্পন্ন করুন।'
                  : 'Complete 5 short advertisement steps (5-second countdown each) to unlock and view this full image post.'}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6">
              {video.accessType === 'premium' ? (
                <button
                  type="button"
                  onClick={onRequestPurchase}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2 text-xs font-semibold text-white transition-transform hover:scale-[1.03] sm:min-h-[48px] sm:px-7 sm:text-sm"
                >
                  <Crown className="h-4 w-4" />
                  {lang === 'bn' ? 'অ্যাক্সেস কিনুন' : 'Purchase Access'} (
                  {formatCurrencyBdt(video.priceBdt ?? 299, lang)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestUnlock}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2 text-xs font-semibold text-white transition-transform hover:scale-[1.03] sm:min-h-[48px] sm:px-7 sm:text-sm"
                >
                  <Eye className="h-4 w-4" />
                  {lang === 'bn' ? 'আনলক করুন (৫টি অ্যাড)' : 'Unlock to View (5 Ads)'}
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Honest Viewing Session Bar for Unlocked Image Posts */
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 pb-3 pt-10 sm:px-4">
            <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] transition-all duration-700"
                style={{ width: `${sessionPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-[#E2E8F0]">
                <Eye className="h-4 w-4 shrink-0 text-[#FF1E42]" />
                <span className="truncate font-medium">
                  {lang === 'bn' ? 'ভিউয়িং সেশন' : 'Viewing Session'}
                </span>
                <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                  {formatDuration(elapsedSec)}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setElapsedSec(0)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/15 hover:text-white"
                  aria-label="Reset viewing timer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/15 hover:text-white"
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'View fullscreen'}
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </MediaFrame>
    </div>
  );
}
