import { useState } from 'react';
import { FileText } from 'lucide-react';
import { getAssignedAppMeta } from '../../data/assignedAppsData';
import { MANSION_APPS } from '../../data/mansionData';
import { useMirrorEnvironment } from '../../state/MirrorContext';
import type {
  AppId,
  AppLaunchContext,
  AssignedAppId,
} from '../../types/mansion';
import { AppIcon } from './AppIcon';

interface DesktopIconsProps {
  unreadEmailCount: number;
  alertCount: number;
  assignedApps: AssignedAppId[];
  onOpenApp: (appId: AppId, context?: Partial<AppLaunchContext>) => void;
  onOpenAssignedApp: (appId: AssignedAppId) => void;
}

export function DesktopIcons({
  unreadEmailCount,
  alertCount,
  assignedApps,
  onOpenApp,
  onOpenAssignedApp,
}: DesktopIconsProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { isRemoteMirror, viewportSize } = useMirrorEnvironment();
  const effectiveWidth =
    viewportSize?.width ??
    (typeof window !== 'undefined' ? window.innerWidth : 1366);

  const handleShortcutActivate = (
    id: string,
    openAction: () => void,
    pointerType?: string
  ) => {
    setSelectedId(id);
    const isPhoneOrTouch =
      isRemoteMirror ||
      pointerType === 'touch' ||
      pointerType === 'pen' ||
      effectiveWidth < 768;
    if (isPhoneOrTouch) {
      openAction();
    }
  };

  return (
    <div
      className="relative z-10 p-3 sm:p-4 grid grid-flow-col grid-rows-4 sm:grid-rows-6 gap-1.5 w-fit max-h-[calc(100%-56px)] content-start"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSelectedId(null);
      }}
    >
      {MANSION_APPS.map((app) => {
        const isSelected = selectedId === app.id;
        const badgeCount =
          app.id === 'mansion-mail'
            ? unreadEmailCount
            : app.id === 'security-center'
            ? alertCount
            : 0;

        return (
          <button
            key={app.id}
            type="button"
            onPointerUp={(e) =>
              handleShortcutActivate(
                app.id,
                () => onOpenApp(app.id),
                e.pointerType
              )
            }
            onDoubleClick={() => onOpenApp(app.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenApp(app.id);
              }
            }}
            className={`group relative flex flex-col items-center justify-start gap-1 w-[88px] min-h-[82px] px-1.5 py-2 rounded text-center transition-colors focus-visible:outline-1 focus-visible:outline-dotted focus-visible:outline-amber-300 ${
              isSelected
                ? 'bg-amber-400/20 border border-amber-300/55'
                : 'border border-transparent hover:bg-white/10 hover:border-white/15'
            }`}
          >
            <div className="relative flex items-center justify-center w-10 h-10">
              <AppIcon
                appId={app.id}
                className="w-8 h-8 drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
              />
              {badgeCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 flex items-center justify-center rounded-sm bg-amber-500 text-[10px] font-mono font-bold text-zinc-950 shadow tabular-nums">
                  {badgeCount}
                </span>
              )}
            </div>
            <span className="text-[11px] font-normal leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,1)] line-clamp-2">
              {app.title}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onPointerUp={(e) =>
          handleShortcutActivate(
            'shortcut-notice',
            () =>
              onOpenApp('file-explorer', {
                selectedFolderId: 'dir-desktop',
                selectedFileId: 'file-welcome',
              }),
            e.pointerType
          )
        }
        onDoubleClick={() =>
          onOpenApp('file-explorer', {
            selectedFolderId: 'dir-desktop',
            selectedFileId: 'file-welcome',
          })
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenApp('file-explorer', {
              selectedFolderId: 'dir-desktop',
              selectedFileId: 'file-welcome',
            });
          }
        }}
        className={`group relative flex flex-col items-center justify-start gap-1 w-[88px] min-h-[82px] px-1.5 py-2 rounded text-center transition-colors focus-visible:outline-1 focus-visible:outline-dotted focus-visible:outline-amber-300 ${
          selectedId === 'shortcut-notice'
            ? 'bg-amber-400/20 border border-amber-300/55'
            : 'border border-transparent hover:bg-white/10 hover:border-white/15'
        }`}
      >
        <div className="flex items-center justify-center w-10 h-10">
          <FileText className="w-8 h-8 text-amber-100 drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]" />
        </div>
        <span className="text-[11px] font-normal leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,1)] line-clamp-2">
          Notice_To_Visitor.txt
        </span>
      </button>

      {/* Dynamically Assigned & Enabled Team Apps */}
      {assignedApps.map((appId) => {
        const meta = getAssignedAppMeta(appId);
        const isSelected = selectedId === appId;
        return (
          <button
            key={appId}
            type="button"
            onPointerUp={(e) =>
              handleShortcutActivate(
                appId,
                () => onOpenAssignedApp(appId),
                e.pointerType
              )
            }
            onDoubleClick={() => onOpenAssignedApp(appId)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenAssignedApp(appId);
              }
            }}
            className={`group relative flex flex-col items-center justify-start gap-1 w-[88px] min-h-[82px] px-1.5 py-2 rounded text-center transition-colors focus-visible:outline-1 focus-visible:outline-dotted focus-visible:outline-amber-300 ${
              isSelected
                ? 'bg-amber-400/20 border border-amber-300/55'
                : 'border border-transparent hover:bg-white/10 hover:border-white/15'
            }`}
          >
            <div className="relative flex items-center justify-center w-10 h-10">
              <AppIcon
                appId={appId}
                className="w-8 h-8 drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
              />
            </div>
            <span className="text-[11px] font-normal leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,1)] line-clamp-2">
              {meta.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}
