import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Lock,
  LogOut,
  Power,
  RotateCcw,
  Search,
} from 'lucide-react';
import { getAssignedAppMeta } from '../../data/assignedAppsData';
import { MANSION_APPS, MANSION_ASSETS } from '../../data/mansionData';
import type {
  AnyMansionAppId,
  AppId,
  AppLaunchContext,
  ArchiveRecord,
  AssignedAppId,
  DiaryEntry,
  MansionEmail,
  MansionFile,
  NetworkDevice,
} from '../../types/mansion';
import { AppIcon } from './AppIcon';

interface StartMenuProps {
  isOpen: boolean;
  focusSearchToken: number;
  selfDevice: NetworkDevice | null;
  onClose: () => void;
  onOpenApp: (appId: AppId, context?: Partial<AppLaunchContext>) => void;
  onOpenAssignedApp: (appId: AssignedAppId) => void;
  onLockScreen: () => void;
  onLogout: () => void;
  onResetSession: () => void;
  files: MansionFile[];
  emails: MansionEmail[];
  archiveRecords: ArchiveRecord[];
  diaryEntries: DiaryEntry[];
  recentItems: { label: string; appId: AppId; itemId?: string }[];
}

export function StartMenu({
  isOpen,
  focusSearchToken,
  selfDevice,
  onClose,
  onOpenApp,
  onOpenAssignedApp,
  onLockScreen,
  onLogout,
  onResetSession,
  files,
  emails,
  archiveRecords,
  diaryEntries,
  recentItems,
}: StartMenuProps) {
  const [query, setQuery] = useState('');
  const [showAllApps, setShowAllApps] = useState(false);
  const [powerMenuOpen, setPowerMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const enabledAssignedMeta = useMemo(
    () =>
      (selfDevice?.assignedApps ?? [])
        .filter((a) => a.enabled)
        .map((a) => getAssignedAppMeta(a.appId)),
    [selfDevice?.assignedApps]
  );

  useEffect(() => {
    if (isOpen && focusSearchToken > 0) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
    if (!isOpen) {
      setPowerMenuOpen(false);
      setConfirmReset(false);
      setShowAllApps(false);
    }
  }, [isOpen, focusSearchToken]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: {
      id: string;
      title: string;
      subtitle: string;
      appId: AnyMansionAppId;
      isAssigned?: boolean;
      context?: Partial<AppLaunchContext>;
    }[] = [];

    for (const app of MANSION_APPS) {
      if (
        app.title.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q)
      ) {
        results.push({
          id: `app-${app.id}`,
          title: app.title,
          subtitle: 'App',
          appId: app.id,
        });
      }
    }

    for (const app of enabledAssignedMeta) {
      if (
        app.title.toLowerCase().includes(q) ||
        app.team.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q)
      ) {
        results.push({
          id: `assigned-${app.id}`,
          title: app.title,
          subtitle: app.team,
          appId: app.id,
          isAssigned: true,
        });
      }
    }

    for (const file of files) {
      if (
        file.kind !== 'folder' &&
        (file.name.toLowerCase().includes(q) ||
          file.summary.toLowerCase().includes(q))
      ) {
        results.push({
          id: `file-${file.id}`,
          title: file.name,
          subtitle: 'File Explorer',
          appId: 'file-explorer',
          context: {
            selectedFolderId: file.parentId ?? 'dir-desktop',
            selectedFileId: file.id,
          },
        });
      }
    }

    for (const email of emails) {
      if (
        email.subject.toLowerCase().includes(q) ||
        email.sender.toLowerCase().includes(q)
      ) {
        results.push({
          id: `mail-${email.id}`,
          title: email.subject,
          subtitle: `Mansion Mail · ${email.sender}`,
          appId: 'mansion-mail',
          context: { selectedEmailId: email.id },
        });
      }
    }

    for (const rec of archiveRecords) {
      if (
        rec.title.toLowerCase().includes(q) ||
        rec.catalogNo.toLowerCase().includes(q)
      ) {
        results.push({
          id: `arc-${rec.id}`,
          title: `${rec.catalogNo} · ${rec.title}`,
          subtitle: 'Records Archive',
          appId: 'records-archive',
          context: { selectedRecordId: rec.id },
        });
      }
    }

    for (const entry of diaryEntries) {
      if (
        entry.title.toLowerCase().includes(q) ||
        entry.entryNumber.toLowerCase().includes(q)
      ) {
        results.push({
          id: `diary-${entry.id}`,
          title: `${entry.entryNumber}: ${entry.title}`,
          subtitle: "Collector's Diary",
          appId: 'collectors-diary',
          context: { selectedDiaryId: entry.id },
        });
      }
    }

    return results.slice(0, 8);
  }, [query, files, emails, archiveRecords, diaryEntries, enabledAssignedMeta]);

  const sortedApps = useMemo(
    () =>
      [
        ...MANSION_APPS.map((a) => ({
          id: a.id as AnyMansionAppId,
          title: a.title,
          description: a.description,
          isAssigned: false,
        })),
        ...enabledAssignedMeta.map((a) => ({
          id: a.id as AnyMansionAppId,
          title: a.title,
          description: `${a.team} · ${a.description}`,
          isAssigned: true,
        })),
      ].sort((a, b) => a.title.localeCompare(b.title)),
    [enabledAssignedMeta]
  );

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="MansionOS Windows Start Menu"
        className="fixed bottom-14 left-3 z-50 w-[min(560px,calc(100%-24px))] max-h-[calc(100%-74px)] flex flex-col rounded-xl bg-zinc-900/94 border border-zinc-700/80 shadow-[0_24px_64px_rgba(0,0,0,0.9)] backdrop-blur-2xl animate-menu-in overflow-hidden"
      >
        <div className="p-4 pb-3">
          <label className="relative flex items-center">
            <Search className="w-4 h-4 text-amber-400/80 absolute left-3.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for apps, files, letters, and records"
              className="w-full pl-10 pr-4 py-2 rounded-full bg-zinc-950/90 border border-zinc-700/80 text-xs text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-amber-400"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4 space-y-5">
          {query.trim() ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-zinc-300 px-1">
                Best match ({searchResults.length})
              </p>
              {searchResults.length === 0 ? (
                <p className="text-xs text-zinc-400 px-1 py-4">
                  No matching files, messages, or applications found.
                </p>
              ) : (
                <div className="space-y-1">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setQuery('');
                        if (res.isAssigned) {
                          onOpenAssignedApp(res.appId as AssignedAppId);
                        } else {
                          onOpenApp(res.appId as AppId, res.context);
                        }
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-white/8 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AppIcon appId={res.appId} className="w-4.5 h-4.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-100 truncate">
                            {res.title}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {res.subtitle}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-amber-400/70 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : showAllApps ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">
                  All apps
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAllApps(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-medium text-zinc-200"
                >
                  <ChevronLeft className="w-3 h-3" />
                  <span>Back</span>
                </button>
              </div>
              <div className="space-y-1">
                {sortedApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() =>
                      app.isAssigned
                        ? onOpenAssignedApp(app.id as AssignedAppId)
                        : onOpenApp(app.id as AppId)
                    }
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/8 text-left transition-colors"
                  >
                    <AppIcon appId={app.id} className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-100">
                        {app.title}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {app.description}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Pinned
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAllApps(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800/90 hover:bg-zinc-700 border border-zinc-700/70 text-[11px] font-medium text-zinc-200 transition-colors"
                  >
                    <span>All apps</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {MANSION_APPS.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => onOpenApp(app.id)}
                      className="flex flex-col items-center justify-center gap-2 p-3 rounded-lg hover:bg-white/8 transition-colors text-center focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <div className="w-10 h-10 rounded-lg bg-zinc-950/75 border border-zinc-700/60 flex items-center justify-center shadow-sm">
                        <AppIcon appId={app.id} className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-zinc-100 leading-tight line-clamp-1">
                        {app.title}
                      </span>
                    </button>
                  ))}
                  {enabledAssignedMeta.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => onOpenAssignedApp(app.id)}
                      className="flex flex-col items-center justify-center gap-2 p-3 rounded-lg hover:bg-white/8 transition-colors text-center focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <div className="w-10 h-10 rounded-lg bg-zinc-950/75 border border-amber-500/40 flex items-center justify-center shadow-sm">
                        <AppIcon appId={app.id} className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-zinc-100 leading-tight line-clamp-1">
                        {app.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Recommended
                  </h3>
                  <span className="text-[11px] text-zinc-500">Blackwood Manor</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {recentItems.slice(0, 4).map((item) => (
                    <button
                      key={`${item.appId}-${item.label}`}
                      type="button"
                      onClick={() =>
                        onOpenApp(
                          item.appId,
                          item.appId === 'file-explorer'
                            ? { selectedFileId: item.itemId }
                            : item.appId === 'mansion-mail'
                            ? { selectedEmailId: item.itemId }
                            : item.appId === 'records-archive'
                            ? { selectedRecordId: item.itemId }
                            : item.appId === 'collectors-diary'
                            ? { selectedDiaryId: item.itemId }
                            : undefined
                        )
                      }
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-white/8 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Recently accessed
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="relative px-5 py-3 bg-zinc-950/80 border-t border-zinc-800/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={MANSION_ASSETS.crest}
              alt="Arthur Blackwood"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-amber-400/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100 truncate">
                {selfDevice ? selfDevice.name : 'Arthur Blackwood'}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">
                {selfDevice ? `Group: ${selfDevice.group}` : 'Local Account'}
              </div>
            </div>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setPowerMenuOpen((o) => !o)}
              aria-label="Power options"
              title="Power"
              className="inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-zinc-800 text-zinc-200 transition-colors"
            >
              <Power className="w-4 h-4 text-amber-300" />
            </button>

            {powerMenuOpen && (
              <div className="absolute right-0 bottom-11 w-52 rounded-lg bg-zinc-900 border border-zinc-700 shadow-2xl p-1.5 space-y-1 z-50">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLockScreen();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs text-zinc-100 hover:bg-zinc-800 text-left"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Lock Workstation</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs text-zinc-100 hover:bg-zinc-800 text-left"
                >
                  <LogOut className="w-3.5 h-3.5 text-amber-400" />
                  <span>Exit to Entry Portal</span>
                </button>
                {confirmReset ? (
                  <div className="p-1.5 space-y-1.5 border-t border-zinc-800">
                    <p className="text-[11px] text-zinc-300 px-1">
                      Reset local clues &amp; windows?
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReset(false);
                          onResetSession();
                        }}
                        className="flex-1 py-1 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 text-[11px] font-semibold"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="flex-1 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs text-zinc-200 hover:bg-zinc-800 text-left"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Reset Local Clues</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
