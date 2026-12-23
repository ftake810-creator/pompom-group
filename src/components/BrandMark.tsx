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
      className={`group inline-flex min-w-0 items-center gap-2 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E42] sm:gap-2.5 ${className}`}
      aria-label={siteSettings.logoText}
    >
      {hasCustomLogo ? (
        <img
          src={siteSettings.logoImageUrl}
          alt={siteSettings.logoText}
          className="h-7 w-7 shrink-0 rounded-lg border border-white/15 object-cover shadow-[0_0_20px_rgba(255,30,66,0.3)] sm:h-8 sm:w-8"
        />
      ) : (
        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#FF1E42] via-[#D90429] to-[#7A0218] shadow-[0_0_22px_rgba(255,30,66,0.42)] ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-105 sm:h-8 sm:w-8">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4" fill="none" aria-hidden="true">
            <path d="M8.5 6.25 18 12l-9.5 5.75V6.25Z" fill="currentColor" />
          </svg>
        </span>
      )}
      {!compact && (
        <span
          className="truncate text-[14px] font-bold tracking-tight text-white transition-colors group-hover:text-[#FF3B5C] sm:text-[17px]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {siteSettings.logoText}
        </span>
      )}
    </Link>
  );
}
