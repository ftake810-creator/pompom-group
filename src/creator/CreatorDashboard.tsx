import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clapperboard,
  Crown,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Lock,
  PlusCircle,
  RefreshCw,
  Trash2,
  Tv,
  UploadCloud,
  X,
} from 'lucide-react';
import { PaymentCard } from '../components/PaymentCard';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { API_CONFIG } from '../services/apiConfig';
import { ApiRequestError, apiRequest } from '../services/apiClient';
import {
  formatBytes,
  uploadMediaFile,
  validateImageFile,
} from '../services/mediaUpload';
import { formatCompactNumber, formatCurrencyBdt } from '../utils/format';
import { isSafeImageSrc } from '../utils/media';
import type { AccessType, ContentStatus } from '../types';

type CreatorTab = 'overview' | 'create' | 'upload' | 'posts' | 'plans';

interface CreatorPostRow {
  id: string;
  channelId: string;
  creatorName: string;
  creatorHandle: string;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  thumbnailAssetId?: string;
  categorySlug: string;
  accessType: AccessType;
  priceBdt?: number;
  ageRestricted: boolean;
  status: ContentStatus;
  views: number;
  likes: number;
  contentType: 'image_post' | 'video';
  uploadDate: string;
  createdAt: string;
}

interface FailedUploadAttempt {
  id: string;
  title: string;
  categorySlug: string;
  errorMessage: string;
  createdAt: string;
}

function getCreatorStatusMeta(status: ContentStatus): { label: string; className: string } {
  if (status === 'approved') {
    return {
      label: 'Published',
      className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
    };
  }
  if (status === 'pending') {
    return {
      label: 'Draft',
      className: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    };
  }
  return {
    label: 'Hidden',
    className: 'bg-[#FF1E42]/15 text-[#FF3B5C] border-[#FF1E42]/25',
  };
}

