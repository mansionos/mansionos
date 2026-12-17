import { useEffect, useState } from 'react';
import {
  Bell,
  ChevronUp,
  Mic,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getAssignedAppMeta } from '../../data/assignedAppsData';
import { MANSION_APPS } from '../../data/mansionData';
import type {
  AnyMansionAppId,
  AppId,
  AssignedAppId,
  WindowState,
} from '../../types/mansion';
import { AppIcon } from './AppIcon';
import type { DesktopWindowModel } from './DesktopWindow';

interface TaskbarProps {
  windows: WindowState[];
  activeWindowId: AnyMansionAppId | null;
  assignedApps: AssignedAppId[];
  assignedWindows: DesktopWindowModel[];
  startMenuOpen: boolean;
  actionCenterOpen: boolean;
  networkPanelOpen: boolean;
  wsConnected: boolean;
  cameraActive?: boolean;
  micActive?: boolean;
  incomingVoiceSender?: string | null;
  onToggleStartMenu: () => void;
  onOpenSearch: () => void;
  onToggleActionCenter: () => void;
  onToggleNetworkPanel: () => void;
  onToggleTaskbarWindow: (id: AppId) => void;
  onToggleAssignedWindow: (id: AssignedAppId) => void;
  onOpenSecurity: () => void;
  onShowDesktop: () => void;
  alertCount: number;
  unreadEmailCount: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export function Taskbar({
  windows,
  activeWindowId,
  assignedApps,
  assignedWindows,
  startMenuOpen,
  actionCenterOpen,
  networkPanelOpen,
  wsConnected,
  cameraActive = false,
  micActive = false,
  incomingVoiceSender = null,
  onToggleStartMenu,
  onOpenSearch,
  onToggleActionCenter,
  onToggleNetworkPanel,
  onToggleTaskbarWindow,
  onToggleAssignedWindow,
  onOpenSecurity,
  onShowDesktop,
  alertCount,
  unreadEmailCount,
  soundEnabled,
  onToggleSound,
}: TaskbarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const timeString = now.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const dateString = now.toLocaleDateString([], {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  });

  const totalNotifications = alertCount + unreadEmailCount;

  return (
    <footer
      aria-label="MansionOS Windows Taskbar"
      className="fixed bottom-0 inset-x-0 z-50 h-12 bg-zinc-950/92 backdrop-blur-2xl border-t border-zinc-800/90 flex items-center justify-between gap-2 pl-2 pr-0"
    >
      <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
        <button
          type="button"
          onClick={onToggleStartMenu}
          aria-expanded={startMenuOpen}
          aria-label="Start"
          title="Start"
          className={`inline-flex items-center justify-center w-10 h-9 rounded-md transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
            startMenuOpen
              ? 'bg-zinc-800/95 ring-1 ring-amber-500/50'
              : 'hover:bg-zinc-800/75'
          }`}
        >
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className="w-4.5 h-4.5 fill-amber-400"
          >
            <rect x="2" y="2" width="7.2" height="7.2" rx="1" />
            <rect x="10.8" y="2" width="7.2" height="7.2" rx="1" />
            <rect x="2" y="10.8" width="7.2" height="7.2" rx="1" />
            <rect x="10.8" y="10.8" width="7.2" height="7.2" rx="1" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          title="Search MansionOS"
          className="hidden sm:inline-flex items-center gap-2 h-8 w-40 lg:w-48 px-3 rounded-full bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-700/80 text-xs text-zinc-400 hover:text-zinc-200 transition-colors whitespace-nowrap shrink-0 mr-1"
        >
          <Search className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
          <span className="truncate">Search</span>
        </button>

        <nav
          aria-label="Taskbar applications"
          className="flex items-center gap-1 min-w-0"
        >
          {MANSION_APPS.map((app) => {
            const win = windows.find((w) => w.id === app.id);
            const isOpen = Boolean(win?.isOpen);
            const isActive = activeWindowId === app.id && !win?.isMinimized;
            const badge =
              app.id === 'mansion-mail'
                ? unreadEmailCount
                : app.id === 'security-center'
                ? alertCount
                : 0;

            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onToggleTaskbarWindow(app.id)}
                title={app.title}
                className={`relative inline-flex items-center gap-2 h-9 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  isActive
                    ? 'bg-zinc-800/95 text-amber-100'
                    : isOpen
                    ? 'bg-zinc-900/75 text-zinc-200 hover:bg-zinc-800/75'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/55'
                }`}
              >
                <AppIcon appId={app.id} className="w-4.5 h-4.5 shrink-0" />
                <span className="hidden xl:inline">{app.shortTitle}</span>
                {badge > 0 && (
                  <span className="text-[10px] font-mono font-semibold text-amber-400 tabular-nums">
                    ({badge})
                  </span>
                )}
                {isOpen && (
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[3px] rounded-full transition-all ${
                      isActive ? 'w-5 bg-amber-400' : 'w-2 bg-zinc-500'
                    }`}
                  />
                )}
              </button>
            );
          })}

          {assignedApps.length > 0 && (
            <div className="h-5 w-px bg-zinc-700/80 mx-1 shrink-0" />
          )}

          {assignedApps.map((appId) => {
            const meta = getAssignedAppMeta(appId);
            const win = assignedWindows.find((w) => w.id === appId);
            const isOpen = Boolean(win?.isOpen);
            const isActive = activeWindowId === appId && !win?.isMinimized;
            return (
              <button
                key={appId}
                type="button"
                onClick={() => onToggleAssignedWindow(appId)}
                title={`${meta.title} (${meta.team})`}
                className={`relative inline-flex items-center gap-2 h-9 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  isActive
                    ? 'bg-zinc-800/95 text-amber-100'
                    : isOpen
                    ? 'bg-zinc-900/75 text-zinc-200 hover:bg-zinc-800/75'
                    : 'text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800/55'
                }`}
              >
                <AppIcon appId={appId} className="w-4.5 h-4.5 shrink-0" />
                <span className="hidden lg:inline">{meta.shortTitle}</span>
                {isOpen && (
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[3px] rounded-full transition-all ${
                      isActive ? 'w-5 bg-amber-400' : 'w-2 bg-zinc-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Right: System Tray */}
      <div className="flex items-center h-full shrink-0">
        {incomingVoiceSender && (
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 mr-1 rounded-md bg-amber-950/75 border border-amber-500/50 text-[11px] font-medium text-amber-200 whitespace-nowrap">
            <Radio className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
            <span>{incomingVoiceSender} Speaking</span>
          </div>
        )}

        {(cameraActive || micActive) && (
          <button
            type="button"
            onClick={onToggleNetworkPanel}
            title="Live camera/mic sharing active — click to manage"
            className="inline-flex items-center gap-1 px-2 py-1 mr-1 rounded bg-red-950/80 border border-red-500/50 text-[11px] font-medium text-red-200 hover:bg-red-900/70 whitespace-nowrap"
          >
            {cameraActive && <Video className="w-3 h-3 text-red-300" />}
            {micActive && <Mic className="w-3 h-3 text-red-300" />}
            <span className="hidden sm:inline">Live</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSecurity}
          title={alertCount > 0 ? 'Security Alert Active' : 'Estate Security Nominal'}
          className="hidden md:inline-flex items-center justify-center w-7 h-8 rounded hover:bg-zinc-800 text-zinc-300 transition-colors"
        >
          <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
        </button>

        <div className="flex items-center gap-0.5 px-1 h-9 rounded-md">
          <button
            type="button"
            onClick={onOpenSecurity}
            title={alertCount > 0 ? `${alertCount} Security Alert` : 'Security Nominal'}
            className="inline-flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:bg-zinc-800/80 hover:text-amber-200"
          >
            {alertCount > 0 ? (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleNetworkPanel}
            aria-expanded={networkPanelOpen}
            title="Collector's Network"
            className={`inline-flex items-center justify-center w-7 h-7 rounded transition-colors ${
              networkPanelOpen
                ? 'bg-zinc-800 text-amber-300'
                : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-amber-200'
            }`}
          >
            {wsConnected ? (
              <Wifi className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-red-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute system audio' : 'Unmute system audio'}
            aria-label={soundEnabled ? 'Mute system audio' : 'Unmute system audio'}
            className="inline-flex items-center justify-center w-7 h-7 rounded text-zinc-300 hover:bg-zinc-800/80 hover:text-amber-200"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleActionCenter}
          aria-expanded={actionCenterOpen}
          title="Notifications & Quick Settings"
          className={`flex items-center gap-2 h-9 px-2.5 mr-1 rounded-md transition-colors ${
            actionCenterOpen
              ? 'bg-zinc-800 text-amber-200'
              : 'hover:bg-zinc-800/80 text-zinc-100'
          }`}
        >
          <div className="flex flex-col items-end leading-[1.15] tabular-nums text-[11px]">
            <span className="font-medium">{timeString}</span>
            <span className="text-[10px] text-zinc-400">{dateString}</span>
          </div>
          <div className="relative flex items-center justify-center">
            <Bell className="w-3.5 h-3.5 text-amber-400/90" />
            {totalNotifications > 0 && (
              <span className="ml-0.5 text-[10px] font-mono font-semibold text-amber-300 tabular-nums">
                {totalNotifications}
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={onShowDesktop}
          title="Show Desktop"
          aria-label="Show Desktop"
          className="w-2.5 h-full border-l border-zinc-700/80 hover:bg-amber-400/35 transition-colors"
        />
      </div>
    </footer>
  );
}
