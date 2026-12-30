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
  ImagePlus,
  Smartphone,
  Users,
} from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { PaymentCard } from '../components/PaymentCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { VideoCard } from '../video/VideoCard';
import { formatCompactNumber, formatCurrencyBdt } from '../utils/format';
import { isSafeImageSrc } from '../utils/media';

export function HomePage() {
  const { videos, isCatalogLoading, categories, channels, plans, siteSettings } = usePlatform();
  const { lang, t } = useLanguage();
  const navigate = useNavigate();
  const [heroIndex, setHeroIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState('all');

  const approvedVideos = useMemo(
    () => videos.filter((v) => v.status === 'approved'),
    [videos]
  );

  const activeBanners = useMemo(
    () => (siteSettings.banners ?? []).filter((b) => b.active && isSafeImageSrc(b.imageUrl)),
    [siteSettings.banners]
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

  const filteredPosts = useMemo(() => {
    const byNewest = (a: (typeof approvedVideos)[number], b: (typeof approvedVideos)[number]) =>
      (b.createdAt || b.uploadDate).localeCompare(a.createdAt || a.uploadDate);
    if (activeCategory === 'all') return [...approvedVideos].sort(byNewest).slice(0, 8);
    if (activeCategory === 'trending') {
      return [...approvedVideos]
        .sort((a, b) => b.views - a.views || byNewest(a, b))
        .slice(0, 8);
    }
    if (activeCategory === 'premium') {
      return approvedVideos
        .filter((v) => v.categorySlug === 'premium' || v.accessType === 'premium')
        .sort(byNewest)
        .slice(0, 8);
    }
    return approvedVideos
      .filter((v) => v.categorySlug === activeCategory)
      .sort(byNewest)
      .slice(0, 8);
  }, [approvedVideos, activeCategory]);

  const latestVideos = useMemo(
    () =>
      [...approvedVideos]
        .sort((a, b) => (b.createdAt || b.uploadDate).localeCompare(a.createdAt || a.uploadDate))
        .slice(0, 4),
    [approvedVideos]
  );

  const mostViewedVideos = useMemo(
    () =>
      [...approvedVideos]
        .sort(
          (a, b) =>
            b.views - a.views ||
            (b.createdAt || b.uploadDate).localeCompare(a.createdAt || a.uploadDate)
        )
        .slice(0, 4),
    [approvedVideos]
  );

  const premiumVideos = useMemo(
    () =>
      approvedVideos
        .filter((v) => v.accessType === 'premium' || v.categorySlug === 'premium')
        .sort((a, b) => (b.createdAt || b.uploadDate).localeCompare(a.createdAt || a.uploadDate))
        .slice(0, 4),
    [approvedVideos]
  );

  const featuredCreators = useMemo(
    () => channels.filter((c) => c.status === 'active' && c.videosCount > 0).slice(0, 3),
    [channels]
  );

  const heroImage = activeSlide?.bannerUrl || activeSlide?.thumbnailUrl;

  return (
    <div className="space-y-10 sm:space-y-12 md:space-y-14">
      {/* A. Hero Spotlight — Only renders real uploaded featured content or real admin banners */}
      {siteSettings.showHeroSection && activeSlide ? (
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A0F1D] shadow-[0_24px_70px_-24px_rgba(217,4,41,0.35)]">
          <MediaFrame
            src={heroImage}
            alt={lang === 'bn' ? activeSlide.titleBn : activeSlide.titleEn}
            fallbackGradient={activeSlide.fallbackGradient}
            aspectClass="min-h-[340px] sm:min-h-[400px] sm:aspect-[16/8] lg:aspect-[21/9]"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#060912]/95 via-[#060912]/72 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060912] via-[#060912]/25 to-black/35" />

            <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 lg:max-w-3xl lg:justify-center lg:p-12">
              <div key={activeSlide.id} className="animate-fade-up">
                <p className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-wider text-[#FF3B5C] sm:text-xs">
                  <span className="rounded bg-[#FF1E42] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    18+
                  </span>
                  <span>
                    {activeSlide.accessType === 'premium'
                      ? lang === 'bn'
                        ? 'প্রিমিয়াম পোস্ট'
                        : 'Premium Post'
                      : lang === 'bn'
                        ? 'ফিচার্ড পোস্ট'
                        : 'Featured Post'}
                  </span>
                </p>

                <h1 className="mt-2.5 text-2xl font-bold leading-tight tracking-tight text-white text-balance sm:text-4xl lg:text-[44px] lg:leading-[1.08]">
                  {lang === 'bn'
                    ? siteSettings.heroTitleOverrideBn || activeSlide.titleBn
                    : siteSettings.heroTitleOverrideEn || activeSlide.titleEn}
                </h1>

                {activeSlide.descriptionEn && (
                  <p className="mt-2.5 line-clamp-2 max-w-xl text-xs leading-relaxed text-[#CBD5E1] sm:mt-3 sm:text-base">
                    {lang === 'bn' ? activeSlide.descriptionBn : activeSlide.descriptionEn}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:mt-6 sm:gap-3">
                  <Link
                    to={`/video/${activeSlide.id}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-5 py-2.5 text-xs font-semibold text-white transition-transform duration-150 hover:scale-[1.02] sm:min-h-[48px] sm:px-7 sm:text-sm"
                  >
                    <Eye className="h-4 w-4" />
                    {activeSlide.accessType === 'premium' && activeSlide.priceBdt
                      ? `${lang === 'bn' ? 'এখন দেখুন' : 'View Post'} · ${formatCurrencyBdt(activeSlide.priceBdt, lang)}`
                      : lang === 'bn'
                        ? 'পোস্ট দেখুন'
                        : 'View Post'}
                  </Link>
                  <Link
                    to={`/channel/${activeSlide.channelId}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/18 bg-black/45 px-5 py-2.5 text-xs font-medium text-white backdrop-blur-md transition-colors hover:border-[#FF1E42]/60 hover:bg-white/10 sm:min-h-[48px] sm:text-sm"
                  >
                    <span className="max-w-[160px] truncate sm:max-w-none">
                      {activeSlide.creatorName}
                    </span>
                  </Link>
                </div>
              </div>
            </div>

            {heroSlides.length > 1 && (
              <div className="absolute bottom-5 right-6 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md hover:border-[#FF1E42] hover:bg-[#FF1E42]"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md hover:border-[#FF1E42] hover:bg-[#FF1E42]"
                  aria-label="Next slide"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </MediaFrame>
        </section>
      ) : activeBanners.length > 0 ? (
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A0F1D]">
          <Link to={activeBanners[0].linkTo || '/browse'} className="block">
            <MediaFrame
              src={activeBanners[0].imageUrl}
              alt={lang === 'bn' ? activeBanners[0].titleBn : activeBanners[0].titleEn}
              fallbackGradient="from-[#240712] to-[#060912]"
              aspectClass="min-h-[260px] sm:aspect-[21/8]"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-[#060912]/90 via-[#060912]/50 to-transparent" />
              <div className="absolute inset-0 flex flex-col justify-center p-6 sm:p-10">
                <h1 className="max-w-2xl text-2xl font-bold text-white sm:text-4xl">
                  {lang === 'bn' ? activeBanners[0].titleBn : activeBanners[0].titleEn}
                </h1>
                <p className="mt-2 max-w-xl text-xs text-[#CBD5E1] sm:text-sm">
                  {lang === 'bn' ? activeBanners[0].subtitleBn : activeBanners[0].subtitleEn}
                </p>
              </div>
            </MediaFrame>
          </Link>
        </section>
      ) : null}

      {/* Clean Empty Feed when D1 has zero published posts */}
      {!isCatalogLoading && approvedVideos.length === 0 ? (
        <section className="rounded-3xl border border-[#1B253A] bg-gradient-to-br from-[#0D1324] via-[#0A0F1D] to-[#060912] px-6 py-16 text-center sm:px-10 sm:py-20">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D90429]/15 text-[#FF1E42]">
            <ImagePlus className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white sm:text-3xl">
            {lang === 'bn'
              ? 'কোনো প্রকাশিত পোস্ট এখনও নেই'
              : 'No published posts yet'}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#94A3B8]">
            {lang === 'bn'
              ? 'POM POM GROUP এখন একটি পরিষ্কার নতুন ফিডের জন্য প্রস্তুত। নতুন ইমেজ পোস্ট আপলোড করলে তা এখানে দেখা যাবে।'
              : 'POM POM GROUP is ready with a clean feed. Once creators or the administrator publish an image post, it will appear right here.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/creator?tab=upload"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 text-sm font-semibold text-white"
            >
              <Clapperboard className="h-4 w-4" />
              {lang === 'bn' ? 'ক্রিয়েটর স্টুডিও' : 'Open Creator Studio'}
            </Link>
            <Link
              to="/download"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#1B253A] bg-[#0A0F1D] px-6 text-sm font-semibold text-[#CBD5E1] hover:text-white"
            >
              <Download className="h-4 w-4" />
              {lang === 'bn' ? 'ডাউনলোড অ্যাপ' : 'Download App'}
            </Link>
          </div>
        </section>
      ) : null}

      {/* B. Category Filter Strip (no fake imagery) */}
      {approvedVideos.length > 0 && enabledCategories.length > 0 && (
        <section aria-label={t('home.categoriesTitle')} className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Flame className="h-5 w-5 text-[#FF1E42]" />
              {lang === 'bn' ? 'ক্যাটাগরি' : 'Browse Categories'}
            </h2>
            <Link
              to="/browse"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                activeCategory === 'all'
                  ? 'bg-gradient-to-r from-[#D90429] to-[#FF1E42] text-white'
                  : 'border border-[#1B253A] bg-[#0A0F1D] text-[#CBD5E1] hover:border-white/25 hover:text-white'
              }`}
            >
              {lang === 'bn' ? 'সকল' : 'All'} ({approvedVideos.length})
            </button>
            {enabledCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.slug)}
                className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  activeCategory === cat.slug
                    ? 'bg-gradient-to-r from-[#D90429] to-[#FF1E42] text-white'
                    : 'border border-[#1B253A] bg-[#0A0F1D] text-[#CBD5E1] hover:border-white/25 hover:text-white'
                }`}
              >
                {lang === 'bn' ? cat.nameBn : cat.nameEn}
                {cat.videoCount > 0 ? ` (${cat.videoCount})` : ''}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* C. Featured / Filtered Posts */}
      {approvedVideos.length > 0 && siteSettings.showTrendingSection && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Flame className="h-5 w-5 text-[#FF1E42]" />
              {activeCategory === 'all'
                ? lang === 'bn'
                  ? 'সাম্প্রতিক পোস্টসমূহ'
                  : 'Featured Posts'
                : lang === 'bn'
                  ? categories.find((c) => c.slug === activeCategory)?.nameBn ?? 'Posts'
                  : categories.find((c) => c.slug === activeCategory)?.nameEn ?? 'Posts'}
            </h2>
            <Link
              to={activeCategory === 'all' ? '/browse' : `/category/${activeCategory}`}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {filteredPosts.length === 0 ? (
            <div className="rounded-2xl border border-[#1B253A] bg-[#0A0F1D] px-6 py-10 text-center text-sm text-[#94A3B8]">
              {lang === 'bn'
                ? 'এই ক্যাটাগরিতে এখনও কোনো পোস্ট নেই।'
                : 'No posts in this category yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {filteredPosts.map((v) => (
                <VideoCard key={v.id} video={v} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* D. Latest Posts */}
      {siteSettings.showLatestSection && latestVideos.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Clock className="h-5 w-5 text-[#FF3B5C]" />
              {lang === 'bn' ? 'সর্বশেষ পোস্ট' : 'Latest Posts'}
            </h2>
            <Link
              to="/browse?sort=latest"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white"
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

      {/* E. Most Viewed Posts */}
      {siteSettings.showMostViewedSection && mostViewedVideos.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Eye className="h-5 w-5 text-[#FF3B5C]" />
              {lang === 'bn' ? 'সর্বাধিক দেখা পোস্ট' : 'Most Viewed'}
            </h2>
            <Link
              to="/browse?sort=views"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white"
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

      {/* F. Premium Posts */}
      {siteSettings.showPremiumSection && premiumVideos.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-4 sm:mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Crown className="h-5 w-5 text-[#FF1E42]" />
              {t('home.premiumTitle')}
            </h2>
            <Link
              to="/category/premium"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#FF3B5C] transition-colors hover:text-white"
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

      {/* G. Creators (only shown when real creators have published posts) */}
      {siteSettings.showCreatorsSection && featuredCreators.length > 0 && (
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
                className="group overflow-hidden rounded-2xl border border-[#1B253A] bg-[#0A0F1D] transition-colors hover:border-[#FF1E42]/50"
              >
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-base font-semibold text-white transition-colors group-hover:text-[#FF3B5C]">
                      {creator.name}
                    </h3>
                    {creator.verified && (
                      <span className="shrink-0 text-xs font-medium text-[#FF3B5C]">
                        {lang === 'bn' ? 'ভেরিফায়েড' : 'Verified'}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">{creator.handle}</p>
                  <div className="mt-4 flex items-center gap-2 text-xs text-[#CBD5E1] tabular-nums">
                    <span>
                      {creator.videosCount} {lang === 'bn' ? 'পোস্ট' : 'posts'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {formatCompactNumber(creator.totalViews, lang)}{' '}
                      {lang === 'bn' ? 'ভিউ' : 'views'}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* H. Creator Plans */}
      {plans.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
              <Crown className="h-5 w-5 text-[#FF1E42]" />
              {lang === 'bn' ? 'ক্রিয়েটর প্ল্যানসমূহ' : 'Creator Plans'}
            </h2>
            <Link
              to="/creator?tab=plans"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#FF3B5C] hover:text-white"
            >
              {t('home.seePlans')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((plan) => (
              <PaymentCard
                key={plan.id}
                plan={plan}
                onSelect={(selected) => navigate(`/purchase/${selected.id}`)}
              />
            ))}
          </div>
        </section>
      )}

      {/* I. Download App Section */}
      <section className="relative overflow-hidden rounded-3xl border border-[#1B253A] bg-gradient-to-br from-[#190C16] via-[#0A0F1D] to-[#060912] p-5 sm:p-8">
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <img
              src={isSafeImageSrc(siteSettings.logoImageUrl) ? siteSettings.logoImageUrl! : '/pwa-192x192.png'}
              alt={siteSettings.siteName}
              className="h-14 w-14 shrink-0 rounded-2xl border border-white/15 object-cover sm:h-16 sm:w-16"
            />
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF3B5C]">
                <Smartphone className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'মোবাইল অ্যাপ অভিজ্ঞতা' : 'Mobile App Experience'}
              </p>
              <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                {lang === 'bn'
                  ? 'POM POM GROUP অ্যাপ ডাউনলোড করুন'
                  : 'Download the POM POM GROUP App'}
              </h2>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#94A3B8] sm:text-sm">
                {lang === 'bn'
                  ? 'হোম স্ক্রিনে দ্রুত Web App যোগ করুন অথবা অফিসিয়াল Android APK আপডেট দেখুন।'
                  : 'Add our fast Web App directly to your home screen or check the official Android APK release.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              to="/download"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Download className="h-4 w-4" />
              {lang === 'bn' ? 'ডাউনলোড অ্যাপ' : 'Download App'}
            </Link>
            <PWAInstallButton variant="secondary" className="min-h-[44px]" />
          </div>
        </div>
      </section>
    </div>
  );
}
