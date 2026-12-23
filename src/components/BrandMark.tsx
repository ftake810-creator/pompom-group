import { Link } from 'react-router-dom';
import { usePlatform } from '../context/PlatformContext';
import { isSafeImageSrc } from '../utils/media';

interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

export function BrandMark({ compact = false, className = '' }: BrandMarkProps) {
  const { siteSettings } = usePlatform();
  const hasCustomLogo = isSafeImageSrc(siteSettings.logoImageUrl);

  return (
    <Link
      to="/"
      className={`inline-flex min-w-0 items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ED073B] rounded-lg sm:gap-2.5 ${className}`}
      aria-label={siteSettings.logoText}
    >
      {hasCustomLogo ? (
        <img
          src={siteSettings.logoImageUrl}
          alt={siteSettings.logoText}
          className="h-7 w-7 shrink-0 rounded-lg border border-white/10 object-cover sm:h-8 sm:w-8"
        />
      ) : (
        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#ED073B] to-[#9B0526] shadow-[0_0_20px_rgba(237,7,59,0.35)] sm:h-8 sm:w-8">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4" fill="none" aria-hidden="true">
            <path d="M8 6.5v11l9.5-5.5L8 6.5Z" fill="currentColor" />
          </svg>
        </span>
      )}
      {!compact && (
        <span
          className="truncate text-[14px] font-bold tracking-tight text-white sm:text-[17px]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {siteSettings.logoText}
        </span>
      )}
    </Link>
  );
}
