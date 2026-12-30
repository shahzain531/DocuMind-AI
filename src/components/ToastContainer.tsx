import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import type { ToastItem } from "../types";

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-[148px] sm:bottom-[156px] right-4 sm:right-6 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] sm:w-auto pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === "success"
            ? CheckCircle2
            : toast.type === "error"
              ? AlertCircle
              : Info;
        const iconColor =
          toast.type === "success"
            ? "text-[#16A34A]"
            : toast.type === "error"
              ? "text-[#DC2626]"
              : "text-[#4F46E5]";

        return (
          <div
            key={toast.id}
            className="dm-toast-in pointer-events-auto flex items-start gap-3 bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.14)]"
          >
            <Icon className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[#0F172A] leading-snug">
                {toast.title}
              </p>
              {toast.message && (
                <p className="text-[12.5px] text-[#475569] mt-0.5 leading-relaxed">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 -mr-1 -mt-0.5 rounded-md text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