export function CreatorDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const initialTab: CreatorTab =
    rawTab === 'videos'
      ? 'posts'
      : rawTab === 'create' || rawTab === 'upload' || rawTab === 'posts' || rawTab === 'plans'
        ? rawTab
        : 'overview';
  const [activeTab, setActiveTab] = useState<CreatorTab>(initialTab);
  const navigate = useNavigate();

  const { user, sessionChecking, sessionExpired, sessionNotice } = useAuth();
  const { lang } = useLanguage();
  const { channels, categories, plans, createChannel, pushToast, refreshCatalog, requestConfirm } =
    usePlatform();

  // Channel creation form state
  const [chName, setChName] = useState('');
  const [chHandle, setChHandle] = useState('');
  const [chDesc, setChDesc] = useState('');
  const [chConsent, setChConsent] = useState(false);

  // Real creator posts from D1 (GET /api/creator/posts)
  const [myPosts, setMyPosts] = useState<CreatorPostRow[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [failedUploads, setFailedUploads] = useState<FailedUploadAttempt[]>([]);
  const [editingPost, setEditingPost] = useState<CreatorPostRow | null>(null);

  // Single-image post upload form state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageProgress, setImageProgress] = useState(0);
  const [uploadedAsset, setUploadedAsset] = useState<{ id: string; url: string } | null>(null);
  const [vTitleEn, setVTitleEn] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vCategory, setVCategory] = useState(categories[0]?.slug ?? 'entertainment');
  const [vCreatorName, setVCreatorName] = useState(user?.fullName ?? '');
  const [vAccess, setVAccess] = useState<AccessType>('ad_gated');
  const [vPublishMode, setVPublishMode] = useState<'approved' | 'pending'>('approved');
  const [vPrice, setVPrice] = useState(299);
  const [vConsent, setVConsent] = useState(false);
  const [vAgeRestricted, setVAgeRestricted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<{
    message: string;
    postId?: string;
    published: boolean;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (user?.fullName && !vCreatorName) setVCreatorName(user.fullName);
  }, [user?.fullName, vCreatorName]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const loadMyPosts = useCallback(async () => {
    if (!user) {
      setMyPosts([]);
      setPostsError(null);
      return;
    }
    setPostsLoading(true);
    setPostsError(null);
    try {
      const res = await apiRequest<{ posts: CreatorPostRow[] }>(API_CONFIG.endpoints.creator.posts, {
        cache: 'no-store',
      });
      setMyPosts(Array.isArray(res.posts) ? res.posts : []);
    } catch (err) {
      setPostsError(err instanceof Error ? err.message : 'Unable to load your posts.');
    } finally {
      setPostsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMyPosts();
  }, [loadMyPosts]);

  const primaryChannel = channels.find((c) => c.ownerId === user?.id);
  const totalViews = myPosts.reduce((acc, v) => acc + v.views, 0);
  const totalLikes = myPosts.reduce((acc, v) => acc + v.likes, 0);
  const publishedCount = myPosts.filter((v) => v.status === 'approved').length;
  const draftCount = myPosts.filter((v) => v.status === 'pending').length;

  const getCategoryName = (slug: string) => {
    const found = categories.find((c) => c.slug === slug);
    if (!found) return slug.replace(/[-_]/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
    return lang === 'bn' ? found.nameBn : found.nameEn;
  };

  const selectTab = (tab: CreatorTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const applySelectedImage = (file: File | null) => {
    setUploadError(null);
    setUploadSuccess(null);
    setUploadedAsset(null);
    if (!file) {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImageFile(null);
      setImagePreview(null);
      setImageProgress(0);
      return;
    }
    const err = validateImageFile(file);
    if (err) {
      setUploadError(err);
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setImageProgress(0);
  };

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chConsent) return;
    createChannel({
      ownerId: user?.id ?? 'creator',
      name: chName.trim(),
      handle: chHandle.trim().startsWith('@') ? chHandle.trim() : `@${chHandle.trim()}`,
      description: chDesc.trim(),
      accentTone: 'from-[#D90429] to-[#260812]',
      consentDeclared: chConsent,
    });
    setChName('');
    setChHandle('');
    setChDesc('');
    setChConsent(false);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    setUploadError(null);
    setUploadSuccess(null);

    if (!user) {
      setUploadError(
        sessionExpired
          ? 'Your session has expired. Please sign in again to submit a post.'
          : 'Please sign in to submit a post.'
      );
      return;
    }
    if (user.role !== 'admin' && user.canUpload === false) {
      setUploadError('Upload permission is currently paused for your account by the administrator.');
      return;
    }
    if (!imageFile && !uploadedAsset) {
      setUploadError('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    if (!vTitleEn.trim()) {
      setUploadError('Post title is required.');
      return;
    }
    if (!vConsent) {
      setUploadError('Please confirm ownership and consent declaration.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    let currentAsset = uploadedAsset;

    try {
      if (!currentAsset && imageFile) {
        setUploadStage('uploading');
        const asset = await uploadMediaFile(
          imageFile,
          'thumbnail',
          (pct) => setImageProgress(Math.round(pct * 0.9)),
          undefined,
          user.role === 'admin' ? 'admin' : 'creator'
        );
        currentAsset = { id: asset.id, url: asset.url };
        setUploadedAsset(currentAsset);
        setImageProgress(90);
      }

      if (!currentAsset) {
        throw new Error('Image upload did not return a valid media ID. Please try again.');
      }

      setUploadStage('saving');
      setImageProgress(95);
      const res = await apiRequest<{ ok: boolean; video: { id: string; status: ContentStatus } }>(
        API_CONFIG.endpoints.videos.create,
        {
          method: 'POST',
          body: {
            titleEn: vTitleEn.trim(),
            titleBn: vTitleEn.trim(),
            descriptionEn: vDesc.trim(),
            descriptionBn: vDesc.trim(),
            creatorName: vCreatorName.trim() || user.fullName,
            categorySlug: vCategory,
            accessType: vAccess,
            priceBdt: vAccess === 'premium' ? Math.max(50, Number(vPrice) || 299) : undefined,
            ageRestricted: vAgeRestricted,
            consentDeclared: vConsent,
            contentType: 'image_post',
            publishStatus: vPublishMode,
            thumbnailAssetId: currentAsset.id,
            bannerAssetId: currentAsset.id,
          },
        }
      );

      if (!res?.ok || !res.video?.id) {
        throw new Error('Post could not be saved to the database. Please try again.');
      }

      setImageProgress(100);
      const isPublished = res.video.status === 'approved';
      await Promise.all([refreshCatalog(), loadMyPosts()]);

      setUploadSuccess({
        message: isPublished
          ? 'Your post is now Published and live on the homepage, Latest Posts, Trending, and your selected category.'
          : 'Your post has been saved as a Draft in My Posts. You can publish it anytime.',
        postId: res.video.id,
        published: isPublished,
      });
      pushToast({
        variant: 'success',
        title: isPublished ? 'Post published live!' : 'Draft saved',
        description: isPublished
          ? 'Visible immediately with 5 automatic advertisement links.'
          : 'Publish it whenever you are ready from My Posts.',
      });

      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImageFile(null);
      setImagePreview(null);
      setUploadedAsset(null);
      setImageProgress(0);
      setVTitleEn('');
      setVDesc('');
      setVConsent(false);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'DUPLICATE_POST') {
        await Promise.all([refreshCatalog(), loadMyPosts()]);
        setUploadSuccess({
          message: 'This post is already saved in the database. View it under My Posts.',
          published: vPublishMode === 'approved',
        });
        pushToast({
          variant: 'success',
          title: 'Post already saved',
          description: 'Duplicate submission prevented safely.',
        });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to save post to the database.';
      setUploadError(
        currentAsset
          ? `Image uploaded, but database save failed (your form and image are preserved — click Retry Publish Now): ${msg}`
          : msg
      );
      setFailedUploads((prev) => [
        {
          id: `fail_${Date.now()}`,
          title: vTitleEn.trim() || imageFile?.name || 'Untitled post',
          categorySlug: vCategory,
          errorMessage: msg,
          createdAt: new Date().toISOString(),
        },
        ...prev.slice(0, 9),
      ]);
      pushToast({ variant: 'error', title: 'Upload not completed', description: msg });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
      setUploadStage('idle');
    }
  };

  const handleDeletePost = (post: CreatorPostRow) => {
    requestConfirm({
      title: 'Delete Post',
      description: `Permanently delete "${post.titleEn}"? This cannot be undone.`,
      destructive: true,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await apiRequest(API_CONFIG.endpoints.creator.post(post.id), {
            method: 'DELETE',
          });
          setMyPosts((prev) => prev.filter((item) => item.id !== post.id));
          await refreshCatalog();
          pushToast({ variant: 'warning', title: 'Post deleted' });
        } catch (err) {
          pushToast({
            variant: 'error',
            title: err instanceof Error ? err.message : 'Failed to delete post.',
          });
        }
      },
    });
  };

  const tabs: { id: CreatorTab; label: string; icon: typeof Clapperboard }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'upload', label: 'Create Post', icon: ImagePlus },
    { id: 'posts', label: `My Posts${myPosts.length ? ` (${myPosts.length})` : ''}`, icon: ImageIcon },
    { id: 'create', label: 'Channel Profile', icon: Tv },
    { id: 'plans', label: 'Creator Plans', icon: Crown },
  ];

  if (sessionChecking) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-8 text-center">
        <div>
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#FF1E42]" />
          <p className="mt-3 text-sm text-[#CBD5E1]">Verifying your account session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!user && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {sessionNotice ||
                'Sign in with your POM POM GROUP account to create and publish image posts.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/auth', { state: { from: `/creator?tab=${activeTab}` } })}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-4 text-xs font-semibold text-white"
          >
            Sign In
          </button>
        </div>
      )}

      {user && user.role !== 'admin' && user.canUpload === false && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-xs text-rose-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" />
          <span>
            Upload permission is currently paused for your account. Contact the platform administrator
            to enable posting.
          </span>
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-2xl border border-[#1B253A] bg-gradient-to-r from-[#1A0812] to-[#0A0F1D] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF1E42]">
            <Clapperboard className="h-4 w-4" />
            Creator Studio
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
            {primaryChannel?.name || user?.fullName || 'Your Creator Workspace'}
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Publish single-image posts instantly to the public feed with automatic 5-advertisement protection.
          </p>
        </div>
        <button
          type="button"
          onClick={() => selectTab('upload')}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 py-2.5 text-sm font-semibold text-white"
        >
          <PlusCircle className="h-4 w-4" />
          Create New Post
        </button>
      </div>

      {/* Horizontal responsive tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#D90429] text-white'
                  : 'border border-[#1B253A] bg-[#0A0F1D] text-[#CBD5E1] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-5">
              <p className="text-xs text-[#94A3B8]">Published Posts</p>
              <p className="mt-2 text-2xl font-bold text-emerald-400 tabular-nums">{publishedCount}</p>
            </div>
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-5">
              <p className="text-xs text-[#94A3B8]">Draft Posts</p>
              <p className="mt-2 text-2xl font-bold text-amber-300 tabular-nums">{draftCount}</p>
            </div>
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-5">
              <p className="text-xs text-[#94A3B8]">Total Views</p>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {formatCompactNumber(totalViews, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-5">
              <p className="text-xs text-[#94A3B8]">Total Likes</p>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {formatCompactNumber(totalLikes, lang)}
              </p>
            </div>
          </div>

          {myPosts.length === 0 && (
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-8 text-center">
              <ImagePlus className="mx-auto h-10 w-10 text-[#64748B]" />
              <h2 className="mt-3 text-base font-semibold text-white">No posts yet</h2>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Upload your first image post — it goes live immediately as soon as it is saved.
              </p>
              <button
                type="button"
                onClick={() => selectTab('upload')}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D90429] px-5 text-xs font-semibold text-white hover:bg-[#FF1E42]"
              >
                <PlusCircle className="h-4 w-4" />
                Create New Post
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === 'upload' && (
        <form
          onSubmit={handleUpload}
          className="max-w-3xl space-y-5 rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-white">Create Image Post</h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Upload one image. Once saved to the database, your post becomes public immediately.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              <Lock className="h-3 w-3" />5 Ads Auto-Assigned
            </span>
          </div>

          {uploadError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#D90429]/40 bg-[#D90429]/10 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF1E42]" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccess && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{uploadSuccess.message}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {uploadSuccess.published && uploadSuccess.postId && (
                  <Link
                    to={`/video/${uploadSuccess.postId}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    View Live
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => selectTab('posts')}
                  className="rounded-lg border border-emerald-400/30 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/15"
                >
                  My Posts
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              Select Image (JPG, PNG, WebP · Max 10 MB)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                applySelectedImage(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            {imagePreview && imageFile ? (
              <div className="space-y-2.5">
                <div className="relative aspect-video overflow-hidden rounded-xl border border-[#24324E] bg-[#060912]">
                  <img
                    src={imagePreview}
                    alt="Post preview"
                    className="h-full w-full object-cover"
                  />
                  {!submitting && (
                    <button
                      type="button"
                      onClick={() => applySelectedImage(null)}
                      aria-label="Remove image"
                      className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#060912]/80 text-white hover:bg-[#D90429]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span className="truncate">{imageFile.name}</span>
                  <span className="font-mono tabular-nums">
                    {uploadedAsset ? 'Uploaded · Ready to save' : formatBytes(imageFile.size)}
                  </span>
                </div>
                {submitting && (
                  <div className="space-y-1">
                    <div className="h-2 overflow-hidden rounded-full bg-[#161F33]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] transition-all"
                        style={{ width: `${imageProgress}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">
                      {uploadStage === 'saving'
                        ? `Image uploaded. Saving post to database (${imageProgress}%)...`
                        : `Uploading image (${imageProgress}%)...`}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#24324E] bg-[#060912] p-6 text-center hover:border-[#FF1E42]/60"
              >
                <UploadCloud className="h-8 w-8 text-[#FF1E42]" />
                <span className="mt-2 text-sm font-semibold text-white">Click to upload image</span>
                <span className="mt-1 text-xs text-[#94A3B8]">JPG, PNG, or WebP · Max 10 MB</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Post Title <span className="text-[#FF1E42]">*</span>
              </label>
              <input
                type="text"
                required
                value={vTitleEn}
                onChange={(e) => setVTitleEn(e.target.value)}
                placeholder="Enter post title"
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Creator Name <span className="text-[#FF1E42]">*</span>
              </label>
              <input
                type="text"
                required
                value={vCreatorName}
                onChange={(e) => setVCreatorName(e.target.value)}
                placeholder="Your display name"
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Description</label>
            <textarea
              rows={3}
              required
              value={vDesc}
              onChange={(e) => setVDesc(e.target.value)}
              placeholder="Write a short description for this post..."
              className="w-full rounded-xl border border-[#1B253A] bg-[#060912] p-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Category</label>
              <select
                value={vCategory}
                onChange={(e) => setVCategory(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              >
                {categories.filter((c) => c.enabled).map((c) => (
                  <option key={c.id} value={c.slug}>
                    {lang === 'bn' ? c.nameBn : c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Access Mode</label>
              <select
                value={vAccess}
                onChange={(e) => setVAccess(e.target.value as AccessType)}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              >
                <option value="ad_gated">5-Ad Protected</option>
                <option value="free">Free</option>
                <option value="premium">Premium Paid</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Visibility</label>
              <select
                value={vPublishMode}
                onChange={(e) => setVPublishMode(e.target.value as 'approved' | 'pending')}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              >
                <option value="approved">Publish Immediately (Public)</option>
                <option value="pending">Save as Draft</option>
              </select>
            </div>
          </div>

          {vAccess === 'premium' && (
            <div className="max-w-[200px]">
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Price (BDT)
              </label>
              <input
                type="number"
                min={50}
                value={vPrice}
                onChange={(e) => setVPrice(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white tabular-nums focus:border-[#FF1E42] focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-2.5 pt-1 text-xs text-[#CBD5E1]">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={vAgeRestricted}
                onChange={(e) => setVAgeRestricted(e.target.checked)}
                className="accent-[#D90429]"
              />
              <span>Mark as 18+ age-restricted post</span>
            </label>
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                required
                checked={vConsent}
                onChange={(e) => setVConsent(e.target.checked)}
                className="mt-0.5 accent-[#D90429]"
              />
              <span>
                I declare full ownership rights and verified consent for this image.
                {vPublishMode === 'approved'
                  ? ' This post will become public immediately after saving.'
                  : ' This post will be saved privately as a draft.'}
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {uploadStage === 'saving'
                  ? 'Saving post to database...'
                  : `Uploading (${imageProgress}%)...`}
              </>
            ) : vPublishMode === 'approved' ? (
              uploadedAsset ? 'Retry Publish Now' : 'Publish Now'
            ) : (
              uploadedAsset ? 'Retry Save Draft' : 'Save as Draft'
            )}
          </button>
        </form>
      )}

      {activeTab === 'posts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-white">My Posts</h2>
              <p className="text-xs text-[#94A3B8]">
                Manage all your published posts, drafts, and hidden posts directly from the database.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadMyPosts()}
              disabled={postsLoading}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1B253A] bg-[#0A0F1D] px-3.5 text-xs font-medium text-white hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${postsLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {postsError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#D90429]/40 bg-[#D90429]/10 px-4 py-3 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF1E42]" />
              <span>{postsError}</span>
            </div>
          )}

          {failedUploads.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-rose-100">
                  Failed Upload Attempts ({failedUploads.length})
                </p>
                <button
                  type="button"
                  onClick={() => setFailedUploads([])}
                  className="text-[11px] font-medium text-rose-200 hover:text-white"
                >
                  Clear
                </button>
              </div>
              {failedUploads.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF1E42]/25 bg-[#060912]/70 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{item.title}</p>
                    <p className="truncate text-[11px] text-rose-200">{item.errorMessage}</p>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#FF1E42]/35 bg-[#FF1E42]/20 px-2 py-0.5 text-[11px] font-semibold text-[#FF3B5C]">
                    Failed
                  </span>
                </div>
              ))}
            </div>
          )}

          {!user ? (
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-8 text-center text-xs text-[#94A3B8]">
              Sign in to view and manage your uploaded posts.
            </div>
          ) : postsLoading && myPosts.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl border border-[#1B253A] bg-[#0A0F1D]" />
              ))}
            </div>
          ) : myPosts.length === 0 ? (
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-8 text-center text-xs text-[#94A3B8]">
              You have not uploaded any posts yet.
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {myPosts.map((v) => {
                  const statusMeta = getCreatorStatusMeta(v.status);
                  return (
                    <div key={v.id} className="space-y-3 rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-4">
                      <div className="flex gap-3">
                        <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-[#060912]">
                          {isSafeImageSrc(v.thumbnailUrl) ? (
                            <img src={v.thumbnailUrl} alt={v.titleEn} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#64748B]">
                              <ImageIcon className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-semibold text-white">{v.titleEn}</p>
                          <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                            {getCategoryName(v.categorySlug)} · {formatCompactNumber(v.views, lang)} views
                          </p>
                          <span
                            className={`mt-1.5 inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {v.status === 'approved' && (
                          <Link
                            to={`/video/${v.id}`}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-xs font-medium text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            View
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingPost(v)}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-white/[0.08] px-3 text-xs font-medium text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePost(v)}
                          className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-[#FF1E42]/15 text-[#FF3B5C]"
                          aria-label="Delete post"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-[#1B253A] bg-[#0A0F1D] md:block">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-[#1B253A] text-xs text-[#94A3B8]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Post</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium">Access</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Views</th>
                      <th className="px-4 py-3 text-right font-medium">Likes</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#151D30]">
                    {myPosts.map((v) => {
                      const statusMeta = getCreatorStatusMeta(v.status);
                      return (
                        <tr key={v.id} className="hover:bg-white/[0.03]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="h-11 w-20 shrink-0 overflow-hidden rounded-lg bg-[#060912]">
                                {isSafeImageSrc(v.thumbnailUrl) ? (
                                  <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[#64748B]">
                                    <ImageIcon className="h-4 w-4" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="max-w-[220px] truncate font-medium text-white">{v.titleEn}</p>
                                <p className="text-[11px] text-[#94A3B8]">{v.creatorName}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#CBD5E1]">
                            {getCategoryName(v.categorySlug)}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#CBD5E1]">
                            {v.accessType === 'premium'
                              ? `Premium (${formatCurrencyBdt(v.priceBdt ?? 0, lang)})`
                              : v.accessType === 'ad_gated'
                                ? '5-Ad Protected'
                                : 'Free'}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                            {formatCompactNumber(v.views, lang)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                            {formatCompactNumber(v.likes, lang)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                            {v.status === 'approved' && (
                              <Link
                                to={`/video/${v.id}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#1B253A] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white"
                              >
                                <ExternalLink className="h-3 w-3" />
                                View
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingPost(v)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePost(v)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#FF3B5C] hover:bg-[#FF1E42]/20"
                              aria-label="Delete post"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'create' && (
        <form
          onSubmit={handleCreateChannel}
          className="max-w-2xl space-y-4 rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-4 sm:p-6"
        >
          <h2 className="text-lg font-semibold text-white">Apply for a Creator Channel</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Channel Name</label>
              <input
                type="text"
                required
                value={chName}
                onChange={(e) => setChName(e.target.value)}
                placeholder="e.g. Bengal Visual Studio"
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Channel Handle
              </label>
              <input
                type="text"
                required
                value={chHandle}
                onChange={(e) => setChHandle(e.target.value)}
                placeholder="@bengalvisual"
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              Channel Description
            </label>
            <textarea
              rows={4}
              required
              value={chDesc}
              onChange={(e) => setChDesc(e.target.value)}
              placeholder="Describe the posts you will share on this channel..."
              className="w-full rounded-xl border border-[#1B253A] bg-[#060912] p-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
            />
          </div>
          <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1]">
            <input
              type="checkbox"
              required
              checked={chConsent}
              onChange={(e) => setChConsent(e.target.checked)}
              className="mt-0.5 accent-[#D90429]"
            />
            <span>
              I confirm content ownership, participant consent compliance, and strict adherence to
              platform safety policies.
            </span>
          </label>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[#D90429] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#FF1E42]"
          >
            Submit Channel Application
          </button>
        </form>
      )}

      {activeTab === 'plans' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <PaymentCard
              key={p.id}
              plan={p}
              onSelect={(selected) => navigate(`/purchase/${selected.id}`)}
            />
          ))}
        </div>
      )}

      {editingPost && (
        <CreatorEditPostModal
          post={editingPost}
          categories={categories.filter((c) => c.enabled)}
          onClose={() => setEditingPost(null)}
          onSaved={() => {
            setEditingPost(null);
            void loadMyPosts();
            void refreshCatalog();
          }}
        />
      )}
    </div>
  );
}

function CreatorEditPostModal({
  post,
  categories,
  onClose,
  onSaved,
}: {
  post: CreatorPostRow;
  categories: { id: string; slug: string; nameEn: string; nameBn: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { lang } = useLanguage();
  const { pushToast } = usePlatform();
  const [titleEn, setTitleEn] = useState(post.titleEn);
  const [creatorName, setCreatorName] = useState(post.creatorName);
  const [descriptionEn, setDescriptionEn] = useState(post.descriptionEn);
  const [categorySlug, setCategorySlug] = useState(post.categorySlug);
  const [accessType, setAccessType] = useState<AccessType>(post.accessType);
  const [priceBdt, setPriceBdt] = useState(post.priceBdt ?? 299);
  const [publishStatus, setPublishStatus] = useState<'approved' | 'pending'>(
    post.status === 'pending' ? 'pending' : 'approved'
  );
  const [saving, setSaving] = useState(false);
  const isAdminHidden = post.status === 'rejected' || post.status === 'removed';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) return;
    setSaving(true);
    try {
      await apiRequest(API_CONFIG.endpoints.creator.post(post.id), {
        method: 'PATCH',
        body: {
          titleEn: titleEn.trim(),
          titleBn: titleEn.trim(),
          creatorName: creatorName.trim() || undefined,
          descriptionEn: descriptionEn.trim(),
          descriptionBn: descriptionEn.trim(),
          categorySlug,
          accessType,
          priceBdt: accessType === 'premium' ? Math.max(50, Number(priceBdt) || 299) : undefined,
          ...(isAdminHidden ? {} : { publishStatus }),
        },
      });
      pushToast({ variant: 'success', title: 'Post updated' });
      onSaved();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : 'Unable to update post.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#1B253A] bg-[#0A0F1D] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1B253A] px-5 py-4">
          <h3 className="text-base font-bold text-white">Edit Post</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-[#CBD5E1] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Post Title *</span>
              <input
                type="text"
                required
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white"
              />
            </label>
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Creator Name</span>
              <input
                type="text"
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs text-[#CBD5E1]">
            <span>Description</span>
            <textarea
              rows={3}
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              className="w-full rounded-xl border border-[#1B253A] bg-[#060912] p-3 text-sm text-white"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Category</span>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-xs text-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {lang === 'bn' ? c.nameBn : c.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Access Mode</span>
              <select
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as AccessType)}
                className="h-10 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-xs text-white"
              >
                <option value="ad_gated">5-Ad Protected</option>
                <option value="free">Free</option>
                <option value="premium">Premium Paid</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Visibility</span>
              <select
                disabled={isAdminHidden}
                value={publishStatus}
                onChange={(e) => setPublishStatus(e.target.value as 'approved' | 'pending')}
                className="h-10 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-xs text-white disabled:opacity-50"
              >
                <option value="approved">Published</option>
                <option value="pending">Draft</option>
              </select>
            </label>
          </div>
          {isAdminHidden && (
            <p className="rounded-xl border border-[#FF1E42]/30 bg-[#FF1E42]/10 px-3 py-2 text-xs text-rose-200">
              This post was hidden by an administrator. You can edit its text details, but only an
              administrator can restore it to the public feed.
            </p>
          )}
          {accessType === 'premium' && (
            <label className="block max-w-[180px] space-y-1 text-xs text-[#CBD5E1]">
              <span>Price (BDT)</span>
              <input
                type="number"
                min={50}
                value={priceBdt}
                onChange={(e) => setPriceBdt(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 font-mono text-sm text-white"
              />
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-[#1B253A] px-4 text-xs font-medium text-[#CBD5E1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
