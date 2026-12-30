import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Lock,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { adminApi } from '../services/adminApi';
import { ApiRequestError } from '../services/apiClient';
import {
  formatBytes,
  uploadMediaFile,
  validateImageFile,
} from '../services/mediaUpload';
import type { AccessType } from '../types';

export function AdminUploadPage({ onPublished }: { onPublished?: () => void }) {
  const { user } = useAuth();
  const { categories, pushToast, refreshCatalog } = usePlatform();

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadedAsset, setUploadedAsset] = useState<{ id: string; url: string } | null>(null);
  const [imageProgress, setImageProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [description, setDescription] = useState('');
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug ?? 'entertainment');
  const [creatorName, setCreatorName] = useState(user?.fullName ?? 'POM POM GROUP');
  const [accessType, setAccessType] = useState<AccessType>('ad_gated');
  const [priceBdt, setPriceBdt] = useState(299);
  const [publishStatus, setPublishStatus] = useState<'approved' | 'pending'>('approved');
  const [featuredHero, setFeaturedHero] = useState(false);
  const [ageRestricted, setAgeRestricted] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (user?.fullName && (!creatorName || creatorName === 'POM POM GROUP')) {
      setCreatorName(user.fullName);
    }
  }, [user?.fullName, creatorName]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      abortRef.current?.abort();
    };
  }, [imagePreview]);

  const applySelectedImage = (file: File | null) => {
    setErrorMsg(null);
    setSuccessMsg(null);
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
      setErrorMsg(err);
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setImageProgress(0);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    if (file) applySelectedImage(file);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!imageFile && !uploadedAsset) {
      setErrorMsg('Please select an image to upload for this post.');
      return;
    }
    if (!titleEn.trim()) {
      setErrorMsg('Post title is required.');
      return;
    }
    if (!creatorName.trim()) {
      setErrorMsg('Creator name is required.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    submitLockRef.current = true;
    setSubmitting(true);
    let currentAsset = uploadedAsset;

    try {
      if (!currentAsset && imageFile) {
        setStageLabel('Uploading image to storage...');
        const asset = await uploadMediaFile(
          imageFile,
          'thumbnail',
          (pct) => setImageProgress(Math.round(pct * 0.9)),
          controller.signal,
          'admin'
        );
        if (!asset?.id || !asset?.url) {
          throw new Error('Image upload did not return a valid media record. Please retry.');
        }
        currentAsset = { id: asset.id, url: asset.url };
        setUploadedAsset(currentAsset);
        setImageProgress(90);
      }

      if (!currentAsset) {
        throw new Error('Image upload did not complete. Please try again.');
      }

      setStageLabel('Saving post to database & assigning 5 advertisements...');
      setImageProgress(95);
      const created = await adminApi.createVideo({
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        descriptionEn: description.trim(),
        descriptionBn: description.trim(),
        creatorName: creatorName.trim(),
        categorySlug,
        accessType,
        priceBdt: accessType === 'premium' ? Math.max(50, Number(priceBdt) || 299) : undefined,
        featuredHero,
        ageRestricted,
        consentDeclared: true,
        contentType: 'image_post',
        publishStatus,
        thumbnailAssetId: currentAsset.id,
        bannerAssetId: currentAsset.id,
      });

      if (!created?.video?.id) {
        throw new Error('Post record was not confirmed by the database. Please retry.');
      }

      setImageProgress(100);
      await refreshCatalog();
      setSuccessMsg(
        `Post "${created.video.titleEn}" ${
          publishStatus === 'approved' ? 'published live' : 'saved as pending'
        } with 5 automatic advertisement slots.`
      );
      pushToast({
        variant: 'success',
        title: publishStatus === 'approved' ? 'Image post published' : 'Image post saved',
        description: '5 unique sponsor links were assigned automatically.',
      });

      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImageFile(null);
      setImagePreview(null);
      setUploadedAsset(null);
      setImageProgress(0);
      setTitleEn('');
      setTitleBn('');
      setDescription('');
      setFeaturedHero(false);
      onPublished?.();
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'DUPLICATE_POST') {
        await refreshCatalog();
        setSuccessMsg('This post was already saved in the database. Check Manage Posts to view it.');
        pushToast({
          variant: 'success',
          title: 'Post already saved',
          description: 'Duplicate submission prevented safely.',
        });
        onPublished?.();
        return;
      }
      const msg = err instanceof Error ? err.message : 'Failed to publish post.';
      setErrorMsg(
        currentAsset
          ? `Image uploaded, but post save failed (your form and image are preserved — click Retry Publish): ${msg}`
          : msg
      );
      pushToast({ variant: 'error', title: 'Upload failed', description: msg });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
      setStageLabel('');
      abortRef.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF1E42]">
              <ImagePlus className="h-4 w-4" />
              Image-Based Post Publisher
            </p>
            <h1 className="mt-1 text-xl font-bold text-white sm:text-2xl">Create New Post</h1>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Upload a single high-resolution image. It displays like a video-style post card and
              opens on a dedicated viewing page protected by 5 automatic advertisements.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 self-start rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-300 sm:self-center">
            <Lock className="h-3.5 w-3.5" />5 Ads Auto-Assigned
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#D90429]/40 bg-[#D90429]/10 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF1E42]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handlePublish} className="grid grid-cols-1 gap-6 xl:grid-cols-[1.05fr_1fr]">
        {/* Left: Single Image Upload + Preview */}
        <section className="space-y-4 rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">1. Select Image</h2>
            <span className="text-[11px] text-[#94A3B8]">JPG, PNG, or WebP · Max 10 MB</span>
          </div>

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
            <div className="space-y-3">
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
                    aria-label="Remove selected image"
                    className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#060912]/80 text-white backdrop-blur-sm hover:bg-[#D90429]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1B253A] bg-[#060912] px-3.5 py-2.5 text-xs">
                <span className="truncate font-medium text-white">{imageFile.name}</span>
                <span className="shrink-0 font-mono text-[#94A3B8] tabular-nums">
                  {uploadedAsset ? 'Uploaded · Ready to save' : formatBytes(imageFile.size)}
                </span>
              </div>

              {submitting && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#CBD5E1]">
                    <span>{stageLabel || 'Uploading...'}</span>
                    <span className="font-mono tabular-nums">{imageProgress}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#161F33]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] transition-all duration-200"
                      style={{ width: `${imageProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {!submitting && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#24324E] bg-[#0D1324] px-4 text-xs font-semibold text-[#CBD5E1] hover:border-[#FF1E42]/50 hover:text-white"
                >
                  <UploadCloud className="h-4 w-4" />
                  Change Image
                </button>
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex aspect-video cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragOver
                  ? 'border-[#FF1E42] bg-[#D90429]/10'
                  : 'border-[#24324E] bg-[#060912] hover:border-[#FF1E42]/60'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#D90429]/15 text-[#FF1E42]">
                <UploadCloud className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-white">
                Click to select image or drag &amp; drop
              </p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Recommended 16:9 ratio · JPG, PNG, or WebP up to 10 MB
              </p>
            </div>
          )}

          {/* Read-only automatic ad info */}
          <div className="rounded-xl border border-[#1B253A] bg-[#060912] p-3.5 text-xs text-[#94A3B8]">
            <p className="flex items-center gap-1.5 font-semibold text-[#E2E8F0]">
              <Lock className="h-3.5 w-3.5 text-emerald-400" />
              Automatic Advertisement Assignment
            </p>
            <p className="mt-1 leading-relaxed">
              5 unique advertisement links are automatically attached on the server from the locked
              11-URL platform pool. No manual advertisement URL or video URL input is used.
            </p>
          </div>
        </section>

        {/* Right: Post Details */}
        <section className="space-y-4 rounded-2xl border border-[#1B253A] bg-[#0A0F1D] p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-white">2. Post Details</h2>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              Post Title <span className="text-[#FF1E42]">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="Enter post title"
              className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              Post Title (Bengali, optional)
            </label>
            <input
              type="text"
              maxLength={160}
              value={titleBn}
              onChange={(e) => setTitleBn(e.target.value)}
              placeholder="বাংলা শিরোনাম (ঐচ্ছিক)"
              className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Description</label>
            <textarea
              rows={4}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe this image post..."
              className="w-full rounded-xl border border-[#1B253A] bg-[#060912] p-3.5 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Category <span className="text-[#FF1E42]">*</span>
              </label>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Creator Name <span className="text-[#FF1E42]">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
                placeholder="Display creator name"
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Access Type</label>
              <select
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as AccessType)}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              >
                <option value="ad_gated">5-Ad Protected (Recommended)</option>
                <option value="free">Free Access</option>
                <option value="premium">Premium Paid</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Publish Status
              </label>
              <select
                value={publishStatus}
                onChange={(e) => setPublishStatus(e.target.value as 'approved' | 'pending')}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-3 text-sm text-white focus:border-[#FF1E42] focus:outline-none"
              >
                <option value="approved">Publish Immediately</option>
                <option value="pending">Save as Pending Draft</option>
              </select>
            </div>
          </div>

          {accessType === 'premium' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Price (BDT)
              </label>
              <input
                type="number"
                min={50}
                value={priceBdt}
                onChange={(e) => setPriceBdt(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-[#1B253A] bg-[#060912] px-4 text-sm text-white tabular-nums focus:border-[#FF1E42] focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-2 pt-1 text-xs text-[#CBD5E1]">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={featuredHero}
                onChange={(e) => setFeaturedHero(e.target.checked)}
                className="accent-[#D90429]"
              />
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#FF1E42]" />
                Feature in homepage hero spotlight
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={ageRestricted}
                onChange={(e) => setAgeRestricted(e.target.checked)}
                className="accent-[#D90429]"
              />
              <span>Mark as 18+ age-restricted post</span>
            </label>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {stageLabel || 'Publishing...'}
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  {uploadedAsset
                    ? publishStatus === 'approved'
                      ? 'Retry Publish'
                      : 'Retry Save Draft'
                    : 'Publish Post'}
                </>
              )}
            </button>
            {submitting && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="min-h-[46px] rounded-xl border border-[#24324E] bg-[#060912] px-4 text-xs font-semibold text-[#CBD5E1] hover:text-white"
              >
                Cancel
              </button>
            )}
          </div>
        </section>
      </form>
    </div>
  );
}
