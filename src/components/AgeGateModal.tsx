import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';

/**
 * 18+ Age Confirmation Gate.
 * Shown only when enabled in Admin Age Verification Settings and not yet confirmed.
 * Strictly blocks minors and highlights safety/consent commitments.
 */
export function AgeGateModal() {
  const { ageVerified, setAgeVerified, siteSettings } = usePlatform();
  const { lang, t } = useLanguage();

  if (!siteSettings.ageGateEnabled || ageVerified) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#08080C]/95 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
    >
      <div className="animate-modal w-full max-w-lg rounded-2xl border border-white/10 bg-[#15151D] p-7 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ED073B]/15 text-[#FF426B]">
          <ShieldCheck className="h-7 w-7" />
        </div>

        <h2 id="age-gate-title" className="mt-5 text-2xl font-bold text-white text-balance">
          {t('age.title')}
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-[#CCCCCC]">{t('age.desc')}</p>

        <p className="mt-4 text-xs text-[#999999]">
          {lang === 'bn'
            ? 'অপ্রাপ্তবয়স্ক ও সম্মতিবিহীন কন্টেন্ট কঠোরভাবে নিষিদ্ধ। প্রবেশ করে আপনি আমাদের নিরাপত্তা নীতিমালায় সম্মত হচ্ছেন।'
            : 'Content involving minors or non-consensual material is strictly prohibited. By entering, you agree to our safety standards.'}
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => setAgeVerified(true)}
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.01] active:scale-[0.99] crimson-glow-sm"
          >
            {t('age.confirm')}
          </button>
          <a
            href="https://www.google.com"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 px-5 py-2.5 text-sm font-medium text-[#CCCCCC] transition-colors hover:bg-white/5 hover:text-white"
          >
            {t('age.leave')}
          </a>
        </div>

        <div className="mt-6 flex items-center justify-center gap-4 text-xs text-[#999999]">
          <Link
            to="/legal/terms"
            onClick={() => setAgeVerified(true)}
            className="hover:text-white transition-colors"
          >
            {lang === 'bn' ? 'শর্তাবলী' : 'Terms & Conditions'}
          </Link>
          <span aria-hidden="true">·</span>
          <Link
            to="/legal/privacy"
            onClick={() => setAgeVerified(true)}
            className="hover:text-white transition-colors"
          >
            {lang === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}
          </Link>
        </div>
      </div>
    </div>
  );
}
