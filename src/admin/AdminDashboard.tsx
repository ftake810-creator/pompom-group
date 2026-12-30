import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  HardDrive,
  Image,
  ImagePlus,
  Images,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import {
  AdminDatabasePage,
  AdminStatusPage,
  AdminStoragePage,
} from './AdminStatusAndStorage';
import { AdminUploadPage } from './AdminUploadPage';
import {
  AdminBannersPage,
  AdminManageVideosPage,
  AdminThumbnailsPage,
} from './AdminVideoAndBannerTools';
import {
  AdminAdsManagementPage,
  AdminAdsReadOnlyPage,
  AdminAppSettingsPage,
  AdminUsersPage,
  AdminWebsiteSettingsPage,
} from './AdminAdsAndSettings';
import { AdminCreatorsPage } from './AdminCreatorsPage';
import { AdminSecurityPage } from './AdminSecurityPage';

type AdminSection =
  | 'status'
  | 'users'
  | 'upload'
  | 'videos'
  | 'pending-posts'
  | 'creators'
  | 'ads-manage'
  | 'ads'
  | 'banners'
  | 'thumbnails'
  | 'settings'
  | 'app-settings'
  | 'storage'
  | 'database'
  | 'security';

interface SidebarItem {
  id: AdminSection | 'logout';
  label: string;
  shortLabel: string;
  description: string;
  icon: typeof Activity;
}

const ADMIN_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    id: 'status',
    label: 'Overview',
    shortLabel: 'Overview',
    description: 'Users, posts, ad visits, content views & storage',
    icon: Activity,
  },
  {
    id: 'users',
    label: 'User Management',
    shortLabel: 'Users',
    description: 'Search, suspend, upload permissions & delete users',
    icon: Users,
  },
  {
    id: 'upload',
    label: 'Create Post',
    shortLabel: 'Create',
    description: 'Upload single image post with 5 auto ads',
    icon: ImagePlus,
  },
  {
    id: 'videos',
    label: 'Manage Posts',
    shortLabel: 'Posts',
    description: 'View, edit, publish, unpublish or delete posts',
    icon: LayoutGrid,
  },
  {
    id: 'pending-posts',
    label: 'Pending Posts',
    shortLabel: 'Pending',
    description: 'Review creator submissions awaiting approval',
    icon: Clock,
  },
  {
    id: 'creators',
    label: 'Creator Management',
    shortLabel: 'Creators',
    description: 'Approve, verify, or suspend creator profiles',
    icon: UserCheck,
  },
  {
    id: 'ads-manage',
    label: 'Advertisement Management',
    shortLabel: 'Ad Pool',
    description: 'Read-only locked 11-URL advertisement pool overview',
    icon: Lock,
  },
  {
    id: 'ads',
    label: 'Advertisement Statistics',
    shortLabel: 'Ad Stats',
    description: 'Read-only slot visit breakdown (raw URLs hidden)',
    icon: BarChart3,
  },
  {
    id: 'banners',
    label: 'Banner Management',
    shortLabel: 'Banners',
    description: 'Upload & manage homepage banners',
    icon: Image,
  },
  {
    id: 'thumbnails',
    label: 'Thumbnail Management',
    shortLabel: 'Thumbs',
    description: 'Replace post images & clean unused assets',
    icon: Images,
  },
  {
    id: 'settings',
    label: 'Website Settings',
    shortLabel: 'Settings',
    description: 'Branding, sections, age gate & upload policy',
    icon: Settings,
  },
  {
    id: 'app-settings',
    label: 'App Settings',
    shortLabel: 'App',
    description: 'Android APK & mobile app configuration',
    icon: Smartphone,
  },
  {
    id: 'storage',
    label: 'Storage Status',
    shortLabel: 'Storage',
    description: 'Actual media usage, quota, R2 guide & file cleanup',
    icon: HardDrive,
  },
  {
    id: 'database',
    label: 'Database Status',
    shortLabel: 'Database',
    description: 'Cloudflare D1 table readiness & row counts',
    icon: Database,
  },
  {
    id: 'security',
    label: 'Security Settings',
    shortLabel: 'Security',
    description: 'Admin privacy checks, cookie policy & sessions',
    icon: ShieldCheck,
  },
  {
    id: 'logout',
    label: 'Logout',
    shortLabel: 'Logout',
    description: 'Sign out of administrator session',
    icon: LogOut,
  },
];

