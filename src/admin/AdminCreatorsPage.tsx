import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  RefreshCw,
  Search,
  ShieldBan,
  UserCheck,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { adminApi, type AdminCreatorRow } from '../services/adminApi';

export function AdminCreatorsPage() {
  const { pushToast, requestConfirm } = usePlatform();
  const [creators, setCreators] = useState<AdminCreatorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'pending' | 'suspended'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getCreators();
      setCreators(res.creators);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load creators from database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return creators.filter((c) => {
      if (filter !== 'all' && c.status !== filter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.handle.toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q)
      );
    });
  }, [creators, search, filter]);

  const updateCreator = async (
    creator: AdminCreatorRow,
    patch: { status?: 'active' | 'suspended' | 'pending'; verified?: boolean }
  ) => {
    setBusyId(creator.id);
    try {
      await adminApi.updateCreatorStatus(creator.id, patch);
      setCreators((prev) =>
        prev.map((c) => (c.id === creator.id ? { ...c, ...patch } : c))
      );
      pushToast({
        variant: 'success',
        title: `Creator "${creator.name}" updated`,
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : 'Failed to update creator.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const confirmSuspend = (creator: AdminCreatorRow) => {
    requestConfirm({
      title: 'Suspend Creator',
      description: `Suspend creator profile "${creator.name}"?`,
      destructive: true,
      confirmLabel: 'Suspend',
      onConfirm: () => {
        void updateCreator(creator, { status: 'suspended' });
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search creators..."
            className="h-10 w-full rounded-xl border border-white/10 bg-[#0D1324] pl-9 pr-3 text-sm text-white placeholder-[#64748B] focus:border-[#FF1E42]/70 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1324] px-3.5 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex w-fit max-w-full flex-wrap items-center gap-1.5 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0D1324] p-1">
        {(
          [
            { id: 'all', label: `All (${creators.length})` },
            { id: 'active', label: `Active (${creators.filter((c) => c.status === 'active').length})` },
            { id: 'pending', label: `Pending (${creators.filter((c) => c.status === 'pending').length})` },
            {
              id: 'suspended',
              label: `Suspended (${creators.filter((c) => c.status === 'suspended').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
              filter === tab.id ? 'bg-[#D90429] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 text-sm text-red-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-[#0D1324]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] px-6 py-12 text-center">
          <UserCheck className="mx-auto h-9 w-9 text-[#64748B]" />
          <p className="mt-3 text-sm font-semibold text-white">No creators found</p>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Creator profiles appear automatically from Cloudflare D1 when users publish posts.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-sm font-bold text-white sm:text-base">{c.name}</h3>
                    {c.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />}
                  </div>
                  <p className="truncate text-xs text-[#94A3B8]">
                    {c.handle} · Owner: {c.ownerName}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold capitalize ${
                    c.status === 'active'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : c.status === 'pending'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-[#D90429]/20 text-rose-300'
                  }`}
                >
                  {c.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 border-y border-white/[0.06] py-2.5 text-xs text-[#CBD5E1] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-[#FF3B5C]" />
                  {c.postsCount} posts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-sky-400" />
                  {c.totalViews.toLocaleString()} views
                </span>
                <span className="text-[#94A3B8]">Joined {c.createdAt || '—'}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {c.status !== 'active' && (
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => void updateCreator(c, { status: 'active' })}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve / Activate
                  </button>
                )}
                {c.status !== 'suspended' && (
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => confirmSuspend(c)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FF1E42]/35 bg-[#D90429]/15 px-3 text-xs font-semibold text-rose-200 hover:bg-[#D90429]/30 disabled:opacity-60"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    Suspend
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === c.id}
                  onClick={() => void updateCreator(c, { verified: !c.verified })}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-white/10 hover:text-white disabled:opacity-60"
                >
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {c.verified ? 'Remove Verified' : 'Verify Creator'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
