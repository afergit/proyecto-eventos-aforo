import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToastStore, type ToastVariant } from '../../stores/toastStore';

const variantStyles: Record<ToastVariant, string> = {
  success: 'border-emerald-500/30 bg-zinc-950/90 text-emerald-300 shadow-emerald-950/40',
  error: 'border-rose-500/30 bg-zinc-950/90 text-rose-300 shadow-rose-950/40',
  warning: 'border-amber-500/30 bg-zinc-950/90 text-amber-300 shadow-amber-950/40',
  info: 'border-white/15 bg-zinc-950/90 text-zinc-200 shadow-black/50',
};

const variantIcons: Record<ToastVariant, React.ReactNode> = {
  success: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />,
  error: <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />,
  warning: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
  info: <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />,
};

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2.5 sm:w-96 pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border backdrop-blur-xl shadow-2xl transition-all duration-200 ${variantStyles[toast.variant]}`}
        >
          {variantIcons[toast.variant]}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-zinc-100 leading-snug">
              {toast.title}
            </p>
            {toast.description && (
              <p className="text-[11px] text-zinc-400 mt-0.5 break-words leading-relaxed">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            aria-label="Close notification"
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-white/5 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
