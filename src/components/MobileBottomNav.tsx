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
      className="glass-header fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.09] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_rgba(0,0,0,0.5)] lg:hidden"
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
                `relative flex h-full min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#FF3B5C]' : 'text-[#8C8C99] hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 h-0.5 w-7 rounded-full bg-[#FF1E42] shadow-[0_0_10px_rgba(255,30,66,0.9)]"
                    />
                  )}
                  <Icon className="h-[19px] w-[19px] shrink-0" />
                  <span className="truncate max-w-full">{tab.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
