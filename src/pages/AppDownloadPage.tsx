import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  HardDrive,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { isSafeHttpUrl, isSafeImageSrc } from '../utils/media';

const PREVIEW_SHOTS = [
  {
    src: '/src/assets/images/hero_concert_stage_1798024043224.jpg',
    labelEn: 'Home Feed & Hero',
    labelBn: 'হোম ফিড ও হিরো',
  },
  {
    src: '/src/assets/images/hero_dhaka_night_1798024043194.jpg',
    labelEn: 'HD Mobile Player',
    labelBn: 'এইচডি মোবাইল প্লেয়ার',
  },
  {
    src: '/src/assets/images/thumb_cinema_studio_1798024044983.jpg',
    labelEn: 'Creator Studio',
    labelBn: 'ক্রিয়েটর স্টুডিও',
  },
];

export function AppDownloadPage() {
  const { lang } = useLanguage();
  const { siteSettings } = usePlatform();

  const app = siteSettings.appDownload ?? {
    appName: siteSettings.siteName || 'POM POM GROUP',
    version: '1.0.0',
    apkUrl: '',
    apkSizeLabel: 'TBA',
    minAndroidVersion: 'Android 8.0+',
    releaseNotesEn:
      'Official Android APK is coming soon. Install our fast Web App directly to your home screen today.',
    releaseNotesBn:
      'অফিসিয়াল অ্যান্ড্রয়েড APK শীঘ্রই আসছে। এখনই আপনার হোম স্ক্রিনে দ্রুত Web App ইনস্টল করতে পারেন।',
    comingSoon: true,
    updatedAt: '2026-12-23',
  };

  const hasValidApk = !app.comingSoon && isSafeHttpUrl(app.apkUrl);
  const logoSrc = isSafeImageSrc(siteSettings.logoImageUrl)
    ? siteSettings.logoImageUrl!
    : '/pwa-192x192.png';

  const installSteps = [
    {
      num: '1',
      titleEn: 'Download the APK',
      titleBn: 'APK ফাইল ডাউনলোড করুন',
      descEn: 'Tap the official Download Android APK button on this page to save the installer.',
      descBn: 'ইনস্টলার ফাইলটি সেভ করতে এই পেজের ডাউনলোড বাটনে ট্যাপ করুন।',
    },
    {
      num: '2',
      titleEn: 'Allow Install from Browser',
      titleBn: 'ব্রাউজার ইনস্টল অনুমতি দিন',
      descEn: 'Open Settings → Allow from this source when Android prompts for confirmation.',
      descBn: 'অ্যান্ড্রয়েড অনুমতি চাইলে Settings থেকে "Allow from this source" চালু করুন।',
    },
    {
      num: '3',
      titleEn: 'Install & Sign In',
      titleBn: 'ইনস্টল ও লগইন করুন',
      descEn: 'Open POM POM GROUP from your app drawer and sign in with your existing account.',
      descBn: 'অ্যাপটি ওপেন করে আপনার বর্তমান অ্যাকাউন্ট দিয়ে লগইন করুন।',
    },
  ];

  const highlights = [
    {
      icon: Zap,
      titleEn: 'Smooth Mobile Playback',
      titleBn: 'স্মুথ মোবাইল প্লেব্যাক',
      descEn: 'Optimized responsive player with fullscreen viewing and clean touch controls.',
      descBn: 'ফুলস্ক্রিন ভিউ ও সহজ টাচ কন্ট্রোলসহ অপটিমাইজড রেসপনসিভ প্লেয়ার।',
    },
    {
      icon: Smartphone,
      titleEn: 'Home Screen Web App',
      titleBn: 'হোম স্ক্রিন ওয়েব অ্যাপ',
      descEn: 'Add directly to Android or iPhone home screen with zero app store wait.',
      descBn: 'অ্যাপ স্টোর ছাড়াই অ্যান্ড্রয়েড বা আইফোনের হোম স্ক্রিনে সরাসরি যোগ করুন।',
    },
    {
      icon: ShieldCheck,
      titleEn: 'Same Secure Account',
      titleBn: 'একই নিরাপদ অ্যাকাউন্ট',
      descEn: 'Your profile, saved videos, and watch history stay connected everywhere.',
      descBn: 'আপনার প্রোফাইল, সেভড ভিডিও ও ওয়াচ হিস্ট্রি সব জায়গায় সুরক্ষিত থাকে।',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-4 sm:space-y-12 sm:py-8">
      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-[#AAAAAA] transition hover:bg-white/5 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{lang === 'bn' ? 'হোমে ফিরে যান' : 'Back to Home'}</span>
      </Link>

      {/* Hero card */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#15151D] p-5 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#ED073B]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#FF426B]/10 blur-3xl"
        />

        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="space-y-5 min-w-0">
            <div className="flex items-center gap-4">
              <img
                src={logoSrc}
                alt={app.appName}
                className="h-16 w-16 shrink-0 rounded-2xl border border-white/15 object-cover shadow-xl sm:h-20 sm:w-20"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ED073B]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF426B]">
                    <Sparkles className="h-3 w-3" />
                    {hasValidApk
                      ? lang === 'bn'
                        ? 'অ্যান্ড্রয়েড অ্যাপ'
                        : 'Android App'
                      : lang === 'bn'
                      ? 'APK শীঘ্রই আসছে'
                      : 'APK Coming Soon'}
                  </span>
                  <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#BBBBBB] tabular-nums">
                    v{app.version}
                  </span>
                </div>
                <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  {app.appName}
                </h1>
              </div>
            </div>

            <p className="max-w-xl text-sm leading-relaxed text-[#B5B5C0] sm:text-base">
              {lang === 'bn' ? app.releaseNotesBn : app.releaseNotesEn}
            </p>

            {/* Primary Download & PWA Actions */}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              {hasValidApk ? (
                <a
                  href={app.apkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-6 py-3 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.98] crimson-glow-sm"
                >
                  <Download className="h-4 w-4" />
                  <span>{lang === 'bn' ? 'Android APK ডাউনলোড করুন' : 'Download Android APK'}</span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>
              ) : (
                <div className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-3 text-sm font-semibold text-amber-200">
                  <Clock className="h-4 w-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'Android APK — শীঘ্রই আসছে'
                      : 'Android APK — Coming Soon'}
                  </span>
                </div>
              )}

              <PWAInstallButton
                variant={hasValidApk ? 'secondary' : 'primary'}
                className="min-h-[48px] w-full sm:w-auto"
              />
            </div>

            {/* Version Metadata Strip */}
            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3">
              <div className="rounded-xl border border-white/[0.08] bg-[#0B0B11] px-3.5 py-2.5">
                <p className="text-[11px] text-[#888888]">
                  {lang === 'bn' ? 'ভার্সন' : 'Version'}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                  v{app.version}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0B0B11] px-3.5 py-2.5">
                <p className="text-[11px] text-[#888888]">
                  {lang === 'bn' ? 'সাইজ' : 'File Size'}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-white">
                  <HardDrive className="h-3.5 w-3.5 text-[#FF426B]" />
                  <span>{hasValidApk ? app.apkSizeLabel || '—' : lang === 'bn' ? 'শীঘ্রই' : 'TBA'}</span>
                </p>
              </div>
              <div className="col-span-2 rounded-xl border border-white/[0.08] bg-[#0B0B11] px-3.5 py-2.5 sm:col-span-1">
                <p className="text-[11px] text-[#888888]">
                  {lang === 'bn' ? 'ন্যূনতম প্রয়োজন' : 'Compatibility'}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  {app.minAndroidVersion || 'Android 8.0+'}
                </p>
              </div>
            </div>
          </div>

          {/* Phone Mockup Preview */}
          <div className="mx-auto w-full max-w-[240px] sm:max-w-[260px]">
            <div className="overflow-hidden rounded-[2rem] border-4 border-[#272736] bg-[#08080C] p-2 shadow-2xl">
              <div className="mx-auto mb-2 h-1.5 w-14 rounded-full bg-white/15" />
              <div className="overflow-hidden rounded-[1.4rem] border border-white/10">
                <img
                  src="/src/assets/images/hero_concert_stage_1798024043224.jpg"
                  alt="POM POM GROUP mobile preview"
                  className="aspect-[9/14] w-full object-cover"
                />
                <div className="bg-[#111118] p-3">
                  <div className="flex items-center gap-2">
                    <img
                      src={logoSrc}
                      alt=""
                      className="h-6 w-6 rounded-md object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-white">{app.appName}</p>
                      <p className="text-[10px] text-[#999999]">
                        {lang === 'bn' ? 'মোবাইল অ্যাপ প্রিভিউ' : 'Mobile App Experience'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {highlights.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.titleEn}
              className="rounded-2xl border border-white/[0.08] bg-[#15151D] p-5"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#ED073B]/15 text-[#FF426B]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                {lang === 'bn' ? item.titleBn : item.titleEn}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#999999]">
                {lang === 'bn' ? item.descBn : item.descEn}
              </p>
            </div>
          );
        })}
      </section>

      {/* Screenshots Showcase */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-white sm:text-2xl">
          {lang === 'bn' ? 'অ্যাপ স্ক্রিনশট প্রিভিউ' : 'App Preview Screenshots'}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {PREVIEW_SHOTS.map((shot) => (
            <div
              key={shot.src}
              className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15151D]"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#0B0B11]">
                <img
                  src={shot.src}
                  alt={lang === 'bn' ? shot.labelBn : shot.labelEn}
                  className="h-full w-full object-cover transition duration-300 hover:scale-105"
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-medium text-white">
                  {lang === 'bn' ? shot.labelBn : shot.labelEn}
                </span>
                <CheckCircle2 className="h-4 w-4 text-[#FF426B]" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Installation Instructions */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#15151D] p-5 sm:p-8">
        <h2 className="text-xl font-bold text-white sm:text-2xl">
          {lang === 'bn' ? 'অ্যান্ড্রয়েডে ইনস্টল করার নির্দেশনা' : 'How to Install on Android'}
        </h2>
        <p className="mt-1.5 text-sm text-[#999999]">
          {hasValidApk
            ? lang === 'bn'
              ? 'নিচের সহজ ৩টি ধাপ অনুসরণ করুন।'
              : 'Follow these 3 quick steps once the APK finishes downloading.'
            : lang === 'bn'
            ? 'অফিসিয়াল APK প্রকাশ হলে নিচের ৩টি ধাপে ইনস্টল করতে পারবেন। এখনই উপরের "হোম স্ক্রিনে যোগ করুন" বাটন থেকে Web App ব্যবহার করুন।'
            : 'Once the official APK is published, follow these 3 steps to install it. Meanwhile, tap "Add to Home Screen" above for an instant app-like shortcut.'}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {installSteps.map((step) => (
            <div
              key={step.num}
              className="rounded-2xl border border-white/[0.08] bg-[#0B0B11] p-5"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ED073B]/20 text-sm font-bold text-[#FF426B]">
                {step.num}
              </div>
              <h3 className="mt-3 text-base font-semibold text-white">
                {lang === 'bn' ? step.titleBn : step.titleEn}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#999999]">
                {lang === 'bn' ? step.descBn : step.descEn}
              </p>
            </div>
          ))}
        </div>

        <p className="mt-5 text-xs text-[#777777]">
          {lang === 'bn' ? 'সর্বশেষ আপডেট:' : 'Last updated:'} {app.updatedAt}
        </p>
      </section>
    </div>
  );
}
