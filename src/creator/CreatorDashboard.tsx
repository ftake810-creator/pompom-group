import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Clapperboard,
  Crown,
  DollarSign,
  Film,
  MessageSquare,
  PlusCircle,
  Tv,
  Upload,
} from 'lucide-react';
import { PaymentCard } from '../components/PaymentCard';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { formatCompactNumber, formatCurrencyBdt } from '../utils/format';
import type { AccessType } from '../types';

type CreatorTab = 'overview' | 'create' | 'upload' | 'videos' | 'comments' | 'earnings' | 'plans';

export function CreatorDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as CreatorTab | null) ?? 'overview';
  const [activeTab, setActiveTab] = useState<CreatorTab>(initialTab);
  const navigate = useNavigate();

  const { user } = useAuth();
  const { lang } = useLanguage();
  const {
    videos,
    channels,
    comments,
    categories,
    plans,
    transactions,
    createChannel,
    uploadVideo,
  } = usePlatform();

  // Channel creation form state
  const [chName, setChName] = useState('');
  const [chHandle, setChHandle] = useState('');
  const [chDesc, setChDesc] = useState('');
  const [chConsent, setChConsent] = useState(false);

  // Video upload form state
  const [vTitleEn, setVTitleEn] = useState('');
  const [vTitleBn, setVTitleBn] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vCategory, setVCategory] = useState(categories[0]?.slug ?? 'bengali');
  const [vAccess, setVAccess] = useState<AccessType>('free');
  const [vPrice, setVPrice] = useState(299);
  const [vConsent, setVConsent] = useState(false);
  const [vAgeRestricted, setVAgeRestricted] = useState(false);

  const primaryChannel = channels[0];
  const creatorVideos = videos.filter((v) => v.channelId === primaryChannel?.id || v.status === 'pending');
  const totalViews = creatorVideos.reduce((acc, v) => acc + v.views, 0);
  const totalLikes = creatorVideos.reduce((acc, v) => acc + v.likes, 0);
  const creatorSales = transactions.filter((t) => t.type === 'sale');
  const totalNet = creatorSales.reduce((acc, t) => acc + t.netBdt, 0);

  const selectTab = (tab: CreatorTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chConsent) return;
    createChannel({
      ownerId: user?.id ?? 'preview-creator',
      name: chName.trim(),
      handle: chHandle.trim().startsWith('@') ? chHandle.trim() : `@${chHandle.trim()}`,
      description: chDesc.trim(),
      accentTone: 'from-[#ED073B] to-[#3B0816]',
      consentDeclared: chConsent,
    });
    setChName('');
    setChHandle('');
    setChDesc('');
    setChConsent(false);
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vConsent) return;
    uploadVideo({
      titleEn: vTitleEn.trim(),
      titleBn: vTitleBn.trim() || vTitleEn.trim(),
      descriptionEn: vDesc.trim(),
      descriptionBn: vDesc.trim(),
      fallbackGradient: 'from-[#3B0816] via-[#15151D] to-[#08080C]',
      durationSec: 640,
      categorySlug: vCategory,
      channelId: primaryChannel?.id ?? 'ch-1',
      creatorName: primaryChannel?.name ?? 'Creator Studio',
      hd: true,
      qualityOptions: ['1080p HD', '720p'],
      accessType: vAccess,
      priceBdt: vAccess === 'premium' ? vPrice : undefined,
      downloadAllowed: vAccess !== 'premium',
      ageRestricted: vAgeRestricted,
      adGroupId: vAccess === 'ad_gated' ? 'grp-standard' : undefined,
      consentDeclared: vConsent,
      protectedStreamRequired: vAccess !== 'free',
    });
    setVTitleEn('');
    setVTitleBn('');
    setVDesc('');
    setVConsent(false);
    selectTab('videos');
  };

  const tabs: { id: CreatorTab; label: string; icon: typeof Clapperboard }[] = [
    { id: 'overview', label: 'Analytics', icon: BarChart3 },
    { id: 'create', label: 'Create Channel', icon: Tv },
    { id: 'upload', label: 'Upload Video', icon: Upload },
    { id: 'videos', label: 'Manage Videos', icon: Film },
    { id: 'comments', label: 'Comments', icon: MessageSquare },
    { id: 'earnings', label: 'Earnings', icon: DollarSign },
    { id: 'plans', label: 'Creator Plans', icon: Crown },
  ];

  // Clean sparkline bars for creator views
  const chartBars = [38, 52, 46, 71, 64, 88, 94];
  const chartDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-gradient-to-r from-[#240B14] to-[#15151D] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF426B]">
            <Clapperboard className="h-4 w-4" />
            Creator Studio
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
            {primaryChannel?.name ?? 'Your Creator Workspace'}
          </h1>
          <p className="mt-1 text-xs text-[#CCCCCC]">
            Monthly creator memberships require verified backend payment before activation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => selectTab('upload')}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-5 py-2.5 text-sm font-semibold text-white crimson-glow-sm"
        >
          <PlusCircle className="h-4 w-4" />
          Upload Video
        </button>
      </div>

      {/* Horizontal responsive tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#ED073B] text-white'
                  : 'border border-white/[0.08] bg-[#15151D] text-[#BBBBBB] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#15151D] p-5">
              <p className="text-xs text-[#999999]">Total Views</p>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {formatCompactNumber(totalViews, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#15151D] p-5">
              <p className="text-xs text-[#999999]">Total Likes</p>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {formatCompactNumber(totalLikes, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#15151D] p-5">
              <p className="text-xs text-[#999999]">Subscribers</p>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                {formatCompactNumber(primaryChannel?.subscribers ?? 0, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#15151D] p-5">
              <p className="text-xs text-[#999999]">Net Earnings</p>
              <p className="mt-2 text-2xl font-bold text-[#FF426B] tabular-nums">
                {formatCurrencyBdt(totalNet, lang)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#15151D] p-4 sm:p-6">
            <h2 className="text-base font-semibold text-white">Weekly Audience Momentum (Demo)</h2>
            <div className="mt-6 flex h-48 items-end gap-3 sm:gap-6">
              {chartBars.map((val, idx) => (
                <div key={chartDays[idx]} className="flex flex-1 flex-col items-center gap-2">
                  <div className="relative flex h-36 w-full items-end overflow-hidden rounded-lg bg-[#0D0D14]">
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-[#ED073B] to-[#FF426B] transition-all duration-500"
                      style={{ height: `${val}%` }}
                    />
                  </div>
                  <span className="text-xs text-[#999999]">{chartDays[idx]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'create' && (
        <form
          onSubmit={handleCreateChannel}
          className="max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:p-6"
        >
          <h2 className="text-lg font-semibold text-white">Apply for a Creator Channel</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Channel Name</label>
              <input
                type="text"
                required
                value={chName}
                onChange={(e) => setChName(e.target.value)}
                placeholder="e.g. Bengal Cinema House"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Channel Handle</label>
              <input
                type="text"
                required
                value={chHandle}
                onChange={(e) => setChHandle(e.target.value)}
                placeholder="@bengalcinema"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
              Channel Description
            </label>
            <textarea
              rows={4}
              required
              value={chDesc}
              onChange={(e) => setChDesc(e.target.value)}
              placeholder="Describe the videos and audience focus of your channel..."
              className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
            />
          </div>
          <label className="flex items-start gap-2.5 text-xs text-[#CCCCCC]">
            <input
              type="checkbox"
              required
              checked={chConsent}
              onChange={(e) => setChConsent(e.target.checked)}
              className="mt-0.5 accent-[#ED073B]"
            />
            <span>
              I confirm content ownership, participant consent compliance, and strict adherence to
              the prohibition against minors and non-consensual material.
            </span>
          </label>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[#ED073B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#FF426B]"
          >
            Submit Channel Application
          </button>
        </form>
      )}

      {activeTab === 'upload' && (
        <form
          onSubmit={handleUpload}
          className="max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:p-6"
        >
          <h2 className="text-lg font-semibold text-white">Submit New Video</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Title (English)</label>
              <input
                type="text"
                required
                value={vTitleEn}
                onChange={(e) => setVTitleEn(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Title (Bengali)</label>
              <input
                type="text"
                value={vTitleBn}
                onChange={(e) => setVTitleBn(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Description</label>
            <textarea
              rows={3}
              required
              value={vDesc}
              onChange={(e) => setVDesc(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Category</label>
              <select
                value={vCategory}
                onChange={(e) => setVCategory(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {lang === 'bn' ? c.nameBn : c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Access Mode</label>
              <select
                value={vAccess}
                onChange={(e) => setVAccess(e.target.value as AccessType)}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              >
                <option value="free">Free</option>
                <option value="ad_gated">5-Ad Unlock Protected</option>
                <option value="premium">Premium Paid</option>
              </select>
            </div>
            {vAccess === 'premium' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Price (BDT)</label>
                <input
                  type="number"
                  min={50}
                  value={vPrice}
                  onChange={(e) => setVPrice(Number(e.target.value))}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white tabular-nums focus:border-[#ED073B]/70 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0D0D14] px-3.5 py-2.5 text-xs leading-relaxed text-[#BBBBBB]">
            {lang === 'bn'
              ? 'অটোমেটিক বিজ্ঞাপন সিস্টেম: প্রতিটি আপলোড করা ভিডিওতে প্ল্যাটফর্মের ১১টি বিজ্ঞাপন লিংক থেকে স্বয়ংক্রিয়ভাবে ৫টি ইউনিক বিজ্ঞাপন লিংক যুক্ত হবে।'
              : 'Automatic ads: 5 unique advertisement links are randomly assigned from the 11 configured platform URLs when you submit this video — no manual URL input required.'}
          </div>

          <div className="space-y-2.5 pt-1 text-xs text-[#CCCCCC]">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={vAgeRestricted}
                onChange={(e) => setVAgeRestricted(e.target.checked)}
                className="accent-[#ED073B]"
              />
              <span>Mark as 18+ age-restricted video</span>
            </label>
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                required
                checked={vConsent}
                onChange={(e) => setVConsent(e.target.checked)}
                className="mt-0.5 accent-[#ED073B]"
              />
              <span>
                I declare full ownership rights and verified consent for every person appearing in
                this video. Uploads enter the administrator approval queue prior to publication.
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-6 py-2.5 text-sm font-semibold text-white crimson-glow-sm"
          >
            Submit Video for Approval
          </button>
        </form>
      )}

      {activeTab === 'videos' && (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D]">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-white/10 text-xs text-[#999999]">
              <tr>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Access</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Views</th>
                <th className="px-4 py-3 font-medium text-right">Likes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {creatorVideos.map((v) => (
                <tr key={v.id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-3 font-medium text-white">{v.titleEn}</td>
                  <td className="px-4 py-3 text-xs text-[#CCCCCC]">
                    {v.accessType === 'premium'
                      ? `Premium (${formatCurrencyBdt(v.priceBdt ?? 0, lang)})`
                      : v.accessType === 'ad_gated'
                        ? '5-Ad Unlock'
                        : 'Free'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={
                        v.status === 'approved'
                          ? 'text-emerald-400'
                          : v.status === 'pending'
                            ? 'text-amber-400'
                            : 'text-[#FF426B]'
                      }
                    >
                      {v.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#CCCCCC] tabular-nums">
                    {formatCompactNumber(v.views, lang)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#CCCCCC] tabular-nums">
                    {formatCompactNumber(v.likes, lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'comments' && (
        <div className="rounded-2xl border border-white/10 bg-[#15151D] divide-y divide-white/[0.06]">
          {comments.map((c) => (
            <div key={c.id} className="p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">{c.authorName}</span>
                <span className="text-[#888888] tabular-nums">{c.createdAt} · {c.status}</span>
              </div>
              <p className="mt-1 text-sm text-[#CCCCCC]">{c.content}</p>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'earnings' && (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D]">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-white/10 text-xs text-[#999999]">
              <tr>
                <th className="px-4 py-3 font-medium">Transaction</th>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Gross</th>
                <th className="px-4 py-3 font-medium text-right">Creator Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {creatorSales.map((trx) => (
                <tr key={trx.id}>
                  <td className="px-4 py-3 font-mono text-xs text-white">{trx.id}</td>
                  <td className="px-4 py-3 text-xs text-[#999999] tabular-nums">{trx.timestamp}</td>
                  <td className="px-4 py-3 text-xs text-emerald-400">{trx.status}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#CCCCCC] tabular-nums">
                    {formatCurrencyBdt(trx.grossBdt, lang)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-white tabular-nums">
                    {formatCurrencyBdt(trx.netBdt, lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'plans' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <PaymentCard
              key={p.id}
              plan={p}
              onSelect={(selected) => navigate(`/purchase/${selected.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
