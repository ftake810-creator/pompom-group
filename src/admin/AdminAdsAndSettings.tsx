import { useState } from 'react';
import { BarChart3, Plus, Shuffle, Smartphone, Trash2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { isSafeHttpUrl } from '../utils/format';
import { ImagePickerField } from './AdminVideoAndBannerTools';
import type { AdGroup, AdSlot } from '../types';

export function AdminAdsManager() {
  const { ads, adGroups, siteSettings, updateSiteSettings, upsertAdSlot, deleteAdSlot, requestConfirm, pushToast } =
    usePlatform();
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [networkName, setNetworkName] = useState('Configured Network');
  const [targetUrl, setTargetUrl] = useState('');
  const [groupId, setGroupId] = useState(adGroups[0]?.id ?? 'grp-standard');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeHttpUrl(targetUrl)) {
      pushToast({
        variant: 'error',
        title: 'Invalid advertisement URL',
        description: 'Only https:// or http:// URLs are allowed.',
      });
      return;
    }
    const nextOrder = ads.filter((a) => a.groupId === groupId).length + 1;
    const slot: AdSlot = {
      id: `ad-${Date.now()}`,
      groupId,
      order: nextOrder,
      titleEn: titleEn.trim() || `Sponsor Slot ${nextOrder}`,
      titleBn: titleBn.trim() || titleEn.trim() || `স্পনসর স্লট ${nextOrder}`,
      networkName: networkName.trim() || 'Partner Network',
      targetUrl: targetUrl.trim(),
      enabled: true,
      impressions: 0,
      verifiedCompletions: 0,
      policyCompliant: true,
    };
    upsertAdSlot(slot);
    setTitleEn('');
    setTitleBn('');
    setTargetUrl('');
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-white/10 bg-[#15151D] p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">Add Advertisement Link</h2>
          <span className="text-xs text-[#999999]">{ads.length} configured slots (unlimited supported)</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Title (English)"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Title (Bengali)"
            value={titleBn}
            onChange={(e) => setTitleBn(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Ad Network Name"
            value={networkName}
            onChange={(e) => setNetworkName(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
          />
          <select
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
          >
            {adGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="url"
            required
            placeholder="https://your-policy-compliant-ad-network.example/offer"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            className="h-10 flex-1 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white placeholder-[#666666] focus:border-[#ED073B]/70 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ED073B] px-5 text-xs font-semibold text-white hover:bg-[#FF426B]"
          >
            <Plus className="h-4 w-4" />
            Add Ad URL
          </button>
        </div>
        <p className="text-[11px] text-[#888888]">
          Ensure every configured URL complies with the advertising network’s content policies.
        </p>
      </form>

      {/* Random Selection Configuration */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#ED073B]/30 bg-[#1A1319] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ED073B]/20 text-[#FF426B]">
            <Shuffle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">Random Ad Selection Per Video</h3>
            <p className="text-xs text-[#CCCCCC]">
              Selects unique active links randomly from the {ads.filter((a) => a.enabled).length} enabled URLs for each video.
            </p>
          </div>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-xs text-[#CCCCCC]">
          <span>Links / Video:</span>
          <input
            type="number"
            min={1}
            max={Math.max(1, ads.length)}
            value={siteSettings.randomAdsPerVideo ?? 5}
            onChange={(e) =>
              updateSiteSettings({
                randomAdsPerVideo: Math.max(1, Math.min(ads.length || 5, Number(e.target.value))),
              })
            }
            className="h-9 w-16 rounded-lg border border-white/15 bg-[#0D0D14] px-2 text-center font-mono text-white tabular-nums"
          />
        </label>
      </div>

      {/* Mobile Cards View */}
      <div className="space-y-3 md:hidden">
        {ads.map((ad) => (
          <div key={ad.id} className="space-y-3 rounded-2xl border border-white/10 bg-[#15151D] p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-[#FF426B]">#{ad.order} · {ad.impressions} clicks</p>
                <p className="truncate text-sm font-semibold text-white">{ad.titleEn}</p>
                <p className="truncate text-xs text-[#888888]">{ad.networkName}</p>
              </div>
              <button
                type="button"
                onClick={() => upsertAdSlot({ ...ad, enabled: !ad.enabled })}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  ad.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-[#888888]'
                }`}
              >
                {ad.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <input
              type="url"
              value={ad.targetUrl}
              onChange={(e) => upsertAdSlot({ ...ad, targetUrl: e.target.value })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-xs text-[#DDDDDD]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: 'Delete Advertisement Slot',
                    description: `Remove "${ad.titleEn}" from its unlock group?`,
                    destructive: true,
                    confirmLabel: 'Delete',
                    onConfirm: () => deleteAdSlot(ad.id),
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#ED073B]/15 px-3 py-1.5 text-xs font-medium text-[#FF426B]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table View */}
      <div className="hidden overflow-x-auto rounded-2xl border border-white/10 bg-[#15151D] md:block">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-white/10 text-xs text-[#999999]">
            <tr>
              <th className="px-4 py-3 font-medium">Order</th>
              <th className="px-4 py-3 font-medium">Title & Network</th>
              <th className="px-4 py-3 font-medium">Target URL</th>
              <th className="px-4 py-3 font-medium text-right">Clicks</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {ads.map((ad) => (
              <tr key={ad.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-mono text-xs text-[#CCCCCC] tabular-nums">
                  #{ad.order}
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-white">{ad.titleEn}</p>
                  <p className="text-xs text-[#888888]">{ad.networkName}</p>
                </td>
                <td className="px-4 py-3">
                  <input
                    type="url"
                    value={ad.targetUrl}
                    onChange={(e) => upsertAdSlot({ ...ad, targetUrl: e.target.value })}
                    className="h-9 w-full max-w-xs rounded-lg border border-white/10 bg-[#0D0D14] px-2.5 text-xs text-[#DDDDDD] focus:border-[#ED073B]/70 focus:outline-none"
                  />
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-[#CCCCCC] tabular-nums">
                  {ad.impressions}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => upsertAdSlot({ ...ad, enabled: !ad.enabled })}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      ad.enabled
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-white/5 text-[#888888]'
                    }`}
                  >
                    {ad.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      requestConfirm({
                        title: 'Delete Advertisement Slot',
                        description: `Remove "${ad.titleEn}" from its unlock group?`,
                        destructive: true,
                        confirmLabel: 'Delete',
                        onConfirm: () => deleteAdSlot(ad.id),
                      })
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#999999] hover:bg-[#ED073B]/15 hover:text-[#FF426B]"
                    aria-label="Delete ad"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminAdGroupsManager() {
  const { adGroups, upsertAdGroup } = usePlatform();
  const [name, setName] = useState('');
  const [requiredAds, setRequiredAds] = useState(5);
  const [countdownSeconds, setCountdownSeconds] = useState(5);
  const [unlockDurationMinutes, setUnlockDurationMinutes] = useState(60);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const created: AdGroup = {
      id: `grp-${Date.now()}`,
      name: name.trim(),
      description: `Custom ${requiredAds}-step group (${unlockDurationMinutes} min unlock).`,
      requiredAds,
      countdownSeconds,
      unlockDurationMinutes,
      enabled: true,
      requiresServerVerification: true,
    };
    upsertAdGroup(created);
    setName('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {adGroups.map((group) => (
          <div
            key={group.id}
            className="rounded-2xl border border-white/10 bg-[#15151D] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">{group.name}</h3>
                <p className="mt-1 text-xs text-[#999999]">{group.description}</p>
              </div>
              <button
                type="button"
                onClick={() => upsertAdGroup({ ...group, enabled: !group.enabled })}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  group.enabled
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-white/5 text-[#888888]'
                }`}
              >
                {group.enabled ? 'Active' : 'Paused'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[#888888]">Ads Required</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={group.requiredAds}
                  onChange={(e) =>
                    upsertAdGroup({ ...group, requiredAds: Math.max(1, Number(e.target.value)) })
                  }
                  className="h-9 w-full rounded-lg border border-white/10 bg-[#0D0D14] px-2.5 font-mono text-white tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#888888]">Countdown (s)</span>
                <input
                  type="number"
                  min={3}
                  max={60}
                  value={group.countdownSeconds}
                  onChange={(e) =>
                    upsertAdGroup({
                      ...group,
                      countdownSeconds: Math.max(3, Number(e.target.value)),
                    })
                  }
                  className="h-9 w-full rounded-lg border border-white/10 bg-[#0D0D14] px-2.5 font-mono text-white tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#888888]">Unlock (min)</span>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={group.unlockDurationMinutes}
                  onChange={(e) =>
                    upsertAdGroup({
                      ...group,
                      unlockDurationMinutes: Math.max(5, Number(e.target.value)),
                    })
                  }
                  className="h-9 w-full rounded-lg border border-white/10 bg-[#0D0D14] px-2.5 font-mono text-white tabular-nums"
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-white/10 bg-[#15151D] p-5 space-y-4"
      >
        <h3 className="text-base font-semibold text-white">Create New Advertisement Group</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Group Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
          />
          <input
            type="number"
            min={1}
            max={10}
            value={requiredAds}
            onChange={(e) => setRequiredAds(Number(e.target.value))}
            aria-label="Required Ads"
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 font-mono text-sm text-white tabular-nums"
          />
          <input
            type="number"
            min={3}
            max={60}
            value={countdownSeconds}
            onChange={(e) => setCountdownSeconds(Number(e.target.value))}
            aria-label="Countdown Seconds"
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 font-mono text-sm text-white tabular-nums"
          />
          <input
            type="number"
            min={5}
            max={1440}
            value={unlockDurationMinutes}
            onChange={(e) => setUnlockDurationMinutes(Number(e.target.value))}
            aria-label="Unlock Duration Minutes"
            className="h-10 rounded-xl border border-white/10 bg-[#0D0D14] px-3 font-mono text-sm text-white tabular-nums"
          />
        </div>
        <button
          type="submit"
          className="h-10 rounded-xl bg-[#ED073B] px-5 text-xs font-semibold text-white hover:bg-[#FF426B]"
        >
          Save New Group
        </button>
      </form>
    </div>
  );
}

export function AdminAdAnalytics() {
  const { ads } = usePlatform();
  const totalImpressions = ads.reduce((sum, a) => sum + a.impressions, 0);
  const totalVerified = ads.reduce((sum, a) => sum + a.verifiedCompletions, 0);
  const rate = totalImpressions > 0 ? ((totalVerified / totalImpressions) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
          <p className="text-xs text-[#999999]">Total Impressions (Demo)</p>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {totalImpressions.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
          <p className="text-xs text-[#999999]">Verified Completions</p>
          <p className="mt-2 text-2xl font-bold text-emerald-400 tabular-nums">
            {totalVerified.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5">
          <p className="text-xs text-[#999999]">Completion Rate</p>
          <p className="mt-2 text-2xl font-bold text-[#FF426B] tabular-nums">{rate}%</p>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 space-y-4">
        <h3 className="flex items-center gap-2 text-base font-semibold text-white">
          <BarChart3 className="h-4 w-4 text-[#FF426B]" />
          Completion by Slot
        </h3>
        <div className="space-y-3">
          {ads.map((ad) => {
            const pct = ad.impressions > 0 ? Math.round((ad.verifiedCompletions / ad.impressions) * 100) : 0;
            return (
              <div key={ad.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white font-medium">{ad.titleEn}</span>
                  <span className="font-mono text-[#CCCCCC] tabular-nums">
                    {ad.verifiedCompletions.toLocaleString()} / {ad.impressions.toLocaleString()} ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0D0D14]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#ED073B] to-[#FF426B]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AdminSettingsPanel({ mode }: { mode: string }) {
  const { siteSettings, updateSiteSettings } = usePlatform();

  if (mode === 'branding') {
    return (
      <div className="max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-white">Logo & Banner Settings</h2>
        <label className="block space-y-1.5 text-xs text-[#CCCCCC]">
          <span>Website Logo Text</span>
          <input
            type="text"
            value={siteSettings.logoText}
            onChange={(e) => updateSiteSettings({ logoText: e.target.value })}
            className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white"
          />
        </label>
        <ImagePickerField
          label="Website Logo Image (optional)"
          value={siteSettings.logoImageUrl ?? ''}
          onChange={(next) => updateSiteSettings({ logoImageUrl: next })}
        />
        <label className="block space-y-1.5 text-xs text-[#CCCCCC]">
          <span>Hero Banner Headline Override (English)</span>
          <input
            type="text"
            placeholder="Leave blank to use featured video title"
            value={siteSettings.heroTitleOverrideEn}
            onChange={(e) => updateSiteSettings({ heroTitleOverrideEn: e.target.value })}
            className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white"
          />
        </label>
        <label className="block space-y-1.5 text-xs text-[#CCCCCC]">
          <span>Hero Banner Headline Override (Bengali)</span>
          <input
            type="text"
            placeholder="ফাকা রাখলে ফিচার্ড ভিডিওর শিরোনাম দেখাবে"
            value={siteSettings.heroTitleOverrideBn}
            onChange={(e) => updateSiteSettings({ heroTitleOverrideBn: e.target.value })}
            className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white"
          />
        </label>
      </div>
    );
  }

  if (mode === 'privacy' || mode === 'terms') {
    const isPrivacy = mode === 'privacy';
    return (
      <div className="max-w-3xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-6">
        <h2 className="text-lg font-semibold text-white">
          {isPrivacy ? 'Privacy Policy Editor' : 'Terms & Conditions Editor'}
        </h2>
        <label className="block space-y-1.5 text-xs text-[#CCCCCC]">
          <span>English Text</span>
          <textarea
            rows={5}
            value={isPrivacy ? siteSettings.privacyPolicyEn : siteSettings.termsEn}
            onChange={(e) =>
              updateSiteSettings(
                isPrivacy ? { privacyPolicyEn: e.target.value } : { termsEn: e.target.value }
              )
            }
            className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white"
          />
        </label>
        <label className="block space-y-1.5 text-xs text-[#CCCCCC]">
          <span>Bengali Text</span>
          <textarea
            rows={5}
            value={isPrivacy ? siteSettings.privacyPolicyBn : siteSettings.termsBn}
            onChange={(e) =>
              updateSiteSettings(
                isPrivacy ? { privacyPolicyBn: e.target.value } : { termsBn: e.target.value }
              )
            }
            className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white"
          />
        </label>
      </div>
    );
  }

  if (mode === 'age') {
    return (
      <div className="max-w-xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-6">
        <h2 className="text-lg font-semibold text-white">Age Verification Settings</h2>
        <label className="flex items-center justify-between rounded-xl bg-[#0D0D14] p-4 text-sm text-white">
          <span>Enable 18+ Age Confirmation Screen</span>
          <input
            type="checkbox"
            checked={siteSettings.ageGateEnabled}
            onChange={(e) => updateSiteSettings({ ageGateEnabled: e.target.checked })}
            className="h-4 w-4 accent-[#ED073B]"
          />
        </label>
        <label className="block space-y-1.5 text-xs text-[#CCCCCC]">
          <span>Minimum Age Threshold</span>
          <input
            type="number"
            min={18}
            max={21}
            value={siteSettings.minimumAge}
            onChange={(e) => updateSiteSettings({ minimumAge: Math.max(18, Number(e.target.value)) })}
            className="h-10 w-32 rounded-xl border border-white/10 bg-[#0D0D14] px-3 font-mono text-white tabular-nums"
          />
        </label>
        <label className="flex items-center justify-between rounded-xl bg-[#0D0D14] p-4 text-sm text-white">
          <span>Require Creator Consent Declaration on Upload</span>
          <input
            type="checkbox"
            checked={siteSettings.requireConsentDeclaration}
            onChange={(e) => updateSiteSettings({ requireConsentDeclaration: e.target.checked })}
            className="h-4 w-4 accent-[#ED073B]"
          />
        </label>
      </div>
    );
  }

  if (mode === 'security') {
    return (
      <div className="max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-5 text-sm text-[#CCCCCC] sm:p-6">
        <h2 className="text-lg font-semibold text-white">Security & Role Verification</h2>
        <div className="rounded-xl bg-[#0D0D14] p-4 space-y-2">
          <p className="text-xs text-[#888888]">Admin Access Status</p>
          <p className="font-mono text-sm text-emerald-400">Protected Server-Verified Session</p>
          <p className="text-xs text-amber-300">
            Authorized administrator credentials are stored strictly as a server-side secret and
            never exposed in frontend code or UI responses.
          </p>
        </div>
        <ul className="space-y-2 text-xs text-[#BBBBBB]">
          <li>• Sessions use HTTP-only cookies stored as SHA-256 hashes inside Cloudflare D1.</li>
          <li>• Passwords are salted and hashed with PBKDF2-SHA256 (100,000 iterations).</li>
          <li>• Protected video URLs are never bundled inside public frontend responses.</li>
          <li>• Ad unlock steps require server-side verification against D1 cooldowns.</li>
          <li>• External ad URLs are validated strictly to allow only http/https schemes.</li>
        </ul>
      </div>
    );
  }

  // Website Settings (Brand Identity, Homepage Toggles, and Mobile App Download APK Info)
  const toggles: { key: keyof typeof siteSettings; label: string }[] = [
    { key: 'showHeroSection', label: 'Show Hero Banner Carousel' },
    { key: 'showTrendingSection', label: 'Show Trending Videos Section' },
    { key: 'showLatestSection', label: 'Show Latest Videos Section' },
    { key: 'showMostViewedSection', label: 'Show Most Viewed Section' },
    { key: 'showCreatorsSection', label: 'Show Featured Creators Section' },
    { key: 'showPremiumSection', label: 'Show Premium Videos Section' },
    { key: 'showPromoBanner', label: 'Show Creator Subscription Promo Banner' },
  ];

  const app = siteSettings.appDownload ?? {
    appName: siteSettings.siteName,
    version: '1.0.0',
    apkUrl: '',
    apkSizeLabel: 'TBA',
    minAndroidVersion: 'Android 8.0+',
    releaseNotesEn: '',
    releaseNotesBn: '',
    comingSoon: true,
    updatedAt: '2026-12-23',
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Brand Identity */}
      <div className="space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-white">Website Name & Logo</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-xs text-[#CCCCCC]">
            <span>Website Name</span>
            <input
              type="text"
              value={siteSettings.siteName}
              onChange={(e) => updateSiteSettings({ siteName: e.target.value })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
            />
          </label>
          <label className="block space-y-1 text-xs text-[#CCCCCC]">
            <span>Header Logo Text</span>
            <input
              type="text"
              value={siteSettings.logoText}
              onChange={(e) => updateSiteSettings({ logoText: e.target.value })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
            />
          </label>
        </div>
        <ImagePickerField
          label="Website Logo Image (optional PNG/JPG/WebP)"
          value={siteSettings.logoImageUrl ?? ''}
          onChange={(next) => updateSiteSettings({ logoImageUrl: next })}
        />
      </div>

      {/* App Download APK Info */}
      <div className="space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-[#FF426B]" />
          <h2 className="text-lg font-semibold text-white">Mobile App & APK Download Settings</h2>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#0D0D14] px-4 py-3 text-sm text-white">
          <span>Show "Coming Soon" instead of APK download link</span>
          <input
            type="checkbox"
            checked={app.comingSoon}
            onChange={(e) =>
              updateSiteSettings({
                appDownload: { ...app, comingSoon: e.target.checked, updatedAt: new Date().toISOString().slice(0, 10) },
              })
            }
            className="h-4 w-4 accent-[#ED073B]"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-[#CCCCCC]">
            <span>App Name</span>
            <input
              type="text"
              value={app.appName}
              onChange={(e) => updateSiteSettings({ appDownload: { ...app, appName: e.target.value } })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
            />
          </label>
          <label className="space-y-1 text-xs text-[#CCCCCC]">
            <span>Version (e.g. 1.0.0)</span>
            <input
              type="text"
              value={app.version}
              onChange={(e) => updateSiteSettings({ appDownload: { ...app, version: e.target.value } })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
            />
          </label>
          <label className="space-y-1 text-xs text-[#CCCCCC]">
            <span>APK File Size (e.g. 18 MB)</span>
            <input
              type="text"
              value={app.apkSizeLabel}
              onChange={(e) => updateSiteSettings({ appDownload: { ...app, apkSizeLabel: e.target.value } })}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
            />
          </label>
          <label className="space-y-1 text-xs text-[#CCCCCC]">
            <span>Min Android Version</span>
            <input
              type="text"
              value={app.minAndroidVersion}
              onChange={(e) =>
                updateSiteSettings({ appDownload: { ...app, minAndroidVersion: e.target.value } })
              }
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs text-[#CCCCCC]">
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
            className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white placeholder-[#666666]"
          />
        </label>

        <label className="block space-y-1 text-xs text-[#CCCCCC]">
          <span>Release Notes (English)</span>
          <textarea
            rows={2}
            value={app.releaseNotesEn}
            onChange={(e) =>
              updateSiteSettings({ appDownload: { ...app, releaseNotesEn: e.target.value } })
            }
            className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-xs text-white"
          />
        </label>

        <label className="block space-y-1 text-xs text-[#CCCCCC]">
          <span>Release Notes (Bengali)</span>
          <textarea
            rows={2}
            value={app.releaseNotesBn}
            onChange={(e) =>
              updateSiteSettings({ appDownload: { ...app, releaseNotesBn: e.target.value } })
            }
            className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-xs text-white"
          />
        </label>
      </div>

      {/* Homepage Section Toggles */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#15151D] p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-white">Homepage Sections</h2>
        {toggles.map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#0D0D14] px-4 py-3 text-sm text-white"
          >
            <span className="min-w-0">{item.label}</span>
            <input
              type="checkbox"
              checked={Boolean(siteSettings[item.key])}
              onChange={(e) => updateSiteSettings({ [item.key]: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[#ED073B]"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
