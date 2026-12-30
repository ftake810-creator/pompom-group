import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  ImagePlus,
  Loader2,
  Lock,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { adminApi } from '../services/adminApi';
import {
  formatBytes,
  uploadMediaFile,
  validateImageFile,
  validateVideoFile,
} from '../services/mediaUpload';
import type { AccessType } from '../types';

interface PartDraft {
  partNumber: number;
  title: string;
  file: File | null;
  progress: number;
  status: 'empty' | 'ready' | 'uploading' | 'uploaded' | 'error';
  error?: string;
  assetId?: string;
  durationSec?: number;
}

function makeParts(count: number, existing: PartDraft[] = []): PartDraft[] {
  return Array.from({ length: count }, (_, idx) => {
    const prev = existing[idx];
    if (prev) return { ...prev, partNumber: idx + 1 };
    return {
      partNumber: idx + 1,
      title: `Part ${idx + 1}`,
      file: null,
      progress: 0,
      status: 'empty',
    };
  });
}

export function AdminUploadPage({ onPublished }: { onPublished?: () => void }) {
  const { categories, pushToast } = usePlatform();

  // A. Thumbnail & optional banner
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreview, setThumbPreview] = useState<string | null>(null);
  const [thumbProgress, setThumbProgress] = useState(0);

  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [bannerProgress, setBannerProgress] = useState(0);

  // B. Video info
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug ?? 'entertainment');
  const [accessType, setAccessType] = useState<AccessType>('ad_gated');
  const [priceBdt, setPriceBdt] = useState(299);
  const [publishStatus, setPublishStatus] = useState<'approved' | 'pending'>('approved');
  const [featuredHero, setFeaturedHero] = useState(false);

  // C & D. Parts (1 to 10)
  const [partsCount, setPartsCount] = useState(1);
  const [parts, setParts] = useState<PartDraft[]>(() => makeParts(1));

  // Upload lifecycle
  const [submitting, setSubmitting] = useState(false);
  const [stageText, setStageText] = useState('');
  const [overallProgress, setOverallProgress] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    videoId: string;
    title: string;
    partsCount: number;
    adsCount: number;
    status: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (thumbPreview) URL.revokeObjectURL(thumbPreview);
    };
  }, [thumbPreview]);

  useEffect(() => {
    return () => {
      if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    };
  }, [bannerPreview]);

  const handlePartsCountChange = (next: number) => {
    const clamped = Math.max(1, Math.min(10, next));
    setPartsCount(clamped);
    setParts((prev) => makeParts(clamped, prev));
  };

  const handleSelectThumbnail = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    if (thumbPreview) URL.revokeObjectURL(thumbPreview);
    setThumbFile(file);
    setThumbPreview(URL.createObjectURL(file));
    setThumbProgress(0);
  };

  const handleSelectBanner = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    setBannerFile(file);
    setBannerPreview(URL.createObjectURL(file));
    setBannerProgress(0);
  };

  const handleSelectPartFile = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateVideoFile(file);
    if (err) {
      setParts((prev) =>
        prev.map((p, i) => (i === index ? { ...p, status: 'error', error: err } : p))
      );
      return;
    }
    setFormError(null);
    setParts((prev) =>
      prev.map((p, i) =>
        i === index
          ? { ...p, file, progress: 0, status: 'ready', error: undefined, assetId: undefined }
          : p
      )
    );
  };

  const handleRemovePartFile = (index: number) => {
    setParts((prev) =>
      prev.map((p, i) =>
        i === index
          ? { ...p, file: null, progress: 0, status: 'empty', error: undefined, assetId: undefined }
          : p
      )
    );
  };

  const updatePartState = (index: number, patch: Partial<PartDraft>) => {
    setParts((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setSubmitting(false);
    setStageText('');
  };

  const resetForm = () => {
    setTitleEn('');
    setTitleBn('');
    setDescriptionEn('');
    if (thumbPreview) URL.revokeObjectURL(thumbPreview);
    if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    setThumbFile(null);
    setThumbPreview(null);
    setThumbProgress(0);
    setBannerFile(null);
    setBannerPreview(null);
    setBannerProgress(0);
    setPartsCount(1);
    setParts(makeParts(1));
    setOverallProgress(0);
    setStageText('');
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessInfo(null);

    if (!titleEn.trim()) {
      setFormError('Please enter a video title.');
      return;
    }
    if (!thumbFile) {
      setFormError('Please select a thumbnail image (16:9 recommended) from your device.');
      return;
    }
    const missingPart = parts.find((p) => !p.file && !p.assetId);
    if (missingPart) {
      setFormError(`Please select a video file for Part ${missingPart.partNumber}.`);
      return;
    }

    const totalBytes =
      (thumbFile?.size ?? 0) +
      (bannerFile?.size ?? 0) +
      parts.reduce((sum, p) => sum + (p.file?.size ?? 0), 0);
    let completedBytesBeforeCurrent = 0;

    const controller = new AbortController();
    abortRef.current = controller;
    setSubmitting(true);
    setOverallProgress(0);

    try {
      // 1. Upload Thumbnail
      setStageText('Uploading thumbnail image...');
      const thumbAsset = await uploadMediaFile(
        thumbFile,
        'thumbnail',
        (pct, uploaded) => {
          setThumbProgress(pct);
          if (totalBytes > 0) {
            setOverallProgress(
              Math.min(96, Math.round(((completedBytesBeforeCurrent + uploaded) / totalBytes) * 100))
            );
          }
        },
        controller.signal
      );
      completedBytesBeforeCurrent += thumbFile.size;

      // 2. Upload Optional Banner
      let bannerAssetId: string | undefined;
      if (bannerFile) {
        setStageText('Uploading banner image...');
        const bannerAsset = await uploadMediaFile(
          bannerFile,
          'banner',
          (pct, uploaded) => {
            setBannerProgress(pct);
            if (totalBytes > 0) {
              setOverallProgress(
                Math.min(96, Math.round(((completedBytesBeforeCurrent + uploaded) / totalBytes) * 100))
              );
            }
          },
          controller.signal
        );
        bannerAssetId = bannerAsset.id;
        completedBytesBeforeCurrent += bannerFile.size;
      }

      // 3. Upload Video Parts (1 to 10)
      const uploadedParts: Array<{ partNumber: number; title: string; mediaAssetId: string }> = [];
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part.assetId) {
          uploadedParts.push({
            partNumber: i + 1,
            title: part.title.trim() || `Part ${i + 1}`,
            mediaAssetId: part.assetId,
          });
          continue;
        }
        if (!part.file) continue;
        setStageText(`Uploading Part ${i + 1} of ${parts.length}...`);
        updatePartState(i, { status: 'uploading', progress: 0, error: undefined });
        const asset = await uploadMediaFile(
          part.file,
          'video',
          (pct, uploaded) => {
            updatePartState(i, { progress: pct });
            if (totalBytes > 0) {
              setOverallProgress(
                Math.min(96, Math.round(((completedBytesBeforeCurrent + uploaded) / totalBytes) * 100))
              );
            }
          },
          controller.signal
        );
        completedBytesBeforeCurrent += part.file.size;
        updatePartState(i, { status: 'uploaded', progress: 100, assetId: asset.id });
        uploadedParts.push({
          partNumber: i + 1,
          title: part.title.trim() || `Part ${i + 1}`,
          mediaAssetId: asset.id,
        });
      }

      // 4. Save Video Record in D1 (backend automatically assigns 5 unique random ads)
      setStageText('Saving video to database & assigning 5 protected ads...');
      const res = await adminApi.createVideo({
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        descriptionEn: descriptionEn.trim(),
        descriptionBn: descriptionEn.trim(),
        categorySlug,
        accessType,
        priceBdt: accessType === 'premium' ? Math.max(0, priceBdt) : undefined,
        featuredHero,
        consentDeclared: true,
        publishStatus,
        thumbnailAssetId: thumbAsset.id,
        bannerAssetId,
        parts: uploadedParts,
      });

      setOverallProgress(100);
      setSuccessInfo({
        videoId: res.video.id,
        title: res.video.titleEn,
        partsCount: uploadedParts.length,
        adsCount: res.video.assignedAdsCount ?? 5,
        status: res.video.status,
      });
      pushToast({
        variant: 'success',
        title: 'Video uploaded & saved!',
        description: `${uploadedParts.length} part(s) stored · 5 unique protected ads assigned automatically.`,
      });
      resetForm();
      onPublished?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed. Please try again.';
      setFormError(msg);
      pushToast({ variant: 'error', title: 'Upload failed', description: msg });
    } finally {
      setSubmitting(false);
      setStageText('');
      abortRef.current = null;
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-4xl space-y-5 sm:space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Upload New Video</h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Upload thumbnail and 1–10 video parts directly from your phone or computer. No external URLs needed.
            </p>
          </div>
          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-300">
            <Lock className="h-3.5 w-3.5" />
            <span>5 Ads Auto-Assigned on Backend</span>
          </div>
        </div>
      </div>

      {successInfo && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">“{successInfo.title}” uploaded successfully!</p>
            <p className="mt-0.5 text-xs text-emerald-200/90">
              {successInfo.partsCount} video part(s) saved · Status: {successInfo.status} ·{' '}
              {successInfo.adsCount} unique protected ads automatically assigned.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessInfo(null)}
            className="rounded-lg p-1 text-emerald-200 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {formError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FF1E42]/40 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" />
          <span>{formError}</span>
        </div>
      )}

      {/* A. Thumbnail Upload */}
      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">A. Thumbnail Upload *</h3>
            <p className="text-xs text-[#94A3B8]">Recommended aspect ratio: 16:9 · JPG, PNG, or WebP (max 10 MB)</p>
          </div>
          {thumbFile && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                if (thumbPreview) URL.revokeObjectURL(thumbPreview);
                setThumbFile(null);
                setThumbPreview(null);
                setThumbProgress(0);
              }}
              className="rounded-lg bg-white/5 px-2.5 py-1 text-xs text-[#CBD5E1] hover:bg-white/10"
            >
              Remove
            </button>
          )}
        </div>

        <label className="group block cursor-pointer">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleSelectThumbnail}
            disabled={submitting}
            className="hidden"
          />
          {thumbPreview ? (
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#060912]">
              <div className="relative aspect-video w-full overflow-hidden">
                <img
                  src={thumbPreview}
                  alt="Thumbnail preview"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/90 to-transparent px-4 py-3 text-xs text-white">
                  <span className="truncate font-medium">{thumbFile?.name}</span>
                  <span className="shrink-0 font-mono text-[#CBD5E1] tabular-nums">
                    {thumbFile ? formatBytes(thumbFile.size) : ''}
                  </span>
                </div>
              </div>
              {submitting && thumbProgress > 0 && thumbProgress < 100 && (
                <div className="h-1.5 w-full bg-[#060912]">
                  <div
                    className="h-full bg-[#FF1E42] transition-[width]"
                    style={{ width: `${thumbProgress}%` }}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="flex aspect-[16/7] min-h-[160px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-[#070B16] p-6 text-center transition-colors group-hover:border-[#FF1E42]/60 group-hover:bg-[#0B1020]">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF1E42]/15 text-[#FF3B5C]">
                <ImagePlus className="h-6 w-6" />
              </span>
              <p className="mt-3 text-sm font-semibold text-white">
                Tap to Select Thumbnail Image
              </p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Pick from phone gallery or computer (16:9 recommended)
              </p>
            </div>
          )}
        </label>
      </section>

      {/* B. Video Information */}
      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-6">
        <h3 className="text-sm font-semibold text-white">B. Video Information</h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-xs text-[#CBD5E1]">
            <span>Video Title (English) *</span>
            <input
              type="text"
              required
              disabled={submitting}
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="Enter video title..."
              className="h-11 w-full rounded-xl border border-white/10 bg-[#070B16] px-3.5 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42]/70 focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5 text-xs text-[#CBD5E1]">
            <span>Video Title (Bengali, optional)</span>
            <input
              type="text"
              disabled={submitting}
              value={titleBn}
              onChange={(e) => setTitleBn(e.target.value)}
              placeholder="ভিডিওর শিরোনাম লিখুন..."
              className="h-11 w-full rounded-xl border border-white/10 bg-[#070B16] px-3.5 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42]/70 focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs text-[#CBD5E1]">
          <span>Video Description</span>
          <textarea
            rows={3}
            disabled={submitting}
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            placeholder="Write a concise description for viewers..."
            className="w-full rounded-xl border border-white/10 bg-[#070B16] p-3.5 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42]/70 focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5 text-xs text-[#CBD5E1]">
            <span>Category</span>
            <select
              disabled={submitting}
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="h-11 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white focus:border-[#FF1E42]/70 focus:outline-none"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.nameEn}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 text-xs text-[#CBD5E1]">
            <span>Access Type</span>
            <select
              disabled={submitting}
              value={accessType}
              onChange={(e) => setAccessType(e.target.value as AccessType)}
              className="h-11 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white focus:border-[#FF1E42]/70 focus:outline-none"
            >
              <option value="ad_gated">Ad Protected (5 Auto Ads)</option>
              <option value="free">Free</option>
              <option value="premium">Premium Paid</option>
            </select>
          </label>

          <label className="block space-y-1.5 text-xs text-[#CBD5E1]">
            <span>Publish Action</span>
            <select
              disabled={submitting}
              value={publishStatus}
              onChange={(e) => setPublishStatus(e.target.value as 'approved' | 'pending')}
              className="h-11 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white focus:border-[#FF1E42]/70 focus:outline-none"
            >
              <option value="approved">Publish Immediately</option>
              <option value="pending">Save as Pending Review</option>
            </select>
          </label>
        </div>

        {accessType === 'premium' && (
          <label className="block max-w-[200px] space-y-1.5 text-xs text-[#CBD5E1]">
            <span>Price (BDT)</span>
            <input
              type="number"
              min={0}
              disabled={submitting}
              value={priceBdt}
              onChange={(e) => setPriceBdt(Number(e.target.value))}
              className="h-11 w-full rounded-xl border border-white/10 bg-[#070B16] px-3.5 font-mono text-sm text-white tabular-nums"
            />
          </label>
        )}

        {/* Optional Banner Upload */}
        <div className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-[#070B16] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {bannerPreview ? (
              <img
                src={bannerPreview}
                alt="Banner preview"
                className="h-12 w-20 shrink-0 rounded-lg border border-white/10 object-cover"
              />
            ) : (
              <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/15 text-[#64748B]">
                <ImagePlus className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {bannerFile ? bannerFile.name : 'Optional Banner Image'}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                {bannerFile
                  ? `${formatBytes(bannerFile.size)}${bannerProgress > 0 && bannerProgress < 100 ? ` · ${bannerProgress}%` : ''}`
                  : 'Used if featured on homepage hero carousel'}
              </p>
            </div>
          </div>
          <label className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-xs font-medium text-white hover:bg-white/10">
            <UploadCloud className="h-3.5 w-3.5" />
            {bannerFile ? 'Replace Banner' : 'Choose Banner'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleSelectBanner}
              disabled={submitting}
              className="hidden"
            />
          </label>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#070B16] px-4 py-3 text-xs text-white">
          <span>Feature on Homepage Hero Banner</span>
          <input
            type="checkbox"
            disabled={submitting}
            checked={featuredHero}
            onChange={(e) => setFeaturedHero(e.target.checked)}
            className="h-4 w-4 accent-[#FF1E42]"
          />
        </label>
      </section>

      {/* C & D. Video Parts Selector (1 to 10) + Real Device File Upload */}
      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">C. Video Files & Parts (1 to 10)</h3>
            <p className="text-xs text-[#94A3B8]">
              Select how many parts to upload. Supported: MP4, WebM, MOV, MKV, 3GP.
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {Array.from({ length: 10 }, (_, idx) => idx + 1).map((num) => (
              <button
                key={num}
                type="button"
                disabled={submitting}
                onClick={() => handlePartsCountChange(num)}
                className={`h-9 w-9 shrink-0 rounded-xl font-mono text-xs font-bold transition-colors tabular-nums ${
                  partsCount === num
                    ? 'bg-gradient-to-br from-[#D90429] to-[#FF1E42] text-white shadow-[0_6px_16px_-6px_rgba(255,30,66,0.7)]'
                    : 'border border-white/10 bg-[#070B16] text-[#94A3B8] hover:border-white/25 hover:text-white'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {parts.map((part, idx) => (
            <div
              key={part.partNumber}
              className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#070B16] p-4"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF1E42]/15 font-mono text-xs font-bold text-[#FF3B5C] tabular-nums">
                    {part.partNumber}
                  </span>
                  <input
                    type="text"
                    disabled={submitting}
                    value={part.title}
                    onChange={(e) => updatePartState(idx, { title: e.target.value })}
                    placeholder={`Part ${part.partNumber} title`}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0D1324] px-3 text-xs text-white focus:border-[#FF1E42]/60 focus:outline-none"
                  />
                </div>
                <span className="shrink-0 text-[11px] font-medium capitalize">
                  {part.status === 'uploaded' && <span className="text-emerald-400">Uploaded 100%</span>}
                  {part.status === 'uploading' && <span className="text-amber-300">Uploading {part.progress}%</span>}
                  {part.status === 'ready' && <span className="text-sky-300">Ready to upload</span>}
                  {part.status === 'error' && <span className="text-[#FF3B5C]">Error</span>}
                  {part.status === 'empty' && <span className="text-[#64748B]">No file selected</span>}
                </span>
              </div>

              {part.file ? (
                <div className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-[#0D1324] p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Film className="h-4 w-4 shrink-0 text-[#FF3B5C]" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">{part.file.name}</p>
                      <p className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                        {formatBytes(part.file.size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <label className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/10">
                      Change
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/3gpp,video/*"
                        onChange={(e) => handleSelectPartFile(idx, e)}
                        disabled={submitting}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleRemovePartFile(idx)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF1E42]/15 text-[#FF3B5C] hover:bg-[#FF1E42]/25 disabled:opacity-40"
                      aria-label={`Remove Part ${part.partNumber}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-[#0D1324]/70 px-4 py-3 text-xs font-semibold text-white transition-colors hover:border-[#FF1E42]/60 hover:bg-[#0D1324]">
                  <UploadCloud className="h-4 w-4 text-[#FF3B5C]" />
                  <span>Select Video File for Part {part.partNumber}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/3gpp,video/*"
                    onChange={(e) => handleSelectPartFile(idx, e)}
                    disabled={submitting}
                    className="hidden"
                  />
                </label>
              )}

              {(part.status === 'uploading' || part.status === 'uploaded') && (
                <div className="space-y-1">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#060912]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-150 ${
                        part.status === 'uploaded'
                          ? 'bg-emerald-500'
                          : 'bg-gradient-to-r from-[#D90429] to-[#FF3B5C]'
                      }`}
                      style={{ width: `${part.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {part.error && <p className="text-xs text-[#FF3B5C]">{part.error}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Overall Upload Progress & Publish CTA */}
      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-6">
        {submitting && (
          <div className="space-y-2 rounded-xl bg-[#070B16] p-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 font-medium text-white">
                <Loader2 className="h-4 w-4 animate-spin text-[#FF3B5C]" />
                {stageText || 'Uploading...'}
              </span>
              <span className="font-mono font-bold text-[#FF3B5C] tabular-nums">
                {overallProgress}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0D1324]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF3B5C] transition-[width] duration-150"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#94A3B8]">
            5 unique advertisement links from the protected 11-URL pool are automatically assigned on publish.
          </p>
          <div className="flex flex-wrap gap-2">
            {submitting ? (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 px-5 text-xs font-semibold text-white hover:bg-white/10"
              >
                Cancel Upload
              </button>
            ) : (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 px-4 text-xs font-medium text-[#CBD5E1] hover:bg-white/5"
              >
                Reset Form
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(255,30,66,0.65)] transition hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  {publishStatus === 'approved' ? 'Upload & Publish Video' : 'Upload & Save Pending'}
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </form>
  );
}