const MOBILE_QUICK_NAV: AdminSection[] = ['status', 'upload', 'pending-posts', 'videos', 'users'];

const SECTION_SLUG_MAP: Record<string, AdminSection> = {
  status: 'status',
  overview: 'status',
  dashboard: 'status',
  users: 'users',
  'user-management': 'users',
  upload: 'upload',
  'create-post': 'upload',
  'upload-video': 'upload',
  videos: 'videos',
  posts: 'videos',
  'manage-posts': 'videos',
  'manage-videos': 'videos',
  premium: 'videos',
  'pending-posts': 'pending-posts',
  pending: 'pending-posts',
  approvals: 'pending-posts',
  creators: 'creators',
  'creator-management': 'creators',
  'ads-manage': 'ads-manage',
  'advertisement-management': 'ads-manage',
  'ad-groups': 'ads-manage',
  ad_groups: 'ads-manage',
  ads: 'ads',
  advertisements: 'ads',
  'advertisement-statistics': 'ads',
  'ad-analytics': 'ads',
  ad_analytics: 'ads',
  banners: 'banners',
  branding: 'banners',
  thumbnails: 'thumbnails',
  thumbnail: 'thumbnails',
  settings: 'settings',
  'website-settings': 'settings',
  age: 'settings',
  'app-settings': 'app-settings',
  app_settings: 'app-settings',
  app: 'app-settings',
  storage: 'storage',
  database: 'database',
  'database-status': 'database',
  db: 'database',
  security: 'security',
  'security-settings': 'security',
};

