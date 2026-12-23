import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const { lang } = useLanguage();

  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-1/2 z-[95] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-500/40 bg-[#1D1610]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md lg:bottom-6"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {lang === 'bn'
          ? 'আপনি এখন অফলাইনে আছেন'
          : 'You are offline — showing cached content'}
      </span>
    </div>
  );
}
