import { Check } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { formatCurrencyBdt } from '../utils/format';
import type { MembershipPlan } from '../types';

interface PaymentCardProps {
  plan: MembershipPlan;
  onSelect: (plan: MembershipPlan) => void;
  actionLabel?: string;
  isCurrent?: boolean;
}

export function PaymentCard({ plan, onSelect, actionLabel, isCurrent = false }: PaymentCardProps) {
  const { lang } = useLanguage();
  const features = lang === 'bn' ? plan.featuresBn : plan.featuresEn;

  return (
    <div
      className={`relative flex flex-col overflow-hidden rounded-3xl border p-6 transition-all duration-200 ${
        plan.popular
          ? 'border-[#FF1E42]/65 bg-gradient-to-b from-[#2A0712] via-[#130C12] to-[#0B0B11] shadow-[0_20px_50px_-20px_rgba(255,30,66,0.45)]'
          : 'border-white/10 bg-gradient-to-b from-[#14141C] to-[#0B0B11] hover:border-[#FF1E42]/40'
      }`}
    >
      {plan.popular && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 right-0 h-28 w-44 rounded-full bg-[#FF1E42]/25 blur-3xl"
        />
      )}

      <div className="relative flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">
            {lang === 'bn' ? plan.nameBn : plan.nameEn}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#A8A8B6]">
            {lang === 'bn' ? plan.descriptionBn : plan.descriptionEn}
          </p>
        </div>
        {plan.popular && (
          <span className="shrink-0 rounded-full bg-[#FF1E42] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-[0_0_12px_rgba(255,30,66,0.65)]">
            {lang === 'bn' ? 'জনপ্রিয়' : 'VIP'}
          </span>
        )}
      </div>

      <div className="relative mt-5 flex items-baseline gap-1.5 border-b border-white/10 pb-5">
        <span className="text-3xl font-bold text-white tabular-nums">
          {formatCurrencyBdt(plan.priceBdt, lang)}
        </span>
        <span className="text-xs text-[#9C9CA8]">
          / {plan.durationDays} {lang === 'bn' ? 'দিন' : 'days'}
        </span>
      </div>

      <ul className="relative mt-5 flex-1 space-y-2.5">
        {features.map((feat, idx) => (
          <li key={idx} className="flex items-start gap-2.5 text-sm text-[#DCDCE6]">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B5C]" aria-hidden="true" />
            <span>{feat}</span>
          </li>
        ))}
      </ul>

      <div className="relative mt-6 pt-2">
        <button
          type="button"
          onClick={() => onSelect(plan)}
          className={`w-full min-h-[46px] rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-150 active:scale-[0.98] ${
            plan.popular
              ? 'bg-gradient-to-r from-[#D90429] to-[#FF1E42] text-white hover:brightness-110 crimson-glow-sm'
              : 'border border-white/15 bg-white/[0.05] text-white hover:border-[#FF1E42]/55 hover:bg-[#FF1E42]/15'
          }`}
        >
          {isCurrent
            ? lang === 'bn'
              ? 'বর্তমান প্ল্যান'
              : 'Current Plan'
            : actionLabel ?? (lang === 'bn' ? 'আপগ্রেড করুন' : 'Upgrade Plan')}
        </button>
      </div>
    </div>
  );
}
