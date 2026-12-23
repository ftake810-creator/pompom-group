import { useEffect, useState } from 'react';
import {
  Crown,
  Lock,
  Maximize2,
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

interface VideoPlayerProps {
  video: VideoItem;
  isUnlocked: boolean;
  unlockSession?: AdUnlockSession;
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
  const [isFullscreen, setIsFullscreen] = useState(false);

  const title = lang === 'bn' ? video.titleBn : video.titleEn;
  const remainingMins = getRemainingMinutes(unlockSession?.unlockedUntil);

  useEffect(() => {
    setPlaying(false);
    setProgress(12);
    setQuality(video.qualityOptions[0] ?? '1080p HD');
  }, [video.id, video.qualityOptions]);

  useEffect(() => {
    if (!playing || !isUnlocked) return;
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : +(prev + 0.35).toFixed(2)));
    }, 300);
    return () => window.clearInterval(timer);
  }, [playing, isUnlocked]);

  const elapsedSec = Math.round((progress / 100) * video.durationSec);

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-white/10 bg-[#0D0D14] shadow-2xl ${
        isFullscreen ? 'fixed inset-3 z-50 flex flex-col justify-center bg-black' : ''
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
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/80 to-transparent" />

        {/* Subtle playback indicator */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {isUnlocked && unlockSession && remainingMins > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-medium text-emerald-400 backdrop-blur-md tabular-nums">
                {unlockSession.linkVisitOnly
                  ? `Unlocked · ${remainingMins}m remaining`
                  : unlockSession.previewMode
                    ? `UI Preview · ${remainingMins}m left`
                    : `Unlocked · ${remainingMins}m remaining`}
              </span>
            )}
          </div>
          <span className="rounded-lg bg-black/65 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md">
            {quality}
          </span>
        </div>

        {/* Locked Overlay */}
        {!isUnlocked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/72 p-6 text-center backdrop-blur-[3px]">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#ED073B]/20 text-[#FF426B] ring-1 ring-[#ED073B]/40">
              {video.accessType === 'premium' ? (
                <Crown className="h-8 w-8" />
              ) : (
                <Lock className="h-8 w-8" />
              )}
            </span>

            <h3 className="mt-4 max-w-md text-xl font-bold text-white md:text-2xl text-balance">
              {video.accessType === 'premium'
                ? lang === 'bn'
                  ? 'প্রিমিয়াম কন্টেন্ট লক করা আছে'
                  : 'Premium Release Locked'
                : t('video.unlockToWatch')}
            </h3>

            <p className="mt-2 max-w-md text-sm text-[#CCCCCC]">
              {video.accessType === 'premium'
                ? lang === 'bn'
                  ? 'এই এক্সক্লুসিভ ভিডিওটি দেখতে ভেরিফায়েড পেমেন্টের মাধ্যমে অ্যাক্সেস কিনুন। সুরক্ষিত স্ট্রিম URL পাবলিকভাবে প্রকাশ করা হয় না।'
                  : 'Purchase verified access to unlock this creator release. Protected stream URLs are never exposed publicly.'
                : lang === 'bn'
                  ? 'ভিডিওটি প্লে করতে ৫টি স্পনসর লিংক-ভিজিট ধাপ (১/৫ থেকে ৫/৫) সম্পন্ন করুন। এটি লিংক-ভিজিট ধাপ হিসেবে সংরক্ষিত হয়, একবার শেষ হলে আবার দেখতে হবে না।'
                  : 'Complete the 5-step sponsor link-visit sequence (1/5 to 5/5) to unlock playback. Steps are recorded as link-visit steps rather than verified third-party ad views.'}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {video.accessType === 'premium' ? (
                <button
                  type="button"
                  onClick={onRequestPurchase}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] crimson-glow-sm"
                >
                  <Crown className="h-4 w-4" />
                  {t('video.purchaseToWatch')} ({formatCurrencyBdt(video.priceBdt ?? 299, lang)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestUnlock}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] crimson-glow-sm"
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
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pt-8 pb-3">
              {/* Timeline scrubber */}
              <div className="mb-2.5 flex items-center gap-3">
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

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/15"
                    aria-label={playing ? 'Pause' : 'Play'}
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setProgress(0)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white"
                    aria-label="Restart"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white"
                    aria-label={muted ? 'Unmute' : 'Mute'}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <span className="ml-1 font-mono text-xs text-[#CCCCCC] tabular-nums">
                    {formatDuration(elapsedSec)} / {formatDuration(video.durationSec)}
                  </span>
                </div>

                <div className="relative flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCaptionsOn((c) => !c)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-white/15 ${
                      captionsOn ? 'text-[#FF426B]' : 'text-[#CCCCCC]'
                    }`}
                    aria-label="Toggle captions"
                  >
                    <Subtitles className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((s) => !s)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white"
                    aria-label="Quality settings"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreen((f) => !f)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#CCCCCC] transition-colors hover:bg-white/15 hover:text-white"
                    aria-label="Toggle fullscreen"
                  >
                    <Maximize2 className="h-4 w-4" />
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
