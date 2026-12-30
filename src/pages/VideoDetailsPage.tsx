import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  Crown,
  Download,
  Flag,
  Lock,
  MessageSquare,
  Send,
  Share2,
  ShieldAlert,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { AdUnlockModal } from '../video/AdUnlockModal';
import { VideoCard } from '../video/VideoCard';
import { VideoPlayer, type VideoPlaybackPart } from '../video/VideoPlayer';
import { API_CONFIG } from '../services/apiConfig';
import {
  apiRequest,
  fetchAdUnlockSession,
  recordVideoViewOnServer,
} from '../services/apiClient';
import { ADS_PER_VIDEO, selectConsistentAdUrlsForVideo } from '../utils/adPool';
import { formatCompactNumber, formatCurrencyBdt, formatDateShort, getRemainingMinutes } from '../utils/format';
import type { ContentReport } from '../types';

export function VideoDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const {
    videos,
    channels,
    comments,
    likedVideoIds,
    savedVideoIds,
    subscribedChannelIds,
    unlockedSessions,
    toggleLikeVideo,
    toggleSaveVideo,
    toggleSubscribeChannel,
    recordWatchHistory,
    updateVideoViewsLocal,
    addComment,
    submitReport,
    setUnlockSession,
    setVideoAssignedAds,
    pushToast,
  } = usePlatform();

  const video = videos.find((v) => v.id === id);
  const channel = channels.find((c) => c.id === video?.channelId);

  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [reportReason, setReportReason] = useState<ContentReport['reason']>('safety');
  const [reportDetails, setReportDetails] = useState('');
  const [fetchedAdUrls, setFetchedAdUrls] = useState<string[] | null>(null);
  const [videoParts, setVideoParts] = useState<VideoPlaybackPart[]>([]);
  const [savedCompletedAdIds, setSavedCompletedAdIds] = useState<string[]>([]);

  useEffect(() => {
    if (video) {
      recordWatchHistory(video.id);
    }
    setFetchedAdUrls(null);
    setVideoParts([]);
    setSavedCompletedAdIds([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [video?.id]);

  // Increment real content view count in D1 once per post visit
  useEffect(() => {
    if (!video || video.status !== 'approved') return;
    let cancelled = false;
    void recordVideoViewOnServer(video.id).then((nextViews) => {
      if (!cancelled && typeof nextViews === 'number') {
        updateVideoViewsLocal(video.id, nextViews);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [video?.id]);

  // Fetch uploaded video parts (if any legacy video row exists) from D1 Worker.
  useEffect(() => {
    if (!video || video.contentType !== 'video') return;
    let cancelled = false;
    void apiRequest<{ parts?: VideoPlaybackPart[] }>(API_CONFIG.endpoints.videos.parts(video.id), {
      method: 'GET',
    })
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res?.parts)) {
          setVideoParts(res.parts);
        }
      })
      .catch(() => {
        // Ignore for image posts
      });
    return () => {
      cancelled = true;
    };
  }, [video?.id, video?.contentType]);

  // Fetch the post's persisted 5 unique ad URLs from D1 Worker.
  useEffect(() => {
    if (!video || video.accessType === 'premium') return;
    let cancelled = false;
    void apiRequest<{ assignedAdUrls?: string[] }>(API_CONFIG.endpoints.videos.ads(video.id), {
      method: 'GET',
    })
      .then((res) => {
        if (cancelled) return;
        const urls = Array.isArray(res?.assignedAdUrls)
          ? res.assignedAdUrls.filter((u): u is string => typeof u === 'string' && u.startsWith('https://'))
          : [];
        if (urls.length === ADS_PER_VIDEO) {
          setFetchedAdUrls(urls);
          setVideoAssignedAds(video.id, urls);
        }
      })
      .catch(() => {
        // Keep consistent assignedAdUrls from PlatformContext
      });
    return () => {
      cancelled = true;
    };
  }, [video?.id, video?.accessType]);

  // Restore server-saved partial or completed unlock session
  useEffect(() => {
    if (!video || !user || video.accessType === 'premium') return;
    let cancelled = false;
    void fetchAdUnlockSession(video.id).then((res) => {
      if (cancelled) return;
      if (res.completedAdIds.length > 0) {
        setSavedCompletedAdIds(res.completedAdIds);
      }
      if (res.unlockedUntil && getRemainingMinutes(res.unlockedUntil) > 0) {
        setUnlockSession({
          videoId: video.id,
          groupId: video.adGroupId ?? 'grp-standard',
          completedAdIds: res.completedAdIds,
          unlockedUntil: res.unlockedUntil,
          serverVerified: true,
          linkVisitOnly: true,
          previewMode: false,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [video?.id, video?.accessType, user?.id]);

  const relatedVideos = useMemo(() => {
    if (!video) return [];
    return videos
      .filter((v) => v.id !== video.id && v.status === 'approved')
      .sort((a, b) => Number(b.categorySlug === video.categorySlug) - Number(a.categorySlug === video.categorySlug))
      .slice(0, 6);
  }, [videos, video]);

  const videoComments = useMemo(
    () => comments.filter((c) => c.videoId === video?.id && c.status !== 'removed'),
    [comments, video?.id]
  );

  if (!video) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#15151D] p-12 text-center">
        <h1 className="text-xl font-bold text-white">Video not found</h1>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-[#FF426B] hover:underline">
          Return to Homepage
        </Link>
      </div>
    );
  }

  const assignedAdUrls = useMemo(() => {
    if (fetchedAdUrls && fetchedAdUrls.length === ADS_PER_VIDEO) {
      return fetchedAdUrls;
    }
    if (video.assignedAdUrls && video.assignedAdUrls.length === ADS_PER_VIDEO) {
      return video.assignedAdUrls;
    }
    return selectConsistentAdUrlsForVideo(video.id, ADS_PER_VIDEO);
  }, [fetchedAdUrls, video.assignedAdUrls, video.id]);

  const unlockSession = unlockedSessions[video.id];
  const hasActiveAdUnlock = Boolean(
    user &&
      unlockSession &&
      unlockSession.serverVerified &&
      getRemainingMinutes(unlockSession.unlockedUntil) > 0
  );
  const hasPurchased = Boolean(user?.purchasedVideoIds.includes(video.id));
  const isUnlocked =
    video.accessType === 'premium' ? hasPurchased : hasActiveAdUnlock;

  const isLiked = likedVideoIds.includes(video.id);
  const isSaved = savedVideoIds.includes(video.id);
  const isSubscribed = channel ? subscribedChannelIds.includes(channel.id) : false;

  const title = lang === 'bn' ? video.titleBn : video.titleEn;
  const description = lang === 'bn' ? video.descriptionBn : video.descriptionEn;

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      pushToast({ variant: 'success', title: 'Link copied to clipboard' });
    } catch {
      pushToast({ variant: 'info', title: 'Share link ready', description: shareUrl });
    }
  };

  const handleDownload = () => {
    if (!isUnlocked) {
      pushToast({
        variant: 'warning',
        title: 'Unlock required before downloading',
      });
      return;
    }
    pushToast({
      variant: 'info',
      title: 'Download request prepared',
      description: 'Live signed download links are served by the POM POM GROUP Cloudflare Worker.',
    });
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(
      video.id,
      user?.fullName ?? 'Guest Viewer',
      user?.id ?? 'guest',
      commentText
    );
    setCommentText('');
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportDetails.trim()) return;
    submitReport({
      targetType: 'video',
      targetId: video.id,
      targetTitle: video.titleEn,
      reason: reportReason,
      reporterName: user?.fullName ?? 'Community Member',
      details: reportDetails.trim(),
    });
    setReportDetails('');
    setReportModalOpen(false);
  };

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
      {/* Primary Column */}
      <div className="space-y-6 xl:col-span-8">
        <VideoPlayer
          video={video}
          isUnlocked={isUnlocked}
          unlockSession={unlockSession}
          parts={videoParts}
          onRequestUnlock={() => setUnlockModalOpen(true)}
          onRequestPurchase={() => navigate(`/purchase/${video.id}`)}
        />

        {/* Video Info & Actions */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#999999] tabular-nums">
            <span className="font-semibold text-[#FF426B]">
              {video.accessType === 'premium'
                ? `${t('video.premium')} · ${formatCurrencyBdt(video.priceBdt ?? 299, lang)}`
                : video.accessType === 'ad_gated'
                  ? t('video.adProtected')
                  : t('video.free')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {formatCompactNumber(video.views, lang)} {t('home.views')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatDateShort(video.uploadDate, lang)}</span>
            {video.ageRestricted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-400">18+</span>
              </>
            )}
          </div>

          <h1 className="text-xl font-bold leading-snug text-white sm:text-2xl lg:text-3xl text-balance">
            {title}
          </h1>

          {/* Action toolbar */}
          <div className="flex flex-wrap items-center gap-2.5 border-y border-white/[0.08] py-3.5">
            <button
              type="button"
              onClick={() => toggleLikeVideo(video.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors tabular-nums ${
                isLiked
                  ? 'bg-[#ED073B] text-white'
                  : 'border border-white/10 bg-[#15151D] text-white hover:bg-white/10'
              }`}
            >
              <ThumbsUp className="h-4 w-4" />
              {formatCompactNumber(video.likes, lang)}
            </button>

            <button
              type="button"
              onClick={() => toggleSaveVideo(video.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                isSaved
                  ? 'bg-white/15 text-[#FF426B]'
                  : 'border border-white/10 bg-[#15151D] text-white hover:bg-white/10'
              }`}
            >
              <Bookmark className="h-4 w-4" />
              {isSaved ? t('video.saved') : t('video.saveLater')}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#15151D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Share2 className="h-4 w-4" />
              {t('video.share')}
            </button>

            {video.downloadAllowed && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#15151D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Download className="h-4 w-4" />
                {t('video.download')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#999999] transition-colors hover:bg-white/5 hover:text-[#FF426B]"
            >
              <Flag className="h-3.5 w-3.5" />
              {t('video.report')}
            </button>
          </div>

          {/* Creator Channel Bar */}
          {channel && (
            <div className="flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-[#15151D] p-4 sm:flex-row sm:items-center sm:justify-between">
              <Link to={`/channel/${channel.id}`} className="flex items-center gap-3.5 group">
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-bold text-white ${channel.accentTone}`}
                >
                  {channel.name.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <p className="font-semibold text-white group-hover:text-[#FF426B] transition-colors">
                    {channel.name}
                  </p>
                  <p className="text-xs text-[#999999] tabular-nums">
                    {formatCompactNumber(channel.subscribers, lang)} {t('home.subscribers')}
                  </p>
                </div>
              </Link>

              <div className="flex flex-wrap items-center gap-2.5">
                {video.accessType !== 'premium' && !isUnlocked && (
                  <button
                    type="button"
                    onClick={() => setUnlockModalOpen(true)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#ED073B]/50 bg-[#ED073B]/15 px-4 py-2 text-xs font-semibold text-[#FF426B] transition-colors hover:bg-[#ED073B] hover:text-white"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    {t('video.unlockToWatch')}
                  </button>
                )}
                {video.accessType === 'premium' && !isUnlocked && (
                  <Link
                    to={`/purchase/${video.id}`}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#ED073B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#FF426B]"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    {t('video.purchaseToWatch')}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => toggleSubscribeChannel(channel.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                    isSubscribed
                      ? 'border border-white/15 bg-white/10 text-white'
                      : 'bg-white text-[#08080C] hover:bg-white/90'
                  }`}
                >
                  {isSubscribed && <Check className="h-3.5 w-3.5" />}
                  {isSubscribed ? t('video.subscribed') : t('video.subscribe')}
                </button>
              </div>
            </div>
          )}

          {/* Description */}
          <div className="rounded-2xl border border-white/[0.06] bg-[#15151D]/70 p-5">
            <p className="text-sm leading-relaxed text-[#CCCCCC]">{description}</p>
            <p className="mt-3 text-xs text-[#80808A]">
              {lang === 'bn'
                ? 'মালিকানা ও সম্মতি ঘোষণা ক্রিয়েটর কর্তৃক সংরক্ষিত।'
                : 'Creator ownership and participant consent declaration recorded prior to publishing.'}
            </p>
          </div>
        </div>

        {/* Comments Section */}
        <section className="space-y-5 pt-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white tabular-nums">
            <MessageSquare className="h-5 w-5 text-[#FF426B]" />
            {t('video.comments')} ({videoComments.length})
          </h2>

          <form onSubmit={handleCommentSubmit} className="flex gap-3">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={t('video.addComment')}
              className="h-11 flex-1 rounded-xl border border-white/10 bg-[#15151D] px-4 text-sm text-white placeholder-[#777777] focus:border-[#ED073B]/70 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#ED073B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#FF426B]"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('video.postComment')}</span>
            </button>
          </form>

          <div className="divide-y divide-white/[0.06]">
            {videoComments.length === 0 ? (
              <p className="py-6 text-sm text-[#888888]">
                {lang === 'bn' ? 'এখনও কোনো মন্তব্য নেই।' : 'No comments yet. Start the conversation.'}
              </p>
            ) : (
              videoComments.map((comment) => (
                <div key={comment.id} className="flex gap-3 py-4">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-bold text-white ${comment.authorTone}`}
                  >
                    {comment.authorName.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-white">{comment.authorName}</span>
                      <span className="text-[#777777] tabular-nums">
                        {formatDateShort(comment.createdAt, lang)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[#CCCCCC]">{comment.content}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Related Videos Column */}
      <aside className="space-y-4 xl:col-span-4">
        <h2 className="text-lg font-bold text-white">{t('video.related')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-1">
          {relatedVideos.map((item) => (
            <VideoCard key={item.id} video={item} compact />
          ))}
        </div>
      </aside>

      {/* Five-Ad Unlock Modal */}
      <AdUnlockModal
        open={unlockModalOpen}
        video={video}
        assignedAdUrls={assignedAdUrls}
        initialCompletedAdIds={savedCompletedAdIds}
        onClose={() => setUnlockModalOpen(false)}
        onUnlocked={() => setUnlockModalOpen(false)}
      />

      {/* Content Report / Copyright Complaint Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-modal w-full max-w-md rounded-2xl border border-white/10 bg-[#15151D] p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-5 w-5 text-[#FF426B]" />
                <h3 className="text-lg font-semibold text-white">{t('video.report')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded-lg p-1 text-[#999999] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleReportSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as ContentReport['reason'])}
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
                >
                  <option value="copyright">Copyright complaint</option>
                  <option value="non_consensual">Non-consensual content</option>
                  <option value="minor_safety">Minor safety violation (Zero Tolerance)</option>
                  <option value="safety">Safety or policy violation</option>
                  <option value="spam">Spam or misleading</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Details</label>
                <textarea
                  required
                  rows={4}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe the timestamp, rights ownership proof, or policy concern..."
                  className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white placeholder-[#777777] focus:border-[#ED073B]/70 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-sm text-[#CCCCCC] hover:bg-white/5"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#ED073B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#FF426B]"
                >
                  Submit Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
