import { useCallback, useEffect, useState } from 'react';
import {
  INITIAL_ARCHIVE_RECORDS,
  INITIAL_CAMERAS,
  INITIAL_DIARY_ENTRIES,
  INITIAL_EMAILS,
  INITIAL_FILES,
  INITIAL_SYSTEM_LOGS,
  INITIAL_ZONES,
  MANSION_APPS,
} from '../data/mansionData';
import type {
  AppId,
  AppLaunchContext,
  ArchiveRecord,
  DiaryEntry,
  LogSeverity,
  MailFolder,
  MansionEmail,
  MansionFile,
  MansionMirrorPayload,
  SecurityCamera,
  SecurityZone,
  SnapMode,
  SystemLogEntry,
  WindowState,
} from '../types/mansion';
import { playMansionChime } from '../utils/sound';

const STORAGE_KEY = 'mansion_os_state_v2';

interface PersistedState {
  decryptedFileIds: string[];
  unlockedDiaryIds: string[];
  vaultUnlocked: boolean;
  conservatoryCleared: boolean;
  emails: MansionEmail[];
  zones: SecurityZone[];
  diaryNotes: Record<string, string>;
  archiveNotes: Record<string, string>;
  bookmarkedRecords: string[];
  logs: SystemLogEntry[];
  soundEnabled: boolean;
  recentItemLabels: { label: string; appId: AppId; itemId?: string }[];
}

function getNowTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function computeInitialWindow(appId: AppId, indexOffset: number): WindowState {
  const def = MANSION_APPS.find((a) => a.id === appId)!;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const taskbarH = 48;
  const availW = Math.max(320, vw - 24);
  const availH = Math.max(320, vh - taskbarH - 20);

  const width = Math.min(def.defaultSize.width, availW);
  const height = Math.min(def.defaultSize.height, availH);

  // Leave desktop icons column visible on wider Chromebook/desktop screens
  const leftReserve = vw >= 900 ? 132 : 12;
  const maxStartX = Math.max(12, vw - width - 16);
  const rawX = leftReserve + indexOffset * 28;
  const x = Math.min(rawX, maxStartX);
  const rawY = 20 + indexOffset * 24;
  const y = Math.min(rawY, Math.max(12, vh - taskbarH - height - 12));

  return {
    id: appId,
    title: def.title,
    isOpen: appId === 'mansion-mail',
    isMinimized: false,
    snapMode: vw < 768 ? 'maximized' : 'none',
    zIndex: appId === 'mansion-mail' ? 20 : 10,
    x,
    y,
    width,
    height,
  };
}

function buildDefaultPersisted(): PersistedState {
  return {
    decryptedFileIds: [],
    unlockedDiaryIds: [],
    vaultUnlocked: false,
    conservatoryCleared: false,
    emails: INITIAL_EMAILS,
    zones: INITIAL_ZONES,
    diaryNotes: {},
    archiveNotes: {},
    bookmarkedRecords: ['arc-001'],
    logs: INITIAL_SYSTEM_LOGS,
    soundEnabled: true,
    recentItemLabels: [
      { label: 'Notice_To_Visitor.txt', appId: 'file-explorer', itemId: 'file-welcome' },
      { label: 'Clara Blackwood: Urgent Letter', appId: 'mansion-mail', itemId: 'mail-clara-1' },
      { label: '1894 Astral Chronometer', appId: 'records-archive', itemId: 'arc-001' },
    ],
  };
}

function loadPersisted(): PersistedState {
  const defaults = buildDefaultPersisted();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...defaults,
      ...parsed,
      emails: parsed.emails?.length ? parsed.emails : defaults.emails,
      zones: parsed.zones?.length ? parsed.zones : defaults.zones,
      logs: parsed.logs?.length ? parsed.logs : defaults.logs,
    };
  } catch {
    return defaults;
  }
}

