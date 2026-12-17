import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  Eye,
  FolderPlus,
  Hand,
  Laptop,
  Layers,
  Lock,
  LockOpen,
  Mic,
  Monitor,
  MousePointerClick,
  Play,
  Power,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Unlock,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ASSIGNED_TEAM_GROUPS,
  VALID_ASSIGNED_APP_IDS,
  getAssignedAppMeta,
} from '../../data/assignedAppsData';
import {
  INITIAL_ARCHIVE_RECORDS,
  INITIAL_CAMERAS,
  INITIAL_DIARY_ENTRIES,
  INITIAL_EMAILS,
  INITIAL_FILES,
  INITIAL_SYSTEM_LOGS,
  MANSION_APPS,
} from '../../data/mansionData';
import { MirrorProvider } from '../../state/MirrorContext';
import type {
  AdminAccountSummary,
  AnyMansionAppId,
  AppCollection,
  AppId,
  AppLaunchContext,
  AssignedAppId,
  DeviceControlLock,
  MansionEmail,
  MansionMirrorPayload,
  MirrorWindowEntry,
  NetworkDevice,
  NetworkEmail,
  NetworkInfo,
  NetworkNotification,
  RemoteCommandAction,
  SnapMode,
  TargetScope,
  WindowState,
} from '../../types/mansion';
import { MansionDesktopSurface } from '../os/MansionDesktopSurface';

interface ChromebookControlWindowProps {
  device: NetworkDevice;
  allDevices: NetworkDevice[];
  allMansionDevices: NetworkDevice[];
  allOnlineAdmins: NetworkDevice[];
  groups: string[];
  selfAdmin: AdminAccountSummary | null;
  adminDeviceId: string;
  deviceLock?: DeviceControlLock;
  mirrorState: MansionMirrorPayload | null;
  networkInfo: NetworkInfo | null;
  networkMessages: NetworkEmail[];
  networkNotifications: NetworkNotification[];
  customCollections: AppCollection[];
  onToggleDeviceLock: (deviceId: string, locked: boolean) => Promise<unknown>;
  onToggleTakeover: (deviceId: string, active: boolean) => Promise<unknown>;
  onSendControlMirror: (deviceId: string, mirror: MansionMirrorPayload) => void;
  onSendControlPointer: (
    deviceId: string,
    xPct: number,
    yPct: number,
    clicking: boolean
  ) => void;
  onUpdateDevice: (
    deviceId: string,
    updates: { name?: string; group?: string }
  ) => Promise<unknown>;
  onAssignApps: (payload: {
    targetScope: TargetScope;
    mode: 'deploy' | 'replace' | 'remove' | 'toggle';
    appIds: AssignedAppId[];
    enabled?: boolean;
  }) => Promise<unknown>;
  onSaveCollection: (payload: {
    name: string;
    appIds: AssignedAppId[];
  }) => Promise<unknown>;
  onDeleteCollection: (id: string) => Promise<unknown>;
  onSendRemoteCommand: (
    targetScope: TargetScope,
    action: RemoteCommandAction
  ) => Promise<unknown>;
  onOpenMonitorForDevice: (deviceId: string) => void;
}

type WindowTab = 'screen' | 'apps' | 'remote' | 'comms';

