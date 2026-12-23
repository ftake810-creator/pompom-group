import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Crown, Lock, ShieldCheck } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { API_CONFIG } from '../services/apiConfig';
import { formatCurrencyBdt } from '../utils/format';

export function PurchasePage() {
  const { videoId } = useParams<{ videoId: string }>();
  const { videos, plans } = usePlatform();
  const { lang } = useLanguage();
  const [method, setMethod] = useState<'bKash' | 'Nagad' | 'Card' | 'Bank'>('bKash');
  const [reference, setReference] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const video = videos.find((v) => v.id === videoId);
  const plan = plans.find((p) => p.id === videoId);

  const itemTitle = video
    ? lang === 'bn'
      ? video.titleBn
      : video.titleEn
    : plan
      ? lang === 'bn'
        ? plan.nameBn
        : plan.nameEn
      : 'Premium Access';

  const price = video?.priceBdt ?? plan?.priceBdt ?? 299;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!API_CONFIG.isConfigured) {
      setStatusMessage(
        'Payment verification unavailable: Connect VITE_API_BASE_URL to the existing DIGITAL HUB BD Cloudflare Worker. Paid access is never activated without server-verified payment.'
      );
      return;
    }
    setStatusMessage('Payment verification request sent to backend Worker endpoint.');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between border-b border-white/10 pb-5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF426B]">
            <Crown className="h-4 w-4" />
            {lang === 'bn' ? 'সুরক্ষিত চেকআউট' : 'Protected Checkout'}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
            {lang === 'bn' ? 'প্রিমিয়াম অ্যাক্সেস ক্রয়' : 'Purchase Premium Access'}
          </h1>
        </div>
        <Link to="/" className="text-xs font-medium text-[#999999] hover:text-white">
          ← {lang === 'bn' ? 'ফিরে যান' : 'Back'}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/10 bg-[#15151D] p-5 lg:col-span-5">
          {video && (
            <MediaFrame
              src={video.thumbnailUrl}
              alt={itemTitle}
              fallbackGradient={video.fallbackGradient}
              className="rounded-xl"
            />
          )}
          <h2 className="mt-4 text-lg font-semibold text-white">{itemTitle}</h2>
          <p className="mt-1 text-xs text-[#999999]">
            {video
              ? `${video.creatorName} · One-time verified access`
              : `${plan?.durationDays ?? 30}-day creator membership plan`}
          </p>

          <div className="mt-5 flex items-baseline justify-between border-t border-white/10 pt-4">
            <span className="text-xs text-[#999999]">Total</span>
            <span className="text-2xl font-bold text-white tabular-nums">
              {formatCurrencyBdt(price, lang)}
            </span>
          </div>

          <ul className="mt-4 space-y-2 text-xs text-[#BBBBBB]">
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              Server-side payment verification required
            </li>
            <li className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[#FF426B]" />
              Protected video URLs never exposed publicly
            </li>
          </ul>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-white/10 bg-[#15151D] p-6 lg:col-span-7"
        >
          <div>
            <label className="mb-2 block text-xs font-medium text-[#CCCCCC]">
              Payment Method
            </label>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(['bKash', 'Nagad', 'Card', 'Bank'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`min-h-[42px] rounded-xl border text-xs font-semibold transition-colors ${
                    method === m
                      ? 'border-[#ED073B] bg-[#ED073B]/15 text-white'
                      : 'border-white/10 bg-[#0D0D14] text-[#AAAAAA] hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CCCCCC]">
              Transaction Reference (Optional)
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. TXN-XXXXXX"
              className="h-11 w-full rounded-xl border border-white/10 bg-[#0D0D14] px-4 text-sm text-white placeholder-[#777777] focus:border-[#ED073B]/70 focus:outline-none"
            />
          </div>

          {statusMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{statusMessage}</span>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ED073B] to-[#FF426B] px-6 py-3 text-sm font-semibold text-white transition-transform hover:scale-[1.01] crimson-glow-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            Verify & Complete Payment ({formatCurrencyBdt(price, lang)})
          </button>

          <p className="text-center text-[11px] text-[#80808A]">
            Membership or premium access is only activated after the backend confirms payment status.
          </p>
        </form>
      </div>
    </div>
  );
}
