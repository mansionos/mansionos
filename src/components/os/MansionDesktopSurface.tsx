import { useEffect, useMemo, useState } from 'react';
import {
  FolderOpen,
  Lock,
  Monitor,
  MousePointer2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { MANSION_ASSETS } from '../../data/mansionData';
import type {
  AnyMansionAppId,
  AppId,
  AppLaunchContext,
  ArchiveRecord,
  AssignedAppId,
  DeviceControlSession,
  DiaryEntry,
  MailFolder,
  MansionEmail,
  MansionFile,
  NetworkDevice,
  NetworkInfo,
  NetworkNotification,
  SecurityCamera,
  SecurityZone,
  SnapMode,
  SystemLogEntry,
  WindowState,
} from '../../types/mansion';
import { AssignedMysteryAppView } from '../apps/AssignedMysteryApps';
import { CollectorsDiaryApp } from '../apps/CollectorsDiaryApp';
import { FileExplorerApp } from '../apps/FileExplorerApp';
import { MansionMailApp } from '../apps/MansionMailApp';
import { RecordsArchiveApp } from '../apps/RecordsArchiveApp';
import { SecurityCenterApp } from '../apps/SecurityCenterApp';
import { SystemLogsApp } from '../apps/SystemLogsApp';
import { ActionCenter } from './ActionCenter';
import { DesktopIcons } from './DesktopIcons';
import { DesktopToast, type DesktopToastItem } from './DesktopToast';
import {
  DesktopWindow,
  type DesktopWindowModel,
} from './DesktopWindow';
import { LockScreen } from './LockScreen';
import { NetworkPanel } from './NetworkPanel';
import { StartMenu } from './StartMenu';
import { Taskbar } from './Taskbar';

export interface MansionDesktopSurfaceProps {
  isRemoteView?: boolean;
  isControlling?: boolean;
  lockedByControlSession?: DeviceControlSession | null;
  remotePointer?: { xPct: number; yPct: number; clicking?: boolean; label?: string } | null;

  // Desktop OS State
  windows: WindowState[];
  assignedWindows: DesktopWindowModel[];
  assignedApps: AssignedAppId[];
  startMenuOpen: boolean;
  actionCenterOpen: boolean;
  networkPanelOpen: boolean;
  isLocked: boolean;
  adminLockMessage?: string;
  dimWallpaper: boolean;
  soundEnabled: boolean;
  wsConnected: boolean;
  wsLatencyMs?: number | null;
  searchFocusToken?: number;
  cameraActive?: boolean;
  micActive?: boolean;
  mediaAuthorized?: boolean;
  incomingVoiceSender?: string | null;

  // App Data
  files: MansionFile[];
  decryptedFileIds: string[];
  vaultUnlocked: boolean;
  emails: MansionEmail[];
  unreadEmailCount: number;
  cameras: SecurityCamera[];
  zones: SecurityZone[];
  alertCount: number;
  archiveRecords: ArchiveRecord[];
  bookmarkedRecords: string[];
  archiveNotes: Record<string, string>;
  diaryEntries: DiaryEntry[];
  unlockedDiaryIds: string[];
  diaryNotes: Record<string, string>;
  logs: SystemLogEntry[];
  recentItems: { label: string; appId: AppId; itemId?: string }[];
  launchContext: AppLaunchContext;
  toasts?: DesktopToastItem[];
  liveNotifications?: NetworkNotification[];

  // Network Context
  networkInfo: NetworkInfo | null;
  selfDevice: NetworkDevice | null;
  devices: NetworkDevice[];

  // Callbacks
  onOpenApp: (appId: AppId, context?: Partial<AppLaunchContext>) => void;
  onOpenAssignedApp: (appId: AssignedAppId) => void;
  onFocusWindow: (id: AnyMansionAppId) => void;
  onCloseWindow: (id: AnyMansionAppId) => void;
  onMinimizeWindow: (id: AnyMansionAppId) => void;
  onSnapWindow: (id: AnyMansionAppId, mode: SnapMode) => void;
  onMoveWindow: (id: AnyMansionAppId, x: number, y: number) => void;
  onResizeWindow: (id: AnyMansionAppId, width: number, height: number) => void;
  onToggleCoreTaskbarWindow: (id: AppId) => void;
  onToggleAssignedTaskbarWindow: (id: AssignedAppId) => void;
  onShowDesktop: () => void;
  onToggleStartMenu: () => void;
  onCloseStartMenu: () => void;
  onOpenSearch: () => void;
  onToggleActionCenter: () => void;
  onCloseActionCenter: () => void;
  onToggleNetworkPanel: () => void;
  onCloseNetworkPanel: () => void;
  onToggleSound: () => void;
  onToggleDimWallpaper: () => void;
  onSetLocked: (locked: boolean) => void;
  onLogout: () => void;
  onResetSession: () => void;
  onSwitchToStandardConnection?: () => void;

  // App Actions
  onDecryptFile: (fileId: string, passcode: string) => boolean;
  onMarkEmailRead: (id: string, read: boolean) => void;
  onToggleEmailFlag: (id: string) => void;
  onMoveEmailFolder: (id: string, folder: MailFolder) => void;
  onSendEmail: (recipient: string, subject: string, body: string, asDraft?: boolean) => string;
  onToggleZoneLock: (zoneId: string, code?: string) => { ok: boolean; error?: string };
  onAcknowledgeConservatory: () => void;
  onCaptureSnapshot: (cameraId: string) => void;
  onToggleBookmarkRecord: (id: string) => void;
  onSaveArchiveNote: (id: string, note: string) => void;
  onUnlockDiaryEntry: (id: string, code: string) => boolean;
  onSaveDiaryNote: (id: string, note: string) => void;
  onPushRecent: (label: string, appId: AppId, itemId?: string) => void;
  onAssignedProgress: (appId: AssignedAppId, statusLabel: string) => void;
  onDismissToast?: (id: string) => void;
  onActivateToast?: (toast: DesktopToastItem) => void;
  onAcknowledgeNotification?: (id: string) => void;
  onToggleMediaAuthorized?: () => void;
  onStopMediaStream?: () => void;
  onRemotePointerMove?: (xPct: number, yPct: number, clicking: boolean) => void;
}

export function MansionDesktopSurface({
  isRemoteView = false,
  isControlling = true,
  lockedByControlSession = null,
  remotePointer = null,
  windows,
  assignedWindows,
  assignedApps,
  startMenuOpen,
  actionCenterOpen,
  networkPanelOpen,
  isLocked,
  adminLockMessage,
  dimWallpaper,
  soundEnabled,
  wsConnected,
  wsLatencyMs = null,
  searchFocusToken = 0,
  cameraActive = false,
  micActive = false,
  mediaAuthorized = false,
  incomingVoiceSender = null,
  files,
  decryptedFileIds,
  vaultUnlocked,
  emails,
  unreadEmailCount,
  cameras,
  zones,
  alertCount,
  archiveRecords,
  bookmarkedRecords,
  archiveNotes,
  diaryEntries,
  unlockedDiaryIds,
  diaryNotes,
  logs,
  recentItems,
  launchContext,
  toasts = [],
  liveNotifications = [],
  networkInfo,
  selfDevice,
  devices,
  onOpenApp,
  onOpenAssignedApp,
  onFocusWindow,
  onCloseWindow,
  onMinimizeWindow,
  onSnapWindow,
  onMoveWindow,
  onResizeWindow,
  onToggleCoreTaskbarWindow,
  onToggleAssignedTaskbarWindow,
  onShowDesktop,
  onToggleStartMenu,
  onCloseStartMenu,
  onOpenSearch,
  onToggleActionCenter,
  onCloseActionCenter,
  onToggleNetworkPanel,
  onCloseNetworkPanel,
  onToggleSound,
  onToggleDimWallpaper,
  onSetLocked,
  onLogout,
  onResetSession,
  onSwitchToStandardConnection,
  onDecryptFile,
  onMarkEmailRead,
  onToggleEmailFlag,
  onMoveEmailFolder,
  onSendEmail,
  onToggleZoneLock,
  onAcknowledgeConservatory,
  onCaptureSnapshot,
  onToggleBookmarkRecord,
  onSaveArchiveNote,
  onUnlockDiaryEntry,
  onSaveDiaryNote,
  onPushRecent,
  onAssignedProgress,
  onDismissToast,
  onActivateToast,
  onAcknowledgeNotification,
  onToggleMediaAuthorized,
  onStopMediaStream,
  onRemotePointerMove,
}: MansionDesktopSurfaceProps) {
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(
    null
  );

  const visibleAssignedWindows = useMemo(
    () =>
      assignedWindows.filter((w) =>
        assignedApps.includes(w.id as AssignedAppId)
      ),
    [assignedWindows, assignedApps]
  );

  const unifiedActiveWindowId = useMemo<AnyMansionAppId | null>(() => {
    const allOpen = [...windows, ...visibleAssignedWindows].filter(
      (w) => w.isOpen && !w.isMinimized
    );
    if (allOpen.length === 0) return null;
    return [...allOpen].sort((a, b) => b.zIndex - a.zIndex)[0].id;
  }, [windows, visibleAssignedWindows]);

  const inputLockedForPlayer = Boolean(!isRemoteView && lockedByControlSession);

  // When Admin has active Take Control over this MansionOS terminal, block local keyboard input cleanly
  useEffect(() => {
    if (!inputLockedForPlayer) return;
    const blockEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', blockEvent, true);
    window.addEventListener('keyup', blockEvent, true);
    window.addEventListener('keypress', blockEvent, true);
    return () => {
      window.removeEventListener('keydown', blockEvent, true);
      window.removeEventListener('keyup', blockEvent, true);
      window.removeEventListener('keypress', blockEvent, true);
    };
  }, [inputLockedForPlayer]);

  const handleDesktopContextMenu = (e: React.MouseEvent<HTMLElement>) => {
    if (inputLockedForPlayer || (isRemoteView && !isControlling)) return;
    if ((e.target as HTMLElement).closest('section, aside, footer')) return;
    e.preventDefault();
    onCloseStartMenu();
    onCloseActionCenter();
    onCloseNetworkPanel();
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = rect.width > 0 ? e.currentTarget.offsetWidth / rect.width : 1;
    const scaleY = rect.height > 0 ? e.currentTarget.offsetHeight / rect.height : 1;
    const relX = (e.clientX - rect.left) * scaleX;
    const relY = (e.clientY - rect.top) * scaleY;
    const maxW = e.currentTarget.offsetWidth || 1280;
    const maxH = e.currentTarget.offsetHeight || 720;
    setContextMenu({
      x: Math.min(Math.max(8, relX), Math.max(8, maxW - 218)),
      y: Math.min(Math.max(8, relY), Math.max(8, maxH - 258)),
    });
  };

  const renderAppContent = (appId: AppId) => {
    switch (appId) {
      case 'file-explorer':
        return (
          <FileExplorerApp
            files={files}
            decryptedFileIds={decryptedFileIds}
            vaultUnlocked={vaultUnlocked}
            launchContext={launchContext}
            onDecryptFile={onDecryptFile}
            onOpenApp={onOpenApp}
            onPushRecent={onPushRecent}
          />
        );
      case 'mansion-mail':
        return (
          <MansionMailApp
            emails={emails}
            launchContext={launchContext}
            onMarkRead={onMarkEmailRead}
            onToggleFlag={onToggleEmailFlag}
            onMoveFolder={onMoveEmailFolder}
            onSendEmail={onSendEmail}
            onOpenApp={onOpenApp}
            onPushRecent={onPushRecent}
          />
        );
      case 'security-center':
        return (
          <SecurityCenterApp
            cameras={cameras}
            zones={zones}
            launchContext={launchContext}
            onToggleZoneLock={onToggleZoneLock}
            onAcknowledgeAlert={onAcknowledgeConservatory}
            onCaptureSnapshot={onCaptureSnapshot}
            onOpenApp={onOpenApp}
          />
        );
      case 'records-archive':
        return (
          <RecordsArchiveApp
            records={archiveRecords}
            bookmarkedIds={bookmarkedRecords}
            archiveNotes={archiveNotes}
            launchContext={launchContext}
            onToggleBookmark={onToggleBookmarkRecord}
            onSaveNote={onSaveArchiveNote}
            onPushRecent={onPushRecent}
          />
        );
      case 'collectors-diary':
        return (
          <CollectorsDiaryApp
            entries={diaryEntries}
            unlockedIds={unlockedDiaryIds}
            diaryNotes={diaryNotes}
            launchContext={launchContext}
            onUnlockEntry={onUnlockDiaryEntry}
            onSaveNote={onSaveDiaryNote}
            onPushRecent={onPushRecent}
          />
        );
      case 'system-logs':
        return <SystemLogsApp logs={logs} />;
    }
  };

  const emitPointer = (e: React.PointerEvent<HTMLElement>, clicking: boolean) => {
    if (!isRemoteView || !isControlling || !onRemotePointerMove) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    onRemotePointerMove(xPct, yPct, clicking);
  };

  return (
    <main
      onContextMenu={handleDesktopContextMenu}
      onClick={() => {
        if (contextMenu) setContextMenu(null);
      }}
      onPointerMove={(e) => emitPointer(e, e.buttons > 0)}
      onPointerDown={(e) => emitPointer(e, true)}
      onPointerUp={(e) => emitPointer(e, false)}
      className={`relative overflow-hidden bg-zinc-950 text-zinc-100 select-none ${
        isRemoteView ? 'w-full h-full' : 'h-screen w-screen'
      }`}
    >
      {!wallpaperFailed ? (
        <img
          src={MANSION_ASSETS.wallpaper}
          alt="Blackwood Manor Twilight Exterior"
          referrerPolicy="no-referrer"
          onError={() => setWallpaperFailed(true)}
          className={`absolute inset-0 h-full w-full object-cover pointer-events-none transition-opacity duration-300 ${
            dimWallpaper ? 'opacity-45' : 'opacity-100'
          }`}
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-zinc-950 via-amber-950/20 to-zinc-950 pointer-events-none"
        />
      )}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-zinc-950/70 via-zinc-950/15 to-zinc-950/45 pointer-events-none"
      />

      <DesktopIcons
        unreadEmailCount={unreadEmailCount}
        alertCount={alertCount}
        assignedApps={assignedApps}
        onOpenApp={onOpenApp}
        onOpenAssignedApp={onOpenAssignedApp}
      />

      {windows.map((win) => (
        <DesktopWindow
          key={win.id}
          win={win}
          isActive={unifiedActiveWindowId === win.id}
          onFocus={onFocusWindow}
          onClose={onCloseWindow}
          onMinimize={onMinimizeWindow}
          onSnap={onSnapWindow}
          onMove={onMoveWindow}
          onResize={onResizeWindow}
        >
          {renderAppContent(win.id)}
        </DesktopWindow>
      ))}

      {visibleAssignedWindows.map((win) => (
        <DesktopWindow
          key={win.id}
          win={win}
          isActive={unifiedActiveWindowId === win.id}
          onFocus={onFocusWindow}
          onClose={onCloseWindow}
          onMinimize={onMinimizeWindow}
          onSnap={onSnapWindow}
          onMove={onMoveWindow}
          onResize={onResizeWindow}
        >
          <AssignedMysteryAppView
            appId={win.id as AssignedAppId}
            onProgress={onAssignedProgress}
          />
        </DesktopWindow>
      ))}

      {contextMenu && (
        <div
          role="menu"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 w-52 rounded-lg bg-zinc-900/95 border border-zinc-700/80 shadow-2xl backdrop-blur-xl p-1.5 text-xs text-zinc-100 animate-menu-in"
        >
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onOpenApp('file-explorer');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-white/10 text-left"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
            <span>Open File Explorer</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onOpenApp('security-center');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-white/10 text-left"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <span>Security Center</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onOpenApp('system-logs');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-white/10 text-left"
          >
            <Terminal className="w-3.5 h-3.5 text-amber-400/90" />
            <span>System Logs</span>
          </button>
          <div className="my-1 border-t border-zinc-800" />
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onToggleDimWallpaper();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-white/10 text-left"
          >
            <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
            <span>{dimWallpaper ? 'Restore Brightness' : 'Dim Wallpaper'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onShowDesktop();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-white/10 text-left"
          >
            <Monitor className="w-3.5 h-3.5 text-zinc-400" />
            <span>Show Desktop</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onSetLocked(true);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-white/10 text-left"
          >
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>Lock Workstation</span>
          </button>
        </div>
      )}

      {!isRemoteView && toasts.length > 0 && (
        <DesktopToast
          toasts={toasts}
          onDismiss={(id) => onDismissToast?.(id)}
          onActivate={(toast) => onActivateToast?.(toast)}
        />
      )}

      <StartMenu
        isOpen={startMenuOpen}
        focusSearchToken={searchFocusToken}
        selfDevice={selfDevice}
        onClose={onCloseStartMenu}
        onOpenApp={onOpenApp}
        onOpenAssignedApp={onOpenAssignedApp}
        onLockScreen={() => onSetLocked(true)}
        onLogout={onLogout}
        onResetSession={onResetSession}
        files={files}
        emails={emails}
        archiveRecords={archiveRecords}
        diaryEntries={diaryEntries}
        recentItems={recentItems}
      />

      <NetworkPanel
        isOpen={networkPanelOpen}
        onClose={onCloseNetworkPanel}
        wsConnected={wsConnected}
        wsLatencyMs={wsLatencyMs}
        networkInfo={networkInfo}
        selfDevice={selfDevice}
        devices={devices}
        mediaAuthorized={mediaAuthorized}
        cameraActive={cameraActive}
        micActive={micActive}
        onToggleMediaAuthorized={() => onToggleMediaAuthorized?.()}
        onStopMediaStream={() => onStopMediaStream?.()}
        onSwitchToStandard={onSwitchToStandardConnection}
      />

      <ActionCenter
        isOpen={actionCenterOpen}
        onClose={onCloseActionCenter}
        unreadEmailCount={unreadEmailCount}
        alertCount={alertCount}
        liveNotifications={liveNotifications}
        soundEnabled={soundEnabled}
        dimWallpaper={dimWallpaper}
        onToggleSound={onToggleSound}
        onToggleDimWallpaper={onToggleDimWallpaper}
        onLockScreen={() => onSetLocked(true)}
        onLogout={onLogout}
        onOpenApp={onOpenApp}
        onAcknowledgeNotification={(id) => onAcknowledgeNotification?.(id)}
      />

      <Taskbar
        windows={windows}
        activeWindowId={unifiedActiveWindowId}
        assignedApps={assignedApps}
        assignedWindows={visibleAssignedWindows}
        startMenuOpen={startMenuOpen}
        actionCenterOpen={actionCenterOpen}
        networkPanelOpen={networkPanelOpen}
        wsConnected={wsConnected}
        cameraActive={cameraActive}
        micActive={micActive}
        incomingVoiceSender={incomingVoiceSender}
        onToggleStartMenu={onToggleStartMenu}
        onOpenSearch={onOpenSearch}
        onToggleActionCenter={onToggleActionCenter}
        onToggleNetworkPanel={onToggleNetworkPanel}
        onToggleTaskbarWindow={onToggleCoreTaskbarWindow}
        onToggleAssignedWindow={onToggleAssignedTaskbarWindow}
        onOpenSecurity={() => onOpenApp('security-center')}
        onShowDesktop={onShowDesktop}
        alertCount={alertCount}
        unreadEmailCount={unreadEmailCount}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
      />

      {isLocked && (
        <LockScreen
          lockMessage={adminLockMessage}
          onUnlock={() => onSetLocked(false)}
        />
      )}

      {/* Live Remote Cursor Overlay (shown on Player during Admin Takeover or inside View-Only mirror) */}
      {remotePointer && (
        <div
          aria-hidden="true"
          style={{
            left: `${remotePointer.xPct}%`,
            top: `${remotePointer.yPct}%`,
          }}
          className="fixed z-[245] pointer-events-none -translate-x-1 -translate-y-1 transition-[left,top] duration-75"
        >
          <div className="relative flex items-start gap-1">
            <MousePointer2
              className={`w-5 h-5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
                remotePointer.clicking
                  ? 'text-amber-300 fill-amber-400 scale-90'
                  : 'text-amber-400 fill-amber-500'
              }`}
            />
            {remotePointer.label && (
              <span className="mt-3 px-1.5 py-0.5 rounded bg-amber-500 text-zinc-950 text-[10px] font-semibold shadow-md whitespace-nowrap">
                {remotePointer.label}
              </span>
            )}
          </div>
        </div>
      )}

      {/* View-Only Guard Inside Admin Control Window When Not In Takeover Mode */}
      {isRemoteView && !isControlling && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[240] bg-transparent pointer-events-auto cursor-not-allowed"
        />
      )}

      {/* Exclusive Player Input Lock Overlay When Event Administrator Has Taken Control */}
      {inputLockedForPlayer && lockedByControlSession && (
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onWheel={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="fixed inset-0 z-[250] pointer-events-auto cursor-not-allowed ring-2 ring-inset ring-amber-400/80"
        >
          <div className="mx-auto mt-2.5 w-fit max-w-[calc(100%-24px)] px-4 py-2 rounded-full bg-zinc-950/92 border border-amber-400/75 shadow-2xl flex items-center gap-2.5 text-xs text-amber-100 backdrop-blur-md">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
            <span className="font-semibold text-amber-300">
              Remote Control Active
            </span>
            <span className="text-zinc-300 truncate">
              {lockedByControlSession.adminName} is controlling this terminal — local input paused
            </span>
          </div>
        </div>
      )}
    </main>
  );
}