export function ChromebookControlWindow({
  device,
  allDevices,
  allMansionDevices,
  allOnlineAdmins,
  groups,
  selfAdmin,
  adminDeviceId,
  deviceLock,
  mirrorState,
  networkInfo,
  networkMessages,
  networkNotifications,
  customCollections,
  onToggleDeviceLock,
  onToggleTakeover,
  onSendControlMirror,
  onSendControlPointer,
  onUpdateDevice,
  onAssignApps,
  onSaveCollection,
  onDeleteCollection,
  onSendRemoteCommand,
  onOpenMonitorForDevice,
}: ChromebookControlWindowProps) {
  const perms = selfAdmin?.permissions ?? {
    manageAdmins: true,
    manageDevices: true,
    assignApps: true,
    sendMessages: true,
    remoteControl: true,
    monitorMedia: true,
  };

  const [tab, setTab] = useState<WindowTab>('screen');
  const [nameInput, setNameInput] = useState(device.name);
  const [takeoverBusy, setTakeoverBusy] = useState(false);
  const [takeoverError, setTakeoverError] = useState('');

  // Live Scaled Mirror Stage
  const screenStageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 760,
    height: 440,
  });

  useEffect(() => {
    const el = screenStageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab]);

  // Selected apps for staged deployment
  const [selectedApps, setSelectedApps] = useState<AssignedAppId[]>(() =>
    (device.assignedApps ?? []).map((a) => a.appId)
  );
  const [multiTargetIds, setMultiTargetIds] = useState<string[]>([device.id]);
  const [showMultiPicker, setShowMultiPicker] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [deployMode, setDeployMode] = useState<'deploy' | 'replace'>('deploy');

  // Custom Collection Creator
  const [newCollectionName, setNewCollectionName] = useState('');
  const [collectionFeedback, setCollectionFeedback] = useState('');

  // Deployment Progress & Confirmation
  const [deployProgress, setDeployProgress] = useState<number | null>(null);
  const [deployStatus, setDeployStatus] = useState('');
  const [deployError, setDeployError] = useState('');

  // Remote & Voice state
  const [lockMsg, setLockMsg] = useState(
    'Session paused by Event Administrator'
  );
  const [spokenMsg, setSpokenMsg] = useState('');
  const [remoteFeedback, setRemoteFeedback] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const lockedByOther = Boolean(
    deviceLock &&
      selfAdmin &&
      deviceLock.adminAccountId !== selfAdmin.id &&
      selfAdmin.role !== 'Owner'
  );
  const lockedBySelf = Boolean(
    deviceLock && selfAdmin && deviceLock.adminAccountId === selfAdmin.id
  );

  // Active Takeover Session state
  const controlSession = device.controlSession ?? null;
  const isControllingThisDevice = Boolean(
    controlSession &&
      (controlSession.adminDeviceId === adminDeviceId ||
        (selfAdmin && controlSession.adminAccountId === selfAdmin.id))
  );
  const controlledByOtherAdmin = Boolean(
    controlSession && !isControllingThisDevice
  );

  // Keep a smooth draft mirror ref during Admin Takeover so dragging/typing has zero snap-back jitter
  const [draftMirror, setDraftMirror] = useState<MansionMirrorPayload | null>(
    mirrorState
  );
  const draftMirrorRef = useRef<MansionMirrorPayload | null>(mirrorState);
  const lastControlEmitAtRef = useRef<number>(0);
  const lastPointerEmitAtRef = useRef<number>(0);

  useEffect(() => {
    if (!mirrorState) return;
    if (
      isControllingThisDevice &&
      Date.now() - lastControlEmitAtRef.current < 900
    ) {
      return;
    }
    draftMirrorRef.current = mirrorState;
    setDraftMirror(mirrorState);
  }, [mirrorState, isControllingThisDevice]);

  const activeMirror = isControllingThisDevice
    ? draftMirror ?? mirrorState
    : mirrorState;

  const handleToggleTakeoverClick = async () => {
    setTakeoverError('');
    setTakeoverBusy(true);
    try {
      await onToggleTakeover(device.id, !isControllingThisDevice);
    } catch (err) {
      setTakeoverError(
        err instanceof Error ? err.message : 'Unable to switch takeover control.'
      );
    } finally {
      setTakeoverBusy(false);
    }
  };

  const commitMirrorMutation = useCallback(
    (mutate: (prev: MansionMirrorPayload) => MansionMirrorPayload) => {
      if (!isControllingThisDevice) return;
      const base = draftMirrorRef.current ?? mirrorState;
      if (!base) return;
      const next = mutate(base);
      const stamped: MansionMirrorPayload = { ...next, updatedAt: Date.now() };
      lastControlEmitAtRef.current = stamped.updatedAt;
      draftMirrorRef.current = stamped;
      setDraftMirror(stamped);
      onSendControlMirror(device.id, stamped);
    },
    [isControllingThisDevice, mirrorState, onSendControlMirror, device.id]
  );

  const handleControlAppUiChange = useCallback(
    (nextAppUi: Record<string, unknown>) => {
      commitMirrorMutation((prev) => ({
        ...prev,
        appUi: nextAppUi,
      }));
    },
    [commitMirrorMutation]
  );

  const handleRemotePointerMove = useCallback(
    (xPct: number, yPct: number, clicking: boolean) => {
      if (!isControllingThisDevice) return;
      const now = Date.now();
      if (!clicking && now - lastPointerEmitAtRef.current < 45) return;
      lastPointerEmitAtRef.current = now;
      onSendControlPointer(device.id, xPct, yPct, clicking);
    },
    [isControllingThisDevice, onSendControlPointer, device.id]
  );

  const mirrorEmails = useMemo<MansionEmail[]>(() => {
    const seen = new Set<string>();
    const liveConverted: MansionEmail[] = networkMessages.map((msg) => {
      seen.add(msg.id);
      const isSent =
        msg.fromRole === 'mansion' && msg.fromDeviceId === device.id;
      return {
        id: msg.id,
        folder: isSent ? 'sent' : 'inbox',
        sender: msg.sender,
        senderRole: msg.senderRole,
        senderAddress: msg.senderAddress,
        recipient: msg.recipientLabel,
        subject: msg.subject,
        timestamp: msg.timestamp,
        preview: msg.preview,
        body: msg.body,
        isRead:
          msg.fromRole === 'mansion' ||
          msg.readByDeviceIds.includes(device.id),
        isFlagged: false,
        isLiveAdminMessage: msg.fromRole === 'admin',
        targetLabel: msg.fromRole === 'admin' ? msg.recipientLabel : undefined,
      };
    });
    return [...liveConverted, ...INITIAL_EMAILS.filter((e) => !seen.has(e.id))];
  }, [networkMessages, device.id]);

  const mirrorEnabledAssignedApps = useMemo<AssignedAppId[]>(
    () =>
      (device.assignedApps ?? [])
        .filter((a) => a.enabled)
        .map((a) => a.appId),
    [device.assignedApps]
  );

  const mirrorNotifications = useMemo(
    () =>
      networkNotifications.filter(
        (n) => !n.acknowledgedByDeviceIds.includes(device.id)
      ),
    [networkNotifications, device.id]
  );

  // Track other admins currently focused on this same Chromebook
  const otherAdminsHere = allOnlineAdmins.filter(
    (adm) =>
      adm.adminAccountId !== selfAdmin?.id &&
      adm.managingDeviceId === device.id
  );

  const assignedList = device.assignedApps ?? [];
  const openAssigned = device.runtime?.openAssignedApps ?? [];
  const activeAssigned = device.runtime?.activeAssignedApp ?? null;
  const activeClassic = device.runtime?.activeApp
    ? MANSION_APPS.find((a) => a.id === device.runtime?.activeApp)?.shortTitle
    : null;

  const currentActivityLabel = activeAssigned
    ? getAssignedAppMeta(activeAssigned).title
    : activeClassic
    ? activeClassic
    : device.runtime?.isLocked
    ? 'Screen Locked'
    : device.online
    ? 'Desktop Idle'
    : 'Offline';

  const effectiveTargetIds = useMemo(() => {
    const set = new Set(multiTargetIds);
    set.add(device.id);
    return Array.from(set).filter((id) =>
      allMansionDevices.some((d) => d.id === id)
    );
  }, [multiTargetIds, device.id, allMansionDevices]);

  const targetScopeForDeploy: TargetScope =
    effectiveTargetIds.length > 1
      ? { type: 'devices', deviceIds: effectiveTargetIds }
      : { type: 'device', deviceId: device.id };

  const toggleAppSelection = (appId: AssignedAppId) => {
    setSelectedApps((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  };

  const applyTeamCollection = (teamAppIds: AssignedAppId[], replaceAll = false) => {
    if (replaceAll) {
      setSelectedApps(teamAppIds);
    } else {
      setSelectedApps((prev) => Array.from(new Set([...prev, ...teamAppIds])));
    }
    setShowPreview(true);
  };

  const runDeploy = async (
    mode: 'deploy' | 'replace' | 'remove',
    appIds: AssignedAppId[]
  ) => {
    setDeployError('');
    setDeployStatus('');
    setDeployProgress(15);
    try {
      window.setTimeout(
        () => setDeployProgress((p) => (p !== null && p < 70 ? 70 : p)),
        120
      );
      await onAssignApps({
        targetScope: targetScopeForDeploy,
        mode,
        appIds,
      });
      setDeployProgress(100);
      const countText =
        effectiveTargetIds.length > 1
          ? `${effectiveTargetIds.length} Chromebooks`
          : device.name;
      setDeployStatus(
        mode === 'remove'
          ? `Removed ${appIds.length} app(s) from ${countText} at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
          : `Deployed ${appIds.length} app(s) to ${countText} and synced live.`
      );
      window.setTimeout(() => setDeployProgress(null), 1600);
    } catch (err) {
      setDeployProgress(null);
      setDeployError(
        err instanceof Error ? err.message : 'App deployment failed.'
      );
    }
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCollectionFeedback('');
    setDeployError('');
    if (!newCollectionName.trim() || selectedApps.length === 0) return;
    try {
      await onSaveCollection({
        name: newCollectionName.trim(),
        appIds: selectedApps,
      });
      setCollectionFeedback(`Saved collection "${newCollectionName.trim()}".`);
      setNewCollectionName('');
    } catch (err) {
      setDeployError(
        err instanceof Error ? err.message : 'Failed to save collection.'
      );
    }
  };

  return (
    <div className="h-full flex flex-col text-xs">
      {/* Device Status & Multi-Admin Conflict Banner */}
      <div className="shrink-0 px-4 py-3 border-b border-white/10 bg-zinc-900/75 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-950 border border-white/10 flex items-center justify-center shrink-0">
              <Laptop
                className={`w-4 h-4 ${
                  device.online ? 'text-emerald-400' : 'text-zinc-500'
                }`}
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-zinc-100 truncate">
                  {device.name}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    device.online ? 'text-emerald-400' : 'text-zinc-500'
                  }`}
                >
                  {device.online ? '● Online' : '○ Offline'}
                </span>
                {isControllingThisDevice ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-semibold text-amber-200">
                    <ShieldCheck className="w-3 h-3" />
                    Remote Control Active
                  </span>
                ) : controlledByOtherAdmin ? (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 border border-white/10 text-[10px] text-amber-300">
                    Controlled by {controlSession?.adminName}
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 text-[10px] text-zinc-400">
                    View Only
                  </span>
                )}
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                Team: <span className="text-zinc-200">{device.group}</span> ·
                Activity:{' '}
                <span className="text-amber-300">{currentActivityLabel}</span> ·{' '}
                {assignedList.filter((a) => a.enabled).length} apps active
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Exclusive Remote Screen Takeover Toggle */}
            <button
              type="button"
              disabled={
                takeoverBusy ||
                !perms.remoteControl ||
                !device.online ||
                controlledByOtherAdmin
              }
              onClick={handleToggleTakeoverClick}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors disabled:opacity-45 ${
                isControllingThisDevice
                  ? 'bg-amber-500 hover:bg-amber-400 border-amber-300 text-zinc-950'
                  : 'bg-[#0A84FF] hover:bg-[#1a8dff] border-sky-400/50 text-white'
              }`}
            >
              {isControllingThisDevice ? (
                <>
                  <Hand className="w-3.5 h-3.5" />
                  <span>Release Control</span>
                </>
              ) : (
                <>
                  <MousePointerClick className="w-3.5 h-3.5" />
                  <span>Take Control (Lock Device)</span>
                </>
              )}
            </button>

            {/* Conflict Guard Lock */}
            {deviceLock ? (
              <button
                type="button"
                disabled={lockedByOther}
                onClick={() => onToggleDeviceLock(device.id, false)}
                title={
                  lockedByOther
                    ? `Locked by ${deviceLock.adminName}`
                    : 'Click to release editing lock'
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                  lockedBySelf
                    ? 'bg-[#0A84FF]/20 border-[#0A84FF]/60 text-sky-200'
                    : 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                }`}
              >
                <Lock className="w-3 h-3" />
                <span>
                  {lockedBySelf
                    ? 'Locked by You (Release)'
                    : `Locked: ${deviceLock.adminName}`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!perms.manageDevices && !perms.assignApps}
                onClick={() => onToggleDeviceLock(device.id, true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-white/10 text-[11px] text-zinc-300 disabled:opacity-45"
              >
                <Unlock className="w-3 h-3 text-zinc-400" />
                <span>Claim Edit Lock</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Name / Team Editor & Co-Admin Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              disabled={!perms.manageDevices || lockedByOther}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-40 px-2.5 py-1 rounded bg-zinc-950 border border-white/10 text-xs text-zinc-100 disabled:opacity-50"
            />
            {nameInput.trim() && nameInput.trim() !== device.name && (
              <button
                type="button"
                disabled={!perms.manageDevices || lockedByOther}
                onClick={() =>
                  void onUpdateDevice(device.id, { name: nameInput.trim() })
                }
                className="px-2.5 py-1 rounded bg-[#0A84FF] text-white text-[11px] font-medium"
              >
                Rename
              </button>
            )}
            <select
              disabled={!perms.manageDevices || lockedByOther}
              value={device.group}
              onChange={(e) =>
                void onUpdateDevice(device.id, { group: e.target.value })
              }
              className="px-2.5 py-1 rounded bg-zinc-950 border border-white/10 text-xs text-zinc-100 disabled:opacity-50"
            >
              {groups.map((g) => (
                <option key={g} value={g}>
                  Team: {g}
                </option>
              ))}
            </select>
          </div>

          {otherAdminsHere.length > 0 && (
            <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-300">
              <Users className="w-3.5 h-3.5" />
              <span>
                Also viewing:{' '}
                {otherAdminsHere.map((a) => a.name).join(', ')}
              </span>
            </div>
          )}
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => setTab('screen')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'screen'
                ? 'bg-[#0A84FF] text-white'
                : 'text-zinc-300 hover:bg-white/5'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Live Screen &amp; Control</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('apps')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'apps'
                ? 'bg-[#0A84FF] text-white'
                : 'text-zinc-300 hover:bg-white/5'
            }`}
          >
            App Assignment ({assignedList.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('remote')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'remote'
                ? 'bg-[#0A84FF] text-white'
                : 'text-zinc-300 hover:bg-white/5'
            }`}
          >
            Quick Actions
          </button>
          <button
            type="button"
            onClick={() => setTab('comms')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'comms'
                ? 'bg-[#0A84FF] text-white'
                : 'text-zinc-300 hover:bg-white/5'
            }`}
          >
            Camera, Mic &amp; Voice
          </button>
        </div>
        {takeoverError && (
          <p className="text-[11px] text-red-400 pt-0.5">{takeoverError}</p>
        )}
      </div>

      {/* Main Scrollable Body */}
      <div
        className={`flex-1 min-h-0 ${
          tab === 'screen'
            ? 'flex flex-col p-3 overflow-hidden'
            : 'overflow-y-auto p-4 space-y-4'
        }`}
      >
        {tab === 'screen' && (() => {
          const vpW = Math.max(360, activeMirror?.viewport?.width ?? 1280);
          const vpH = Math.max(320, activeMirror?.viewport?.height ?? 720);
          const fitScale = Math.max(
            0.18,
            Math.min(
              (stageSize.width - 12) / vpW,
              (stageSize.height - 12) / vpH,
              1
            )
          );
          const boxW = Math.round(vpW * fitScale);
          const boxH = Math.round(vpH * fitScale);

          const allocateMirrorZ = (m: MansionMirrorPayload) => {
            const maxZ = Math.max(
              30,
              ...m.os.windows.map((w) => w.zIndex),
              ...m.os.assignedWindows.map((w) => w.zIndex)
            );
            return maxZ + 1;
          };

          return (
            <div className="flex-1 min-h-0 flex flex-col gap-2.5">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-900/75 border border-white/10 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  {isControllingThisDevice ? (
                    <span className="text-amber-300 font-medium">
                      Interactive Control Enabled — Click, drag, type, or switch windows directly below. Local player input on {device.name} is locked.
                    </span>
                  ) : controlledByOtherAdmin ? (
                    <span className="text-amber-200">
                      Currently controlled by {controlSession?.adminName}. Live view remains open.
                    </span>
                  ) : (
                    <span className="text-zinc-300">
                      Viewing live screen ({vpW}×{vpH}). Click{' '}
                      <span className="text-sky-300 font-semibold">
                        Take Control (Lock Device)
                      </span>{' '}
                      to control {device.name} directly.
                    </span>
                  )}
                </div>
                {activeMirror && (
                  <span className="font-mono text-[10px] text-zinc-400 shrink-0 tabular-nums">
                    Updated {new Date(activeMirror.updatedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>

              <div
                ref={screenStageRef}
                className="flex-1 min-h-[260px] rounded-xl bg-black/75 border border-white/10 flex items-center justify-center overflow-hidden p-1.5"
              >
                {!activeMirror ? (
                  <div className="text-center p-6 max-w-sm space-y-2">
                    <Monitor className="w-8 h-8 text-zinc-500 mx-auto" />
                    <p className="text-xs font-semibold text-zinc-200">
                      {device.online
                        ? `Waiting for live screen frame from ${device.name}...`
                        : `${device.name} is currently offline`}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {device.online
                        ? 'As soon as the MansionOS terminal opens its desktop, its full screen appears here in real time.'
                        : 'Screen mirror resumes automatically as soon as this device reconnects.'}
                    </p>
                  </div>
                ) : (
                  <div
                    style={{ width: boxW, height: boxH }}
                    className={`relative overflow-hidden rounded-lg shadow-2xl border ${
                      isControllingThisDevice
                        ? 'border-amber-400/75 ring-2 ring-amber-400/30'
                        : 'border-white/15'
                    }`}
                  >
                    <div
                      style={{
                        width: vpW,
                        height: vpH,
                        transform: `scale(${fitScale})`,
                        transformOrigin: 'top left',
                      }}
                      className="relative"
                    >
                      <MirrorProvider
                        isRemoteMirror
                        readOnly={!isControllingThisDevice}
                        scaleFactor={fitScale}
                        viewportSize={activeMirror.viewport}
                        externalValues={activeMirror.appUi}
                        onValuesChange={handleControlAppUiChange}
                      >
                        <MansionDesktopSurface
                          isRemoteView
                          isControlling={isControllingThisDevice}
                          lockedByControlSession={controlSession}
                          remotePointer={null}
                          windows={activeMirror.os.windows}
                          assignedWindows={activeMirror.os.assignedWindows}
                          assignedApps={mirrorEnabledAssignedApps}
                          startMenuOpen={activeMirror.os.startMenuOpen}
                          actionCenterOpen={activeMirror.os.actionCenterOpen}
                          networkPanelOpen={activeMirror.os.networkPanelOpen}
                          isLocked={activeMirror.os.isLocked}
                          dimWallpaper={activeMirror.os.dimWallpaper}
                          soundEnabled={false}
                          wsConnected={device.online}
                          cameraActive={Boolean(device.runtime?.cameraActive)}
                          micActive={Boolean(device.runtime?.micActive)}
                          mediaAuthorized={Boolean(device.runtime?.mediaAuthorized)}
                          files={INITIAL_FILES}
                          decryptedFileIds={activeMirror.os.decryptedFileIds}
                          vaultUnlocked={activeMirror.os.vaultUnlocked}
                          emails={mirrorEmails}
                          unreadEmailCount={
                            mirrorEmails.filter((e) => e.folder === 'inbox' && !e.isRead)
                              .length
                          }
                          cameras={INITIAL_CAMERAS}
                          zones={activeMirror.os.zones}
                          alertCount={
                            activeMirror.os.zones.filter(
                              (z) => z.sensorStatus === 'Vibration Alert'
                            ).length +
                            mirrorNotifications.filter(
                              (n) =>
                                n.kind === 'security-alert' ||
                                n.severity === 'Critical'
                            ).length
                          }
                          archiveRecords={INITIAL_ARCHIVE_RECORDS}
                          bookmarkedRecords={activeMirror.os.bookmarkedRecords}
                          archiveNotes={activeMirror.os.archiveNotes}
                          diaryEntries={INITIAL_DIARY_ENTRIES}
                          unlockedDiaryIds={activeMirror.os.unlockedDiaryIds}
                          diaryNotes={activeMirror.os.diaryNotes}
                          logs={INITIAL_SYSTEM_LOGS}
                          recentItems={[]}
                          launchContext={activeMirror.os.launchContext}
                          liveNotifications={mirrorNotifications}
                          networkInfo={networkInfo}
                          selfDevice={device}
                          devices={allDevices}
                          onRemotePointerMove={handleRemotePointerMove}
                          onOpenApp={(appId: AppId, context?: Partial<AppLaunchContext>) => {
                            commitMirrorMutation((m) => {
                              const nextZ = allocateMirrorZ(m);
                              const windows = m.os.windows.map((w) =>
                                w.id === appId
                                  ? { ...w, isOpen: true, isMinimized: false, zIndex: nextZ }
                                  : w
                              );
                              return {
                                ...m,
                                os: {
                                  ...m.os,
                                  windows,
                                  startMenuOpen: false,
                                  actionCenterOpen: false,
                                  networkPanelOpen: false,
                                  launchContext: context
                                    ? { ...m.os.launchContext, ...context }
                                    : m.os.launchContext,
                                },
                              };
                            });
                          }}
                          onOpenAssignedApp={(appId: AssignedAppId) => {
                            commitMirrorMutation((m) => {
                              const nextZ = allocateMirrorZ(m);
                              const exists = m.os.assignedWindows.some(
                                (w) => w.id === appId
                              );
                              let nextAssigned = m.os.assignedWindows;
                              if (exists) {
                                nextAssigned = nextAssigned.map((w) =>
                                  w.id === appId
                                    ? { ...w, isOpen: true, isMinimized: false, zIndex: nextZ }
                                    : w
                                );
                              } else {
                                const meta = getAssignedAppMeta(appId);
                                const added: MirrorWindowEntry = {
                                  id: appId,
                                  title: meta.title,
                                  isOpen: true,
                                  isMinimized: false,
                                  snapMode: vpW < 768 ? 'maximized' : 'none',
                                  zIndex: nextZ,
                                  x: 140,
                                  y: 36,
                                  width: Math.min(meta.defaultSize.width, vpW - 24),
                                  height: Math.min(meta.defaultSize.height, vpH - 68),
                                };
                                nextAssigned = [...nextAssigned, added];
                              }
                              return {
                                ...m,
                                os: {
                                  ...m.os,
                                  assignedWindows: nextAssigned,
                                  startMenuOpen: false,
                                },
                              };
                            });
                          }}
                          onFocusWindow={(id: AnyMansionAppId) => {
                            commitMirrorMutation((m) => {
                              const nextZ = allocateMirrorZ(m);
                              return {
                                ...m,
                                os: {
                                  ...m.os,
                                  windows: m.os.windows.map((w) =>
                                    w.id === id
                                      ? { ...w, isMinimized: false, zIndex: nextZ }
                                      : w
                                  ),
                                  assignedWindows: m.os.assignedWindows.map((w) =>
                                    w.id === id
                                      ? { ...w, isMinimized: false, zIndex: nextZ }
                                      : w
                                  ),
                                },
                              };
                            });
                          }}
                          onCloseWindow={(id: AnyMansionAppId) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                windows: m.os.windows.map((w) =>
                                  w.id === id
                                    ? { ...w, isOpen: false, isMinimized: false }
                                    : w
                                ),
                                assignedWindows: m.os.assignedWindows.map((w) =>
                                  w.id === id
                                    ? { ...w, isOpen: false, isMinimized: false }
                                    : w
                                ),
                              },
                            }));
                          }}
                          onMinimizeWindow={(id: AnyMansionAppId) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                windows: m.os.windows.map((w) =>
                                  w.id === id ? { ...w, isMinimized: true } : w
                                ),
                                assignedWindows: m.os.assignedWindows.map((w) =>
                                  w.id === id ? { ...w, isMinimized: true } : w
                                ),
                              },
                            }));
                          }}
                          onSnapWindow={(id: AnyMansionAppId, snapMode: SnapMode) => {
                            commitMirrorMutation((m) => {
                              const nextZ = allocateMirrorZ(m);
                              const mapWin = <T extends WindowState | MirrorWindowEntry>(w: T): T =>
                                w.id === id
                                  ? {
                                      ...w,
                                      snapMode: w.snapMode === snapMode ? 'none' : snapMode,
                                      isMinimized: false,
                                      zIndex: nextZ,
                                    }
                                  : w;
                              return {
                                ...m,
                                os: {
                                  ...m.os,
                                  windows: m.os.windows.map(mapWin),
                                  assignedWindows: m.os.assignedWindows.map(mapWin),
                                },
                              };
                            });
                          }}
                          onMoveWindow={(id: AnyMansionAppId, x: number, y: number) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                windows: m.os.windows.map((w) =>
                                  w.id === id ? { ...w, x, y, snapMode: 'none' } : w
                                ),
                                assignedWindows: m.os.assignedWindows.map((w) =>
                                  w.id === id ? { ...w, x, y, snapMode: 'none' } : w
                                ),
                              },
                            }));
                          }}
                          onResizeWindow={(
                            id: AnyMansionAppId,
                            width: number,
                            height: number
                          ) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                windows: m.os.windows.map((w) =>
                                  w.id === id ? { ...w, width, height, snapMode: 'none' } : w
                                ),
                                assignedWindows: m.os.assignedWindows.map((w) =>
                                  w.id === id ? { ...w, width, height, snapMode: 'none' } : w
                                ),
                              },
                            }));
                          }}
                          onToggleCoreTaskbarWindow={(appId: AppId) => {
                            commitMirrorMutation((m) => {
                              const nextZ = allocateMirrorZ(m);
                              const openList = [
                                ...m.os.windows,
                                ...m.os.assignedWindows,
                              ].filter((w) => w.isOpen && !w.isMinimized);
                              const topId =
                                openList.sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null;
                              const target = m.os.windows.find((w) => w.id === appId);
                              const windows = m.os.windows.map((w) => {
                                if (w.id !== appId) return w;
                                if (!target || !target.isOpen) {
                                  return { ...w, isOpen: true, isMinimized: false, zIndex: nextZ };
                                }
                                if (!target.isMinimized && topId === appId) {
                                  return { ...w, isMinimized: true };
                                }
                                return { ...w, isMinimized: false, zIndex: nextZ };
                              });
                              return {
                                ...m,
                                os: { ...m.os, windows, startMenuOpen: false },
                              };
                            });
                          }}
                          onToggleAssignedTaskbarWindow={(appId: AssignedAppId) => {
                            commitMirrorMutation((m) => {
                              const nextZ = allocateMirrorZ(m);
                              const openList = [
                                ...m.os.windows,
                                ...m.os.assignedWindows,
                              ].filter((w) => w.isOpen && !w.isMinimized);
                              const topId =
                                openList.sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null;
                              const target = m.os.assignedWindows.find((w) => w.id === appId);
                              const assignedWindows = m.os.assignedWindows.map((w) => {
                                if (w.id !== appId) return w;
                                if (!target || !target.isOpen) {
                                  return { ...w, isOpen: true, isMinimized: false, zIndex: nextZ };
                                }
                                if (!target.isMinimized && topId === appId) {
                                  return { ...w, isMinimized: true };
                                }
                                return { ...w, isMinimized: false, zIndex: nextZ };
                              });
                              return {
                                ...m,
                                os: { ...m.os, assignedWindows, startMenuOpen: false },
                              };
                            });
                          }}
                          onShowDesktop={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                windows: m.os.windows.map((w) =>
                                  w.isOpen ? { ...w, isMinimized: true } : w
                                ),
                                assignedWindows: m.os.assignedWindows.map((w) =>
                                  w.isOpen ? { ...w, isMinimized: true } : w
                                ),
                                startMenuOpen: false,
                                actionCenterOpen: false,
                                networkPanelOpen: false,
                              },
                            }));
                          }}
                          onToggleStartMenu={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                startMenuOpen: !m.os.startMenuOpen,
                                actionCenterOpen: false,
                                networkPanelOpen: false,
                              },
                            }));
                          }}
                          onCloseStartMenu={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: { ...m.os, startMenuOpen: false },
                            }));
                          }}
                          onOpenSearch={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                startMenuOpen: true,
                                actionCenterOpen: false,
                                networkPanelOpen: false,
                              },
                            }));
                          }}
                          onToggleActionCenter={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                actionCenterOpen: !m.os.actionCenterOpen,
                                startMenuOpen: false,
                                networkPanelOpen: false,
                              },
                            }));
                          }}
                          onCloseActionCenter={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: { ...m.os, actionCenterOpen: false },
                            }));
                          }}
                          onToggleNetworkPanel={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                networkPanelOpen: !m.os.networkPanelOpen,
                                startMenuOpen: false,
                                actionCenterOpen: false,
                              },
                            }));
                          }}
                          onCloseNetworkPanel={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: { ...m.os, networkPanelOpen: false },
                            }));
                          }}
                          onToggleSound={() => {}}
                          onToggleDimWallpaper={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: { ...m.os, dimWallpaper: !m.os.dimWallpaper },
                            }));
                          }}
                          onSetLocked={(locked: boolean) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                isLocked: locked,
                                startMenuOpen: false,
                                actionCenterOpen: false,
                              },
                            }));
                          }}
                          onLogout={() => {}}
                          onResetSession={() => {
                            void onSendRemoteCommand(
                              { type: 'device', deviceId: device.id },
                              { type: 'reset-session' }
                            );
                          }}
                          onDecryptFile={(fileId: string, passcode: string) => {
                            const f = INITIAL_FILES.find((item) => item.id === fileId);
                            if (!f || !f.passcode) return false;
                            if (passcode.trim().toLowerCase() !== f.passcode.toLowerCase()) {
                              return false;
                            }
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                decryptedFileIds: m.os.decryptedFileIds.includes(fileId)
                                  ? m.os.decryptedFileIds
                                  : [...m.os.decryptedFileIds, fileId],
                                vaultUnlocked:
                                  m.os.vaultUnlocked || fileId === 'file-vault-cipher',
                              },
                            }));
                            return true;
                          }}
                          onMarkEmailRead={() => {}}
                          onToggleEmailFlag={() => {}}
                          onMoveEmailFolder={() => {}}
                          onSendEmail={() => 'admin-remote-preview'}
                          onToggleZoneLock={(zoneId: string, code?: string) => {
                            const currentZones = activeMirror.os.zones;
                            const z = currentZones.find((item) => item.id === zoneId);
                            if (!z) return { ok: false, error: 'Zone not found.' };
                            if (
                              z.isLocked &&
                              z.requiresCode &&
                              (!code ||
                                code.trim().toUpperCase() !== z.requiresCode.toUpperCase())
                            ) {
                              return {
                                ok: false,
                                error: 'Override code invalid.',
                              };
                            }
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                zones: m.os.zones.map((item) =>
                                  item.id === zoneId
                                    ? {
                                        ...item,
                                        isLocked: !item.isLocked,
                                        lastChanged: 'Admin Remote',
                                      }
                                    : item
                                ),
                                vaultUnlocked:
                                  m.os.vaultUnlocked ||
                                  (zoneId === 'zone-vault' && z.isLocked),
                              },
                            }));
                            return { ok: true };
                          }}
                          onAcknowledgeConservatory={() => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                zones: m.os.zones.map((item) =>
                                  item.id === 'zone-conservatory'
                                    ? { ...item, sensorStatus: 'Clear' }
                                    : item
                                ),
                              },
                            }));
                          }}
                          onCaptureSnapshot={() => {}}
                          onToggleBookmarkRecord={(id: string) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                bookmarkedRecords: m.os.bookmarkedRecords.includes(id)
                                  ? m.os.bookmarkedRecords.filter((r) => r !== id)
                                  : [...m.os.bookmarkedRecords, id],
                              },
                            }));
                          }}
                          onSaveArchiveNote={(id: string, note: string) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                archiveNotes: { ...m.os.archiveNotes, [id]: note },
                              },
                            }));
                          }}
                          onUnlockDiaryEntry={(id: string, code: string) => {
                            const entry = INITIAL_DIARY_ENTRIES.find((d) => d.id === id);
                            if (
                              !entry?.unlockCode ||
                              code.trim().toLowerCase() !== entry.unlockCode.toLowerCase()
                            ) {
                              return false;
                            }
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                unlockedDiaryIds: m.os.unlockedDiaryIds.includes(id)
                                  ? m.os.unlockedDiaryIds
                                  : [...m.os.unlockedDiaryIds, id],
                              },
                            }));
                            return true;
                          }}
                          onSaveDiaryNote={(id: string, note: string) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                diaryNotes: { ...m.os.diaryNotes, [id]: note },
                              },
                            }));
                          }}
                          onPushRecent={() => {}}
                          onAssignedProgress={(appId: AssignedAppId, statusLabel: string) => {
                            commitMirrorMutation((m) => ({
                              ...m,
                              os: {
                                ...m.os,
                                activityProgress: {
                                  ...m.os.activityProgress,
                                  [appId]: statusLabel,
                                },
                              },
                            }));
                          }}
                        />
                      </MirrorProvider>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {tab === 'apps' && (
          <>
            {!perms.assignApps && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 px-3.5 py-2.5 text-amber-200">
                Read-only view: Your Assistant role does not currently have &ldquo;Assign &amp; Toggle Apps&rdquo; permission.
              </div>
            )}

            {/* Quick Collections & Select All / Remove All */}
            <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-zinc-100 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <span>Team &amp; Custom Collections</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!perms.assignApps}
                    onClick={() => setSelectedApps(VALID_ASSIGNED_APP_IDS)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-100 disabled:opacity-45"
                  >
                    <CheckSquare className="w-3 h-3 text-emerald-400" />
                    <span>Select All (8)</span>
                  </button>
                  <button
                    type="button"
                    disabled={!perms.assignApps}
                    onClick={() => setSelectedApps([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300 disabled:opacity-45"
                  >
                    <Square className="w-3 h-3" />
                    <span>Clear Selection</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      !perms.assignApps ||
                      lockedByOther ||
                      assignedList.length === 0
                    }
                    onClick={() =>
                      void runDeploy(
                        'remove',
                        assignedList.map((a) => a.appId)
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-950/70 hover:bg-red-900/70 border border-red-500/35 text-[11px] text-red-200 disabled:opacity-40"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove All Installed</span>
                  </button>
                </div>
              </div>

              {/* Built-in Team Collection Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {ASSIGNED_TEAM_GROUPS.map((grp) => (
                  <button
                    key={grp.team}
                    type="button"
                    disabled={!perms.assignApps}
                    onClick={() => applyTeamCollection(grp.appIds, false)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-white/10 text-[11px] text-zinc-200 disabled:opacity-45"
                  >
                    + {grp.team} ({grp.appIds.length})
                  </button>
                ))}
              </div>

              {/* Saved Custom Collections */}
              {customCollections.length > 0 && (
                <div className="pt-2 border-t border-white/5 space-y-1.5">
                  <div className="text-[11px] text-zinc-400">
                    Saved Custom Collections:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {customCollections.map((col) => (
                      <div
                        key={col.id}
                        className="inline-flex items-center rounded-lg bg-zinc-950 border border-white/10 overflow-hidden"
                      >
                        <button
                          type="button"
                          disabled={!perms.assignApps}
                          onClick={() => applyTeamCollection(col.appIds, true)}
                          className="px-2.5 py-1 text-[11px] text-amber-200 hover:bg-white/5"
                          title={`Load ${col.appIds.length} apps from ${col.name}`}
                        >
                          {col.name} ({col.appIds.length})
                        </button>
                        {perms.assignApps && (
                          <button
                            type="button"
                            onClick={() => void onDeleteCollection(col.id)}
                            title="Delete collection"
                            className="px-1.5 py-1 text-zinc-500 hover:text-red-400 border-l border-white/10"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Save Selection as Custom Collection */}
              {perms.assignApps && (
                <form
                  onSubmit={handleSaveCollection}
                  className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5"
                >
                  <input
                    type="text"
                    value={newCollectionName}
                    onChange={(e) => setNewCollectionName(e.target.value)}
                    placeholder="Save selected apps as custom collection..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={
                      selectedApps.length === 0 ||
                      newCollectionName.trim().length < 2
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-45 text-xs font-medium text-zinc-100"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                    <span>Save Collection ({selectedApps.length})</span>
                  </button>
                  {collectionFeedback && (
                    <span className="text-[11px] text-emerald-400">
                      {collectionFeedback}
                    </span>
                  )}
                </form>
              )}
            </section>

            {/* Individual Application Selection Checkboxes Grouped by Team */}
            <section className="space-y-3">
              {ASSIGNED_TEAM_GROUPS.map((grp) => (
                <div
                  key={grp.team}
                  className="rounded-xl border border-white/10 bg-zinc-900/40 overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-zinc-950/60 border-b border-white/10 flex items-center justify-between">
                    <span className="font-semibold text-zinc-200">
                      {grp.team}
                    </span>
                    <button
                      type="button"
                      disabled={!perms.assignApps}
                      onClick={() => applyTeamCollection(grp.appIds, false)}
                      className="text-[11px] text-sky-400 hover:text-sky-300 disabled:opacity-40"
                    >
                      Select Team Bundle
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-white/5">
                    {grp.appIds.map((appId) => {
                      const meta = getAssignedAppMeta(appId);
                      const checked = selectedApps.includes(appId);
                      const installedEntry = assignedList.find(
                        (a) => a.appId === appId
                      );
                      const isActiveOnScreen = activeAssigned === appId;
                      return (
                        <label
                          key={appId}
                          className={`flex items-start gap-2.5 p-3 cursor-pointer transition-colors ${
                            checked ? 'bg-[#0A84FF]/10' : 'bg-[#17181d]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!perms.assignApps}
                            checked={checked}
                            onChange={() => toggleAppSelection(appId)}
                            className="mt-0.5 accent-[#0A84FF]"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-zinc-100">
                                {meta.title}
                              </span>
                              {isActiveOnScreen ? (
                                <span className="text-[10px] font-mono text-emerald-400">
                                  Active Now
                                </span>
                              ) : installedEntry ? (
                                <span
                                  className={`text-[10px] font-mono ${
                                    installedEntry.enabled
                                      ? 'text-sky-300'
                                      : 'text-zinc-500'
                                  }`}
                                >
                                  {installedEntry.enabled
                                    ? 'Installed'
                                    : 'Disabled'}
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                              {meta.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>

            {/* Target Multi-Device Picker + Preview + Deploy Bar */}
            {perms.assignApps && (
              <section className="rounded-xl border border-[#0A84FF]/35 bg-zinc-900/75 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMultiPicker((v) => !v)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/10 text-[11px] text-zinc-200 hover:border-white/25"
                    >
                      Target: {effectiveTargetIds.length}{' '}
                      {effectiveTargetIds.length === 1
                        ? 'Chromebook'
                        : 'Chromebooks'}{' '}
                      {showMultiPicker ? '▴' : '▾'}
                    </button>

                    <select
                      value={deployMode}
                      onChange={(e) =>
                        setDeployMode(e.target.value as 'deploy' | 'replace')
                      }
                      className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/10 text-[11px] text-zinc-200"
                    >
                      <option value="deploy">
                        Add / Enable Selected Apps
                      </option>
                      <option value="replace">
                        Replace Installed With Selected
                      </option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPreview((p) => !p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{showPreview ? 'Hide Preview' : 'Preview'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        lockedByOther ||
                        (deployMode === 'deploy' && selectedApps.length === 0)
                      }
                      onClick={() => void runDeploy(deployMode, selectedApps)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] disabled:opacity-45 text-white text-xs font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Deploy ({selectedApps.length})</span>
                    </button>
                  </div>
                </div>

                {showMultiPicker && (
                  <div className="p-2.5 rounded-lg bg-zinc-950/90 border border-white/10 flex flex-wrap gap-2">
                    {allMansionDevices.map((d) => {
                      const isCurrent = d.id === device.id;
                      const isChecked =
                        isCurrent || multiTargetIds.includes(d.id);
                      return (
                        <label
                          key={d.id}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-900 border border-white/10 text-[11px] text-zinc-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isCurrent}
                            onChange={(e) => {
                              setMultiTargetIds((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, d.id]))
                                  : prev.filter((id) => id !== d.id)
                              );
                            }}
                            className="accent-[#0A84FF]"
                          />
                          <span>
                            {d.name} ({d.group})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {showPreview && (
                  <div className="p-3 rounded-lg bg-zinc-950 border border-white/10 space-y-1.5 text-[11px]">
                    <div className="font-semibold text-zinc-200">
                      Pre-Deployment Preview ({selectedApps.length} apps →{' '}
                      {effectiveTargetIds.length} device
                      {effectiveTargetIds.length === 1 ? '' : 's'})
                    </div>
                    <div className="text-zinc-400">
                      Apps:{' '}
                      {selectedApps.length === 0
                        ? 'None selected (will clear apps if Replace mode)'
                        : selectedApps
                            .map((id) => getAssignedAppMeta(id).title)
                            .join(', ')}
                    </div>
                  </div>
                )}

                {deployProgress !== null && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-sky-300">
                      <span>Deploying to MansionOS Chromebooks...</span>
                      <span className="tabular-nums">{deployProgress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-950 overflow-hidden">
                      <div
                        className="h-full bg-[#0A84FF] transition-all duration-150"
                        style={{ width: `${deployProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {deployStatus && (
                  <p className="text-xs text-emerald-400">{deployStatus}</p>
                )}
                {deployError && (
                  <p className="text-xs text-red-400">{deployError}</p>
                )}
              </section>
            )}

            {/* Installed & Active Applications Tracker for this Chromebook */}
            <section className="rounded-xl border border-white/10 bg-zinc-900/45 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="font-semibold text-zinc-200">
                  Installed on {device.name} ({assignedList.length})
                </span>
                <span className="text-[11px] text-zinc-400">
                  Synced live to Chromebook
                </span>
              </div>
              {assignedList.length === 0 ? (
                <div className="p-5 text-center text-zinc-500">
                  No team applications assigned yet. Select apps above and click Deploy.
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {assignedList.map((entry) => {
                    const meta = getAssignedAppMeta(entry.appId);
                    const isOpen = openAssigned.includes(entry.appId);
                    const isFocused = activeAssigned === entry.appId;
                    const progressText =
                      device.runtime?.activityProgress?.[entry.appId];
                    return (
                      <div
                        key={entry.appId}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-100">
                              {meta.title}
                            </span>
                            <span className="text-[10px] text-zinc-400">
                              · {meta.team}
                            </span>
                            {isFocused ? (
                              <span className="text-[10px] font-mono text-emerald-400">
                                · Active Window
                              </span>
                            ) : isOpen ? (
                              <span className="text-[10px] font-mono text-sky-300">
                                · Open
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Assigned by {entry.assignedBy}
                            {progressText ? ` · Progress: ${progressText}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {perms.remoteControl && entry.enabled && device.online && (
                            <button
                              type="button"
                              onClick={() =>
                                void onSendRemoteCommand(
                                  { type: 'device', deviceId: device.id },
                                  {
                                    type: 'open-assigned-app',
                                    appId: entry.appId,
                                  }
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-100"
                              title="Open this app on the Chromebook now"
                            >
                              <Play className="w-3 h-3 text-emerald-400" />
                              <span>Launch</span>
                            </button>
                          )}

                          {perms.assignApps && (
                            <>
                              <button
                                type="button"
                                disabled={lockedByOther}
                                onClick={() =>
                                  void onAssignApps({
                                    targetScope: {
                                      type: 'device',
                                      deviceId: device.id,
                                    },
                                    mode: 'toggle',
                                    appIds: [entry.appId],
                                    enabled: !entry.enabled,
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium ${
                                  entry.enabled
                                    ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-200'
                                    : 'bg-zinc-800 text-zinc-400'
                                }`}
                              >
                                <Power className="w-3 h-3" />
                                <span>
                                  {entry.enabled ? 'Enabled' : 'Disabled'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={lockedByOther}
                                onClick={() =>
                                  void runDeploy('remove', [entry.appId])
                                }
                                className="p-1.5 rounded bg-zinc-950 border border-white/10 text-zinc-400 hover:text-red-400"
                                title="Remove app from device"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'remote' && (
          <div className="space-y-4">
            <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3">
              <h3 className="font-semibold text-zinc-100">
                Open MansionOS Applications on {device.name}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {MANSION_APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    disabled={!perms.remoteControl}
                    onClick={async () => {
                      await onSendRemoteCommand(
                        { type: 'device', deviceId: device.id },
                        { type: 'open-app', appId: app.id }
                      );
                      setRemoteFeedback(`Opened ${app.title} on ${device.name}.`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-white/10 text-[11px] text-zinc-200 text-left truncate disabled:opacity-40"
                  >
                    Open {app.shortTitle}
                  </button>
                ))}
              </div>

              {assignedList.filter((a) => a.enabled).length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="text-[11px] text-zinc-400">
                    Assigned Team Applications:
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {assignedList
                      .filter((a) => a.enabled)
                      .map((entry) => {
                        const meta = getAssignedAppMeta(entry.appId);
                        return (
                          <button
                            key={entry.appId}
                            type="button"
                            disabled={!perms.remoteControl}
                            onClick={async () => {
                              await onSendRemoteCommand(
                                { type: 'device', deviceId: device.id },
                                {
                                  type: 'open-assigned-app',
                                  appId: entry.appId,
                                }
                              );
                              setRemoteFeedback(
                                `Launched ${meta.title} on ${device.name}.`
                              );
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 border border-[#0A84FF]/35 text-[11px] text-sky-200 text-left truncate disabled:opacity-40"
                          >
                            Launch {meta.shortTitle}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  disabled={!perms.remoteControl}
                  onClick={() =>
                    void onSendRemoteCommand(
                      { type: 'device', deviceId: device.id },
                      { type: 'minimize-all' }
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-100 disabled:opacity-40"
                >
                  <Monitor className="w-3 h-3" />
                  <span>Minimize All</span>
                </button>
                <button
                  type="button"
                  disabled={!perms.remoteControl}
                  onClick={() =>
                    void onSendRemoteCommand(
                      { type: 'device', deviceId: device.id },
                      { type: 'unlock-vault' }
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-amber-300 disabled:opacity-40"
                >
                  <Unlock className="w-3 h-3" />
                  <span>Unlock Vault</span>
                </button>
                <button
                  type="button"
                  disabled={!perms.remoteControl}
                  onClick={() =>
                    void onSendRemoteCommand(
                      { type: 'device', deviceId: device.id },
                      { type: 'set-sound', enabled: false }
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 text-[11px] text-zinc-300 disabled:opacity-40"
                >
                  <VolumeX className="w-3 h-3" />
                  <span>Mute</span>
                </button>
                <button
                  type="button"
                  disabled={!perms.remoteControl}
                  onClick={() =>
                    void onSendRemoteCommand(
                      { type: 'device', deviceId: device.id },
                      { type: 'set-sound', enabled: true }
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 text-[11px] text-zinc-300 disabled:opacity-40"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Unmute</span>
                </button>
              </div>
            </section>

            <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3">
              <h3 className="font-semibold text-zinc-100">
                Screen Lock &amp; Session State
              </h3>
              <input
                type="text"
                value={lockMsg}
                onChange={(e) => setLockMsg(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!perms.remoteControl}
                  onClick={() =>
                    void onSendRemoteCommand(
                      { type: 'device', deviceId: device.id },
                      { type: 'lock-screen', locked: true, message: lockMsg }
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 font-semibold disabled:opacity-40"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Chromebook</span>
                </button>
                <button
                  type="button"
                  disabled={!perms.remoteControl}
                  onClick={() =>
                    void onSendRemoteCommand(
                      { type: 'device', deviceId: device.id },
                      { type: 'lock-screen', locked: false }
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 disabled:opacity-40"
                >
                  <LockOpen className="w-3.5 h-3.5" />
                  <span>Unlock</span>
                </button>

                {!confirmReset ? (
                  <button
                    type="button"
                    disabled={!perms.remoteControl}
                    onClick={() => setConfirmReset(true)}
                    className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 hover:border-red-500/50 text-zinc-300 hover:text-red-300 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Clues</span>
                  </button>
                ) : (
                  <div className="ml-auto flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        void onSendRemoteCommand(
                          { type: 'device', deviceId: device.id },
                          { type: 'reset-session' }
                        );
                        setRemoteFeedback(`Reset session on ${device.name}.`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-1.5 rounded-lg bg-zinc-800 text-zinc-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              {remoteFeedback && (
                <p className="text-xs text-emerald-400">{remoteFeedback}</p>
              )}
            </section>
          </div>
        )}

        {tab === 'comms' && (
          <div className="space-y-4">
            <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-zinc-100">
                    Camera &amp; Microphone Inspection
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Current Status:{' '}
                    {device.runtime?.cameraActive
                      ? 'Camera Live'
                      : device.runtime?.micActive
                      ? 'Mic Live'
                      : 'Standby'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!device.online || !perms.monitorMedia}
                  onClick={() => onOpenMonitorForDevice(device.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#28C840] hover:bg-[#32d74b] disabled:opacity-45 text-zinc-950 text-xs font-semibold"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Open Live Feed in FaceTime Monitor</span>
                </button>
              </div>
            </section>

            <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-zinc-100">
                <Mic className="w-4 h-4 text-[#0A84FF]" />
                <span>Send Spoken Announcement Directly to {device.name}</span>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!spokenMsg.trim()) return;
                  await onSendRemoteCommand(
                    { type: 'device', deviceId: device.id },
                    {
                      type: 'spoken-announcement',
                      text: spokenMsg.trim(),
                      senderName: selfAdmin?.name ?? 'Event Administrator',
                    }
                  );
                  setSpokenMsg('');
                  setRemoteFeedback(`Announcement spoken on ${device.name}.`);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  disabled={!perms.remoteControl}
                  value={spokenMsg}
                  onChange={(e) => setSpokenMsg(e.target.value)}
                  placeholder={`Type voice cue for ${device.name}...`}
                  className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                />
                <button
                  type="submit"
                  disabled={!perms.remoteControl}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] disabled:opacity-45 text-white text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Speak</span>
                </button>
              </form>
              {remoteFeedback && (
                <p className="text-xs text-emerald-400">{remoteFeedback}</p>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
