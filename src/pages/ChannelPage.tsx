import { useParams, Link } from 'react-router-dom';
import { Check, ShieldCheck } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { VideoCard } from '../video/VideoCard';
import { formatCompactNumber } from '../utils/format';

export function ChannelPage() {
  const { id } = useParams<{ id: string }>();
  const { channels, videos, subscribedChannelIds, toggleSubscribeChannel } = usePlatform();
  const { lang, t } = useLanguage();

  const channel = channels.find((c) => c.id === id);

  if (!channel) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#15151D] p-12 text-center">
        <p className="text-lg font-semibold text-white">Channel not found</p>
        <Link to="/" className="mt-3 inline-block text-sm text-[#FF426B] hover:underline">
          Back to Home
        </Link>
      </div>
    );
  }

  const channelVideos = videos
    .filter((v) => v.channelId === channel.id && v.status === 'approved')
    .sort((a, b) => (b.createdAt || b.uploadDate).localeCompare(a.createdAt || a.uploadDate));
  const isSubscribed = subscribedChannelIds.includes(channel.id);

  return (
    <div className="space-y-8">
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#15151D]">
        <MediaFrame
          src={channel.bannerUrl}
          alt={channel.name}
          fallbackGradient={channel.accentTone}
          aspectClass="h-44 w-full sm:h-56"
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#15151D] via-black/35 to-transparent" />
        </MediaFrame>

        <div className="flex flex-col gap-5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-start gap-3.5 sm:items-center sm:gap-4">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-base font-bold text-white sm:h-16 sm:w-16 sm:text-xl ${channel.accentTone}`}
            >
              {channel.name.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-bold text-white sm:text-2xl">{channel.name}</h1>
                {channel.verified && <ShieldCheck className="h-4 w-4 shrink-0 text-[#FF426B] sm:h-5 sm:w-5" />}
              </div>
              <p className="text-xs text-[#999999] tabular-nums">
                {channel.handle} · {formatCompactNumber(channel.subscribers, lang)} {t('home.subscribers')} ·{' '}
                {channelVideos.length} {t('home.videos')}
              </p>
              <p className="mt-1.5 max-w-2xl text-xs text-[#CCCCCC] sm:mt-2 sm:text-sm">{channel.description}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleSubscribeChannel(channel.id)}
            className={`inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold transition-colors sm:w-auto ${
              isSubscribed
                ? 'border border-white/15 bg-white/10 text-white'
                : 'bg-gradient-to-r from-[#ED073B] to-[#FF426B] text-white crimson-glow-sm'
            }`}
          >
            {isSubscribed && <Check className="h-4 w-4" />}
            {isSubscribed ? t('video.subscribed') : t('video.subscribe')}
          </button>
        </div>
      </div>

      <section>
        <h2 className="mb-5 text-xl font-bold text-white">
          {lang === 'bn' ? 'চ্যানেলের ভিডিওসমূহ' : 'Channel Releases'}
        </h2>
        {channelVideos.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-[#15151D] p-10 text-center text-sm text-[#999999]">
            {t('common.empty')}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {channelVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
