import {
  Bell,
  Lock,
  LogOut,
  Mail,
  Moon,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AppId,
  AppLaunchContext,
  NetworkNotification,
} from '../../types/mansion';

interface ActionCenterProps {
  isOpen: boolean;
  onClose: () => void;
  unreadEmailCount: number;
  alertCount: number;
  liveNotifications: NetworkNotification[];
  soundEnabled: boolean;
  dimWallpaper: boolean;
  onToggleSound: () => void;
  onToggleDimWallpaper: () => void;
  onLockScreen: () => void;
  onLogout: () => void;
  onOpenApp: (appId: AppId, context?: Partial<AppLaunchContext>) => void;
  onAcknowledgeNotification: (id: string) => void;
}

export function ActionCenter({
  isOpen,
  onClose,
  unreadEmailCount,
  alertCount,
  liveNotifications,
  soundEnabled,
  dimWallpaper,
  onToggleSound,
  onToggleDimWallpaper,
  onLockScreen,
  onLogout,
  onOpenApp,
  onAcknowledgeNotification,
}: ActionCenterProps) {
  if (!isOpen) return null;

  const totalActive =
    unreadEmailCount + alertCount + liveNotifications.length;

  return (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Windows Action Center"
        className="fixed bottom-14 right-3 z-50 w-[min(360px,calc(100%-24px))] rounded-xl bg-zinc-900/94 border border-zinc-700/80 shadow-2xl shadow-black/90 backdrop-blur-2xl animate-menu-in overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
            <Bell className="w-3.5 h-3.5 text-amber-400" />
            <span>Notifications</span>
          </div>
          <span className="text-[11px] text-zinc-400 tabular-nums">
            {totalActive} active
          </span>
        </div>

        <div className="p-3 space-y-2 max-h-64 overflow-y-auto">
          {liveNotifications.map((notif) => (
            <button
              key={notif.id}
              type="button"
              onClick={() => {
                onAcknowledgeNotification(notif.id);
                onClose();
                onOpenApp(notif.openApp || 'security-center');
              }}
              className={`w-full p-3 rounded-lg bg-zinc-950/85 border text-left transition-colors ${
                notif.kind === 'security-alert' || notif.severity === 'Critical'
                  ? 'border-red-500/45 hover:border-red-400/70'
                  : 'border-amber-500/35 hover:border-amber-400/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-200">
                <span className="flex items-center gap-1.5 truncate">
                  <ShieldAlert
                    className={`w-3.5 h-3.5 shrink-0 ${
                      notif.severity === 'Critical'
                        ? 'text-red-400'
                        : 'text-amber-400'
                    }`}
                  />
                  <span className="truncate">{notif.title}</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                  Live
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-300 leading-relaxed">
                {notif.message}
              </p>
            </button>
          ))}

          {unreadEmailCount > 0 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenApp('mansion-mail');
              }}
              className="w-full p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 hover:border-amber-500/45 text-left transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                <Mail className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Mansion Mail · {unreadEmailCount} unread</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400 leading-relaxed">
                New estate correspondence awaiting review in Mansion Mail.
              </p>
            </button>
          )}

          {alertCount > 0 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenApp('security-center', { selectedCameraId: 'cam-03' });
              }}
              className="w-full p-3 rounded-lg bg-zinc-950/80 border border-amber-500/35 hover:border-amber-400/60 text-left transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Security Center · Zone 03 Alert</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400 leading-relaxed">
                East Conservatory vibration sensor triggered at 02:14 AM. Click to inspect.
              </p>
            </button>
          )}

          {totalActive === 0 && (
            <div className="p-4 text-center text-xs text-zinc-500">
              All notifications reviewed.
            </div>
          )}
        </div>

        <div className="p-3 border-t border-zinc-800 bg-zinc-950/75 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
              soundEnabled
                ? 'bg-amber-600 border-amber-500 text-zinc-950 font-semibold'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 shrink-0" />
            )}
            <span>System Audio</span>
          </button>

          <button
            type="button"
            onClick={onToggleDimWallpaper}
            className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
              dimWallpaper
                ? 'bg-amber-600 border-amber-500 text-zinc-950 font-semibold'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            <Moon className="w-4 h-4 shrink-0" />
            <span>Night Dim</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onLockScreen();
            }}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-xs font-medium text-zinc-200 transition-colors"
          >
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Lock Screen</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-xs font-medium text-zinc-200 transition-colors"
          >
            <LogOut className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Exit to Portal</span>
          </button>
        </div>
      </aside>
    </>
  );
}
