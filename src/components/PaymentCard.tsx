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
      className={`flex flex-col rounded-2xl border p-6 transition-colors ${
        plan.popular
          ? 'border-[#ED073B]/60 bg-gradient-to-b from-[#240B14] to-[#15151D]'
          : 'border-white/10 bg-[#15151D] hover:border-white/20'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-white">
            {lang === 'bn' ? plan.nameBn : plan.nameEn}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#999999]">
            {lang === 'bn' ? plan.descriptionBn : plan.descriptionEn}
          </p>
        </div>
        {plan.popular && (
          <span className="shrink-0 text-xs font-semibold text-[#FF426B]">
            {lang === 'bn' ? 'জনপ্রিয়' : 'Popular'}
          </span>
        )}
      </div>

      <div className="mt-5 flex items-baseline gap-1.5 border-b border-white/10 pb-5">
        <span className="text-3xl font-bold text-white tabular-nums">
          {formatCurrencyBdt(plan.priceBdt, lang)}
        </span>
        <span className="text-xs text-[#999999]">
          / {plan.durationDays} {lang === 'bn' ? 'দিন' : 'days'}
        </span>
      </div>

      <ul className="mt-5 flex-1 space-y-2.5">
        {features.map((feat, idx) => (
          <li key={idx} className="flex items-start gap-2.5 text-sm text-[#DDDDDD]">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FF426B]" aria-hidden="true" />
            <span>{feat}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 pt-2">
        <button
          type="button"
          onClick={() => onSelect(plan)}
          className={`w-full min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
            plan.popular
              ? 'bg-gradient-to-r from-[#ED073B] to-[#FF426B] text-white hover:opacity-95'
              : 'border border-white/15 bg-white/[0.04] text-white hover:bg-white/10'
          }`}
        >
          {isCurrent
            ? lang === 'bn'
              ? 'বর্তমান প্ল্যান'
              : 'Current Plan'
            : actionLabel ?? (lang === 'bn' ? 'প্ল্যান নির্বাচন করুন' : 'Select Plan')}
        </button>
      </div>
    </div>
  );
}
