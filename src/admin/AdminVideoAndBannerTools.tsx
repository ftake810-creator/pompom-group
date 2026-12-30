import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Film,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useLanguage } from '../context/LanguageContext';
import {
  adminApi,
  type AdminBannerRow,
  type AdminMediaAsset,
  type AdminVideoRow,
} from '../services/adminApi';
import { formatBytes, uploadMediaFile, validateImageFile } from '../services/mediaUpload';
import { formatCompactNumber, formatCurrencyBdt } from '../utils/format';
import { isSafeImageSrc } from '../utils/media';
import type { AccessType, ContentStatus } from '../types';

/**
 * File-upload-only image picker (NO manual image URL input).
 * Uploads directly to Cloudflare storage via chunked upload with progress.
 */
export function DeviceImageUploader({
  label,
  assetType,
  previewUrl,
  aspectClass = 'aspect-video',
  recommendedText = 'Recommended: 16:9 · JPG, PNG, WebP (max 10 MB)',
  onUploaded,
}: {
  label: string;
  assetType: 'thumbnail' | 'banner' | 'logo';
  previewUrl?: string;
  aspectClass?: string;
  recommendedText?: string;
  onUploaded: (asset: { id: string; url: string; fileName: string }) => void;
}) {
  const { pushToast } = usePlatform();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [failedFile, setFailedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const performUpload = async (file: File) => {
    setUploading(true);
    setProgress(0);
    setUploadError(null);

    try {
      const asset = await uploadMediaFile(file, assetType, (pct) => setProgress(pct));
      setFailedFile(null);
      setUploadError(null);
      onUploaded({ id: asset.id, url: asset.url, fileName: asset.fileName });
      pushToast({ variant: 'success', title: `${label} uploaded` });
    } catch (uploadErr) {
      const msg = uploadErr instanceof Error ? uploadErr.message : 'Image upload failed.';
      setFailedFile(file);
      setUploadError(msg);
      pushToast({
        variant: 'error',
        title: msg,
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      setUploadError(err);
      pushToast({ variant: 'error', title: err });
      return;
    }

    if (localPreview) URL.revokeObjectURL(localPreview);
    const objUrl = URL.createObjectURL(file);
    setLocalPreview(objUrl);
    await performUpload(file);
  };

  const shownUrl = localPreview || (isSafeImageSrc(previewUrl) ? previewUrl : undefined);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#CBD5E1]">{label}</span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/10">
          {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
          <span>{uploading ? `${progress}%` : shownUrl ? 'Replace' : 'Upload File'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFile}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>
      <div className={`relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#060912] ${aspectClass}`}>
        {shownUrl ? (
          <img src={shownUrl} alt={label} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full min-h-[96px] flex-col items-center justify-center p-4 text-center text-[#64748B]">
            <ImagePlus className="h-5 w-5" />
            <span className="mt-1.5 text-[11px]">{recommendedText}</span>
          </div>
        )}
        {uploading && (
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/70">
            <div className="h-full bg-[#FF1E42]" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
      {uploadError && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#D90429]/40 bg-[#D90429]/10 px-2.5 py-1.5 text-[11px] text-rose-200">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FF1E42]" />
            <span className="truncate">{uploadError}</span>
          </span>
          {failedFile && !uploading && (
            <button
              type="button"
              onClick={() => void performUpload(failedFile)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#FF1E42]/40 bg-[#FF1E42]/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#FF1E42]/30"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function AdminManageVideosPage({
  onUploadClick,
  initialFilter = 'all',
}: {
  onUploadClick: () => void;
  initialFilter?: 'all' | 'approved' | 'pending' | 'rejected';
}) {
  const { categories, pushToast, requestConfirm, refreshCatalog } = usePlatform();
  const { lang } = useLanguage();
  const [videos, setVideos] = useState<AdminVideoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>(initialFilter);
  const [editing, setEditing] = useState<AdminVideoRow | null>(null);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getVideos();
      setVideos(res.videos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load posts from database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videos.filter((v) => {
      if (filter !== 'all' && v.status !== filter) return false;
      if (!q) return true;
      return (
        v.titleEn.toLowerCase().includes(q) ||
        v.titleBn.toLowerCase().includes(q) ||
        v.creatorName.toLowerCase().includes(q) ||
        v.categorySlug.toLowerCase().includes(q)
      );
    });
  }, [videos, search, filter]);

  const handleStatusChange = async (v: AdminVideoRow, next: ContentStatus) => {
    try {
      await adminApi.updateVideo(v.id, { status: next });
      setVideos((prev) => prev.map((item) => (item.id === v.id ? { ...item, status: next } : item)));
      void refreshCatalog();
      pushToast({
        variant: 'success',
        title:
          next === 'approved'
            ? 'Post published'
            : next === 'rejected'
              ? 'Post hidden'
              : 'Post moved to draft',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : 'Failed to update post status.',
      });
    }
  };

  const handleDelete = (v: AdminVideoRow) => {
    requestConfirm({
      title: 'Delete Post',
      description: `Permanently delete "${v.titleEn}" from the database?`,
      destructive: true,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminApi.deleteVideo(v.id);
          setVideos((prev) => prev.filter((item) => item.id !== v.id));
          void refreshCatalog();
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

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts..."
            className="h-10 w-full rounded-xl border border-white/10 bg-[#0D1324] pl-9 pr-3 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42]/70 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1324] px-3 text-xs font-medium text-white hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-4 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Create New Post
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0D1324] p-1 w-fit max-w-full overflow-x-auto">
        {([
          { id: 'all', label: `All (${videos.length})` },
          { id: 'approved', label: `Published (${videos.filter((v) => v.status === 'approved').length})` },
          { id: 'pending', label: `Draft (${videos.filter((v) => v.status === 'pending').length})` },
          { id: 'rejected', label: `Hidden (${videos.filter((v) => v.status === 'rejected' || v.status === 'removed').length})` },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
              filter === tab.id
                ? 'bg-[#FF1E42] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" />
          <span>{error}</span>
        </div>
      )}

      {loading && videos.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-white/[0.06] bg-[#0D1324]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-10 text-center">
          <Film className="mx-auto h-8 w-8 text-[#64748B]" />
          <p className="mt-3 text-sm font-medium text-white">
            {filter === 'pending' ? 'No pending posts awaiting review' : 'No posts found'}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {filter === 'pending'
              ? 'Creator submissions will appear here for approval or rejection.'
              : 'Create your first image post with persistent storage and automatic 5-ad assignment.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((v) => (
              <div
                key={v.id}
                className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4"
              >
                <div className="flex gap-3">
                  <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-[#060912]">
                    {isSafeImageSrc(v.thumbnailUrl) ? (
                      <img src={v.thumbnailUrl} alt={v.titleEn} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#64748B]">
                        <Film className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold text-white">{v.titleEn}</p>
                    <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                      {v.creatorName} · {v.partsCount || 0} part(s)
                    </p>
                    <p className="mt-1 text-[11px] font-medium tabular-nums">
                      <span
                        className={
                          v.status === 'approved'
                            ? 'text-emerald-400'
                            : v.status === 'pending'
                              ? 'text-amber-300'
                              : 'text-[#FF3B5C]'
                        }
                      >
                        {v.status === 'approved'
                          ? 'Published'
                          : v.status === 'pending'
                            ? 'Draft'
                            : 'Hidden'}
                      </span>
                      <span className="text-[#64748B]"> · {formatCompactNumber(v.views, lang)} views · {v.assignedAdsCount} auto ads</span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(v)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-white/[0.08] px-3 text-xs font-medium text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleStatusChange(v, v.status === 'approved' ? 'rejected' : 'approved')
                    }
                    className={`min-h-[38px] flex-1 rounded-xl px-3 text-xs font-semibold ${
                      v.status === 'approved'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    {v.status === 'approved'
                      ? 'Hide'
                      : v.status === 'pending'
                        ? 'Publish'
                        : 'Restore'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(v)}
                    className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-[#FF1E42]/15 text-[#FF3B5C]"
                    aria-label="Delete video"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#0D1324] md:block">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-white/[0.07] text-xs text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 font-medium">Post</th>
                  <th className="px-4 py-3 font-medium">Type / Ads</th>
                  <th className="px-4 py-3 font-medium">Access</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Views</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.map((v) => (
                  <tr key={v.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-20 shrink-0 overflow-hidden rounded-lg bg-[#060912]">
                          {isSafeImageSrc(v.thumbnailUrl) ? (
                            <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#64748B]">
                              <Film className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[240px] truncate font-medium text-white">{v.titleEn}</p>
                          <p className="text-xs text-[#94A3B8]">
                            {v.creatorName} · {v.categorySlug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#CBD5E1] tabular-nums">
                      <span>{v.partsCount || 0} part(s)</span>
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-400">
                        <Lock className="h-3 w-3" />
                        {v.assignedAdsCount} locked ads
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#CBD5E1]">
                      {v.accessType === 'premium'
                        ? formatCurrencyBdt(v.priceBdt ?? 299, lang)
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
                              ? 'text-amber-300'
                              : 'text-[#FF3B5C]'
                        }
                      >
                        {v.status === 'approved'
                          ? 'Published'
                          : v.status === 'pending'
                            ? 'Draft'
                            : 'Hidden'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-white tabular-nums">
                      {formatCompactNumber(v.views, lang)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditing(v)}
                        className="rounded-lg bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleStatusChange(v, v.status === 'approved' ? 'rejected' : 'approved')
                        }
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                          v.status === 'approved'
                            ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                            : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                        }`}
                      >
                        {v.status === 'approved'
                          ? 'Hide'
                          : v.status === 'pending'
                            ? 'Publish'
                            : 'Restore'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(v)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#FF3B5C] hover:bg-[#FF1E42]/20"
                        aria-label="Delete video"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {editing && (
        <EditVideoModal
          video={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

function EditVideoModal({
  video,
  categories,
  onClose,
  onSaved,
}: {
  video: AdminVideoRow;
  categories: { id: string; slug: string; nameEn: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { pushToast, refreshCatalog } = usePlatform();
  const [titleEn, setTitleEn] = useState(video.titleEn);
  const [titleBn, setTitleBn] = useState(video.titleBn);
  const [creatorName, setCreatorName] = useState(video.creatorName);
  const [descriptionEn, setDescriptionEn] = useState(video.descriptionEn);
  const [categorySlug, setCategorySlug] = useState(video.categorySlug);
  const [accessType, setAccessType] = useState<AccessType>(video.accessType);
  const [priceBdt, setPriceBdt] = useState(video.priceBdt ?? 299);
  const [status, setStatus] = useState<ContentStatus>(video.status);
  const [featuredHero, setFeaturedHero] = useState(video.featuredHero);
  const [thumbnailAssetId, setThumbnailAssetId] = useState<string | undefined>(video.thumbnailAssetId);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | undefined>(video.thumbnailUrl);
  const [bannerAssetId, setBannerAssetId] = useState<string | undefined>(video.bannerAssetId);
  const [bannerUrl, setBannerUrl] = useState<string | undefined>(video.bannerUrl);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) return;
    setSaving(true);
    try {
      await adminApi.updateVideo(video.id, {
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        creatorName: creatorName.trim() || undefined,
        descriptionEn: descriptionEn.trim(),
        descriptionBn: descriptionEn.trim(),
        categorySlug,
        accessType,
        priceBdt: accessType === 'premium' ? Math.max(0, priceBdt) : undefined,
        status,
        featuredHero,
        thumbnailAssetId,
        bannerAssetId,
      });
      void refreshCatalog();
      pushToast({ variant: 'success', title: 'Post changes saved' });
      onSaved();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : 'Failed to save post changes.',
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
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1324] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <h3 className="text-base font-bold text-white">Edit Post Details</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-[#CBD5E1] hover:bg-white/10"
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
                className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
              />
            </label>
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Creator Name</span>
              <input
                type="text"
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs text-[#CBD5E1]">
            <span>Title (Bengali, optional)</span>
            <input
              type="text"
              value={titleBn}
              onChange={(e) => setTitleBn(e.target.value)}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
            />
          </label>
          <label className="block space-y-1 text-xs text-[#CBD5E1]">
            <span>Description</span>
            <textarea
              rows={3}
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#070B16] p-3 text-sm text-white"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Category</span>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-xs text-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>{c.nameEn}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Access Type</span>
              <select
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as AccessType)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-xs text-white"
              >
                <option value="ad_gated">5-Ad Protected</option>
                <option value="free">Free</option>
                <option value="premium">Premium Paid</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-[#CBD5E1]">
              <span>Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ContentStatus)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-xs text-white"
              >
                <option value="approved">Published</option>
                <option value="pending">Draft</option>
                <option value="rejected">Hidden</option>
              </select>
            </label>
          </div>
          {accessType === 'premium' && (
            <label className="block max-w-[180px] space-y-1 text-xs text-[#CBD5E1]">
              <span>Price (BDT)</span>
              <input
                type="number"
                min={0}
                value={priceBdt}
                onChange={(e) => setPriceBdt(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 font-mono text-sm text-white"
              />
            </label>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DeviceImageUploader
              label="Thumbnail Image"
              assetType="thumbnail"
              previewUrl={thumbnailUrl}
              onUploaded={(asset) => {
                setThumbnailAssetId(asset.id);
                setThumbnailUrl(asset.url);
              }}
            />
            <DeviceImageUploader
              label="Banner Image"
              assetType="banner"
              previewUrl={bannerUrl}
              onUploaded={(asset) => {
                setBannerAssetId(asset.id);
                setBannerUrl(asset.url);
              }}
            />
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              Automatically assigned advertisement links ({video.assignedAdsCount}) are locked and cannot be edited.
            </span>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#070B16] px-4 py-3 text-xs text-white">
            <span>Feature on Homepage Hero Carousel</span>
            <input
              type="checkbox"
              checked={featuredHero}
              onChange={(e) => setFeaturedHero(e.target.checked)}
              className="h-4 w-4 accent-[#FF1E42]"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-white/10 px-4 text-xs font-medium text-[#CBD5E1]"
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

export function AdminBannersPage() {
  const { pushToast, requestConfirm, refreshCatalog } = usePlatform();
  const [banners, setBanners] = useState<AdminBannerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [subtitleEn, setSubtitleEn] = useState('');
  const [linkTo, setLinkTo] = useState('/browse');
  const [imageAssetId, setImageAssetId] = useState<string | undefined>();
  const [imageUrl, setImageUrl] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getBanners();
      setBanners(res.banners);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load banners.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setTitleEn('');
    setTitleBn('');
    setSubtitleEn('');
    setLinkTo('/browse');
    setImageAssetId(undefined);
    setImageUrl(undefined);
    setSaveError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) return;
    setSaveError(null);
    if (!imageAssetId && !imageUrl) {
      const msg = 'Please upload a banner image from your device.';
      setSaveError(msg);
      pushToast({ variant: 'error', title: msg });
      return;
    }
    setSaving(true);
    try {
      const saveRes = await adminApi.saveBanner({
        id: editingId ?? undefined,
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        subtitleEn: subtitleEn.trim(),
        subtitleBn: subtitleEn.trim(),
        imageAssetId,
        imageUrl,
        linkTo: linkTo.trim() || '/browse',
        active: true,
        order: editingId ? banners.find((b) => b.id === editingId)?.order ?? 1 : banners.length + 1,
      });
      if (!saveRes?.ok || !saveRes?.id) {
        throw new Error('Banner was not confirmed saved by the database. Please retry.');
      }
      pushToast({ variant: 'success', title: editingId ? 'Banner updated' : 'Banner published' });
      resetForm();
      void refreshCatalog();
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save banner.';
      setSaveError(`${msg} Your banner details and uploaded image are preserved — please retry.`);
      pushToast({ variant: 'error', title: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (b: AdminBannerRow) => {
    try {
      await adminApi.saveBanner({ ...b, active: !b.active });
      setBanners((prev) => prev.map((x) => (x.id === b.id ? { ...x, active: !x.active } : x)));
      void refreshCatalog();
    } catch (err) {
      pushToast({ variant: 'error', title: err instanceof Error ? err.message : 'Failed to update banner.' });
    }
  };

  const handleDelete = (b: AdminBannerRow) => {
    requestConfirm({
      title: 'Delete Banner',
      description: `Remove homepage banner "${b.titleEn}"?`,
      destructive: true,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminApi.deleteBanner(b.id);
          setBanners((prev) => prev.filter((x) => x.id !== b.id));
          void refreshCatalog();
          pushToast({ variant: 'warning', title: 'Banner deleted' });
        } catch (err) {
          pushToast({ variant: 'error', title: err instanceof Error ? err.message : 'Delete failed.' });
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white">
            {editingId ? 'Edit Homepage Banner' : 'Upload Homepage Banner'}
          </h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-[#94A3B8] hover:text-white">
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            placeholder="Banner Title (English) *"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Banner Title (Bengali)"
            value={titleBn}
            onChange={(e) => setTitleBn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Short Subtitle"
            value={subtitleEn}
            onChange={(e) => setSubtitleEn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Target Route (e.g. /browse or /download)"
            value={linkTo}
            onChange={(e) => setLinkTo(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
        </div>

        <DeviceImageUploader
          label="Banner Image (Upload from Phone or Computer)"
          assetType="banner"
          aspectClass="aspect-[16/6]"
          previewUrl={imageUrl}
          onUploaded={(asset) => {
            setImageAssetId(asset.id);
            setImageUrl(asset.url);
            setSaveError(null);
          }}
        />

        {saveError && (
          <div className="rounded-xl border border-[#FF1E42]/40 bg-[#FF1E42]/10 px-3.5 py-2.5 text-xs text-rose-100">
            {saveError}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 text-xs font-semibold text-white disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {saving ? 'Saving...' : editingId ? 'Update Banner' : 'Publish Banner'}
        </button>
      </form>

      {error && (
        <div className="rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          {error}
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-white">Homepage Banners ({banners.length})</h3>
        {loading && banners.length === 0 ? (
          <div className="h-40 animate-pulse rounded-2xl border border-white/[0.06] bg-[#0D1324]" />
        ) : banners.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-8 text-center text-xs text-[#94A3B8]">
            No homepage banners uploaded yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {banners.map((b) => (
              <div key={b.id} className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0D1324]">
                <div className="aspect-[16/7] w-full overflow-hidden bg-[#060912]">
                  {isSafeImageSrc(b.imageUrl) && (
                    <img src={b.imageUrl} alt={b.titleEn} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="space-y-3 p-4">
                  <div>
                    <p className="truncate font-semibold text-white">{b.titleEn}</p>
                    <p className="truncate text-xs text-[#94A3B8]">{b.linkTo}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(b)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        b.active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-[#94A3B8]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {b.active ? 'Active' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(b.id);
                        setTitleEn(b.titleEn);
                        setTitleBn(b.titleBn);
                        setSubtitleEn(b.subtitleEn);
                        setLinkTo(b.linkTo);
                        setImageAssetId(b.imageAssetId);
                        setImageUrl(b.imageUrl);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(b)}
                      className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#FF3B5C] hover:bg-[#FF1E42]/20"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminThumbnailsPage() {
  const { pushToast, requestConfirm, refreshCatalog } = usePlatform();
  const [videos, setVideos] = useState<AdminVideoRow[]>([]);
  const [assets, setAssets] = useState<AdminMediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vRes, sRes] = await Promise.all([adminApi.getVideos(), adminApi.getStorage()]);
      setVideos(vRes.videos);
      setAssets(sRes.assets.filter((a) => a.assetType === 'thumbnail' || a.assetType === 'banner'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load thumbnails.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReplaceThumb = async (videoId: string, asset: { id: string; url: string }) => {
    try {
      await adminApi.updateVideo(videoId, { thumbnailAssetId: asset.id });
      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId ? { ...v, thumbnailAssetId: asset.id, thumbnailUrl: asset.url } : v
        )
      );
      pushToast({ variant: 'success', title: 'Post thumbnail replaced' });
      void refreshCatalog();
      void load();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : 'Failed to replace thumbnail.',
      });
    }
  };

  const handleDeleteAsset = (asset: AdminMediaAsset) => {
    requestConfirm({
      title: 'Delete Unused Image',
      description: `Remove "${asset.fileName}" (${formatBytes(asset.sizeBytes)}) from storage?`,
      destructive: true,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminApi.deleteMediaAsset(asset.id);
          setAssets((prev) => prev.filter((a) => a.id !== asset.id));
          pushToast({ variant: 'success', title: 'Unused image deleted' });
        } catch (err) {
          pushToast({
            variant: 'error',
            title: err instanceof Error ? err.message : 'Unable to delete image.',
          });
        }
      },
    });
  };

  const unusedImages = assets.filter((a) => !a.inUse);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Thumbnail Management</h2>
          <p className="text-xs text-[#94A3B8]">
            Upload and replace 16:9 post thumbnails directly from your device, and clean up unused images.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1324] px-3.5 text-xs font-medium text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          {error}
        </div>
      )}

      {videos.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-8 text-center text-xs text-[#94A3B8]">
          No uploaded posts yet. Thumbnails appear here after publishing posts.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <div key={v.id} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4">
              <p className="line-clamp-1 text-sm font-semibold text-white">{v.titleEn}</p>
              <DeviceImageUploader
                label="Thumbnail (16:9)"
                assetType="thumbnail"
                previewUrl={v.thumbnailUrl}
                onUploaded={(asset) => void handleReplaceThumb(v.id, asset)}
              />
            </div>
          ))}
        </div>
      )}

      {/* Unused Uploaded Images Cleanup */}
      <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-white">
          Unused Uploaded Images ({unusedImages.length})
        </h3>
        {unusedImages.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">All uploaded images are currently in use.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {unusedImages.map((img) => (
              <div key={img.id} className="overflow-hidden rounded-xl border border-white/10 bg-[#070B16]">
                <div className="aspect-video w-full overflow-hidden bg-[#060912]">
                  {img.url && (
                    <img src={img.url} alt={img.fileName} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-medium text-white">{img.fileName}</p>
                    <p className="font-mono text-[10px] text-[#94A3B8] tabular-nums">
                      {formatBytes(img.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAsset(img)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF1E42]/15 text-[#FF3B5C]"
                    aria-label="Delete unused image"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
