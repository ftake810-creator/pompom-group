import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clapperboard,
  Crown,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Lock,
  PlusCircle,
  Tv,
  UploadCloud,
  X,
} from 'lucide-react';
import { PaymentCard } from '../components/PaymentCard';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { API_CONFIG } from '../services/apiConfig';
import { apiRequest } from '../services/apiClient';
import {
  formatBytes,
  uploadMediaFile,
  validateImageFile,
} from '../services/mediaUpload';
import { formatCompactNumber, formatCurrencyBdt } from '../utils/format';
import type { AccessType } from '../types';

type CreatorTab = 'overview' | 'create' | 'upload' | 'posts' | 'plans';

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
  const { videos, channels, categories, plans, createChannel, pushToast, refreshCatalog } =
    usePlatform();

  // Channel creation form state
  const [chName, setChName] = useState('');
  const [chHandle, setChHandle] = useState('');
  const [chDesc, setChDesc] = useState('');
  const [chConsent, setChConsent] = useState(false);

  // Single-image post upload form state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageProgress, setImageProgress] = useState(0);
  const [vTitleEn, setVTitleEn] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vCategory, setVCategory] = useState(categories[0]?.slug ?? 'entertainment');
  const [vCreatorName, setVCreatorName] = useState(user?.fullName ?? '');
  const [vAccess, setVAccess] = useState<AccessType>('ad_gated');
  const [vPrice, setVPrice] = useState(299);
  const [vConsent, setVConsent] = useState(false);
  const [vAgeRestricted, setVAgeRestricted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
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

  const primaryChannel = channels.find((c) => c.ownerId === user?.id) ?? channels[0];
  const creatorPosts = user
    ? videos.filter(
        (v) =>
          v.channelId === primaryChannel?.id ||
          v.creatorName.toLowerCase() === (user.fullName || '').toLowerCase()
      )
    : [];
  const totalViews = creatorPosts.reduce((acc, v) => acc + v.views, 0);
  const totalLikes = creatorPosts.reduce((acc, v) => acc + v.likes, 0);
  const publishedCount = creatorPosts.filter((v) => v.status === 'approved').length;

  const selectTab = (tab: CreatorTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const applySelectedImage = (file: File | null) => {
    setUploadError(null);
    setUploadSuccess(null);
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
    if (!imageFile) {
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
    try {
      const asset = await uploadMediaFile(
        imageFile,
        'thumbnail',
        (pct) => setImageProgress(pct),
        undefined,
        user.role === 'admin' ? 'admin' : 'creator'
      );

      await apiRequest(API_CONFIG.endpoints.videos.create, {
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
          publishStatus: user.role === 'admin' ? 'approved' : 'pending',
          thumbnailAssetId: asset.id,
          bannerAssetId: asset.id,
        },
      });

      await refreshCatalog();
      setUploadSuccess(
        user.role === 'admin'
          ? 'Your image post is now live with 5 automatic advertisement slots.'
          : 'Your image post has been submitted for administrator approval with 5 automatic advertisement slots.'
      );
      pushToast({
        variant: 'success',
        title: user.role === 'admin' ? 'Image post published' : 'Post submitted for review',
        description: '5 unique sponsor links were assigned automatically.',
      });
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImageFile(null);
      setImagePreview(null);
      setImageProgress(0);
      setVTitleEn('');
      setVDesc('');
      setVConsent(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload post.';
      setUploadError(msg);
      pushToast({ variant: 'error', title: 'Upload failed', description: msg });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const tabs: { id: CreatorTab; label: string; icon: typeof Clapperboard }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'upload', label: 'Create Post', icon: ImagePlus },
    { id: 'posts', label: 'My Posts', icon: ImageIcon },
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
                'Sign in with your POM POM GROUP account to create and submit image posts.'}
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
            Submit single-image posts with automatic 5-advertisement protection.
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
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">{publishedCount}</p>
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
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-5">
              <p className="text-xs text-[#94A3B8]">Ads Per Post</p>
              <p className="mt-2 text-2xl font-bold text-[#FF1E42] tabular-nums">5</p>
            </div>
          </div>

          {creatorPosts.length === 0 && (
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-8 text-center">
              <ImagePlus className="mx-auto h-10 w-10 text-[#64748B]" />
              <h2 className="mt-3 text-base font-semibold text-white">No posts yet</h2>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Upload your first image post to start tracking real views from POM POM GROUP.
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
                Upload one image. Posts enter the administrator review queue before going live.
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
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{uploadSuccess}</span>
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
              onChange={(e) => applySelectedImage(e.target.files?.[0] ?? null)}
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
                  <span className="font-mono tabular-nums">{formatBytes(imageFile.size)}</span>
                </div>
                {submitting && (
                  <div className="h-2 overflow-hidden rounded-full bg-[#161F33]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] transition-all"
                      style={{ width: `${imageProgress}%` }}
                    />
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
                {categories.map((c) => (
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
            {vAccess === 'premium' && (
              <div>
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
          </div>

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
                I declare full ownership rights and verified consent for this image. Submissions
                enter the administrator review queue before publishing.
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
                Uploading ({imageProgress}%)...
              </>
            ) : (
              'Publish Post for Approval'
            )}
          </button>
        </form>
      )}

      {activeTab === 'posts' && (
        <div className="overflow-x-auto rounded-2xl border border-[#1B253A] bg-[#0A0F1D]">
          {creatorPosts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#94A3B8]">
              No published posts linked to your creator profile yet.
            </div>
          ) : (
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-[#1B253A] text-xs text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Access</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Views</th>
                  <th className="px-4 py-3 text-right font-medium">Likes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151D30]">
                {creatorPosts.map((v) => (
                  <tr key={v.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-medium text-white">{v.titleEn}</td>
                    <td className="px-4 py-3 text-xs text-[#CBD5E1]">
                      {v.accessType === 'premium'
                        ? `Premium (${formatCurrencyBdt(v.priceBdt ?? 0, lang)})`
                        : v.accessType === 'ad_gated'
                          ? '5-Ad Protected'
                          : 'Free'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={
                          v.status === 'approved'
                            ? 'text-emerald-400'
                            : v.status === 'pending'
                              ? 'text-amber-400'
                              : 'text-[#FF1E42]'
                        }
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                      {formatCompactNumber(v.views, lang)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                      {formatCompactNumber(v.likes, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    </div>
  );
}
