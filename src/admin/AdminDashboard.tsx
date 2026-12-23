import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCircle,
  Clapperboard,
  CreditCard,
  Crown,
  Edit3,
  Eye,
  FileText,
  Film,
  Flag,
  FolderKanban,
  Image,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  MonitorPlay,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Tv,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import {
  AdminAdAnalytics,
  AdminAdGroupsManager,
  AdminAdsManager,
  AdminSettingsPanel,
} from './AdminAdsAndSettings';
import {
  AdminBannersAndThumbnails,
  AdminVideoModal,
} from './AdminVideoAndBannerTools';
import { formatCompactNumber, formatCurrencyBdt } from '../utils/format';
import { isSafeImageSrc } from '../utils/media';
import type { UserProfile, VideoItem } from '../types';

type AdminSection =
  | 'overview'
  | 'videos'
  | 'ads'
  | 'branding'
  | 'users'
  | 'settings'
  | 'approvals'
  | 'creators'
  | 'channels'
  | 'ad_groups'
  | 'ad_analytics'
  | 'categories'
  | 'premium'
  | 'plans'
  | 'payments'
  | 'transactions'
  | 'reports'
  | 'comments'
  | 'notifications'
  | 'privacy'
  | 'terms'
  | 'age'
  | 'security';

const CORE_ADMIN_NAV: { id: AdminSection; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'A. Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'videos', label: 'B. Video Management', shortLabel: 'Videos', icon: Film },
  { id: 'ads', label: 'C. Advertisement Management', shortLabel: 'Ads', icon: MonitorPlay },
  { id: 'branding', label: 'D. Banner & Thumbnail', shortLabel: 'Banners', icon: Image },
  { id: 'users', label: 'E. User Management', shortLabel: 'Users', icon: Users },
  { id: 'settings', label: 'F. Website Settings', shortLabel: 'Settings', icon: Settings },
];

const MORE_ADMIN_NAV: { id: AdminSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'approvals', label: 'Video Approvals', icon: CheckCircle },
  { id: 'creators', label: 'Creator Management', icon: Clapperboard },
  { id: 'channels', label: 'Channel Management', icon: Tv },
  { id: 'ad_groups', label: 'Ad Groups', icon: Layers },
  { id: 'ad_analytics', label: 'Ad Analytics', icon: BarChart3 },
  { id: 'categories', label: 'Categories', icon: FolderKanban },
  { id: 'premium', label: 'Premium Content', icon: Crown },
  { id: 'plans', label: 'Membership Plans', icon: Sparkles },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'transactions', label: 'Transactions', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'comments', label: 'Comments Moderation', icon: MessageSquare },
  { id: 'notifications', label: 'Announcements', icon: Bell },
  { id: 'privacy', label: 'Privacy Policy', icon: FileText },
  { id: 'terms', label: 'Terms & Conditions', icon: FileText },
  { id: 'age', label: 'Age Verification', icon: ShieldCheck },
  { id: 'security', label: 'Security Settings', icon: Lock },
];

const ALL_ADMIN_NAV = [...CORE_ADMIN_NAV, ...MORE_ADMIN_NAV];

const SECTION_SLUG_MAP: Record<string, AdminSection> = {
  overview: 'overview',
  dashboard: 'overview',
  users: 'users',
  creators: 'creators',
  channels: 'channels',
  videos: 'videos',
  approvals: 'approvals',
  ads: 'ads',
  advertisements: 'ads',
  'ad-groups': 'ad_groups',
  ad_groups: 'ad_groups',
  'ad-analytics': 'ad_analytics',
  ad_analytics: 'ad_analytics',
  categories: 'categories',
  premium: 'premium',
  plans: 'plans',
  payments: 'payments',
  transactions: 'transactions',
  reports: 'reports',
  comments: 'comments',
  notifications: 'notifications',
  settings: 'settings',
  branding: 'branding',
  banners: 'branding',
  privacy: 'privacy',
  terms: 'terms',
  age: 'age',
  security: 'security',
};

