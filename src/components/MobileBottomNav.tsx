import { NavLink } from 'react-router-dom';
import { Clapperboard, Compass, Flame, Home, User } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function MobileBottomNav() {
  const { t } = useLanguage();

  const tabs = [
    { to: '/', label: t('nav.home'), icon: Home, end: true },
    { to: '/category/trending', label: t('nav.trending'), icon: Flame },
    { to: '/browse', label: t('nav.categories'), icon: Compass },
    { to: '/creator', label: 'Studio', icon: Clapperboard },
    { to: '/dashboard', label: 'Profile', icon: User },
  ];

  return (
    <nav
      className="glass-header fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.09] lg:hidden"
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
                `flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#FF426B]' : 'text-[#888888] hover:text-white'
                }`
              }
            >
              <Icon className="h-[19px] w-[19px]" />
              <span className="truncate max-w-[64px]">{tab.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
