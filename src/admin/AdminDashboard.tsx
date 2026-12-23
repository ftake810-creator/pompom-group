import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCircle,
  Clapperboard,
  CreditCard,
  Crown,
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
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Tv,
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
import { formatCompactNumber, formatCurrencyBdt } from '../utils/format';

type AdminSection =
  | 'overview'
  | 'users'
  | 'creators'
  | 'channels'
  | 'videos'
  | 'approvals'
  | 'ads'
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
  | 'settings'
  | 'branding'
  | 'privacy'
  | 'terms'
  | 'age'
  | 'security';

const ADMIN_NAV: { id: AdminSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: '1. Overview', icon: LayoutDashboard },
  { id: 'users', label: '2. Users Management', icon: Users },
  { id: 'creators', label: '3. Creator Management', icon: Clapperboard },
  { id: 'channels', label: '4. Channel Management', icon: Tv },
  { id: 'videos', label: '5. Video Management', icon: Film },
  { id: 'approvals', label: '6. Video Approval', icon: CheckCircle },
  { id: 'ads', label: '7. Advertisement Management', icon: MonitorPlay },
  { id: 'ad_groups', label: '8. Advertisement Groups', icon: Layers },
  { id: 'ad_analytics', label: '9. Advertisement Analytics', icon: BarChart3 },
  { id: 'categories', label: '10. Categories Management', icon: FolderKanban },
  { id: 'premium', label: '11. Premium Content', icon: Crown },
  { id: 'plans', label: '12. Membership Plans', icon: Sparkles },
  { id: 'payments', label: '13. Payments', icon: CreditCard },
  { id: 'transactions', label: '14. Transactions', icon: Receipt },
  { id: 'reports', label: '15. Reports', icon: Flag },
  { id: 'comments', label: '16. Comments Moderation', icon: MessageSquare },
  { id: 'notifications', label: '17. Notifications', icon: Bell },
  { id: 'settings', label: '18. Website Settings', icon: Settings },
  { id: 'branding', label: '19. Logo & Banners', icon: Image },
  { id: 'privacy', label: '20. Privacy Policy', icon: FileText },
  { id: 'terms', label: '21. Terms & Conditions', icon: FileText },
  { id: 'age', label: '22. Age Verification', icon: ShieldCheck },
  { id: 'security', label: '23. Security Settings', icon: Lock },
];

const SECTION_SLUG_MAP: Record<string, AdminSection> = {
  overview: 'overview',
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
  privacy: 'privacy',
  terms: 'terms',
  age: 'age',
  security: 'security',
};

