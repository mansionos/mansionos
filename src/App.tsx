/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Video } from 'lucide-react';
import { AdminCenter, type AdminMediaBus } from './components/admin/AdminCenter';
import { type DesktopToastItem } from './components/os/DesktopToast';
import { type DesktopWindowModel } from './components/os/DesktopWindow';
import { MansionDesktopSurface } from './components/os/MansionDesktopSurface';
import { EntryPortal } from './components/portal/EntryPortal';
import {
  getAssignedAppMeta,
  VALID_ASSIGNED_APP_IDS,
} from './data/assignedAppsData';
import { MirrorProvider } from './state/MirrorContext';
import { useMansionOS } from './state/useMansionOS';
import { useNetworkSession } from './state/useNetworkSession';
import type {
  AnyMansionAppId,
  AppId,
  AssignedAppId,
  MailFolder,
  MansionEmail,
  MansionMirrorPayload,
  NetworkEmail,
  NetworkNotification,
  RemoteCommandAction,
  SnapMode,
  SystemLogEntry,
} from './types/mansion';
import {
  PcmStreamPlayer,
  speakBrowserAnnouncement,
  startMicStreamer,
  type MicStreamerHandle,
} from './utils/liveMedia';
import { playMansionChime } from './utils/sound';

const LIVE_MAIL_OVERRIDES_KEY = 'mansion_live_mail_overrides_v1';
const MEDIA_AUTH_KEY = 'mansion_media_preauthorized_v1';

interface LiveMailOverride {
  isRead?: boolean;
  isFlagged?: boolean;
  folder?: MailFolder;
}

function loadLiveOverrides(): Record<string, LiveMailOverride> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LIVE_MAIL_OVERRIDES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LiveMailOverride>) : {};
  } catch {
    return {};
  }
}

function buildAssignedWindow(
  appId: AssignedAppId,
  indexOffset: number,
  zIndex: number,
  isOpen = false
): DesktopWindowModel {
  const meta = getAssignedAppMeta(appId);
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const taskbarH = 48;
  const availW = Math.max(320, vw - 24);
  const availH = Math.max(320, vh - taskbarH - 20);
  const width = Math.min(meta.defaultSize.width, availW);
  const height = Math.min(meta.defaultSize.height, availH);
  const leftReserve = vw >= 900 ? 156 : 12;
  const maxStartX = Math.max(12, vw - width - 16);
  const x = Math.min(leftReserve + (indexOffset % 5) * 28, maxStartX);
  const y = Math.min(28 + (indexOffset % 5) * 24, Math.max(12, vh - taskbarH - height - 12));
  return {
    id: appId,
    title: meta.title,
    isOpen,
    isMinimized: false,
    snapMode: vw < 768 ? 'maximized' : 'none',
    zIndex,
    x,
    y,
    width,
    height,
  };
}

