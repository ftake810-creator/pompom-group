import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { VideoCard } from '../video/VideoCard';

export function CategoryPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { videos, categories } = usePlatform();
  const { lang, t } = useLanguage();

  const initialQuery = searchParams.get('q') ?? '';
  const initialSort = searchParams.get('sort') ?? 'latest';
  const [localQuery, setLocalQuery] = useState(initialQuery);
  const [sortBy, setSortBy] = useState(initialSort);
  const [accessFilter, setAccessFilter] = useState<'all' | 'free' | 'ad_gated' | 'premium'>('all');

  const category = categories.find((c) => c.slug === slug);

  const filteredVideos = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    const byNewest = (a: (typeof videos)[number], b: (typeof videos)[number]) =>
      (b.createdAt || b.uploadDate).localeCompare(a.createdAt || a.uploadDate);
    return videos
      .filter((v) => v.status === 'approved')
      .filter((v) => {
        if (!slug || slug === 'all' || slug === 'trending') return true;
        if (slug === 'premium') return v.categorySlug === 'premium' || v.accessType === 'premium';
        return v.categorySlug === slug;
      })
      .filter((v) => (accessFilter === 'all' ? true : v.accessType === accessFilter))
      .filter((v) => {
        if (!q) return true;
        return (
          v.titleEn.toLowerCase().includes(q) ||
          v.titleBn.toLowerCase().includes(q) ||
          v.creatorName.toLowerCase().includes(q) ||
          v.categorySlug.toLowerCase().includes(q) ||
          (v.descriptionEn || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'views') return b.views - a.views || byNewest(a, b);
        if (sortBy === 'likes') return b.likes - a.likes || byNewest(a, b);
        if (slug === 'trending') return b.views - a.views || byNewest(a, b);
        return byNewest(a, b);
      });
  }, [videos, slug, accessFilter, localQuery, sortBy]);

  const heading = category
    ? lang === 'bn'
      ? category.nameBn
      : category.nameEn
    : lang === 'bn'
      ? 'সকল ভিডিও অন্বেষণ'
      : 'Browse All Videos';

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">{heading}</h1>
          <p className="mt-1.5 text-sm text-[#999999]">
            {category
              ? lang === 'bn'
                ? category.descriptionBn
                : category.descriptionEn
              : lang === 'bn'
                ? 'ক্যাটাগরি, অ্যাক্সেস টাইপ ও জনপ্রিয়তা অনুযায়ী ভিডিও খুঁজুন।'
                : 'Filter releases by keyword, access tier, and popularity.'}
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <div className="relative col-span-2 flex items-center sm:w-56">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#888888]" />
            <input
              type="search"
              value={localQuery}
              onChange={(e) => {
                setLocalQuery(e.target.value);
                setSearchParams(e.target.value ? { q: e.target.value, sort: sortBy } : { sort: sortBy });
              }}
              placeholder={lang === 'bn' ? 'ফিল্টার...' : 'Filter videos...'}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#15151D] pl-9 pr-3 text-sm text-white placeholder-[#777777] focus:border-[#ED073B]/70 focus:outline-none"
            />
          </div>

          <select
            value={accessFilter}
            onChange={(e) => setAccessFilter(e.target.value as typeof accessFilter)}
            className="h-10 w-full rounded-xl border border-white/10 bg-[#15151D] px-3 text-xs font-medium text-white focus:border-[#ED073B]/70 focus:outline-none sm:w-auto"
          >
            <option value="all">{lang === 'bn' ? 'সকল অ্যাক্সেস' : 'All Access'}</option>
            <option value="free">{t('video.free')}</option>
            <option value="ad_gated">{t('video.adProtected')}</option>
            <option value="premium">{t('video.premium')}</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-10 w-full rounded-xl border border-white/10 bg-[#15151D] px-3 text-xs font-medium text-white focus:border-[#ED073B]/70 focus:outline-none sm:w-auto"
          >
            <option value="latest">{lang === 'bn' ? 'সর্বশেষ' : 'Latest'}</option>
            <option value="views">{lang === 'bn' ? 'সর্বাধিক ভিউ' : 'Most Viewed'}</option>
            <option value="likes">{lang === 'bn' ? 'সর্বাধিক লাইক' : 'Most Liked'}</option>
          </select>
        </div>
      </div>

      {filteredVideos.length === 0 ? (
        <div className="cinema-card rounded-2xl px-6 py-16 text-center">
          <p className="text-sm text-[#9C9CA8]">{t('common.empty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {filteredVideos.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}
    </div>
  );
}
