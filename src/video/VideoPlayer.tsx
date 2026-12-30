import { useEffect, useRef, useState } from 'react';
import {
  Crown,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Subtitles,
  Volume2,
  VolumeX,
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

/**
 * Modern custom video player interface.
 * Never embeds or exposes protected stream URLs in frontend source code.
 * Free or unlocked items run a smooth interactive preview player shell ready
 * to attach to signed HLS/MP4 streams returned by the Cloudflare Worker.
 */
export function VideoPlayer({
  video,
  isUnlocked,
  unlockSession,
  parts = [],
  onRequestUnlock,
  onRequestPurchase,
}: VideoPlayerProps) {
  const { lang, t } = useLanguage();
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(14);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [quality, setQuality] = useState(video.qualityOptions[0] ?? '1080p HD');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activePartIndex, setActivePartIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const safeParts = parts.filter(
    (p) => typeof p.streamUrl === 'string' && /^\/api\/media\/[A-Za-z0-9_-]+$/.test(p.streamUrl)
  );
  const activePart = safeParts[activePartIndex] ?? safeParts[0];

  const title = lang === 'bn' ? video.titleBn : video.titleEn;
  const remainingMins = getRemainingMinutes(unlockSession?.unlockedUntil);

  useEffect(() => {
    setPlaying(false);
    setProgress(12);
    setActivePartIndex(0);
    setQuality(video.qualityOptions[0] ?? '1080p HD');
  }, [video.id, video.qualityOptions]);

  useEffect(() => {
    if (!playing || !isUnlocked) return;
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : +(prev + 0.35).toFixed(2)));
    }, 300);
    return () => window.clearInterval(timer);
  }, [playing, isUnlocked]);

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
        // Fallback to CSS fullscreen mode (e.g. iOS Safari or restricted iframe)
      }
    }
    setIsFullscreen(true);
  };

  const elapsedSec = Math.round((progress / 100) * video.durationSec);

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
              poster={video.thumbnailUrl || undefined}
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

  return (
    <div
      ref={containerRef}
      className={`overflow-hidden rounded-3xl border border-white/10 bg-[#050507] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] ${
        isFullscreen ? 'fixed inset-0 z-[80] flex flex-col justify-center rounded-none border-0 bg-black p-2 sm:p-4' : ''
      }`}
    >
      <MediaFrame
        src={video.thumbnailUrl}
        alt={title}
        fallbackGradient={video.fallbackGradient}
        aspectClass={isFullscreen ? 'h-full w-full' : 'aspect-video'}
        imgClassName={playing ? 'scale-[1.03] brightness-90' : 'brightness-75'}
      >
        {/* Top gradient scrim */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/85 to-transparent" />

        {/* Subtle playback indicator */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {isUnlocked && unlockSession && remainingMins > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-xs font-medium text-emerald-400 backdrop-blur-md ring-1 ring-emerald-500/30 tabular-nums">
                {unlockSession.linkVisitOnly
                  ? `Unlocked · ${remainingMins}m remaining`
                  : unlockSession.previewMode
                    ? `UI Preview · ${remainingMins}m left`
                    : `Unlocked · ${remainingMins}m remaining`}
              </span>
            )}
          </div>
          <span className="rounded-md bg-black/70 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md ring-1 ring-white/10">
            {quality}
          </span>
        </div>

        {/* Locked Overlay */}
        {!isUnlocked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_center,rgba(217,4,41,0.22)_0%,rgba(5,5,7,0.88)_65%)] p-3.5 text-center backdrop-blur-[4px] sm:p-6">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#FF1E42]/60 bg-[#FF1E42]/20 text-[#FF3B5C] neon-badge-glow sm:h-16 sm:w-16">
              {video.accessType === 'premium' ? (
                <Crown className="h-5 w-5 sm:h-8 sm:w-8" />
              ) : (
                <Lock className="h-5 w-5 sm:h-8 sm:w-8" />
              )}
            </span>

            <h3 className="mt-2.5 max-w-md text-base font-bold text-white text-balance sm:mt-4 sm:text-xl md:text-2xl">
              {video.accessType === 'premium'
                ? lang === 'bn'
                  ? 'প্রিমিয়াম কন্টেন্ট লক করা আছে'
                  : 'Premium Release Locked'
                : t('video.unlockToWatch')}
            </h3>

            <p className="mt-1.5 line-clamp-2 max-w-md text-xs text-[#CFCFD8] sm:mt-2 sm:line-clamp-none sm:text-sm">
              {video.accessType === 'premium'
                ? lang === 'bn'
                  ? 'এই এক্সক্লুসিভ ভিডিওটি দেখতে ভেরিফায়েড পেমেন্টের মাধ্যমে অ্যাক্সেস কিনুন। সুরক্ষিত স্ট্রিম URL পাবলিকভাবে প্রকাশ করা হয় না।'
                  : 'Purchase verified access to unlock this creator release. Protected stream URLs are never exposed publicly.'
                : lang === 'bn'
                  ? 'ভিডিওটি প্লে করতে ৫টি স্পনসর লিংক-ভিজিট ধাপ (১/৫ থেকে ৫/৫) সম্পন্ন করুন। এটি লিংক-ভিজিট ধাপ হিসেবে সংরক্ষিত হয়, একবার শেষ হলে আবার দেখতে হবে না।'
                  : 'Complete the 5-step sponsor link-visit sequence (1/5 to 5/5) to unlock playback. Steps are recorded as link-visit steps rather than verified third-party ad views.'}
            </p>

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6 sm:gap-3">
              {video.accessType === 'premium' ? (
                <button
                  type="button"
                  onClick={onRequestPurchase}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2 text-xs font-semibold text-white transition-transform hover:scale-[1.03] crimson-glow sm:min-h-[46px] sm:px-7 sm:text-sm"
                >
                  <Crown className="h-4 w-4" />
                  {t('video.purchaseToWatch')} ({formatCurrencyBdt(video.priceBdt ?? 299, lang)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestUnlock}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2 text-xs font-semibold text-white transition-transform hover:scale-[1.03] crimson-glow sm:min-h-[46px] sm:px-7 sm:text-sm"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {t('video.watchVideo')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Center play/pause trigger */}
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="absolute inset-0 flex items-center justify-center bg-transparent transition-colors hover:bg-black/15"
              aria-label={playing ? 'Pause video' : 'Play video'}
            >
              {!playing && (
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#ED073B] text-white shadow-2xl shadow-[#ED073B]/50 transition-transform hover:scale-105">
                  <Play className="ml-1 h-7 w-7 fill-current" />
                </span>
              )}
            </button>

            {/* Sample caption preview bar when playing */}
            {playing && captionsOn && (
              <div className="pointer-events-none absolute right-4 bottom-20 left-4 flex justify-center">
                <span className="rounded-lg bg-black/75 px-3 py-1.5 text-xs text-white backdrop-blur-sm">
                  {lang === 'bn'
                    ? 'প্রিভিউ প্লেয়ার — লাইভ স্ট্রিম URL Cloudflare Worker থেকে যুক্ত হবে'
                    : 'Preview player — signed stream attaches from Cloudflare Worker endpoint'}
                </span>
              </div>
            )}

            {/* Player controls bar */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-2.5 pt-8 pb-2.5 sm:px-4 sm:pb-3">
              {/* Timeline scrubber */}
              <div className="mb-2 flex items-center gap-3 sm:mb-2.5">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  aria-label="Seek timeline"
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/25 accent-[#ED073B]"
                />
              </div>

              <div className="flex items-center justify-between gap-1 sm:gap-2">
                <div className="flex min-w-0 items-center gap-0.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/15 sm:h-9 sm:w-9"
                    aria-label={playing ? 'Pause' : 'Play'}
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setProgress(0)}
                    className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white min-[380px]:flex"
                    aria-label="Restart"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white sm:h-9 sm:w-9"
                    aria-label={muted ? 'Unmute' : 'Mute'}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <span className="truncate pl-0.5 font-mono text-[11px] text-[#CCCCCC] tabular-nums sm:ml-1 sm:text-xs">
                    {formatDuration(elapsedSec)} / {formatDuration(video.durationSec)}
                  </span>
                </div>

                <div className="relative flex shrink-0 items-center gap-0.5 sm:gap-1">
                  <button
                    type="button"
                    onClick={() => setCaptionsOn((c) => !c)}
                    className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-white/15 sm:h-9 sm:w-9 ${
                      captionsOn ? 'text-[#FF426B]' : 'text-[#CCCCCC]'
                    }`}
                    aria-label="Toggle captions"
                  >
                    <Subtitles className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((s) => !s)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white sm:h-9 sm:w-9"
                    aria-label="Quality settings"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white sm:h-9 sm:w-9"
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  >
                    {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>

                  {settingsOpen && (
                    <div className="absolute right-0 bottom-11 w-36 rounded-xl border border-white/10 bg-[#15151D] p-1.5 shadow-2xl">
                      <p className="px-2 py-1 text-[10px] font-semibold text-[#888888]">Quality</p>
                      {video.qualityOptions.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => {
                            setQuality(q);
                            setSettingsOpen(false);
                          }}
                          className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            quality === q
                              ? 'bg-[#ED073B]/20 font-semibold text-[#FF426B]'
                              : 'text-[#DDDDDD] hover:bg-white/5'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </MediaFrame>
    </div>
  );
}
