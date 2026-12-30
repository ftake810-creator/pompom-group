import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Info,
  Loader2,
  Lock,
  LogIn,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import {
  startAdStepOnServer,
  verifyAdStepOnServer,
} from '../services/apiClient';
import {
  ADS_PER_VIDEO,
  buildAdSlotsFromUrls,
  selectConsistentAdUrlsForVideo,
} from '../utils/adPool';
import { sanitizeExternalUrl } from '../utils/format';
import type { VideoItem } from '../types';

interface AdUnlockModalProps {
  open: boolean;
  video: VideoItem;
  assignedAdUrls?: string[];
  initialCompletedAdIds?: string[];
  onClose: () => void;
  onUnlocked: () => void;
}

const UNLOCK_MINUTES = 60;
const COUNTDOWN_SECONDS = 5;

function progressStorageKey(videoId: string): string {
  return `ppg_ad_progress_v2_${videoId}`;
}

function readSavedProgress(videoId: string): string[] {
  try {
    const raw = window.localStorage.getItem(progressStorageKey(videoId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeSavedProgress(videoId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(progressStorageKey(videoId), JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function clearSavedProgress(videoId: string): void {
  try {
    window.localStorage.removeItem(progressStorageKey(videoId));
  } catch {
    // ignore
  }
}

/**
 * Sequential 5-Advertisement Countdown Unlock Modal.
 *
 * Flow:
 * 1. Displays one advertisement step at a time (1/5 -> 5/5).
 * 2. User clicks "Open Advertisement" -> opens the assigned link in a new tab (with direct link fallback).
 * 3. Runs a real 5-second countdown (5 -> 0) and records step start on the Worker backend.
 * 4. Marks the step completed in D1 (signed-in) and localStorage (refresh-safe) and advances to the next ad.
 * 5. After all 5 complete, unlocks the image post for 60 minutes.
 */
export function AdUnlockModal({
  open,
  video,
  assignedAdUrls,
  initialCompletedAdIds = [],
  onClose,
  onUnlocked,
}: AdUnlockModalProps) {
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const { isAuthenticated } = useAuth();
  const { setUnlockSession, recordAdVisit, pushToast } = usePlatform();

  const resolvedUrls = useMemo(() => {
    if (assignedAdUrls && assignedAdUrls.length === ADS_PER_VIDEO) {
      return assignedAdUrls;
    }
    if (video.assignedAdUrls && video.assignedAdUrls.length === ADS_PER_VIDEO) {
      return video.assignedAdUrls;
    }
    return selectConsistentAdUrlsForVideo(video.id, ADS_PER_VIDEO);
  }, [assignedAdUrls, video.assignedAdUrls, video.id]);

  const activeSlots = useMemo(() => buildAdSlotsFromUrls(resolvedUrls), [resolvedUrls]);
  const requiredCount = Math.max(1, activeSlots.length);

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [countingSlotId, setCountingSlotId] = useState<string | null>(null);
  const [countdownLeft, setCountdownLeft] = useState<number>(0);
  const [savingSlotId, setSavingSlotId] = useState<string | null>(null);
  const [popupBlockedId, setPopupBlockedId] = useState<string | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [retryReadySlotId, setRetryReadySlotId] = useState<string | null>(null);
  const [serverVerifiedUnlock, setServerVerifiedUnlock] = useState(false);
  const [verifiedUnlockedUntil, setVerifiedUnlockedUntil] = useState<string | undefined>(undefined);
  const intervalRef = useRef<number | null>(null);

  // Restore saved progress on open (prefer server-saved IDs when signed in)
  useEffect(() => {
    if (!open) {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }
    const validSlotIds = new Set(activeSlots.map((s) => s.id));
    const localIds = isAuthenticated ? readSavedProgress(video.id) : [];
    const merged = Array.from(new Set([...initialCompletedAdIds, ...localIds])).filter((id) =>
      validSlotIds.has(id)
    );
    setCompletedIds(merged);
    setCountingSlotId(null);
    setCountdownLeft(0);
    setSavingSlotId(null);
    setPopupBlockedId(null);
    setStepError(null);
    setRetryReadySlotId(null);
    setServerVerifiedUnlock(isAuthenticated && initialCompletedAdIds.length >= requiredCount);
    setVerifiedUnlockedUntil(undefined);
  }, [open, video.id, initialCompletedAdIds, activeSlots, isAuthenticated, requiredCount]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const currentIndex = Math.min(completedIds.length, requiredCount - 1);
  const currentSlot = activeSlots[currentIndex];
  const allCompleted = completedIds.length >= requiredCount;
  const safeCurrentUrl = currentSlot ? sanitizeExternalUrl(currentSlot.targetUrl) : null;
  const displayStepNumber = Math.min(completedIds.length + 1, requiredCount);
  const isCountingCurrent = currentSlot && countingSlotId === currentSlot.id;
  const isSavingCurrent = currentSlot && savingSlotId === currentSlot.id;

  const completeAndUnlock = (
    nextCompletedIds: string[],
    serverUnlockedUntil?: string,
    serverRecorded?: boolean
  ) => {
    if (!isAuthenticated || !serverRecorded) {
      setStepError(
        lang === 'bn'
          ? 'আনলক করতে সার্ভার যাচাইকরণ প্রয়োজন। অনুগ্রহ করে সাইন ইন করে পুনরায় চেষ্টা করুন।'
          : 'Server verification is required to unlock this post. Please sign in and retry.'
      );
      return;
    }
    const unlockedUntil =
      serverUnlockedUntil ?? new Date(Date.now() + UNLOCK_MINUTES * 60 * 1000).toISOString();
    clearSavedProgress(video.id);
    setUnlockSession({
      videoId: video.id,
      groupId: video.adGroupId ?? 'grp-standard',
      completedAdIds: nextCompletedIds,
      unlockedUntil,
      serverVerified: true,
      linkVisitOnly: true,
      previewMode: false,
    });
    pushToast({
      variant: 'success',
      title:
        lang === 'bn'
          ? `পোস্ট আনলক হয়েছে (${UNLOCK_MINUTES} মিনিট)`
          : `Post unlocked for ${UNLOCK_MINUTES} minutes`,
    });
    onUnlocked();
    onClose();
  };

  const finalizeStep = async (slotIndex: number) => {
    const slot = activeSlots[slotIndex];
    if (!slot) return;

    if (!isAuthenticated) {
      setSavingSlotId(null);
      setCountingSlotId(null);
      setCountdownLeft(0);
      setStepError(
        lang === 'bn'
          ? 'বিজ্ঞাপন ধাপ যাচাই করতে সাইন ইন করুন।'
          : 'Please sign in to verify advertisement progress on the server.'
      );
      return;
    }

    setSavingSlotId(slot.id);
    setStepError(null);
    setRetryReadySlotId(null);

    const res = await verifyAdStepOnServer({
      videoId: video.id,
      adId: slot.id,
      adUrl: slot.targetUrl,
      stepOrder: slotIndex + 1,
    });

    if (!res.recorded && !res.verified) {
      setSavingSlotId(null);
      setRetryReadySlotId(slot.id);
      setStepError(
        res.error ??
          (lang === 'bn'
            ? 'সার্ভার থেকে ধাপটি যাচাই করা যায়নি। পুনরায় চেষ্টা করুন।'
            : 'Unable to verify this step on the server. Please retry.')
      );
      return;
    }

    const nextCompleted = completedIds.includes(slot.id)
      ? completedIds
      : [...completedIds, slot.id];

    setSavingSlotId(null);
    setCountingSlotId(null);
    setCountdownLeft(0);
    setPopupBlockedId(null);
    setCompletedIds(nextCompleted);
    writeSavedProgress(video.id, nextCompleted);

    if (nextCompleted.length >= requiredCount) {
      const hasServerUnlock = Boolean(res.unlockedUntil);
      setServerVerifiedUnlock(hasServerUnlock);
      setVerifiedUnlockedUntil(res.unlockedUntil);
      if (hasServerUnlock) {
        completeAndUnlock(nextCompleted, res.unlockedUntil, true);
      } else {
        setStepError(
          lang === 'bn'
            ? 'সবগুলো ধাপ এখনও সার্ভারে নিশ্চিত হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
            : 'Server has not confirmed all required steps yet. Please retry.'
        );
      }
    }
  };

  const startCountdown = (slotIndex: number) => {
    const slot = activeSlots[slotIndex];
    if (!slot || !isAuthenticated) return;
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    setStepError(null);
    setRetryReadySlotId(null);
    setCountingSlotId(slot.id);
    setCountdownLeft(COUNTDOWN_SECONDS);

    // Record start timestamp on Worker backend for basic abuse protection
    void startAdStepOnServer({
      videoId: video.id,
      adId: slot.id,
      adUrl: slot.targetUrl,
      stepOrder: slotIndex + 1,
    });

    let remaining = COUNTDOWN_SECONDS;
    intervalRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (intervalRef.current) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        setCountdownLeft(0);
        void finalizeStep(slotIndex);
      } else {
        setCountdownLeft(remaining);
      }
    }, 1000);
  };

  const handleOpenCurrentAd = () => {
    if (!isAuthenticated) {
      setStepError(
        lang === 'bn'
          ? 'বিজ্ঞাপন আনলক শুরু করতে অনুগ্রহ করে সাইন ইন করুন।'
          : 'Please sign in before starting the ad-unlock verification steps.'
      );
      return;
    }
    if (!currentSlot || !safeCurrentUrl) {
      setStepError(
        lang === 'bn'
          ? 'অবৈধ বিজ্ঞাপন লিংক পাওয়া গেছে।'
          : 'Invalid advertisement URL configured.'
      );
      return;
    }
    recordAdVisit(currentSlot.targetUrl);
    const openedWin = window.open(safeCurrentUrl, '_blank', 'noopener,noreferrer');
    if (!openedWin) {
      setPopupBlockedId(currentSlot.id);
    } else {
      setPopupBlockedId(null);
    }
    startCountdown(currentIndex);
  };

  const progressPct = Math.min(100, (completedIds.length / requiredCount) * 100);
  const countdownPct = isCountingCurrent
    ? Math.min(100, ((COUNTDOWN_SECONDS - countdownLeft) / COUNTDOWN_SECONDS) * 100)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-unlock-title"
    >
      <div className="animate-modal flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#FF1E42]/30 bg-[#0A0F1D] shadow-[0_32px_80px_-16px_rgba(0,0,0,0.92)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#1B253A] bg-gradient-to-r from-[#240712] via-[#121020] to-[#0A0F1D] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="ad-unlock-title" className="text-lg font-bold text-white sm:text-xl">
              {lang === 'bn' ? 'পোস্ট আনলক করুন' : 'Unlock Post'}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#CBD5E1]">
              {lang === 'bn' ? video.titleBn : video.titleEn}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#94A3B8] transition-colors hover:bg-white/15 hover:text-white"
            aria-label={t('ad.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Progress indicator */}
          <div className="rounded-2xl border border-[#1B253A] bg-[#060912] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white tabular-nums">
                  {allCompleted
                    ? lang === 'bn'
                      ? `${requiredCount}/${requiredCount} ধাপ সম্পন্ন`
                      : `${requiredCount}/${requiredCount} Completed`
                    : lang === 'bn'
                      ? `বিজ্ঞাপন ${displayStepNumber}/${requiredCount} · সম্পন্ন: ${completedIds.length}/${requiredCount}`
                      : `Advertisement ${displayStepNumber}/${requiredCount} · Completed: ${completedIds.length}/${requiredCount}`}
                </p>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  {lang === 'bn'
                    ? `প্রতিটি লিংক ওপেন করে ৫ সেকেন্ড অপেক্ষা করুন। অগ্রগতি স্বয়ংক্রিয়ভাবে সংরক্ষিত থাকে।`
                    : `Open each link and wait 5 seconds. Progress is saved automatically across refreshes.`}
                </p>
              </div>
              <span className="font-mono text-lg font-bold text-[#FF1E42] tabular-nums">
                {completedIds.length}/{requiredCount}
              </span>
            </div>

            <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#161F33]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="mt-3.5 grid grid-cols-5 gap-2">
              {activeSlots.map((slot, idx) => {
                const done = completedIds.includes(slot.id);
                const isCurrent = !allCompleted && idx === completedIds.length;
                return (
                  <div
                    key={slot.id}
                    className={`flex h-9 items-center justify-center rounded-xl font-mono text-sm font-bold transition-all tabular-nums ${
                      done
                        ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/45'
                        : isCurrent
                          ? 'bg-gradient-to-br from-[#D90429] to-[#FF1E42] text-white'
                          : 'bg-[#11182A] text-[#64748B]'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Transparent honesty note */}
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-3.5 text-xs leading-relaxed text-amber-100/90">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p>
              {lang === 'bn'
                ? 'স্বচ্ছতা নোট: এটি একটি ৫-সেকেন্ডের লিংক-ভিজিট কাউন্টডাউন ধাপ (তৃতীয় পক্ষের ভেরিফায়েড অ্যাড ভিউ নয়)।'
                : 'Transparency note: Completing each step records a 5-second link-visit countdown step (not a verified third-party advertisement view).'}
            </p>
          </div>

          {stepError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#D90429]/45 bg-[#D90429]/10 p-3.5 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF1E42]" />
              <div className="flex-1">
                <p>{stepError}</p>
                {retryReadySlotId && currentSlot && (
                  <button
                    type="button"
                    onClick={() => void finalizeStep(currentIndex)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#D90429] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#FF1E42]"
                  >
                    <ArrowRight className="h-3 w-3" />
                    Retry Verification
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Require authentication for server-verified unlock progress */}
          {!isAuthenticated && (
            <div className="space-y-4 rounded-2xl border border-[#FF1E42]/40 bg-[#FF1E42]/10 p-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF1E42]/20 text-[#FF3B5C]">
                <Lock className="h-6 w-6" />
              </div>
              <div>
                <p className="text-base font-bold text-white">
                  {lang === 'bn' ? 'আনলক করতে সাইন ইন করুন' : 'Sign In Required to Unlock'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                  {lang === 'bn'
                    ? 'বিজ্ঞাপনের অগ্রগতি নিরাপদে সার্ভারে (D1) সংরক্ষণ ও যাচাই করার জন্য আপনার অ্যাকাউন্টে সাইন ইন করুন।'
                    : 'Advertisement progress is saved and verified securely on the server so posts cannot be unlocked by a frontend timer alone.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/auth', { state: { from: `/video/${video.id}` } });
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 text-sm font-semibold text-white hover:brightness-110 sm:w-auto"
              >
                <LogIn className="h-4 w-4" />
                {lang === 'bn' ? 'সাইন ইন করুন' : 'Sign In to Unlock'}
              </button>
            </div>
          )}

          {/* Single active advertisement step */}
          {isAuthenticated && !allCompleted && currentSlot && (
            <div className="space-y-4 rounded-2xl border border-[#FF1E42]/35 bg-[#11172A] p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D90429]/20 font-mono text-base font-bold text-[#FF3B5C] tabular-nums">
                    {displayStepNumber}/{requiredCount}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-white">
                      {lang === 'bn'
                        ? `বিজ্ঞাপন ${displayStepNumber}`
                        : `Advertisement ${displayStepNumber}`}
                    </p>
                    <p className="truncate text-xs text-[#94A3B8]">
                      {currentSlot.networkName} · {COUNTDOWN_SECONDS}s countdown
                    </p>
                  </div>
                </div>
                {isCountingCurrent && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#D90429]/20 px-2.5 py-1 font-mono text-sm font-bold text-[#FF3B5C] tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    {countdownLeft}s
                  </span>
                )}
              </div>

              {isCountingCurrent && (
                <div className="space-y-1.5">
                  <div className="h-2 overflow-hidden rounded-full bg-[#060912]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-emerald-400 transition-all duration-1000"
                      style={{ width: `${countdownPct}%` }}
                    />
                  </div>
                  <p className="text-center text-xs text-[#CBD5E1] tabular-nums">
                    {isSavingCurrent
                      ? lang === 'bn'
                        ? 'ধাপ সংরক্ষণ করা হচ্ছে...'
                        : 'Saving completed step...'
                      : lang === 'bn'
                        ? `অনুগ্রহ করে ${countdownLeft} সেকেন্ড অপেক্ষা করুন...`
                        : `Please wait ${countdownLeft} second${countdownLeft === 1 ? '' : 's'}...`}
                  </p>
                </div>
              )}

              <button
                type="button"
                disabled={Boolean(isCountingCurrent || isSavingCurrent)}
                onClick={handleOpenCurrentAd}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isSavingCurrent ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Recording step...'}
                  </>
                ) : isCountingCurrent ? (
                  <>
                    <Clock className="h-4 w-4" />
                    {lang === 'bn'
                      ? `অপেক্ষা করুন (${countdownLeft}s)`
                      : `Countdown running (${countdownLeft}s)`}
                  </>
                ) : (
                  <>
                    <ExternalLink className="h-4 w-4" />
                    {lang === 'bn'
                      ? `বিজ্ঞাপন ওপেন করুন (${displayStepNumber}/${requiredCount})`
                      : `Open Advertisement (${displayStepNumber}/${requiredCount})`}
                  </>
                )}
              </button>

              {/* Direct anchor fallback for mobile browsers and popup blockers */}
              {safeCurrentUrl && (
                <div className="rounded-xl border border-[#1B253A] bg-[#060912] px-3.5 py-2.5 text-xs text-[#94A3B8]">
                  {popupBlockedId === currentSlot.id ? (
                    <p className="mb-1 text-amber-300">
                      {lang === 'bn'
                        ? 'নতুন ট্যাব ব্লক হলে নিচের সরাসরি লিংক ব্যবহার করুন:'
                        : 'Popup blocked? Use the direct link below:'}
                    </p>
                  ) : (
                    <p className="mb-1">
                      {lang === 'bn' ? 'সরাসরি লিংক:' : 'Direct link fallback:'}
                    </p>
                  )}
                  <a
                    href={safeCurrentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      recordAdVisit(currentSlot.targetUrl);
                      setPopupBlockedId(null);
                      if (!isCountingCurrent && !isSavingCurrent) {
                        startCountdown(currentIndex);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 break-all font-semibold text-[#FF3B5C] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    {lang === 'bn'
                      ? `সরাসরি বিজ্ঞাপন ${displayStepNumber} খুলুন`
                      : `Open Advertisement ${displayStepNumber} Directly`}
                  </a>
                </div>
              )}
            </div>
          )}

          {allCompleted && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.08] p-6 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
              <p className="mt-3 text-base font-semibold text-white">
                {lang === 'bn' ? 'সকল ৫টি ধাপ সম্পন্ন!' : 'All 5 Steps Completed!'}
              </p>
              <p className="mt-1 text-xs text-[#CBD5E1]">
                {lang === 'bn'
                  ? 'ইমেজ পোস্টটি দেখতে নিচের বাটনে ক্লিক করুন।'
                  : 'Click below to unlock and view the image post.'}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-[#1B253A] bg-[#060912] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-[#1B253A] px-5 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/5 hover:text-white"
          >
            {t('ad.close')}
          </button>

          <button
            type="button"
            disabled={!allCompleted || !isAuthenticated || !serverVerifiedUnlock}
            onClick={() =>
              completeAndUnlock(completedIds, verifiedUnlockedUntil, serverVerifiedUnlock)
            }
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold transition-all ${
              allCompleted && isAuthenticated && serverVerifiedUnlock
                ? 'bg-gradient-to-r from-[#D90429] to-[#FF1E42] text-white hover:scale-[1.01]'
                : 'cursor-not-allowed bg-[#11182A] text-[#64748B]'
            }`}
          >
            <Eye className="h-4 w-4" />
            {lang === 'bn' ? 'পোস্ট দেখুন' : 'View Post'} ({completedIds.length}/{requiredCount})
          </button>
        </div>
      </div>
    </div>
  );
}
