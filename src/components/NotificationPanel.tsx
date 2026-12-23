import { Link } from 'react-router-dom';
import { Bell, CheckCheck, CreditCard, Film, Heart, MessageSquare, Megaphone, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import type { NotificationType } from '../types';

interface NotificationPanelProps {
  open: boolean;
  onClose: () => void;
}

function getTypeIcon(type: NotificationType) {
  switch (type) {
    case 'new_video':
      return Film;
    case 'payment_status':
      return CreditCard;
    case 'comment':
      return MessageSquare;
    case 'like':
      return Heart;
    case 'membership_expiry':
      return Sparkles;
    case 'announcement':
      return Megaphone;
    default:
      return Bell;
  }
}

export function NotificationPanel({ open, onClose }: NotificationPanelProps) {
  const { notifications, markNotificationRead, markAllNotificationsRead } = usePlatform();
  const { lang, t } = useLanguage();

  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 md:inset-auto md:top-16 md:right-6">
      <div className="fixed inset-0 bg-black/50 md:bg-transparent" onClick={onClose} aria-hidden="true" />
      <div className="glass-panel animate-modal relative mx-auto mt-14 w-[calc(100%-2rem)] max-w-sm overflow-hidden rounded-2xl border border-white/10 shadow-2xl md:mx-0 md:mt-0 md:w-96">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-white">{t('nav.notifications')}</h3>
            <p className="text-xs text-[#999999] tabular-nums">
              {unreadCount} {lang === 'bn' ? 'টি অপঠিত' : 'unread'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#FF426B] transition-colors hover:bg-white/5"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'সব পঠিত' : 'Mark all'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#999999] transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="max-h-96 divide-y divide-white/5 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#999999]">{t('common.empty')}</div>
          ) : (
            notifications.map((item) => {
              const Icon = getTypeIcon(item.type);
              const content = (
                <div
                  className={`flex gap-3 px-4 py-3.5 transition-colors hover:bg-white/5 ${
                    item.read ? 'opacity-75' : 'bg-[#ED073B]/[0.06]'
                  }`}
                >
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[#FF426B]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-white leading-snug">
                        {lang === 'bn' ? item.titleBn : item.titleEn}
                      </p>
                      <span className="shrink-0 text-[11px] text-[#999999] tabular-nums">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#BBBBBB]">
                      {lang === 'bn' ? item.messageBn : item.messageEn}
                    </p>
                  </div>
                </div>
              );

              if (item.linkTo) {
                return (
                  <Link
                    key={item.id}
                    to={item.linkTo}
                    onClick={() => {
                      markNotificationRead(item.id);
                      onClose();
                    }}
                    className="block"
                  >
                    {content}
                  </Link>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => markNotificationRead(item.id)}
                  className="block w-full text-left"
                >
                  {content}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
