import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { adminApi, type AdminSecurityStatus } from '../services/adminApi';

function SecurityRow({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#070B16] px-4 py-3 text-xs">
      <span className="font-medium text-[#CBD5E1]">{label}</span>
      <span className={`inline-flex items-center gap-1.5 font-semibold ${ok ? 'text-emerald-400' : 'text-amber-300'}`}>
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        {value}
      </span>
    </div>
  );
}

export function AdminSecurityPage() {
  const { pushToast, requestConfirm } = usePlatform();
  const [data, setData] = useState<AdminSecurityStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSecurityStatus();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRevokeOthers = () => {
    requestConfirm({
      title: 'Revoke All Other Sessions',
      description:
        'Sign out every other active device and browser session across the platform? Your current administrator session will remain active.',
      destructive: true,
      confirmLabel: 'Revoke Sessions',
      onConfirm: async () => {
        setRevoking(true);
        try {
          const res = await adminApi.revokeOtherSessions();
          pushToast({
            variant: 'success',
            title: `Revoked ${res.revokedCount} session(s)`,
            description: 'All other devices must sign in again.',
          });
          await load();
        } catch (err) {
          pushToast({
            variant: 'error',
            title: err instanceof Error ? err.message : 'Failed to revoke sessions.',
          });
        } finally {
          setRevoking(false);
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Security Settings &amp; Session Controls</h2>
            <p className="mt-0.5 text-xs text-emerald-100/90">
              Authorized administrator identity is enforced exclusively on the Cloudflare Worker
              backend and never exposed publicly or in frontend code.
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

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-[#0D1324]" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
              <p className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <KeyRound className="h-4 w-4 text-[#FF3B5C]" />
                Active Sessions (Total)
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                {data.activeSessionsTotal}
              </p>
              <p className="mt-1 text-[11px] text-[#7D8BA6]">
                {data.activeAdminSessions} active admin session(s)
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
              <p className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Lock className="h-4 w-4 text-emerald-400" />
                Locked Ad Pool
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                {data.activeAdPoolSlots}/{data.totalAdPoolSlots}
              </p>
              <p className="mt-1 text-[11px] text-[#7D8BA6]">Non-editable server-side pool</p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
              <p className="flex items-center gap-2 text-xs text-[#94A3B8]">
                {data.r2Bound ? (
                  <HardDrive className="h-4 w-4 text-sky-400" />
                ) : (
                  <Database className="h-4 w-4 text-amber-300" />
                )}
                Media Storage Binding
              </p>
              <p className="mt-2 text-lg font-bold text-white">
                {data.r2Bound ? 'Cloudflare R2 + D1' : 'Cloudflare D1 Chunked'}
              </p>
              <p className="mt-1 text-[11px] text-[#7D8BA6]">
                {data.r2Bound ? 'R2 MEDIA_BUCKET active' : 'Optional R2 MEDIA_BUCKET not bound'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
              <h3 className="mb-3 text-sm font-semibold text-white">Backend Security Checklist</h3>
              <SecurityRow
                label="Server Admin Secret (ADMIN_EMAIL)"
                value={data.adminSecretConfigured ? 'Configured (Hidden)' : 'Not Set'}
                ok={data.adminSecretConfigured}
              />
              <SecurityRow
                label="Admin Password Secret (ADMIN_PASSWORD)"
                value={data.adminPasswordSecretSet ? 'Configured (Hidden)' : 'Using DB Hash'}
                ok={true}
              />
              <SecurityRow
                label="Cloudflare D1 Binding (DB)"
                value={data.d1Bound ? 'Connected' : 'Missing'}
                ok={data.d1Bound}
              />
              <SecurityRow
                label="Password Hashing"
                value={data.passwordHashing}
                ok={true}
              />
              <SecurityRow
                label="Session Storage"
                value={data.sessionTokenStorage}
                ok={true}
              />
              <SecurityRow
                label="CSRF Origin Protection"
                value={data.csrfProtection ? 'Active' : 'Disabled'}
                ok={data.csrfProtection}
              />
              <SecurityRow
                label="Session Cookie Policy"
                value={data.cookiePolicy}
                ok={data.httpsRequest}
              />
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-white">Session Management</h3>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  Revoke all other active sessions stored in Cloudflare D1 to force sign-out on
                  other browsers or mobile devices. Your current administrator session stays signed
                  in.
                </p>
              </div>
              <button
                type="button"
                disabled={revoking}
                onClick={handleRevokeOthers}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FF1E42]/40 bg-[#FF1E42]/15 px-5 text-xs font-semibold text-rose-100 transition-colors hover:bg-[#D90429] hover:text-white disabled:opacity-60 sm:w-fit"
              >
                <LogOut className="h-4 w-4" />
                {revoking ? 'Revoking sessions...' : 'Revoke All Other Sessions'}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
