import { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ImagePlus,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { isSafeImageSrc, readImageFileAsDataUrl } from '../utils/media';
import type { AccessType, ContentStatus, SiteBanner, VideoItem } from '../types';

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

export function ImagePickerField({
  label,
  value,
  onChange,
  placeholder = 'https://... or upload from device',
}: ImagePickerFieldProps) {
  const { pushToast } = usePlatform();
  const [reading, setReading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReading(true);
    const { dataUrl, error } = await readImageFileAsDataUrl(file);
    setReading(false);
    if (error || !dataUrl) {
      pushToast({ variant: 'error', title: error || 'Invalid image' });
      return;
    }
    onChange(dataUrl);
    pushToast({ variant: 'success', title: 'Image attached' });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#CCCCCC]">{label}</span>
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/10">
          <Upload className="h-3 w-3" />
          <span>{reading ? 'Reading...' : 'Upload'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFile}
            className="hidden"
          />
        </label>
      </div>
      <div className="flex items-center gap-2.5">
        {isSafeImageSrc(value) && (
          <img
            src={value}
            alt={label}
            className="h-10 w-16 shrink-0 rounded-lg border border-white/10 object-cover"
          />
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
        />
      </div>
    </div>
  );
}

interface AdminVideoModalProps {
  open: boolean;
  editingVideo: VideoItem | null;
  onClose: () => void;
}

export function AdminVideoModal({ open, editingVideo, onClose }: AdminVideoModalProps) {
  const { categories, channels, uploadVideo, updateVideo, pushToast } = usePlatform();

  const [titleEn, setTitleEn] = useState(editingVideo?.titleEn ?? '');
  const [titleBn, setTitleBn] = useState(editingVideo?.titleBn ?? '');
  const [descriptionEn, setDescriptionEn] = useState(editingVideo?.descriptionEn ?? '');
  const [descriptionBn, setDescriptionBn] = useState(editingVideo?.descriptionBn ?? '');
  const [categorySlug, setCategorySlug] = useState(
    editingVideo?.categorySlug ?? categories[0]?.slug ?? 'entertainment'
  );
  const [channelId, setChannelId] = useState(
    editingVideo?.channelId ?? channels[0]?.id ?? 'ch-1'
  );
  const [accessType, setAccessType] = useState<AccessType>(
    editingVideo?.accessType ?? 'ad_gated'
  );
  const [priceBdt, setPriceBdt] = useState<number>(editingVideo?.priceBdt ?? 299);
  const [status, setStatus] = useState<ContentStatus>(editingVideo?.status ?? 'approved');
  const [thumbnailUrl, setThumbnailUrl] = useState(editingVideo?.thumbnailUrl ?? '');
  const [bannerUrl, setBannerUrl] = useState(editingVideo?.bannerUrl ?? '');
  const [featuredHero, setFeaturedHero] = useState(Boolean(editingVideo?.featuredHero));

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) {
      pushToast({ variant: 'error', title: 'Please enter a video title' });
      return;
    }

    if (editingVideo) {
      updateVideo(editingVideo.id, {
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        descriptionEn: descriptionEn.trim(),
        descriptionBn: descriptionBn.trim() || descriptionEn.trim(),
        categorySlug,
        accessType,
        priceBdt: accessType === 'premium' ? Math.max(0, priceBdt) : undefined,
        status,
        thumbnailUrl: isSafeImageSrc(thumbnailUrl) ? thumbnailUrl.trim() : undefined,
        bannerUrl: isSafeImageSrc(bannerUrl) ? bannerUrl.trim() : undefined,
        featuredHero,
      });
    } else {
      const ch = channels.find((c) => c.id === channelId) ?? channels[0];
      uploadVideo({
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        descriptionEn: descriptionEn.trim() || 'Uploaded from Admin Panel.',
        descriptionBn: descriptionBn.trim() || descriptionEn.trim() || 'অ্যাডমিন প্যানেল থেকে আপলোডকৃত।',
        thumbnailUrl: isSafeImageSrc(thumbnailUrl) ? thumbnailUrl.trim() : undefined,
        bannerUrl: isSafeImageSrc(bannerUrl) ? bannerUrl.trim() : undefined,
        fallbackGradient: 'from-[#3A0817] via-[#17121E] to-[#08080C]',
        durationSec: 720,
        categorySlug,
        channelId: ch?.id ?? 'ch-1',
        creatorName: ch?.name ?? 'POM POM GROUP',
        hd: true,
        qualityOptions: ['1080p HD', '720p'],
        accessType,
        priceBdt: accessType === 'premium' ? Math.max(0, priceBdt) : undefined,
        downloadAllowed: false,
        ageRestricted: false,
        adGroupId: 'grp-standard',
        featuredHero,
        trending: true,
        consentDeclared: true,
        protectedStreamRequired: accessType !== 'free',
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#15151D] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <h2 className="text-base font-bold text-white">
            {editingVideo ? 'Edit Video' : 'Upload New Video'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-[#CCCCCC] hover:bg-white/10"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-[#CCCCCC]">
              <span>Title (English) *</span>
              <input
                type="text"
                required
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
              />
            </label>
            <label className="space-y-1 text-xs text-[#CCCCCC]">
              <span>Title (Bengali)</span>
              <input
                type="text"
                value={titleBn}
                onChange={(e) => setTitleBn(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs text-[#CCCCCC]">
            <span>Description (English)</span>
            <textarea
              rows={2}
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white"
            />
          </label>

          <label className="block space-y-1 text-xs text-[#CCCCCC]">
            <span>Description (Bengali)</span>
            <textarea
              rows={2}
              value={descriptionBn}
              onChange={(e) => setDescriptionBn(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs text-[#CCCCCC]">
              <span>Category</span>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
            </label>

            {!editingVideo && (
              <label className="space-y-1 text-xs text-[#CCCCCC]">
                <span>Channel</span>
                <select
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-white"
                >
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="space-y-1 text-xs text-[#CCCCCC]">
              <span>Access Type</span>
              <select
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as AccessType)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-white"
              >
                <option value="ad_gated">Ad Gated (5 Steps)</option>
                <option value="free">Free</option>
                <option value="premium">Premium Paid</option>
              </select>
            </label>

            {editingVideo && (
              <label className="space-y-1 text-xs text-[#CCCCCC]">
                <span>Publish Status</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ContentStatus)}
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-white"
                >
                  <option value="approved">Published</option>
                  <option value="pending">Pending Review</option>
                  <option value="rejected">Unpublished / Rejected</option>
                </select>
              </label>
            )}
          </div>

          {accessType === 'premium' && (
            <label className="block max-w-[180px] space-y-1 text-xs text-[#CCCCCC]">
              <span>Price (BDT)</span>
              <input
                type="number"
                min={0}
                value={priceBdt}
                onChange={(e) => setPriceBdt(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 font-mono text-sm text-white"
              />
            </label>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ImagePickerField
              label="Thumbnail Image"
              value={thumbnailUrl}
              onChange={setThumbnailUrl}
            />
            <ImagePickerField
              label="Banner Image (optional)"
              value={bannerUrl}
              onChange={setBannerUrl}
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#0D0D14] px-4 py-3 text-xs text-white">
            <span>Feature on Homepage Hero Carousel</span>
            <input
              type="checkbox"
              checked={featuredHero}
              onChange={(e) => setFeaturedHero(e.target.checked)}
              className="h-4 w-4 accent-[#ED073B]"
            />
          </label>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/10 px-5 text-xs font-medium text-[#CCCCCC] hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-5 text-xs font-semibold text-white"
            >
              {editingVideo ? 'Save Changes' : 'Upload Video'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminBannersAndThumbnails() {
  const { siteSettings, updateSiteSettings, upsertBanner, deleteBanner, videos, updateVideo, requestConfirm } =
    usePlatform();
  const banners = siteSettings.banners ?? [];

  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [subtitleEn, setSubtitleEn] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [linkTo, setLinkTo] = useState('/browse');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);

  const resetForm = () => {
    setTitleEn('');
    setTitleBn('');
    setSubtitleEn('');
    setImageUrl('');
    setLinkTo('/browse');
    setEditingBannerId(null);
  };

  const handleSaveBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim() || !isSafeImageSrc(imageUrl)) return;
    const banner: SiteBanner = {
      id: editingBannerId ?? `bnr-${Date.now()}`,
      titleEn: titleEn.trim(),
      titleBn: titleBn.trim() || titleEn.trim(),
      subtitleEn: subtitleEn.trim(),
      subtitleBn: subtitleEn.trim(),
      imageUrl: imageUrl.trim(),
      linkTo: linkTo.trim() || '/',
      active: true,
      order: editingBannerId
        ? banners.find((b) => b.id === editingBannerId)?.order ?? banners.length + 1
        : banners.length + 1,
    };
    upsertBanner(banner);
    resetForm();
  };

  const startEditBanner = (b: SiteBanner) => {
    setEditingBannerId(b.id);
    setTitleEn(b.titleEn);
    setTitleBn(b.titleBn);
    setSubtitleEn(b.subtitleEn);
    setImageUrl(b.imageUrl);
    setLinkTo(b.linkTo);
  };

  return (
    <div className="space-y-6">
      {/* Add/Edit Homepage Banner */}
      <form
        onSubmit={handleSaveBanner}
        className="space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <ImagePlus className="h-4 w-4 text-[#FF426B]" />
            {editingBannerId ? 'Edit Homepage Banner' : 'Add Homepage Banner'}
          </h2>
          {editingBannerId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[#999999] hover:text-white"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            placeholder="Banner Title (English)"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Banner Title (Bengali)"
            value={titleBn}
            onChange={(e) => setTitleBn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Short Subtitle"
            value={subtitleEn}
            onChange={(e) => setSubtitleEn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Target Route (e.g. /download or /browse)"
            value={linkTo}
            onChange={(e) => setLinkTo(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
          />
        </div>

        <ImagePickerField
          label="Banner Image (Upload from Phone or Paste URL)"
          value={imageUrl}
          onChange={setImageUrl}
        />

        <button
          type="submit"
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#ED073B] px-5 text-xs font-semibold text-white hover:bg-[#FF426B]"
        >
          <Plus className="h-4 w-4" />
          {editingBannerId ? 'Update Banner' : 'Add Banner'}
        </button>
      </form>

      {/* Active Banners List */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-white">Homepage Banners ({banners.length})</h3>
        {banners.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-[#15151D] p-6 text-center text-xs text-[#999999]">
            No banners added yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {banners.map((b) => (
              <div
                key={b.id}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#15151D]"
              >
                <div className="aspect-[16/7] w-full overflow-hidden bg-[#0D0D14]">
                  {isSafeImageSrc(b.imageUrl) && (
                    <img
                      src={b.imageUrl}
                      alt={b.titleEn}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="space-y-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{b.titleEn}</p>
                    <p className="truncate text-xs text-[#999999]">{b.linkTo}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => upsertBanner({ ...b, active: !b.active })}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        b.active
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-white/5 text-[#999999]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {b.active ? 'Active' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditBanner(b)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        requestConfirm({
                          title: 'Delete Banner',
                          description: `Remove banner "${b.titleEn}"?`,
                          destructive: true,
                          confirmLabel: 'Delete',
                          onConfirm: () => deleteBanner(b.id),
                        })
                      }
                      className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#FF426B] hover:bg-[#ED073B]/15"
                      aria-label="Delete banner"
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

      {/* Hero Override Quick Fields */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:p-6">
        <h3 className="text-sm font-semibold text-white">Hero Headline Override</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            placeholder="Hero Title Override (English)"
            value={siteSettings.heroTitleOverrideEn}
            onChange={(e) => updateSiteSettings({ heroTitleOverrideEn: e.target.value })}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-white"
          />
          <input
            type="text"
            placeholder="Hero Title Override (Bengali)"
            value={siteSettings.heroTitleOverrideBn}
            onChange={(e) => updateSiteSettings({ heroTitleOverrideBn: e.target.value })}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-white"
          />
        </div>
      </div>

      {/* Video Thumbnails Manager */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-white">
          Video Thumbnails ({videos.length})
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <div
              key={v.id}
              className="space-y-3 rounded-2xl border border-white/10 bg-[#15151D] p-4"
            >
              <div className="aspect-video overflow-hidden rounded-xl bg-[#0D0D14]">
                {isSafeImageSrc(v.thumbnailUrl) ? (
                  <img
                    src={v.thumbnailUrl}
                    alt={v.titleEn}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className={`h-full w-full bg-gradient-to-br ${v.fallbackGradient}`} />
                )}
              </div>
              <p className="line-clamp-1 text-xs font-semibold text-white">{v.titleEn}</p>
              <ImagePickerField
                label="Thumbnail"
                value={v.thumbnailUrl ?? ''}
                onChange={(next) => updateVideo(v.id, { thumbnailUrl: next })}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
