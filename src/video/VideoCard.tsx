import { Link } from 'react-router-dom';
import { Crown, Eye, Image as ImageIcon, Lock, ThumbsUp } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../context/LanguageContext';
import { formatCompactNumber, formatCurrencyBdt, formatDateShort, formatDuration } from '../utils/format';
import type { VideoItem } from '../types';

interface VideoCardProps {
  video: VideoItem;
  compact?: boolean;
}

export function VideoCard({ video, compact = false }: VideoCardProps) {
  const { lang } = useLanguage();
  const title = lang === 'bn' ? video.titleBn : video.titleEn;
  const categoryLabel = video.categorySlug
    ? video.categorySlug.replace(/[-_]/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
    : '';
  const isImagePost = video.contentType !== 'video' || video.durationSec <= 0;

  return (
    <Link
      to={`/video/${video.id}`}
      className="group block rounded-2xl transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E42]"
    >
      <MediaFrame
        src={video.thumbnailUrl || video.bannerUrl}
        alt={title}
        fallbackGradient={video.fallbackGradient}
        className="rounded-2xl border border-white/[0.08] bg-[#0A0F1D] transition-all duration-200 group-hover:border-[#FF1E42]/55 group-hover:shadow-[0_12px_30px_-14px_rgba(255,30,66,0.45)]"
        imgClassName="transition-transform duration-300 group-hover:scale-[1.05]"
      >
        {/* Subtle scrim for overlay legibility */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />

        {/* Access indicator */}
        <div className="absolute left-2 top-2 flex items-center gap-1 sm:left-2.5 sm:top-2.5 sm:gap-1.5">
          {video.accessType === 'premium' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-1.5 py-0.5 text-[9px] font-semibold text-white sm:text-[10px]">
              <Crown className="h-2.5 w-2.5" />
              {video.priceBdt ? formatCurrencyBdt(video.priceBdt, lang) : 'VIP'}
            </span>
          )}
          {video.accessType === 'ad_gated' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-[#FF3B5C] ring-1 ring-[#FF1E42]/30 backdrop-blur-sm sm:text-[10px]">
              <Lock className="h-2.5 w-2.5" />5 Ads
            </span>
          )}
        </div>

        {/* Bottom-right honest label */}
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums backdrop-blur-sm sm:right-2.5">
          {isImagePost ? (
            <>
              <ImageIcon className="h-3 w-3 text-[#FF3B5C]" />
              {lang === 'bn' ? 'পোস্ট' : 'Post'}
            </>
          ) : (
            formatDuration(video.durationSec)
          )}
        </span>

        {/* Hover view affordance */}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="flex h-11 w-11 scale-95 items-center justify-center rounded-full bg-gradient-to-br from-[#FF1E42] to-[#B80222] text-white shadow-[0_0_24px_rgba(255,30,66,0.65)] transition-transform duration-200 group-hover:scale-105 sm:h-12 sm:w-12">
            <Eye className="h-5 w-5" />
          </span>
        </span>
      </MediaFrame>

      <div className={compact ? 'mt-2' : 'mt-2.5 sm:mt-3'}>
        <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-white transition-colors group-hover:text-[#FF3B5C] sm:text-sm">
          {title}
        </h3>
        <p className="mt-1 truncate text-[11px] text-[#94A3B8] sm:text-xs">
          {video.creatorName}
          {categoryLabel && (
            <>
              <span aria-hidden="true" className="mx-1.5 text-[#475569]">
                ·
              </span>
              <span className="text-[#CBD5E1]">{categoryLabel}</span>
            </>
          )}
        </p>
        {(lang === 'bn' ? video.descriptionBn : video.descriptionEn) && !compact && (
          <p className="mt-0.5 line-clamp-1 text-[11px] text-[#64748B]">
            {lang === 'bn' ? video.descriptionBn : video.descriptionEn}
          </p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#64748B] tabular-nums sm:text-xs">
          <span>
            {formatCompactNumber(video.views, lang)} {lang === 'bn' ? 'ভিউ' : 'views'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="hidden min-[420px]:inline">
            {formatDateShort(video.uploadDate, lang)}
          </span>
          <span aria-hidden="true" className="hidden min-[420px]:inline">
            ·
          </span>
          <span className="inline-flex items-center gap-1">
            <ThumbsUp className="h-3 w-3" />
            {formatCompactNumber(video.likes, lang)}
          </span>
        </div>
      </div>
    </Link>
  );
}
