import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Menu, Search, User, Globe, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { NotificationPanel } from './NotificationPanel';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { getInitials } from '../utils/format';

interface HeaderProps {
  onToggleSidebar: () => void;
}

export function Header({ onToggleSidebar }: HeaderProps) {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const { searchQuery, setSearchQuery, notifications } = usePlatform();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
    setMobileSearchOpen(false);
  };

  const accountPath = isAdmin ? '/admin' : user?.role === 'creator' ? '/creator' : '/dashboard';

  return (
    <>
      <header className="glass-header sticky top-0 z-40 h-14 border-b border-white/[0.08] md:h-16">
        <div className="flex h-full items-center justify-between gap-2 px-2.5 sm:gap-3 sm:px-4 md:gap-6 md:px-6">
          {/* Left Zone: Menu toggle + Brand */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={onToggleSidebar}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#CCCCCC] transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ED073B] sm:h-10 sm:w-10"
              aria-label="Toggle navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <BrandMark />
          </div>

          {/* Center Zone: Search Bar (desktop) */}
          <form onSubmit={handleSearchSubmit} className="hidden max-w-xl flex-1 md:flex">
            <div className="relative flex w-full items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#999999]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('nav.searchPlaceholder')}
                className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#15151D] pl-10 pr-4 text-sm text-white placeholder-[#777777] transition-colors focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
          </form>

          {/* Right Zone: Actions */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#CCCCCC] transition-colors hover:bg-white/[0.07] hover:text-white sm:h-10 sm:w-10 md:hidden"
              aria-label="Search"
            >
              {mobileSearchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex h-9 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-[#DDDDDD] transition-colors hover:bg-white/[0.07] hover:text-white whitespace-nowrap shrink-0 sm:h-10 sm:gap-1.5 sm:px-2.5"
              aria-label="Switch language"
              title={lang === 'en' ? 'Switch to Bengali' : 'ইংরেজিতে পরিবর্তন করুন'}
            >
              <Globe className="h-4 w-4 text-[#FF426B]" />
              <span className="hidden min-[380px]:inline">{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative flex h-9 w-9 items-center justify-center rounded-xl text-[#CCCCCC] transition-colors hover:bg-white/[0.07] hover:text-white sm:h-10 sm:w-10"
              aria-label={t('nav.notifications')}
            >
              <Bell className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ED073B] px-1 text-[10px] font-bold text-white tabular-nums sm:top-2 sm:right-2">
                  {unreadCount}
                </span>
              )}
            </button>

            {isAuthenticated && user ? (
              <Link
                to={accountPath}
                className="flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-[#15151D] px-1.5 text-xs font-medium text-white transition-colors hover:border-white/25 whitespace-nowrap shrink-0 sm:h-10 sm:pr-3"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br text-[10px] font-bold text-white sm:h-7 sm:w-7 sm:text-[11px] ${user.avatarTone}`}
                >
                  {getInitials(user.fullName)}
                </span>
                <span className="hidden max-w-[110px] truncate sm:inline">{user.fullName}</span>
              </Link>
            ) : (
              <Link
                to="/auth"
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 crimson-glow-sm sm:h-10 sm:px-4"
                aria-label={t('nav.login')}
              >
                <User className="h-4 w-4 sm:hidden" />
                <span className="hidden sm:inline">{t('nav.login')}</span>
              </Link>
            )}
          </div>
        </div>

        {/* Mobile expandable search row */}
        {mobileSearchOpen && (
          <div className="border-t border-white/[0.08] bg-[#0C0C12] px-4 py-2.5 md:hidden">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#999999]" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('nav.searchPlaceholder')}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#15151D] pl-9 pr-4 text-sm text-white placeholder-[#777777] focus:border-[#ED073B]/70 focus:outline-none"
              />
            </form>
          </div>
        )}
      </header>

      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
    </>
  );
}
