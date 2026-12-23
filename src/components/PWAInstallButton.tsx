import { useState } from 'react';
import { CheckCircle2, Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'secondary' | 'compact';
  className?: string;
}

export function PWAInstallButton({ variant = 'primary', className = '' }: PWAInstallButtonProps) {
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const { lang } = useLanguage();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300 ${className}`}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>{lang === 'bn' ? 'অ্যাপ ইনস্টল করা আছে' : 'App Installed'}</span>
      </div>
    );
  }

  const handleClick = async () => {
    if (canPromptInstall) {
      await promptInstall();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'primary'
      ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.98] crimson-glow-sm'
      : variant === 'secondary'
      ? 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/[0.12] active:scale-[0.98]'
      : 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2 text-xs font-medium text-white transition hover:bg-white/[0.12]';

  return (
    <>
      <button type="button" onClick={handleClick} className={`${buttonClasses} ${className}`}>
        <Download className={variant === 'compact' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        <span>
          {lang === 'bn'
            ? variant === 'compact'
              ? 'ইনস্টল'
              : 'হোম স্ক্রিনে যোগ করুন (Web App)'
            : variant === 'compact'
            ? 'Install'
            : 'Add to Home Screen'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#15151D] p-5 text-white shadow-2xl animate-modal sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="POM POM GROUP"
                  className="h-11 w-11 rounded-xl border border-white/10 object-cover"
                />
                <div>
                  <h3 className="text-base font-bold text-white">
                    {lang === 'bn' ? 'হোম স্ক্রিনে অ্যাপ যোগ করুন' : 'Install POM POM GROUP'}
                  </h3>
                  <p className="text-xs text-[#999999]">
                    {lang === 'bn'
                      ? 'দ্রুত ও অ্যাপের মতো অভিজ্ঞতা পান'
                      : 'Fast, app-like experience on your phone'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[#999999] transition hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 rounded-xl border border-white/10 bg-[#08080C] p-4 text-sm text-white/85">
                <div className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#ED073B]/15 text-[#FF426B]">
                    <Share className="h-4 w-4" />
                  </div>
                  <p>
                    {lang === 'bn'
                      ? '১. Safari ব্রাউজারের নিচের Share বাটনে ট্যাপ করুন।'
                      : '1. Tap the Share button at the bottom of Safari.'}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#ED073B]/15 text-[#FF426B]">
                    <PlusSquare className="h-4 w-4" />
                  </div>
                  <p>
                    {lang === 'bn'
                      ? '২. "Add to Home Screen" সিলেক্ট করে উপরে Add-এ ট্যাপ করুন।'
                      : '2. Scroll down and select "Add to Home Screen", then tap Add.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-white/10 bg-[#08080C] p-4 text-sm text-white/85">
                <div className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#ED073B]/15 text-[#FF426B]">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <p>
                    {lang === 'bn'
                      ? '১. আপনার ব্রাউজারের মেনু (⋮ বা ⋯) খুলুন।'
                      : '1. Open your browser menu (⋮ or ⋯ in Chrome/Edge).'}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#ED073B]/15 text-[#FF426B]">
                    <PlusSquare className="h-4 w-4" />
                  </div>
                  <p>
                    {lang === 'bn'
                      ? '২. "Install App" অথবা "Add to Home screen" সিলেক্ট করুন।'
                      : '2. Tap "Install App" or "Add to Home screen" and confirm.'}
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-white/10 py-3 text-sm font-semibold text-white transition hover:bg-white/15"
            >
              {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