export default function App() {
  const os = useMansionOS();
  const [assignedWindows, setAssignedWindows] = useState<DesktopWindowModel[]>([]);
  const [activityProgress, setActivityProgress] = useState<Record<string, string>>({});
  const [mirrorValues, setMirrorValues] = useState<Record<string, unknown>>({});
  const [viewportSize, setViewportSize] = useState(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 720 }
  );
  const [remotePointer, setRemotePointer] = useState<{
    xPct: number;
    yPct: number;
    clicking?: boolean;
    label?: string;
  } | null>(null);
  const sharedZRef = useRef<number>(30);
  const suppressMirrorEmitUntilRef = useRef<number>(0);
  const [actionCenterOpen, setActionCenterOpen] = useState(false);
  const [networkPanelOpen, setNetworkPanelOpen] = useState(false);
  const [dimWallpaper, setDimWallpaper] = useState(false);
  const [searchFocusToken, setSearchFocusToken] = useState(0);
  const [toasts, setToasts] = useState<DesktopToastItem[]>([]);
  const [liveOverrides, setLiveOverrides] = useState<
    Record<string, LiveMailOverride>
  >(loadLiveOverrides);
  const [adminLockMessage, setAdminLockMessage] = useState<string | undefined>(
    undefined
  );
  const [incomingVoiceSender, setIncomingVoiceSender] = useState<string | null>(
    null
  );
  const [mediaAuthorized, setMediaAuthorized] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(MEDIA_AUTH_KEY) === 'true';
  });
  const [pendingMediaRequest, setPendingMediaRequest] = useState<{
    camera: boolean;
    mic: boolean;
    adminDeviceId: string;
  } | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [micActive, setMicActive] = useState(false);

  const soundEnabledRef = useRef(os.soundEnabled);
  soundEnabledRef.current = os.soundEnabled;
  const mediaAuthorizedRef = useRef(mediaAuthorized);
  mediaAuthorizedRef.current = mediaAuthorized;

  const voicePlayerRef = useRef<PcmStreamPlayer | null>(null);
  const voiceStopTimerRef = useRef<number | null>(null);
  const adminMediaBusRef = useRef<AdminMediaBus | null>(null);

  // Active Chromebook media capture refs
  const localMediaStreamRef = useRef<MediaStream | null>(null);
  const mansionPeerRef = useRef<RTCPeerConnection | null>(null);
  const mansionFrameTimerRef = useRef<number | null>(null);
  const mansionMicHandleRef = useRef<MicStreamerHandle | null>(null);
  const mediaTargetAdminRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LIVE_MAIL_OVERRIDES_KEY,
        JSON.stringify(liveOverrides)
      );
    } catch {
      // Ignore storage errors
    }
  }, [liveOverrides]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MEDIA_AUTH_KEY, String(mediaAuthorized));
    } catch {
      // Ignore
    }
  }, [mediaAuthorized]);

  useEffect(() => {
    const maxZ = Math.max(
      sharedZRef.current,
      ...os.windows.map((w) => w.zIndex),
      ...assignedWindows.map((w) => w.zIndex)
    );
    sharedZRef.current = maxZ;
  }, [os.windows, assignedWindows]);

  const allocateSharedZ = useCallback(() => {
    const nextZ = sharedZRef.current + 1;
    sharedZRef.current = nextZ;
    os.syncMinZ(nextZ);
    return nextZ;
  }, [os]);

  const openAssignedApp = useCallback(
    (appId: AssignedAppId) => {
      os.setStartMenuOpen(false);
      playMansionChime('open', soundEnabledRef.current);
      const nextZ = allocateSharedZ();
      setAssignedWindows((prev) => {
        const idx = prev.findIndex((w) => w.id === appId);
        if (idx === -1) {
          return [...prev, buildAssignedWindow(appId, prev.length, nextZ, true)];
        }
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
        const isSmall = vw < 768;
        return prev.map((w) => {
          if (w.id !== appId) return w;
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
          return { ...w, isOpen: true, isMinimized: false, zIndex: nextZ };
        });
      });
    },
    [os, allocateSharedZ]
  );

  const focusAssignedWindow = useCallback(
    (id: AnyMansionAppId) => {
      const nextZ = allocateSharedZ();
      setAssignedWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, isMinimized: false, zIndex: nextZ } : w))
      );
    },
    [allocateSharedZ]
  );

  const closeAssignedWindow = useCallback((id: AnyMansionAppId) => {
    setAssignedWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isOpen: false, isMinimized: false } : w))
    );
  }, []);

  const minimizeAssignedWindow = useCallback((id: AnyMansionAppId) => {
    setAssignedWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w))
    );
  }, []);

  const snapAssignedWindow = useCallback(
    (id: AnyMansionAppId, snapMode: SnapMode) => {
      const nextZ = allocateSharedZ();
      setAssignedWindows((prev) =>
        prev.map((w) => {
          if (w.id !== id) return w;
          const nextMode = w.snapMode === snapMode ? 'none' : snapMode;
          return { ...w, snapMode: nextMode, isMinimized: false, zIndex: nextZ };
        })
      );
    },
    [allocateSharedZ]
  );

  const moveAssignedWindow = useCallback((id: AnyMansionAppId, x: number, y: number) => {
    setAssignedWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, x, y, snapMode: 'none' } : w))
    );
  }, []);

  const resizeAssignedWindow = useCallback(
    (id: AnyMansionAppId, width: number, height: number) => {
      setAssignedWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, width, height, snapMode: 'none' } : w))
      );
    },
    []
  );

  const minimizeAllAssignedWindows = useCallback(() => {
    setAssignedWindows((prev) =>
      prev.map((w) => (w.isOpen ? { ...w, isMinimized: true } : w))
    );
  }, []);

  const handleAssignedProgress = useCallback(
    (appId: AssignedAppId, statusLabel: string) => {
      setActivityProgress((prev) =>
        prev[appId] === statusLabel ? prev : { ...prev, [appId]: statusLabel }
      );
    },
    []
  );

  const pushToast = useCallback((toast: DesktopToastItem) => {
    setToasts((prev) => [toast, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 9000);
  }, []);

  const stopChromebookMediaStream = useCallback(() => {
    if (mansionFrameTimerRef.current !== null) {
      window.clearInterval(mansionFrameTimerRef.current);
      mansionFrameTimerRef.current = null;
    }
    if (mansionMicHandleRef.current) {
      mansionMicHandleRef.current.stop();
      mansionMicHandleRef.current = null;
    }
    if (mansionPeerRef.current) {
      mansionPeerRef.current.close();
      mansionPeerRef.current = null;
    }
    if (localMediaStreamRef.current) {
      localMediaStreamRef.current.getTracks().forEach((t) => t.stop());
      localMediaStreamRef.current = null;
    }
    mediaTargetAdminRef.current = null;
    setCameraActive(false);
    setMicActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopChromebookMediaStream();
      voicePlayerRef.current?.dispose();
    };
  }, [stopChromebookMediaStream]);

  const sendWsMessageRef = useRef<
    (type: string, data: Record<string, unknown>) => void
  >(() => {});

  const startChromebookMediaStream = useCallback(
    async (req: { camera: boolean; mic: boolean; adminDeviceId: string }) => {
      stopChromebookMediaStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        pushToast({
          id: `media-err-${Date.now()}`,
          kind: 'security-alert',
          severity: 'Warning',
          title: 'Camera / Mic Unavailable',
          message: 'This Chromebook browser blocked camera/microphone access.',
        });
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: req.camera
            ? { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15 } }
            : false,
          audio: req.mic
            ? {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : false,
        });

        localMediaStreamRef.current = stream;
        mediaTargetAdminRef.current = req.adminDeviceId;
        setCameraActive(stream.getVideoTracks().length > 0);
        setMicActive(stream.getAudioTracks().length > 0);
        os.appendLog(
          'Network',
          'Info',
          'Live Chromebook camera/microphone stream connected to Admin Center.'
        );

        // 1) Start WebRTC PeerConnection as primary ultra-low-latency path
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });
        mansionPeerRef.current = pc;

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        pc.onicecandidate = (ev) => {
          if (ev.candidate && mediaTargetAdminRef.current) {
            sendWsMessageRef.current('rtc:signal', {
              toDeviceId: mediaTargetAdminRef.current,
              payload: { type: 'candidate', candidate: ev.candidate },
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWsMessageRef.current('rtc:signal', {
          toDeviceId: req.adminDeviceId,
          payload: { type: 'offer', sdp: offer },
        });

        // 2) Fallback JPEG + PCM WebSocket relay if WebRTC doesn't connect directly
        let hiddenVideo: HTMLVideoElement | null = null;
        let canvas: HTMLCanvasElement | null = null;
        if (stream.getVideoTracks().length > 0) {
          hiddenVideo = document.createElement('video');
          hiddenVideo.muted = true;
          hiddenVideo.playsInline = true;
          hiddenVideo.srcObject = stream;
          void hiddenVideo.play().catch(() => {});
          canvas = document.createElement('canvas');
          canvas.width = 480;
          canvas.height = 270;
        }

        if (stream.getAudioTracks().length > 0) {
          const audioOnlyStream = new MediaStream(stream.getAudioTracks());
          mansionMicHandleRef.current = await startMicStreamer({
            stream: audioOnlyStream,
            onChunk: (pcmBase64, sampleRate) => {
              if (
                mansionPeerRef.current?.connectionState === 'connected' ||
                !mediaTargetAdminRef.current
              ) {
                return;
              }
              sendWsMessageRef.current('media:audio', {
                toDeviceId: mediaTargetAdminRef.current,
                pcmBase64,
                sampleRate,
              });
            },
          });
        }

        mansionFrameTimerRef.current = window.setInterval(() => {
          if (
            !hiddenVideo ||
            !canvas ||
            !mediaTargetAdminRef.current ||
            mansionPeerRef.current?.connectionState === 'connected'
          ) {
            return;
          }
          if (hiddenVideo.readyState < 2) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(hiddenVideo, 0, 0, canvas.width, canvas.height);
          const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.6);
          sendWsMessageRef.current('media:frame', {
            toDeviceId: mediaTargetAdminRef.current,
            jpegDataUrl,
          });
        }, 200);
      } catch {
        stopChromebookMediaStream();
        pushToast({
          id: `media-denied-${Date.now()}`,
          kind: 'security-alert',
          severity: 'Warning',
          title: 'Permission Declined',
          message: 'Camera/microphone permission was declined in Chrome.',
        });
      }
    },
    [stopChromebookMediaStream, pushToast, os]
  );

  const handleMailReceived = useCallback(
    (email: NetworkEmail) => {
      if (email.fromRole !== 'admin') return;
      playMansionChime('open', soundEnabledRef.current);
      pushToast({
        id: `toast-${email.id}-${Date.now()}`,
        kind: 'mail',
        title: `New Mail · ${email.sender}`,
        message: email.subject,
        openApp: 'mansion-mail',
        itemId: email.id,
      });
    },
    [pushToast]
  );

  const handleNotificationReceived = useCallback(
    (notif: NetworkNotification) => {
      const isAlert =
        notif.kind === 'security-alert' || notif.severity === 'Critical';
      playMansionChime(isAlert ? 'alert' : 'open', soundEnabledRef.current);
      pushToast({
        id: `toast-${notif.id}-${Date.now()}`,
        kind: notif.kind,
        severity: notif.severity,
        title: notif.title,
        message: notif.message,
        openApp:
          notif.openApp ??
          (notif.kind === 'security-alert' ? 'security-center' : 'mansion-mail'),
        networkNotificationId: notif.id,
      });
    },
    [pushToast]
  );

  const handleRemoteCommand = useCallback(
    (action: RemoteCommandAction) => {
      switch (action.type) {
        case 'open-app':
          os.setIsLocked(false);
          os.openApp(action.appId);
          os.appendLog(
            'Control',
            'Info',
            `Admin opened ${action.appId} on this terminal.`
          );
          break;
        case 'open-assigned-app':
          os.setIsLocked(false);
          openAssignedApp(action.appId);
          os.appendLog(
            'Control',
            'Info',
            `Admin launched assigned app ${getAssignedAppMeta(action.appId).title} on this terminal.`
          );
          break;
        case 'minimize-all':
          os.minimizeAllWindows();
          minimizeAllAssignedWindows();
          break;
        case 'lock-screen':
          setAdminLockMessage(
            action.locked
              ? action.message || 'Session paused by Event Administrator'
              : undefined
          );
          os.setIsLocked(action.locked);
          break;
        case 'reset-session':
          os.resetSession();
          setAdminLockMessage(undefined);
          setAssignedWindows((prev) =>
            prev.map((w) => ({ ...w, isOpen: false, isMinimized: false }))
          );
          setActivityProgress({});
          break;
        case 'unlock-vault':
          os.forceUnlockVault();
          pushToast({
            id: `vault-unlock-${Date.now()}`,
            kind: 'story-event',
            severity: 'Warning',
            title: 'Subterranean Vault Unsealed',
            message:
              'Override seal released. Open File Explorer -> Locked Vault.',
            openApp: 'file-explorer',
          });
          break;
        case 'set-sound':
          os.setSoundEnabled(action.enabled);
          break;
        case 'spoken-announcement':
          speakBrowserAnnouncement(action.text);
          pushToast({
            id: `voice-say-${Date.now()}`,
            kind: 'notification',
            severity: 'Info',
            title: `Voice Announcement · ${action.senderName}`,
            message: action.text,
          });
          os.appendLog('Intercom', 'Info', `${action.senderName}: ${action.text}`);
          break;
        case 'media-request':
          if (mediaAuthorizedRef.current) {
            void startChromebookMediaStream(action);
          } else {
            playMansionChime('alert', soundEnabledRef.current);
            setPendingMediaRequest({
              camera: action.camera,
              mic: action.mic,
              adminDeviceId: action.adminDeviceId,
            });
          }
          break;
        case 'media-stop':
          setPendingMediaRequest(null);
          stopChromebookMediaStream();
          break;
      }
    },
    [
      os,
      pushToast,
      openAssignedApp,
      minimizeAllAssignedWindows,
      startChromebookMediaStream,
      stopChromebookMediaStream,
    ]
  );

  const handleVoiceStart = useCallback((_fromId: string, senderName: string) => {
    setIncomingVoiceSender(senderName || 'Event Administrator');
    if (!voicePlayerRef.current) {
      voicePlayerRef.current = new PcmStreamPlayer();
    }
    voicePlayerRef.current.reset();
    if (voiceStopTimerRef.current !== null) {
      window.clearTimeout(voiceStopTimerRef.current);
    }
    voiceStopTimerRef.current = window.setTimeout(() => {
      setIncomingVoiceSender(null);
    }, 15000);
  }, []);

  const handleVoiceChunk = useCallback(
    (_fromId: string, pcmBase64: string, sampleRate: number) => {
      if (!voicePlayerRef.current) {
        voicePlayerRef.current = new PcmStreamPlayer();
      }
      voicePlayerRef.current.playChunk(pcmBase64, sampleRate);
      if (voiceStopTimerRef.current !== null) {
        window.clearTimeout(voiceStopTimerRef.current);
      }
      voiceStopTimerRef.current = window.setTimeout(() => {
        setIncomingVoiceSender(null);
      }, 2500);
    },
    []
  );

  const handleVoiceStop = useCallback(() => {
    if (voiceStopTimerRef.current !== null) {
      window.clearTimeout(voiceStopTimerRef.current);
    }
    setIncomingVoiceSender(null);
  }, []);

  const handleRtcSignal = useCallback(
    async (fromDeviceId: string, rawPayload: unknown) => {
      if (!rawPayload || typeof rawPayload !== 'object') return;
      const payload = rawPayload as {
        type?: string;
        sdp?: RTCSessionDescriptionInit;
        candidate?: RTCIceCandidateInit;
      };

      // Admin side handles signal via AdminMediaBus
      if (adminMediaBusRef.current) {
        await adminMediaBusRef.current.onRtcSignal(fromDeviceId, payload);
        return;
      }

      // Chromebook side handles answer & ice candidates
      const pc = mansionPeerRef.current;
      if (!pc) return;
      try {
        if (payload.type === 'answer' && payload.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        } else if (payload.type === 'candidate' && payload.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        }
      } catch {
        // Ignore ICE race
      }
    },
    []
  );

  const handleMediaFrame = useCallback(
    (fromDeviceId: string, jpegDataUrl: string) => {
      adminMediaBusRef.current?.onMediaFrame(fromDeviceId, jpegDataUrl);
    },
    []
  );

  const handleMediaAudio = useCallback(
    (fromDeviceId: string, pcmBase64: string, sampleRate: number) => {
      adminMediaBusRef.current?.onMediaAudio(fromDeviceId, pcmBase64, sampleRate);
    },
    []
  );

  const handleControlMirrorReceived = useCallback(
    (mirror: MansionMirrorPayload) => {
      suppressMirrorEmitUntilRef.current = Date.now() + 450;
      os.applyMirrorOsState(mirror.os);
      if (Array.isArray(mirror.os.assignedWindows)) {
        setAssignedWindows(mirror.os.assignedWindows);
      }
      if (mirror.os.activityProgress) {
        setActivityProgress(mirror.os.activityProgress);
      }
      setActionCenterOpen(Boolean(mirror.os.actionCenterOpen));
      setNetworkPanelOpen(Boolean(mirror.os.networkPanelOpen));
      setDimWallpaper(Boolean(mirror.os.dimWallpaper));
      setMirrorValues(mirror.appUi ?? {});
    },
    [os]
  );

  const handleControlPointerReceived = useCallback(
    (pointer: { xPct: number; yPct: number; clicking?: boolean; label?: string }) => {
      setRemotePointer(pointer);
    },
    []
  );

  const net = useNetworkSession({
    onMailReceived: handleMailReceived,
    onNotificationReceived: handleNotificationReceived,
    onRemoteCommand: handleRemoteCommand,
    onVoiceStart: handleVoiceStart,
    onVoiceChunk: handleVoiceChunk,
    onVoiceStop: handleVoiceStop,
    onRtcSignal: handleRtcSignal,
    onMediaFrame: handleMediaFrame,
    onMediaAudio: handleMediaAudio,
    onControlMirrorReceived: handleControlMirrorReceived,
    onControlPointerReceived: handleControlPointerReceived,
  });

  sendWsMessageRef.current = net.sendWsMessage;
  const selfControlSession = net.snapshot?.selfDevice?.controlSession ?? null;

  useEffect(() => {
    if (!selfControlSession) {
      setRemotePointer(null);
    }
  }, [selfControlSession]);

  useEffect(() => {
    const onResize = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const enabledAssignedAppIds = useMemo<AssignedAppId[]>(
    () =>
      (net.snapshot?.selfDevice?.assignedApps ?? [])
        .filter((a) => a.enabled)
        .map((a) => a.appId),
    [net.snapshot?.selfDevice?.assignedApps]
  );

  // Automatically sync dynamic assigned windows whenever Admin deploys/disables/removes apps
  useEffect(() => {
    setAssignedWindows((prev) => {
      const enabledSet = new Set(enabledAssignedAppIds);
      const kept = prev.filter((w) => enabledSet.has(w.id as AssignedAppId));
      const existingIds = new Set(kept.map((w) => w.id));
      const additions: DesktopWindowModel[] = [];
      enabledAssignedAppIds.forEach((appId, idx) => {
        if (!existingIds.has(appId)) {
          additions.push(buildAssignedWindow(appId, kept.length + idx, 18, false));
        }
      });
      return additions.length === 0 && kept.length === prev.length
        ? prev
        : [...kept, ...additions];
    });
  }, [enabledAssignedAppIds]);

  const visibleAssignedWindows = useMemo(
    () =>
      assignedWindows.filter((w) =>
        enabledAssignedAppIds.includes(w.id as AssignedAppId)
      ),
    [assignedWindows, enabledAssignedAppIds]
  );

  const unifiedActiveWindowId = useMemo<AnyMansionAppId | null>(() => {
    const allOpen = [...os.windows, ...visibleAssignedWindows].filter(
      (w) => w.isOpen && !w.isMinimized
    );
    if (allOpen.length === 0) return null;
    return allOpen.sort((a, b) => b.zIndex - a.zIndex)[0].id;
  }, [os.windows, visibleAssignedWindows]);

  const toggleAssignedWindow = useCallback(
    (appId: AssignedAppId) => {
      const target = visibleAssignedWindows.find((w) => w.id === appId);
      if (!target || !target.isOpen) {
        openAssignedApp(appId);
        return;
      }
      if (!target.isMinimized && unifiedActiveWindowId === appId) {
        minimizeAssignedWindow(appId);
      } else {
        focusAssignedWindow(appId);
      }
    },
    [
      visibleAssignedWindows,
      unifiedActiveWindowId,
      openAssignedApp,
      minimizeAssignedWindow,
      focusAssignedWindow,
    ]
  );

  const handleToggleCoreTaskbarWindow = useCallback(
    (appId: AppId) => {
      const target = os.windows.find((w) => w.id === appId);
      if (!target || !target.isOpen) {
        os.openApp(appId);
        return;
      }
      if (!target.isMinimized && unifiedActiveWindowId === appId) {
        os.minimizeWindow(appId);
      } else {
        os.focusWindow(appId);
      }
    },
    [os, unifiedActiveWindowId]
  );

  // Report MansionOS desktop runtime state to server so Admin sees active windows, assigned apps & progress
  const openAppIdsKey = os.windows
    .filter((w) => w.isOpen && !w.isMinimized)
    .map((w) => w.id)
    .join(',');

  const openAssignedIdsKey = visibleAssignedWindows
    .filter((w) => w.isOpen && !w.isMinimized)
    .map((w) => w.id)
    .join(',');

  const activityProgressKey = JSON.stringify(activityProgress);

  useEffect(() => {
    if (!net.isAuthenticated || net.role !== 'mansion' || !net.wsConnected) {
      return;
    }
    const openApps = openAppIdsKey ? (openAppIdsKey.split(',') as AppId[]) : [];
    const openAssignedApps = openAssignedIdsKey
      ? (openAssignedIdsKey.split(',') as AssignedAppId[])
      : [];
    const activeAssignedApp =
      unifiedActiveWindowId &&
      VALID_ASSIGNED_APP_IDS.includes(unifiedActiveWindowId as AssignedAppId)
        ? (unifiedActiveWindowId as AssignedAppId)
        : null;
    const activeCoreApp =
      unifiedActiveWindowId && !activeAssignedApp
        ? (unifiedActiveWindowId as AppId)
        : null;

    net.reportMansionRuntime({
      activeApp: activeCoreApp,
      openApps,
      activeAssignedApp,
      openAssignedApps,
      activityProgress: JSON.parse(activityProgressKey) as Record<string, string>,
      isLocked: os.isLocked,
      vaultUnlocked: os.vaultUnlocked,
      cameraActive,
      micActive,
      mediaAuthorized,
    });
  }, [
    net.isAuthenticated,
    net.role,
    net.wsConnected,
    net.reportMansionRuntime,
    unifiedActiveWindowId,
    openAppIdsKey,
    openAssignedIdsKey,
    activityProgressKey,
    os.isLocked,
    os.vaultUnlocked,
    cameraActive,
    micActive,
    mediaAuthorized,
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selfControlSession) return;
      if (e.key === 'Escape') {
        os.setStartMenuOpen(false);
        setActionCenterOpen(false);
        setNetworkPanelOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [os.setStartMenuOpen, selfControlSession]);

  // Emit full live MansionOS desktop + inside-app mirror state to Admin Center
  const mirrorPayload = useMemo<MansionMirrorPayload>(
    () => ({
      viewport: viewportSize,
      os: {
        windows: os.windows,
        assignedWindows: visibleAssignedWindows,
        startMenuOpen: os.startMenuOpen,
        actionCenterOpen,
        networkPanelOpen,
        isLocked: os.isLocked,
        dimWallpaper,
        vaultUnlocked: os.vaultUnlocked,
        launchContext: os.launchContext,
        decryptedFileIds: os.decryptedFileIds,
        unlockedDiaryIds: os.unlockedDiaryIds,
        zones: os.zones,
        bookmarkedRecords: os.bookmarkedRecords,
        archiveNotes: os.archiveNotes,
        diaryNotes: os.diaryNotes,
        activityProgress,
      },
      appUi: mirrorValues,
      updatedAt: Date.now(),
    }),
    [
      viewportSize,
      os.windows,
      visibleAssignedWindows,
      os.startMenuOpen,
      actionCenterOpen,
      networkPanelOpen,
      os.isLocked,
      dimWallpaper,
      os.vaultUnlocked,
      os.launchContext,
      os.decryptedFileIds,
      os.unlockedDiaryIds,
      os.zones,
      os.bookmarkedRecords,
      os.archiveNotes,
      os.diaryNotes,
      activityProgress,
      mirrorValues,
    ]
  );

  useEffect(() => {
    if (!net.isAuthenticated || net.role !== 'mansion') return;
    if (selfControlSession || Date.now() < suppressMirrorEmitUntilRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      net.sendMirrorState({
        ...mirrorPayload,
        updatedAt: Date.now(),
      });
    }, 90);
    return () => window.clearTimeout(timer);
  }, [
    net.isAuthenticated,
    net.role,
    net.wsConnected,
    net.sendMirrorState,
    selfControlSession,
    mirrorPayload,
  ]);

  const mergedEmails = useMemo<MansionEmail[]>(() => {
    const liveMessages = net.snapshot?.messages ?? [];
    const seenIds = new Set<string>();
    const liveConverted: MansionEmail[] = [];

    for (const msg of liveMessages) {
      if (seenIds.has(msg.id)) continue;
      seenIds.add(msg.id);
      const ov = liveOverrides[msg.id];
      const defaultFolder: MailFolder =
        msg.fromRole === 'mansion' && msg.fromDeviceId === net.deviceId
          ? 'sent'
          : 'inbox';
      const defaultRead =
        msg.fromRole === 'mansion' ||
        msg.readByDeviceIds.includes(net.deviceId);

      liveConverted.push({
        id: msg.id,
        folder: ov?.folder ?? defaultFolder,
        sender: msg.sender,
        senderRole: msg.senderRole,
        senderAddress: msg.senderAddress,
        recipient: msg.recipientLabel,
        subject: msg.subject,
        timestamp: msg.timestamp,
        preview: msg.preview,
        body: msg.body,
        isRead: ov?.isRead ?? defaultRead,
        isFlagged: ov?.isFlagged ?? false,
        isLiveAdminMessage: msg.fromRole === 'admin',
        targetLabel: msg.fromRole === 'admin' ? msg.recipientLabel : undefined,
      });
    }

    const localFiltered = os.emails.filter((e) => !seenIds.has(e.id));
    return [...liveConverted, ...localFiltered];
  }, [net.snapshot?.messages, net.deviceId, liveOverrides, os.emails]);

  const unreadEmailCount = useMemo(
    () => mergedEmails.filter((e) => e.folder === 'inbox' && !e.isRead).length,
    [mergedEmails]
  );

  const activeLiveNotifications = useMemo(
    () =>
      (net.snapshot?.notifications ?? []).filter(
        (n) => !n.acknowledgedByDeviceIds.includes(net.deviceId)
      ),
    [net.snapshot?.notifications, net.deviceId]
  );

  const totalAlertCount = useMemo(
    () =>
      os.alertCount +
      activeLiveNotifications.filter(
        (n) => n.kind === 'security-alert' || n.severity === 'Critical'
      ).length,
    [os.alertCount, activeLiveNotifications]
  );

  const mergedLogs = useMemo<SystemLogEntry[]>(() => {
    const liveLogs: SystemLogEntry[] = (net.snapshot?.notifications ?? []).map(
      (n) => ({
        id: `net-log-${n.id}`,
        timestamp: new Date(n.createdAt)
          .toISOString()
          .replace('T', ' ')
          .slice(0, 19),
        source: n.kind === 'security-alert' ? 'Security' : 'Network',
        severity: n.severity,
        message: n.title,
        detail: n.message,
      })
    );
    return [...liveLogs, ...os.logs];
  }, [net.snapshot?.notifications, os.logs]);

  const handleMarkEmailRead = useCallback(
    (emailId: string, isRead: boolean) => {
      if (emailId.startsWith('net-mail-')) {
        setLiveOverrides((prev) => ({
          ...prev,
          [emailId]: { ...prev[emailId], isRead },
        }));
        if (isRead) {
          void net.acknowledgeMessage(emailId);
        }
        return;
      }
      os.markEmailRead(emailId, isRead);
    },
    [net, os]
  );

  const handleToggleEmailFlag = useCallback(
    (emailId: string) => {
      if (emailId.startsWith('net-mail-')) {
        setLiveOverrides((prev) => ({
          ...prev,
          [emailId]: {
            ...prev[emailId],
            isFlagged: !(prev[emailId]?.isFlagged ?? false),
          },
        }));
        return;
      }
      os.toggleEmailFlag(emailId);
    },
    [os]
  );

  const handleMoveEmailFolder = useCallback(
    (emailId: string, folder: MailFolder) => {
      if (emailId.startsWith('net-mail-')) {
        setLiveOverrides((prev) => ({
          ...prev,
          [emailId]: { ...prev[emailId], folder },
        }));
        return;
      }
      os.moveEmailToFolder(emailId, folder);
    },
    [os]
  );

  const handleSendEmail = useCallback(
    (recipient: string, subject: string, body: string, asDraft = false) => {
      if (asDraft || !net.isAuthenticated) {
        return os.sendEmail(recipient, subject, body, asDraft);
      }
      playMansionChime('open', os.soundEnabled);
      void net
        .sendMansionMail(recipient, subject, body)
        .then((res) => {
          const emailId = (res as { email?: { id?: string } })?.email?.id;
          if (emailId) {
            os.setLaunchContext((prev) => ({
              ...prev,
              selectedEmailId: emailId,
            }));
          }
        })
        .catch(() => {
          os.sendEmail(recipient, subject, body, false);
        });
      return 'pending-network-mail';
    },
    [net, os]
  );

  // Unified Entry Portal gate
  if (!net.isAuthenticated) {
    return (
      <EntryPortal
        authLoading={net.authLoading}
        authRevokedMessage={net.authRevokedMessage}
        authStatus={net.authStatus}
        connectionCode={net.connectionCode}
        savedDeviceName={net.savedDeviceName}
        onCreateConnection={net.createConnection}
        onSetupInitialPins={net.setupInitialPins}
        onVerifyPin={net.verifyPin}
      />
    );
  }

  // Event Administrator Control Dashboard
  if (net.role === 'admin') {
    return (
      <AdminCenter
        snapshot={net.snapshot}
        authStatus={net.authStatus}
        wsConnected={net.wsConnected}
        wsLatencyMs={net.wsLatencyMs}
        liveMirrorStates={net.liveMirrorStates}
        adminDeviceId={net.deviceId}
        onLogout={() => {
          net.logout();
        }}
        onCreateConnection={net.createConnection}
        onSwitchConnection={net.verifyPin}
        onStandardizeConnection={net.adminStandardizeConnection}
        onDeleteConnection={net.adminDeleteConnection}
        onSendEmail={net.adminSendEmail}
        onSendNotification={net.adminSendNotification}
        onScheduleEvent={net.adminScheduleEvent}
        onCancelScheduled={net.adminCancelScheduled}
        onUpdateDevice={net.adminUpdateDevice}
        onRemoveDevice={net.adminRemoveDevice}
        onToggleDeviceLock={net.adminToggleDeviceLock}
        onToggleTakeover={net.adminToggleTakeover}
        onSendControlMirror={net.sendControlMirror}
        onSendControlPointer={net.sendControlPointer}
        onAddGroup={net.adminAddGroup}
        onUpdatePins={net.adminUpdatePins}
        onSendRemoteCommand={net.adminSendRemoteCommand}
        onCreateAdmin={net.adminCreateAdmin}
        onUpdateAdmin={net.adminUpdateAdmin}
        onRemoveAdmin={net.adminRemoveAdmin}
        onAssignApps={net.adminAssignApps}
        onSaveCollection={net.adminSaveCollection}
        onDeleteCollection={net.adminDeleteCollection}
        onReportFocus={net.reportAdminFocus}
        onSendWsMessage={net.sendWsMessage}
        registerMediaBus={(bus) => {
          adminMediaBusRef.current = bus;
        }}
      />
    );
  }

  const activeNetworkInfo =
    net.snapshot?.networkInfo ?? net.authStatus?.networkInfo ?? null;

  return (
    <MirrorProvider
      readOnly={Boolean(selfControlSession)}
      externalValues={mirrorValues}
      onValuesChange={(next) => {
        if (selfControlSession) return;
        setMirrorValues(next);
      }}
    >
      <MansionDesktopSurface
        lockedByControlSession={selfControlSession}
        remotePointer={selfControlSession ? remotePointer : null}
        windows={os.windows}
        assignedWindows={visibleAssignedWindows}
        assignedApps={enabledAssignedAppIds}
        startMenuOpen={os.startMenuOpen}
        actionCenterOpen={actionCenterOpen}
        networkPanelOpen={networkPanelOpen}
        isLocked={os.isLocked}
        adminLockMessage={adminLockMessage}
        dimWallpaper={dimWallpaper}
        soundEnabled={os.soundEnabled}
        wsConnected={net.wsConnected}
        wsLatencyMs={net.wsLatencyMs}
        searchFocusToken={searchFocusToken}
        cameraActive={cameraActive}
        micActive={micActive}
        mediaAuthorized={mediaAuthorized}
        incomingVoiceSender={incomingVoiceSender}
        files={os.files}
        decryptedFileIds={os.decryptedFileIds}
        vaultUnlocked={os.vaultUnlocked}
        emails={mergedEmails}
        unreadEmailCount={unreadEmailCount}
        cameras={os.cameras}
        zones={os.zones}
        alertCount={totalAlertCount}
        archiveRecords={os.archiveRecords}
        bookmarkedRecords={os.bookmarkedRecords}
        archiveNotes={os.archiveNotes}
        diaryEntries={os.diaryEntries}
        unlockedDiaryIds={os.unlockedDiaryIds}
        diaryNotes={os.diaryNotes}
        logs={mergedLogs}
        recentItems={os.recentItemLabels}
        launchContext={os.launchContext}
        toasts={toasts}
        liveNotifications={activeLiveNotifications}
        networkInfo={activeNetworkInfo}
        selfDevice={net.snapshot?.selfDevice ?? null}
        devices={net.snapshot?.devices ?? []}
        onOpenApp={os.openApp}
        onOpenAssignedApp={openAssignedApp}
        onFocusWindow={(id) => {
          if (VALID_ASSIGNED_APP_IDS.includes(id as AssignedAppId)) {
            focusAssignedWindow(id);
          } else {
            os.focusWindow(id as AppId);
          }
        }}
        onCloseWindow={(id) => {
          if (VALID_ASSIGNED_APP_IDS.includes(id as AssignedAppId)) {
            closeAssignedWindow(id);
          } else {
            os.closeWindow(id as AppId);
          }
        }}
        onMinimizeWindow={(id) => {
          if (VALID_ASSIGNED_APP_IDS.includes(id as AssignedAppId)) {
            minimizeAssignedWindow(id);
          } else {
            os.minimizeWindow(id as AppId);
          }
        }}
        onSnapWindow={(id, mode) => {
          if (VALID_ASSIGNED_APP_IDS.includes(id as AssignedAppId)) {
            snapAssignedWindow(id, mode);
          } else {
            os.snapWindow(id as AppId, mode);
          }
        }}
        onMoveWindow={(id, x, y) => {
          if (VALID_ASSIGNED_APP_IDS.includes(id as AssignedAppId)) {
            moveAssignedWindow(id, x, y);
          } else {
            os.moveWindow(id as AppId, x, y);
          }
        }}
        onResizeWindow={(id, w, h) => {
          if (VALID_ASSIGNED_APP_IDS.includes(id as AssignedAppId)) {
            resizeAssignedWindow(id, w, h);
          } else {
            os.resizeWindow(id as AppId, w, h);
          }
        }}
        onToggleCoreTaskbarWindow={handleToggleCoreTaskbarWindow}
        onToggleAssignedTaskbarWindow={toggleAssignedWindow}
        onShowDesktop={() => {
          os.minimizeAllWindows();
          minimizeAllAssignedWindows();
        }}
        onToggleStartMenu={() => {
          setActionCenterOpen(false);
          setNetworkPanelOpen(false);
          os.setStartMenuOpen((prev) => !prev);
        }}
        onCloseStartMenu={() => os.setStartMenuOpen(false)}
        onOpenSearch={() => {
          setActionCenterOpen(false);
          setNetworkPanelOpen(false);
          os.setStartMenuOpen(true);
          setSearchFocusToken((t) => t + 1);
        }}
        onToggleActionCenter={() => {
          os.setStartMenuOpen(false);
          setNetworkPanelOpen(false);
          setActionCenterOpen((prev) => !prev);
        }}
        onCloseActionCenter={() => setActionCenterOpen(false)}
        onToggleNetworkPanel={() => {
          os.setStartMenuOpen(false);
          setActionCenterOpen(false);
          setNetworkPanelOpen((prev) => !prev);
        }}
        onCloseNetworkPanel={() => setNetworkPanelOpen(false)}
        onToggleSound={os.toggleSound}
        onToggleDimWallpaper={() => setDimWallpaper((d) => !d)}
        onSetLocked={(locked) => {
          if (!locked) setAdminLockMessage(undefined);
          os.setIsLocked(locked);
        }}
        onLogout={() => {
          stopChromebookMediaStream();
          net.logout();
        }}
        onResetSession={os.resetSession}
        onSwitchToStandardConnection={() => {
          const standardCode =
            activeNetworkInfo?.standardConnectionCode || 'MAIN';
          stopChromebookMediaStream();
          net.setConnectionCode(standardCode);
          net.logout();
        }}
        onDecryptFile={os.decryptFile}
        onMarkEmailRead={handleMarkEmailRead}
        onToggleEmailFlag={handleToggleEmailFlag}
        onMoveEmailFolder={handleMoveEmailFolder}
        onSendEmail={handleSendEmail}
        onToggleZoneLock={os.toggleZoneLock}
        onAcknowledgeConservatory={os.acknowledgeConservatoryAlert}
        onCaptureSnapshot={os.captureCameraSnapshot}
        onToggleBookmarkRecord={os.toggleBookmarkRecord}
        onSaveArchiveNote={os.saveArchiveNote}
        onUnlockDiaryEntry={os.unlockDiaryEntry}
        onSaveDiaryNote={os.saveDiaryNote}
        onPushRecent={os.pushRecentItem}
        onAssignedProgress={handleAssignedProgress}
        onDismissToast={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
        onActivateToast={(toast) => {
          setToasts((prev) => prev.filter((t) => t.id !== toast.id));
          if (toast.networkNotificationId) {
            void net.acknowledgeNotification(toast.networkNotificationId);
          }
          if (toast.openApp === 'mansion-mail' && toast.itemId) {
            os.openApp('mansion-mail', { selectedEmailId: toast.itemId });
            void net.acknowledgeMessage(toast.itemId);
          } else if (toast.openApp) {
            os.openApp(toast.openApp);
          }
        }}
        onAcknowledgeNotification={(id) => void net.acknowledgeNotification(id)}
        onToggleMediaAuthorized={() => setMediaAuthorized((v) => !v)}
        onStopMediaStream={stopChromebookMediaStream}
      />

      {/* Explicit Chromebook Camera & Microphone Permission Prompt */}
      {pendingMediaRequest && (
        <div className="fixed inset-0 z-[260] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-zinc-900 border border-amber-500/45 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-amber-500/40 flex items-center justify-center shrink-0">
                {pendingMediaRequest.camera ? (
                  <Video className="w-5 h-5 text-amber-400" />
                ) : (
                  <Mic className="w-5 h-5 text-amber-400" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Admin Camera &amp; Microphone Request
                </h2>
                <p className="text-xs text-zinc-400">
                  Event Administrator requests live audio/video monitoring.
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-zinc-300">
              Allowing this lets the Event Administrator view your Chromebook&apos;s{' '}
              {pendingMediaRequest.camera ? 'camera' : ''}
              {pendingMediaRequest.camera && pendingMediaRequest.mic
                ? ' and '
                : ''}
              {pendingMediaRequest.mic ? 'microphone' : ''} in real time. You can
              stop sharing anytime from the taskbar.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingMediaRequest(null)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => {
                  const req = pendingMediaRequest;
                  setPendingMediaRequest(null);
                  setMediaAuthorized(true);
                  void startChromebookMediaStream(req);
                }}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-zinc-950"
              >
                Allow &amp; Share Live
              </button>
            </div>
          </div>
        </div>
      )}
    </MirrorProvider>
  );
}