export function AdminDashboard() {
  const { logout } = useAuth();
  const { section: routeSection } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const {
    users,
    channels,
    videos,
    categories,
    plans,
    payments,
    transactions,
    reports,
    comments,
    ads,
    updateUserStatus,
    toggleUserUploadPermission,
    updateChannelStatus,
    updateVideoStatus,
    deleteVideo,
    upsertCategory,
    deleteCategory,
    upsertPlan,
    updateReportStatus,
    moderateComment,
    updatePaymentStatus,
    broadcastNotification,
    requestConfirm,
  } = usePlatform();

  const resolvedSection: AdminSection =
    (routeSection && SECTION_SLUG_MAP[routeSection.toLowerCase()]) || 'overview';
  const [section, setSection] = useState<AdminSection>(resolvedSection);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [videoSearch, setVideoSearch] = useState('');

  // Modals
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [viewingUser, setViewingUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    setSection(resolvedSection);
  }, [resolvedSection]);

  const [catNameEn, setCatNameEn] = useState('');
  const [catNameBn, setCatNameBn] = useState('');
  const [annTitleEn, setAnnTitleEn] = useState('');
  const [annMsgEn, setAnnMsgEn] = useState('');

  const goTo = (next: AdminSection) => {
    setSection(next);
    setSidebarOpen(false);
    navigate(next === 'overview' ? '/admin' : `/admin/${next}`);
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = section === 'creators' ? users.filter((u) => u.role === 'creator') : users;
    if (!q) return list;
    return list.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q)
    );
  }, [users, userSearch, section]);

  const filteredVideos = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    const list = videos.filter((v) =>
      section === 'approvals'
        ? v.status === 'pending'
        : section === 'premium'
          ? v.accessType === 'premium'
          : true
    );
    if (!q) return list;
    return list.filter(
      (v) =>
        v.titleEn.toLowerCase().includes(q) ||
        v.titleBn.toLowerCase().includes(q) ||
        v.creatorName.toLowerCase().includes(q)
    );
  }, [videos, videoSearch, section]);

  const publishedVideos = videos.filter((v) => v.status === 'approved');
  const pendingVideos = videos.filter((v) => v.status === 'pending');
  const totalAdClicks = ads.reduce((sum, a) => sum + a.impressions, 0);
  const verifiedRevenue = payments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + p.amountBdt, 0);

  const activeNavLabel = ALL_ADMIN_NAV.find((n) => n.id === section)?.label ?? 'Admin Panel';

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-4">
        <BrandMark />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-[#999999] hover:bg-white/10 lg:hidden"
          aria-label="Close admin menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#777785]">
          Core Management
        </p>
        <div className="space-y-0.5">
          {CORE_ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goTo(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#ED073B]/20 text-white'
                    : 'text-[#B4B4C2] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF426B]' : 'text-[#888898]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <p className="mt-5 px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#777785]">
          More Tools
        </p>
        <div className="space-y-0.5">
          {MORE_ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goTo(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#ED073B]/20 text-white'
                    : 'text-[#9A9AAA] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF426B]' : 'text-[#777785]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="border-t border-white/[0.08] p-3">
        <Link
          to="/"
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-white hover:bg-white/10"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Website
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-clip bg-[#050507] text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-white/[0.07] bg-[#08080D]/90 backdrop-blur-md lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] border-r border-[#FF1E42]/20 bg-[#08080D] shadow-[16px_0_48px_rgba(0,0,0,0.75)]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-header sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-white/[0.08] px-3 shadow-[0_1px_0_rgba(255,30,66,0.12)] sm:h-16 sm:px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#CCCCCC] hover:bg-white/10 lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-white sm:text-lg">{activeNavLabel}</h1>
              <p className="hidden truncate text-[11px] text-[#888888] sm:block">
                Verified Administrator Session · Server-Enforced Permissions
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/auth');
            }}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#ED073B]/50 hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </header>

        <main className="flex-1 p-3 pb-24 sm:p-4 sm:pb-24 md:p-6 lg:pb-8">
          {/* A. Dashboard Overview */}
          {section === 'overview' && (
            <div className="space-y-5 sm:space-y-6">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3.5 py-2.5 text-xs text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Verified Administrator Session — private credentials remain server-side only.</span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                <div className="cinema-card rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-[#9C9CA8]">Total Users</p>
                  <p className="mt-1.5 text-2xl font-bold text-white tabular-nums sm:text-3xl">
                    {users.length}
                  </p>
                </div>
                <div className="cinema-card rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-[#9C9CA8]">Total Videos</p>
                  <p className="mt-1.5 text-2xl font-bold text-white tabular-nums sm:text-3xl">
                    {videos.length}
                  </p>
                </div>
                <div className="cinema-card rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-[#9C9CA8]">Published Videos</p>
                  <p className="mt-1.5 text-2xl font-bold text-emerald-400 tabular-nums sm:text-3xl">
                    {publishedVideos.length}
                  </p>
                </div>
                <div className="cinema-card rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-[#9C9CA8]">Pending Videos</p>
                  <p className="mt-1.5 text-2xl font-bold text-amber-400 tabular-nums sm:text-3xl">
                    {pendingVideos.length}
                  </p>
                </div>
                <div className="cinema-card rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-[#9C9CA8]">Ad Link Visits</p>
                  <p className="mt-1.5 text-2xl font-bold text-[#FF3B5C] tabular-nums sm:text-3xl">
                    {totalAdClicks}
                  </p>
                </div>
                <div className="cinema-card rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-[#9C9CA8]">Verified Revenue</p>
                  <p className="mt-1.5 text-xl font-bold text-white tabular-nums sm:text-2xl">
                    {formatCurrencyBdt(verifiedRevenue, lang)}
                  </p>
                </div>
              </div>

              {/* Quick Management Shortcuts */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingVideo(null);
                    setVideoModalOpen(true);
                  }}
                  className="flex items-center gap-3 rounded-2xl border border-[#FF1E42]/45 bg-gradient-to-br from-[#2A0712] to-[#120D12] p-4 text-left transition hover:border-[#FF1E42] hover:shadow-[0_12px_28px_-14px_rgba(255,30,66,0.5)]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#D90429] to-[#FF1E42] text-white crimson-glow-sm">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Upload New Video</p>
                    <p className="text-xs text-[#CFCFD8]">Add title, thumbnail & banner</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => goTo('ads')}
                  className="cinema-card cinema-card-hover flex items-center gap-3 rounded-2xl p-4 text-left"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-[#FF3B5C]">
                    <MonitorPlay className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Manage {ads.length} Ad Links</p>
                    <p className="text-xs text-[#9C9CA8]">
                      {ads.filter((a) => a.enabled).length} active links configured
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => goTo('settings')}
                  className="cinema-card cinema-card-hover flex items-center gap-3 rounded-2xl p-4 text-left"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-emerald-400">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">App & Website Settings</p>
                    <p className="text-xs text-[#9C9CA8]">APK URL, logo & homepage</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* B. Video Management, Video Approvals, Premium Content */}
          {(section === 'videos' || section === 'approvals' || section === 'premium') && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777777]" />
                  <input
                    type="search"
                    value={videoSearch}
                    onChange={(e) => setVideoSearch(e.target.value)}
                    placeholder="Search videos..."
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#15151D] pl-9 pr-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingVideo(null);
                    setVideoModalOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-4 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Upload Video
                </button>
              </div>

              {/* Mobile Video Cards */}
              <div className="space-y-3 md:hidden">
                {filteredVideos.map((v) => (
                  <div key={v.id} className="space-y-3 rounded-2xl border border-white/10 bg-[#15151D] p-4">
                    <div className="flex gap-3">
                      <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-[#0D0D14]">
                        {isSafeImageSrc(v.thumbnailUrl) ? (
                          <img src={v.thumbnailUrl} alt={v.titleEn} className="h-full w-full object-cover" />
                        ) : (
                          <div className={`h-full w-full bg-gradient-to-br ${v.fallbackGradient}`} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold text-white">{v.titleEn}</p>
                        <p className="mt-0.5 text-xs text-[#999999]">{v.creatorName}</p>
                        <p className="mt-1 text-[11px] font-medium text-[#FF426B]">
                          {v.status === 'approved' ? 'Published' : v.status} ·{' '}
                          {formatCompactNumber(v.views, lang)} views
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVideo(v);
                          setVideoModalOpen(true);
                        }}
                        className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg bg-white/10 px-3 text-xs font-medium text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateVideoStatus(v.id, v.status === 'approved' ? 'rejected' : 'approved')
                        }
                        className={`min-h-[36px] flex-1 rounded-lg px-3 text-xs font-semibold ${
                          v.status === 'approved'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {v.status === 'approved' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: 'Remove Video',
                            description: `Permanently remove "${v.titleEn}"?`,
                            destructive: true,
                            confirmLabel: 'Remove',
                            onConfirm: () => deleteVideo(v.id),
                          })
                        }
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ED073B]/15 text-[#FF426B]"
                        aria-label="Delete video"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Video Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D] md:block">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-[#999999]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Video</th>
                      <th className="px-4 py-3 font-medium">Access</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Views</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredVideos.map((v) => (
                      <tr key={v.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-16 shrink-0 overflow-hidden rounded-lg bg-[#0D0D14]">
                              {isSafeImageSrc(v.thumbnailUrl) ? (
                                <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <div className={`h-full w-full bg-gradient-to-br ${v.fallbackGradient}`} />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-white">{v.titleEn}</p>
                              <p className="text-xs text-[#888888]">{v.creatorName}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#CCCCCC]">
                          {v.accessType === 'premium'
                            ? formatCurrencyBdt(v.priceBdt ?? 0, lang)
                            : v.accessType}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={
                              v.status === 'approved'
                                ? 'text-emerald-400'
                                : v.status === 'pending'
                                  ? 'text-amber-300'
                                  : 'text-[#FF426B]'
                            }
                          >
                            {v.status === 'approved' ? 'Published' : v.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {formatCompactNumber(v.views, lang)}
                        </td>
                        <td className="px-4 py-3 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingVideo(v);
                              setVideoModalOpen(true);
                            }}
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateVideoStatus(v.id, v.status === 'approved' ? 'rejected' : 'approved')
                            }
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              v.status === 'approved'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-emerald-500/20 text-emerald-400'
                            }`}
                          >
                            {v.status === 'approved' ? 'Unpublish' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: 'Remove Video',
                                description: `Permanently remove "${v.titleEn}" from the catalog?`,
                                destructive: true,
                                confirmLabel: 'Remove',
                                onConfirm: () => deleteVideo(v.id),
                              })
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#FF426B] hover:bg-[#ED073B]/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* C. Advertisement Management */}
          {section === 'ads' && <AdminAdsManager />}
          {section === 'ad_groups' && <AdminAdGroupsManager />}
          {section === 'ad_analytics' && <AdminAdAnalytics />}

          {/* D. Banner & Thumbnail Management */}
          {section === 'branding' && <AdminBannersAndThumbnails />}

          {/* E. User & Creator Management */}
          {(section === 'users' || section === 'creators') && (
            <div className="space-y-4">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777777]" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, email, or mobile..."
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#15151D] pl-9 pr-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
                />
              </div>

              {/* Mobile User Cards */}
              <div className="space-y-3 md:hidden">
                {filteredUsers.map((u) => {
                  const canUpload = u.canUpload ?? u.role !== 'user';
                  return (
                    <div key={u.id} className="space-y-3 rounded-2xl border border-white/10 bg-[#15151D] p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{u.fullName}</p>
                          <p className="truncate text-xs text-[#CCCCCC]">{u.email}</p>
                          <p className="text-xs text-[#888888]">{u.mobile}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                            u.status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-[#ED073B]/15 text-[#FF426B]'
                          }`}
                        >
                          {u.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setViewingUser(u)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white/10 px-3 text-xs text-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleUserUploadPermission(u.id)}
                          className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                            canUpload
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-white/5 text-[#999999]'
                          }`}
                        >
                          Upload: {canUpload ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateUserStatus(u.id, u.status === 'active' ? 'suspended' : 'active')
                          }
                          className="ml-auto min-h-[36px] rounded-lg border border-white/15 px-3 text-xs font-medium text-white"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop User Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D] md:block">
                <table className="w-full min-w-[740px] text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-[#999999]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Email / Mobile</th>
                      <th className="px-4 py-3 font-medium">Upload Access</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredUsers.map((u) => {
                      const canUpload = u.canUpload ?? u.role !== 'user';
                      return (
                        <tr key={u.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-white">{u.fullName}</p>
                            <p className="text-[11px] uppercase text-[#FF426B]">{u.role}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#CCCCCC]">
                            {u.email}
                            <span className="block text-[#888888]">{u.mobile}</span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => toggleUserUploadPermission(u.id)}
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                canUpload
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-white/5 text-[#999999]'
                              }`}
                            >
                              {canUpload ? 'Allowed' : 'Paused'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className={u.status === 'active' ? 'text-emerald-400' : 'text-[#FF426B]'}>
                              {u.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => setViewingUser(u)}
                              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/15"
                            >
                              Profile
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateUserStatus(u.id, u.status === 'active' ? 'suspended' : 'active')
                              }
                              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Channel Management */}
          {section === 'channels' && (
            <div className="space-y-3">
              {channels.map((ch) => (
                <div
                  key={ch.id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-semibold text-white">{ch.name}</p>
                    <p className="text-xs text-[#888888]">
                      {ch.handle} · {formatCompactNumber(ch.subscribers, lang)} subscribers · {ch.status}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateChannelStatus(ch.id, 'active')}
                      className="min-h-[38px] rounded-lg bg-emerald-500/20 px-3.5 text-xs font-semibold text-emerald-400"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => updateChannelStatus(ch.id, 'suspended')}
                      className="min-h-[38px] rounded-lg bg-[#ED073B]/20 px-3.5 text-xs font-semibold text-[#FF426B]"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Categories Management */}
          {section === 'categories' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!catNameEn.trim()) return;
                  upsertCategory({
                    id: `cat-${Date.now()}`,
                    slug: catNameEn.trim().toLowerCase().replace(/\s+/g, '-'),
                    nameEn: catNameEn.trim(),
                    nameBn: catNameBn.trim() || catNameEn.trim(),
                    descriptionEn: 'Curated video collection.',
                    descriptionBn: 'বাছাইকৃত ভিডিও সংগ্রহ।',
                    enabled: true,
                    videoCount: 0,
                  });
                  setCatNameEn('');
                  setCatNameBn('');
                }}
                className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:flex-row sm:flex-wrap sm:p-5"
              >
                <input
                  type="text"
                  required
                  placeholder="Category Name (EN)"
                  value={catNameEn}
                  onChange={(e) => setCatNameEn(e.target.value)}
                  className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Category Name (BN)"
                  value={catNameBn}
                  onChange={(e) => setCatNameBn(e.target.value)}
                  className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
                />
                <button
                  type="submit"
                  className="h-10 rounded-xl bg-[#ED073B] px-4 text-xs font-semibold text-white"
                >
                  Add Category
                </button>
              </form>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[#15151D] p-4"
                  >
                    <div>
                      <p className="font-semibold text-white">{cat.nameEn}</p>
                      <p className="text-xs text-[#888888]">{cat.nameBn}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCategory(cat.id)}
                      className="rounded-lg p-2 text-[#999999] hover:bg-[#ED073B]/15 hover:text-[#FF426B]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Membership Plans */}
          {section === 'plans' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="space-y-3 rounded-2xl border border-white/10 bg-[#15151D] p-5"
                >
                  <h3 className="text-base font-semibold text-white">{p.nameEn}</h3>
                  <label className="block space-y-1 text-xs text-[#999999]">
                    <span>Monthly Price (BDT)</span>
                    <input
                      type="number"
                      min={0}
                      value={p.priceBdt}
                      onChange={(e) => upsertPlan({ ...p, priceBdt: Math.max(0, Number(e.target.value)) })}
                      className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#999999]">
                    <span>Duration (Days)</span>
                    <input
                      type="number"
                      min={7}
                      value={p.durationDays}
                      onChange={(e) =>
                        upsertPlan({ ...p, durationDays: Math.max(7, Number(e.target.value)) })
                      }
                      className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 font-mono text-white tabular-nums"
                    />
                  </label>
                </div>
              ))}
            </div>
          )}

          {/* Payments */}
          {section === 'payments' && (
            <div className="space-y-3">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-white">{p.userName}</p>
                    <p className="truncate text-xs text-[#888888]">
                      {p.itemTitle} · {p.method} · {p.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-white tabular-nums">
                      {formatCurrencyBdt(p.amountBdt, lang)}
                    </span>
                    {p.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => updatePaymentStatus(p.id, 'verified')}
                        className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-400"
                      >
                        Verify
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Transactions */}
          {section === 'transactions' && (
            <div className="space-y-3">
              {transactions.map((trx) => (
                <div
                  key={trx.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-4"
                >
                  <div>
                    <p className="font-mono text-xs text-white">{trx.id}</p>
                    <p className="text-xs text-[#999999]">{trx.type} · {trx.status}</p>
                  </div>
                  <div className="flex gap-4 font-mono text-xs tabular-nums">
                    <span>Gross: {formatCurrencyBdt(trx.grossBdt, lang)}</span>
                    <span className="text-emerald-400">Net: {formatCurrencyBdt(trx.netBdt, lang)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Reports */}
          {section === 'reports' && (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {rep.targetTitle} · <span className="text-[#FF426B]">{rep.reason}</span>
                    </p>
                    <p className="mt-1 text-xs text-[#CCCCCC]">{rep.details}</p>
                    <p className="mt-1 text-[11px] text-[#888888]">
                      Reported by {rep.reporterName} · {rep.createdAt} · Status: {rep.status}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => updateReportStatus(rep.id, 'resolved')}
                      className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-400"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => updateReportStatus(rep.id, 'dismissed')}
                      className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#CCCCCC]"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Comments Moderation */}
          {section === 'comments' && (
            <div className="space-y-3">
              {comments.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {c.authorName} · <span className="text-[#888888]">{c.status}</span>
                    </p>
                    <p className="mt-1 text-sm text-[#CCCCCC]">{c.content}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => moderateComment(c.id, 'visible')}
                      className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => moderateComment(c.id, 'removed')}
                      className="rounded-lg bg-[#ED073B]/20 px-3 py-1.5 text-xs font-semibold text-[#FF426B]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Notifications Broadcast */}
          {section === 'notifications' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                broadcastNotification({
                  type: 'announcement',
                  titleEn: annTitleEn,
                  titleBn: annTitleEn,
                  messageEn: annMsgEn,
                  messageBn: annMsgEn,
                });
                setAnnTitleEn('');
                setAnnMsgEn('');
              }}
              className="max-w-xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-5 sm:p-6"
            >
              <h2 className="text-lg font-semibold text-white">Send Platform Announcement</h2>
              <input
                type="text"
                required
                placeholder="Announcement Headline"
                value={annTitleEn}
                onChange={(e) => setAnnTitleEn(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white"
              />
              <textarea
                required
                rows={3}
                placeholder="Announcement message for all users..."
                value={annMsgEn}
                onChange={(e) => setAnnMsgEn(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#ED073B] px-5 py-2 text-sm font-semibold text-white"
              >
                Broadcast Notification
              </button>
            </form>
          )}

          {/* F. Website Settings & Secondary Settings */}
          {(section === 'settings' ||
            section === 'privacy' ||
            section === 'terms' ||
            section === 'age' ||
            section === 'security') && <AdminSettingsPanel mode={section} />}
        </main>
      </div>

      {/* Mobile Admin Bottom Navigation Bar */}
      <nav
        className="glass-header fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.09] pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Admin mobile navigation"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {[CORE_ADMIN_NAV[0], CORE_ADMIN_NAV[1], CORE_ADMIN_NAV[2], CORE_ADMIN_NAV[4], CORE_ADMIN_NAV[5]].map(
            (item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goTo(item.id)}
                  className={`flex h-full min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors ${
                    active ? 'text-[#FF426B]' : 'text-[#888888] hover:text-white'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate">{item.shortLabel}</span>
                </button>
              );
            }
          )}
        </div>
      </nav>

      {/* Video Upload / Edit Modal */}
      {videoModalOpen && (
        <AdminVideoModal
          open={videoModalOpen}
          editingVideo={editingVideo}
          onClose={() => {
            setVideoModalOpen(false);
            setEditingVideo(null);
          }}
        />
      )}

      {/* User Profile View Modal */}
      {viewingUser && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-2 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setViewingUser(null)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#15151D] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">{viewingUser.fullName}</h3>
                <p className="text-xs uppercase text-[#FF426B]">{viewingUser.role}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-[#CCCCCC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 rounded-xl bg-[#0D0D14] p-4 text-xs text-[#CCCCCC]">
              <p><span className="text-[#888888]">Email:</span> {viewingUser.email}</p>
              <p><span className="text-[#888888]">Mobile:</span> {viewingUser.mobile}</p>
              <p><span className="text-[#888888]">Joined:</span> {viewingUser.joinedAt}</p>
              <p><span className="text-[#888888]">Status:</span> {viewingUser.status}</p>
              <p>
                <span className="text-[#888888]">Upload Permission:</span>{' '}
                {(viewingUser.canUpload ?? viewingUser.role !== 'user') ? 'Allowed' : 'Paused'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewingUser(null)}
              className="w-full min-h-[42px] rounded-xl bg-white/10 text-xs font-semibold text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
