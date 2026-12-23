import { Link } from 'react-router-dom';
import { usePlatform } from '../context/PlatformContext';

interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

export function BrandMark({ compact = false, className = '' }: BrandMarkProps) {
  const { siteSettings } = usePlatform();

  return (
    <Link
      to="/"
      className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ED073B] rounded-lg ${className}`}
      aria-label={siteSettings.logoText}
    >
      <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#ED073B] to-[#9B0526] shadow-[0_0_20px_rgba(237,7,59,0.35)]">
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-white" fill="none" aria-hidden="true">
          <path d="M8 6.5v11l9.5-5.5L8 6.5Z" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <span
          className="text-[17px] font-bold tracking-tight text-white"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {siteSettings.logoText}
        </span>
      )}
    </Link>
  );
}
