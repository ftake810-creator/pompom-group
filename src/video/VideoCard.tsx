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

  return (
    <Link
      to={`/video/${video.id}`}
      className="group block rounded-xl transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ED073B]"
    >
      <MediaFrame
        src={video.thumbnailUrl}
        alt={title}
        fallbackGradient={video.fallbackGradient}
        className="rounded-xl border border-white/[0.06] transition-colors duration-200 group-hover:border-[#ED073B]/45"
        imgClassName="group-hover:scale-[1.04]"
      >
        {/* Subtle bottom scrim for duration legibility */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

        {/* Top overlays: HD & access indicator */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          {video.hd && (
            <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur-sm">
              HD
            </span>
          )}
          {video.accessType === 'premium' && (
            <span className="inline-flex items-center gap-1 rounded bg-[#ED073B] px-1.5 py-0.5 text-[10px] font-semibold text-white">
              <Crown className="h-2.5 w-2.5" />
              {video.priceBdt ? formatCurrencyBdt(video.priceBdt, lang) : 'PRO'}
            </span>
          )}
          {video.accessType === 'ad_gated' && (
            <span className="inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-[#FF426B] backdrop-blur-sm">
              <Lock className="h-2.5 w-2.5" />
              5 Ads
            </span>
          )}
        </div>

        {/* Duration */}
        <span className="absolute right-2.5 bottom-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
          {formatDuration(video.durationSec)}
        </span>

        {/* Hover play affordance */}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#ED073B] text-white shadow-lg shadow-[#ED073B]/40">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </span>
      </MediaFrame>

      <div className={compact ? 'mt-2' : 'mt-3'}>
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white transition-colors group-hover:text-[#FF426B]">
          {title}
        </h3>
        <p className="mt-1 truncate text-xs text-[#999999]">{video.creatorName}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#80808A] tabular-nums">
          <span>
            {formatCompactNumber(video.views, lang)} {lang === 'bn' ? 'ভিউ' : 'views'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatDateShort(video.uploadDate, lang)}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <ThumbsUp className="h-3 w-3" />
            {formatCompactNumber(video.likes, lang)}
          </span>
        </div>
      </div>
    </Link>
  );
}
