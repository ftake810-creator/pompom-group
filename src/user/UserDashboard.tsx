import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  Crown,
  Heart,
  HelpCircle,
  History,
  LogOut,
  MessageSquare,
  Settings,
  Sparkles,
  Tv,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { VideoCard } from '../video/VideoCard';
import { PaymentCard } from '../components/PaymentCard';
import { formatDateShort, getInitials } from '../utils/format';

type UserTab =
  | 'profile'
  | 'channels'
  | 'history'
  | 'saved'
  | 'liked'
  | 'comments'
  | 'notifications'
  | 'membership'
  | 'premium'
  | 'settings'
  | 'support';

export function UserDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as UserTab | null) ?? 'profile';
  const [activeTab, setActiveTab] = useState<UserTab>(initialTab);

  const { user, logout, updateCurrentUser, enterPreviewRole } = useAuth();
  const { lang } = useLanguage();
  const {
    videos,
    channels,
    comments,
    notifications,
    plans,
    likedVideoIds,
    savedVideoIds,
    watchHistoryIds,
    subscribedChannelIds,
    pushToast,
  } = usePlatform();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.fullName ?? '');
  const [mobileInput, setMobileInput] = useState(user?.mobile ?? '');

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/10 bg-[#15151D] p-10 text-center">
        <User className="mx-auto h-10 w-10 text-[#FF426B]" />
        <h1 className="mt-4 text-xl font-bold text-white">Sign in to access your Dashboard</h1>
        <p className="mt-2 text-sm text-[#999999]">
          Manage your profile, saved videos, watch history, comments, and premium access.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/auth"
            className="min-h-[42px] rounded-xl bg-[#ED073B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#FF426B]"
          >
            Login / Register
          </Link>
          <button
            type="button"
            onClick={() => enterPreviewRole('user')}
            className="min-h-[42px] rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
          >
            Preview Dashboard
          </button>
        </div>
      </div>
    );
  }

  const savedVideos = videos.filter((v) => savedVideoIds.includes(v.id));
  const likedVideos = videos.filter((v) => likedVideoIds.includes(v.id));
  const historyVideos = watchHistoryIds
    .map((id) => videos.find((v) => v.id === id))
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  const purchasedVideos = videos.filter((v) => user.purchasedVideoIds.includes(v.id));
  const myChannels = channels.filter((c) => c.ownerId === user.id || subscribedChannelIds.includes(c.id));
  const myComments = comments.filter((c) => c.userId === user.id);

  const selectTab = (tab: UserTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const navItems: { id: UserTab; label: string; icon: typeof User }[] = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'channels', label: 'My Channels', icon: Tv },
    { id: 'history', label: 'Watch History', icon: History },
    { id: 'saved', label: 'Saved Videos', icon: Bookmark },
    { id: 'liked', label: 'Liked Videos', icon: Heart },
    { id: 'comments', label: 'My Comments', icon: MessageSquare },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'membership', label: 'Membership', icon: Sparkles },
    { id: 'premium', label: 'Premium Access', icon: Crown },
    { id: 'settings', label: 'Account Settings', icon: Settings },
    { id: 'support', label: 'Help & Support', icon: HelpCircle },
  ];

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateCurrentUser({ fullName: displayName || user.fullName, mobile: mobileInput || user.mobile });
    pushToast({ variant: 'success', title: 'Profile preferences updated (preview)' });
  };

  return (
    <div className="space-y-6">
      {/* Header + Stats */}
      <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-xl font-bold text-white ${user.avatarTone}`}
            >
              {getInitials(user.fullName)}
            </span>
            <div>
              <h1 className="text-2xl font-bold text-white">{user.fullName}</h1>
              <p className="text-xs text-[#999999]">
                {user.email} · {user.mobile}
                {!user.verifiedByBackend && ' · Preview Mode'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#ED073B]/50 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-5 sm:grid-cols-4">
          <div className="rounded-xl bg-[#0D0D14] p-3.5">
            <p className="text-xs text-[#888888]">Watch History</p>
            <p className="mt-1 text-2xl font-bold text-white tabular-nums">{historyVideos.length}</p>
          </div>
          <div className="rounded-xl bg-[#0D0D14] p-3.5">
            <p className="text-xs text-[#888888]">Saved Videos</p>
            <p className="mt-1 text-2xl font-bold text-white tabular-nums">{savedVideos.length}</p>
          </div>
          <div className="rounded-xl bg-[#0D0D14] p-3.5">
            <p className="text-xs text-[#888888]">Liked Videos</p>
            <p className="mt-1 text-2xl font-bold text-white tabular-nums">{likedVideos.length}</p>
          </div>
          <div className="rounded-xl bg-[#0D0D14] p-3.5">
            <p className="text-xs text-[#888888]">Premium Unlocked</p>
            <p className="mt-1 text-2xl font-bold text-[#FF426B] tabular-nums">{purchasedVideos.length}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar tabs */}
        <nav className="flex gap-1.5 overflow-x-auto pb-2 lg:col-span-3 lg:flex-col lg:overflow-visible lg:pb-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex min-h-[42px] items-center gap-2.5 rounded-xl px-3.5 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#ED073B]/15 text-white border border-[#ED073B]/35'
                    : 'text-[#AAAAAA] hover:bg-white/[0.05] hover:text-white border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-[#FF426B]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Panel */}
        <div className="lg:col-span-9">
          {activeTab === 'profile' && (
            <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 space-y-4">
              <h2 className="text-lg font-semibold text-white">Account Profile</h2>
              <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div className="rounded-xl bg-[#0D0D14] p-4">
                  <p className="text-xs text-[#888888]">Full Name</p>
                  <p className="mt-1 font-medium text-white">{user.fullName}</p>
                </div>
                <div className="rounded-xl bg-[#0D0D14] p-4">
                  <p className="text-xs text-[#888888]">Email Address</p>
                  <p className="mt-1 font-medium text-white">{user.email}</p>
                </div>
                <div className="rounded-xl bg-[#0D0D14] p-4">
                  <p className="text-xs text-[#888888]">Mobile Number</p>
                  <p className="mt-1 font-medium text-white">{user.mobile}</p>
                </div>
                <div className="rounded-xl bg-[#0D0D14] p-4">
                  <p className="text-xs text-[#888888]">Joined</p>
                  <p className="mt-1 font-medium text-white tabular-nums">
                    {formatDateShort(user.joinedAt, lang)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'channels' && (
            <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">My & Subscribed Channels</h2>
                <Link
                  to="/creator?tab=create"
                  className="text-xs font-semibold text-[#FF426B] hover:underline"
                >
                  Apply for Creator Channel →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {myChannels.map((ch) => (
                  <Link
                    key={ch.id}
                    to={`/channel/${ch.id}`}
                    className="rounded-xl border border-white/[0.08] bg-[#0D0D14] p-4 transition-colors hover:border-[#ED073B]/45"
                  >
                    <p className="font-semibold text-white">{ch.name}</p>
                    <p className="mt-0.5 text-xs text-[#888888]">{ch.handle} · {ch.status}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Watch History</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {historyVideos.map((v) => (
                  <VideoCard key={v.id} video={v} compact />
                ))}
              </div>
            </div>
          )}

          {activeTab === 'saved' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Saved Videos</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {savedVideos.length === 0 ? (
                  <p className="col-span-full rounded-xl bg-[#15151D] p-8 text-center text-sm text-[#999999]">
                    No saved videos yet.
                  </p>
                ) : (
                  savedVideos.map((v) => <VideoCard key={v.id} video={v} compact />)
                )}
              </div>
            </div>
          )}

          {activeTab === 'liked' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Liked Videos</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {likedVideos.length === 0 ? (
                  <p className="col-span-full rounded-xl bg-[#15151D] p-8 text-center text-sm text-[#999999]">
                    No liked videos yet.
                  </p>
                ) : (
                  likedVideos.map((v) => <VideoCard key={v.id} video={v} compact />)
                )}
              </div>
            </div>
          )}

          {activeTab === 'comments' && (
            <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 space-y-3">
              <h2 className="text-lg font-semibold text-white">My Comments</h2>
              {myComments.length === 0 ? (
                <p className="text-sm text-[#999999]">You have not posted any comments yet.</p>
              ) : (
                myComments.map((c) => (
                  <div key={c.id} className="rounded-xl bg-[#0D0D14] p-4">
                    <p className="text-sm text-white">{c.content}</p>
                    <p className="mt-1 text-xs text-[#888888] tabular-nums">{c.createdAt}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="rounded-2xl border border-white/10 bg-[#15151D] divide-y divide-white/[0.06]">
              {notifications.map((n) => (
                <div key={n.id} className="p-4">
                  <p className="text-sm font-semibold text-white">
                    {lang === 'bn' ? n.titleBn : n.titleEn}
                  </p>
                  <p className="mt-1 text-xs text-[#999999]">
                    {lang === 'bn' ? n.messageBn : n.messageEn}
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'membership' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {plans.map((p) => (
                <PaymentCard
                  key={p.id}
                  plan={p}
                  isCurrent={user.membershipPlanId === p.id}
                  onSelect={(selected) => navigate(`/purchase/${selected.id}`)}
                />
              ))}
            </div>
          )}

          {activeTab === 'premium' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Purchased Premium Library</h2>
              {purchasedVideos.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-[#15151D] p-10 text-center text-sm text-[#999999]">
                  No purchased premium releases yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {purchasedVideos.map((v) => (
                    <VideoCard key={v.id} video={v} compact />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-2xl border border-white/10 bg-[#15151D] p-6 space-y-4"
            >
              <h2 className="text-lg font-semibold text-white">Account Settings</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Display Name</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Mobile Number</label>
                  <input
                    type="tel"
                    value={mobileInput}
                    onChange={(e) => setMobileInput(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#ED073B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#FF426B]"
              >
                Save Account Settings
              </button>
            </form>
          )}

          {activeTab === 'support' && (
            <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 space-y-3 text-sm text-[#CCCCCC]">
              <h2 className="text-lg font-semibold text-white">Help & Support</h2>
              <p>
                For account recovery, creator verification, or payment disputes, use your existing
                DIGITAL HUB BD support portal or submit a safety report via the Legal portal.
              </p>
              <Link
                to="/legal/safety"
                className="inline-block text-xs font-semibold text-[#FF426B] hover:underline"
              >
                Open Content Safety & Copyright Form →
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
