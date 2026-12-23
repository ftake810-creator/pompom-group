import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { verifyAdStepOnServer } from '../services/apiClient';
import { API_CONFIG } from '../services/apiConfig';
import { sanitizeExternalUrl } from '../utils/format';
import type { VideoItem } from '../types';

interface AdUnlockModalProps {
  open: boolean;
  video: VideoItem;
  onClose: () => void;
  onUnlocked: () => void;
}

type StepPhase = 'locked' | 'ready' | 'countdown' | 'awaiting_verify' | 'verifying' | 'completed';

/**
 * Five-Advertisement Video Unlock Modal.
 *
 * Security & Integrity Rules:
 * - Never trusts a browser countdown timer alone to prove an ad view.
 * - Calls verifyAdStepOnServer() to validate each step with the Cloudflare Worker.
 * - If backend verification is unavailable, shows an explicit error instead of
 *   falsely marking the advertisement completed.
 * - Includes a clearly labeled UI Preview Simulator toggle so reviewers can inspect
 *   the 5/5 completed UX without misrepresenting real ad verification.
 */
export function AdUnlockModal({ open, video, onClose, onUnlocked }: AdUnlockModalProps) {
  const { lang, t } = useLanguage();
  const { ads, adGroups, setUnlockSession, pushToast } = usePlatform();

  const group = useMemo(() => {
    return adGroups.find((g) => g.id === video.adGroupId) ?? adGroups[0];
  }, [adGroups, video.adGroupId]);

  const activeSlots = useMemo(() => {
    const enabled = ads
      .filter((a) => a.groupId === group?.id && a.enabled)
      .sort((a, b) => a.order - b.order);
    return enabled.slice(0, group?.requiredAds ?? 5);
  }, [ads, group]);

  const requiredCount = Math.max(1, group?.requiredAds ?? activeSlots.length ?? 5);
  const countdownDuration = group?.countdownSeconds ?? 5;
  const unlockMinutes = group?.unlockDurationMinutes ?? 60;

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [activeAdId, setActiveAdId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [previewSimulation, setPreviewSimulation] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCompletedIds([]);
    setActiveAdId(null);
    setSecondsLeft(0);
    setVerifyingId(null);
    setVerifyError(null);
  }, [open, video.id]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  if (!open) return null;

  const allCompleted = completedIds.length >= requiredCount;

  const getStepPhase = (adId: string, index: number): StepPhase => {
    if (completedIds.includes(adId)) return 'completed';
    if (verifyingId === adId) return 'verifying';
    if (activeAdId === adId && secondsLeft > 0) return 'countdown';
    if (activeAdId === adId && secondsLeft === 0) return 'awaiting_verify';
    if (index === completedIds.length) return 'ready';
    return 'locked';
  };

  const handleOpenAd = (adId: string, rawUrl: string) => {
    setVerifyError(null);
    const safeUrl = sanitizeExternalUrl(rawUrl);
    if (!safeUrl) {
      setVerifyError('Invalid advertisement URL configured. Only https:// or http:// links are permitted.');
      return;
    }

    // Open configured URL in a separate tab safely
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();

    setActiveAdId(adId);
    setSecondsLeft(countdownDuration);
  };

  const handleVerifyStep = async (adId: string, stepOrder: number) => {
    setVerifyError(null);
    setVerifyingId(adId);

    if (previewSimulation && !API_CONFIG.isConfigured) {
      window.setTimeout(() => {
        setCompletedIds((prev) => (prev.includes(adId) ? prev : [...prev, adId]));
        setActiveAdId(null);
        setVerifyingId(null);
      }, 350);
      return;
    }

    const res = await verifyAdStepOnServer({
      videoId: video.id,
      adId,
      stepOrder,
    });

    setVerifyingId(null);

    if (!res.verified) {
      setVerifyError(
        res.error ??
          'Server verification failed. Ads cannot be marked completed from the browser alone.'
      );
      return;
    }

    setCompletedIds((prev) => (prev.includes(adId) ? prev : [...prev, adId]));
    setActiveAdId(null);
  };

  const handleWatchUnlocked = () => {
    if (!allCompleted) return;
    const until = new Date(Date.now() + unlockMinutes * 60 * 1000).toISOString();
    setUnlockSession({
      videoId: video.id,
      groupId: group?.id ?? 'grp-standard',
      completedAdIds: completedIds,
      unlockedUntil: until,
      serverVerified: !previewSimulation && API_CONFIG.isConfigured,
      previewMode: previewSimulation,
    });
    pushToast({
      variant: previewSimulation ? 'info' : 'success',
      title: previewSimulation
        ? 'UI Preview Unlock Active'
        : `Video unlocked for ${unlockMinutes} minutes`,
    });
    onUnlocked();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-unlock-title"
    >
      <div className="animate-modal flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#12121A] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-gradient-to-r from-[#220812] to-[#15151D] px-5 py-4 sm:px-6">
          <div>
            <h2 id="ad-unlock-title" className="text-xl font-bold text-white">
              {t('ad.title')}
            </h2>
            <p className="mt-0.5 text-xs text-[#CCCCCC] line-clamp-1">
              {lang === 'bn' ? video.titleBn : video.titleEn}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#999999] transition-colors hover:bg-white/10 hover:text-white"
            aria-label={t('ad.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Progress header & numbered step indicator */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#15151D] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white tabular-nums">
                  {completedIds.length}/{requiredCount} {t('ad.completedLabel')}
                </p>
                <p className="mt-0.5 text-xs text-[#999999]">
                  {lang === 'bn'
                    ? `আনলক করার পর ${unlockMinutes} মিনিট অ্যাক্সেস থাকবে (সার্ভার ভেরিফিকেশন সাপেক্ষে)।`
                    : `Remains unlocked for ${unlockMinutes} minutes after server-side verification.`}
                </p>
              </div>
              <span className="font-mono text-lg font-bold text-[#FF426B] tabular-nums">
                {Math.round((completedIds.length / requiredCount) * 100)}%
              </span>
            </div>

            {/* Five numbered progress indicators */}
            <div className="mt-4 grid grid-cols-5 gap-2">
              {Array.from({ length: requiredCount }).map((_, idx) => {
                const slot = activeSlots[idx];
                const done = slot ? completedIds.includes(slot.id) : false;
                const current = idx === completedIds.length;
                return (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <span
                      className={`flex h-9 w-full items-center justify-center rounded-xl font-mono text-sm font-bold transition-colors tabular-nums ${
                        done
                          ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40'
                          : current
                            ? 'bg-[#ED073B] text-white shadow-[0_0_16px_rgba(237,7,59,0.45)]'
                            : 'bg-white/[0.05] text-[#777777]'
                      }`}
                    >
                      {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Honest verification error alert */}
          {verifyError && (
            <div className="flex items-start gap-3 rounded-xl border border-[#ED073B]/45 bg-[#ED073B]/10 p-3.5 text-xs leading-relaxed text-[#FFD1DC]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF426B]" />
              <div>
                <p className="font-semibold text-white">Verification Unavailable</p>
                <p className="mt-0.5">{verifyError}</p>
              </div>
            </div>
          )}

          {/* Policy & Preview note */}
          {!API_CONFIG.isConfigured && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-3.5 text-xs text-amber-100/90 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <p>
                  {lang === 'bn'
                    ? 'নিরাপত্তা নীতি: ব্রাউজার টাইমার একা বিজ্ঞাপন সম্পন্ন প্রমাণ করে না। কেবল UI প্রিভিউ দেখতে চাইলে পাশের টগল চালু করুন।'
                    : 'Security rule: A browser timer does not prove a real ad view. Real unlocks require your Cloudflare Worker verification API.'}
                </p>
              </div>
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-black/30 px-2.5 py-1.5 font-medium text-white">
                <input
                  type="checkbox"
                  checked={previewSimulation}
                  onChange={(e) => {
                    setPreviewSimulation(e.target.checked);
                    setVerifyError(null);
                  }}
                  className="accent-[#ED073B]"
                />
                <span className="whitespace-nowrap">UI Preview</span>
              </label>
            </div>
          )}

          {/* Five advertisement cards */}
          <div className="space-y-2.5">
            {activeSlots.map((slot, idx) => {
              const phase = getStepPhase(slot.id, idx);
              return (
                <div
                  key={slot.id}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    phase === 'completed'
                      ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                      : phase === 'ready' || phase === 'countdown' || phase === 'awaiting_verify'
                        ? 'border-[#ED073B]/45 bg-[#1C141B]'
                        : 'border-white/[0.07] bg-[#15151D] opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold tabular-nums ${
                        phase === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : phase === 'locked'
                            ? 'bg-white/[0.05] text-[#777777]'
                            : 'bg-[#ED073B]/20 text-[#FF426B]'
                      }`}
                    >
                      {phase === 'completed' ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : phase === 'locked' ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {lang === 'bn' ? slot.titleBn : slot.titleEn}
                      </p>
                      <p className="text-xs text-[#999999]">
                        {slot.networkName} ·{' '}
                        {phase === 'completed'
                          ? t('ad.completed')
                          : phase === 'countdown'
                            ? `${t('ad.waiting')} (${secondsLeft}s)`
                            : phase === 'awaiting_verify'
                              ? 'Ready to verify'
                              : phase === 'locked'
                                ? t('ad.locked')
                                : t('ad.ready')}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {phase === 'completed' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        {t('ad.completed')}
                      </span>
                    )}

                    {phase === 'locked' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#777777]">
                        <Lock className="h-3.5 w-3.5" />
                        {t('ad.locked')}
                      </span>
                    )}

                    {phase === 'ready' && (
                      <button
                        type="button"
                        onClick={() => handleOpenAd(slot.id, slot.targetUrl)}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-4 py-2 text-xs font-semibold text-white transition-transform hover:scale-[1.02] active:scale-[0.98] sm:w-auto crimson-glow-sm"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {t('ad.openAd')} {idx + 1}/{requiredCount}
                      </button>
                    )}

                    {phase === 'countdown' && (
                      <button
                        type="button"
                        disabled
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2 font-mono text-xs font-semibold text-white tabular-nums sm:w-auto"
                      >
                        <Clock className="h-3.5 w-3.5 text-[#FF426B]" />
                        {secondsLeft}s...
                      </button>
                    )}

                    {phase === 'awaiting_verify' && (
                      <button
                        type="button"
                        onClick={() => handleVerifyStep(slot.id, idx + 1)}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#ED073B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#FF426B] sm:w-auto"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {t('ad.verifyStep')} {idx + 1}/{requiredCount}
                      </button>
                    )}

                    {phase === 'verifying' && (
                      <button
                        type="button"
                        disabled
                        className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-[#CCCCCC] sm:w-auto"
                      >
                        Verifying...
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer final Watch Video button */}
        <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/10 bg-[#15151D] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-white/10 px-5 py-2 text-sm font-medium text-[#CCCCCC] transition-colors hover:bg-white/5 hover:text-white"
          >
            {t('ad.close')}
          </button>

          <button
            type="button"
            disabled={!allCompleted}
            onClick={handleWatchUnlocked}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold transition-all ${
              allCompleted
                ? 'bg-gradient-to-r from-[#ED073B] to-[#FF426B] text-white hover:scale-[1.01] crimson-glow'
                : 'cursor-not-allowed bg-white/[0.06] text-[#777777]'
            }`}
          >
            <Play className="h-4 w-4 fill-current" />
            {t('ad.watchButton')} ({completedIds.length}/{requiredCount})
          </button>
        </div>
      </div>
    </div>
  );
}
