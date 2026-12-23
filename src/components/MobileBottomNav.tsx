import { NavLink } from 'react-router-dom';
import { Compass, Flame, Home, Smartphone, User } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function MobileBottomNav() {
  const { t } = useLanguage();

  const tabs = [
    { to: '/', label: t('nav.home'), icon: Home, end: true },
    { to: '/category/trending', label: t('nav.trending'), icon: Flame },
    { to: '/browse', label: t('nav.categories'), icon: Compass },
    { to: '/download', label: 'App', icon: Smartphone },
    { to: '/dashboard', label: 'Profile', icon: User },
  ];

  return (
    <nav
      className="glass-header fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.09] pb-[env(safe-area-inset-bottom)] lg:hidden"
      aria-label="Mobile navigation"
    >
      <div className="grid h-14 grid-cols-5 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex h-full min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#FF426B]' : 'text-[#888888] hover:text-white'
                }`
              }
            >
              <Icon className="h-[19px] w-[19px] shrink-0" />
              <span className="truncate max-w-full">{tab.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
