import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import type { ContentReport } from '../types';

export function LegalPage() {
  const { section } = useParams<{ section?: string }>();
  const { lang } = useLanguage();
  const { siteSettings, submitReport } = usePlatform();

  const [targetTitle, setTargetTitle] = useState('');
  const [reason, setReason] = useState<ContentReport['reason']>('copyright');
  const [reporterName, setReporterName] = useState('');
  const [details, setDetails] = useState('');

  const active = section ?? 'safety';

  const handleComplaint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTitle.trim() || !details.trim()) return;
    submitReport({
      targetType: 'video',
      targetId: 'manual-submission',
      targetTitle: targetTitle.trim(),
      reason,
      reporterName: reporterName.trim() || 'Rights Holder',
      details: details.trim(),
    });
    setTargetTitle('');
    setDetails('');
    setReporterName('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex items-center gap-3 border-b border-white/10 pb-5">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#ED073B]/15 text-[#FF426B]">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            {active === 'privacy'
              ? lang === 'bn'
                ? 'গোপনীয়তা নীতি'
                : 'Privacy Policy'
              : active === 'terms'
                ? lang === 'bn'
                  ? 'শর্তাবলী'
                  : 'Terms & Conditions'
                : active === 'age'
                  ? lang === 'bn'
                    ? '১৮+ বয়স যাচাই নীতি'
                    : 'Age Verification Policy'
                  : lang === 'bn'
                    ? 'কন্টেন্ট নিরাপত্তা ও কপিরাইট অভিযোগ'
                    : 'Content Safety & Copyright'}
          </h1>
          <p className="text-xs text-[#999999]">POM POM GROUP Governance & Moderation</p>
        </div>
      </div>

      {active === 'privacy' && (
        <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 text-sm leading-relaxed text-[#CCCCCC]">
          {lang === 'bn' ? siteSettings.privacyPolicyBn : siteSettings.privacyPolicyEn}
        </div>
      )}

      {active === 'terms' && (
        <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 text-sm leading-relaxed text-[#CCCCCC]">
          {lang === 'bn' ? siteSettings.termsBn : siteSettings.termsEn}
        </div>
      )}

      {active === 'age' && (
        <div className="rounded-2xl border border-white/10 bg-[#15151D] p-6 text-sm leading-relaxed text-[#CCCCCC] space-y-3">
          <p>
            Minimum required age: <strong className="text-white tabular-nums">{siteSettings.minimumAge}+</strong>.
          </p>
          <p>
            Age verification gate is currently{' '}
            <strong className="text-white">{siteSettings.ageGateEnabled ? 'Enabled' : 'Disabled'}</strong>.
          </p>
          <p>
            Any material involving minors or non-consensual activity is strictly prohibited and
            subject to immediate removal and permanent account suspension.
          </p>
        </div>
      )}

      {(active === 'safety' || active === 'terms') && (
        <form
          onSubmit={handleComplaint}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#15151D] p-6"
        >
          <h2 className="text-lg font-semibold text-white">
            {lang === 'bn' ? 'কপিরাইট বা নিরাপত্তা অভিযোগ জমা দিন' : 'Submit Copyright or Safety Complaint'}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
                Video / Channel Title
              </label>
              <input
                type="text"
                required
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Your Name</label>
              <input
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Complaint Type</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ContentReport['reason'])}
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
            >
              <option value="copyright">Copyright infringement</option>
              <option value="non_consensual">Non-consensual content</option>
              <option value="minor_safety">Minor safety (Zero Tolerance)</option>
              <option value="safety">Other safety concern</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">Evidence & Details</label>
            <textarea
              required
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0D0D14] p-3 text-sm text-white focus:border-[#ED073B]/70 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-[#ED073B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#FF426B]"
          >
            Submit Complaint
          </button>
        </form>
      )}
    </div>
  );
}
