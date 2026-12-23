import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

export function ToastContainer() {
  const { toasts, dismissToast } = usePlatform();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 bottom-20 z-50 flex w-full max-w-sm flex-col gap-2.5 md:bottom-6"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'error' || toast.variant === 'warning'
              ? AlertCircle
              : Info;
        const accent =
          toast.variant === 'success'
            ? 'border-emerald-500/30 text-emerald-400'
            : toast.variant === 'error'
              ? 'border-[#ED073B]/45 text-[#FF426B]'
              : toast.variant === 'warning'
                ? 'border-amber-500/35 text-amber-400'
                : 'border-white/15 text-white';

        return (
          <div
            key={toast.id}
            className={`glass-panel animate-modal flex items-start gap-3 rounded-xl border px-4 py-3 shadow-2xl ${accent}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[#999999]">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded-md p-1 text-[#999999] transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
