import { useToastStore } from '../stores/useToastStore';
import { X, CheckCircle, Info, AlertTriangle, AlertCircle } from 'lucide-react';

export default function ToastContainer() {
  const { toasts, removeToast } = useToastStore();

  return (
    <div 
      className="flex flex-col gap-3 pointer-events-none select-none w-80 max-w-full mb-[14px] empty:hidden max-h-[36vh] overflow-y-auto"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon = toast.type === 'success' ? CheckCircle
          : toast.type === 'warning' ? AlertTriangle
          : toast.type === 'error' ? AlertCircle
          : Info;

        const colorClass = toast.type === 'success' ? 'border-emerald-500/40 bg-app-card text-emerald-500'
          : toast.type === 'warning' ? 'border-amber-500/40 bg-app-card text-amber-500'
          : toast.type === 'error' ? 'border-red-500/40 bg-app-card text-red-500'
          : 'border-blue-500/40 bg-app-card text-blue-500';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 border px-4 py-3.5 rounded-xl shadow-2xl backdrop-blur-md transition-all ${colorClass}`}
            style={{
              animation: 'slide-in 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            }}
          >
            <div className="flex items-center gap-2.5">
              <Icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
              <span className="text-xs font-bold leading-normal">{toast.message}</span>
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="hover:bg-white/10 p-1 rounded-lg transition-colors flex-shrink-0"
              aria-label="Dismiss Notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
