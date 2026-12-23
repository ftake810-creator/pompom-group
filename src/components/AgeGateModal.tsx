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
  const { lang } = useLanguage();

  if (!siteSettings.ageGateEnabled || ageVerified) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-[#050507]/95 p-4 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
    >
      {/* Subtle moody cinema backdrop behind modal */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-25"
        style={{
          backgroundImage: 'url(/src/assets/images/hero_velvet_cinema_1798031822405.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(217,4,41,0.18)_0%,rgba(5,5,7,0.92)_60%,#050507_100%)]"
      />

      <div className="animate-modal relative w-full max-w-md overflow-hidden rounded-3xl border border-[#FF1E42]/30 bg-[#0D0D13]/92 p-6 text-center shadow-[0_30px_90px_-15px_rgba(0,0,0,0.9)] backdrop-blur-2xl sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 h-40 w-72 -translate-x-1/2 rounded-full bg-[#FF1E42]/25 blur-3xl"
        />

        {/* Brand line */}
        <p
          className="relative text-xs font-semibold tracking-[0.22em] text-[#FF3B5C] uppercase"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {siteSettings.logoText || 'POM POM GROUP'}
        </p>

        {/* Glowing neon-red 18+ emblem */}
        <div className="relative mx-auto mt-5 flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#FF1E42] bg-gradient-to-b from-[#FF1E42]/25 to-[#4C0210]/70 neon-badge-glow">
          <span
            className="text-3xl font-bold tracking-tight text-white drop-shadow-[0_0_12px_rgba(255,30,66,0.75)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            18+
          </span>
        </div>

        <h2
          id="age-gate-title"
          className="relative mt-6 text-2xl font-bold tracking-tight text-white text-balance sm:text-[26px]"
        >
          {lang === 'bn' ? 'প্রাপ্তবয়স্কদের প্রবেশদ্বার (১৮+)' : 'Adults Only Entertainment'}
        </h2>

        <p className="relative mt-3 text-sm leading-relaxed text-[#C2C2CC]">
          {lang === 'bn'
            ? 'এই প্ল্যাটফর্মটি শুধুমাত্র ১৮ বছর বা তার বেশি বয়সী প্রাপ্তবয়স্ক দর্শকদের জন্য। প্রবেশের আগে দয়া করে আপনার বয়স নিশ্চিত করুন।'
            : 'This website contains 18+ adult entertainment content intended strictly for consenting adults aged 18 years or older.'}
        </p>

        <p className="relative mt-3 flex items-center justify-center gap-1.5 text-xs text-[#8D8D99]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#FF3B5C]" />
          <span>
            {lang === 'bn'
              ? 'অপ্রাপ্তবয়স্ক ও সম্মতিবিহীন কন্টেন্ট কঠোরভাবে নিষিদ্ধ।'
              : 'Zero tolerance for minors or non-consensual content.'}
          </span>
        </p>

        <div className="relative mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => setAgeVerified(true)}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 py-3 text-sm font-semibold text-white transition-transform duration-150 hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] crimson-glow"
          >
            {lang === 'bn' ? 'হ্যাঁ, আমার বয়স ১৮+' : 'Yes, I am 18+'}
          </button>
          <a
            href="https://www.google.com"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-medium text-[#D4D4DC] transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
          >
            {lang === 'bn' ? 'না, বের হয়ে যান' : 'No, Exit'}
          </a>
        </div>

        <div className="relative mt-6 flex items-center justify-center gap-3 text-xs text-[#8D8D99]">
          <Link
            to="/legal/terms"
            onClick={() => setAgeVerified(true)}
            className="transition-colors hover:text-white"
          >
            {lang === 'bn' ? 'শর্তাবলী' : 'Terms & Conditions'}
          </Link>
          <span aria-hidden="true">·</span>
          <Link
            to="/legal/privacy"
            onClick={() => setAgeVerified(true)}
            className="transition-colors hover:text-white"
          >
            {lang === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}
          </Link>
        </div>
      </div>
    </div>
  );
}
