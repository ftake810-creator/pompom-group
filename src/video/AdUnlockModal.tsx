import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Info,
  Play,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { verifyAdStepOnServer } from '../services/apiClient';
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
  onClose: () => void;
  onUnlocked: () => void;
}

const UNLOCK_MINUTES = 60;

/**
 * Sequential 5-Step Sponsor Link-Visit Unlock Modal.
 *
 * Rules:
 * - Uses the video's 5 uniquely assigned advertisement URLs from the 11-URL platform pool.
 * - Shows ONE active step at a time with a clear counter (1/5 -> 5/5) and Continue button.
 * - Never opens 5 popups automatically; opens only on explicit user interaction.
 * - Handles popup blockers & mobile browsers with an inline direct anchor fallback link.
 * - Transparently labels each step as a link-visit step rather than claiming a verified ad view.
 */
export function AdUnlockModal({
  open,
  video,
  assignedAdUrls,
  onClose,
  onUnlocked,
}: AdUnlockModalProps) {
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
  const [openedIds, setOpenedIds] = useState<string[]>([]);
  const [popupBlockedId, setPopupBlockedId] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [stepNotice, setStepNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCompletedIds([]);
    setOpenedIds([]);
    setPopupBlockedId(null);
    setSubmittingId(null);
    setStepNotice(null);
  }, [open, video.id]);

  if (!open) return null;

  const currentIndex = Math.min(completedIds.length, requiredCount - 1);
  const currentSlot = activeSlots[currentIndex];
  const allCompleted = completedIds.length >= requiredCount;
  const hasOpenedCurrent = currentSlot ? openedIds.includes(currentSlot.id) : false;
  const safeCurrentUrl = currentSlot ? sanitizeExternalUrl(currentSlot.targetUrl) : null;
  const displayStepNumber = Math.min(completedIds.length + 1, requiredCount);

  const markOpened = (adId: string) => {
    setOpenedIds((prev) => (prev.includes(adId) ? prev : [...prev, adId]));
  };

  const handleOpenCurrentAd = () => {
    if (!currentSlot || !safeCurrentUrl) {
      setStepNotice(
        lang === 'bn'
          ? 'অবৈধ বিজ্ঞাপন লিংক পাওয়া গেছে।'
          : 'Invalid advertisement URL configured. Only https:// or http:// links are permitted.'
      );
      return;
    }
    setStepNotice(null);
    markOpened(currentSlot.id);
    recordAdVisit(currentSlot.targetUrl);

    // Explicit user gesture — try opening single tab safely without auto-opening multiple tabs.
    const openedWin = window.open(safeCurrentUrl, '_blank', 'noopener,noreferrer');
    if (!openedWin) {
      setPopupBlockedId(currentSlot.id);
    } else {
      setPopupBlockedId(null);
    }
  };

  const completeAndUnlock = (nextCompletedIds: string[], serverUnlockedUntil?: string, serverRecorded?: boolean) => {
    const unlockedUntil =
      serverUnlockedUntil ?? new Date(Date.now() + UNLOCK_MINUTES * 60 * 1000).toISOString();
    setUnlockSession({
      videoId: video.id,
      groupId: video.adGroupId ?? 'grp-standard',
      completedAdIds: nextCompletedIds,
      unlockedUntil,
      serverVerified: Boolean(serverRecorded),
      linkVisitOnly: true,
      previewMode: false,
    });
    pushToast({
      variant: 'success',
      title:
        lang === 'bn'
          ? `ভিডিও আনলক হয়েছে (${UNLOCK_MINUTES} মিনিট)`
          : `Video unlocked for ${UNLOCK_MINUTES} minutes`,
    });
    onUnlocked();
    onClose();
  };

  const handleContinueStep = async () => {
    if (!currentSlot || !hasOpenedCurrent) return;
    setStepNotice(null);
    setSubmittingId(currentSlot.id);

    let serverRecorded = false;
    let serverUnlockedUntil: string | undefined;

    if (isAuthenticated) {
      const res = await verifyAdStepOnServer({
        videoId: video.id,
        adId: currentSlot.id,
        adUrl: currentSlot.targetUrl,
        stepOrder: currentIndex + 1,
      });
      if (res.recorded || res.verified) {
        serverRecorded = true;
        serverUnlockedUntil = res.unlockedUntil;
      } else if (res.error) {
        setStepNotice(
          lang === 'bn'
            ? 'সার্ভারের সাথে সংযোগ করা যায়নি — এই লিংক-ভিজিট ধাপটি লোকাল ব্রাউজারে সংরক্ষিত হয়েছে।'
            : 'Backend step sync unavailable — this link-visit step was saved locally for this browser.'
        );
      }
    }

    const nextCompleted = completedIds.includes(currentSlot.id)
      ? completedIds
      : [...completedIds, currentSlot.id];

    setSubmittingId(null);
    setCompletedIds(nextCompleted);
    setPopupBlockedId(null);

    if (nextCompleted.length >= requiredCount) {
      completeAndUnlock(nextCompleted, serverUnlockedUntil, serverRecorded);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-unlock-title"
    >
      <div className="animate-modal flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#FF1E42]/30 bg-[#0B0B11] shadow-[0_32px_80px_-16px_rgba(0,0,0,0.92)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-gradient-to-r from-[#280610] via-[#140B11] to-[#0E0E15] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="ad-unlock-title" className="text-xl font-bold text-white">
              {t('ad.title')}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#D0D0DC]">
              {lang === 'bn' ? video.titleBn : video.titleEn}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#B8B8C6] transition-colors hover:bg-white/15 hover:text-white"
            aria-label={t('ad.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Progress indicator */}
          <div className="cinema-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white tabular-nums">
                  {allCompleted
                    ? `${requiredCount}/${requiredCount} ${t('ad.completedLabel')}`
                    : lang === 'bn'
                      ? `ধাপ ${displayStepNumber}/${requiredCount} · সম্পন্ন: ${completedIds.length}/${requiredCount}`
                      : `Step ${displayStepNumber}/${requiredCount} · Completed: ${completedIds.length}/${requiredCount}`}
                </p>
                <p className="mt-0.5 text-xs text-[#9C9CA8]">
                  {lang === 'bn'
                    ? `সবগুলো ধাপ শেষ হলে ভিডিওটি ${UNLOCK_MINUTES} মিনিটের জন্য আনলক থাকবে।`
                    : `Completing all ${requiredCount} steps unlocks playback for ${UNLOCK_MINUTES} minutes.`}
                </p>
              </div>
              <span className="font-mono text-lg font-bold text-[#FF3B5C] tabular-nums">
                {completedIds.length}/{requiredCount}
              </span>
            </div>

            {/* Smooth neon crimson progress bar */}
            <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] shadow-[0_0_12px_rgba(255,30,66,0.75)] transition-all duration-300"
                style={{ width: `${Math.min(100, (completedIds.length / requiredCount) * 100)}%` }}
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
                          ? 'bg-gradient-to-br from-[#D90429] to-[#FF1E42] text-white shadow-[0_0_18px_rgba(255,30,66,0.55)]'
                          : 'bg-white/[0.05] text-[#777785]'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Transparent link-visit notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-3.5 text-xs leading-relaxed text-amber-100/90">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p>
              {lang === 'bn'
                ? 'স্বচ্ছতা নোট: এটি একটি লিংক-ভিজিট ধাপ (তৃতীয় পক্ষের ভেরিফায়েড অ্যাড-ভিউ নয়)। একসাথে সবগুলো ট্যাব ওপেন না করে প্রতিবার একটি করে লিংক ওপেন করে Continue চাপুন।'
                : 'Transparency note: Each step is recorded as a link-visit step (not a verified third-party ad view). Links open one at a time only when you tap below.'}
            </p>
          </div>

          {stepNotice && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#ED073B]/40 bg-[#ED073B]/10 p-3.5 text-xs text-[#FFD1DC]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF426B]" />
              <p>{stepNotice}</p>
            </div>
          )}

          {/* Single active step card */}
          {!allCompleted && currentSlot && (
            <div className="rounded-2xl border border-[#ED073B]/45 bg-[#1A131A] p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ED073B]/20 font-mono text-base font-bold text-[#FF426B] tabular-nums">
                    {displayStepNumber}/{requiredCount}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-white">
                      {lang === 'bn' ? currentSlot.titleBn : currentSlot.titleEn}
                    </p>
                    <p className="truncate text-xs text-[#AAAAAA]">
                      {currentSlot.networkName} ·{' '}
                      {lang === 'bn' ? 'লিংক-ভিজিট ধাপ' : 'Link-visit step'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={handleOpenCurrentAd}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.01] active:scale-[0.98] crimson-glow-sm"
                >
                  <ExternalLink className="h-4 w-4" />
                  {hasOpenedCurrent
                    ? lang === 'bn'
                      ? `আবার লিংক ওপেন করুন (${displayStepNumber}/${requiredCount})`
                      : `Open Ad Again (${displayStepNumber}/${requiredCount})`
                    : lang === 'bn'
                      ? `বিজ্ঞাপন লিংক ওপেন করুন (${displayStepNumber}/${requiredCount})`
                      : `Open Ad (${displayStepNumber}/${requiredCount})`}
                </button>

                <button
                  type="button"
                  disabled={!hasOpenedCurrent || submittingId === currentSlot.id}
                  onClick={handleContinueStep}
                  className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all ${
                    hasOpenedCurrent && submittingId !== currentSlot.id
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'cursor-not-allowed bg-white/[0.06] text-[#777777]'
                  }`}
                >
                  {submittingId === currentSlot.id ? (
                    lang === 'bn' ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
                  ) : (
                    <>
                      {displayStepNumber === requiredCount
                        ? lang === 'bn'
                          ? 'Continue ও ভিডিও প্লে করুন'
                          : 'Continue & Play Video'
                        : lang === 'bn'
                          ? 'Continue'
                          : 'Continue'}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>

              {/* Direct anchor fallback for mobile browsers and strict popup blockers */}
              {safeCurrentUrl && (popupBlockedId === currentSlot.id || !hasOpenedCurrent) && (
                <div className="rounded-xl border border-white/[0.08] bg-[#12121A] px-3.5 py-2.5 text-xs text-[#CCCCCC]">
                  {popupBlockedId === currentSlot.id ? (
                    <p className="mb-1.5 text-amber-300">
                      {lang === 'bn'
                        ? 'পপআপ ব্লকার নতুন ট্যাব আটকে দিলে নিচের সরাসরি লিংকটি ব্যবহার করুন:'
                        : 'Popup blocked or restricted on this browser? Use the direct link below:'}
                    </p>
                  ) : (
                    <p className="mb-1.5 text-[#999999]">
                      {lang === 'bn'
                        ? 'মোবাইল ব্রাউজার বা সরাসরি ওপেন করতে:'
                        : 'Direct link (recommended on mobile / popup-restricted browsers):'}
                    </p>
                  )}
                  <a
                    href={safeCurrentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      markOpened(currentSlot.id);
                      recordAdVisit(currentSlot.targetUrl);
                      setPopupBlockedId(null);
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#FF426B] hover:underline break-all"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    {lang === 'bn'
                      ? `সরাসরি বিজ্ঞাপন ${displayStepNumber}/${requiredCount} খুলুন`
                      : `Open Link ${displayStepNumber}/${requiredCount} Directly`}
                  </a>
                </div>
              )}
            </div>
          )}

          {allCompleted && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.08] p-6 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
              <p className="mt-3 text-base font-semibold text-white">
                {lang === 'bn' ? 'সকল ৫টি ধাপ সম্পন্ন হয়েছে!' : 'All 5 Steps Completed!'}
              </p>
              <p className="mt-1 text-xs text-[#CCCCCC]">
                {lang === 'bn'
                  ? 'ভিডিও আনলক করতে নিচের বাটনে ক্লিক করুন।'
                  : 'Click below to unlock and play the video.'}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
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
            onClick={() => completeAndUnlock(completedIds)}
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
