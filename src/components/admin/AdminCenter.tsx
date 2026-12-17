import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  BatteryCharging,
  CalendarClock,
  Check,
  Copy,
  HardDrive,
  KeyRound,
  Laptop,
  Lock,
  LockOpen,
  LogOut,
  Mail,
  Mic,
  MicOff,
  Monitor,
  Plus,
  PlusCircle,
  QrCode,
  Radio,
  RotateCcw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { MANSION_APPS, MANSION_ASSETS } from '../../data/mansionData';
import {
  AdminPermissions,
  AdminTierRole,
  AssignedAppId,
  AuthRole,
  AuthStatusResponse,
  LogSeverity,
  MansionMirrorPayload,
  NetworkDevice,
  NetworkSnapshot,
  RemoteCommandAction,
  TargetScope,
} from '../../types/mansion';
import {
  ASSIGNED_APPS_CATALOG,
  getAssignedAppMeta,
} from '../../data/assignedAppsData';
import {
  PcmStreamPlayer,
  startMicStreamer,
  type MicStreamerHandle,
} from '../../utils/liveMedia';
import { AdminTeamPanel } from './AdminTeamPanel';
import { ChromebookControlWindow } from './ChromebookControlWindow';
import { AdminAcademyWindow } from './AdminAcademyWindow';
import { MacAppIcon, type MacAppId } from './MacAppIcon';
import { MacWindow, type MacWindowState } from './MacWindow';

export interface AdminMediaBus {
  onRtcSignal: (fromDeviceId: string, payload: unknown) => Promise<void>;
  onMediaFrame: (fromDeviceId: string, jpegDataUrl: string) => void;
  onMediaAudio: (fromDeviceId: string, pcmBase64: string, sampleRate: number) => void;
}

