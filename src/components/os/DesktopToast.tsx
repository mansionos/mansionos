import { Bell, Mail, ShieldAlert, X } from 'lucide-react';
import type { AppId, NetworkNotification } from '../../types/mansion';

export interface DesktopToastItem {
  id: string;
  title: string;
  message: string;
  kind: 'mail' | NetworkNotification['kind'];
  severity?: NetworkNotification['severity'];
  openApp?: AppId;
  itemId?: string;
  networkNotificationId?: string;
}

interface DesktopToastProps {
  toasts: DesktopToastItem[];
  onDismiss: (id: string) => void;
  onActivate: (toast: DesktopToastItem) => void;
}

export function DesktopToast({
  toasts,
  onDismiss,
  onActivate,
}: DesktopToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-14 right-3 z-40 w-[min(360px,calc(100%-24px))] space-y-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const isAlert =
          toast.kind === 'security-alert' || toast.severity === 'Critical';
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-lg border p-3.5 shadow-2xl backdrop-blur-xl animate-menu-in bg-zinc-900/95 ${
              isAlert
                ? 'border-red-500/60 shadow-black/90'
                : 'border-amber-500/45 shadow-black/90'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onActivate(toast)}
                className="flex items-start gap-2.5 text-left flex-1 min-w-0"
              >
                <div className="mt-0.5 shrink-0">
                  {toast.kind === 'mail' ? (
                    <Mail className="w-4 h-4 text-amber-300" />
                  ) : isAlert ? (
                    <ShieldAlert className="w-4 h-4 text-red-400" />
                  ) : (
                    <Bell className="w-4 h-4 text-amber-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100 truncate">
                    {toast.title}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-300 line-clamp-2">
                    {toast.message}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
