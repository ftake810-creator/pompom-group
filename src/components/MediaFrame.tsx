import { useState } from 'react';
import { Film } from 'lucide-react';

interface MediaFrameProps {
  src?: string;
  alt: string;
  fallbackGradient?: string;
  aspectClass?: string;
  className?: string;
  imgClassName?: string;
  children?: React.ReactNode;
}

/**
 * Resilient media wrapper implementing the Zero-Broken-Image policy.
 * Always renders a polished cinematic fallback gradient when an image is absent
 * or fails to load.
 */
export function MediaFrame({
  src,
  alt,
  fallbackGradient = 'from-[#320A17] via-[#15151D] to-[#08080C]',
  aspectClass = 'aspect-video',
  className = '',
  imgClassName = '',
  children,
}: MediaFrameProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${fallbackGradient} ${aspectClass} ${className}`}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-transform duration-500 ease-out ${imgClassName}`}
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center p-4">
          <svg
            viewBox="0 0 240 135"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ppg-grid" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ED073B" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 110 L85 45 L155 95 L240 20"
              stroke="url(#ppg-grid)"
              strokeWidth="1.5"
              fill="none"
            />
            <circle cx="195" cy="36" r="34" fill="#ED073B" fillOpacity="0.16" />
          </svg>
          <div className="relative flex flex-col items-center gap-2 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-black/35 text-[#FF426B]">
              <Film className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