export function useMansionOS() {
  const [persisted, setPersisted] = useState<PersistedState>(loadPersisted);
  const [windows, setWindows] = useState<WindowState[]>(() =>
    MANSION_APPS.map((app, idx) => computeInitialWindow(app.id, idx))
  );
  const [topZ, setTopZ] = useState<number>(25);
  const [startMenuOpen, setStartMenuOpen] = useState<boolean>(false);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [launchContext, setLaunchContext] = useState<AppLaunchContext>({
    selectedEmailId: 'mail-clara-1',
    selectedFolderId: 'dir-desktop',
    selectedRecordId: 'arc-001',
    selectedDiaryId: 'diary-1',
    selectedCameraId: 'cam-01',
  });
  const [cameras, setCameras] = useState<SecurityCamera[]>(INITIAL_CAMERAS);
  const [files] = useState<MansionFile[]>(INITIAL_FILES);
  const [archiveRecords] = useState<ArchiveRecord[]>(INITIAL_ARCHIVE_RECORDS);
  const [diaryEntries] = useState<DiaryEntry[]>(INITIAL_DIARY_ENTRIES);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore storage quota errors
    }
  }, [persisted]);

  const appendLog = useCallback(
    (source: string, severity: LogSeverity, message: string, detail?: string) => {
      const newEntry: SystemLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: getNowTimestamp(),
        source,
        severity,
        message,
        detail,
      };
      setPersisted((prev) => ({
        ...prev,
        logs: [newEntry, ...prev.logs].slice(0, 120),
      }));
    },
    []
  );

  const pushRecentItem = useCallback(
    (label: string, appId: AppId, itemId?: string) => {
      setPersisted((prev) => {
        const filtered = prev.recentItemLabels.filter((r) => r.label !== label);
        return {
          ...prev,
          recentItemLabels: [{ label, appId, itemId }, ...filtered].slice(0, 5),
        };
      });
    },
    []
  );

  const syncMinZ = useCallback((minZ: number) => {
    setTopZ((prevZ) => (prevZ < minZ ? minZ : prevZ));
  }, []);

  const focusWindow = useCallback(
    (appId: AppId) => {
      setTopZ((prevZ) => {
        const nextZ = prevZ + 1;
        setWindows((prev) =>
          prev.map((w) =>
            w.id === appId ? { ...w, isMinimized: false, zIndex: nextZ } : w
          )
        );
        return nextZ;
      });
    },
    []
  );

  const openApp = useCallback(
    (appId: AppId, context?: Partial<AppLaunchContext>) => {
      setStartMenuOpen(false);
      if (context) {
        setLaunchContext((prev) => ({ ...prev, ...context }));
      }
      playMansionChime('open', persisted.soundEnabled);

      setTopZ((prevZ) => {
        const nextZ = prevZ + 1;
        setWindows((prev) =>
          prev.map((w) => {
            if (w.id !== appId) return w;
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const isSmall = vw < 768;
            if (!w.isOpen) {
              const clampedW = Math.min(w.width, vw - 20);
              const clampedH = Math.min(w.height, vh - 64);
              const clampedX = Math.max(8, Math.min(w.x, vw - clampedW - 8));
              const clampedY = Math.max(8, Math.min(w.y, vh - 48 - clampedH - 8));
              return {
                ...w,
                isOpen: true,
                isMinimized: false,
                snapMode: isSmall ? 'maximized' : w.snapMode === 'maximized' ? 'maximized' : 'none',
                width: clampedW,
                height: clampedH,
                x: clampedX,
                y: clampedY,
                zIndex: nextZ,
              };
            }
            return {
              ...w,
              isOpen: true,
              isMinimized: false,
              zIndex: nextZ,
            };
          })
        );
        return nextZ;
      });
    },
    [persisted.soundEnabled]
  );

  const closeWindow = useCallback((appId: AppId) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === appId ? { ...w, isOpen: false, isMinimized: false } : w))
    );
  }, []);

  const minimizeWindow = useCallback((appId: AppId) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === appId ? { ...w, isMinimized: true } : w))
    );
  }, []);

  const toggleTaskbarWindow = useCallback(
    (appId: AppId) => {
      const target = windows.find((w) => w.id === appId);
      if (!target || !target.isOpen) {
        openApp(appId);
        return;
      }
      const highestOpen = windows
        .filter((w) => w.isOpen && !w.isMinimized)
        .sort((a, b) => b.zIndex - a.zIndex)[0];

      if (!target.isMinimized && highestOpen?.id === appId) {
        minimizeWindow(appId);
      } else {
        focusWindow(appId);
      }
    },
    [windows, openApp, minimizeWindow, focusWindow]
  );

  const snapWindow = useCallback((appId: AppId, snapMode: SnapMode) => {
    setTopZ((prevZ) => {
      const nextZ = prevZ + 1;
      setWindows((prev) =>
        prev.map((w) => {
          if (w.id !== appId) return w;
          const nextMode = w.snapMode === snapMode ? 'none' : snapMode;
          return { ...w, snapMode: nextMode, isMinimized: false, zIndex: nextZ };
        })
      );
      return nextZ;
    });
  }, []);

  const moveWindow = useCallback((appId: AppId, x: number, y: number) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === appId ? { ...w, x, y, snapMode: 'none' } : w))
    );
  }, []);

  const resizeWindow = useCallback((appId: AppId, width: number, height: number) => {
    setWindows((prev) =>
      prev.map((w) =>
        w.id === appId ? { ...w, width, height, snapMode: 'none' } : w
      )
    );
  }, []);

  const minimizeAllWindows = useCallback(() => {
    setStartMenuOpen(false);
    setWindows((prev) => prev.map((w) => (w.isOpen ? { ...w, isMinimized: true } : w)));
  }, []);

  // File Explorer actions
  const decryptFile = useCallback(
    (fileId: string, attempt: string): boolean => {
      const file = files.find((f) => f.id === fileId);
      if (!file || !file.passcode) return false;
      if (attempt.trim().toUpperCase() === file.passcode.toUpperCase()) {
        playMansionChime('unlock', persisted.soundEnabled);
        setPersisted((prev) => ({
          ...prev,
          decryptedFileIds: prev.decryptedFileIds.includes(fileId)
            ? prev.decryptedFileIds
            : [...prev.decryptedFileIds, fileId],
        }));
        pushRecentItem(file.name, 'file-explorer', file.id);
        appendLog(
          'Explorer',
          'Info',
          `Decrypted ${file.name} inside Locked Vault.`,
          `Passkey verified for restricted document ${file.id}.`
        );
        return true;
      }
      playMansionChime('alert', persisted.soundEnabled);
      appendLog('Explorer', 'Warning', `Failed decryption attempt on ${file.name}.`);
      return false;
    },
    [files, persisted.soundEnabled, appendLog, pushRecentItem]
  );

  // Mail actions
  const markEmailRead = useCallback((emailId: string, isRead: boolean) => {
    setPersisted((prev) => ({
      ...prev,
      emails: prev.emails.map((m) => (m.id === emailId ? { ...m, isRead } : m)),
    }));
  }, []);

  const toggleEmailFlag = useCallback((emailId: string) => {
    setPersisted((prev) => ({
      ...prev,
      emails: prev.emails.map((m) =>
        m.id === emailId ? { ...m, isFlagged: !m.isFlagged } : m
      ),
    }));
  }, []);

  const moveEmailToFolder = useCallback(
    (emailId: string, folder: MailFolder) => {
      const mail = persisted.emails.find((m) => m.id === emailId);
      setPersisted((prev) => ({
        ...prev,
        emails: prev.emails.map((m) => (m.id === emailId ? { ...m, folder } : m)),
      }));
      if (mail) {
        appendLog('Mail', 'Info', `Moved "${mail.subject}" to ${folder}.`);
      }
    },
    [persisted.emails, appendLog]
  );

  const sendEmail = useCallback(
    (recipient: string, subject: string, body: string, asDraft = false) => {
      const newMail: MansionEmail = {
        id: `mail-${Date.now()}`,
        folder: asDraft ? 'drafts' : 'sent',
        sender: 'Arthur Blackwood',
        senderRole: 'Estate Terminal',
        senderAddress: 'a.blackwood@blackwood-estate.local',
        recipient,
        subject,
        timestamp: 'Just now',
        preview: body.slice(0, 90),
        body,
        isRead: true,
        isFlagged: false,
      };
      playMansionChime('open', persisted.soundEnabled);
      setPersisted((prev) => ({
        ...prev,
        emails: [newMail, ...prev.emails],
      }));
      appendLog(
        'Mail',
        'Info',
        asDraft ? `Saved draft "${subject}"` : `Dispatched correspondence to ${recipient}.`
      );
      return newMail.id;
    },
    [persisted.soundEnabled, appendLog]
  );

  // Security actions
  const toggleZoneLock = useCallback(
    (zoneId: string, codeAttempt?: string): { ok: boolean; error?: string } => {
      const zone = persisted.zones.find((z) => z.id === zoneId);
      if (!zone) return { ok: false, error: 'Zone not found.' };

      if (zone.requiresCode && zone.isLocked) {
        if ((codeAttempt ?? '').trim() !== zone.requiresCode) {
          playMansionChime('alert', persisted.soundEnabled);
          appendLog(
            'Security',
            'Warning',
            `Invalid override code entered for ${zone.name}.`
          );
          return { ok: false, error: 'Incorrect override code.' };
        }
        playMansionChime('unlock', persisted.soundEnabled);
        setPersisted((prev) => ({
          ...prev,
          vaultUnlocked: zone.id === 'zone-vault' ? true : prev.vaultUnlocked,
          zones: prev.zones.map((z) =>
            z.id === zoneId
              ? {
                  ...z,
                  isLocked: false,
                  sensorStatus: 'Clear',
                  lastChanged: 'Just now',
                }
              : z
          ),
        }));
        appendLog(
          'Vault',
          'Info',
          `${zone.name} override seal released.`,
          zone.id === 'zone-vault'
            ? 'Vault_Manifest_1894.txt is now accessible inside File Explorer / Locked Vault.'
            : undefined
        );
        return { ok: true };
      }

      const nextLocked = !zone.isLocked;
      playMansionChime('click', persisted.soundEnabled);
      setPersisted((prev) => ({
        ...prev,
        zones: prev.zones.map((z) =>
          z.id === zoneId
            ? {
                ...z,
                isLocked: nextLocked,
                sensorStatus: z.requiresCode && nextLocked ? 'Override Sealed' : z.sensorStatus,
                lastChanged: 'Just now',
              }
            : z
        ),
      }));
      appendLog(
        'Security',
        'Info',
        `${zone.name} ${nextLocked ? 'locked' : 'unlocked'} from MansionOS Security Center.`
      );
      return { ok: true };
    },
    [persisted.zones, persisted.soundEnabled, appendLog]
  );

  const acknowledgeConservatoryAlert = useCallback(() => {
    playMansionChime('unlock', persisted.soundEnabled);
    setPersisted((prev) => ({
      ...prev,
      conservatoryCleared: true,
      zones: prev.zones.map((z) =>
        z.id === 'zone-conservatory'
          ? { ...z, sensorStatus: 'Clear', lastChanged: 'Just now' }
          : z
      ),
    }));
    setCameras((prev) =>
      prev.map((c) => (c.id === 'cam-03' ? { ...c, status: 'Active' } : c))
    );
    appendLog(
      'Perimeter',
      'Info',
      'Zone 03 East Conservatory vibration alert acknowledged and reset.'
    );
  }, [persisted.soundEnabled, appendLog]);

  const captureCameraSnapshot = useCallback(
    (cameraId: string) => {
      const cam = cameras.find((c) => c.id === cameraId);
      if (!cam) return;
      playMansionChime('click', persisted.soundEnabled);
      appendLog(
        'Security',
        'Info',
        `Captured inspection snapshot on ${cam.code} (${cam.name}).`
      );
    },
    [cameras, persisted.soundEnabled, appendLog]
  );

  // Archive & Diary actions
  const toggleBookmarkRecord = useCallback((recordId: string) => {
    setPersisted((prev) => ({
      ...prev,
      bookmarkedRecords: prev.bookmarkedRecords.includes(recordId)
        ? prev.bookmarkedRecords.filter((id) => id !== recordId)
        : [...prev.bookmarkedRecords, recordId],
    }));
  }, []);

  const saveArchiveNote = useCallback((recordId: string, note: string) => {
    setPersisted((prev) => ({
      ...prev,
      archiveNotes: { ...prev.archiveNotes, [recordId]: note },
    }));
  }, []);

  const unlockDiaryEntry = useCallback(
    (entryId: string, codeAttempt: string): boolean => {
      const entry = diaryEntries.find((d) => d.id === entryId);
      if (!entry || !entry.unlockCode) return false;
      if (codeAttempt.trim().toUpperCase() === entry.unlockCode.toUpperCase()) {
        playMansionChime('unlock', persisted.soundEnabled);
        setPersisted((prev) => ({
          ...prev,
          unlockedDiaryIds: prev.unlockedDiaryIds.includes(entryId)
            ? prev.unlockedDiaryIds
            : [...prev.unlockedDiaryIds, entryId],
        }));
        pushRecentItem(entry.title, 'collectors-diary', entry.id);
        appendLog(
          'Diary',
          'Info',
          `Collector's Diary ${entry.entryNumber} ("${entry.title}") unsealed.`
        );
        return true;
      }
      playMansionChime('alert', persisted.soundEnabled);
      appendLog('Diary', 'Warning', `Incorrect seal keyphrase attempted on ${entry.entryNumber}.`);
      return false;
    },
    [diaryEntries, persisted.soundEnabled, appendLog, pushRecentItem]
  );

  const saveDiaryNote = useCallback((entryId: string, note: string) => {
    setPersisted((prev) => ({
      ...prev,
      diaryNotes: { ...prev.diaryNotes, [entryId]: note },
    }));
  }, []);

  const toggleSound = useCallback(() => {
    setPersisted((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setPersisted((prev) => ({ ...prev, soundEnabled: enabled }));
  }, []);

  const forceUnlockVault = useCallback(() => {
    playMansionChime('unlock', persisted.soundEnabled);
    setPersisted((prev) => ({
      ...prev,
      vaultUnlocked: true,
      zones: prev.zones.map((z) =>
        z.id === 'zone-vault'
          ? {
              ...z,
              isLocked: false,
              sensorStatus: 'Clear',
              lastChanged: 'Admin Override',
            }
          : z
      ),
    }));
    appendLog(
      'Vault',
      'Warning',
      'Subterranean Vault override released remotely by Event Administrator.'
    );
  }, [persisted.soundEnabled, appendLog]);

  const resetSession = useCallback(() => {
    const fresh = buildDefaultPersisted();
    setPersisted(fresh);
    setCameras(INITIAL_CAMERAS);
    setWindows(MANSION_APPS.map((app, idx) => computeInitialWindow(app.id, idx)));
    setStartMenuOpen(false);
    setIsLocked(false);
  }, []);

  const applyMirrorOsState = useCallback(
    (osSlice: MansionMirrorPayload['os']) => {
      if (Array.isArray(osSlice.windows) && osSlice.windows.length > 0) {
        setWindows(osSlice.windows);
        const maxZ = Math.max(25, ...osSlice.windows.map((w) => w.zIndex));
        setTopZ(maxZ);
      }
      setStartMenuOpen(Boolean(osSlice.startMenuOpen));
      setIsLocked(Boolean(osSlice.isLocked));
      if (osSlice.launchContext) {
        setLaunchContext(osSlice.launchContext);
      }
      setPersisted((prev) => ({
        ...prev,
        decryptedFileIds: Array.isArray(osSlice.decryptedFileIds)
          ? osSlice.decryptedFileIds
          : prev.decryptedFileIds,
        unlockedDiaryIds: Array.isArray(osSlice.unlockedDiaryIds)
          ? osSlice.unlockedDiaryIds
          : prev.unlockedDiaryIds,
        vaultUnlocked:
          typeof osSlice.vaultUnlocked === 'boolean'
            ? osSlice.vaultUnlocked
            : prev.vaultUnlocked,
        zones:
          Array.isArray(osSlice.zones) && osSlice.zones.length > 0
            ? osSlice.zones
            : prev.zones,
        bookmarkedRecords: Array.isArray(osSlice.bookmarkedRecords)
          ? osSlice.bookmarkedRecords
          : prev.bookmarkedRecords,
        archiveNotes: osSlice.archiveNotes ?? prev.archiveNotes,
        diaryNotes: osSlice.diaryNotes ?? prev.diaryNotes,
      }));
    },
    []
  );

  const activeWindowId =
    windows
      .filter((w) => w.isOpen && !w.isMinimized)
      .sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null;

  const unreadEmailCount = persisted.emails.filter(
    (e) => e.folder === 'inbox' && !e.isRead
  ).length;

  const alertCount = persisted.zones.filter(
    (z) => z.sensorStatus === 'Vibration Alert'
  ).length;

  return {
    windows,
    activeWindowId,
    startMenuOpen,
    setStartMenuOpen,
    isLocked,
    setIsLocked,
    launchContext,
    setLaunchContext,
    files,
    decryptedFileIds: persisted.decryptedFileIds,
    vaultUnlocked: persisted.vaultUnlocked,
    emails: persisted.emails,
    unreadEmailCount,
    cameras,
    zones: persisted.zones,
    alertCount,
    conservatoryCleared: persisted.conservatoryCleared,
    archiveRecords,
    bookmarkedRecords: persisted.bookmarkedRecords,
    archiveNotes: persisted.archiveNotes,
    diaryEntries,
    unlockedDiaryIds: persisted.unlockedDiaryIds,
    diaryNotes: persisted.diaryNotes,
    logs: persisted.logs,
    soundEnabled: persisted.soundEnabled,
    recentItemLabels: persisted.recentItemLabels,
    openApp,
    closeWindow,
    minimizeWindow,
    focusWindow,
    syncMinZ,
    toggleTaskbarWindow,
    snapWindow,
    moveWindow,
    resizeWindow,
    minimizeAllWindows,
    decryptFile,
    markEmailRead,
    toggleEmailFlag,
    moveEmailToFolder,
    sendEmail,
    toggleZoneLock,
    acknowledgeConservatoryAlert,
    captureCameraSnapshot,
    toggleBookmarkRecord,
    saveArchiveNote,
    unlockDiaryEntry,
    saveDiaryNote,
    toggleSound,
    setSoundEnabled,
    forceUnlockVault,
    appendLog,
    resetSession,
    applyMirrorOsState,
    pushRecentItem,
  };
}
