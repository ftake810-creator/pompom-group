import { Link } from 'react-router-dom';
import { Crown, Lock, Play, ThumbsUp } from 'lucide-react';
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

  return (
    <Link
      to={`/video/${video.id}`}
      className="group block rounded-2xl transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E42]"
    >
      <MediaFrame
        src={video.thumbnailUrl}
        alt={title}
        fallbackGradient={video.fallbackGradient}
        className="rounded-2xl border border-white/[0.08] bg-[#0E0E14] transition-all duration-200 group-hover:border-[#FF1E42]/55 group-hover:shadow-[0_12px_30px_-14px_rgba(255,30,66,0.45)]"
        imgClassName="transition-transform duration-300 group-hover:scale-[1.06]"
      >
        {/* Cinematic scrim for crisp overlay legibility */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />

        {/* Top indicators: HD / Premium / 5-Ad */}
        <div className="absolute top-2 left-2 flex items-center gap-1 sm:top-2.5 sm:left-2.5 sm:gap-1.5">
          {video.hd && (
            <span className="rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white backdrop-blur-sm ring-1 ring-white/10 sm:text-[10px]">
              HD
            </span>
          )}
          {video.accessType === 'premium' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-[0_0_12px_rgba(255,30,66,0.45)] sm:text-[10px]">
              <Crown className="h-2.5 w-2.5" />
              {video.priceBdt ? formatCurrencyBdt(video.priceBdt, lang) : 'VIP'}
            </span>
          )}
          {video.accessType === 'ad_gated' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-[#FF3B5C] backdrop-blur-sm ring-1 ring-[#FF1E42]/30 sm:text-[10px]">
              <Lock className="h-2.5 w-2.5" />
              5 Ads
            </span>
          )}
        </div>

        {/* Duration */}
        <span className="absolute right-2 bottom-2 rounded-md bg-black/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums backdrop-blur-sm sm:right-2.5 sm:text-[11px]">
          {formatDuration(video.durationSec)}
        </span>

        {/* Play affordance: crisp hover reveal on desktop, subtle icon visible on mobile touch */}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="flex h-11 w-11 scale-95 items-center justify-center rounded-full bg-gradient-to-br from-[#FF1E42] to-[#B80222] text-white shadow-[0_0_24px_rgba(255,30,66,0.65)] transition-transform duration-200 group-hover:scale-105 sm:h-12 sm:w-12">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </span>
      </MediaFrame>

      <div className={compact ? 'mt-2' : 'mt-2.5 sm:mt-3'}>
        <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-white transition-colors group-hover:text-[#FF3B5C] sm:text-sm">
          {title}
        </h3>
        <p className="mt-1 truncate text-[11px] text-[#9C9CA8] sm:text-xs">
          {video.creatorName}
          {categoryLabel && (
            <>
              <span aria-hidden="true" className="mx-1.5 text-[#555562]">·</span>
              <span className="text-[#C8C8D4]">{categoryLabel}</span>
            </>
          )}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#7D7D8A] tabular-nums sm:text-xs">
          <span>
            {formatCompactNumber(video.views, lang)} {lang === 'bn' ? 'ভিউ' : 'views'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="hidden min-[420px]:inline">{formatDateShort(video.uploadDate, lang)}</span>
          <span aria-hidden="true" className="hidden min-[420px]:inline">·</span>
          <span className="inline-flex items-center gap-1">
            <ThumbsUp className="h-3 w-3" />
            {formatCompactNumber(video.likes, lang)}
          </span>
        </div>
      </div>
    </Link>
  );
}
