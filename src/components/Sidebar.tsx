import { NavLink } from 'react-router-dom';
import {
  Bookmark,
  Clapperboard,
  Compass,
  Crown,
  Flame,
  History,
  Home,
  LayoutDashboard,
  Shield,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { BrandMark } from './BrandMark';

interface SidebarProps {
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ desktopOpen, mobileOpen, onCloseMobile }: SidebarProps) {
  const { user, isAdmin } = useAuth();
  const { lang, t } = useLanguage();
  const { categories } = usePlatform();

  const primaryLinks = [
    { to: '/', label: t('nav.home'), icon: Home, end: true },
    { to: '/category/trending', label: t('nav.trending'), icon: Flame },
    { to: '/browse', label: t('nav.categories'), icon: Compass },
    { to: '/category/premium', label: t('nav.premium'), icon: Crown },
  ];

  const libraryLinks = [
    { to: '/dashboard?tab=saved', label: t('nav.saved'), icon: Bookmark },
    { to: '/dashboard?tab=history', label: t('nav.history'), icon: History },
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, end: true },
    { to: '/creator', label: t('nav.creatorStudio'), icon: Clapperboard },
    { to: '/download', label: lang === 'bn' ? 'অ্যাপ ডাউনলোড' : 'Download App', icon: Smartphone },
    ...(isAdmin ? [{ to: '/admin', label: t('nav.admin'), icon: Shield }] : []),
  ];

  const navContent = (
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-3 py-4">
      <div className="space-y-1">
        {primaryLinks.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#ED073B]/15 text-white'
                    : 'text-[#AAAAAA] hover:bg-white/[0.05] hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>

      <div className="border-t border-white/[0.07] pt-5">
        <p className="mb-2 px-3 text-xs font-medium text-[#777777]">
          {lang === 'bn' ? 'বিভাগসমূহ' : 'Explore Categories'}
        </p>
        <div className="space-y-0.5">
          {categories
            .filter((c) => c.enabled)
            .map((cat) => (
              <NavLink
                key={cat.id}
                to={`/category/${cat.slug}`}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                    isActive
                      ? 'bg-white/[0.08] font-medium text-white'
                      : 'text-[#999999] hover:bg-white/[0.04] hover:text-white'
                  }`
                }
              >
                <span className="truncate">{lang === 'bn' ? cat.nameBn : cat.nameEn}</span>
                <span className="text-xs text-[#666666] tabular-nums">{cat.videoCount}</span>
              </NavLink>
            ))}
        </div>
      </div>

      <div className="border-t border-white/[0.07] pt-5">
        <p className="mb-2 px-3 text-xs font-medium text-[#777777]">
          {lang === 'bn' ? 'ওয়ার্কস্পেস' : 'Workspace'}
        </p>
        <div className="space-y-1">
          {libraryLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#ED073B]/15 text-white'
                      : 'text-[#AAAAAA] hover:bg-white/[0.05] hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </div>

      <div className="mt-auto border-t border-white/[0.07] pt-4">
        <NavLink
          to="/legal/safety"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[#888888] transition-colors hover:bg-white/[0.04] hover:text-white"
        >
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#FF426B]" />
          <span>{t('nav.safety')}</span>
        </NavLink>
        {user && (
          <div className="mt-2 flex items-center gap-2 px-3 text-[11px] text-[#777777]">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {user.role.toUpperCase()} {user.verifiedByBackend ? '' : '· Preview'}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-white/[0.06] bg-[#08080D]/80 backdrop-blur-md transition-[width] duration-200 lg:block ${
          desktopOpen ? 'w-60' : 'w-0 overflow-hidden border-r-0'
        }`}
      >
        <div className="sticky top-16 h-[calc(100vh-4rem)] w-60">{navContent}</div>
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-[#FF1E42]/20 bg-[#08080D] shadow-[16px_0_48px_rgba(0,0,0,0.75)]">
            <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4">
              <BrandMark />
              <button
                type="button"
                onClick={onCloseMobile}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#999999] hover:bg-white/10 hover:text-white"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
          </aside>
        </div>
      )}
    </>
  );
}
