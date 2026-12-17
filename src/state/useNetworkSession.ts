import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AdminPermissions,
  AdminTierRole,
  AssignedAppId,
  AuthRole,
  AuthStatusResponse,
  DeviceControlSession,
  DeviceRuntimeState,
  LogSeverity,
  MansionMirrorPayload,
  NetworkEmail,
  NetworkNotification,
  NetworkSnapshot,
  RemoteCommandAction,
  TargetScope,
} from '../types/mansion';

const MANSION_DEVICE_ID_KEY = 'mansion_os_device_id_mansion';
const ADMIN_DEVICE_ID_KEY = 'mansion_os_device_id_admin';
const DEVICE_NAME_KEY = 'mansion_os_device_name';
const CONNECTION_CODE_KEY = 'mansion_os_connection_code';

function getOrCreateDeviceIdForRole(role: AuthRole): string {
  if (typeof window === 'undefined') return `${role}-ssr`;
  const key = role === 'admin' ? ADMIN_DEVICE_ID_KEY : MANSION_DEVICE_ID_KEY;
  let id = window.localStorage.getItem(key);
  if (!id) {
    const prefix = role === 'admin' ? 'adm' : 'chr';
    id = `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

function getUrlConnectionParam(): string | null {
  if (typeof window === 'undefined') return null;
  const urlCode = new URLSearchParams(window.location.search)
    .get('connection')
    ?.trim()
    .toUpperCase();
  return urlCode || null;
}

function getInitialRoleFromUrl(): AuthRole {
  if (typeof window === 'undefined') return 'mansion';
  const r = new URLSearchParams(window.location.search).get('role');
  return r === 'admin' ? 'admin' : 'mansion';
}

function getInitialConnectionCode(): string {
  if (typeof window === 'undefined') return 'MAIN';
  const urlCode = getUrlConnectionParam();
  if (urlCode) return urlCode;
  return (
    window.localStorage.getItem(CONNECTION_CODE_KEY)?.trim().toUpperCase() ||
    'MAIN'
  );
}

export interface LiveEventHandlers {
  onMailReceived?: (email: NetworkEmail) => void;
  onNotificationReceived?: (notification: NetworkNotification) => void;
  onRemoteCommand?: (action: RemoteCommandAction) => void;
  onVoiceStart?: (fromDeviceId: string, senderName: string) => void;
  onVoiceChunk?: (fromDeviceId: string, pcmBase64: string, sampleRate: number) => void;
  onVoiceStop?: (fromDeviceId: string) => void;
  onRtcSignal?: (fromDeviceId: string, payload: unknown) => void;
  onMediaFrame?: (fromDeviceId: string, jpegDataUrl: string) => void;
  onMediaAudio?: (fromDeviceId: string, pcmBase64: string, sampleRate: number) => void;
  onControlMirrorReceived?: (mirror: MansionMirrorPayload) => void;
  onControlPointerReceived?: (pointer: {
    xPct: number;
    yPct: number;
    clicking: boolean;
    adminName: string;
  }) => void;
}

export function useNetworkSession(handlers?: LiveEventHandlers) {
  const [deviceId, setDeviceId] = useState<string>(() =>
    getOrCreateDeviceIdForRole(getInitialRoleFromUrl())
  );
  const [connectionCode, setConnectionCodeState] = useState<string>(
    getInitialConnectionCode
  );
  const [savedDeviceName, setSavedDeviceName] = useState<string>(() =>
    typeof window !== 'undefined'
      ? window.localStorage.getItem(DEVICE_NAME_KEY) || ''
      : ''
  );

  // Session token is held strictly in JS memory
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<AuthRole | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [snapshot, setSnapshot] = useState<NetworkSnapshot | null>(null);
  const [liveMirrorStates, setLiveMirrorStates] = useState<
    Record<string, MansionMirrorPayload>
  >({});
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [wsLatencyMs, setWsLatencyMs] = useState<number | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authRevokedMessage, setAuthRevokedMessage] = useState<string | null>(
    null
  );

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const userPickedCodeRef = useRef<boolean>(Boolean(getUrlConnectionParam()));
  const handlersRef = useRef<LiveEventHandlers | undefined>(handlers);
  handlersRef.current = handlers;

  const latestMirrorRef = useRef<MansionMirrorPayload | null>(null);
  const latestRuntimeRef = useRef<DeviceRuntimeState | null>(null);

  const setConnectionCode = useCallback((nextCode: string, userSelected = false) => {
    const clean = nextCode.trim().toUpperCase() || 'MAIN';
    if (userSelected) userPickedCodeRef.current = true;
    setConnectionCodeState(clean);
  }, []);

  const refreshAuthStatus = useCallback(
    async (codeOverride?: string) => {
      try {
        const targetCode = (codeOverride ?? connectionCode).trim() || 'MAIN';
        const res = await fetch(
          `/api/auth/status?code=${encodeURIComponent(targetCode)}`
        );
        if (res.ok) {
          const data = (await res.json()) as AuthStatusResponse;
          setAuthStatus(data);

          const stdCode = data.standardConnectionCode || 'MAIN';
          const urlOverride = getUrlConnectionParam();
          if (!urlOverride && !userPickedCodeRef.current) {
            setConnectionCodeState(stdCode);
            window.localStorage.setItem(CONNECTION_CODE_KEY, stdCode);
          } else if (
            !urlOverride &&
            data.connections.length > 0 &&
            !data.connections.some((c) => c.code === targetCode)
          ) {
            // Clear stale deleted/old test connection code automatically
            setConnectionCodeState(stdCode);
            window.localStorage.setItem(CONNECTION_CODE_KEY, stdCode);
          }
        }
      } catch {
        // Ignore transient network errors
      } finally {
        setAuthLoading(false);
      }
    },
    [connectionCode]
  );

  useEffect(() => {
    refreshAuthStatus();
    const timer = window.setInterval(() => {
      void refreshAuthStatus();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [refreshAuthStatus]);

  const applySnapshot = useCallback((nextSnap: NetworkSnapshot) => {
    setSnapshot(nextSnap);
    if (nextSnap.mirrorStates) {
      setLiveMirrorStates((prev) => ({
        ...nextSnap.mirrorStates,
        // Keep any strictly newer WS frames if timestamps beat snapshot
        ...Object.fromEntries(
          Object.entries(prev).filter(([devId, m]) => {
            const fromSnap = nextSnap.mirrorStates?.[devId];
            return fromSnap ? m.updatedAt > fromSnap.updatedAt : false;
          })
        ),
      }));
    }
  }, []);

  const fetchSnapshot = useCallback(
    async (authToken: string) => {
      try {
        const res = await fetch('/api/network/state', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as NetworkSnapshot;
          applySnapshot(data);
        }
      } catch {
        // Ignore
      }
    },
    [applySnapshot]
  );

  // Connect real-time WebSocket when authenticated
  useEffect(() => {
    if (!token || !role) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
      setWsLatencyMs(null);
      return;
    }

    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(
        token
      )}&deviceId=${encodeURIComponent(deviceId)}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        attempt = 0;
        setWsConnected(true);
        // Measure initial RTT immediately
        ws.send(JSON.stringify({ type: 'ping', data: { sentAt: Date.now() } }));
        void fetchSnapshot(token);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            sentAt?: number;
            data?: Record<string, unknown>;
          };
          if (msg.type === 'pong') {
            if (typeof msg.sentAt === 'number') {
              setWsLatencyMs(Math.max(1, Date.now() - msg.sentAt));
            }
            return;
          }
          if (msg.type === 'auth:revoked') {
            const reason = String(
              msg.data?.reason ||
                'Your administrator access was revoked by the Owner.'
            );
            cancelled = true;
            ws.close();
            setToken(null);
            setRole(null);
            setSnapshot(null);
            setLiveMirrorStates({});
            setWsConnected(false);
            setWsLatencyMs(null);
            setAuthRevokedMessage(reason);
          } else if (msg.type === 'network:sync' && msg.data) {
            applySnapshot(msg.data as unknown as NetworkSnapshot);
          } else if (msg.type === 'mansion:mirror' && msg.data) {
            const targetDevId = String(msg.data.deviceId || '');
            const mirror = msg.data.mirror as MansionMirrorPayload | undefined;
            if (targetDevId && mirror) {
              setLiveMirrorStates((prev) => ({ ...prev, [targetDevId]: mirror }));
            }
          } else if (msg.type === 'control:mirror' && msg.data) {
            const mirror = msg.data.mirror as MansionMirrorPayload | undefined;
            if (mirror) {
              handlersRef.current?.onControlMirrorReceived?.(mirror);
            }
          } else if (msg.type === 'control:pointer' && msg.data) {
            handlersRef.current?.onControlPointerReceived?.({
              xPct: Number(msg.data.xPct ?? 50),
              yPct: Number(msg.data.yPct ?? 50),
              clicking: Boolean(msg.data.clicking),
              adminName: String(msg.data.adminName || 'Administrator'),
            });
          } else if (msg.type === 'control:session' && msg.data) {
            const session =
              (msg.data.controlSession as DeviceControlSession | null) ?? null;
            setSnapshot((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                selfDevice: prev.selfDevice
                  ? { ...prev.selfDevice, controlSession: session }
                  : null,
              };
            });
            void fetchSnapshot(token);
          } else if (msg.type === 'mail:received' && msg.data) {
            const payload = msg.data as { email: NetworkEmail };
            handlersRef.current?.onMailReceived?.(payload.email);
          } else if (msg.type === 'notification:received' && msg.data) {
            const payload = msg.data as { notification: NetworkNotification };
            handlersRef.current?.onNotificationReceived?.(payload.notification);
          } else if (msg.type === 'remote:command' && msg.data) {
            const payload = msg.data as { action: RemoteCommandAction };
            handlersRef.current?.onRemoteCommand?.(payload.action);
          } else if (msg.type === 'voice:start' && msg.data) {
            handlersRef.current?.onVoiceStart?.(
              String(msg.data.fromDeviceId || ''),
              String(msg.data.senderName || 'Event Administrator')
            );
          } else if (msg.type === 'voice:chunk' && msg.data) {
            handlersRef.current?.onVoiceChunk?.(
              String(msg.data.fromDeviceId || ''),
              String(msg.data.pcmBase64 || ''),
              Number(msg.data.sampleRate || 16000)
            );
          } else if (msg.type === 'voice:stop' && msg.data) {
            handlersRef.current?.onVoiceStop?.(String(msg.data.fromDeviceId || ''));
          } else if (msg.type === 'rtc:signal' && msg.data) {
            handlersRef.current?.onRtcSignal?.(
              String(msg.data.fromDeviceId || ''),
              msg.data.payload
            );
          } else if (msg.type === 'media:frame' && msg.data) {
            handlersRef.current?.onMediaFrame?.(
              String(msg.data.fromDeviceId || ''),
              String(msg.data.jpegDataUrl || '')
            );
          } else if (msg.type === 'media:audio' && msg.data) {
            handlersRef.current?.onMediaAudio?.(
              String(msg.data.fromDeviceId || ''),
              String(msg.data.pcmBase64 || ''),
              Number(msg.data.sampleRate || 16000)
            );
          }
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = (ev) => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (cancelled) return;
        setWsConnected(false);
        setWsLatencyMs(null);
        if (ev.code === 4003) {
          cancelled = true;
          setToken(null);
          setRole(null);
          setSnapshot(null);
          setLiveMirrorStates({});
          setAuthRevokedMessage(
            ev.reason || 'Your administrator access was revoked by the Owner.'
          );
          return;
        }
        const delay = Math.min(6000, 600 * Math.pow(1.4, attempt));
        attempt += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();

    const pingInterval = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({ type: 'ping', data: { sentAt: Date.now() } })
        );
      }
    }, 8000);

    const handleWakeOrOnline = () => {
      if (
        !cancelled &&
        (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED)
      ) {
        if (reconnectTimerRef.current !== null) {
          window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = null;
        }
        attempt = 0;
        connect();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleWakeOrOnline();
      }
    };

    window.addEventListener('online', handleWakeOrOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(pingInterval);
      window.removeEventListener('online', handleWakeOrOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [token, role, deviceId, fetchSnapshot, applySnapshot]);

  // Automatic HTTP sync fallback while WS is disconnected so network never stalls silently
  useEffect(() => {
    if (!token || !role || wsConnected) return;
    const poll = async () => {
      try {
        if (role === 'mansion') {
          const res = await fetch('/api/mansion/sync-fallback', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              runtime: latestRuntimeRef.current,
              mirror: latestMirrorRef.current,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as NetworkSnapshot;
            applySnapshot(data);
          }
        } else {
          await fetchSnapshot(token);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [token, role, wsConnected, fetchSnapshot, applySnapshot]);

  const createConnection = useCallback(
    async (payload: {
      name: string;
      code?: string;
      adminPin: string;
      mansionPin: string;
      deviceName?: string;
    }) => {
      const adminId = getOrCreateDeviceIdForRole('admin');
      setDeviceId(adminId);
      const res = await fetch('/api/connections/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: payload.name,
          code: payload.code,
          adminPin: payload.adminPin,
          mansionPin: payload.mansionPin,
          deviceId: adminId,
          deviceName: payload.deviceName || 'Admin Control Console',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        role?: AuthRole;
        connection?: { code: string };
        error?: string;
      };
      if (!res.ok || !data.token) {
        return { ok: false, error: data.error || 'Could not create connection.' };
      }
      const createdCode = data.connection?.code || 'MAIN';
      userPickedCodeRef.current = true;
      setConnectionCodeState(createdCode);
      window.localStorage.setItem(CONNECTION_CODE_KEY, createdCode);
      setToken(data.token);
      setRole('admin');
      await fetchSnapshot(data.token);
      await refreshAuthStatus(createdCode);
      return { ok: true, code: createdCode };
    },
    [fetchSnapshot, refreshAuthStatus]
  );

  const setupInitialPins = useCallback(
    async (adminPin: string, mansionPin: string) => {
      const adminId = getOrCreateDeviceIdForRole('admin');
      setDeviceId(adminId);
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPin,
          mansionPin,
          deviceId: adminId,
          deviceName: savedDeviceName || 'Admin Control Node',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        role?: AuthRole;
        error?: string;
      };
      if (!res.ok || !data.token) {
        return { ok: false, error: data.error || 'Setup failed.' };
      }
      setConnectionCodeState('MAIN');
      window.localStorage.setItem(CONNECTION_CODE_KEY, 'MAIN');
      setToken(data.token);
      setRole('admin');
      await fetchSnapshot(data.token);
      await refreshAuthStatus('MAIN');
      return { ok: true };
    },
    [savedDeviceName, fetchSnapshot, refreshAuthStatus]
  );

  const verifyPin = useCallback(
    async (
      targetRole: AuthRole,
      pin: string,
      customDeviceName?: string,
      codeOverride?: string
    ) => {
      const roleDeviceId = getOrCreateDeviceIdForRole(targetRole);
      setDeviceId(roleDeviceId);

      const cleanName = (customDeviceName ?? savedDeviceName).trim();
      const targetCode =
        (codeOverride ?? connectionCode).trim().toUpperCase() ||
        authStatus?.standardConnectionCode ||
        'MAIN';
      if (cleanName && targetRole === 'mansion') {
        setSavedDeviceName(cleanName);
        window.localStorage.setItem(DEVICE_NAME_KEY, cleanName);
      }
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: targetCode,
          role: targetRole,
          pin,
          deviceId: roleDeviceId,
          deviceName: cleanName || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        role?: AuthRole;
        connection?: { code: string };
        error?: string;
      };
      if (!res.ok || !data.token || !data.role) {
        return { ok: false, error: data.error || 'Incorrect PIN.' };
      }
      const finalCode = data.connection?.code || targetCode;
      if (codeOverride) userPickedCodeRef.current = true;
      setConnectionCodeState(finalCode);
      window.localStorage.setItem(CONNECTION_CODE_KEY, finalCode);
      setAuthRevokedMessage(null);
      setToken(data.token);
      setRole(data.role);
      await fetchSnapshot(data.token);
      return { ok: true };
    },
    [savedDeviceName, connectionCode, authStatus?.standardConnectionCode, fetchSnapshot]
  );

  const logout = useCallback(() => {
    setToken(null);
    setRole(null);
    setSnapshot(null);
    setLiveMirrorStates({});
    setWsConnected(false);
    setWsLatencyMs(null);
    setAuthRevokedMessage(null);
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const authedFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      if (!token) throw new Error('Not authenticated');
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(options.headers || {}),
        },
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = String(
          (data as { error?: string }).error || 'Request failed'
        );
        if (res.status === 403 && /revoked|removed/i.test(errMsg)) {
          setToken(null);
          setRole(null);
          setSnapshot(null);
          setLiveMirrorStates({});
          setWsConnected(false);
          setWsLatencyMs(null);
          setAuthRevokedMessage(errMsg);
        }
        throw new Error(errMsg);
      }
      return data;
    },
    [token]
  );

  const acknowledgeMessage = useCallback(
    async (messageId: string) => {
      if (!token) return;
      try {
        await authedFetch('/api/mansion/acknowledge', {
          method: 'POST',
          body: JSON.stringify({ messageId }),
        });
      } catch {
        // Ignore
      }
    },
    [token, authedFetch]
  );

  const acknowledgeNotification = useCallback(
    async (notificationId: string) => {
      if (!token) return;
      try {
        await authedFetch('/api/mansion/acknowledge', {
          method: 'POST',
          body: JSON.stringify({ notificationId }),
        });
      } catch {
        // Ignore
      }
    },
    [token, authedFetch]
  );

  const sendMansionMail = useCallback(
    async (recipient: string, subject: string, body: string) => {
      return authedFetch('/api/mansion/send', {
        method: 'POST',
        body: JSON.stringify({ recipient, subject, body }),
      });
    },
    [authedFetch]
  );

  const adminSendEmail = useCallback(
    async (payload: {
      sender: string;
      senderRole: string;
      senderAddress: string;
      subject: string;
      body: string;
      targetScope: TargetScope;
    }) => {
      return authedFetch('/api/admin/send-email', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    [authedFetch]
  );

  const adminSendNotification = useCallback(
    async (payload: {
      kind: 'notification' | 'security-alert' | 'story-event';
      severity: LogSeverity;
      title: string;
      message: string;
      targetScope: TargetScope;
    }) => {
      return authedFetch('/api/admin/send-notification', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    [authedFetch]
  );

  const adminScheduleEvent = useCallback(
    async (payload: {
      kind: 'email' | 'notification' | 'security-alert' | 'story-event';
      title: string;
      sender?: string;
      senderRole?: string;
      subject?: string;
      body: string;
      severity: LogSeverity;
      targetScope: TargetScope;
      triggerAt: string;
    }) => {
      return authedFetch('/api/admin/schedule', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    [authedFetch]
  );

  const adminCancelScheduled = useCallback(
    async (id: string) => {
      return authedFetch(`/api/admin/schedule/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    [authedFetch]
  );

  const adminUpdateDevice = useCallback(
    async (id: string, updates: { name?: string; group?: string }) => {
      return authedFetch(`/api/admin/devices/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    },
    [authedFetch]
  );

  const adminRemoveDevice = useCallback(
    async (id: string) => {
      return authedFetch(`/api/admin/devices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    [authedFetch]
  );

  const adminToggleDeviceLock = useCallback(
    async (id: string, locked: boolean) => {
      return authedFetch(`/api/admin/devices/${encodeURIComponent(id)}/lock`, {
        method: 'POST',
        body: JSON.stringify({ locked }),
      });
    },
    [authedFetch]
  );

  const adminToggleTakeover = useCallback(
    async (id: string, active: boolean) => {
      const res = (await authedFetch(
        `/api/admin/devices/${encodeURIComponent(id)}/takeover`,
        {
          method: 'POST',
          body: JSON.stringify({ active }),
        }
      )) as { ok: boolean; controlSession: DeviceControlSession | null };
      if (token) {
        await fetchSnapshot(token);
      }
      return res;
    },
    [authedFetch, token, fetchSnapshot]
  );

  const adminStandardizeConnection = useCallback(
    async (payload: {
      makeStandard?: boolean;
      defaultGroup?: string;
      defaultAssignedApps?: AssignedAppId[];
    }) => {
      const res = await authedFetch('/api/admin/connections/standardize', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshAuthStatus();
      if (token) await fetchSnapshot(token);
      return res;
    },
    [authedFetch, refreshAuthStatus, token, fetchSnapshot]
  );

  const adminDeleteConnection = useCallback(
    async (code: string) => {
      const res = await authedFetch(
        `/api/admin/connections/${encodeURIComponent(code)}`,
        { method: 'DELETE' }
      );
      await refreshAuthStatus();
      return res;
    },
    [authedFetch, refreshAuthStatus]
  );

  const adminAddGroup = useCallback(
    async (name: string) => {
      return authedFetch('/api/admin/groups', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
    },
    [authedFetch]
  );

  const adminUpdatePins = useCallback(
    async (payload: { mansionPin?: string; adminPin?: string }) => {
      const res = await authedFetch('/api/admin/pins', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshAuthStatus();
      return res;
    },
    [authedFetch, refreshAuthStatus]
  );

  const adminSendRemoteCommand = useCallback(
    async (targetScope: TargetScope, action: RemoteCommandAction) => {
      return authedFetch('/api/admin/remote-command', {
        method: 'POST',
        body: JSON.stringify({ targetScope, action }),
      });
    },
    [authedFetch]
  );

  // Multi-Admin Management APIs
  const adminCreateAdmin = useCallback(
    async (payload: {
      name: string;
      role: AdminTierRole;
      pin: string;
      permissions?: Partial<AdminPermissions>;
    }) => {
      return authedFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    [authedFetch]
  );

  const adminUpdateAdmin = useCallback(
    async (
      id: string,
      updates: {
        name?: string;
        role?: AdminTierRole;
        permissions?: Partial<AdminPermissions>;
        revoked?: boolean;
      }
    ) => {
      return authedFetch(`/api/admin/admins/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    },
    [authedFetch]
  );

  const adminRemoveAdmin = useCallback(
    async (id: string) => {
      return authedFetch(`/api/admin/admins/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    [authedFetch]
  );

  // App Assignment & Custom Collections APIs
  const adminAssignApps = useCallback(
    async (payload: {
      targetScope: TargetScope;
      mode: 'deploy' | 'replace' | 'remove' | 'toggle';
      appIds: AssignedAppId[];
      enabled?: boolean;
    }) => {
      return authedFetch('/api/admin/apps/assign', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    [authedFetch]
  );

  const adminSaveCollection = useCallback(
    async (payload: { name: string; appIds: AssignedAppId[] }) => {
      return authedFetch('/api/admin/apps/collections', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    [authedFetch]
  );

  const adminDeleteCollection = useCallback(
    async (id: string) => {
      return authedFetch(
        `/api/admin/apps/collections/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
    },
    [authedFetch]
  );

  const sendWsMessage = useCallback(
    (type: string, data: Record<string, unknown>) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type, data }));
      }
    },
    []
  );

  const reportMansionRuntime = useCallback(
    (runtime: DeviceRuntimeState) => {
      latestRuntimeRef.current = runtime;
      sendWsMessage('mansion:state', { runtime });
    },
    [sendWsMessage]
  );

  const sendMirrorState = useCallback(
    (mirror: MansionMirrorPayload) => {
      latestMirrorRef.current = mirror;
      sendWsMessage('mansion:mirror', { mirror });
    },
    [sendWsMessage]
  );

  const sendControlMirror = useCallback(
    (toDeviceId: string, mirror: MansionMirrorPayload) => {
      setLiveMirrorStates((prev) => ({ ...prev, [toDeviceId]: mirror }));
      sendWsMessage('control:mirror', { toDeviceId, mirror });
    },
    [sendWsMessage]
  );

  const sendControlPointer = useCallback(
    (toDeviceId: string, xPct: number, yPct: number, clicking: boolean) => {
      sendWsMessage('control:pointer', { toDeviceId, xPct, yPct, clicking });
    },
    [sendWsMessage]
  );

  const reportAdminFocus = useCallback(
    (managingDeviceId: string | null, managingLabel: string) => {
      sendWsMessage('admin:focus', { managingDeviceId, managingLabel });
    },
    [sendWsMessage]
  );

  return {
    deviceId,
    connectionCode,
    setConnectionCode,
    savedDeviceName,
    role,
    isAuthenticated: Boolean(token && role),
    authLoading,
    authRevokedMessage,
    authStatus,
    snapshot,
    liveMirrorStates,
    wsConnected,
    wsLatencyMs,
    createConnection,
    setupInitialPins,
    verifyPin,
    logout,
    acknowledgeMessage,
    acknowledgeNotification,
    sendMansionMail,
    adminSendEmail,
    adminSendNotification,
    adminScheduleEvent,
    adminCancelScheduled,
    adminUpdateDevice,
    adminRemoveDevice,
    adminToggleDeviceLock,
    adminToggleTakeover,
    adminStandardizeConnection,
    adminDeleteConnection,
    adminAddGroup,
    adminUpdatePins,
    adminSendRemoteCommand,
    adminCreateAdmin,
    adminUpdateAdmin,
    adminRemoveAdmin,
    adminAssignApps,
    adminSaveCollection,
    adminDeleteCollection,
    sendWsMessage,
    reportMansionRuntime,
    sendMirrorState,
    sendControlMirror,
    sendControlPointer,
    reportAdminFocus,
  };
}
