import { AlertTriangle, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

export function ConfirmDialog() {
  const { confirmDialog, closeConfirm } = usePlatform();

  if (!confirmDialog) return null;

  const handleConfirm = () => {
    confirmDialog.onConfirm();
    closeConfirm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="animate-modal w-full max-w-md rounded-2xl border border-white/10 bg-[#15151D] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                confirmDialog.destructive
                  ? 'bg-[#ED073B]/15 text-[#FF426B]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h3 id="confirm-dialog-title" className="text-lg font-semibold text-white">
              {confirmDialog.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeConfirm}
            className="rounded-lg p-1.5 text-[#999999] transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[#CCCCCC]">{confirmDialog.description}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={closeConfirm}
            className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/5"
          >
            {confirmDialog.cancelLabel ?? 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-medium text-white transition-colors ${
              confirmDialog.destructive
                ? 'bg-[#ED073B] hover:bg-[#FF426B]'
                : 'bg-white/15 hover:bg-white/25'
            }`}
          >
            {confirmDialog.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
