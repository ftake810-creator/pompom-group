import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock,
  Crown,
  Download,
  Eye,
  Flame,
  Play,
  Smartphone,
  Users,
} from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { PaymentCard } from '../components/PaymentCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { VideoCard } from '../video/VideoCard';
import { formatCompactNumber, formatCurrencyBdt, formatDuration } from '../utils/format';
import { isSafeImageSrc } from '../utils/media';

const HERO_BACKDROPS = [
  '/src/assets/images/hero_velvet_cinema_1798031822405.jpg',
  '/src/assets/images/hero_crimson_lounge_1798031821795.jpg',
  '/src/assets/images/thumb_night_studio_1798031822576.jpg',
];

const CATEGORY_ART = [
  '/src/assets/images/hero_velvet_cinema_1798031822405.jpg',
  '/src/assets/images/hero_crimson_lounge_1798031821795.jpg',
  '/src/assets/images/thumb_night_studio_1798031822576.jpg',
  '/src/assets/images/promo_vip_club_1798031822352.jpg',
  '/src/assets/images/hero_concert_stage_1798024043224.jpg',
  '/src/assets/images/hero_dhaka_night_1798024043194.jpg',
];

export function HomePage() {
  const { videos, categories, channels, plans, siteSettings } = usePlatform();
  const { lang, t } = useLanguage();
  const navigate = useNavigate();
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

  const enabledCategories = useMemo(
    () => categories.filter((c) => c.enabled),
    [categories]
  );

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
    () => channels.filter((c) => c.status === 'active').slice(0, 3),
    [channels]
  );

  const heroImage =
    activeSlide?.bannerUrl ||
    HERO_BACKDROPS[safeHeroIndex % HERO_BACKDROPS.length] ||
    activeSlide?.thumbnailUrl;

  return (
    <div className="space-y-10 sm:space-y-12 md:space-y-14">
      {/* A. Cinematic Hero Banner */}
      {siteSettings.showHeroSection && activeSlide && (
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A0A10] shadow-[0_24px_70px_-24px_rgba(217,4,41,0.4)]">
          <MediaFrame
            src={heroImage}
            alt={lang === 'bn' ? activeSlide.titleBn : activeSlide.titleEn}
            fallbackGradient={activeSlide.fallbackGradient}
            aspectClass="min-h-[380px] sm:min-h-[420px] sm:aspect-[16/8] lg:aspect-[21/9]"
          >
            {/* Rich obsidian-to-crimson cinema scrim */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#050507]/95 via-[#050507]/72 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/25 to-black/35" />
            <div className="pointer-events-none absolute -bottom-16 -left-16 h-64 w-64 rounded-full bg-[#FF1E42]/20 blur-3xl" />

            <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 lg:max-w-3xl lg:justify-center lg:p-12">
              <div key={activeSlide.id} className="animate-fade-up">
                <p className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-wider text-[#FF3B5C] sm:text-xs">
                  <span className="rounded bg-[#FF1E42] px-1.5 py-0.5 text-[10px] font-bold text-white shadow-[0_0_12px_rgba(255,30,66,0.55)]">
                    18+
                  </span>
                  <span>
                    {activeSlide.accessType === 'premium'
                      ? lang === 'bn'
                        ? 'প্রিমিয়াম ফিচার্ড রিলিজ'
                        : 'Premium Featured Release'
                      : lang === 'bn'
                        ? 'ফিচার্ড অ্যাডাল্ট বিনোদন'
                        : 'Featured Adult Entertainment'}
                  </span>
                  <span aria-hidden="true" className="text-white/35">·</span>
                  <span className="font-mono text-[#D4D4DC] tabular-nums">
                    {formatDuration(activeSlide.durationSec)}
                  </span>
                </p>

                <h1 className="mt-2.5 text-2xl font-bold leading-tight tracking-tight text-white text-balance sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
                  {lang === 'bn'
                    ? siteSettings.heroTitleOverrideBn || activeSlide.titleBn
                    : siteSettings.heroTitleOverrideEn || activeSlide.titleEn}
                </h1>

                <p className="mt-2.5 line-clamp-2 max-w-xl text-xs leading-relaxed text-[#CFCFD8] sm:mt-3 sm:text-base">
                  {lang === 'bn' ? activeSlide.descriptionBn : activeSlide.descriptionEn}
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:mt-6 sm:gap-3">
                  <Link
                    to={`/video/${activeSlide.id}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 py-2.5 text-xs font-semibold text-white transition-transform duration-150 hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] crimson-glow sm:min-h-[48px] sm:px-7 sm:text-sm"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {activeSlide.accessType === 'premium' && activeSlide.priceBdt
                      ? `${t('home.watchNow')} · ${formatCurrencyBdt(activeSlide.priceBdt, lang)}`
                      : t('home.watchNow')}
                  </Link>
                  <Link
                    to={`/channel/${activeSlide.channelId}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/18 bg-black/45 px-5 py-2.5 text-xs font-medium text-white backdrop-blur-md transition-colors hover:border-[#FF1E42]/60 hover:bg-white/10 sm:min-h-[48px] sm:text-sm"
                  >
                    <span className="max-w-[140px] truncate sm:max-w-none">{activeSlide.creatorName}</span>
                  </Link>
                </div>

                {/* Mobile carousel controls */}
                {heroSlides.length > 1 && (
                  <div className="mt-4 flex items-center gap-2 sm:hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md hover:bg-[#FF1E42]"
                      aria-label="Previous slide"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div className="flex items-center gap-1.5 px-1">
                      {heroSlides.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === safeHeroIndex ? 'w-5 bg-[#FF1E42]' : 'w-1.5 bg-white/35'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md hover:bg-[#FF1E42]"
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
              <div className="absolute right-6 bottom-6 hidden items-center gap-2.5 sm:flex">
                <div className="mr-1 flex items-center gap-1.5">
                  {heroSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Go to slide ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === safeHeroIndex
                          ? 'w-7 bg-[#FF1E42] shadow-[0_0_12px_rgba(255,30,66,0.85)]'
                          : 'w-2 bg-white/35 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-[#FF1E42] hover:bg-[#FF1E42]"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-[#FF1E42] hover:bg-[#FF1E42]"
                  aria-label="Next slide"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )}
          </MediaFrame>
        </section>
      )}

      {/* B. Hot Categories Visual Cards */}
      {enabledCategories.length > 0 && (
        <section aria-label={t('home.categoriesTitle')} className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Flame className="h-5 w-5 text-[#FF1E42]" />
              {lang === 'bn' ? 'জনপ্রিয় ক্যাটাগরি' : 'Hot Categories'}
            </h2>
            <Link
              to="/browse"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-6">
            {enabledCategories.slice(0, 6).map((cat, idx) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className="group relative h-24 w-36 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#101016] transition-all duration-200 hover:border-[#FF1E42]/60 hover:shadow-[0_10px_24px_-12px_rgba(255,30,66,0.5)] sm:h-28 sm:w-auto"
              >
                <img
                  src={CATEGORY_ART[idx % CATEGORY_ART.length]}
                  alt={lang === 'bn' ? cat.nameBn : cat.nameEn}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/45 to-black/20" />
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <p className="truncate text-sm font-bold text-white group-hover:text-[#FF3B5C] transition-colors">
                    {lang === 'bn' ? cat.nameBn : cat.nameEn}
                  </p>
                  <p className="text-[11px] text-[#C8C8D4] tabular-nums">
                    {cat.videoCount} {t('home.videos')}
                  </p>
                </div>
              </Link>
            ))}
          </div>

          {/* Interactive quick filter pills */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pt-1">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                activeCategory === 'all'
                  ? 'bg-gradient-to-r from-[#D90429] to-[#FF1E42] text-white crimson-glow-sm'
                  : 'border border-white/10 bg-[#111118] text-[#CCCCD6] hover:border-white/25 hover:text-white'
              }`}
            >
              {lang === 'bn' ? 'সকল' : 'All'}
            </button>
            {enabledCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.slug)}
                className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  activeCategory === cat.slug
                    ? 'bg-gradient-to-r from-[#D90429] to-[#FF1E42] text-white crimson-glow-sm'
                    : 'border border-white/10 bg-[#111118] text-[#CCCCD6] hover:border-white/25 hover:text-white'
                }`}
              >
                {lang === 'bn' ? cat.nameBn : cat.nameEn}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* C. Trending / Featured Videos */}
      {siteSettings.showTrendingSection && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Flame className="h-5 w-5 text-[#FF1E42]" />
              {activeCategory === 'all'
                ? t('home.trendingTitle')
                : lang === 'bn'
                  ? categories.find((c) => c.slug === activeCategory)?.nameBn ?? t('home.trendingTitle')
                  : categories.find((c) => c.slug === activeCategory)?.nameEn ?? t('home.trendingTitle')}
            </h2>
            <Link
              to={activeCategory === 'all' ? '/category/trending' : `/category/${activeCategory}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {trendingVideos.length === 0 ? (
            <div className="cinema-card rounded-2xl px-6 py-12 text-center text-sm text-[#9C9CA8]">
              {t('common.empty')}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {trendingVideos.map((v) => (
                <VideoCard key={v.id} video={v} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* D. Latest Videos */}
      {siteSettings.showLatestSection && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Clock className="h-5 w-5 text-[#FF3B5C]" />
              {t('home.latestTitle')}
            </h2>
            <Link
              to="/browse?sort=latest"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {latestVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        </section>
      )}

      {/* E. Most Viewed Videos */}
      {siteSettings.showMostViewedSection && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Eye className="h-5 w-5 text-[#FF3B5C]" />
              {t('home.mostViewedTitle')}
            </h2>
            <Link
              to="/browse?sort=views"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {mostViewedVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        </section>
      )}

      {/* F. Premium Videos */}
      {siteSettings.showPremiumSection && premiumVideos.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Crown className="h-5 w-5 text-[#FF1E42]" />
              {t('home.premiumTitle')}
            </h2>
            <Link
              to="/category/premium"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {premiumVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        </section>
      )}

      {/* G. Premium VIP Membership Showcase */}
      <section className="space-y-6">
        <div className="relative overflow-hidden rounded-3xl border border-[#FF1E42]/35 bg-[#0A0A10] p-6 sm:p-10">
          <img
            src="/src/assets/images/promo_vip_club_1798031822352.jpg"
            alt="POM POM GROUP VIP Membership"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050507]/95 via-[#050507]/75 to-transparent" />
          <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#FF3B5C]">
                <Crown className="h-4 w-4" />
                {lang === 'bn' ? 'ভিআইপি মেম্বারশিপ' : 'VIP Membership Access'}
              </p>
              <h2 className="mt-2 text-2xl font-bold text-white text-balance sm:text-3xl lg:text-4xl">
                {lang === 'bn'
                  ? 'আনলক করুন প্রিমিয়াম ১৮+ অভিজ্ঞতা'
                  : 'Upgrade to Premium 18+ Access'}
              </h2>
              <p className="mt-2.5 text-xs leading-relaxed text-[#CFCFD8] sm:text-sm">
                {lang === 'bn'
                  ? 'বিজ্ঞাপনমুক্ত HD স্ট্রিমিং, এক্সক্লুসিভ ক্রিয়েটর রিলিজ এবং প্রিমিয়াম লাইব্রেরিতে সরাসরি অ্যাক্সেস।'
                  : 'Enjoy exclusive creator releases, ad-free HD streaming, and priority access to our premium library.'}
              </p>
            </div>
            <Link
              to="/creator?tab=plans"
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] crimson-glow"
            >
              <Crown className="h-4 w-4" />
              {t('home.seePlans')}
            </Link>
          </div>
        </div>

        {plans.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((plan) => (
              <PaymentCard
                key={plan.id}
                plan={plan}
                onSelect={(selected) => navigate(`/purchase/${selected.id}`)}
              />
            ))}
          </div>
        )}
      </section>

      {/* H. Featured Creators */}
      {siteSettings.showCreatorsSection && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Users className="h-5 w-5 text-[#FF3B5C]" />
              {t('home.featuredCreators')}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredCreators.map((creator) => (
              <Link
                key={creator.id}
                to={`/channel/${creator.id}`}
                className="cinema-card cinema-card-hover group overflow-hidden rounded-2xl"
              >
                <MediaFrame
                  src={creator.bannerUrl}
                  alt={creator.name}
                  fallbackGradient={creator.accentTone}
                  aspectClass="h-28 w-full"
                  imgClassName="group-hover:scale-[1.05]"
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0F0F15] via-black/35 to-transparent" />
                </MediaFrame>
                <div className="px-5 pb-5 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-base font-semibold text-white group-hover:text-[#FF3B5C] transition-colors">
                      {creator.name}
                    </h3>
                    {creator.verified && (
                      <span className="shrink-0 text-xs font-medium text-[#FF3B5C]">
                        {lang === 'bn' ? 'ভেরিফায়েড' : 'Verified'}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#8D8D9A]">{creator.handle}</p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#BBBBCA]">
                    {creator.description}
                  </p>
                  <div className="mt-4 flex items-center gap-2 text-xs text-[#9C9CA8] tabular-nums">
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

      {/* I. Download App Section */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#190C12] via-[#101016] to-[#08080D] p-5 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#FF1E42]/18 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <img
              src={isSafeImageSrc(siteSettings.logoImageUrl) ? siteSettings.logoImageUrl! : '/pwa-192x192.png'}
              alt={siteSettings.siteName}
              className="h-14 w-14 shrink-0 rounded-2xl border border-white/15 object-cover shadow-[0_0_24px_rgba(255,30,66,0.28)] sm:h-16 sm:w-16"
            />
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF3B5C]">
                <Smartphone className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'মোবাইল অ্যাপ অভিজ্ঞতা' : 'Mobile App Experience'}
              </p>
              <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                {lang === 'bn' ? 'POM POM GROUP অ্যাপ ডাউনলোড করুন' : 'Download the POM POM GROUP App'}
              </h2>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#B8B8C6] sm:text-sm">
                {lang === 'bn'
                  ? 'হোম স্ক্রিনে দ্রুত Web App যোগ করুন অথবা অফিসিয়াল Android APK আপডেট ও ইনস্টল নির্দেশনা দেখুন।'
                  : 'Add our fast Web App directly to your home screen or check the official Android APK release & install guide.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              to="/download"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 crimson-glow-sm"
            >
              <Download className="h-4 w-4" />
              {lang === 'bn' ? 'ডাউনলোড অ্যাপ' : 'Download App'}
            </Link>
            <PWAInstallButton variant="secondary" className="min-h-[44px]" />
          </div>
        </div>
      </section>

      {/* J. Promotional Creator Program Banner */}
      {siteSettings.showPromoBanner && (
        <section className="relative overflow-hidden rounded-3xl border border-[#FF1E42]/30 bg-gradient-to-br from-[#23060E] via-[#101016] to-[#08080D] p-5 sm:p-10">
          <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF3B5C]">
                <Clapperboard className="h-4 w-4" />
                {lang === 'bn' ? 'ক্রিয়েটর প্রোগ্রাম' : 'Creator Program'}
              </p>
              <h2 className="mt-2 text-xl font-bold text-white text-balance sm:text-3xl">
                {t('home.promoTitle')}
              </h2>
              <p className="mt-2.5 text-xs leading-relaxed text-[#CCCCCC] sm:mt-3 sm:text-sm">
                {t('home.promoDesc')}
              </p>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <Link
                to="/creator"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-[1.02] crimson-glow-sm"
              >
                {t('home.promoCta')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/creator?tab=plans"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/15"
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