export function AdminDashboard() {
  const { user, logout } = useAuth();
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

  useEffect(() => {
    setSection(resolvedSection);
  }, [resolvedSection]);

  // Quick add category state
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameBn, setCatNameBn] = useState('');

  // Broadcast announcement state
  const [annTitleEn, setAnnTitleEn] = useState('');
  const [annMsgEn, setAnnMsgEn] = useState('');

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const pendingVideos = videos.filter((v) => v.status === 'pending');
  const verifiedRevenue = payments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + p.amountBdt, 0);

  const activeNavLabel = ADMIN_NAV.find((n) => n.id === section)?.label ?? 'Admin Panel';

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-4">
        <BrandMark />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-[#999999] hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setSidebarOpen(false);
                navigate(item.id === 'overview' ? '/admin' : `/admin/${item.id}`);
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#ED073B]/20 text-white'
                  : 'text-[#A0A0AC] hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF426B]' : 'text-[#777785]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
      <div className="border-t border-white/[0.08] p-3">
        <Link
          to="/"
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-white hover:bg-white/10"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Platform
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#08080C] text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-white/[0.08] bg-[#0B0B11] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/75" onClick={() => setSidebarOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] border-r border-white/10 bg-[#0B0B11]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-header sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/[0.08] px-4 md:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#CCCCCC] hover:bg-white/10 lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-white sm:text-lg">{activeNavLabel}</h1>
              <p className="truncate text-[11px] text-[#888888]">
                Admin UI · Backend Role Verification Required in Production
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/auth');
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#ED073B]/50 hover:text-white whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </header>

        {/* Verified admin session status */}
        {user?.email && (
          <div className="mx-4 mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-[#15151D] px-4 py-2.5 text-xs text-[#CCCCCC] md:mx-6">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#FF426B]" />
            <span>
              Authorized session verified by backend for{' '}
              <span className="font-mono text-white">{user.email}</span>. Every admin mutation still
              requires server-side authorization on the Cloudflare Worker.
            </span>
          </div>
        )}

        <main className="flex-1 p-4 md:p-6">
          {/* 1. Overview */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
                  <p className="text-xs text-[#999999]">Registered Users</p>
                  <p className="mt-2 text-2xl font-bold text-white tabular-nums">{users.length}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
                  <p className="text-xs text-[#999999]">Total Videos</p>
                  <p className="mt-2 text-2xl font-bold text-white tabular-nums">{videos.length}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
                  <p className="text-xs text-[#999999]">Pending Approvals</p>
                  <p className="mt-2 text-2xl font-bold text-amber-400 tabular-nums">
                    {pendingVideos.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
                  <p className="text-xs text-[#999999]">Verified Revenue</p>
                  <p className="mt-2 text-2xl font-bold text-[#FF426B] tabular-nums">
                    {formatCurrencyBdt(verifiedRevenue, lang)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
                  <h2 className="text-base font-semibold text-white">Pending Moderation Queue</h2>
                  <p className="mt-1 text-xs text-[#999999]">
                    {reports.filter((r) => r.status === 'open' || r.status === 'reviewing').length} active reports ·{' '}
                    {channels.filter((c) => c.status === 'pending').length} pending channels
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSection('approvals')}
                      className="rounded-xl bg-[#ED073B] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Review Videos ({pendingVideos.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('reports')}
                      className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/5"
                    >
                      Open Reports ({reports.length})
                    </button>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
                  <h2 className="text-base font-semibold text-white">Ad System Snapshot</h2>
                  <p className="mt-1 text-xs text-[#999999]">
                    {ads.filter((a) => a.enabled).length} of {ads.length} ad links active
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('ads')}
                    className="mt-4 rounded-xl border border-[#ED073B]/45 bg-[#ED073B]/15 px-4 py-2 text-xs font-semibold text-[#FF426B] hover:bg-[#ED073B] hover:text-white transition-colors"
                  >
                    Configure Five-Ad Links
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. Users Management & 3. Creator Management */}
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
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D]">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-[#999999]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Email / Mobile</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredUsers
                      .filter((u) => (section === 'creators' ? u.role === 'creator' : true))
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-medium text-white">{u.fullName}</td>
                          <td className="px-4 py-3 text-xs text-[#CCCCCC]">
                            {u.email}
                            <span className="block text-[#888888]">{u.mobile}</span>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#FF426B] font-semibold uppercase">
                            {u.role}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={
                                u.status === 'active' ? 'text-emerald-400' : 'text-[#FF426B]'
                              }
                            >
                              {u.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                updateUserStatus(
                                  u.id,
                                  u.status === 'active' ? 'suspended' : 'active'
                                )
                              }
                              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. Channel Management */}
          {section === 'channels' && (
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D]">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#999999]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Channel</th>
                    <th className="px-4 py-3 font-medium text-right">Subscribers</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {channels.map((ch) => (
                    <tr key={ch.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{ch.name}</p>
                        <p className="text-xs text-[#888888]">{ch.handle}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {formatCompactNumber(ch.subscribers, lang)}
                      </td>
                      <td className="px-4 py-3 text-xs">{ch.status}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => updateChannelStatus(ch.id, 'active')}
                          className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-400"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => updateChannelStatus(ch.id, 'suspended')}
                          className="rounded-lg bg-[#ED073B]/20 px-3 py-1.5 text-xs font-semibold text-[#FF426B]"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 5. Video Management, 6. Video Approval, 11. Premium Content */}
          {(section === 'videos' || section === 'approvals' || section === 'premium') && (
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D]">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#999999]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Video</th>
                    <th className="px-4 py-3 font-medium">Access</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Views</th>
                    <th className="px-4 py-3 font-medium text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {videos
                    .filter((v) =>
                      section === 'approvals'
                        ? v.status === 'pending'
                        : section === 'premium'
                          ? v.accessType === 'premium'
                          : true
                    )
                    .map((v) => (
                      <tr key={v.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-white">{v.titleEn}</p>
                          <p className="text-xs text-[#888888]">{v.creatorName}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#CCCCCC]">
                          {v.accessType === 'premium'
                            ? formatCurrencyBdt(v.priceBdt ?? 0, lang)
                            : v.accessType}
                        </td>
                        <td className="px-4 py-3 text-xs">{v.status}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {formatCompactNumber(v.views, lang)}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          {v.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => updateVideoStatus(v.id, 'approved')}
                              className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-400"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => updateVideoStatus(v.id, 'rejected')}
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium text-white"
                          >
                            Reject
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
          )}

          {/* 7, 8, 9 Advertisement Suite */}
          {section === 'ads' && <AdminAdsManager />}
          {section === 'ad_groups' && <AdminAdGroupsManager />}
          {section === 'ad_analytics' && <AdminAdAnalytics />}

          {/* 10. Categories Management */}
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
                className="flex flex-wrap gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-5"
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

          {/* 12. Creator Membership Plans */}
          {section === 'plans' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-white/10 bg-[#15151D] p-5 space-y-3"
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

          {/* 13. Payments */}
          {section === 'payments' && (
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D]">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#999999]">
                  <tr>
                    <th className="px-4 py-3 font-medium">User / Item</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{p.userName}</p>
                        <p className="text-xs text-[#888888]">{p.itemTitle}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">{p.method}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {formatCurrencyBdt(p.amountBdt, lang)}
                      </td>
                      <td className="px-4 py-3 text-xs">{p.status}</td>
                      <td className="px-4 py-3 text-right">
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => updatePaymentStatus(p.id, 'verified')}
                            className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-400"
                          >
                            Verify
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 14. Transactions */}
          {section === 'transactions' && (
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D]">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#999999]">
                  <tr>
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium text-right">Gross</th>
                    <th className="px-4 py-3 font-medium text-right">Fee</th>
                    <th className="px-4 py-3 font-medium text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {transactions.map((trx) => (
                    <tr key={trx.id}>
                      <td className="px-4 py-3 font-mono text-xs text-white">{trx.id}</td>
                      <td className="px-4 py-3 text-xs text-[#CCCCCC]">{trx.type}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {formatCurrencyBdt(trx.grossBdt, lang)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {formatCurrencyBdt(trx.platformFeeBdt, lang)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-emerald-400 tabular-nums">
                        {formatCurrencyBdt(trx.netBdt, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 15. Reports */}
          {section === 'reports' && (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#15151D] p-5 sm:flex-row sm:items-center sm:justify-between"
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

          {/* 16. Comments Moderation */}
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
                  <div className="flex gap-2 shrink-0">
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

          {/* 17. Notifications Broadcast */}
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
              className="max-w-xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-6"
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

          {/* 18–23 Settings Panels */}
          {(section === 'settings' ||
            section === 'branding' ||
            section === 'privacy' ||
            section === 'terms' ||
            section === 'age' ||
            section === 'security') && <AdminSettingsPanel mode={section} />}
        </main>
      </div>
    </div>
  );
}