interface AdminCenterProps {
  snapshot: NetworkSnapshot | null;
  authStatus: AuthStatusResponse | null;
  wsConnected: boolean;
  wsLatencyMs: number | null;
  liveMirrorStates: Record<string, MansionMirrorPayload>;
  adminDeviceId: string;
  onLogout: () => void;
  onCreateConnection: (payload: {
    name: string;
    code?: string;
    adminPin: string;
    mansionPin: string;
    deviceName?: string;
  }) => Promise<{ ok: boolean; code?: string; error?: string }>;
  onSwitchConnection: (
    role: AuthRole,
    pin: string,
    deviceName?: string,
    codeOverride?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onStandardizeConnection: (payload: {
    makeStandard?: boolean;
    defaultGroup?: string;
    defaultAssignedApps?: AssignedAppId[];
  }) => Promise<unknown>;
  onDeleteConnection: (code: string) => Promise<unknown>;
  onSendEmail: (payload: {
    sender: string;
    senderRole: string;
    senderAddress: string;
    subject: string;
    body: string;
    targetScope: TargetScope;
  }) => Promise<unknown>;
  onSendNotification: (payload: {
    kind: 'notification' | 'security-alert' | 'story-event';
    severity: LogSeverity;
    title: string;
    message: string;
    targetScope: TargetScope;
  }) => Promise<unknown>;
  onScheduleEvent: (payload: {
    kind: 'email' | 'notification' | 'security-alert' | 'story-event';
    title: string;
    sender?: string;
    senderRole?: string;
    subject?: string;
    body: string;
    severity: LogSeverity;
    targetScope: TargetScope;
    triggerAt: string;
  }) => Promise<unknown>;
  onCancelScheduled: (id: string) => Promise<unknown>;
  onUpdateDevice: (
    id: string,
    updates: { name?: string; group?: string }
  ) => Promise<unknown>;
  onRemoveDevice: (id: string) => Promise<unknown>;
  onToggleDeviceLock: (id: string, locked: boolean) => Promise<unknown>;
  onToggleTakeover: (id: string, active: boolean) => Promise<unknown>;
  onSendControlMirror: (deviceId: string, mirror: MansionMirrorPayload) => void;
  onSendControlPointer: (
    deviceId: string,
    xPct: number,
    yPct: number,
    clicking: boolean
  ) => void;
  onAddGroup: (name: string) => Promise<unknown>;
  onUpdatePins: (payload: {
    mansionPin?: string;
    adminPin?: string;
  }) => Promise<unknown>;
  onSendRemoteCommand: (
    targetScope: TargetScope,
    action: RemoteCommandAction
  ) => Promise<unknown>;
  onCreateAdmin: (payload: {
    name: string;
    role: AdminTierRole;
    pin: string;
    permissions?: Partial<AdminPermissions>;
  }) => Promise<unknown>;
  onUpdateAdmin: (
    id: string,
    updates: {
      name?: string;
      role?: AdminTierRole;
      permissions?: Partial<AdminPermissions>;
      revoked?: boolean;
    }
  ) => Promise<unknown>;
  onRemoveAdmin: (id: string) => Promise<unknown>;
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
  onReportFocus: (managingDeviceId: string | null, managingLabel: string) => void;
  onSendWsMessage: (type: string, data: Record<string, unknown>) => void;
  registerMediaBus: (bus: AdminMediaBus | null) => void;
}

const SENDER_PRESETS = [
  {
    sender: 'Clara Blackwood',
    role: "The Collector's Daughter",
    address: 'clara.blackwood@oxford-alumni.org',
  },
  {
    sender: 'Evelyn Vance',
    role: 'Estate Solicitor',
    address: 'e.vance@vancechambers.co.uk',
  },
  {
    sender: 'Dr. Julian Hale',
    role: 'Chief Archivist',
    address: 'j.hale@blackwood-archive.org',
  },
  {
    sender: 'Marcus Thorne',
    role: 'Night Watchman',
    address: 'm.thorne@blackwood-estate.local',
  },
];

const INITIAL_MAC_WINDOWS: MacWindowState[] = [
  {
    id: 'finder',
    title: 'Finder — Connected Devices',
    isOpen: true,
    isMinimized: false,
    isMaximized: false,
    zIndex: 12,
    x: 42,
    y: 48,
    width: 820,
    height: 520,
  },
  {
    id: 'monitor',
    title: 'FaceTime Monitor & Remote',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 110,
    y: 56,
    width: 940,
    height: 570,
  },
  {
    id: 'mail',
    title: 'Mail — Dispatches & Alerts',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 140,
    y: 66,
    width: 880,
    height: 560,
  },
  {
    id: 'calendar',
    title: 'Calendar — Story Scheduler',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 170,
    y: 78,
    width: 860,
    height: 520,
  },
  {
    id: 'pair',
    title: 'Pair Phone & Chromebook',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 11,
    x: 240,
    y: 72,
    width: 560,
    height: 540,
  },
  {
    id: 'settings',
    title: 'System Settings',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 180,
    y: 68,
    width: 820,
    height: 540,
  },
  {
    id: 'admins',
    title: 'Admin Team & Permissions',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 160,
    y: 70,
    width: 860,
    height: 560,
  },
  {
    id: 'console',
    title: 'Console — Network Audit Log',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 200,
    y: 90,
    width: 780,
    height: 480,
  },
  {
    id: 'academy',
    title: 'Mansion Admin Academy',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 220,
    y: 80,
    width: 900,
    height: 600,
  },
];

const APP_TITLES: Record<MacAppId, string> = {
  finder: 'Finder',
  monitor: 'FaceTime Monitor',
  mail: 'Mail',
  calendar: 'Calendar',
  pair: 'Pair Device',
  settings: 'System Settings',
  admins: 'Admin Team',
  console: 'Console',
  academy: 'Admin Academy',
};

function getDefaultScheduleValue(minutesAhead = 2): string {
  const d = new Date(Date.now() + minutesAhead * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function AdminCenter({
  snapshot,
  authStatus,
  wsConnected,
  wsLatencyMs,
  liveMirrorStates,
  adminDeviceId,
  onLogout,
  onCreateConnection,
  onSwitchConnection,
  onStandardizeConnection,
  onDeleteConnection,
  onSendEmail,
  onSendNotification,
  onScheduleEvent,
  onCancelScheduled,
  onUpdateDevice,
  onRemoveDevice,
  onToggleDeviceLock,
  onToggleTakeover,
  onSendControlMirror,
  onSendControlPointer,
  onAddGroup,
  onUpdatePins,
  onSendRemoteCommand,
  onCreateAdmin,
  onUpdateAdmin,
  onRemoveAdmin,
  onAssignApps,
  onSaveCollection,
  onDeleteCollection,
  onReportFocus,
  onSendWsMessage,
  registerMediaBus,
}: AdminCenterProps) {
  // MacBook Window Manager State (core apps + dynamic per-Chromebook windows)
  const [windows, setWindows] = useState<MacWindowState[]>(INITIAL_MAC_WINDOWS);
  const [activeWinId, setActiveWinId] = useState<string>('finder');
  const topZRef = useRef(20);

  // macOS Menu Bar Popovers
  const [appleMenuOpen, setAppleMenuOpen] = useState(false);
  const [windowMenuOpen, setWindowMenuOpen] = useState(false);
  const [wifiPopoverOpen, setWifiPopoverOpen] = useState(false);
  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [spotlightQuery, setSpotlightQuery] = useState('');
  const [macClock, setMacClock] = useState(() => new Date());
  const [wallpaperFailed, setWallpaperFailed] = useState(false);

  // Finder & Settings sub-navigation
  const [finderFilter, setFinderFilter] = useState<string>('all');
  const [settingsTab, setSettingsTab] = useState<'connections' | 'pins'>(
    'connections'
  );

  // Shared Target Scope
  const [scopeType, setScopeType] = useState<'all' | 'group' | 'device'>('all');
  const [scopeGroup, setScopeGroup] = useState<string>('North Wing');
  const [scopeDeviceId, setScopeDeviceId] = useState<string>('');

  // Messaging
  const [msgMode, setMsgMode] = useState<'mail' | 'alert'>('mail');
  const [presetIdx, setPresetIdx] = useState<number>(0);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [mailStatus, setMailStatus] = useState('');
  const [notifKind, setNotifKind] = useState<
    'notification' | 'security-alert' | 'story-event'
  >('security-alert');
  const [notifSeverity, setNotifSeverity] = useState<LogSeverity>('Warning');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifStatus, setNotifStatus] = useState('');

  // Scheduler
  const [schedKind, setSchedKind] = useState<
    'email' | 'notification' | 'security-alert' | 'story-event'
  >('email');
  const [schedTitle, setSchedTitle] = useState('');
  const [schedBody, setSchedBody] = useState('');
  const [schedSeverity, setSchedSeverity] = useState<LogSeverity>('Info');
  const [schedTime, setSchedTime] = useState(() => getDefaultScheduleValue(2));
  const [schedFeedback, setSchedFeedback] = useState('');

  // Devices & Groups
  const [editingNames, setEditingNames] = useState<Record<string, string>>({});
  const [newGroupName, setNewGroupName] = useState('');
  const [deviceFeedback, setDeviceFeedback] = useState('');

  // Connections & PIN management inside MacBook System Settings
  const [newConnName, setNewConnName] = useState('');
  const [newConnCode, setNewConnCode] = useState('');
  const [newConnAdminPin, setNewConnAdminPin] = useState('');
  const [newConnMansionPin, setNewConnMansionPin] = useState('');
  const [connFeedback, setConnFeedback] = useState('');
  const [switchCode, setSwitchCode] = useState('');
  const [switchPin, setSwitchPin] = useState('');
  const [switchFeedback, setSwitchFeedback] = useState('');
  const [standardDefaultGroup, setStandardDefaultGroup] = useState('North Wing');
  const [standardDefaultApps, setStandardDefaultApps] = useState<AssignedAppId[]>([]);
  const [standardFeedback, setStandardFeedback] = useState('');

  const [newMansionPin, setNewMansionPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [pinFeedback, setPinFeedback] = useState('');

  // Copy Join URL & QR Code
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Remote Control & Voice Intercom
  const [controlFeedback, setControlFeedback] = useState('');
  const [lockMessageInput, setLockMessageInput] = useState(
    'Session paused by Event Administrator'
  );
  const [spokenText, setSpokenText] = useState('');
  const [confirmResetTarget, setConfirmResetTarget] = useState(false);

  const [isTalking, setIsTalking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [voiceError, setVoiceError] = useState('');
  const adminMicRef = useRef<MicStreamerHandle | null>(null);

  // Live Camera & Mic Viewer
  const [inspectDeviceId, setInspectDeviceId] = useState<string>('');
  const [mediaMode, setMediaMode] = useState<
    'idle' | 'requesting' | 'webrtc' | 'relay'
  >('idle');
  const [remoteVideoReady, setRemoteVideoReady] = useState(false);
  const [fallbackFrameUrl, setFallbackFrameUrl] = useState<string>('');
  const [monitorAudioMuted, setMonitorAudioMuted] = useState(false);
  const [remoteAudioLevel, setRemoteAudioLevel] = useState(0);

  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const adminPeerRef = useRef<RTCPeerConnection | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const adminAudioPlayerRef = useRef<PcmStreamPlayer | null>(null);
  const inspectedIdRef = useRef<string>('');

  const selfAdmin = snapshot?.selfAdmin ?? null;
  const admins = snapshot?.admins ?? [];
  const customCollections = snapshot?.customCollections ?? [];
  const deviceLocks = snapshot?.deviceLocks ?? {};

  const networkInfo = snapshot?.networkInfo ?? authStatus?.networkInfo;
  const activeCode = networkInfo?.connectionCode ?? 'MAIN';
  const isMainConn = activeCode === 'MAIN';
  const availableConnections = authStatus?.connections ?? [];
  const devices = snapshot?.devices ?? [];
  const mansionDevices = useMemo(
    () => devices.filter((d) => d.role === 'mansion'),
    [devices]
  );
  const onlineAdmins = useMemo(
    () => devices.filter((d) => d.role === 'admin' && d.online),
    [devices]
  );
  const groups = snapshot?.groups ?? ['North Wing', 'East Wing', 'Vault Team'];
  const messages = snapshot?.messages ?? [];
  const scheduledEvents = snapshot?.scheduledEvents ?? [];
  const networkLogs = snapshot?.networkLogs ?? [];

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?connection=${encodeURIComponent(
          activeCode
        )}&role=mansion`
      : '';

  useEffect(() => {
    if (networkInfo?.defaultGroup) {
      setStandardDefaultGroup(networkInfo.defaultGroup);
    }
    if (Array.isArray(networkInfo?.defaultAssignedApps)) {
      setStandardDefaultApps(networkInfo.defaultAssignedApps);
    }
  }, [networkInfo?.connectionCode, networkInfo?.defaultGroup, networkInfo?.defaultAssignedApps]);

  useEffect(() => {
    if (!joinUrl) return;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#18181b', light: '#fffbeb' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [joinUrl]);

  useEffect(() => {
    const timer = window.setInterval(() => setMacClock(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Report live active focus so other admins see what this admin is managing
  useEffect(() => {
    if (!wsConnected) return;
    if (activeWinId.startsWith('device:')) {
      const devId = activeWinId.slice('device:'.length);
      const dev = devices.find((d) => d.id === devId);
      onReportFocus(
        devId,
        dev ? `Chromebook: ${dev.name}` : 'Chromebook Control'
      );
    } else {
      const label = APP_TITLES[activeWinId as MacAppId] ?? 'Workspace Overview';
      onReportFocus(null, label);
    }
  }, [activeWinId, wsConnected, devices, onReportFocus]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
        setAppleMenuOpen(false);
        setWindowMenuOpen(false);
        setWifiPopoverOpen(false);
        setControlCenterOpen(false);
      } else if (e.key === 'Escape') {
        setSpotlightOpen(false);
        setAppleMenuOpen(false);
        setWindowMenuOpen(false);
        setWifiPopoverOpen(false);
        setControlCenterOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openMacApp = useCallback((id: string) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setActiveWinId(id);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id
          ? { ...w, isOpen: true, isMinimized: false, zIndex: nextZ }
          : w
      )
    );
  }, []);

  // Open each Chromebook in its own separate cascaded window without replacing others
  const openChromebookWindow = useCallback((dev: NetworkDevice) => {
    const winId = `device:${dev.id}`;
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setActiveWinId(winId);
    setWindows((prev) => {
      const exists = prev.find((w) => w.id === winId);
      if (exists) {
        return prev.map((w) =>
          w.id === winId
            ? { ...w, isOpen: true, isMinimized: false, zIndex: nextZ }
            : w
        );
      }
      const openDeviceCount = prev.filter((w) =>
        w.id.startsWith('device:')
      ).length;
      const cascade = (openDeviceCount % 6) * 32;
      const nextWin: MacWindowState = {
        id: winId,
        title: `${dev.name} · Control`,
        subtitle: `${dev.group}${dev.online ? '' : ' · Offline'}`,
        statusBadge: dev.online ? 'online' : 'offline',
        isOpen: true,
        isMinimized: false,
        isMaximized: false,
        zIndex: nextZ,
        x: 72 + cascade,
        y: 44 + cascade,
        width: 900,
        height: 610,
      };
      return [...prev, nextWin];
    });
  }, []);

  const focusMacApp = useCallback((id: string) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setActiveWinId(id);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, isMinimized: false, zIndex: nextZ } : w
      )
    );
  }, []);

  const closeMacApp = useCallback((id: string) => {
    setWindows((prev) =>
      id.startsWith('device:')
        ? prev.filter((w) => w.id !== id)
        : prev.map((w) => (w.id === id ? { ...w, isOpen: false } : w))
    );
  }, []);

  const minimizeMacApp = useCallback((id: string) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w))
    );
  }, []);

  const toggleMaximizeMacApp = useCallback((id: string) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, isMaximized: !w.isMaximized, zIndex: nextZ } : w
      )
    );
  }, []);

  const moveMacApp = useCallback((id: string, x: number, y: number) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, x, y } : w))
    );
  }, []);

  const resizeMacApp = useCallback(
    (id: string, width: number, height: number) => {
      setWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, width, height } : w))
      );
    },
    []
  );

  const minimizeAllMacApps = useCallback(() => {
    setWindows((prev) =>
      prev.map((w) => (w.isOpen ? { ...w, isMinimized: true } : w))
    );
  }, []);

  const activeInspectId =
    inspectDeviceId && mansionDevices.some((d) => d.id === inspectDeviceId)
      ? inspectDeviceId
      : mansionDevices.find((d) => d.online)?.id ?? mansionDevices[0]?.id ?? '';
  inspectedIdRef.current = activeInspectId;

  const inspectedDevice =
    mansionDevices.find((d) => d.id === activeInspectId) ?? null;

  const buildTargetScope = (): TargetScope => {
    if (scopeType === 'group') {
      return { type: 'group', group: scopeGroup || groups[0] || 'North Wing' };
    }
    if (scopeType === 'device') {
      const id = scopeDeviceId || mansionDevices[0]?.id || '';
      if (id) return { type: 'device', deviceId: id };
    }
    return { type: 'all' };
  };

  const scopeRef = useRef<TargetScope>({ type: 'all' });
  scopeRef.current = buildTargetScope();

  const stopAdminPeer = () => {
    if (adminPeerRef.current) {
      adminPeerRef.current.close();
      adminPeerRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setRemoteVideoReady(false);
    setFallbackFrameUrl('');
    setRemoteAudioLevel(0);
    setMediaMode('idle');
  };

  const stopVoiceBroadcast = () => {
    if (adminMicRef.current) {
      adminMicRef.current.stop();
      adminMicRef.current = null;
      onSendWsMessage('voice:stop', { targetScope: scopeRef.current });
    }
    setIsTalking(false);
    setMicLevel(0);
  };

  useEffect(() => {
    return () => {
      stopVoiceBroadcast();
      stopAdminPeer();
      adminAudioPlayerRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    adminAudioPlayerRef.current?.setMuted(monitorAudioMuted);
  }, [monitorAudioMuted]);

  useEffect(() => {
    const bus: AdminMediaBus = {
      onRtcSignal: async (fromDeviceId, rawPayload) => {
        if (fromDeviceId !== inspectedIdRef.current) return;
        const payload = rawPayload as {
          type?: string;
          sdp?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
        };

        try {
          if (payload.type === 'offer' && payload.sdp) {
            if (adminPeerRef.current) {
              adminPeerRef.current.close();
            }
            const pc = new RTCPeerConnection({
              iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
            });
            adminPeerRef.current = pc;

            const remoteStream = new MediaStream();
            remoteStreamRef.current = remoteStream;

            pc.ontrack = (ev) => {
              remoteStream.addTrack(ev.track);
              if (remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = remoteStream;
                void remoteVideoRef.current.play().catch(() => {});
              }
              if (ev.track.kind === 'video') {
                setRemoteVideoReady(true);
              }
              setMediaMode('webrtc');
            };

            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                onSendWsMessage('rtc:signal', {
                  toDeviceId: fromDeviceId,
                  payload: { type: 'candidate', candidate: ev.candidate },
                });
              }
            };

            pc.onconnectionstatechange = () => {
              if (pc.connectionState === 'connected') {
                setMediaMode('webrtc');
                setFallbackFrameUrl('');
              }
            };

            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            onSendWsMessage('rtc:signal', {
              toDeviceId: fromDeviceId,
              payload: { type: 'answer', sdp: answer },
            });
          } else if (payload.type === 'candidate' && payload.candidate) {
            await adminPeerRef.current?.addIceCandidate(
              new RTCIceCandidate(payload.candidate)
            );
          }
        } catch {
          // Relay fallback active
        }
      },
      onMediaFrame: (fromDeviceId, jpegDataUrl) => {
        if (fromDeviceId !== inspectedIdRef.current) return;
        setFallbackFrameUrl(jpegDataUrl);
        setMediaMode((m) => (m === 'webrtc' ? 'webrtc' : 'relay'));
      },
      onMediaAudio: (fromDeviceId, pcmBase64, sampleRate) => {
        if (fromDeviceId !== inspectedIdRef.current) return;
        if (!adminAudioPlayerRef.current) {
          adminAudioPlayerRef.current = new PcmStreamPlayer();
          adminAudioPlayerRef.current.setMuted(monitorAudioMuted);
        }
        const rms = adminAudioPlayerRef.current.playChunk(pcmBase64, sampleRate);
        setRemoteAudioLevel(Math.min(1, rms * 5));
        setMediaMode((m) => (m === 'idle' ? 'relay' : m));
      },
    };
    registerMediaBus(bus);
    return () => registerMediaBus(null);
  }, [onSendWsMessage, registerMediaBus, monitorAudioMuted]);

  const handleCopyJoinLink = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleToggleVoiceIntercom = async () => {
    setVoiceError('');
    if (isTalking) {
      stopVoiceBroadcast();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Browser microphone is unavailable.');
      return;
    }
    try {
      const targetScope = buildTargetScope();
      const senderName =
        networkInfo?.adminIdentity?.split('·')[0]?.trim() ||
        'Event Administrator';
      onSendWsMessage('voice:start', { targetScope, senderName });

      const handle = await startMicStreamer({
        onChunk: (pcmBase64, sampleRate) => {
          onSendWsMessage('voice:chunk', {
            targetScope: scopeRef.current,
            pcmBase64,
            sampleRate,
          });
        },
        onLevel: (rms) => {
          setMicLevel(Math.min(1, rms * 5));
        },
      });
      adminMicRef.current = handle;
      setIsTalking(true);
    } catch {
      setVoiceError('Microphone permission denied or unavailable.');
      setIsTalking(false);
    }
  };

  const handleRequestDeviceMedia = async (camera: boolean, mic: boolean) => {
    if (!activeInspectId) return;
    stopAdminPeer();
    setMediaMode('requesting');
    try {
      await onSendRemoteCommand(
        { type: 'device', deviceId: activeInspectId },
        { type: 'media-request', camera, mic, adminDeviceId }
      );
      setControlFeedback(
        `Requested ${camera ? 'camera & ' : ''}${
          mic ? 'microphone ' : ''
        }stream from ${inspectedDevice?.name ?? 'device'}.`
      );
    } catch (err) {
      setMediaMode('idle');
      setControlFeedback(
        err instanceof Error ? err.message : 'Unable to request feed.'
      );
    }
  };

  const handleStopDeviceMedia = async () => {
    const targetId = activeInspectId;
    stopAdminPeer();
    if (!targetId) return;
    try {
      await onSendRemoteCommand(
        { type: 'device', deviceId: targetId },
        { type: 'media-stop', adminDeviceId }
      );
      setControlFeedback('Closed live camera/microphone stream.');
    } catch {
      // Ignore
    }
  };

  const runRemoteAction = async (
    action: RemoteCommandAction,
    confirmText: string
  ) => {
    setControlFeedback('');
    try {
      await onSendRemoteCommand(buildTargetScope(), action);
      setControlFeedback(confirmText);
    } catch (err) {
      setControlFeedback(
        err instanceof Error ? err.message : 'Command failed.'
      );
    }
  };

  const handleDispatchEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setMailStatus('');
    const preset = SENDER_PRESETS[presetIdx] ?? SENDER_PRESETS[0];
    try {
      await onSendEmail({
        sender: preset.sender,
        senderRole: preset.role,
        senderAddress: preset.address,
        subject: emailSubject,
        body: emailBody,
        targetScope: buildTargetScope(),
      });
      setEmailSubject('');
      setEmailBody('');
      setMailStatus('Delivered to targeted devices.');
    } catch (err) {
      setMailStatus(err instanceof Error ? err.message : 'Failed to send.');
    }
  };

  const handleDispatchNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifStatus('');
    try {
      await onSendNotification({
        kind: notifKind,
        severity: notifSeverity,
        title: notifTitle,
        message: notifMessage,
        targetScope: buildTargetScope(),
      });
      setNotifTitle('');
      setNotifMessage('');
      setNotifStatus('Alert broadcast.');
    } catch (err) {
      setNotifStatus(err instanceof Error ? err.message : 'Failed.');
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchedFeedback('');
    const preset = SENDER_PRESETS[presetIdx] ?? SENDER_PRESETS[0];
    try {
      await onScheduleEvent({
        kind: schedKind,
        title: schedTitle,
        subject: schedTitle,
        sender: preset.sender,
        senderRole: preset.role,
        body: schedBody,
        severity: schedSeverity,
        targetScope: buildTargetScope(),
        triggerAt: new Date(schedTime).toISOString(),
      });
      setSchedTitle('');
      setSchedBody('');
      setSchedFeedback('Event scheduled.');
    } catch (err) {
      setSchedFeedback(err instanceof Error ? err.message : 'Schedule failed.');
    }
  };

  const handleUpdatePins = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinFeedback('');
    try {
      await onUpdatePins({
        mansionPin: newMansionPin || undefined,
        adminPin: newAdminPin || undefined,
      });
      setNewMansionPin('');
      setNewAdminPin('');
      setPinFeedback('PINs updated and encrypted.');
    } catch (err) {
      setPinFeedback(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleCreateConnectionInsideMac = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnFeedback('');
    const res = await onCreateConnection({
      name: newConnName.trim(),
      code: newConnCode.trim() || undefined,
      adminPin: newConnAdminPin,
      mansionPin: newConnMansionPin,
      deviceName: 'MacBook Admin Control',
    });
    if (!res.ok) {
      setConnFeedback(res.error || 'Could not create connection.');
    } else {
      setNewConnName('');
      setNewConnCode('');
      setNewConnAdminPin('');
      setNewConnMansionPin('');
      setConnFeedback(`Created & joined connection ${res.code}!`);
      openMacApp('pair');
    }
  };

  const handleSwitchConnectionInsideMac = async (e: React.FormEvent) => {
    e.preventDefault();
    setSwitchFeedback('');
    const res = await onSwitchConnection(
      'admin',
      switchPin,
      'MacBook Admin Control',
      switchCode.trim().toUpperCase()
    );
    if (!res.ok) {
      setSwitchFeedback(res.error || 'Could not switch connection.');
    } else {
      setSwitchPin('');
      setSwitchFeedback('Switched active connection.');
    }
  };

  const renderTargetBar = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-white/10 bg-zinc-900/60">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-zinc-400">Target</span>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-950/90 border border-white/10">
          <button
            type="button"
            onClick={() => setScopeType('all')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              scopeType === 'all'
                ? 'bg-[#0A84FF] text-white'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            All Devices
          </button>
          <button
            type="button"
            onClick={() => setScopeType('group')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              scopeType === 'group'
                ? 'bg-[#0A84FF] text-white'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Group
          </button>
          <button
            type="button"
            onClick={() => {
              setScopeType('device');
              if (!scopeDeviceId && mansionDevices[0]) {
                setScopeDeviceId(mansionDevices[0].id);
              }
            }}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              scopeType === 'device'
                ? 'bg-[#0A84FF] text-white'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Single Device
          </button>
        </div>

        {scopeType === 'group' && (
          <select
            value={scopeGroup}
            onChange={(e) => setScopeGroup(e.target.value)}
            className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
          >
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        )}

        {scopeType === 'device' && (
          <select
            value={scopeDeviceId}
            onChange={(e) => setScopeDeviceId(e.target.value)}
            className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
          >
            {mansionDevices.length === 0 ? (
              <option value="">No phones/Chromebooks yet</option>
            ) : (
              mansionDevices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.online ? 'Online' : 'Offline'})
                </option>
              ))
            )}
          </select>
        )}
      </div>

      <span className="text-xs text-zinc-400 tabular-nums">
        {mansionDevices.filter((d) => d.online).length} online
      </span>
    </div>
  );

  const filteredFinderDevices = useMemo(() => {
    if (finderFilter === 'all') return devices;
    if (finderFilter === 'online') return devices.filter((d) => d.online);
    return devices.filter((d) => d.group === finderFilter);
  }, [devices, finderFilter]);

  const macDateStr = macClock.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const macTimeStr = macClock.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  const activeAppLabel = activeWinId.startsWith('device:')
    ? `${
        devices.find((d) => d.id === activeWinId.slice('device:'.length))?.name ??
        'Chromebook'
      } Control`
    : APP_TITLES[activeWinId as MacAppId] ?? 'Finder';
  const activeStreamCount = mansionDevices.filter(
    (d) => d.online && (d.runtime?.cameraActive || d.runtime?.micActive)
  ).length;
  const openDeviceWindows = windows.filter(
    (w) => w.id.startsWith('device:') && w.isOpen
  );

  const dockItems: {
    id: MacAppId;
    label: string;
    badge?: number;
    dividerAfter?: boolean;
  }[] = [
    { id: 'finder', label: 'Finder · Devices' },
    {
      id: 'admins',
      label: 'Admin Team & Permissions',
      badge: onlineAdmins.length > 1 ? onlineAdmins.length : undefined,
    },
    {
      id: 'monitor',
      label: 'Live Monitor & Intercom',
      badge: activeStreamCount > 0 ? activeStreamCount : undefined,
    },
    { id: 'mail', label: 'Mail & Alerts' },
    {
      id: 'calendar',
      label: 'Schedule Events',
      badge:
        scheduledEvents.filter((s) => s.status === 'Pending').length ||
        undefined,
    },
    { id: 'pair', label: 'Pair Phone (QR)', dividerAfter: true },
    { id: 'settings', label: 'Settings & Connections' },
    { id: 'console', label: 'Console Logs' },
    { id: 'academy', label: 'Admin Academy (Training Guide)' },
  ];

  const spotlightResults = useMemo(() => {
    const q = spotlightQuery.trim().toLowerCase();
    const appHits = dockItems
      .filter((item) => !q || item.label.toLowerCase().includes(q))
      .map((item) => ({
        key: `app-${item.id}`,
        title: item.label,
        meta: 'Mac Admin Application',
        action: () => {
          openMacApp(item.id);
          setSpotlightOpen(false);
        },
      }));
    const deviceHits = mansionDevices
      .filter(
        (d) =>
          !q ||
          d.name.toLowerCase().includes(q) ||
          d.group.toLowerCase().includes(q)
      )
      .map((d) => ({
        key: `dev-${d.id}`,
        title: `${d.name} (Control Window)`,
        meta: `${d.group} · ${d.online ? 'Online' : 'Offline'}`,
        action: () => {
          openChromebookWindow(d);
          setSpotlightOpen(false);
        },
      }));
    return [...deviceHits, ...appHits].slice(0, 8);
  }, [spotlightQuery, mansionDevices, onlineAdmins.length, scheduledEvents, openMacApp, openChromebookWindow]);

  const renderWindowBody = (id: string) => {
    if (id.startsWith('device:')) {
      const devId = id.slice('device:'.length);
      const targetDevice = devices.find((d) => d.id === devId);
      if (!targetDevice) {
        return (
          <div className="p-8 text-center text-xs text-zinc-400">
            This Chromebook record was removed from the connection.
          </div>
        );
      }
      return (
        <ChromebookControlWindow
          device={targetDevice}
          allDevices={devices}
          allMansionDevices={mansionDevices}
          allOnlineAdmins={onlineAdmins}
          groups={groups}
          selfAdmin={selfAdmin}
          adminDeviceId={adminDeviceId}
          deviceLock={deviceLocks[targetDevice.id]}
          mirrorState={liveMirrorStates[targetDevice.id] ?? null}
          networkInfo={networkInfo ?? null}
          networkMessages={messages}
          networkNotifications={snapshot?.notifications ?? []}
          customCollections={customCollections}
          onToggleDeviceLock={onToggleDeviceLock}
          onToggleTakeover={onToggleTakeover}
          onSendControlMirror={onSendControlMirror}
          onSendControlPointer={onSendControlPointer}
          onUpdateDevice={onUpdateDevice}
          onAssignApps={onAssignApps}
          onSaveCollection={onSaveCollection}
          onDeleteCollection={onDeleteCollection}
          onSendRemoteCommand={onSendRemoteCommand}
          onOpenMonitorForDevice={(targetId) => {
            setInspectDeviceId(targetId);
            setScopeType('device');
            setScopeDeviceId(targetId);
            openMacApp('monitor');
          }}
        />
      );
    }

    switch (id) {
      case 'finder':
        return (
          <div className="h-full flex flex-col sm:flex-row">
            {/* macOS Finder Translucent Sidebar */}
            <aside className="sm:w-52 shrink-0 border-b sm:border-b-0 sm:border-r border-white/10 bg-[#1f2027]/75 p-3 space-y-4 overflow-y-auto">
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-semibold text-zinc-400">
                  Favorites
                </div>
                <button
                  type="button"
                  onClick={() => setFinderFilter('all')}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
                    finderFilter === 'all'
                      ? 'bg-[#0A84FF]/25 text-white font-medium'
                      : 'text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  <span>All Stations</span>
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    {devices.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFinderFilter('online')}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
                    finderFilter === 'online'
                      ? 'bg-[#0A84FF]/25 text-white font-medium'
                      : 'text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  <span>Online Now</span>
                  <span className="text-[11px] text-emerald-400 tabular-nums">
                    {devices.filter((d) => d.online).length}
                  </span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="px-2 text-[11px] font-semibold text-zinc-400">
                  Groups
                </div>
                {groups.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFinderFilter(g)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
                      finderFilter === g
                        ? 'bg-[#0A84FF]/25 text-white font-medium'
                        : 'text-zinc-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate">{g}</span>
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      {mansionDevices.filter((d) => d.group === g).length}
                    </span>
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={() => openMacApp('pair')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Pair Phone (QR)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsTab('connections');
                    openMacApp('settings');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-100 text-xs font-medium"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>New Connection</span>
                </button>
              </div>
            </aside>

            {/* Finder Main Content */}
            <div className="flex-1 min-w-0 p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* Top Connection Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/10 rounded-xl border border-white/10 bg-zinc-900/50">
                <div className="p-3.5">
                  <div className="text-[11px] text-zinc-400">Connection</div>
                  <div className="mt-0.5 text-sm font-semibold text-amber-300 font-mono">
                    {activeCode}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-zinc-400">Devices Online</div>
                  <div className="mt-0.5 text-lg font-semibold text-zinc-100 tabular-nums">
                    {networkInfo?.onlineMansionCount ?? 0} /{' '}
                    {networkInfo?.totalMansionCount ?? 0}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-zinc-400">Mail Dispatches</div>
                  <div className="mt-0.5 text-lg font-semibold text-zinc-100 tabular-nums">
                    {messages.length}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-zinc-400">Live Streams</div>
                  <div className="mt-0.5 text-lg font-semibold text-zinc-100 tabular-nums">
                    {activeStreamCount}
                  </div>
                </div>
              </div>

              {/* Group Creator */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newGroupName.trim()) return;
                    await onAddGroup(newGroupName.trim());
                    setNewGroupName('');
                    setDeviceFeedback('Group added.');
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="New group name..."
                    className="w-52 px-3 py-1.5 rounded-lg bg-zinc-950/90 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#0A84FF]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] text-white text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Group</span>
                  </button>
                </form>
                {deviceFeedback && (
                  <span className="text-xs text-emerald-400">
                    {deviceFeedback}
                  </span>
                )}
              </div>

              {/* Devices Table */}
              <div className="rounded-xl border border-white/10 bg-zinc-900/40 overflow-hidden">
                {filteredFinderDevices.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-xs text-zinc-400">
                      No phones or Chromebooks connected to{' '}
                      <span className="font-mono text-amber-300">
                        {activeCode}
                      </span>{' '}
                      yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => openMacApp('pair')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Open QR Code to Connect Phone</span>
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-950/60 text-zinc-400 border-b border-white/10">
                        <tr>
                          <th className="py-2.5 px-3.5 font-medium">Device</th>
                          <th className="py-2.5 px-3.5 font-medium">Group</th>
                          <th className="py-2.5 px-3.5 font-medium">
                            Active Screen
                          </th>
                          <th className="py-2.5 px-3.5 font-medium">Status</th>
                          <th className="py-2.5 px-3.5 font-medium text-right">
                            Control
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredFinderDevices.map((dev) => {
                          const editVal = editingNames[dev.id] ?? dev.name;
                          const assignedCount = (dev.assignedApps ?? []).filter(
                            (a) => a.enabled
                          ).length;
                          const activeAssigned = dev.runtime?.activeAssignedApp
                            ? getAssignedAppMeta(dev.runtime.activeAssignedApp)
                                .shortTitle
                            : null;
                          const activeAppTitle =
                            activeAssigned ??
                            MANSION_APPS.find(
                              (a) => a.id === dev.runtime?.activeApp
                            )?.shortTitle ??
                            (dev.runtime?.isLocked ? 'Locked' : 'Desktop');
                          const isWindowOpen = windows.some(
                            (w) => w.id === `device:${dev.id}` && w.isOpen
                          );

                          return (
                            <tr
                              key={dev.id}
                              onClick={(e) => {
                                if (
                                  dev.role === 'mansion' &&
                                  !(e.target as HTMLElement).closest(
                                    'input, select, button'
                                  )
                                ) {
                                  openChromebookWindow(dev);
                                }
                              }}
                              className={`hover:bg-white/5 ${
                                dev.role === 'mansion' ? 'cursor-pointer' : ''
                              }`}
                            >
                              <td className="py-2 px-3.5">
                                <div className="flex items-center gap-2">
                                  <Laptop className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                  <input
                                    type="text"
                                    value={editVal}
                                    onChange={(e) =>
                                      setEditingNames((prev) => ({
                                        ...prev,
                                        [dev.id]: e.target.value,
                                      }))
                                    }
                                    className="w-36 px-2 py-1 rounded bg-zinc-950/80 border border-white/10 text-xs text-zinc-100"
                                  />
                                  {editVal !== dev.name && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onUpdateDevice(dev.id, {
                                          name: editVal,
                                        });
                                        setDeviceFeedback(
                                          `Renamed to ${editVal}.`
                                        );
                                      }}
                                      className="p-1 rounded bg-[#0A84FF] text-white"
                                      title="Save name"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-3.5">
                                {dev.role === 'mansion' ? (
                                  <select
                                    value={dev.group}
                                    onChange={async (e) => {
                                      await onUpdateDevice(dev.id, {
                                        group: e.target.value,
                                      });
                                      setDeviceFeedback(
                                        `Moved ${dev.name} to ${e.target.value}.`
                                      );
                                    }}
                                    className="px-2 py-1 rounded bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                                  >
                                    {groups.map((g) => (
                                      <option key={g} value={g}>
                                        {g}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="text-zinc-400">
                                    {dev.adminRole ?? 'Admin'}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3.5 text-zinc-300">
                                {dev.role === 'admin'
                                  ? dev.managingLabel || 'Workspace Overview'
                                  : dev.controlSession
                                  ? `Controlled by ${dev.controlSession.adminName}`
                                  : dev.online
                                  ? `${activeAppTitle} · ${assignedCount} apps`
                                  : `${assignedCount} apps assigned`}
                              </td>
                              <td className="py-2 px-3.5">
                                <span
                                  className={
                                    dev.online
                                      ? 'text-emerald-400 font-medium'
                                      : 'text-zinc-500'
                                  }
                                >
                                  {dev.online ? 'Online' : 'Offline'}
                                </span>
                              </td>
                              <td className="py-2 px-3.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {dev.role === 'mansion' && (
                                    <button
                                      type="button"
                                      onClick={() => openChromebookWindow(dev)}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                                        dev.controlSession
                                          ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200'
                                          : isWindowOpen
                                          ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-200'
                                          : 'bg-[#0A84FF] hover:bg-[#1a8dff] text-white'
                                      }`}
                                    >
                                      {dev.controlSession
                                        ? 'Controlling'
                                        : isWindowOpen
                                        ? 'View Window'
                                        : 'Live Screen'}
                                    </button>
                                  )}
                                  {dev.role === 'mansion' && dev.online && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setScopeType('device');
                                        setScopeDeviceId(dev.id);
                                        setInspectDeviceId(dev.id);
                                        openMacApp('monitor');
                                      }}
                                      className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium whitespace-nowrap"
                                    >
                                      Camera
                                    </button>
                                  )}
                                  {!dev.online && (
                                    <button
                                      type="button"
                                      onClick={() => onRemoveDevice(dev.id)}
                                      className="p-1.5 rounded text-zinc-400 hover:text-red-400"
                                      title="Remove offline device"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        );

      case 'monitor':
        return (
          <div className="h-full overflow-y-auto p-4 sm:p-5 space-y-4">
            {renderTargetBar()}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Camera & Mic Viewer */}
              <section className="lg:col-span-7 rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-100">
                      Phone / Chromebook Camera &amp; Mic
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Watch camera and hear microphone audio in real time.
                    </p>
                  </div>
                  <select
                    value={activeInspectId}
                    onChange={(e) => {
                      stopAdminPeer();
                      setInspectDeviceId(e.target.value);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                  >
                    {mansionDevices.length === 0 ? (
                      <option value="">No phones/Chromebooks</option>
                    ) : (
                      mansionDevices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} · {d.online ? 'Online' : 'Offline'}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="relative aspect-video w-full rounded-xl border border-white/10 bg-black overflow-hidden flex items-center justify-center">
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    muted={monitorAudioMuted}
                    className={`w-full h-full object-cover ${
                      remoteVideoReady ? 'block' : 'hidden'
                    }`}
                  />
                  {!remoteVideoReady && fallbackFrameUrl && (
                    <img
                      src={fallbackFrameUrl}
                      alt="Live device camera stream"
                      className="w-full h-full object-cover"
                    />
                  )}
                  {!remoteVideoReady && !fallbackFrameUrl && (
                    <div className="text-center p-6 space-y-2 max-w-xs">
                      <VideoOff className="w-7 h-7 text-zinc-600 mx-auto" />
                      <p className="text-xs text-zinc-300 font-medium">
                        {mediaMode === 'requesting'
                          ? `Waiting for ${
                              inspectedDevice?.name ?? 'device'
                            } to approve...`
                          : mediaMode === 'relay'
                          ? 'Audio feed active'
                          : 'No live stream active'}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Select an online phone/Chromebook and click &ldquo;View Camera &amp; Mic&rdquo;.
                      </p>
                    </div>
                  )}
                  {mediaMode !== 'idle' && (
                    <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-[11px] font-mono text-emerald-300">
                      {mediaMode === 'webrtc'
                        ? 'Live WebRTC'
                        : mediaMode === 'relay'
                        ? 'Live Relay'
                        : 'Requesting...'}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!inspectedDevice?.online}
                      onClick={() => handleRequestDeviceMedia(true, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#28C840] hover:bg-[#32d74b] disabled:opacity-45 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>View Camera &amp; Mic</span>
                    </button>
                    <button
                      type="button"
                      disabled={!inspectedDevice?.online}
                      onClick={() => handleRequestDeviceMedia(false, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-45 text-zinc-100 text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Audio Only</span>
                    </button>
                    {mediaMode !== 'idle' && (
                      <button
                        type="button"
                        onClick={handleStopDeviceMedia}
                        className="px-3 py-1.5 rounded-lg bg-red-950/80 border border-red-500/40 text-red-200 text-xs font-medium"
                      >
                        Stop
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{
                          width: `${Math.round(remoteAudioLevel * 100)}%`,
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setMonitorAudioMuted((m) => !m)}
                      className="p-1.5 rounded-lg bg-zinc-950 border border-white/10 text-zinc-300"
                    >
                      {monitorAudioMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </button>
                  </div>
                </div>
              </section>

              {/* Right: Voice Intercom + Remote OS Actions */}
              <div className="lg:col-span-5 space-y-4">
                <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-zinc-100">
                      Voice Intercom (Speak to Device)
                    </h3>
                    {isTalking && (
                      <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1">
                        <Radio className="w-3 h-3 animate-pulse" />
                        <span>Live</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleToggleVoiceIntercom}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                        isTalking
                          ? 'bg-red-600 hover:bg-red-500 text-white'
                          : 'bg-[#0A84FF] hover:bg-[#1a8dff] text-white'
                      }`}
                    >
                      {isTalking ? (
                        <>
                          <MicOff className="w-3.5 h-3.5" />
                          <span>Stop Speaking</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          <span>Talk Live</span>
                        </>
                      )}
                    </button>
                    <div className="flex-1 h-2 rounded-full bg-zinc-950 border border-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#0A84FF] transition-all duration-75"
                        style={{
                          width: `${Math.round((isTalking ? micLevel : 0) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  {voiceError && (
                    <p className="text-xs text-red-400">{voiceError}</p>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!spokenText.trim()) return;
                      await runRemoteAction(
                        {
                          type: 'spoken-announcement',
                          text: spokenText.trim(),
                          senderName: 'Event Administrator',
                        },
                        'Spoken announcement sent.'
                      );
                      setSpokenText('');
                    }}
                    className="flex gap-2 pt-2 border-t border-white/10"
                  >
                    <input
                      type="text"
                      value={spokenText}
                      onChange={(e) => setSpokenText(e.target.value)}
                      placeholder="Speak typed message..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 whitespace-nowrap"
                    >
                      Speak
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3">
                  <h3 className="text-xs font-semibold text-zinc-100">
                    Remote MansionOS Control
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {MANSION_APPS.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() =>
                          runRemoteAction(
                            { type: 'open-app', appId: app.id },
                            `Opened ${app.shortTitle}.`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-white/10 text-[11px] font-medium text-zinc-200 truncate text-left"
                      >
                        Open {app.shortTitle}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() =>
                        runRemoteAction(
                          { type: 'minimize-all' },
                          'Minimized all windows.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-100"
                    >
                      <Monitor className="w-3 h-3" />
                      <span>Show Desktop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runRemoteAction(
                          { type: 'unlock-vault' },
                          'Vault unlocked remotely.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-amber-300"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Unlock Vault</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runRemoteAction(
                          { type: 'set-sound', enabled: false },
                          'Muted audio.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300"
                    >
                      <VolumeX className="w-3 h-3" />
                      <span>Mute</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runRemoteAction(
                          { type: 'set-sound', enabled: true },
                          'Unmuted audio.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Unmute</span>
                    </button>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <input
                      type="text"
                      value={lockMessageInput}
                      onChange={(e) => setLockMessageInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          runRemoteAction(
                            {
                              type: 'lock-screen',
                              locked: true,
                              message: lockMessageInput,
                            },
                            'Locked screen.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Lock</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runRemoteAction(
                            { type: 'lock-screen', locked: false },
                            'Unlocked screen.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium"
                      >
                        <LockOpen className="w-3 h-3" />
                        <span>Unlock</span>
                      </button>
                      {!confirmResetTarget ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResetTarget(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 hover:border-red-500/50 text-xs text-zinc-300 hover:text-red-300 ml-auto"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmResetTarget(false);
                              void runRemoteAction(
                                { type: 'reset-session' },
                                'Session reset.'
                              );
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetTarget(false)}
                            className="px-2 py-1.5 rounded-lg bg-zinc-800 text-xs text-zinc-300"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {controlFeedback && (
                    <p className="text-xs text-emerald-400">{controlFeedback}</p>
                  )}
                </section>
              </div>
            </div>
          </div>
        );

      case 'mail':
        return (
          <div className="h-full overflow-y-auto p-4 sm:p-5 space-y-4">
            {renderTargetBar()}

            <section className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-950 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setMsgMode('mail')}
                    className={`px-3 py-1 rounded-md text-xs font-medium ${
                      msgMode === 'mail'
                        ? 'bg-[#0A84FF] text-white'
                        : 'text-zinc-300'
                    }`}
                  >
                    Mansion Mail
                  </button>
                  <button
                    type="button"
                    onClick={() => setMsgMode('alert')}
                    className={`px-3 py-1 rounded-md text-xs font-medium ${
                      msgMode === 'alert'
                        ? 'bg-[#0A84FF] text-white'
                        : 'text-zinc-300'
                    }`}
                  >
                    Desktop Alert
                  </button>
                </div>
              </div>

              {msgMode === 'mail' ? (
                <form onSubmit={handleDispatchEmail} className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {SENDER_PRESETS.map((p, idx) => (
                      <button
                        key={p.address}
                        type="button"
                        onClick={() => setPresetIdx(idx)}
                        className={`px-2.5 py-1 rounded-lg text-xs border ${
                          presetIdx === idx
                            ? 'bg-[#0A84FF]/20 border-[#0A84FF]/60 text-white'
                            : 'bg-zinc-950 border-white/10 text-zinc-400'
                        }`}
                      >
                        {p.sender}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    required
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Email subject..."
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <textarea
                    rows={4}
                    required
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    placeholder="Message body..."
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-emerald-400">
                      {mailStatus}
                    </span>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] text-white text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Mail</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleDispatchNotification}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={notifKind}
                      onChange={(e) =>
                        setNotifKind(
                          e.target.value as
                            | 'notification'
                            | 'security-alert'
                            | 'story-event'
                        )
                      }
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                    >
                      <option value="security-alert">Security Alert</option>
                      <option value="notification">Desktop Notification</option>
                      <option value="story-event">Story Event</option>
                    </select>
                    <select
                      value={notifSeverity}
                      onChange={(e) =>
                        setNotifSeverity(e.target.value as LogSeverity)
                      }
                      className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                    >
                      <option value="Info">Info</option>
                      <option value="Warning">Warning</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder="Alert title..."
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <textarea
                    rows={3}
                    required
                    value={notifMessage}
                    onChange={(e) => setNotifMessage(e.target.value)}
                    placeholder="Alert message..."
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-emerald-400">
                      {notifStatus}
                    </span>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Broadcast Alert</span>
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Message Delivery Log */}
            <section className="rounded-xl border border-white/10 bg-zinc-900/40 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">
                  Sent Dispatches &amp; Replies
                </h3>
                <span className="text-xs text-zinc-400 tabular-nums">
                  {messages.length}
                </span>
              </div>
              {messages.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  No messages yet.
                </div>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {messages.slice(0, 15).map((m) => (
                    <div
                      key={m.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-zinc-100 truncate">
                          {m.subject}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {m.sender} · {m.recipientLabel}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-400 shrink-0 tabular-nums">
                        {m.fromRole === 'mansion'
                          ? 'Inbound'
                          : `Delivered ${m.deliveredToDeviceIds.length}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        );

      case 'calendar':
        return (
          <div className="h-full overflow-y-auto p-4 sm:p-5 space-y-4">
            {renderTargetBar()}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <form
                onSubmit={handleCreateSchedule}
                className="lg:col-span-5 rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3"
              >
                <h3 className="text-xs font-semibold text-zinc-100">
                  Schedule Story Event
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={schedKind}
                    onChange={(e) =>
                      setSchedKind(
                        e.target.value as
                          | 'email'
                          | 'notification'
                          | 'security-alert'
                          | 'story-event'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                  >
                    <option value="email">Mansion Mail</option>
                    <option value="security-alert">Security Alert</option>
                    <option value="story-event">Story Event</option>
                    <option value="notification">Notification</option>
                  </select>
                  <select
                    value={schedSeverity}
                    onChange={(e) =>
                      setSchedSeverity(e.target.value as LogSeverity)
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                  >
                    <option value="Info">Info</option>
                    <option value="Warning">Warning</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>

                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Trigger Time</span>
                  <div className="flex gap-1">
                    {[1, 3, 5].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSchedTime(getDefaultScheduleValue(m))}
                        className="px-2 py-0.5 rounded bg-zinc-800 text-[11px] text-amber-300 tabular-nums"
                      >
                        +{m}m
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="datetime-local"
                  required
                  value={schedTime}
                  onChange={(e) => setSchedTime(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-100"
                />
                <input
                  type="text"
                  required
                  value={schedTitle}
                  onChange={(e) => setSchedTitle(e.target.value)}
                  placeholder="Title..."
                  className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                />
                <textarea
                  rows={3}
                  required
                  value={schedBody}
                  onChange={(e) => setSchedBody(e.target.value)}
                  placeholder="Event message..."
                  className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-emerald-400">
                    {schedFeedback}
                  </span>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] text-white text-xs font-semibold"
                  >
                    Schedule
                  </button>
                </div>
              </form>

              <section className="lg:col-span-7 rounded-xl border border-white/10 bg-zinc-900/40 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Upcoming Timeline
                  </h3>
                  <span className="text-xs text-zinc-400 tabular-nums">
                    {scheduledEvents.length}
                  </span>
                </div>
                {scheduledEvents.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    No events scheduled.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {scheduledEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-100 truncate">
                            {ev.title}
                          </div>
                          <div className="text-[11px] font-mono text-amber-300 tabular-nums">
                            {new Date(ev.triggerAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={
                              ev.status === 'Dispatched'
                                ? 'text-emerald-400'
                                : ev.status === 'Cancelled'
                                ? 'text-zinc-500'
                                : 'text-amber-300'
                            }
                          >
                            {ev.status}
                          </span>
                          {ev.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => onCancelScheduled(ev.id)}
                              className="px-2 py-1 rounded bg-zinc-800 hover:bg-red-950 text-[11px] text-zinc-300"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        );

      case 'pair':
        return (
          <div className="h-full overflow-y-auto p-5 flex flex-col items-center text-center space-y-5">
            <div className="space-y-1 max-w-md">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                <Smartphone className="w-4 h-4" />
                <span>Test MansionOS on Your Phone</span>
              </div>
              <h3 className="text-base font-semibold text-zinc-100">
                Scan QR Code or Open Link on Phone
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Keep this MacBook Admin window open on your PC, and open MansionOS on your phone to test live sync, alerts, voice intercom, and camera monitoring.
              </p>
            </div>

            {qrDataUrl ? (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300/60 shadow-xl">
                <img
                  src={qrDataUrl}
                  alt={`QR Code for connection ${activeCode}`}
                  className="w-44 h-44"
                />
              </div>
            ) : null}

            <div className="w-full max-w-md rounded-xl border border-white/10 bg-zinc-900/70 p-3.5 space-y-2.5 text-left text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Connection Code</span>
                <span className="font-mono font-semibold text-amber-300 text-sm">
                  {activeCode}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={joinUrl}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-white/10 font-mono text-[11px] text-zinc-300"
                />
                <button
                  type="button"
                  onClick={handleCopyJoinLink}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] text-white text-xs font-medium whitespace-nowrap shrink-0"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-zinc-400 max-w-md leading-relaxed">
              Tip: If testing on your phone via the Development URL, sign into the same Google account in your phone browser—or publish/share the app URL so any phone can open it directly.
            </p>
          </div>
        );

      case 'settings':
        return (
          <div className="h-full flex flex-col sm:flex-row">
            <aside className="sm:w-48 shrink-0 border-b sm:border-b-0 sm:border-r border-white/10 bg-[#1f2027]/75 p-3 flex sm:flex-col gap-1">
              <button
                type="button"
                onClick={() => setSettingsTab('connections')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left ${
                  settingsTab === 'connections'
                    ? 'bg-[#0A84FF] text-white'
                    : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Connections</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab('pins')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left ${
                  settingsTab === 'pins'
                    ? 'bg-[#0A84FF] text-white'
                    : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Access PINs</span>
              </button>
            </aside>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {settingsTab === 'connections' ? (
                <>
                  {/* Create New Connection directly from Admin Mac */}
                  <form
                    onSubmit={handleCreateConnectionInsideMac}
                    className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3"
                  >
                    <div>
                      <h3 className="text-xs font-semibold text-zinc-100">
                        Create New Connection
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        Start a separate escape-room connection with its own code and PINs.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={48}
                        value={newConnName}
                        onChange={(e) => setNewConnName(e.target.value)}
                        placeholder="Connection name (e.g. Phone Test)"
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        maxLength={16}
                        value={newConnCode}
                        onChange={(e) =>
                          setNewConnCode(e.target.value.toUpperCase())
                        }
                        placeholder="Code (optional, e.g. BW-204)"
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono uppercase text-zinc-100"
                      />
                      <input
                        type="password"
                        required
                        minLength={4}
                        maxLength={16}
                        value={newConnAdminPin}
                        onChange={(e) => setNewConnAdminPin(e.target.value)}
                        placeholder="New Admin PIN (4-16)"
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-100"
                      />
                      <input
                        type="password"
                        required
                        minLength={4}
                        maxLength={16}
                        value={newConnMansionPin}
                        onChange={(e) => setNewConnMansionPin(e.target.value)}
                        placeholder="New MansionOS PIN (4-16)"
                        className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-100"
                      />
                    </div>
                    {connFeedback && (
                      <p className="text-xs text-emerald-400">{connFeedback}</p>
                    )}
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] text-white text-xs font-semibold"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Create Connection &amp; Open QR</span>
                    </button>
                  </form>

                  {/* Standardize Connection & Onboarding Defaults */}
                  <section className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Standard Connection &amp; Onboarding Defaults</span>
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          All new devices opening the app automatically connect to the Standard Room and receive these defaults.
                        </p>
                      </div>
                      {networkInfo?.isStandard ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-[11px] font-semibold text-emerald-200">
                          {activeCode} is Active Standard
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            setStandardFeedback('');
                            try {
                              await onStandardizeConnection({
                                makeStandard: true,
                                defaultGroup: standardDefaultGroup,
                                defaultAssignedApps: standardDefaultApps,
                              });
                              setStandardFeedback(
                                `${activeCode} is now the Standard Room for all devices.`
                              );
                            } catch (err) {
                              setStandardFeedback(
                                err instanceof Error ? err.message : 'Unable to standardize.'
                              );
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-zinc-950 text-xs font-semibold"
                        >
                          Set {activeCode} as Standard Room
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-300">
                          Default Team for New Chromebooks
                        </label>
                        <select
                          value={standardDefaultGroup}
                          onChange={(e) => setStandardDefaultGroup(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                        >
                          {groups.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-300">
                          Auto-Assigned Starter Apps ({standardDefaultApps.length})
                        </label>
                        <div className="max-h-24 overflow-y-auto rounded-lg bg-zinc-950 border border-white/10 p-2 grid grid-cols-2 gap-1">
                          {ASSIGNED_APPS_CATALOG.map((app) => {
                            const checked = standardDefaultApps.includes(app.id);
                            return (
                              <label
                                key={app.id}
                                className="flex items-center gap-1.5 text-[11px] text-zinc-200 cursor-pointer truncate"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setStandardDefaultApps((prev) =>
                                      prev.includes(app.id)
                                        ? prev.filter((id) => id !== app.id)
                                        : [...prev, app.id]
                                    )
                                  }
                                  className="accent-emerald-500"
                                />
                                <span className="truncate">{app.shortTitle}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-emerald-400">
                        {standardFeedback}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          setStandardFeedback('');
                          try {
                            await onStandardizeConnection({
                              makeStandard: networkInfo?.isStandard ?? false,
                              defaultGroup: standardDefaultGroup,
                              defaultAssignedApps: standardDefaultApps,
                            });
                            setStandardFeedback('Saved onboarding defaults.');
                          } catch (err) {
                            setStandardFeedback(
                              err instanceof Error ? err.message : 'Unable to save.'
                            );
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium"
                      >
                        Save Onboarding Defaults
                      </button>
                    </div>
                  </section>

                  {/* Switch / Delete Active Connections */}
                  <form
                    onSubmit={handleSwitchConnectionInsideMac}
                    className="rounded-xl border border-white/10 bg-zinc-900/40 p-4 space-y-3"
                  >
                    <h3 className="text-xs font-semibold text-zinc-100">
                      Switch or Clean Up Connections
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {availableConnections.map((c) => {
                        const canDelete =
                          c.code !== 'MAIN' &&
                          !c.isStandard &&
                          c.code !== activeCode &&
                          Boolean(selfAdmin?.permissions.manageDevices);
                        return (
                          <div
                            key={c.id}
                            className={`inline-flex items-center rounded-lg border overflow-hidden ${
                              c.code === activeCode
                                ? 'bg-[#0A84FF]/25 border-[#0A84FF]/60 text-white'
                                : 'bg-zinc-950 border-white/10 text-zinc-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSwitchCode(c.code)}
                              className="px-2.5 py-1 text-[11px] inline-flex items-center gap-1.5"
                            >
                              <span className="font-mono font-semibold">
                                {c.code}
                              </span>
                              <span>· {c.name}</span>
                              {c.isStandard && (
                                <span className="px-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                                  Standard
                                </span>
                              )}
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                title={`Delete unused connection ${c.code}`}
                                onClick={async () => {
                                  setSwitchFeedback('');
                                  try {
                                    await onDeleteConnection(c.code);
                                    setSwitchFeedback(`Deleted ${c.code}.`);
                                  } catch (err) {
                                    setSwitchFeedback(
                                      err instanceof Error
                                        ? err.message
                                        : 'Delete failed.'
                                    );
                                  }
                                }}
                                className="px-1.5 py-1 border-l border-white/10 text-zinc-400 hover:text-red-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={switchCode}
                        onChange={(e) =>
                          setSwitchCode(e.target.value.toUpperCase())
                        }
                        placeholder="Connection Code"
                        className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono uppercase text-zinc-100"
                      />
                      <input
                        type="password"
                        required
                        value={switchPin}
                        onChange={(e) => setSwitchPin(e.target.value)}
                        placeholder="Admin PIN"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-100"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100"
                      >
                        Switch
                      </button>
                    </div>
                    {switchFeedback && (
                      <p className="text-xs text-amber-300">{switchFeedback}</p>
                    )}
                  </form>
                </>
              ) : (
                <form
                  onSubmit={handleUpdatePins}
                  className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3 max-w-md"
                >
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-100">
                      Access PINs for {activeCode}
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      PINs are stored securely hashed on the server.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-300">
                      MansionOS Phone / Chromebook PIN
                    </label>
                    <input
                      type="password"
                      minLength={4}
                      maxLength={16}
                      disabled={
                        isMainConn && Boolean(authStatus?.envMansionConfigured)
                      }
                      value={newMansionPin}
                      onChange={(e) => setNewMansionPin(e.target.value)}
                      placeholder={
                        isMainConn && authStatus?.envMansionConfigured
                          ? 'Managed via MANSION_PIN secret'
                          : 'Leave blank to keep current'
                      }
                      className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-100 disabled:opacity-50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-300">
                      Admin Center PIN
                    </label>
                    <input
                      type="password"
                      minLength={4}
                      maxLength={16}
                      disabled={
                        isMainConn && Boolean(authStatus?.envAdminConfigured)
                      }
                      value={newAdminPin}
                      onChange={(e) => setNewAdminPin(e.target.value)}
                      placeholder={
                        isMainConn && authStatus?.envAdminConfigured
                          ? 'Managed via ADMIN_PIN secret'
                          : 'Leave blank to keep current'
                      }
                      className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-100 disabled:opacity-50"
                    />
                  </div>
                  {pinFeedback && (
                    <p className="text-xs text-emerald-400">{pinFeedback}</p>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] text-white text-xs font-semibold"
                  >
                    Save PINs
                  </button>
                </form>
              )}
            </div>
          </div>
        );

      case 'admins':
        return (
          <AdminTeamPanel
            selfAdmin={selfAdmin}
            admins={admins}
            devices={devices}
            onCreateAdmin={onCreateAdmin}
            onUpdateAdmin={onUpdateAdmin}
            onRemoveAdmin={onRemoveAdmin}
          />
        );

      case 'console':
        return (
          <div className="h-full overflow-y-auto divide-y divide-white/5 font-mono text-xs bg-[#0d0e12]">
            {networkLogs.map((log) => (
              <div key={log.id} className="px-4 py-2.5 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-zinc-500 tabular-nums">
                    {log.timestamp}
                  </span>
                  <span
                    className={
                      log.severity === 'Critical'
                        ? 'text-red-400'
                        : log.severity === 'Warning'
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                    }
                  >
                    {log.severity}
                  </span>
                  <span className="text-sky-400">{log.source}</span>
                  <span className="text-zinc-200">{log.message}</span>
                </div>
                {log.detail && (
                  <div className="text-[11px] text-zinc-400">{log.detail}</div>
                )}
              </div>
            ))}
          </div>
        );

      case 'academy':
        return <AdminAcademyWindow />;
    }
  };

  return (
    <main
      onClick={() => {
        setAppleMenuOpen(false);
        setWindowMenuOpen(false);
        setWifiPopoverOpen(false);
        setControlCenterOpen(false);
      }}
      className="relative h-screen w-screen overflow-hidden bg-[#0a0c12] text-zinc-100 select-none"
    >
      {/* macOS Sonoma / Twilight Mansion Desktop Wallpaper */}
      {!wallpaperFailed ? (
        <img
          src={MANSION_ASSETS.wallpaper}
          alt="MacBook Admin Wallpaper"
          referrerPolicy="no-referrer"
          onError={() => setWallpaperFailed(true)}
          className="absolute inset-0 h-full w-full object-cover opacity-55 pointer-events-none"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0f172a]/70 via-[#09090d]/45 to-[#1c130a]/65 pointer-events-none"
      />

      {/* macOS Top Menu Bar (28px translucent frosted glass) */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="fixed top-0 inset-x-0 z-50 h-7 px-3 bg-zinc-950/75 backdrop-blur-2xl border-b border-white/10 flex items-center justify-between gap-4 text-xs"
      >
        {/* Left: Apple-style Crest Menu + Active App + Menus */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setAppleMenuOpen((v) => !v);
                setWifiPopoverOpen(false);
                setControlCenterOpen(false);
              }}
              aria-label="Admin Mac Menu"
              className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors ${
                appleMenuOpen ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <img
                src={MANSION_ASSETS.crest}
                alt="Crest"
                referrerPolicy="no-referrer"
                className="w-3.5 h-3.5 rounded-full object-cover border border-amber-400/60"
              />
            </button>

            {appleMenuOpen && (
              <div className="absolute left-0 top-7 w-56 rounded-xl bg-zinc-900/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 text-xs space-y-0.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setAppleMenuOpen(false);
                    openMacApp('pair');
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-[#0A84FF] text-left flex items-center justify-between"
                >
                  <span>Pair Phone (QR Code)...</span>
                  <QrCode className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppleMenuOpen(false);
                    setSettingsTab('connections');
                    openMacApp('settings');
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-[#0A84FF] text-left"
                >
                  System Settings &amp; Connections...
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppleMenuOpen(false);
                    minimizeAllMacApps();
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-[#0A84FF] text-left"
                >
                  Minimize All Windows
                </button>
                <div className="my-1 border-t border-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    setAppleMenuOpen(false);
                    stopVoiceBroadcast();
                    stopAdminPeer();
                    onLogout();
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-[#0A84FF] text-left flex items-center justify-between text-amber-200"
                >
                  <span>Log Out to Entry Portal...</span>
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <span className="font-semibold text-white whitespace-nowrap">
            {activeAppLabel}
          </span>

          <nav className="hidden md:flex items-center gap-3 text-zinc-200/90">
            <button
              type="button"
              onClick={() => openMacApp('admins')}
              className="hover:text-white whitespace-nowrap"
            >
              Admin Team
            </button>
            <button
              type="button"
              onClick={() => openMacApp('monitor')}
              className="hover:text-white whitespace-nowrap"
            >
              Monitor
            </button>
            <button
              type="button"
              onClick={() => openMacApp('mail')}
              className="hover:text-white whitespace-nowrap"
            >
              Mail
            </button>
            <button
              type="button"
              onClick={() => openMacApp('pair')}
              className="hover:text-white whitespace-nowrap"
            >
              Pair Phone
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setWindowMenuOpen((v) => !v);
                  setAppleMenuOpen(false);
                  setWifiPopoverOpen(false);
                  setControlCenterOpen(false);
                }}
                className={`hover:text-white whitespace-nowrap px-1.5 py-0.5 rounded ${
                  windowMenuOpen ? 'bg-white/15 text-white' : ''
                }`}
              >
                Window ({windows.filter((w) => w.isOpen).length})
              </button>
              {windowMenuOpen && (
                <div className="absolute left-0 top-7 w-64 rounded-xl bg-zinc-900/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 text-xs space-y-0.5 z-50">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Open Windows
                  </div>
                  {windows
                    .filter((w) => w.isOpen)
                    .map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          focusMacApp(w.id);
                          setWindowMenuOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#0A84FF] text-left flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{w.title}</span>
                        <span className="text-[10px] text-zinc-400 shrink-0">
                          {w.isMinimized
                            ? 'Minimized'
                            : activeWinId === w.id
                            ? 'Active'
                            : ''}
                        </span>
                      </button>
                    ))}
                  {mansionDevices.length > 0 && (
                    <>
                      <div className="my-1 border-t border-white/10" />
                      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Chromebooks
                      </div>
                      {mansionDevices.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            openChromebookWindow(d);
                            setWindowMenuOpen(false);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#0A84FF] text-left flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{d.name}</span>
                          <span
                            className={`text-[10px] ${
                              d.online ? 'text-emerald-400' : 'text-zinc-500'
                            }`}
                          >
                            {d.online ? 'Online' : 'Offline'}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* Right: macOS Menu Bar Status Icons */}
        <div className="flex items-center gap-2.5 shrink-0">
          {selfAdmin && (
            <span className="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/10 text-[11px] text-zinc-200 whitespace-nowrap">
              <Shield className="w-3 h-3 text-amber-400" />
              <span>
                {selfAdmin.name} · {selfAdmin.role}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={handleCopyJoinLink}
            title="Copy Phone/Chromebook Join Link"
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-[11px] font-mono text-amber-200 whitespace-nowrap"
          >
            <span>{activeCode}</span>
            {copiedLink ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3 text-zinc-300" />
            )}
          </button>

          {/* Wi-Fi & Honest Sync Status */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setWifiPopoverOpen((v) => !v);
                setAppleMenuOpen(false);
                setControlCenterOpen(false);
              }}
              title="Collector's Network"
              className={`px-1.5 py-0.5 rounded inline-flex items-center gap-1.5 ${
                wsConnected
                  ? 'hover:bg-white/10 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {wsConnected ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-white" />
                  <span className="hidden xl:inline text-[10px] font-mono tabular-nums">
                    Live{wsLatencyMs !== null ? ` · ${wsLatencyMs}ms` : ''}
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[10px] font-medium">Sync Fallback</span>
                </>
              )}
            </button>

            {wifiPopoverOpen && (
              <div className="absolute right-0 top-7 w-64 rounded-2xl bg-zinc-900/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-3.5 text-xs space-y-2.5 z-50">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    {networkInfo?.networkName ?? "Collector's Network"}
                  </span>
                  <span className="font-mono text-amber-300">{activeCode}</span>
                </div>
                <div className="text-[11px] flex items-center justify-between">
                  <span className="text-zinc-400">Sync Channel</span>
                  <span
                    className={
                      wsConnected ? 'text-emerald-400' : 'text-amber-300'
                    }
                  >
                    {wsConnected
                      ? `Live WebSocket${wsLatencyMs !== null ? ` (${wsLatencyMs}ms)` : ''}`
                      : 'HTTP Fallback Polling'}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 flex items-center justify-between">
                  <span>Connected Devices</span>
                  <span className="tabular-nums text-zinc-200">
                    {networkInfo?.onlineMansionCount ?? 0} /{' '}
                    {networkInfo?.totalMansionCount ?? 0}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWifiPopoverOpen(false);
                    openMacApp('pair');
                  }}
                  className="w-full py-1.5 rounded-lg bg-[#0A84FF] text-white text-xs font-medium"
                >
                  Open QR Code to Pair Phone
                </button>
              </div>
            )}
          </div>

          {/* Battery */}
          <div className="hidden md:flex items-center gap-1 text-[11px] text-zinc-200 tabular-nums">
            <span>100%</span>
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
          </div>

          {/* Spotlight Search */}
          <button
            type="button"
            onClick={() => {
              setSpotlightOpen((v) => !v);
              setAppleMenuOpen(false);
              setWifiPopoverOpen(false);
              setControlCenterOpen(false);
            }}
            title="Spotlight Search (Ctrl+K)"
            className="p-1 rounded hover:bg-white/10"
          >
            <Search className="w-3.5 h-3.5 text-white" />
          </button>

          {/* Control Center */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setControlCenterOpen((v) => !v);
                setAppleMenuOpen(false);
                setWifiPopoverOpen(false);
              }}
              title="Control Center"
              className="p-1 rounded hover:bg-white/10"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-white" />
            </button>

            {controlCenterOpen && (
              <div className="absolute right-0 top-7 w-72 rounded-2xl bg-zinc-900/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-3.5 space-y-2.5 z-50 text-xs">
                <div className="font-semibold text-zinc-200">
                  Admin Control Center
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleToggleVoiceIntercom}
                    className={`p-2.5 rounded-xl border text-left space-y-1 ${
                      isTalking
                        ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                        : 'bg-zinc-950/80 border-white/10 text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    <Mic className="w-4 h-4" />
                    <div className="font-medium">
                      {isTalking ? 'Stop Voice' : 'Voice Intercom'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setControlCenterOpen(false);
                      openMacApp('pair');
                    }}
                    className="p-2.5 rounded-xl border border-white/10 bg-zinc-950/80 hover:bg-white/10 text-left space-y-1"
                  >
                    <QrCode className="w-4 h-4 text-amber-300" />
                    <div className="font-medium">Pair Phone</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runRemoteAction(
                        {
                          type: 'lock-screen',
                          locked: true,
                          message: lockMessageInput,
                        },
                        'Locked all devices.'
                      )
                    }
                    className="p-2.5 rounded-xl border border-white/10 bg-zinc-950/80 hover:bg-white/10 text-left space-y-1"
                  >
                    <Lock className="w-4 h-4 text-amber-400" />
                    <div className="font-medium">Lock All</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runRemoteAction(
                        { type: 'unlock-vault' },
                        'Vault unlocked.'
                      )
                    }
                    className="p-2.5 rounded-xl border border-white/10 bg-zinc-950/80 hover:bg-white/10 text-left space-y-1"
                  >
                    <Unlock className="w-4 h-4 text-emerald-400" />
                    <div className="font-medium">Unlock Vault</div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Clock */}
          <span className="text-[11px] font-medium text-white tabular-nums whitespace-nowrap pl-1">
            {macDateStr} &nbsp;{macTimeStr}
          </span>
        </div>
      </header>

      {/* Right-aligned macOS Desktop Icons */}
      <div className="relative z-10 pt-11 pr-4 flex flex-col items-end gap-3 pointer-events-none">
        <button
          type="button"
          onClick={() => openMacApp('finder')}
          className="pointer-events-auto w-24 p-2 rounded-xl hover:bg-white/10 flex flex-col items-center gap-1 text-center"
        >
          <div className="w-11 h-11 rounded-xl bg-zinc-800/80 border border-white/20 flex items-center justify-center shadow-lg">
            <HardDrive className="w-6 h-6 text-zinc-200" />
          </div>
          <span className="text-[11px] font-medium text-white drop-shadow">
            Blackwood HD
          </span>
        </button>

        <button
          type="button"
          onClick={() => openMacApp('pair')}
          className="pointer-events-auto w-24 p-2 rounded-xl hover:bg-white/10 flex flex-col items-center gap-1 text-center"
        >
          <MacAppIcon appId="pair" className="w-11 h-11" />
          <span className="text-[11px] font-medium text-white drop-shadow">
            Pair Phone
          </span>
        </button>

        <button
          type="button"
          onClick={() => openMacApp('monitor')}
          className="pointer-events-auto w-24 p-2 rounded-xl hover:bg-white/10 flex flex-col items-center gap-1 text-center"
        >
          <MacAppIcon appId="monitor" className="w-11 h-11" />
          <span className="text-[11px] font-medium text-white drop-shadow">
            Live Monitor
          </span>
        </button>
      </div>

      {/* Draggable / Resizable macOS Windows */}
      {windows.map((win) => {
        const devMatch = win.id.startsWith('device:')
          ? devices.find((d) => d.id === win.id.slice('device:'.length))
          : null;
        const resolvedWin: MacWindowState = devMatch
          ? {
              ...win,
              title: `${devMatch.name} · Control`,
              subtitle: `${devMatch.group}${devMatch.online ? '' : ' · Offline'}`,
              statusBadge: devMatch.online ? 'online' : 'offline',
            }
          : win;
        return (
          <MacWindow
            key={win.id}
            win={resolvedWin}
            isActive={activeWinId === win.id}
            onFocus={focusMacApp}
            onClose={closeMacApp}
            onMinimize={minimizeMacApp}
            onToggleMaximize={toggleMaximizeMacApp}
            onMove={moveMacApp}
            onResize={resizeMacApp}
          >
            {renderWindowBody(win.id)}
          </MacWindow>
        );
      })}

      {/* Spotlight Search Overlay */}
      {spotlightOpen && (
        <div
          onClick={() => setSpotlightOpen(false)}
          className="fixed inset-0 z-[70] bg-black/35 flex items-start justify-center pt-24 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-zinc-900/92 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
              <Search className="w-5 h-5 text-zinc-400" />
              <input
                type="text"
                autoFocus
                value={spotlightQuery}
                onChange={(e) => setSpotlightQuery(e.target.value)}
                placeholder="Spotlight Search — devices, apps, pairing..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-white/5">
              {spotlightResults.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={r.action}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-[#0A84FF] text-xs group"
                >
                  <span className="font-medium text-white">{r.title}</span>
                  <span className="text-[11px] text-zinc-400 group-hover:text-white/90">
                    {r.meta}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Floating macOS Glass Dock */}
      <footer
        aria-label="macOS Dock"
        className="fixed bottom-2.5 inset-x-0 z-50 flex justify-center px-3 pointer-events-none"
      >
        <div className="pointer-events-auto flex items-end gap-2 px-3 py-2 rounded-2xl bg-zinc-900/65 backdrop-blur-2xl border border-white/15 shadow-[0_16px_45px_rgba(0,0,0,0.75)] overflow-x-auto max-w-full">
          {dockItems.map((item) => {
            const win = windows.find((w) => w.id === item.id);
            const isOpen = Boolean(win?.isOpen);
            return (
              <div key={item.id} className="flex items-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openMacApp(item.id)}
                  title={item.label}
                  className="group relative flex flex-col items-center transition-transform duration-150 hover:-translate-y-1.5 hover:scale-110 focus:outline-none"
                >
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 px-2.5 py-0.5 rounded-md bg-zinc-900/95 border border-white/15 text-[11px] text-white whitespace-nowrap shadow-lg">
                    {item.label}
                  </span>
                  <div className="relative">
                    <MacAppIcon appId={item.id} className="w-11 h-11" />
                    {item.badge !== undefined && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`mt-1 w-1 h-1 rounded-full ${
                      isOpen ? 'bg-white/90' : 'bg-transparent'
                    }`}
                  />
                </button>
                {item.dividerAfter && (
                  <div className="w-px h-9 bg-white/15 mx-0.5 mb-2" />
                )}
              </div>
            );
          })}

          {openDeviceWindows.length > 0 && (
            <>
              {openDeviceWindows.map((dWin) => {
                const dev = devices.find(
                  (d) => d.id === dWin.id.slice('device:'.length)
                );
                const label = dev ? dev.name : dWin.title;
                return (
                  <button
                    key={dWin.id}
                    type="button"
                    onClick={() => focusMacApp(dWin.id)}
                    title={`${label} Window`}
                    className="group relative flex flex-col items-center transition-transform duration-150 hover:-translate-y-1.5 hover:scale-110 shrink-0"
                  >
                    <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 px-2.5 py-0.5 rounded-md bg-zinc-900/95 border border-white/15 text-[11px] text-white whitespace-nowrap shadow-lg">
                      {label}
                    </span>
                    <div className="relative">
                      <MacAppIcon appId={dWin.id} className="w-11 h-11" />
                      {dev?.online && (
                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-zinc-900" />
                      )}
                    </div>
                    <span
                      className={`mt-1 w-1 h-1 rounded-full ${
                        activeWinId === dWin.id ? 'bg-sky-400' : 'bg-white/80'
                      }`}
                    />
                  </button>
                );
              })}
              <div className="w-px h-9 bg-white/15 mx-0.5 mb-2 shrink-0" />
            </>
          )}

          <button
            type="button"
            onClick={() => {
              stopVoiceBroadcast();
              stopAdminPeer();
              onLogout();
            }}
            title="Exit to Entry Portal"
            className="group relative flex flex-col items-center transition-transform duration-150 hover:-translate-y-1.5 hover:scale-110 shrink-0"
          >
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 px-2.5 py-0.5 rounded-md bg-zinc-900/95 border border-white/15 text-[11px] text-white whitespace-nowrap shadow-lg">
              Exit to Portal
            </span>
            <div className="w-11 h-11 rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-zinc-700 to-zinc-900">
              <LogOut className="w-5 h-5 text-amber-300" />
            </div>
            <span className="mt-1 w-1 h-1 rounded-full bg-transparent" />
          </button>
        </div>
      </footer>
    </main>
  );
}
