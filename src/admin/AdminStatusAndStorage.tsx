import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  Film,
  HardDrive,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Video,
  Clock,
  FileWarning,
} from 'lucide-react';
import { adminApi, type AdminDatabaseStatus, type AdminMediaAsset, type AdminStatusData, type AdminStorageSummary } from '../services/adminApi';
import { formatBytes } from '../services/mediaUpload';
import { usePlatform } from '../context/PlatformContext';

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#FF1E42]/35 bg-[#FF1E42]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5 text-sm text-red-100">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" />
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-white hover:bg-white/10"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Retry
      </button>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sublabel,
  icon: Icon,
  accentClass = 'text-[#FF3B5C]',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: typeof Users;
  accentClass?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 transition-colors hover:border-[#FF1E42]/35 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-[#94A3B8]">{label}</span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.05]">
          <Icon className={`h-4 w-4 ${accentClass}`} />
        </span>
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight text-white tabular-nums sm:text-3xl">
        {value}
      </p>
      {sublabel && <p className="mt-1 truncate text-[11px] text-[#7D8BA6]">{sublabel}</p>}
    </div>
  );
}

function LoadingGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-[#0D1324]"
        />
      ))}
    </div>
  );
}

export function AdminStatusPage({
  onNavigate,
}: {
  onNavigate: (section: string) => void;
}) {
  const [data, setData] = useState<AdminStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getStatus();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach Cloudflare D1 backend. Deploy or run with Wrangler.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">Live System Status</h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Real-time metrics read directly from Cloudflare D1 ({data?.database.name ?? 'pom-pom-group-db'}).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-4 text-xs font-semibold text-white hover:brightness-110"
          >
            <Upload className="h-3.5 w-3.5" />
            Create New Post
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading && !data ? (
        <LoadingGrid count={8} />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <MetricCard
              label="Total Users"
              value={data.totalUsers.toLocaleString()}
              sublabel={`${data.totalCreators} creator profiles`}
              icon={Users}
              accentClass="text-sky-400"
            />
            <MetricCard
              label="Total Posts"
              value={(data.totalPosts ?? data.totalVideos).toLocaleString()}
              sublabel={`${data.rejectedPosts ?? data.rejectedVideos} unpublished/rejected`}
              icon={Film}
              accentClass="text-[#FF3B5C]"
            />
            <MetricCard
              label="Published Posts"
              value={(data.publishedPosts ?? data.publishedVideos).toLocaleString()}
              sublabel="Live on website"
              icon={CheckCircle2}
              accentClass="text-emerald-400"
            />
            <MetricCard
              label="Pending Posts"
              value={(data.pendingPosts ?? data.pendingVideos).toLocaleString()}
              sublabel="Awaiting review"
              icon={Clock}
              accentClass="text-amber-400"
            />
            <MetricCard
              label="Total Content Views"
              value={(data.totalContentViews ?? data.totalVideoViews).toLocaleString()}
              sublabel="Real views from D1"
              icon={Eye}
              accentClass="text-violet-400"
            />
            <MetricCard
              label="Advertisement Views"
              value={(data.totalAdvertisementViews ?? data.totalAdVisits).toLocaleString()}
              sublabel={`${data.activeAdPoolCount}/${data.protectedAdPoolCount} protected slots active`}
              icon={MousePointerClick}
              accentClass="text-[#FF3B5C]"
            />
            <MetricCard
              label="Storage Used"
              value={formatBytes(data.storage.usedBytes)}
              sublabel={`${data.storage.assetCount} uploaded files`}
              icon={HardDrive}
              accentClass="text-amber-400"
            />
            <MetricCard
              label="Available Storage"
              value={formatBytes(data.storage.availableBytes)}
              sublabel={`of ${formatBytes(data.storage.quotaBytes)} quota`}
              icon={Database}
              accentClass="text-emerald-400"
            />
          </div>

          {/* Storage Overview Strip + Quick Navigation */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">Storage Allocation</h3>
                  <p className="text-xs text-[#94A3B8]">{data.storage.providerLabel}</p>
                </div>
                <span className="font-mono text-sm font-bold text-white tabular-nums">
                  {data.storage.usagePercent.toFixed(2)}%
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-[#060912]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF3B5C] transition-[width] duration-300"
                  style={{ width: `${Math.max(data.storage.usedBytes > 0 ? 1 : 0, data.storage.usagePercent)}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                <div className="rounded-xl bg-[#070B16] p-3">
                  <p className="text-[#94A3B8]">Videos</p>
                  <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                    {formatBytes(data.storage.videoBytes)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#070B16] p-3">
                  <p className="text-[#94A3B8]">Thumbnails</p>
                  <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                    {formatBytes(data.storage.thumbnailBytes)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#070B16] p-3">
                  <p className="text-[#94A3B8]">Banners</p>
                  <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                    {formatBytes(data.storage.bannerBytes)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
              <button
                type="button"
                onClick={() => onNavigate('storage')}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 text-left transition-colors hover:border-[#FF1E42]/45"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF1E42]/15 text-[#FF3B5C]">
                    <HardDrive className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">Storage Management</p>
                    <p className="truncate text-xs text-[#94A3B8]">Inspect files & free unused space</p>
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('database')}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-4 text-left transition-colors hover:border-[#FF1E42]/45"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <Database className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      Database: {data.database.schemaReady ? 'Healthy' : 'Attention Needed'}
                    </p>
                    <p className="truncate text-xs text-[#94A3B8]">
                      {data.database.name} · Binding {data.database.binding}
                    </p>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function AdminStoragePage() {
  const { pushToast, requestConfirm } = usePlatform();
  const [summary, setSummary] = useState<AdminStorageSummary | null>(null);
  const [assets, setAssets] = useState<AdminMediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getStorage();
      setSummary(res.summary);
      setAssets(res.assets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load storage metrics from backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = (asset: AdminMediaAsset) => {
    requestConfirm({
      title: 'Delete Unused File',
      description: `Permanently delete "${asset.fileName}" (${formatBytes(asset.sizeBytes)})?`,
      destructive: true,
      confirmLabel: 'Delete File',
      onConfirm: async () => {
        setDeletingId(asset.id);
        try {
          const res = await adminApi.deleteMediaAsset(asset.id);
          pushToast({
            variant: 'success',
            title: 'File deleted',
            description: `Freed ${formatBytes(res.freedBytes)} of storage.`,
          });
          await load();
        } catch (err) {
          pushToast({
            variant: 'error',
            title: err instanceof Error ? err.message : 'Failed to delete file.',
          });
        } finally {
          setDeletingId(null);
        }
      },
    });
  };

  const statusTone =
    summary?.status === 'critical'
      ? 'text-[#FF3B5C] bg-[#FF1E42]/15 border-[#FF1E42]/40'
      : summary?.status === 'warning'
        ? 'text-amber-300 bg-amber-500/15 border-amber-500/35'
        : 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30';

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Storage Status</h2>
          <p className="text-xs text-[#94A3B8]">
            Actual byte usage across uploaded videos, thumbnails, banners, and logos.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1324] px-3.5 text-xs font-medium text-white hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading && !summary ? (
        <LoadingGrid count={4} />
      ) : summary ? (
        <>
          {/* Main Storage Gauge Card */}
          <div className="grid grid-cols-1 gap-5 rounded-2xl border border-white/[0.08] bg-[#0D1324] p-5 md:grid-cols-12 md:items-center sm:p-6">
            <div className="flex flex-col items-center justify-center md:col-span-4">
              <div className="relative flex h-40 w-40 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="12"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke={summary.status === 'critical' ? '#FF1E42' : summary.status === 'warning' ? '#F59E0B' : '#E11D48'}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.PI * 100}`}
                    strokeDashoffset={`${Math.PI * 100 * (1 - Math.min(100, summary.usagePercent) / 100)}`}
                  />
                </svg>
                <div className="absolute text-center">
                  <p className="font-mono text-2xl font-bold text-white tabular-nums">
                    {summary.usagePercent.toFixed(1)}%
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">Used</p>
                </div>
              </div>
            </div>

            <div className="space-y-4 md:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#94A3B8]">Active Storage Provider</p>
                  <p className="text-base font-semibold text-white">{summary.providerLabel}</p>
                </div>
                <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold capitalize ${statusTone}`}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {summary.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[#070B16] p-3.5">
                  <p className="text-[11px] text-[#94A3B8]">Total Used</p>
                  <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                    {formatBytes(summary.usedBytes)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#070B16] p-3.5">
                  <p className="text-[11px] text-[#94A3B8]">Available Space</p>
                  <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                    {formatBytes(summary.availableBytes)}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl bg-[#070B16] p-3.5 sm:col-span-1">
                  <p className="text-[11px] text-[#94A3B8]">Quota Limit</p>
                  <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                    {formatBytes(summary.quotaBytes)}
                  </p>
                </div>
              </div>

              <div className="h-3 w-full overflow-hidden rounded-full bg-[#060912]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D90429] to-[#FF3B5C]"
                  style={{ width: `${Math.max(summary.usedBytes > 0 ? 1 : 0, summary.usagePercent)}%` }}
                />
              </div>

              <p className="text-[11px] text-[#7D8BA6]">
                Max single file size on this backend: {formatBytes(summary.maxVideoBytes)} (images up to 10 MB, chunked in{' '}
                {formatBytes(summary.chunkSizeBytes)} segments).
              </p>

              {summary.provider === 'd1' && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3.5 text-xs text-amber-100/90">
                  <p className="font-semibold text-amber-200">
                    Optional Upgrade: Cloudflare R2 Object Storage (MEDIA_BUCKET)
                  </p>
                  <p className="mt-1 leading-relaxed">
                    Uploaded images are currently saved persistently in Cloudflare D1 Chunked Storage
                    (<span className="font-mono">pom-pom-group-db</span>). To switch automatically to
                    Cloudflare R2, create a bucket and add this binding to <span className="font-mono">wrangler.jsonc</span>:
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-[#060912] p-2.5 font-mono text-[11px] text-emerald-300">{`"r2_buckets": [\n  { "binding": "MEDIA_BUCKET", "bucket_name": "pom-pom-media" }\n]`}</pre>
                </div>
              )}
            </div>
          </div>

          {/* Breakdown Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <MetricCard
              label="Video Storage"
              value={formatBytes(summary.videoBytes)}
              sublabel={`${summary.videoFileCount} video files`}
              icon={Video}
              accentClass="text-[#FF3B5C]"
            />
            <MetricCard
              label="Thumbnail Storage"
              value={formatBytes(summary.thumbnailBytes)}
              sublabel={`${summary.thumbnailFileCount} thumbnails`}
              icon={ImageIcon}
              accentClass="text-sky-400"
            />
            <MetricCard
              label="Banner Storage"
              value={formatBytes(summary.bannerBytes)}
              sublabel={`${summary.bannerFileCount} banners`}
              icon={Layers}
              accentClass="text-violet-400"
            />
            <MetricCard
              label="Logo Assets"
              value={formatBytes(summary.logoBytes)}
              sublabel={`${summary.logoFileCount} logos`}
              icon={HardDrive}
              accentClass="text-emerald-400"
            />
          </div>

          {/* Stored Files Table */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0D1324] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5 sm:px-5">
              <h3 className="text-sm font-semibold text-white">
                Stored Media Files ({assets.length})
              </h3>
            </div>
            {assets.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#94A3B8]">
                No uploaded files in storage yet. Use Upload Video, Banner Management, or Thumbnail Management to add media.
              </div>
            ) : (
              <>
                {/* Mobile list */}
                <div className="divide-y divide-white/[0.06] md:hidden">
                  {assets.map((asset) => (
                    <div key={asset.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{asset.fileName}</p>
                        <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
                          {asset.assetType} · {formatBytes(asset.sizeBytes)} ·{' '}
                          <span className={asset.inUse ? 'text-emerald-400' : 'text-amber-300'}>
                            {asset.inUse ? 'In use' : 'Unused'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={asset.inUse || deletingId === asset.id}
                        onClick={() => handleDelete(asset)}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF1E42]/15 text-[#FF3B5C] disabled:opacity-35"
                        aria-label="Delete unused file"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="border-b border-white/[0.07] text-xs text-[#94A3B8]">
                      <tr>
                        <th className="px-5 py-3 font-medium">File Name</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 font-medium">Backend</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Size</th>
                        <th className="px-5 py-3 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {assets.map((asset) => (
                        <tr key={asset.id} className="hover:bg-white/[0.02]">
                          <td className="max-w-[260px] truncate px-5 py-3 font-medium text-white">
                            {asset.fileName}
                          </td>
                          <td className="px-4 py-3 text-xs capitalize text-[#CBD5E1]">
                            {asset.assetType}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs uppercase text-[#94A3B8]">
                            {asset.storageBackend}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className={asset.inUse ? 'text-emerald-400' : 'text-amber-300'}>
                              {asset.inUse ? 'In Use' : 'Unused'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-white tabular-nums">
                            {formatBytes(asset.sizeBytes)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              disabled={asset.inUse || deletingId === asset.id}
                              onClick={() => handleDelete(asset)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#FF1E42]/15 px-2.5 py-1.5 text-xs font-medium text-[#FF3B5C] hover:bg-[#FF1E42]/25 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function AdminDatabasePage() {
  const { pushToast } = usePlatform();
  const [status, setStatus] = useState<AdminDatabaseStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getDatabaseStatus();
      setStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect database tables.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await adminApi.verifyDatabase();
      if (res.ok) {
        pushToast({
          variant: 'success',
          title: 'Database tables verified',
          description: 'All required tables exist safely with existing data preserved.',
        });
      } else {
        pushToast({
          variant: 'warning',
          title: 'Some tables missing',
          description: res.missingTables.join(', '),
        });
      }
      await load();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : 'Database verification failed.',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Database Status</h2>
          <p className="text-xs text-[#94A3B8]">
            Cloudflare D1 table readiness and live row counts (read-only diagnostics).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D90429] to-[#FF1E42] px-4 text-xs font-semibold text-white disabled:opacity-60"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {verifying ? 'Verifying...' : 'Verify Schema'}
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1324] px-3.5 text-xs font-medium text-white hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading && !status ? (
        <LoadingGrid count={4} />
      ) : status ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Database Name"
              value="D1"
              sublabel={status.databaseName}
              icon={Database}
              accentClass="text-sky-400"
            />
            <MetricCard
              label="Worker Binding"
              value={status.binding}
              sublabel={status.connected ? 'Connected' : 'Disconnected'}
              icon={CheckCircle2}
              accentClass="text-emerald-400"
            />
            <MetricCard
              label="Schema Status"
              value={status.schemaReady ? 'Ready' : 'Incomplete'}
              sublabel={`${status.missingTables.length} missing tables`}
              icon={status.schemaReady ? ShieldCheck : FileWarning}
              accentClass={status.schemaReady ? 'text-emerald-400' : 'text-amber-400'}
            />
            <MetricCard
              label="Storage Backend"
              value={status.storageProvider.includes('R2') ? 'R2 + D1' : 'D1'}
              sublabel={status.storageProvider}
              icon={HardDrive}
              accentClass="text-[#FF3B5C]"
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0D1324]">
            <div className="border-b border-white/[0.07] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-white">Tables ({status.tables.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-sm">
                <thead className="border-b border-white/[0.07] text-xs text-[#94A3B8]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Table Name</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Rows</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {status.tables.map((t) => (
                    <tr key={t.name} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3 font-mono text-xs text-white">{t.name}</td>
                      <td className="px-4 py-3 text-xs">
                        {t.exists ? (
                          <span className="text-emerald-400">Exists</span>
                        ) : (
                          <span className="text-[#FF3B5C]">Missing</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-white tabular-nums">
                        {t.rowCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
