import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Crown,
  Download,
  Flame,
  Play,
  Smartphone,
  Users,
} from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { VideoCard } from '../video/VideoCard';
import { formatCompactNumber, formatCurrencyBdt, formatDuration } from '../utils/format';
import { isSafeImageSrc } from '../utils/media';

export function HomePage() {
  const { videos, categories, channels, siteSettings } = usePlatform();
  const { lang, t } = useLanguage();
  const [heroIndex, setHeroIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState('all');

  const approvedVideos = useMemo(
    () => videos.filter((v) => v.status === 'approved'),
    [videos]
  );

  const heroSlides = useMemo(() => {
    const featured = approvedVideos.filter((v) => v.featuredHero);
    return featured.length > 0 ? featured : approvedVideos.slice(0, 3);
  }, [approvedVideos]);

  const safeHeroIndex = heroSlides.length > 0 ? heroIndex % heroSlides.length : 0;
  const activeSlide = heroSlides[safeHeroIndex];

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const trendingVideos = useMemo(() => {
    const list = approvedVideos.filter((v) => v.trending);
    return activeCategory === 'all'
      ? list.slice(0, 4)
      : approvedVideos.filter((v) => v.categorySlug === activeCategory).slice(0, 4);
  }, [approvedVideos, activeCategory]);

  const latestVideos = useMemo(
    () =>
      [...approvedVideos]
        .sort((a, b) => b.uploadDate.localeCompare(a.uploadDate))
        .slice(0, 4),
    [approvedVideos]
  );

  const mostViewedVideos = useMemo(
    () => [...approvedVideos].sort((a, b) => b.views - a.views).slice(0, 4),
    [approvedVideos]
  );

  const premiumVideos = useMemo(
    () => approvedVideos.filter((v) => v.accessType === 'premium').slice(0, 4),
    [approvedVideos]
  );

  const featuredCreators = useMemo(
    () => channels.filter((c) => c.status === 'active').slice(0, 4),
    [channels]
  );

  return (
    <div className="space-y-12 md:space-y-14">
      {/* A. Hero Banner Carousel */}
      {siteSettings.showHeroSection && activeSlide && (
        <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#15151D]">
          <MediaFrame
            src={activeSlide.bannerUrl || activeSlide.thumbnailUrl}
            alt={lang === 'bn' ? activeSlide.titleBn : activeSlide.titleEn}
            fallbackGradient={activeSlide.fallbackGradient}
            aspectClass="min-h-[340px] sm:min-h-0 sm:aspect-[16/8] lg:aspect-[21/9]"
          >
            {/* Measured cinematic scrim for crisp text legibility */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#08080C]/95 via-[#08080C]/75 to-[#08080C]/20" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08080C] via-[#08080C]/30 to-black/30" />

            <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-8 lg:max-w-3xl lg:justify-center lg:p-12">
              <div key={activeSlide.id} className="animate-fade-up">
                <p className="text-[11px] font-semibold tracking-wider text-[#FF426B] sm:text-xs">
                  {activeSlide.accessType === 'premium'
                    ? lang === 'bn'
                      ? 'প্রিমিয়াম ফিচার্ড রিলিজ'
                      : 'Premium Featured Release'
                    : lang === 'bn'
                      ? 'ফিচার্ড ভিডিও'
                      : 'Featured Release'}
                  {' · '}
                  <span className="font-mono text-[#CCCCCC] tabular-nums">
                    {formatDuration(activeSlide.durationSec)}
                  </span>
                </p>

                <h1 className="mt-2 text-xl font-bold leading-snug text-white text-balance sm:mt-2.5 sm:text-4xl sm:leading-tight lg:text-[42px]">
                  {lang === 'bn'
                    ? siteSettings.heroTitleOverrideBn || activeSlide.titleBn
                    : siteSettings.heroTitleOverrideEn || activeSlide.titleEn}
                </h1>

                <p className="mt-2 line-clamp-2 max-w-xl text-xs leading-relaxed text-[#CCCCCC] sm:mt-3 sm:text-base">
                  {lang === 'bn' ? activeSlide.descriptionBn : activeSlide.descriptionEn}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
                  <Link
                    to={`/video/${activeSlide.id}`}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-4 py-2 text-xs font-semibold text-white transition-transform hover:scale-[1.02] active:scale-[0.99] crimson-glow sm:min-h-[44px] sm:px-6 sm:py-2.5 sm:text-sm"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {activeSlide.accessType === 'premium' && activeSlide.priceBdt
                      ? `${t('home.watchNow')} · ${formatCurrencyBdt(activeSlide.priceBdt, lang)}`
                      : t('home.watchNow')}
                  </Link>
                  <Link
                    to={`/channel/${activeSlide.channelId}`}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-4 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/15 sm:min-h-[44px] sm:px-5 sm:py-2.5 sm:text-sm"
                  >
                    <span className="max-w-[140px] truncate sm:max-w-none">{activeSlide.creatorName}</span>
                  </Link>
                </div>

                {/* Mobile non-overlapping carousel controls */}
                {heroSlides.length > 1 && (
                  <div className="mt-3.5 flex items-center gap-2 sm:hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-[#ED073B]"
                      aria-label="Previous slide"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="min-w-[38px] text-center font-mono text-[11px] text-[#DDDDDD] tabular-nums">
                      {safeHeroIndex + 1} / {heroSlides.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-[#ED073B]"
                      aria-label="Next slide"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop/Tablet Carousel Controls */}
            {heroSlides.length > 1 && (
              <div className="absolute right-6 bottom-6 hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-[#ED073B]"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="min-w-[44px] text-center font-mono text-xs text-[#DDDDDD] tabular-nums">
                  {safeHeroIndex + 1} / {heroSlides.length}
                </span>
                <button
                  type="button"
                  onClick={() => setHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-[#ED073B]"
                  aria-label="Next slide"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )}
          </MediaFrame>
        </section>
      )}

      {/* G. Interactive Categories Bar */}
      <section aria-label={t('home.categoriesTitle')}>
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === 'all'
                ? 'bg-[#ED073B] text-white'
                : 'border border-white/[0.08] bg-[#15151D] text-[#CCCCCC] hover:bg-white/10 hover:text-white'
            }`}
          >
            {lang === 'bn' ? 'সকল' : 'All'}
          </button>
          {categories
            .filter((c) => c.enabled)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.slug)}
                className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeCategory === cat.slug
                    ? 'bg-[#ED073B] text-white'
                    : 'border border-white/[0.08] bg-[#15151D] text-[#CCCCCC] hover:bg-white/10 hover:text-white'
                }`}
              >
                {lang === 'bn' ? cat.nameBn : cat.nameEn}
              </button>
            ))}
        </div>
      </section>

      {/* B. Trending Videos */}
      {siteSettings.showTrendingSection && (
        <section>
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2.5 text-xl font-bold text-white sm:text-2xl">
              <Flame className="h-5 w-5 text-[#FF426B]" />
              {activeCategory === 'all'
                ? t('home.trendingTitle')
                : lang === 'bn'
                  ? categories.find((c) => c.slug === activeCategory)?.nameBn ?? t('home.trendingTitle')
                  : categories.find((c) => c.slug === activeCategory)?.nameEn ?? t('home.trendingTitle')}
            </h2>
            <Link
              to={activeCategory === 'all' ? '/category/trending' : `/category/${activeCategory}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF426B] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {trendingVideos.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#15151D] px-6 py-12 text-center text-sm text-[#999999]">
              {t('common.empty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {trendingVideos.map((v) => (
                <VideoCard key={v.id} video={v} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* C. Latest Videos */}
      {siteSettings.showLatestSection && (
        <section>
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white sm:text-2xl">{t('home.latestTitle')}</h2>
            <Link
              to="/browse?sort=latest"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF426B] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {latestVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        </section>
      )}

      {/* D. Most Viewed Videos */}
      {siteSettings.showMostViewedSection && (
        <section>
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white sm:text-2xl">{t('home.mostViewedTitle')}</h2>
            <Link
              to="/browse?sort=views"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF426B] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {mostViewedVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        </section>
      )}

      {/* E. Featured Creators */}
      {siteSettings.showCreatorsSection && (
        <section>
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2.5 text-xl font-bold text-white sm:text-2xl">
              <Users className="h-5 w-5 text-[#FF426B]" />
              {t('home.featuredCreators')}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredCreators.map((creator) => (
              <Link
                key={creator.id}
                to={`/channel/${creator.id}`}
                className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15151D] transition-colors hover:border-[#ED073B]/45"
              >
                <MediaFrame
                  src={creator.bannerUrl}
                  alt={creator.name}
                  fallbackGradient={creator.accentTone}
                  aspectClass="h-28 w-full"
                  imgClassName="group-hover:scale-[1.03]"
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-[#15151D] via-black/30 to-transparent" />
                </MediaFrame>
                <div className="px-5 pb-5 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-base font-semibold text-white group-hover:text-[#FF426B] transition-colors">
                      {creator.name}
                    </h3>
                    {creator.verified && (
                      <span className="shrink-0 text-xs font-medium text-[#FF426B]">
                        {lang === 'bn' ? 'ভেরিফায়েড' : 'Verified'}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#888888]">{creator.handle}</p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#BBBBBB]">
                    {creator.description}
                  </p>
                  <div className="mt-4 flex items-center gap-2 text-xs text-[#999999] tabular-nums">
                    <span>
                      {formatCompactNumber(creator.subscribers, lang)} {t('home.subscribers')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {creator.videosCount} {t('home.videos')}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* F. Premium Videos */}
      {siteSettings.showPremiumSection && premiumVideos.length > 0 && (
        <section>
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2.5 text-xl font-bold text-white sm:text-2xl">
              <Crown className="h-5 w-5 text-[#FF426B]" />
              {t('home.premiumTitle')}
            </h2>
            <Link
              to="/category/premium"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF426B] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {premiumVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile App Download Section */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#1B121C] via-[#15151D] to-[#0C0C12] p-5 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#ED073B]/15 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <img
              src={isSafeImageSrc(siteSettings.logoImageUrl) ? siteSettings.logoImageUrl! : '/pwa-192x192.png'}
              alt={siteSettings.siteName}
              className="h-14 w-14 shrink-0 rounded-2xl border border-white/15 object-cover shadow-lg sm:h-16 sm:w-16"
            />
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF426B]">
                <Smartphone className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'মোবাইল অ্যাপ অভিজ্ঞতা' : 'Mobile App Experience'}
              </p>
              <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                {lang === 'bn' ? 'POM POM GROUP অ্যাপ ডাউনলোড করুন' : 'Download the POM POM GROUP App'}
              </h2>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#B5B5C0] sm:text-sm">
                {lang === 'bn'
                  ? 'হোম স্ক্রিনে দ্রুত Web App যোগ করুন অথবা অফিসিয়াল Android APK আপডেট ও ইনস্টল নির্দেশনা দেখুন।'
                  : 'Add our fast Web App directly to your home screen or check the official Android APK release & install guide.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center shrink-0">
            <Link
              to="/download"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 crimson-glow-sm"
            >
              <Download className="h-4 w-4" />
              {lang === 'bn' ? 'ডাউনলোড অ্যাপ' : 'Download App'}
            </Link>
            <PWAInstallButton variant="secondary" className="min-h-[44px]" />
          </div>
        </div>
      </section>

      {/* H. Promotional Creator Subscription Banner */}
      {siteSettings.showPromoBanner && (
        <section className="relative overflow-hidden rounded-2xl border border-[#ED073B]/35 bg-gradient-to-br from-[#2B0915] via-[#15151D] to-[#0E0E15] p-5 sm:p-10">
          <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF426B]">
                <Clapperboard className="h-4 w-4" />
                {lang === 'bn' ? 'ক্রিয়েটর প্রোগ্রাম' : 'Creator Program'}
              </p>
              <h2 className="mt-2 text-xl font-bold text-white sm:text-3xl text-balance">
                {t('home.promoTitle')}
              </h2>
              <p className="mt-2.5 text-xs leading-relaxed text-[#CCCCCC] sm:mt-3 sm:text-sm">
                {t('home.promoDesc')}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 shrink-0">
              <Link
                to="/creator"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] crimson-glow-sm"
              >
                {t('home.promoCta')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/creator?tab=plans"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/15"
              >
                {t('home.seePlans')}
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
