import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Eye,
  Film,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { adminApi, type AdminAdsSummary, type AdminUserRow } from '../services/adminApi';
import { DeviceImageUploader } from './AdminVideoAndBannerTools';

/**
 * STRICTLY READ-ONLY Advertisement Settings Page.
 * The 11 platform advertisement URLs are locked on the backend and
 * never displayed as raw editable URLs or modifiable through the Admin Panel.
 */
export function AdminAdsReadOnlyPage() {
  const [summary, setSummary] = useState<AdminAdsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAdsSummary();
      setSummary(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load advertisement statistics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const maxVisits = useMemo(
    () => Math.max(1, ...(summary?.slots.map((s) => s.visits) ?? [1])),
    [summary]
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Protected Automatic Advertisement System</h2>
            <p className="mt-0.5 text-xs text-emerald-100/90">
              All {summary?.totalSlots ?? 11} platform advertisement URLs are locked strictly on the backend.
              They cannot be viewed, edited, deleted, or replaced through the Admin Panel.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-medium text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" />
          <span>{error}</span>
        </div>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Protected Pool</p>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                {summary.totalSlots}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Active Slots</p>
              <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                {summary.activeSlots}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Auto Ads / Video</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#FF3B5C] tabular-nums">
                {summary.adsPerVideo}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Recorded Ad Visits</p>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                {summary.totalVisits.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <BarChart3 className="h-4 w-4 text-[#FF3B5C]" />
                Anonymous Slot Visit Breakdown (Read-Only)
              </h3>
              <span className="text-xs text-[#94A3B8]">Raw URLs hidden</span>
            </div>
            <div className="space-y-3">
              {summary.slots.map((slot) => {
                const pct = Math.round((slot.visits / maxVisits) * 100);
                return (
                  <div key={slot.slotNumber} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-medium text-white">
                        <Lock className="h-3 w-3 text-[#64748B]" />
                        {slot.label}
                      </span>
                      <span className="font-mono text-[#CBD5E1] tabular-nums">
                        {slot.visits.toLocaleString()} visits ·{' '}
                        <span className={slot.enabled ? 'text-emerald-400' : 'text-[#94A3B8]'}>
                          {slot.enabled ? 'Active' : 'Disabled'}
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#060912]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF3B5C]"
                        style={{ width: `${slot.visits > 0 ? Math.max(2, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminAdsManagementPage() {
  const [summary, setSummary] = useState<AdminAdsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAdsSummary();
      setSummary(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load advertisement pool status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const disabledSlots = summary ? Math.max(0, summary.totalSlots - summary.activeSlots) : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Locked Advertisement Pool Management</h2>
            <p className="mt-0.5 text-xs text-emerald-100/90">
              This is a read-only policy view. All {summary?.totalSlots ?? 11} platform advertisement
              links are securely locked on the backend — raw URLs are hidden and cannot be edited,
              replaced, or deleted from the Admin Dashboard.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-medium text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" />
          <span>{error}</span>
        </div>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Pool Lock Status</p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-lg font-bold text-emerald-400">
                <Lock className="h-4 w-4" />
                Locked
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Total Pool Slots</p>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                {summary.totalSlots}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Active / Disabled</p>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                <span className="text-emerald-400">{summary.activeSlots}</span>
                <span className="mx-1 text-sm text-[#64748B]">/</span>
                <span className="text-[#94A3B8]">{disabledSlots}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5">
              <p className="text-xs text-[#94A3B8]">Auto-Assigned / Post</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#FF3B5C] tabular-nums">
                {summary.adsPerVideo}
              </p>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Automatic Assignment &amp; Verification Rules
            </h3>
            <ul className="space-y-2 text-xs leading-relaxed text-[#CBD5E1]">
              <li>• Every newly created image post is automatically assigned {summary.adsPerVideo} unique links selected from the locked {summary.totalSlots}-URL server-side pool.</li>
              <li>• Client-supplied advertisement URLs are strictly ignored by the Cloudflare Worker backend.</li>
              <li>• Viewers complete sequential 5-second link-visit countdown steps that are verified and persisted in Cloudflare D1 before unlocking the post.</li>
              <li>• Editing post details never modifies or removes its assigned advertisement links.</li>
              <li>• All admin mutation endpoints for the ad pool are permanently locked (HTTP 403 AD_POOL_LOCKED).</li>
            </ul>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Pool Slot Inventory (Anonymous)</h3>
              <span className="text-xs text-[#94A3B8]">URLs hidden for protection</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {summary.slots.map((slot) => (
                <div
                  key={slot.slotNumber}
                  className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#070B16] px-3.5 py-2.5 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-white">
                    <Lock className="h-3.5 w-3.5 text-[#64748B]" />
                    {slot.label}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      slot.enabled
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-white/5 text-[#94A3B8]'
                    }`}
                  >
                    {slot.enabled ? 'Locked · Active' : 'Disabled'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { pushToast, requestConfirm } = usePlatform();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [viewingUser, setViewingUser] = useState<AdminUserRow | null>(null);
  const [userVideos, setUserVideos] = useState<
    Array<{ id: string; titleEn: string; status: string; views: number; partsCount: number; uploadDate: string }>
  >([]);
  const [videosLoading, setVideosLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getUsers();
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users from D1 database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q)
    );
  }, [users, search]);

  const handleToggleStatus = async (u: AdminUserRow) => {
    const next = u.status === 'active' ? 'suspended' : 'active';
    try {
      await adminApi.updateUserStatus(u.id, next);
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, status: next } : x)));
      pushToast({ variant: 'success', title: `Account marked as ${next}` });
    } catch (err) {
      pushToast({ variant: 'error', title: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  const handleToggleUpload = async (u: AdminUserRow) => {
    const next = !u.canUpload;
    try {
      await adminApi.updateUserUploadPermission(u.id, next);
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, canUpload: next } : x)));
      pushToast({
        variant: 'info',
        title: next ? 'Upload permission enabled' : 'Upload permission paused',
      });
    } catch (err) {
      pushToast({ variant: 'error', title: err instanceof Error ? err.message : 'Permission update failed.' });
    }
  };

  const handleDeleteUser = (u: AdminUserRow) => {
    if (u.id === currentUser?.id || u.role === 'admin') {
      pushToast({
        variant: 'warning',
        title: 'Protected account',
        description: 'Administrator accounts cannot be deleted from the dashboard.',
      });
      return;
    }
    requestConfirm({
      title: 'Delete User Account',
      description: `Permanently delete "${u.fullName}" (${u.email}) and revoke all of their active sessions?`,
      destructive: true,
      confirmLabel: 'Delete User',
      onConfirm: async () => {
        try {
          await adminApi.deleteUser(u.id);
          setUsers((prev) => prev.filter((x) => x.id !== u.id));
          if (viewingUser?.id === u.id) setViewingUser(null);
          pushToast({ variant: 'success', title: 'User account deleted' });
        } catch (err) {
          pushToast({
            variant: 'error',
            title: err instanceof Error ? err.message : 'Failed to delete user.',
          });
        }
      },
    });
  };

  const openUserDetails = async (u: AdminUserRow) => {
    setViewingUser(u);
    setUserVideos([]);
    setVideosLoading(true);
    try {
      const res = await adminApi.getUserVideos(u.id);
      setUserVideos(res.videos);
    } catch {
      setUserVideos([]);
    } finally {
      setVideosLoading(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or mobile..."
            className="h-10 w-full rounded-xl border border-white/10 bg-[#0D1324] pl-9 pr-3 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42]/70 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex min-h-[40px] w-fit items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1324] px-3.5 text-xs font-medium text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh ({users.length})
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          {error}
        </div>
      )}

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {filtered.map((u) => (
          <div key={u.id} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">{u.fullName}</p>
                <p className="break-all text-xs text-[#CBD5E1]">{u.email}</p>
                <p className="text-xs text-[#94A3B8]">{u.mobile} · {u.videosCount} video(s)</p>
              </div>
              <span
                className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold capitalize ${
                  u.status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-[#FF1E42]/15 text-[#FF3B5C]'
                }`}
              >
                {u.status}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void openUserDetails(u)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-white/[0.08] px-3 text-xs text-white"
              >
                <Eye className="h-3.5 w-3.5" />
                Details
              </button>
              <button
                type="button"
                onClick={() => void handleToggleUpload(u)}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-medium ${
                  u.canUpload ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-[#94A3B8]'
                }`}
              >
                Upload: {u.canUpload ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => void handleToggleStatus(u)}
                className="min-h-[38px] rounded-xl border border-white/15 px-3 text-xs font-medium text-white"
              >
                {u.status === 'active' ? 'Suspend' : 'Activate'}
              </button>
              <button
                type="button"
                disabled={u.id === currentUser?.id || u.role === 'admin'}
                onClick={() => handleDeleteUser(u)}
                className="ml-auto inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-[#FF1E42]/15 text-[#FF3B5C] disabled:cursor-not-allowed disabled:opacity-35"
                aria-label="Delete user"
                title={u.role === 'admin' ? 'Protected admin account' : 'Delete user'}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#0D1324] md:block">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-white/[0.07] text-xs text-[#94A3B8]">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Email / Mobile</th>
              <th className="px-4 py-3 font-medium text-right">Videos</th>
              <th className="px-4 py-3 font-medium">Upload Access</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {filtered.map((u) => (
              <tr key={u.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3">
                  <p className="font-medium text-white">{u.fullName}</p>
                  <p className="text-[11px] uppercase text-[#FF3B5C]">{u.role}</p>
                </td>
                <td className="px-4 py-3 text-xs text-[#CBD5E1]">
                  {u.email}
                  <span className="block text-[#94A3B8]">{u.mobile}</span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-white tabular-nums">
                  {u.videosCount}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleUpload(u)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      u.canUpload ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-[#94A3B8]'
                    }`}
                  >
                    {u.canUpload ? 'Allowed' : 'Paused'}
                  </button>
                </td>
                <td className="px-4 py-3 text-xs capitalize">
                  <span className={u.status === 'active' ? 'text-emerald-400' : 'text-[#FF3B5C]'}>
                    {u.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => void openUserDetails(u)}
                    className="rounded-lg bg-white/[0.08] px-2.5 py-1.5 text-xs text-white hover:bg-white/15"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(u)}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                  >
                    {u.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    disabled={u.id === currentUser?.id || u.role === 'admin'}
                    onClick={() => handleDeleteUser(u)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#FF3B5C] hover:bg-[#FF1E42]/20 disabled:cursor-not-allowed disabled:opacity-35"
                    aria-label="Delete user"
                    title={u.role === 'admin' ? 'Protected admin account' : 'Delete user'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* User Details & Uploaded Videos Modal */}
      {viewingUser && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-2 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setViewingUser(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1324] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-white/[0.08] p-5">
              <div>
                <h3 className="text-base font-bold text-white">{viewingUser.fullName}</h3>
                <p className="text-xs uppercase text-[#FF3B5C]">{viewingUser.role}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-[#CBD5E1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="space-y-1.5 rounded-xl bg-[#070B16] p-4 text-xs text-[#CBD5E1]">
                <p className="break-all"><span className="text-[#94A3B8]">Email:</span> {viewingUser.email}</p>
                <p><span className="text-[#94A3B8]">Mobile:</span> {viewingUser.mobile}</p>
                <p><span className="text-[#94A3B8]">Joined:</span> {viewingUser.joinedAt}</p>
                <p><span className="text-[#94A3B8]">Status:</span> {viewingUser.status}</p>
                <p><span className="text-[#94A3B8]">Upload Permission:</span> {viewingUser.canUpload ? 'Allowed' : 'Paused'}</p>
              </div>
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Film className="h-3.5 w-3.5 text-[#FF3B5C]" />
                  Uploaded Videos ({userVideos.length})
                </h4>
                {videosLoading ? (
                  <p className="text-xs text-[#94A3B8]">Loading user videos...</p>
                ) : userVideos.length === 0 ? (
                  <p className="rounded-xl bg-[#070B16] p-3 text-xs text-[#94A3B8]">
                    This user has not uploaded any videos yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {userVideos.map((v) => (
                      <div key={v.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#070B16] p-3 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-white">{v.titleEn}</p>
                          <p className="text-[11px] text-[#94A3B8]">{v.uploadDate} · {v.partsCount} part(s)</p>
                        </div>
                        <span className="shrink-0 capitalize text-emerald-400">{v.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminAppSettingsPage() {
  const { siteSettings, updateSiteSettings, pushToast } = usePlatform();
  const [saving, setSaving] = useState(false);

  const app = siteSettings.appDownload ?? {
    appName: siteSettings.siteName,
    version: '1.0.0',
    apkUrl: '',
    apkSizeLabel: 'TBA',
    minAndroidVersion: 'Android 8.0+',
    releaseNotesEn: '',
    releaseNotesBn: '',
    comingSoon: true,
    updatedAt: new Date().toISOString().slice(0, 10),
  };

  useEffect(() => {
    void adminApi
      .getSettings()
      .then((res) => {
        if (res.settings) updateSiteSettings(res.settings);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePersist = async () => {
    setSaving(true);
    try {
      await adminApi.saveSettings(siteSettings);
      pushToast({ variant: 'success', title: 'App settings saved to database' });
    } catch (err) {
      pushToast({ variant: 'error', title: err instanceof Error ? err.message : 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-5 w-5 text-[#FF3B5C]" />
          <h2 className="text-lg font-bold text-white">App Settings (Android & PWA)</h2>
        </div>
        <button
          type="button"
          onClick={() => void handlePersist()}
          disabled={saving}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-4 text-xs font-semibold text-white disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#070B16] px-4 py-3 text-sm text-white">
        <span>Show "Coming Soon" instead of APK download link</span>
        <input
          type="checkbox"
          checked={app.comingSoon}
          onChange={(e) =>
            updateSiteSettings({
              appDownload: { ...app, comingSoon: e.target.checked, updatedAt: new Date().toISOString().slice(0, 10) },
            })
          }
          className="h-4 w-4 accent-[#FF1E42]"
        />
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-[#CBD5E1]">
          <span>App Name</span>
          <input
            type="text"
            value={app.appName}
            onChange={(e) => updateSiteSettings({ appDownload: { ...app, appName: e.target.value } })}
            className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
        </label>
        <label className="space-y-1 text-xs text-[#CBD5E1]">
          <span>Version (e.g. 1.0.0)</span>
          <input
            type="text"
            value={app.version}
            onChange={(e) => updateSiteSettings({ appDownload: { ...app, version: e.target.value } })}
            className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
        </label>
        <label className="space-y-1 text-xs text-[#CBD5E1]">
          <span>APK File Size (e.g. 18 MB)</span>
          <input
            type="text"
            value={app.apkSizeLabel}
            onChange={(e) => updateSiteSettings({ appDownload: { ...app, apkSizeLabel: e.target.value } })}
            className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
        </label>
        <label className="space-y-1 text-xs text-[#CBD5E1]">
          <span>Min Android Version</span>
          <input
            type="text"
            value={app.minAndroidVersion}
            onChange={(e) => updateSiteSettings({ appDownload: { ...app, minAndroidVersion: e.target.value } })}
            className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
          />
        </label>
      </div>

      <label className="block space-y-1 text-xs text-[#CBD5E1]">
        <span>Android APK Download URL (https://...)</span>
        <input
          type="url"
          placeholder="https://example.com/pom-pom-group.apk"
          value={app.apkUrl}
          onChange={(e) =>
            updateSiteSettings({
              appDownload: { ...app, apkUrl: e.target.value, updatedAt: new Date().toISOString().slice(0, 10) },
            })
          }
          className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white placeholder-[#64748B]"
        />
      </label>

      <label className="block space-y-1 text-xs text-[#CBD5E1]">
        <span>Release Notes (English)</span>
        <textarea
          rows={2}
          value={app.releaseNotesEn}
          onChange={(e) => updateSiteSettings({ appDownload: { ...app, releaseNotesEn: e.target.value } })}
          className="w-full rounded-xl border border-white/10 bg-[#070B16] p-3 text-xs text-white"
        />
      </label>

      <label className="block space-y-1 text-xs text-[#CBD5E1]">
        <span>Release Notes (Bengali)</span>
        <textarea
          rows={2}
          value={app.releaseNotesBn}
          onChange={(e) => updateSiteSettings({ appDownload: { ...app, releaseNotesBn: e.target.value } })}
          className="w-full rounded-xl border border-white/10 bg-[#070B16] p-3 text-xs text-white"
        />
      </label>
    </div>
  );
}

export function AdminWebsiteSettingsPage() {
  const {
    siteSettings,
    updateSiteSettings,
    categories,
    upsertCategory,
    deleteCategory,
    pushToast,
  } = usePlatform();
  const [saving, setSaving] = useState(false);
  const [newCatNameEn, setNewCatNameEn] = useState('');
  const [newCatNameBn, setNewCatNameBn] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');

  useEffect(() => {
    void adminApi
      .getSettings()
      .then((res) => {
        if (res.settings) updateSiteSettings(res.settings);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePersist = async () => {
    setSaving(true);
    try {
      await adminApi.saveSettings(siteSettings);
      pushToast({ variant: 'success', title: 'Website settings saved to database' });
    } catch (err) {
      pushToast({ variant: 'error', title: err instanceof Error ? err.message : 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const toggles: { key: keyof typeof siteSettings; label: string }[] = [
    { key: 'showHeroSection', label: 'Show Hero Banner Carousel' },
    { key: 'showTrendingSection', label: 'Show Trending Videos Section' },
    { key: 'showLatestSection', label: 'Show Latest Videos Section' },
    { key: 'showMostViewedSection', label: 'Show Most Viewed Section' },
    { key: 'showCreatorsSection', label: 'Show Featured Creators Section' },
    { key: 'showPremiumSection', label: 'Show Premium Videos Section' },
    { key: 'showPromoBanner', label: 'Show Creator Subscription Promo Banner' },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Website Settings</h2>
          <p className="text-xs text-[#94A3B8]">
            Manage brand identity, homepage sections, 18+ age verification, and security status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handlePersist()}
          disabled={saving}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-4 text-xs font-semibold text-white disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save to Database'}
        </button>
      </div>

      {/* Brand Identity */}
      <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
        <h3 className="text-sm font-semibold text-white">Brand Identity & Logo</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-[#CBD5E1]">
            <span>Website Name</span>
            <input
              type="text"
              value={siteSettings.siteName}
              onChange={(e) => updateSiteSettings({ siteName: e.target.value })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
            />
          </label>
          <label className="space-y-1 text-xs text-[#CBD5E1]">
            <span>Header Logo Text</span>
            <input
              type="text"
              value={siteSettings.logoText}
              onChange={(e) => updateSiteSettings({ logoText: e.target.value })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#070B16] px-3 text-sm text-white"
            />
          </label>
        </div>
        <DeviceImageUploader
          label="Website Logo Image (Upload from Device)"
          assetType="logo"
          aspectClass="h-24"
          recommendedText="PNG/JPG/WebP logo image"
          previewUrl={siteSettings.logoImageUrl}
          onUploaded={(asset) => updateSiteSettings({ logoImageUrl: asset.url })}
        />
      </div>

      {/* Homepage Sections */}
      <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
        <h3 className="text-sm font-semibold text-white">Homepage Sections</h3>
        {toggles.map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#070B16] px-4 py-3 text-sm text-white"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={Boolean(siteSettings[item.key])}
              onChange={(e) => updateSiteSettings({ [item.key]: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[#FF1E42]"
            />
          </label>
        ))}
      </div>

      {/* Age Gate & Consent */}
      <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
        <h3 className="text-sm font-semibold text-white">Age Verification & Upload Policy</h3>
        <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#070B16] px-4 py-3 text-sm text-white">
          <span>Enable 18+ Age Confirmation Screen</span>
          <input
            type="checkbox"
            checked={siteSettings.ageGateEnabled}
            onChange={(e) => updateSiteSettings({ ageGateEnabled: e.target.checked })}
            className="h-4 w-4 accent-[#FF1E42]"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#070B16] px-4 py-3 text-sm text-white">
          <span>Require Consent Declaration on Upload</span>
          <input
            type="checkbox"
            checked={siteSettings.requireConsentDeclaration}
            onChange={(e) => updateSiteSettings({ requireConsentDeclaration: e.target.checked })}
            className="h-4 w-4 accent-[#FF1E42]"
          />
        </label>
      </div>

      {/* Category Management */}
      <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
        <div>
          <h3 className="text-sm font-semibold text-white">Category Management</h3>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Manage categories available during upload and public browsing. Click &quot;Save to Database&quot; above to persist changes.
          </p>
        </div>
        <div className="space-y-2">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#070B16] px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <span className="font-semibold text-white">{cat.nameEn}</span>
                <span className="ml-2 text-[#94A3B8]">({cat.slug})</span>
                <span className="ml-2 text-[#64748B] tabular-nums">{cat.videoCount} posts</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => upsertCategory({ ...cat, enabled: !cat.enabled })}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${
                    cat.enabled
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-white/5 text-[#94A3B8]'
                  }`}
                >
                  {cat.enabled ? 'Enabled' : 'Disabled'}
                </button>
                {cat.slug !== 'trending' && (
                  <button
                    type="button"
                    onClick={() => deleteCategory(cat.id)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#FF3B5C] hover:bg-[#FF1E42]/20"
                    aria-label={`Remove ${cat.nameEn}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-3">
          <input
            type="text"
            placeholder="Name (English)"
            value={newCatNameEn}
            onChange={(e) => setNewCatNameEn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#070B16] px-3 text-xs text-white"
          />
          <input
            type="text"
            placeholder="Name (Bengali)"
            value={newCatNameBn}
            onChange={(e) => setNewCatNameBn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#070B16] px-3 text-xs text-white"
          />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="slug (e.g. lifestyle)"
              value={newCatSlug}
              onChange={(e) => setNewCatSlug(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#070B16] px-3 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                const nameEn = newCatNameEn.trim();
                const slug = (newCatSlug.trim() || nameEn)
                  .toLowerCase()
                  .replace(/[^a-z0-9-]+/g, '-')
                  .replace(/^-+|-+$/g, '');
                if (!nameEn || !slug) {
                  pushToast({ variant: 'error', title: 'Category name and slug are required.' });
                  return;
                }
                if (categories.some((c) => c.slug === slug)) {
                  pushToast({ variant: 'warning', title: 'A category with that slug already exists.' });
                  return;
                }
                upsertCategory({
                  id: `cat_${slug}_${Date.now().toString(36)}`,
                  slug,
                  nameEn,
                  nameBn: newCatNameBn.trim() || nameEn,
                  descriptionEn: `${nameEn} posts`,
                  descriptionBn: `${newCatNameBn.trim() || nameEn} পোস্ট`,
                  videoCount: 0,
                  enabled: true,
                });
                setNewCatNameEn('');
                setNewCatNameBn('');
                setNewCatSlug('');
              }}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>
      </div>

      {/* Security Summary */}
      <div className="space-y-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Security & Privacy Safeguards
        </h3>
        <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
          <li>• Authorized administrator credentials remain strictly server-side only.</li>
          <li>• Sessions use HTTP-only cookies stored as SHA-256 hashes in Cloudflare D1.</li>
          <li>• Passwords are salted and hashed with PBKDF2-SHA256 (100,000 iterations).</li>
          <li>• The 11 platform advertisement URLs are locked on the backend and cannot be edited.</li>
        </ul>
      </div>
    </div>
  );
}