export function AdminDashboard() {
  const { logout } = useAuth();
  const { section: routeSection } = useParams<{ section?: string }>();
  const navigate = useNavigate();

  const resolvedSection: AdminSection =
    (routeSection && SECTION_SLUG_MAP[routeSection.toLowerCase()]) || 'status';

  const [section, setSection] = useState<AdminSection>(resolvedSection);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    setSection(resolvedSection);
  }, [resolvedSection]);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/auth');
  };

  const goTo = (next: string) => {
    if (next === 'logout') {
      void handleLogout();
      return;
    }
    const mapped = SECTION_SLUG_MAP[next.toLowerCase()] ?? 'status';
    setSection(mapped);
    setMobileMenuOpen(false);
    navigate(mapped === 'status' ? '/admin' : `/admin/${mapped}`);
  };

  const activeMeta =
    ADMIN_SIDEBAR_ITEMS.find((item) => item.id === section) ?? ADMIN_SIDEBAR_ITEMS[0];

  const renderSidebarNav = (collapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col bg-[#0A0F1D]">
      <div
        className={`flex h-16 shrink-0 items-center border-b border-white/[0.08] ${
          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {collapsed && !isMobile ? (
          <Link
            to="/admin"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#D90429] to-[#FF1E42] text-xs font-black tracking-tight text-white"
            aria-label="POM POM GROUP Admin"
          >
            PP
          </Link>
        ) : (
          <div className="min-w-0">
            <BrandMark />
            <p className="mt-0.5 truncate pl-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#FF3B5C]">
              Admin Panel
            </p>
          </div>
        )}

        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#94A3B8] hover:bg-white/10 hover:text-white"
            aria-label="Close admin menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Admin Navigation" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
        {ADMIN_SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const isLogout = item.id === 'logout';
          const active = !isLogout && section === item.id;

          return (
            <button
              key={item.id}
              type="button"
              title={collapsed && !isMobile ? item.label : undefined}
              onClick={() => (isLogout ? void handleLogout() : goTo(item.id))}
              className={`group flex w-full items-center rounded-xl text-left text-[13px] font-medium transition-all ${
                collapsed && !isMobile ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'
              } ${
                active
                  ? 'border border-[#FF1E42]/30 bg-gradient-to-r from-[#D90429]/22 to-[#FF1E42]/10 text-white'
                  : isLogout
                    ? 'mt-2 border-t border-white/[0.06] pt-3 text-[#FF6B85] hover:bg-[#FF1E42]/10 hover:text-[#FF3B5C]'
                    : 'border border-transparent text-[#94A3B8] hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                  active
                    ? 'text-[#FF3B5C]'
                    : isLogout
                      ? 'text-[#FF4D6D]'
                      : 'text-[#64748B] group-hover:text-[#CBD5E1]'
                }`}
              />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-white/[0.08] p-3">
        <Link
          to="/"
          title={collapsed && !isMobile ? 'Back to Website' : undefined}
          className={`flex min-h-[40px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#FF1E42]/40 hover:bg-white/[0.07] hover:text-white ${
            collapsed && !isMobile ? 'px-2' : 'gap-2 px-3'
          }`}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          {(!collapsed || isMobile) && <span className="truncate">Back to Website</span>}
        </Link>

        {!isMobile && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="flex h-8 w-full items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-white/[0.05] hover:text-white"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#060912] text-white">
      <aside
        className={`hidden shrink-0 border-r border-white/[0.08] bg-[#0A0F1D] transition-[width] duration-200 lg:block ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarNav(sidebarCollapsed, false)}</div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] border-r border-[#FF1E42]/25 bg-[#0A0F1D]">
            {renderSidebarNav(false, true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0A0F1D]/95 px-3 backdrop-blur-md sm:h-16 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#E2E8F0] hover:bg-white/10 lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-white sm:text-lg">
                {activeMeta.label}
              </h1>
              <p className="hidden truncate text-[11px] text-[#94A3B8] sm:block">
                {activeMeta.description}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {section !== 'upload' && (
              <button
                type="button"
                onClick={() => goTo('upload')}
                className="hidden min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-3.5 text-xs font-semibold text-white transition hover:brightness-110 sm:inline-flex"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Create New Post
              </button>
            )}
            <Link
              to="/"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-white/25 hover:text-white lg:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden min-[400px]:inline">Site</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FF1E42]/30 bg-[#FF1E42]/10 px-3 text-xs font-semibold text-[#FF6B85] transition-colors hover:bg-[#FF1E42]/20 hover:text-white"
              aria-label="Logout"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-3 pb-24 sm:p-5 sm:pb-24 lg:p-6 lg:pb-8">
          {section === 'status' && <AdminStatusPage onNavigate={goTo} />}
          {section === 'users' && <AdminUsersPage />}
          {section === 'upload' && <AdminUploadPage onPublished={() => goTo('videos')} />}
          {section === 'videos' && (
            <AdminManageVideosPage
              key="all-posts"
              initialFilter="all"
              onUploadClick={() => goTo('upload')}
            />
          )}
          {section === 'pending-posts' && (
            <AdminManageVideosPage
              key="pending-posts"
              initialFilter="pending"
              onUploadClick={() => goTo('upload')}
            />
          )}
          {section === 'creators' && <AdminCreatorsPage />}
          {section === 'ads-manage' && <AdminAdsManagementPage />}
          {section === 'ads' && <AdminAdsReadOnlyPage />}
          {section === 'banners' && <AdminBannersPage />}
          {section === 'thumbnails' && <AdminThumbnailsPage />}
          {section === 'settings' && <AdminWebsiteSettingsPage />}
          {section === 'app-settings' && <AdminAppSettingsPage />}
          {section === 'storage' && <AdminStoragePage />}
          {section === 'database' && <AdminDatabasePage />}
          {section === 'security' && <AdminSecurityPage />}
        </main>
      </div>

      <nav
        aria-label="Admin Quick Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[0.08] bg-[#0A0F1D]/95 backdrop-blur-md lg:hidden"
      >
        {MOBILE_QUICK_NAV.map((id) => {
          const item = ADMIN_SIDEBAR_ITEMS.find((x) => x.id === id)!;
          const Icon = item.icon;
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => goTo(id)}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition-colors ${
                active ? 'text-[#FF3B5C]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-[#FF3B5C]' : 'text-[#64748B]'}`} />
              <span className="max-w-full truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
