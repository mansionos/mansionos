import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  AdminAccountSummary,
  AdminPermissions,
  AdminTierRole,
  AppCollection,
  AppId,
  AssignedAppEntry,
  AssignedAppId,
  AuthRole,
  ConnectionSummary,
  DeviceControlLock,
  DeviceControlSession,
  DeviceRuntimeState,
  LogSeverity,
  MansionMirrorPayload,
  NetworkDevice,
  NetworkEmail,
  NetworkInfo,
  NetworkNotification,
  RemoteCommandAction,
  ScheduledEvent,
  SystemLogEntry,
  TargetScope,
} from './src/types/mansion.ts';

interface PinHashRecord {
  salt: string;
  hash: string;
}

interface AdminAccountRecord extends AdminAccountSummary {
  pinHash?: PinHashRecord;
}

interface ConnectionState {
  id: string;
  code: string;
  name: string;
  createdAt: string;
  defaultGroup?: string;
  defaultAssignedApps?: AssignedAppId[];
  pinHashes: {
    admin?: PinHashRecord;
    mansion?: PinHashRecord;
  };
  admins: AdminAccountRecord[];
  customCollections: AppCollection[];
  deviceLocks: Record<string, DeviceControlLock>;
  groups: string[];
  devices: NetworkDevice[];
  messages: NetworkEmail[];
  notifications: NetworkNotification[];
  scheduledEvents: ScheduledEvent[];
  networkLogs: SystemLogEntry[];
}

interface PersistedNetworkStore {
  standardConnectionCode: string;
  connections: Record<string, ConnectionState>;
}

interface SessionPayload {
  role: AuthRole;
  deviceId: string;
  connectionId: string;
  adminAccountId?: string;
  iat: number;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
  adminAccount?: AdminAccountRecord;
  effectivePermissions?: AdminPermissions;
}

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, 'data');
const STORE_PATH = path.join(DATA_DIR, 'mansion-network.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const DEFAULT_CONNECTION_ID = 'MAIN';
const BRAND_NAME = 'Blackwood Guild Systems';
const DEFAULT_NETWORK_NAME = "Collector's Network";
const MANUFACTURER = 'Blackwood Horological & Telemetry Works (Est. 1894)';
const ADMIN_IDENTITY = 'Event Administrator · Control Node';

function formatLogTimestamp(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatDisplayTime(d: Date = new Date()): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function hashPin(pin: string): PinHashRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyScryptPin(pin: string, record: PinHashRecord): boolean {
  const derived = crypto.scryptSync(pin, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyEnvPin(input: string, envValue: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envValue).digest();
  return crypto.timingSafeEqual(a, b);
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (
      !parsed.role ||
      !parsed.deviceId ||
      !parsed.connectionId ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function defaultPermissionsForRole(role: AdminTierRole): AdminPermissions {
  if (role === 'Owner') {
    return {
      manageAdmins: true,
      manageDevices: true,
      assignApps: true,
      sendMessages: true,
      remoteControl: true,
      monitorMedia: true,
    };
  }
  if (role === 'Administrator') {
    return {
      manageAdmins: false,
      manageDevices: true,
      assignApps: true,
      sendMessages: true,
      remoteControl: true,
      monitorMedia: true,
    };
  }
  return {
    manageAdmins: false,
    manageDevices: false,
    assignApps: true,
    sendMessages: true,
    remoteControl: false,
    monitorMedia: false,
  };
}

function resolveEffectivePermissions(acc: AdminAccountRecord): AdminPermissions {
  if (acc.role === 'Owner') return defaultPermissionsForRole('Owner');
  if (acc.role === 'Administrator') {
    return {
      ...defaultPermissionsForRole('Administrator'),
      ...acc.permissions,
      manageAdmins: false,
    };
  }
  return {
    manageAdmins: false,
    manageDevices: Boolean(acc.permissions?.manageDevices),
    assignApps: Boolean(acc.permissions?.assignApps),
    sendMessages: Boolean(acc.permissions?.sendMessages),
    remoteControl: Boolean(acc.permissions?.remoteControl),
    monitorMedia: Boolean(acc.permissions?.monitorMedia),
  };
}

function toPublicAdminSummary(acc: AdminAccountRecord): AdminAccountSummary {
  return {
    id: acc.id,
    name: acc.name,
    role: acc.role,
    permissions: resolveEffectivePermissions(acc),
    createdBy: acc.createdBy,
    createdAt: acc.createdAt,
    revoked: Boolean(acc.revoked),
    isPrimaryOwner: Boolean(acc.isPrimaryOwner),
  };
}

function ensurePrimaryOwner(conn: ConnectionState): AdminAccountRecord {
  let owner = conn.admins.find((a) => a.id === 'owner-primary' || a.isPrimaryOwner);
  if (!owner) {
    owner = {
      id: 'owner-primary',
      name: 'Primary Owner',
      role: 'Owner',
      permissions: defaultPermissionsForRole('Owner'),
      createdBy: 'System',
      createdAt: conn.createdAt,
      revoked: false,
      isPrimaryOwner: true,
    };
    conn.admins.unshift(owner);
  } else {
    owner.role = 'Owner';
    owner.permissions = defaultPermissionsForRole('Owner');
    owner.revoked = false;
    owner.isPrimaryOwner = true;
  }
  return owner;
}

function createConnectionState(
  id: string,
  code: string,
  name: string
): ConnectionState {
  const createdAt = new Date().toISOString();
  return {
    id,
    code,
    name,
    createdAt,
    pinHashes: {},
    admins: [
      {
        id: 'owner-primary',
        name: 'Primary Owner',
        role: 'Owner',
        permissions: defaultPermissionsForRole('Owner'),
        createdBy: 'System',
        createdAt,
        revoked: false,
        isPrimaryOwner: true,
      },
    ],
    customCollections: [],
    deviceLocks: {},
    groups: ['North Wing', 'East Wing', 'Vault Team'],
    devices: [],
    messages: [],
    notifications: [],
    scheduledEvents: [],
    networkLogs: [
      {
        id: `net-init-${Date.now()}`,
        timestamp: formatLogTimestamp(),
        source: 'Network',
        severity: 'Info',
        message: `Connection "${name}" (${code}) initialized.`,
      },
    ],
  };
}

function createInitialStore(): PersistedNetworkStore {
  return {
    standardConnectionCode: DEFAULT_CONNECTION_ID,
    connections: {
      [DEFAULT_CONNECTION_ID]: createConnectionState(
        DEFAULT_CONNECTION_ID,
        'MAIN',
        DEFAULT_NETWORK_NAME
      ),
    },
  };
}

function normalizeConnection(raw: Partial<ConnectionState>, fallbackId: string): ConnectionState {
  const base = createConnectionState(
    raw.id || fallbackId,
    raw.code || fallbackId,
    raw.name || DEFAULT_NETWORK_NAME
  );
  const normalized: ConnectionState = {
    ...base,
    ...raw,
    id: raw.id || fallbackId,
    code: (raw.code || fallbackId).toUpperCase(),
    name: raw.name || DEFAULT_NETWORK_NAME,
    createdAt: raw.createdAt || base.createdAt,
    defaultGroup:
      typeof raw.defaultGroup === 'string' && raw.defaultGroup.trim()
        ? raw.defaultGroup.trim()
        : undefined,
    defaultAssignedApps: Array.isArray(raw.defaultAssignedApps)
      ? raw.defaultAssignedApps.filter(isValidAssignedAppId)
      : undefined,
    pinHashes: raw.pinHashes ?? {},
    admins: Array.isArray(raw.admins) ? raw.admins : base.admins,
    customCollections: Array.isArray(raw.customCollections)
      ? raw.customCollections
      : [],
    deviceLocks:
      raw.deviceLocks && typeof raw.deviceLocks === 'object' ? raw.deviceLocks : {},
    groups:
      Array.isArray(raw.groups) && raw.groups.length > 0
        ? raw.groups
        : base.groups,
    devices: Array.isArray(raw.devices)
      ? raw.devices.map((d) => ({
          ...d,
          online: false,
          managingDeviceId: null,
          managingLabel: undefined,
          controlSession: null,
          assignedApps: Array.isArray(d.assignedApps) ? d.assignedApps : [],
        }))
      : [],
    messages: Array.isArray(raw.messages) ? raw.messages : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    scheduledEvents: Array.isArray(raw.scheduledEvents)
      ? raw.scheduledEvents
      : [],
    networkLogs:
      Array.isArray(raw.networkLogs) && raw.networkLogs.length > 0
        ? raw.networkLogs
        : base.networkLogs,
  };
  ensurePrimaryOwner(normalized);
  return normalized;
}

function loadStore(): PersistedNetworkStore {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const fresh = createInitialStore();
    saveStore(fresh);
    return fresh;
  }
  try {
    const rawText = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(rawText) as Record<string, unknown>;

    // Migrate legacy single-connection store cleanly into connections.MAIN
    if (!parsed.connections || typeof parsed.connections !== 'object') {
      const migratedMain = normalizeConnection(
        parsed as Partial<ConnectionState>,
        DEFAULT_CONNECTION_ID
      );
      migratedMain.id = DEFAULT_CONNECTION_ID;
      migratedMain.code = 'MAIN';
      migratedMain.name = DEFAULT_NETWORK_NAME;
      const migrated: PersistedNetworkStore = {
        standardConnectionCode: DEFAULT_CONNECTION_ID,
        connections: { [DEFAULT_CONNECTION_ID]: migratedMain },
      };
      saveStore(migrated);
      return migrated;
    }

    const connections: Record<string, ConnectionState> = {};
    for (const [key, val] of Object.entries(
      parsed.connections as Record<string, Partial<ConnectionState>>
    )) {
      if (val && typeof val === 'object') {
        connections[key] = normalizeConnection(val, key);
      }
    }
    if (!connections[DEFAULT_CONNECTION_ID]) {
      connections[DEFAULT_CONNECTION_ID] = createConnectionState(
        DEFAULT_CONNECTION_ID,
        'MAIN',
        DEFAULT_NETWORK_NAME
      );
    }
    const rawStd =
      typeof parsed.standardConnectionCode === 'string'
        ? parsed.standardConnectionCode.trim().toUpperCase()
        : DEFAULT_CONNECTION_ID;
    const hasStd = Object.values(connections).some(
      (c) => c.code.toUpperCase() === rawStd
    );
    return {
      standardConnectionCode: hasStd ? rawStd : DEFAULT_CONNECTION_ID,
      connections,
    };
  } catch {
    const fresh = createInitialStore();
    saveStore(fresh);
    return fresh;
  }
}

function saveStore(store: PersistedNetworkStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

const store = loadStore();

// Active WebSocket sockets mapped by `${connectionId}:${deviceId}`
interface SocketEntry {
  ws: WebSocket;
  role: AuthRole;
  connectionId: string;
  deviceId: string;
  adminAccountId?: string;
  isAlive: boolean;
}
const socketsByKey = new Map<string, Set<SocketEntry>>();
// Latest live MansionOS desktop mirror state keyed by `${connectionId}:${deviceId}`
const mirrorStatesByDevice = new Map<string, MansionMirrorPayload>();

function socketKey(connectionId: string, deviceId: string): string {
  return `${connectionId}:${deviceId}`;
}

function hasOpenSocket(connectionId: string, deviceId: string): boolean {
  const entries = socketsByKey.get(socketKey(connectionId, deviceId));
  if (!entries || entries.size === 0) return false;
  for (const e of entries) {
    if (e.ws.readyState === WebSocket.OPEN) return true;
  }
  return false;
}

function syncConnectionOnlineFlags(conn: ConnectionState): void {
  for (const d of conn.devices) {
    d.online = hasOpenSocket(conn.id, d.id);
    if (!d.online && d.role === 'admin') {
      d.managingDeviceId = null;
      d.managingLabel = undefined;
    }
  }
}

function getEnvAdminPin(): string {
  return (process.env.ADMIN_PIN ?? '').trim();
}

function getEnvMansionPin(): string {
  return (process.env.MANSION_PIN ?? '').trim();
}

function findConnectionByCode(code?: string): ConnectionState | null {
  const clean = (code ?? '').trim().toUpperCase();
  if (!clean) {
    return store.connections[DEFAULT_CONNECTION_ID] ?? null;
  }
  for (const conn of Object.values(store.connections)) {
    if (conn.code.toUpperCase() === clean || conn.id.toUpperCase() === clean) {
      return conn;
    }
  }
  return null;
}

function sanitizeConnectionCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '')
    .slice(0, 16);
}

function generateConnectionCode(): string {
  for (let i = 0; i < 20; i++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const code = `BW-${num}`;
    if (!findConnectionByCode(code)) return code;
  }
  return `BW-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function isConnectionInitialized(conn: ConnectionState): boolean {
  if (conn.id === DEFAULT_CONNECTION_ID) {
    const adminReady =
      Boolean(getEnvAdminPin()) || Boolean(conn.pinHashes.admin);
    const mansionReady =
      Boolean(getEnvMansionPin()) || Boolean(conn.pinHashes.mansion);
    return adminReady && mansionReady;
  }
  return Boolean(conn.pinHashes.admin && conn.pinHashes.mansion);
}

function verifyRolePin(
  conn: ConnectionState,
  role: AuthRole,
  pin: string
): boolean {
  const cleanPin = pin.trim();
  if (!cleanPin) return false;
  if (role === 'admin') {
    if (conn.id === DEFAULT_CONNECTION_ID) {
      const envPin = getEnvAdminPin();
      if (envPin) return verifyEnvPin(cleanPin, envPin);
    }
    if (conn.pinHashes.admin) {
      return verifyScryptPin(cleanPin, conn.pinHashes.admin);
    }
    return false;
  }
  if (conn.id === DEFAULT_CONNECTION_ID) {
    const envPin = getEnvMansionPin();
    if (envPin) return verifyEnvPin(cleanPin, envPin);
  }
  if (conn.pinHashes.mansion) {
    return verifyScryptPin(cleanPin, conn.pinHashes.mansion);
  }
  return false;
}

function addNetworkLog(
  conn: ConnectionState,
  source: string,
  severity: LogSeverity,
  message: string,
  detail?: string
): SystemLogEntry {
  const entry: SystemLogEntry = {
    id: `net-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    timestamp: formatLogTimestamp(),
    source,
    severity,
    message,
    detail,
  };
  conn.networkLogs = [entry, ...conn.networkLogs].slice(0, 150);
  return entry;
}

function getStandardConnectionCode(): string {
  const candidate = store.standardConnectionCode || DEFAULT_CONNECTION_ID;
  const conn = findConnectionByCode(candidate);
  if (conn && isConnectionInitialized(conn)) return conn.code;
  return DEFAULT_CONNECTION_ID;
}

function buildNetworkInfo(conn: ConnectionState): NetworkInfo {
  syncConnectionOnlineFlags(conn);
  const mansionDevices = conn.devices.filter((d) => d.role === 'mansion');
  const onlineMansions = mansionDevices.filter((d) => d.online);
  const adminOnline = conn.devices.some((d) => d.role === 'admin' && d.online);
  const standardCode = getStandardConnectionCode();
  return {
    connectionId: conn.id,
    connectionCode: conn.code,
    networkName: conn.name,
    brandName: BRAND_NAME,
    manufacturer: MANUFACTURER,
    adminIdentity: ADMIN_IDENTITY,
    adminOnline,
    onlineMansionCount: onlineMansions.length,
    totalMansionCount: mansionDevices.length,
    standardConnectionCode: standardCode,
    isStandard: conn.code.toUpperCase() === standardCode.toUpperCase(),
    defaultGroup: conn.defaultGroup,
    defaultAssignedApps: conn.defaultAssignedApps,
  };
}

function buildConnectionSummary(conn: ConnectionState): ConnectionSummary {
  syncConnectionOnlineFlags(conn);
  const mansionDevices = conn.devices.filter((d) => d.role === 'mansion');
  const standardCode = getStandardConnectionCode();
  return {
    id: conn.id,
    code: conn.code,
    name: conn.name,
    onlineMansionCount: mansionDevices.filter((d) => d.online).length,
    totalMansionCount: mansionDevices.length,
    adminOnline: conn.devices.some((d) => d.role === 'admin' && d.online),
    createdAt: conn.createdAt,
    isStandard: conn.code.toUpperCase() === standardCode.toUpperCase(),
  };
}

function listAvailableConnections(): ConnectionSummary[] {
  return Object.values(store.connections)
    .filter((conn) => isConnectionInitialized(conn))
    .map((conn) => buildConnectionSummary(conn))
    .sort((a, b) => {
      if (a.isStandard && !b.isStandard) return -1;
      if (!a.isStandard && b.isStandard) return 1;
      if (a.id === DEFAULT_CONNECTION_ID) return -1;
      if (b.id === DEFAULT_CONNECTION_ID) return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

function matchesScope(device: NetworkDevice, scope: TargetScope): boolean {
  if (device.role !== 'mansion') return false;
  if (scope.type === 'all') return true;
  if (scope.type === 'group') return device.group === scope.group;
  if (scope.type === 'devices') return scope.deviceIds.includes(device.id);
  return device.id === scope.deviceId;
}

function formatTargetLabel(conn: ConnectionState, scope: TargetScope): string {
  if (scope.type === 'all') return 'All MansionOS Laptops';
  if (scope.type === 'group') return `Group: ${scope.group}`;
  if (scope.type === 'devices') {
    return `${scope.deviceIds.length} Selected Chromebooks`;
  }
  const found = conn.devices.find((d) => d.id === scope.deviceId);
  return found ? found.name : scope.deviceId;
}

function markPendingDeliveriesForDevice(
  conn: ConnectionState,
  device: NetworkDevice
): boolean {
  let changed = false;
  for (const msg of conn.messages) {
    if (
      msg.fromRole === 'admin' &&
      matchesScope(device, msg.targetScope) &&
      !msg.deliveredToDeviceIds.includes(device.id)
    ) {
      msg.deliveredToDeviceIds.push(device.id);
      changed = true;
    }
  }
  for (const notif of conn.notifications) {
    if (
      matchesScope(device, notif.targetScope) &&
      !notif.deliveredToDeviceIds.includes(device.id)
    ) {
      notif.deliveredToDeviceIds.push(device.id);
      changed = true;
    }
  }
  return changed;
}

function buildSnapshotForClient(
  conn: ConnectionState,
  role: AuthRole,
  deviceId: string,
  adminAccountId?: string
) {
  const networkInfo = buildNetworkInfo(conn);
  const selfDevice = conn.devices.find((d) => d.id === deviceId) ?? null;

  if (role === 'admin') {
    const owner = ensurePrimaryOwner(conn);
    const matchedAdmin =
      (adminAccountId && conn.admins.find((a) => a.id === adminAccountId)) ||
      owner;
    const mirrorStates: Record<string, MansionMirrorPayload> = {};
    for (const d of conn.devices) {
      if (d.role !== 'mansion') continue;
      const m = mirrorStatesByDevice.get(socketKey(conn.id, d.id));
      if (m) mirrorStates[d.id] = m;
    }
    return {
      networkInfo,
      selfDevice,
      selfAdmin: toPublicAdminSummary(matchedAdmin),
      admins: conn.admins.map(toPublicAdminSummary),
      customCollections: conn.customCollections,
      deviceLocks: conn.deviceLocks,
      devices: conn.devices,
      groups: conn.groups,
      messages: conn.messages,
      notifications: conn.notifications,
      scheduledEvents: conn.scheduledEvents,
      networkLogs: conn.networkLogs,
      mirrorStates,
    };
  }

  const visibleMessages = conn.messages.filter((m) => {
    if (m.fromDeviceId === deviceId) return true;
    if (!selfDevice) return m.targetScope.type === 'all';
    return matchesScope(selfDevice, m.targetScope);
  });

  const visibleNotifications = conn.notifications.filter((n) => {
    if (!selfDevice) return n.targetScope.type === 'all';
    return matchesScope(selfDevice, n.targetScope);
  });

  return {
    networkInfo,
    selfDevice,
    selfAdmin: null,
    admins: [],
    customCollections: [],
    deviceLocks: {},
    devices: conn.devices.filter((d) => d.role === 'mansion'),
    groups: conn.groups,
    messages: visibleMessages,
    notifications: visibleNotifications,
    scheduledEvents: [],
    networkLogs: [],
  };
}

function broadcastEvent(
  conn: ConnectionState,
  eventType: string,
  payloadBuilder: (role: AuthRole, deviceId: string, adminAccountId?: string) => unknown,
  scope?: TargetScope
): void {
  for (const entries of socketsByKey.values()) {
    for (const entry of entries) {
      if (entry.connectionId !== conn.id) continue;
      if (entry.ws.readyState !== WebSocket.OPEN) continue;
      const device = conn.devices.find((d) => d.id === entry.deviceId);
      if (
        scope &&
        entry.role === 'mansion' &&
        (!device || !matchesScope(device, scope))
      ) {
        continue;
      }
      const data = payloadBuilder(entry.role, entry.deviceId, entry.adminAccountId);
      entry.ws.send(JSON.stringify({ type: eventType, data }));
    }
  }
}

function broadcastFullSync(conn: ConnectionState): void {
  broadcastEvent(conn, 'network:sync', (role, deviceId, adminAccountId) =>
    buildSnapshotForClient(conn, role, deviceId, adminAccountId)
  );
}

function sendDirectToDevice(
  conn: ConnectionState,
  toDeviceId: string,
  eventType: string,
  data: unknown
): boolean {
  const entries = socketsByKey.get(socketKey(conn.id, toDeviceId));
  if (!entries || entries.size === 0) return false;
  const serialized = JSON.stringify({ type: eventType, data });
  let sent = false;
  for (const entry of entries) {
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(serialized);
      sent = true;
    }
  }
  return sent;
}

function dispatchEmail(
  conn: ConnectionState,
  params: {
    sender: string;
    senderRole: string;
    senderAddress: string;
    subject: string;
    body: string;
    targetScope: TargetScope;
    fromRole: AuthRole;
    fromDeviceId?: string;
  }
): NetworkEmail {
  const onlineTargetIds = conn.devices
    .filter((d) => d.online && matchesScope(d, params.targetScope))
    .map((d) => d.id);

  const email: NetworkEmail = {
    id: `net-mail-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    sender: params.sender,
    senderRole: params.senderRole,
    senderAddress: params.senderAddress,
    recipientLabel:
      params.fromRole === 'admin'
        ? formatTargetLabel(conn, params.targetScope)
        : ADMIN_IDENTITY,
    subject: params.subject,
    body: params.body,
    preview: params.body.replace(/\s+/g, ' ').slice(0, 110),
    timestamp: `Live · ${formatDisplayTime()}`,
    createdAt: new Date().toISOString(),
    targetScope: params.targetScope,
    fromRole: params.fromRole,
    fromDeviceId: params.fromDeviceId,
    deliveredToDeviceIds: onlineTargetIds,
    readByDeviceIds: [],
  };

  conn.messages = [email, ...conn.messages].slice(0, 200);
  addNetworkLog(
    conn,
    'Mail',
    'Info',
    `Dispatched "${email.subject}" to ${email.recipientLabel}.`,
    `Sender: ${email.sender}`
  );
  saveStore(store);

  broadcastEvent(
    conn,
    'mail:received',
    () => ({ email }),
    params.fromRole === 'admin' ? params.targetScope : undefined
  );
  broadcastFullSync(conn);
  return email;
}

function dispatchNotification(
  conn: ConnectionState,
  params: {
    kind: 'notification' | 'security-alert' | 'story-event';
    severity: LogSeverity;
    title: string;
    message: string;
    targetScope: TargetScope;
    openApp?: 'mansion-mail' | 'security-center' | 'collectors-diary' | 'system-logs';
  }
): NetworkNotification {
  const onlineTargetIds = conn.devices
    .filter((d) => d.online && matchesScope(d, params.targetScope))
    .map((d) => d.id);

  const notification: NetworkNotification = {
    id: `net-notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    kind: params.kind,
    severity: params.severity,
    title: params.title,
    message: params.message,
    targetScope: params.targetScope,
    openApp: params.openApp,
    createdAt: new Date().toISOString(),
    deliveredToDeviceIds: onlineTargetIds,
    acknowledgedByDeviceIds: [],
  };

  conn.notifications = [notification, ...conn.notifications].slice(0, 100);
  addNetworkLog(
    conn,
    params.kind === 'security-alert' ? 'Security' : 'Admin',
    params.severity,
    `${params.title} -> ${formatTargetLabel(conn, params.targetScope)}`,
    params.message
  );
  saveStore(store);

  broadcastEvent(
    conn,
    'notification:received',
    () => ({ notification }),
    params.targetScope
  );
  broadcastFullSync(conn);
  return notification;
}

function upsertDevice(
  conn: ConnectionState,
  params: {
    deviceId: string;
    role: AuthRole;
    name?: string;
    online: boolean;
    adminAccountId?: string;
    adminRole?: AdminTierRole;
  }
): NetworkDevice {
  const existing = conn.devices.find(
    (d) => d.id === params.deviceId && d.role === params.role
  );
  const nowIso = new Date().toISOString();
  if (existing) {
    existing.online = params.online;
    existing.lastSeen = nowIso;
    if (params.name) {
      existing.name = params.name;
    }
    if (params.role === 'admin') {
      if (params.adminAccountId) existing.adminAccountId = params.adminAccountId;
      if (params.adminRole) existing.adminRole = params.adminRole;
    }
    if (!Array.isArray(existing.assignedApps)) {
      existing.assignedApps = [];
    }
    return existing;
  }

  const countForRole =
    conn.devices.filter((d) => d.role === params.role).length + 1;
  const fallbackName =
    params.role === 'admin'
      ? `Admin-Console-${String(countForRole).padStart(2, '0')}`
      : `Chromebook-${String(countForRole).padStart(2, '0')}`;

  const defaultAssigned: AssignedAppEntry[] =
    params.role === 'mansion' && Array.isArray(conn.defaultAssignedApps)
      ? conn.defaultAssignedApps.map((appId) => ({
          appId,
          enabled: true,
          assignedAt: nowIso,
          assignedBy: 'Standard Room Preset',
        }))
      : [];

  const created: NetworkDevice = {
    id: params.deviceId,
    name: params.name?.trim() || fallbackName,
    group:
      params.role === 'admin'
        ? 'Control'
        : conn.defaultGroup || conn.groups[0] || 'North Wing',
    role: params.role,
    online: params.online,
    lastSeen: nowIso,
    connectedAt: nowIso,
    model:
      params.role === 'admin'
        ? 'Blackwood Guild Control Console'
        : 'Blackwood Edition Chromebook',
    assignedApps: defaultAssigned,
    adminAccountId: params.adminAccountId,
    adminRole: params.adminRole,
    controlSession: null,
  };
  conn.devices.push(created);
  return created;
}

function resolveAdminAccountForSession(
  conn: ConnectionState,
  session: SessionPayload
): AdminAccountRecord | null {
  ensurePrimaryOwner(conn);
  const id = session.adminAccountId || 'owner-primary';
  return conn.admins.find((a) => a.id === id) ?? null;
}

function disconnectAdminSockets(
  conn: ConnectionState,
  adminAccountId: string,
  reason: string
): void {
  for (const entries of socketsByKey.values()) {
    for (const entry of entries) {
      if (
        entry.connectionId === conn.id &&
        entry.role === 'admin' &&
        entry.adminAccountId === adminAccountId
      ) {
        if (entry.ws.readyState === WebSocket.OPEN) {
          entry.ws.send(JSON.stringify({ type: 'auth:revoked', data: { reason } }));
          entry.ws.close(4003, reason);
        }
      }
    }
  }
}

function requireAuth(
  roleRequired?: AuthRole,
  permissionRequired?: keyof AdminPermissions
) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const session = verifyToken(token);
    if (!session || !store.connections[session.connectionId]) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (roleRequired && session.role !== roleRequired) {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }

    if (session.role === 'admin') {
      const conn = store.connections[session.connectionId];
      const acc = resolveAdminAccountForSession(conn, session);
      if (!acc || acc.revoked) {
        res.status(403).json({
          error: 'Your administrator access has been revoked by the Owner.',
        });
        return;
      }
      const perms = resolveEffectivePermissions(acc);
      if (permissionRequired && !perms[permissionRequired]) {
        res.status(403).json({
          error: `Permission denied (${permissionRequired}) for role "${acc.role}".`,
        });
        return;
      }
      req.adminAccount = acc;
      req.effectivePermissions = perms;
    }

    req.session = session;
    next();
  };
}

function validateScope(raw: unknown): TargetScope | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as {
    type?: unknown;
    group?: unknown;
    deviceId?: unknown;
    deviceIds?: unknown;
  };
  if (obj.type === 'all') return { type: 'all' };
  if (obj.type === 'group' && typeof obj.group === 'string' && obj.group.trim()) {
    return { type: 'group', group: obj.group.trim() };
  }
  if (
    obj.type === 'device' &&
    typeof obj.deviceId === 'string' &&
    obj.deviceId.trim()
  ) {
    return { type: 'device', deviceId: obj.deviceId.trim() };
  }
  if (obj.type === 'devices' && Array.isArray(obj.deviceIds)) {
    const clean = obj.deviceIds
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim());
    if (clean.length > 0) return { type: 'devices', deviceIds: clean };
  }
  return null;
}

const VALID_APP_IDS: AppId[] = [
  'file-explorer',
  'mansion-mail',
  'security-center',
  'records-archive',
  'collectors-diary',
  'system-logs',
];

const VALID_ASSIGNED_APP_IDS: AssignedAppId[] = [
  'portrait-registry',
  'security-override',
  'personal-accounts',
  'hidden-files',
  'library-catalogue',
  'security-archive',
  'research-terminal',
  'escape-protocol',
];

function isValidAppId(val: unknown): val is AppId {
  return typeof val === 'string' && VALID_APP_IDS.includes(val as AppId);
}

function isValidAssignedAppId(val: unknown): val is AssignedAppId {
  return (
    typeof val === 'string' &&
    VALID_ASSIGNED_APP_IDS.includes(val as AssignedAppId)
  );
}

function validateRemoteCommandAction(
  raw: unknown,
  adminDeviceId: string
): RemoteCommandAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  switch (obj.type) {
    case 'open-app':
      if (!isValidAppId(obj.appId)) return null;
      return { type: 'open-app', appId: obj.appId };
    case 'open-assigned-app':
      if (!isValidAssignedAppId(obj.appId)) return null;
      return { type: 'open-assigned-app', appId: obj.appId };
    case 'minimize-all':
      return { type: 'minimize-all' };
    case 'lock-screen':
      return {
        type: 'lock-screen',
        locked: Boolean(obj.locked),
        message:
          typeof obj.message === 'string'
            ? obj.message.trim().slice(0, 140)
            : undefined,
      };
    case 'reset-session':
      return { type: 'reset-session' };
    case 'unlock-vault':
      return { type: 'unlock-vault' };
    case 'set-sound':
      return { type: 'set-sound', enabled: Boolean(obj.enabled) };
    case 'media-request':
      return {
        type: 'media-request',
        camera: Boolean(obj.camera),
        mic: Boolean(obj.mic),
        adminDeviceId,
      };
    case 'media-stop':
      return { type: 'media-stop', adminDeviceId };
    case 'spoken-announcement': {
      const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, 400) : '';
      if (!text) return null;
      const senderName =
        typeof obj.senderName === 'string' && obj.senderName.trim()
          ? obj.senderName.trim().slice(0, 48)
          : 'Event Administrator';
      return { type: 'spoken-announcement', text, senderName };
    }
    default:
      return null;
  }
}

function sanitizeRuntimeState(raw: unknown): DeviceRuntimeState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const openApps = Array.isArray(obj.openApps)
    ? obj.openApps.filter(isValidAppId)
    : [];
  const openAssignedApps = Array.isArray(obj.openAssignedApps)
    ? obj.openAssignedApps.filter(isValidAssignedAppId)
    : [];
  const activityProgress: Record<string, string> = {};
  if (obj.activityProgress && typeof obj.activityProgress === 'object') {
    for (const [k, v] of Object.entries(obj.activityProgress)) {
      if (isValidAssignedAppId(k) && typeof v === 'string') {
        activityProgress[k] = v.slice(0, 80);
      }
    }
  }
  return {
    activeApp: isValidAppId(obj.activeApp) ? obj.activeApp : null,
    openApps,
    activeAssignedApp: isValidAssignedAppId(obj.activeAssignedApp)
      ? obj.activeAssignedApp
      : null,
    openAssignedApps,
    activityProgress,
    isLocked: Boolean(obj.isLocked),
    vaultUnlocked: Boolean(obj.vaultUnlocked),
    cameraActive: Boolean(obj.cameraActive),
    micActive: Boolean(obj.micActive),
    mediaAuthorized: Boolean(obj.mediaAuthorized),
  };
}

function sanitizeMirrorPayload(raw: unknown): MansionMirrorPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawVp = obj.viewport as Record<string, unknown> | undefined;
  const rawOs = obj.os as Record<string, unknown> | undefined;
  if (!rawVp || !rawOs) return null;
  const width =
    typeof rawVp.width === 'number' && rawVp.width >= 240 && rawVp.width <= 4096
      ? Math.round(rawVp.width)
      : 1280;
  const height =
    typeof rawVp.height === 'number' && rawVp.height >= 240 && rawVp.height <= 4096
      ? Math.round(rawVp.height)
      : 720;

  return {
    viewport: { width, height },
    os: {
      windows: Array.isArray(rawOs.windows) ? (rawOs.windows.slice(0, 12) as MansionMirrorPayload['os']['windows']) : [],
      assignedWindows: Array.isArray(rawOs.assignedWindows)
        ? (rawOs.assignedWindows.slice(0, 16) as MansionMirrorPayload['os']['assignedWindows'])
        : [],
      startMenuOpen: Boolean(rawOs.startMenuOpen),
      actionCenterOpen: Boolean(rawOs.actionCenterOpen),
      networkPanelOpen: Boolean(rawOs.networkPanelOpen),
      isLocked: Boolean(rawOs.isLocked),
      dimWallpaper: Boolean(rawOs.dimWallpaper),
      vaultUnlocked: Boolean(rawOs.vaultUnlocked),
      launchContext:
        rawOs.launchContext && typeof rawOs.launchContext === 'object'
          ? (rawOs.launchContext as MansionMirrorPayload['os']['launchContext'])
          : {},
      decryptedFileIds: Array.isArray(rawOs.decryptedFileIds)
        ? (rawOs.decryptedFileIds.filter((x): x is string => typeof x === 'string').slice(0, 40))
        : [],
      unlockedDiaryIds: Array.isArray(rawOs.unlockedDiaryIds)
        ? (rawOs.unlockedDiaryIds.filter((x): x is string => typeof x === 'string').slice(0, 40))
        : [],
      zones: Array.isArray(rawOs.zones)
        ? (rawOs.zones.slice(0, 12) as MansionMirrorPayload['os']['zones'])
        : [],
      bookmarkedRecords: Array.isArray(rawOs.bookmarkedRecords)
        ? (rawOs.bookmarkedRecords.filter((x): x is string => typeof x === 'string').slice(0, 40))
        : [],
      archiveNotes:
        rawOs.archiveNotes && typeof rawOs.archiveNotes === 'object'
          ? (rawOs.archiveNotes as Record<string, string>)
          : {},
      diaryNotes:
        rawOs.diaryNotes && typeof rawOs.diaryNotes === 'object'
          ? (rawOs.diaryNotes as Record<string, string>)
          : {},
      activityProgress:
        rawOs.activityProgress && typeof rawOs.activityProgress === 'object'
          ? (rawOs.activityProgress as Record<string, string>)
          : {},
    },
    appUi:
      obj.appUi && typeof obj.appUi === 'object' && !Array.isArray(obj.appUi)
        ? (obj.appUi as Record<string, unknown>)
        : {},
    pointer:
      obj.pointer && typeof obj.pointer === 'object'
        ? {
            xPct: Number((obj.pointer as Record<string, unknown>).xPct ?? 50),
            yPct: Number((obj.pointer as Record<string, unknown>).yPct ?? 50),
            clicking: Boolean((obj.pointer as Record<string, unknown>).clicking),
            label:
              typeof (obj.pointer as Record<string, unknown>).label === 'string'
                ? String((obj.pointer as Record<string, unknown>).label).slice(0, 32)
                : undefined,
          }
        : null,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}

function broadcastMirrorToAdmins(
  conn: ConnectionState,
  mansionDeviceId: string,
  mirror: MansionMirrorPayload
): void {
  for (const entries of socketsByKey.values()) {
    for (const entry of entries) {
      if (entry.connectionId !== conn.id || entry.role !== 'admin') continue;
      if (entry.ws.readyState !== WebSocket.OPEN) continue;
      entry.ws.send(
        JSON.stringify({
          type: 'mansion:mirror',
          data: { deviceId: mansionDeviceId, mirror },
        })
      );
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      standardConnectionCode: getStandardConnectionCode(),
      connectionsCount: Object.keys(store.connections).length,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/auth/status', (req, res) => {
    const codeParam =
      typeof req.query.code === 'string' ? req.query.code : undefined;
    const standardCode = getStandardConnectionCode();
    const conn =
      findConnectionByCode(codeParam) ??
      findConnectionByCode(standardCode) ??
      store.connections[DEFAULT_CONNECTION_ID];
    const isMain = conn.id === DEFAULT_CONNECTION_ID;

    res.json({
      initialized: isConnectionInitialized(conn),
      envAdminConfigured: isMain && Boolean(getEnvAdminPin()),
      envMansionConfigured: isMain && Boolean(getEnvMansionPin()),
      standardConnectionCode: standardCode,
      networkInfo: buildNetworkInfo(conn),
      connections: listAvailableConnections(),
    });
  });

  // Create a brand new isolated escape-room Connection / Session
  app.post('/api/connections/create', (req, res) => {
    const body = req.body as {
      name?: unknown;
      code?: unknown;
      adminPin?: unknown;
      mansionPin?: unknown;
      deviceId?: unknown;
      deviceName?: unknown;
    };

    const name =
      typeof body.name === 'string' ? body.name.trim().slice(0, 48) : '';
    const requestedCode =
      typeof body.code === 'string' ? sanitizeConnectionCode(body.code) : '';
    const adminPin = typeof body.adminPin === 'string' ? body.adminPin.trim() : '';
    const mansionPin =
      typeof body.mansionPin === 'string' ? body.mansionPin.trim() : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Connection name must be at least 2 characters.' });
      return;
    }
    if (adminPin.length < 4 || adminPin.length > 16) {
      res.status(400).json({ error: 'Admin PIN must be 4 to 16 characters.' });
      return;
    }
    if (mansionPin.length < 4 || mansionPin.length > 16) {
      res.status(400).json({ error: 'MansionOS PIN must be 4 to 16 characters.' });
      return;
    }

    const finalCode = requestedCode || generateConnectionCode();
    if (finalCode.length < 3) {
      res.status(400).json({ error: 'Connection code must be at least 3 characters.' });
      return;
    }
    if (findConnectionByCode(finalCode)) {
      res.status(409).json({
        error: `Connection code "${finalCode}" is already in use. Choose another code.`,
      });
      return;
    }

    const connId = finalCode;
    const conn = createConnectionState(connId, finalCode, name);
    conn.pinHashes.admin = hashPin(adminPin);
    conn.pinHashes.mansion = hashPin(mansionPin);
    const owner = ensurePrimaryOwner(conn);

    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim()
        : `admin-${crypto.randomBytes(4).toString('hex')}`;
    const device = upsertDevice(conn, {
      deviceId,
      role: 'admin',
      name:
        typeof body.deviceName === 'string' ? body.deviceName.trim() : owner.name,
      online: hasOpenSocket(conn.id, deviceId),
      adminAccountId: owner.id,
      adminRole: 'Owner',
    });

    store.connections[connId] = conn;
    addNetworkLog(
      conn,
      'Connection',
      'Info',
      `Created connection "${conn.name}" with code ${conn.code}.`
    );
    saveStore(store);

    const token = signToken({
      role: 'admin',
      deviceId: device.id,
      connectionId: conn.id,
      adminAccountId: owner.id,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24,
    });

    res.json({
      ok: true,
      token,
      role: 'admin',
      connection: buildConnectionSummary(conn),
      device,
    });
  });

  // First-run atomic PIN configuration for MAIN connection when env secrets are unset
  app.post('/api/auth/setup', (req, res) => {
    const mainConn = store.connections[DEFAULT_CONNECTION_ID];
    if (isConnectionInitialized(mainConn)) {
      res.status(409).json({
        error: 'Default connection PINs are already configured on the server.',
      });
      return;
    }

    const body = req.body as {
      adminPin?: unknown;
      mansionPin?: unknown;
      deviceId?: unknown;
      deviceName?: unknown;
    };
    const adminPin = typeof body.adminPin === 'string' ? body.adminPin.trim() : '';
    const mansionPin =
      typeof body.mansionPin === 'string' ? body.mansionPin.trim() : '';

    if (adminPin.length < 4 || adminPin.length > 16) {
      res
        .status(400)
        .json({ error: 'Admin PIN must be between 4 and 16 characters.' });
      return;
    }
    if (mansionPin.length < 4 || mansionPin.length > 16) {
      res
        .status(400)
        .json({ error: 'MansionOS PIN must be between 4 and 16 characters.' });
      return;
    }

    mainConn.pinHashes.admin = hashPin(adminPin);
    mainConn.pinHashes.mansion = hashPin(mansionPin);
    const owner = ensurePrimaryOwner(mainConn);

    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim()
        : `admin-${crypto.randomBytes(4).toString('hex')}`;
    const device = upsertDevice(mainConn, {
      deviceId,
      role: 'admin',
      name:
        typeof body.deviceName === 'string' ? body.deviceName.trim() : owner.name,
      online: hasOpenSocket(mainConn.id, deviceId),
      adminAccountId: owner.id,
      adminRole: 'Owner',
    });

    addNetworkLog(
      mainConn,
      'Auth',
      'Info',
      'Initial MansionOS & Admin Center PINs configured on server.'
    );
    saveStore(store);

    const token = signToken({
      role: 'admin',
      deviceId: device.id,
      connectionId: mainConn.id,
      adminAccountId: owner.id,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24,
    });

    res.json({
      ok: true,
      token,
      role: 'admin',
      connection: buildConnectionSummary(mainConn),
      device,
    });
  });

  // Connect to any existing Connection by Code + Role + PIN (supports Owner + invited Admins)
  app.post('/api/auth/verify', (req, res) => {
    const body = req.body as {
      code?: unknown;
      role?: unknown;
      pin?: unknown;
      deviceId?: unknown;
      deviceName?: unknown;
    };
    const requestedCode = typeof body.code === 'string' ? body.code.trim() : '';
    const conn = findConnectionByCode(requestedCode || DEFAULT_CONNECTION_ID);

    if (!conn) {
      res.status(404).json({
        error: `Connection "${requestedCode}" not found. Check the connection code or create a new connection.`,
      });
      return;
    }

    if (!isConnectionInitialized(conn)) {
      res.status(428).json({
        error: 'Initial PIN setup is required before signing in.',
      });
      return;
    }

    const role =
      body.role === 'admin'
        ? 'admin'
        : body.role === 'mansion'
        ? 'mansion'
        : null;
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

    if (!role) {
      res.status(400).json({ error: 'Invalid access role.' });
      return;
    }

    let matchedAdmin: AdminAccountRecord | null = null;
    if (role === 'admin') {
      ensurePrimaryOwner(conn);
      if (verifyRolePin(conn, 'admin', pin)) {
        matchedAdmin = ensurePrimaryOwner(conn);
      } else {
        const candidate = conn.admins.find(
          (a) => !a.isPrimaryOwner && a.pinHash && verifyScryptPin(pin, a.pinHash)
        );
        if (candidate) {
          if (candidate.revoked) {
            res.status(403).json({
              error: 'This administrator PIN has been revoked by the Owner.',
            });
            return;
          }
          matchedAdmin = candidate;
        }
      }

      if (!matchedAdmin) {
        addNetworkLog(
          conn,
          'Auth',
          'Warning',
          'Rejected Admin Center PIN attempt.'
        );
        saveStore(store);
        res.status(401).json({ error: 'Incorrect Admin PIN for this connection.' });
        return;
      }
    } else if (!verifyRolePin(conn, 'mansion', pin)) {
      addNetworkLog(
        conn,
        'Auth',
        'Warning',
        'Rejected MansionOS PIN attempt.'
      );
      saveStore(store);
      res.status(401).json({ error: 'Incorrect PIN for this connection.' });
      return;
    }

    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim()
        : `${role}-${crypto.randomBytes(4).toString('hex')}`;

    const customName =
      typeof body.deviceName === 'string' && body.deviceName.trim()
        ? body.deviceName.trim().slice(0, 48)
        : undefined;

    const device = upsertDevice(conn, {
      deviceId,
      role,
      name:
        role === 'admin' && matchedAdmin
          ? customName || matchedAdmin.name
          : customName,
      online: hasOpenSocket(conn.id, deviceId),
      adminAccountId: matchedAdmin?.id,
      adminRole: matchedAdmin?.role,
    });

    if (role === 'mansion') {
      markPendingDeliveriesForDevice(conn, device);
    }

    addNetworkLog(
      conn,
      'Network',
      'Info',
      `${device.name} (${
        role === 'admin' ? matchedAdmin?.role ?? 'Administrator' : 'Chromebook'
      }) authenticated.`
    );
    saveStore(store);
    broadcastFullSync(conn);

    const token = signToken({
      role,
      deviceId: device.id,
      connectionId: conn.id,
      adminAccountId: matchedAdmin?.id,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24,
    });

    res.json({
      ok: true,
      token,
      role,
      connection: buildConnectionSummary(conn),
      device,
    });
  });

  // Shared state snapshot scoped strictly to the session's Connection
  app.get('/api/network/state', requireAuth(), (req: AuthedRequest, res) => {
    const session = req.session!;
    const conn = store.connections[session.connectionId];
    const dev = conn.devices.find((d) => d.id === session.deviceId);
    if (dev) {
      dev.lastSeen = new Date().toISOString();
    }
    res.json(
      buildSnapshotForClient(
        conn,
        session.role,
        session.deviceId,
        session.adminAccountId
      )
    );
  });

  // HTTP sync fallback when restrictive networks drop WebSockets
  app.post('/api/mansion/sync-fallback', requireAuth(), (req: AuthedRequest, res) => {
    const session = req.session!;
    const conn = store.connections[session.connectionId];
    const dev = conn.devices.find((d) => d.id === session.deviceId);
    if (dev) {
      dev.lastSeen = new Date().toISOString();
      if (session.role === 'mansion') {
        const body = req.body as { runtime?: unknown; mirror?: unknown };
        const runtime = sanitizeRuntimeState(body.runtime);
        if (runtime) dev.runtime = runtime;
        const mirror = sanitizeMirrorPayload(body.mirror);
        if (mirror) {
          mirrorStatesByDevice.set(socketKey(conn.id, dev.id), mirror);
          broadcastMirrorToAdmins(conn, dev.id, mirror);
        }
      }
    }
    res.json(
      buildSnapshotForClient(
        conn,
        session.role,
        session.deviceId,
        session.adminAccountId
      )
    );
  });

  app.post(
    '/api/mansion/acknowledge',
    requireAuth(),
    (req: AuthedRequest, res) => {
      const session = req.session!;
      const conn = store.connections[session.connectionId];
      const body = req.body as {
        messageId?: unknown;
        notificationId?: unknown;
      };
      let changed = false;

      if (typeof body.messageId === 'string') {
        const msg = conn.messages.find((m) => m.id === body.messageId);
        if (msg) {
          if (!msg.deliveredToDeviceIds.includes(session.deviceId)) {
            msg.deliveredToDeviceIds.push(session.deviceId);
            changed = true;
          }
          if (!msg.readByDeviceIds.includes(session.deviceId)) {
            msg.readByDeviceIds.push(session.deviceId);
            changed = true;
          }
        }
      }

      if (typeof body.notificationId === 'string') {
        const notif = conn.notifications.find(
          (n) => n.id === body.notificationId
        );
        if (notif) {
          if (!notif.deliveredToDeviceIds.includes(session.deviceId)) {
            notif.deliveredToDeviceIds.push(session.deviceId);
            changed = true;
          }
          if (!notif.acknowledgedByDeviceIds.includes(session.deviceId)) {
            notif.acknowledgedByDeviceIds.push(session.deviceId);
            changed = true;
          }
        }
      }

      if (changed) {
        saveStore(store);
        broadcastFullSync(conn);
      }
      res.json({ ok: true });
    }
  );

  app.post('/api/mansion/send', requireAuth(), (req: AuthedRequest, res) => {
    const session = req.session!;
    const conn = store.connections[session.connectionId];
    const body = req.body as {
      recipient?: unknown;
      subject?: unknown;
      body?: unknown;
    };
    const subject =
      typeof body.subject === 'string' ? body.subject.trim() : '';
    const messageBody =
      typeof body.body === 'string' ? body.body.trim() : '';

    if (!subject || !messageBody) {
      res.status(400).json({ error: 'Subject and message body are required.' });
      return;
    }

    const senderDevice = conn.devices.find((d) => d.id === session.deviceId);
    const email = dispatchEmail(conn, {
      sender: senderDevice ? senderDevice.name : 'MansionOS Terminal',
      senderRole: senderDevice ? `Group: ${senderDevice.group}` : 'Chromebook',
      senderAddress: `${(senderDevice?.name || 'chromebook')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}@collectors-network.local`,
      subject,
      body: messageBody,
      targetScope: { type: 'all' },
      fromRole: 'mansion',
      fromDeviceId: session.deviceId,
    });

    res.json({ ok: true, email });
  });

  app.post(
    '/api/admin/send-email',
    requireAuth('admin', 'sendMessages'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as {
        sender?: unknown;
        senderRole?: unknown;
        senderAddress?: unknown;
        subject?: unknown;
        body?: unknown;
        targetScope?: unknown;
      };

      const targetScope = validateScope(body.targetScope);
      const subject =
        typeof body.subject === 'string' ? body.subject.trim() : '';
      const messageBody =
        typeof body.body === 'string' ? body.body.trim() : '';

      if (!targetScope || !subject || !messageBody) {
        res
          .status(400)
          .json({ error: 'Target, subject, and message body are required.' });
        return;
      }

      const sender =
        typeof body.sender === 'string' && body.sender.trim()
          ? body.sender.trim()
          : 'Clara Blackwood';
      const senderRole =
        typeof body.senderRole === 'string' && body.senderRole.trim()
          ? body.senderRole.trim()
          : "The Collector's Daughter";
      const senderAddress =
        typeof body.senderAddress === 'string' && body.senderAddress.trim()
          ? body.senderAddress.trim()
          : 'clara.blackwood@oxford-alumni.org';

      const email = dispatchEmail(conn, {
        sender,
        senderRole,
        senderAddress,
        subject,
        body: messageBody,
        targetScope,
        fromRole: 'admin',
        fromDeviceId: req.session!.deviceId,
      });

      res.json({ ok: true, email });
    }
  );

  app.post(
    '/api/admin/send-notification',
    requireAuth('admin', 'sendMessages'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as {
        kind?: unknown;
        severity?: unknown;
        title?: unknown;
        message?: unknown;
        targetScope?: unknown;
        openApp?: unknown;
      };

      const targetScope = validateScope(body.targetScope);
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message =
        typeof body.message === 'string' ? body.message.trim() : '';
      const kind =
        body.kind === 'security-alert' || body.kind === 'story-event'
          ? body.kind
          : 'notification';
      const severity: LogSeverity =
        body.severity === 'Critical' || body.severity === 'Warning'
          ? body.severity
          : 'Info';
      const openApp =
        body.openApp === 'mansion-mail' ||
        body.openApp === 'security-center' ||
        body.openApp === 'collectors-diary' ||
        body.openApp === 'system-logs'
          ? body.openApp
          : kind === 'security-alert'
          ? 'security-center'
          : undefined;

      if (!targetScope || !title || !message) {
        res
          .status(400)
          .json({ error: 'Target, title, and message are required.' });
        return;
      }

      const notification = dispatchNotification(conn, {
        kind,
        severity,
        title,
        message,
        targetScope,
        openApp,
      });

      res.json({ ok: true, notification });
    }
  );

  app.post(
    '/api/admin/schedule',
    requireAuth('admin', 'sendMessages'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as {
        kind?: unknown;
        title?: unknown;
        sender?: unknown;
        senderRole?: unknown;
        subject?: unknown;
        body?: unknown;
        severity?: unknown;
        targetScope?: unknown;
        triggerAt?: unknown;
      };

      const targetScope = validateScope(body.targetScope);
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const eventBody = typeof body.body === 'string' ? body.body.trim() : '';
      const triggerAt =
        typeof body.triggerAt === 'string' ? body.triggerAt : '';
      const triggerTime = Date.parse(triggerAt);

      if (!targetScope || !title || !eventBody || Number.isNaN(triggerTime)) {
        res.status(400).json({
          error: 'Valid target, title, content, and schedule time are required.',
        });
        return;
      }

      const kind =
        body.kind === 'email' ||
        body.kind === 'security-alert' ||
        body.kind === 'story-event'
          ? body.kind
          : 'notification';
      const severity: LogSeverity =
        body.severity === 'Critical' || body.severity === 'Warning'
          ? body.severity
          : 'Info';

      const scheduled: ScheduledEvent = {
        id: `sched-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        kind,
        title,
        sender:
          typeof body.sender === 'string' && body.sender.trim()
            ? body.sender.trim()
            : 'Clara Blackwood',
        senderRole:
          typeof body.senderRole === 'string' && body.senderRole.trim()
            ? body.senderRole.trim()
            : "The Collector's Daughter",
        subject:
          typeof body.subject === 'string' && body.subject.trim()
            ? body.subject.trim()
            : title,
        body: eventBody,
        severity,
        targetScope,
        triggerAt: new Date(triggerTime).toISOString(),
        status: 'Pending',
        createdAt: new Date().toISOString(),
      };

      conn.scheduledEvents = [scheduled, ...conn.scheduledEvents];
      addNetworkLog(
        conn,
        'Scheduler',
        'Info',
        `Scheduled ${kind} "${title}" for ${new Date(
          triggerTime
        ).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
      );
      saveStore(store);
      broadcastFullSync(conn);

      res.json({ ok: true, scheduled });
    }
  );

  app.delete(
    '/api/admin/schedule/:id',
    requireAuth('admin', 'sendMessages'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const target = conn.scheduledEvents.find((s) => s.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Scheduled event not found.' });
        return;
      }
      if (target.status === 'Pending') {
        target.status = 'Cancelled';
        saveStore(store);
        broadcastFullSync(conn);
      }
      res.json({ ok: true });
    }
  );

  app.patch(
    '/api/admin/devices/:id',
    requireAuth('admin', 'manageDevices'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const device = conn.devices.find((d) => d.id === req.params.id);
      if (!device) {
        res.status(404).json({ error: 'Device not found.' });
        return;
      }

      const lock = conn.deviceLocks[device.id];
      if (
        lock &&
        lock.adminAccountId !== req.adminAccount!.id &&
        req.adminAccount!.role !== 'Owner'
      ) {
        res.status(409).json({
          error: `Device is currently locked for editing by ${lock.adminName}.`,
        });
        return;
      }

      const body = req.body as { name?: unknown; group?: unknown };
      if (typeof body.name === 'string' && body.name.trim()) {
        device.name = body.name.trim().slice(0, 48);
      }
      if (typeof body.group === 'string' && body.group.trim()) {
        const g = body.group.trim().slice(0, 32);
        device.group = g;
        if (device.role === 'mansion' && !conn.groups.includes(g)) {
          conn.groups.push(g);
        }
      }

      addNetworkLog(
        conn,
        'Admin',
        'Info',
        `${req.adminAccount!.name} updated device ${device.name} (Team: ${device.group}).`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true, device });
    }
  );

  app.delete(
    '/api/admin/devices/:id',
    requireAuth('admin', 'manageDevices'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const idx = conn.devices.findIndex((d) => d.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Device not found.' });
        return;
      }
      const removed = conn.devices[idx];
      if (removed.online) {
        res
          .status(400)
          .json({ error: 'Cannot remove a currently online device.' });
        return;
      }
      conn.devices.splice(idx, 1);
      delete conn.deviceLocks[removed.id];
      mirrorStatesByDevice.delete(socketKey(conn.id, removed.id));
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true });
    }
  );

  // Exclusive Remote Takeover Lock: lets an authorized Admin take full control of a Chromebook screen while pausing player input
  app.post(
    '/api/admin/devices/:id/takeover',
    requireAuth('admin', 'remoteControl'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const device = conn.devices.find((d) => d.id === req.params.id);
      if (!device || device.role !== 'mansion') {
        res.status(404).json({ error: 'MansionOS device not found.' });
        return;
      }

      const lock = conn.deviceLocks[device.id];
      if (
        lock &&
        lock.adminAccountId !== req.adminAccount!.id &&
        req.adminAccount!.role !== 'Owner'
      ) {
        res.status(409).json({
          error: `"${device.name}" is locked for editing by ${lock.adminName}.`,
        });
        return;
      }

      const body = req.body as { active?: unknown };
      const wantActive = Boolean(body.active);

      if (wantActive) {
        const existing = device.controlSession;
        if (
          existing &&
          existing.adminAccountId !== req.adminAccount!.id &&
          req.adminAccount!.role !== 'Owner'
        ) {
          res.status(409).json({
            error: `"${device.name}" is already being controlled by ${existing.adminName}.`,
          });
          return;
        }
        const sessionInfo: DeviceControlSession = {
          adminAccountId: req.adminAccount!.id,
          adminName: req.adminAccount!.name,
          adminDeviceId: req.session!.deviceId,
          startedAt: new Date().toISOString(),
        };
        device.controlSession = sessionInfo;
        addNetworkLog(
          conn,
          'Control',
          'Warning',
          `${req.adminAccount!.name} took live screen control of ${device.name}.`
        );
      } else {
        const existing = device.controlSession;
        if (
          existing &&
          existing.adminAccountId !== req.adminAccount!.id &&
          req.adminAccount!.role !== 'Owner'
        ) {
          res.status(403).json({
            error: `Only ${existing.adminName} or the Owner can release control.`,
          });
          return;
        }
        device.controlSession = null;
        addNetworkLog(
          conn,
          'Control',
          'Info',
          `${req.adminAccount!.name} released screen control of ${device.name}.`
        );
      }

      saveStore(store);
      sendDirectToDevice(conn, device.id, 'control:session', {
        controlSession: device.controlSession ?? null,
      });
      broadcastFullSync(conn);
      res.json({ ok: true, controlSession: device.controlSession ?? null });
    }
  );

  // Standardize Connection + Onboarding Presets (Owner only)
  app.post(
    '/api/admin/connections/standardize',
    requireAuth('admin', 'manageAdmins'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as {
        makeStandard?: unknown;
        defaultGroup?: unknown;
        defaultAssignedApps?: unknown;
      };

      if (body.makeStandard === true) {
        store.standardConnectionCode = conn.code;
      }
      if (typeof body.defaultGroup === 'string' && body.defaultGroup.trim()) {
        const g = body.defaultGroup.trim().slice(0, 32);
        conn.defaultGroup = g;
        if (!conn.groups.includes(g)) conn.groups.push(g);
      } else if (body.defaultGroup === '') {
        conn.defaultGroup = undefined;
      }

      if (Array.isArray(body.defaultAssignedApps)) {
        conn.defaultAssignedApps = Array.from(
          new Set(body.defaultAssignedApps.filter(isValidAssignedAppId))
        );
      }

      addNetworkLog(
        conn,
        'Connection',
        'Info',
        `${req.adminAccount!.name} updated Standard Room configuration (Standard=${
          store.standardConnectionCode
        }).`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({
        ok: true,
        standardConnectionCode: getStandardConnectionCode(),
        networkInfo: buildNetworkInfo(conn),
        connections: listAvailableConnections(),
      });
    }
  );

  // Delete an unused non-standard Connection (Owner only)
  app.delete(
    '/api/admin/connections/:code',
    requireAuth('admin', 'manageAdmins'),
    (req: AuthedRequest, res) => {
      const targetCode = sanitizeConnectionCode(String(req.params.code || ''));
      const target = findConnectionByCode(targetCode);
      if (!target) {
        res.status(404).json({ error: 'Connection not found.' });
        return;
      }
      if (target.id === DEFAULT_CONNECTION_ID) {
        res.status(400).json({ error: 'The MAIN connection cannot be deleted.' });
        return;
      }
      if (target.code.toUpperCase() === getStandardConnectionCode().toUpperCase()) {
        res.status(400).json({
          error: 'Cannot delete the active Standard Default connection. Set another connection as standard first.',
        });
        return;
      }
      if (target.id === req.session!.connectionId) {
        res.status(400).json({
          error: 'Switch to another connection (such as MAIN) before deleting this one.',
        });
        return;
      }

      for (const d of target.devices) {
        mirrorStatesByDevice.delete(socketKey(target.id, d.id));
        const set = socketsByKey.get(socketKey(target.id, d.id));
        if (set) {
          for (const entry of set) {
            if (entry.ws.readyState === WebSocket.OPEN) {
              entry.ws.close(4000, 'Connection removed');
            }
          }
          socketsByKey.delete(socketKey(target.id, d.id));
        }
      }

      delete store.connections[target.id];
      saveStore(store);
      res.json({ ok: true, connections: listAvailableConnections() });
    }
  );

  app.post(
    '/api/admin/devices/:id/lock',
    requireAuth('admin'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const perms = req.effectivePermissions!;
      if (!perms.manageDevices && !perms.assignApps && !perms.remoteControl) {
        res.status(403).json({ error: 'Permission denied to lock devices.' });
        return;
      }
      const device = conn.devices.find((d) => d.id === req.params.id);
      if (!device) {
        res.status(404).json({ error: 'Device not found.' });
        return;
      }

      const body = req.body as { locked?: unknown };
      const wantLock = Boolean(body.locked);
      const existing = conn.deviceLocks[device.id];

      if (wantLock) {
        if (
          existing &&
          existing.adminAccountId !== req.adminAccount!.id &&
          req.adminAccount!.role !== 'Owner'
        ) {
          res.status(409).json({
            error: `Already locked by ${existing.adminName}.`,
          });
          return;
        }
        conn.deviceLocks[device.id] = {
          adminAccountId: req.adminAccount!.id,
          adminName: req.adminAccount!.name,
          lockedAt: new Date().toISOString(),
        };
      } else {
        if (
          existing &&
          existing.adminAccountId !== req.adminAccount!.id &&
          req.adminAccount!.role !== 'Owner'
        ) {
          res.status(403).json({
            error: `Only ${existing.adminName} or the Owner can release this lock.`,
          });
          return;
        }
        delete conn.deviceLocks[device.id];
      }

      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true, deviceLocks: conn.deviceLocks });
    }
  );

  app.post(
    '/api/admin/groups',
    requireAuth('admin', 'manageDevices'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as { name?: unknown };
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 32) : '';
      if (!name) {
        res.status(400).json({ error: 'Group name is required.' });
        return;
      }
      if (!conn.groups.includes(name)) {
        conn.groups.push(name);
        saveStore(store);
        broadcastFullSync(conn);
      }
      res.json({ ok: true, groups: conn.groups });
    }
  );

  // Multi-Admin Management (Owner only)
  app.post(
    '/api/admin/admins',
    requireAuth('admin', 'manageAdmins'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as {
        name?: unknown;
        role?: unknown;
        pin?: unknown;
        permissions?: unknown;
      };

      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 48) : '';
      const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
      const role: AdminTierRole =
        body.role === 'Administrator'
          ? 'Administrator'
          : body.role === 'Assistant'
          ? 'Assistant'
          : 'Assistant';

      if (name.length < 2) {
        res.status(400).json({ error: 'Admin display name must be at least 2 characters.' });
        return;
      }
      if (pin.length < 4 || pin.length > 16) {
        res.status(400).json({ error: 'Invite PIN must be 4 to 16 characters.' });
        return;
      }

      // Ensure PIN doesn't collide with master Owner PIN or another active Admin PIN
      if (verifyRolePin(conn, 'admin', pin)) {
        res.status(409).json({
          error: 'PIN must differ from the Owner Master Admin PIN.',
        });
        return;
      }
      const duplicatePin = conn.admins.some(
        (a) => !a.isPrimaryOwner && a.pinHash && verifyScryptPin(pin, a.pinHash)
      );
      if (duplicatePin) {
        res.status(409).json({
          error: 'Another admin account already uses that PIN. Choose a unique PIN.',
        });
        return;
      }

      const rawPerms =
        body.permissions && typeof body.permissions === 'object'
          ? (body.permissions as Partial<AdminPermissions>)
          : {};
      const basePerms = defaultPermissionsForRole(role);
      const permissions: AdminPermissions =
        role === 'Administrator'
          ? basePerms
          : {
              manageAdmins: false,
              manageDevices: Boolean(rawPerms.manageDevices),
              assignApps:
                rawPerms.assignApps !== undefined
                  ? Boolean(rawPerms.assignApps)
                  : true,
              sendMessages:
                rawPerms.sendMessages !== undefined
                  ? Boolean(rawPerms.sendMessages)
                  : true,
              remoteControl: Boolean(rawPerms.remoteControl),
              monitorMedia: Boolean(rawPerms.monitorMedia),
            };

      const account: AdminAccountRecord = {
        id: `adm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name,
        role,
        permissions,
        pinHash: hashPin(pin),
        createdBy: req.adminAccount!.name,
        createdAt: new Date().toISOString(),
        revoked: false,
        isPrimaryOwner: false,
      };

      conn.admins.push(account);
      addNetworkLog(
        conn,
        'Auth',
        'Info',
        `${req.adminAccount!.name} invited ${account.name} (${account.role}).`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true, admin: toPublicAdminSummary(account) });
    }
  );

  app.patch(
    '/api/admin/admins/:id',
    requireAuth('admin', 'manageAdmins'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const target = conn.admins.find((a) => a.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }
      if (target.isPrimaryOwner) {
        res.status(403).json({
          error: 'The Primary Owner account cannot be demoted or revoked.',
        });
        return;
      }

      const body = req.body as {
        role?: unknown;
        permissions?: unknown;
        revoked?: unknown;
        name?: unknown;
      };

      if (typeof body.name === 'string' && body.name.trim().length >= 2) {
        target.name = body.name.trim().slice(0, 48);
      }

      if (body.role === 'Administrator' || body.role === 'Assistant') {
        target.role = body.role;
        if (body.role === 'Administrator') {
          target.permissions = defaultPermissionsForRole('Administrator');
        }
      }

      if (body.permissions && typeof body.permissions === 'object') {
        const rawP = body.permissions as Partial<AdminPermissions>;
        if (target.role === 'Assistant') {
          target.permissions = {
            manageAdmins: false,
            manageDevices: Boolean(rawP.manageDevices),
            assignApps: Boolean(rawP.assignApps),
            sendMessages: Boolean(rawP.sendMessages),
            remoteControl: Boolean(rawP.remoteControl),
            monitorMedia: Boolean(rawP.monitorMedia),
          };
        }
      }

      if (typeof body.revoked === 'boolean') {
        target.revoked = body.revoked;
        if (target.revoked) {
          disconnectAdminSockets(
            conn,
            target.id,
            'Your administrator access was revoked by the Owner.'
          );
          for (const d of conn.devices) {
            if (d.role === 'admin' && d.adminAccountId === target.id) {
              d.online = false;
              d.managingDeviceId = null;
              d.managingLabel = undefined;
            }
          }
          for (const [devId, lock] of Object.entries(conn.deviceLocks)) {
            if (lock.adminAccountId === target.id) {
              delete conn.deviceLocks[devId];
            }
          }
        }
      }

      addNetworkLog(
        conn,
        'Auth',
        target.revoked ? 'Warning' : 'Info',
        `${req.adminAccount!.name} updated ${target.name} (${target.role}${
          target.revoked ? ' · Revoked' : ''
        }).`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true, admin: toPublicAdminSummary(target) });
    }
  );

  app.delete(
    '/api/admin/admins/:id',
    requireAuth('admin', 'manageAdmins'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const idx = conn.admins.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }
      const target = conn.admins[idx];
      if (target.isPrimaryOwner) {
        res.status(403).json({
          error: 'The Primary Owner account cannot be removed.',
        });
        return;
      }

      disconnectAdminSockets(
        conn,
        target.id,
        'Your administrator account was removed by the Owner.'
      );
      conn.admins.splice(idx, 1);
      for (const d of conn.devices) {
        if (d.role === 'admin' && d.adminAccountId === target.id) {
          d.online = false;
          d.managingDeviceId = null;
        }
      }
      for (const [devId, lock] of Object.entries(conn.deviceLocks)) {
        if (lock.adminAccountId === target.id) {
          delete conn.deviceLocks[devId];
        }
      }

      addNetworkLog(
        conn,
        'Auth',
        'Warning',
        `${req.adminAccount!.name} removed administrator "${target.name}".`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true });
    }
  );

  // App Assignment & Custom Collections (requires assignApps)
  app.post(
    '/api/admin/apps/assign',
    requireAuth('admin', 'assignApps'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as {
        targetScope?: unknown;
        mode?: unknown;
        appIds?: unknown;
        enabled?: unknown;
      };

      const targetScope = validateScope(body.targetScope);
      const mode =
        body.mode === 'replace' ||
        body.mode === 'remove' ||
        body.mode === 'toggle'
          ? body.mode
          : 'deploy';
      const appIds = Array.isArray(body.appIds)
        ? body.appIds.filter(isValidAssignedAppId)
        : [];

      if (!targetScope) {
        res.status(400).json({ error: 'Valid target scope is required.' });
        return;
      }
      if (mode !== 'replace' && appIds.length === 0) {
        res.status(400).json({ error: 'Select at least one application.' });
        return;
      }

      const targets = conn.devices.filter((d) => matchesScope(d, targetScope));
      if (targets.length === 0) {
        res.status(404).json({ error: 'No MansionOS devices match target.' });
        return;
      }

      // Check device edit locks
      for (const dev of targets) {
        const lock = conn.deviceLocks[dev.id];
        if (
          lock &&
          lock.adminAccountId !== req.adminAccount!.id &&
          req.adminAccount!.role !== 'Owner'
        ) {
          res.status(409).json({
            error: `"${dev.name}" is currently locked by ${lock.adminName}.`,
          });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const adminName = req.adminAccount!.name;

      for (const dev of targets) {
        const existing = Array.isArray(dev.assignedApps) ? dev.assignedApps : [];
        if (mode === 'replace') {
          const nextList: AssignedAppEntry[] = appIds.map((appId) => {
            const prev = existing.find((e) => e.appId === appId);
            return (
              prev ?? {
                appId,
                enabled: true,
                assignedAt: nowIso,
                assignedBy: adminName,
              }
            );
          });
          dev.assignedApps = nextList;
        } else if (mode === 'deploy') {
          const map = new Map(existing.map((e) => [e.appId, e]));
          for (const appId of appIds) {
            const prev = map.get(appId);
            map.set(appId, {
              appId,
              enabled: true,
              assignedAt: prev?.assignedAt ?? nowIso,
              assignedBy: adminName,
            });
          }
          dev.assignedApps = Array.from(map.values());
        } else if (mode === 'remove') {
          const removeSet = new Set(appIds);
          dev.assignedApps = existing.filter((e) => !removeSet.has(e.appId));
        } else if (mode === 'toggle') {
          const enableVal = Boolean(body.enabled);
          const toggleSet = new Set(appIds);
          dev.assignedApps = existing.map((e) =>
            toggleSet.has(e.appId) ? { ...e, enabled: enableVal } : e
          );
        }
      }

      addNetworkLog(
        conn,
        'Apps',
        'Info',
        `${adminName} ran "${mode}" (${appIds.length} apps) on ${formatTargetLabel(
          conn,
          targetScope
        )}.`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({
        ok: true,
        updatedCount: targets.length,
        timestamp: nowIso,
      });
    }
  );

  app.post(
    '/api/admin/apps/collections',
    requireAuth('admin', 'assignApps'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as { name?: unknown; appIds?: unknown };
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 48) : '';
      const appIds = Array.isArray(body.appIds)
        ? body.appIds.filter(isValidAssignedAppId)
        : [];

      if (name.length < 2 || appIds.length === 0) {
        res.status(400).json({
          error: 'Collection name (2+ chars) and at least one app are required.',
        });
        return;
      }

      const collection: AppCollection = {
        id: `col-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name,
        appIds: Array.from(new Set(appIds)),
        createdBy: req.adminAccount!.name,
        createdAt: new Date().toISOString(),
      };
      conn.customCollections = [collection, ...conn.customCollections].slice(
        0,
        30
      );
      addNetworkLog(
        conn,
        'Apps',
        'Info',
        `${req.adminAccount!.name} saved collection "${collection.name}" (${collection.appIds.length} apps).`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true, collection });
    }
  );

  app.delete(
    '/api/admin/apps/collections/:id',
    requireAuth('admin', 'assignApps'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const idx = conn.customCollections.findIndex(
        (c) => c.id === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Collection not found.' });
        return;
      }
      conn.customCollections.splice(idx, 1);
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/admin/pins',
    requireAuth('admin', 'manageAdmins'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const isMain = conn.id === DEFAULT_CONNECTION_ID;
      const body = req.body as {
        mansionPin?: unknown;
        adminPin?: unknown;
      };
      const mansionPin =
        typeof body.mansionPin === 'string' ? body.mansionPin.trim() : '';
      const adminPin =
        typeof body.adminPin === 'string' ? body.adminPin.trim() : '';

      if (!mansionPin && !adminPin) {
        res.status(400).json({ error: 'Provide at least one new PIN.' });
        return;
      }

      if (mansionPin) {
        if (mansionPin.length < 4 || mansionPin.length > 16) {
          res
            .status(400)
            .json({ error: 'MansionOS PIN must be 4 to 16 characters.' });
          return;
        }
        if (isMain && getEnvMansionPin()) {
          res.status(409).json({
            error: 'MANSION_PIN is locked by server environment secrets on MAIN.',
          });
          return;
        }
        conn.pinHashes.mansion = hashPin(mansionPin);
      }

      if (adminPin) {
        if (adminPin.length < 4 || adminPin.length > 16) {
          res
            .status(400)
            .json({ error: 'Admin Center PIN must be 4 to 16 characters.' });
          return;
        }
        if (isMain && getEnvAdminPin()) {
          res.status(409).json({
            error: 'ADMIN_PIN is locked by server environment secrets on MAIN.',
          });
          return;
        }
        conn.pinHashes.admin = hashPin(adminPin);
      }

      addNetworkLog(
        conn,
        'Auth',
        'Warning',
        `Access PIN configuration updated by ${req.adminAccount!.name}.`
      );
      saveStore(store);
      broadcastFullSync(conn);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/admin/remote-command',
    requireAuth('admin'),
    (req: AuthedRequest, res) => {
      const conn = store.connections[req.session!.connectionId];
      const body = req.body as {
        targetScope?: unknown;
        action?: unknown;
      };
      const targetScope = validateScope(body.targetScope);
      const action = validateRemoteCommandAction(
        body.action,
        req.session!.deviceId
      );

      if (!targetScope || !action) {
        res.status(400).json({ error: 'Valid target and remote action are required.' });
        return;
      }

      const perms = req.effectivePermissions!;
      const isMediaAction =
        action.type === 'media-request' || action.type === 'media-stop';
      if (isMediaAction && !perms.monitorMedia) {
        res.status(403).json({
          error: 'Permission denied: your role cannot monitor camera/microphone.',
        });
        return;
      }
      if (!isMediaAction && !perms.remoteControl) {
        res.status(403).json({
          error: 'Permission denied: your role cannot send remote controls.',
        });
        return;
      }

      // Enforce device edit lock on non-Owner callers
      const targets = conn.devices.filter((d) => matchesScope(d, targetScope));
      for (const dev of targets) {
        const lock = conn.deviceLocks[dev.id];
        if (
          lock &&
          lock.adminAccountId !== req.adminAccount!.id &&
          req.adminAccount!.role !== 'Owner'
        ) {
          res.status(409).json({
            error: `"${dev.name}" is locked for editing by ${lock.adminName}.`,
          });
          return;
        }
      }

      addNetworkLog(
        conn,
        'Control',
        action.type === 'media-request' || action.type === 'reset-session'
          ? 'Warning'
          : 'Info',
        `${req.adminAccount!.name} sent "${action.type}" -> ${formatTargetLabel(
          conn,
          targetScope
        )}.`
      );
      saveStore(store);

      broadcastEvent(
        conn,
        'remote:command',
        () => ({ action, issuedAt: new Date().toISOString() }),
        targetScope
      );
      broadcastFullSync(conn);
      res.json({ ok: true, action });
    }
  );

  // Frontend middleware / static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path === '/ws') {
        res.status(404).json({ error: 'Not found.' });
        return;
      }
      if (!fs.existsSync(indexHtml)) {
        res.status(503).send('Production bundle not built yet. Run npm run build.');
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const handleSocketDisconnect = (conn: ConnectionState, entry: SocketEntry) => {
    const key = socketKey(entry.connectionId, entry.deviceId);
    const currentSet = socketsByKey.get(key);
    if (currentSet) {
      currentSet.delete(entry);
      if (currentSet.size === 0) {
        socketsByKey.delete(key);
      }
    }
    const stillOpen = hasOpenSocket(entry.connectionId, entry.deviceId);
    if (!stillOpen) {
      const d = conn.devices.find((item) => item.id === entry.deviceId);
      if (d) {
        d.online = false;
        d.lastSeen = new Date().toISOString();
        d.managingDeviceId = null;
        d.managingLabel = undefined;
        if (entry.adminAccountId) {
          for (const [devId, lock] of Object.entries(conn.deviceLocks)) {
            if (lock.adminAccountId === entry.adminAccountId) {
              delete conn.deviceLocks[devId];
            }
          }
          // Release any active Remote Control Takeover held by the disconnected admin
          for (const mansionDev of conn.devices) {
            if (
              mansionDev.controlSession &&
              (mansionDev.controlSession.adminAccountId === entry.adminAccountId ||
                mansionDev.controlSession.adminDeviceId === entry.deviceId)
            ) {
              mansionDev.controlSession = null;
              sendDirectToDevice(conn, mansionDev.id, 'control:session', {
                controlSession: null,
              });
            }
          }
        }
        saveStore(store);
        broadcastFullSync(conn);
      }
    }
  };

  // Ping/pong protocol reaper to prune dead sockets (phone sleep, closed lid, dropped Wi-Fi)
  const wsHeartbeatTimer = setInterval(() => {
    for (const entries of socketsByKey.values()) {
      for (const entry of Array.from(entries)) {
        if (entry.ws.readyState !== WebSocket.OPEN) {
          const conn = store.connections[entry.connectionId];
          if (conn) handleSocketDisconnect(conn, entry);
          continue;
        }
        if (!entry.isAlive) {
          entry.ws.terminate();
          const conn = store.connections[entry.connectionId];
          if (conn) handleSocketDisconnect(conn, entry);
          continue;
        }
        entry.isAlive = false;
        try {
          entry.ws.ping();
        } catch {
          entry.ws.terminate();
        }
      }
    }
  }, 10000);
  wss.on('close', () => clearInterval(wsHeartbeatTimer));

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    const token = url.searchParams.get('token') || '';
    const session = verifyToken(token);
    const conn = session ? store.connections[session.connectionId] : null;

    if (!session || !conn) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    const deviceId = session.deviceId;
    const role = session.role;
    const connectionId = conn.id;
    const adminAcc =
      role === 'admin' ? resolveAdminAccountForSession(conn, session) : null;

    if (role === 'admin' && (!adminAcc || adminAcc.revoked)) {
      ws.close(4003, 'Access revoked');
      return;
    }

    const key = socketKey(connectionId, deviceId);
    let setForDevice = socketsByKey.get(key);
    if (!setForDevice) {
      setForDevice = new Set();
      socketsByKey.set(key, setForDevice);
    }
    const connEntry: SocketEntry = {
      ws,
      role,
      connectionId,
      deviceId,
      adminAccountId: adminAcc?.id,
      isAlive: true,
    };
    setForDevice.add(connEntry);

    ws.on('pong', () => {
      connEntry.isAlive = true;
    });

    const device = upsertDevice(conn, {
      deviceId,
      role,
      online: true,
      adminAccountId: adminAcc?.id,
      adminRole: adminAcc?.role,
    });
    if (role === 'mansion') {
      markPendingDeliveriesForDevice(conn, device);
    }
    saveStore(store);

    ws.send(
      JSON.stringify({
        type: 'network:sync',
        data: buildSnapshotForClient(conn, role, deviceId, adminAcc?.id),
      })
    );
    broadcastFullSync(conn);

    ws.on('message', (raw) => {
      try {
        connEntry.isAlive = true;
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: Record<string, unknown>;
        };
        if (msg.type === 'ping') {
          const d = conn.devices.find((item) => item.id === deviceId);
          if (d) {
            d.lastSeen = new Date().toISOString();
          }
          ws.send(JSON.stringify({ type: 'pong', sentAt: msg.data?.sentAt }));
          return;
        }

        if (msg.type === 'mansion:state' && role === 'mansion' && msg.data) {
          const runtime = sanitizeRuntimeState(msg.data.runtime);
          const d = conn.devices.find((item) => item.id === deviceId);
          if (d && runtime) {
            d.runtime = runtime;
            d.lastSeen = new Date().toISOString();
            broadcastFullSync(conn);
          }
          return;
        }

        if (msg.type === 'mansion:mirror' && role === 'mansion' && msg.data) {
          const mirror = sanitizeMirrorPayload(msg.data.mirror);
          const d = conn.devices.find((item) => item.id === deviceId);
          if (d && mirror) {
            d.lastSeen = new Date().toISOString();
            mirrorStatesByDevice.set(socketKey(conn.id, deviceId), mirror);
            broadcastMirrorToAdmins(conn, deviceId, mirror);
          }
          return;
        }

        if (msg.type === 'control:mirror' && role === 'admin' && msg.data) {
          const currentAcc = resolveAdminAccountForSession(conn, session);
          if (!currentAcc || currentAcc.revoked) return;
          if (!resolveEffectivePermissions(currentAcc).remoteControl) return;
          const toDeviceId =
            typeof msg.data.toDeviceId === 'string' ? msg.data.toDeviceId : '';
          const targetDevice = conn.devices.find(
            (d) => d.id === toDeviceId && d.role === 'mansion'
          );
          if (!targetDevice) return;
          if (
            targetDevice.controlSession?.adminAccountId !== currentAcc.id &&
            currentAcc.role !== 'Owner'
          ) {
            return;
          }
          if (!targetDevice.controlSession) return;
          const mirror = sanitizeMirrorPayload(msg.data.mirror);
          if (!mirror) return;
          mirrorStatesByDevice.set(socketKey(conn.id, toDeviceId), mirror);
          sendDirectToDevice(conn, toDeviceId, 'control:mirror', {
            fromAdminId: deviceId,
            mirror,
          });
          broadcastMirrorToAdmins(conn, toDeviceId, mirror);
          return;
        }

        if (msg.type === 'control:pointer' && role === 'admin' && msg.data) {
          const currentAcc = resolveAdminAccountForSession(conn, session);
          if (!currentAcc || currentAcc.revoked) return;
          if (!resolveEffectivePermissions(currentAcc).remoteControl) return;
          const toDeviceId =
            typeof msg.data.toDeviceId === 'string' ? msg.data.toDeviceId : '';
          const targetDevice = conn.devices.find(
            (d) => d.id === toDeviceId && d.role === 'mansion'
          );
          if (
            !targetDevice ||
            !targetDevice.controlSession ||
            (targetDevice.controlSession.adminAccountId !== currentAcc.id &&
              currentAcc.role !== 'Owner')
          ) {
            return;
          }
          const xPct = Math.max(0, Math.min(100, Number(msg.data.xPct ?? 50)));
          const yPct = Math.max(0, Math.min(100, Number(msg.data.yPct ?? 50)));
          sendDirectToDevice(conn, toDeviceId, 'control:pointer', {
            xPct,
            yPct,
            clicking: Boolean(msg.data.clicking),
            adminName: currentAcc.name,
          });
          return;
        }

        // Track what device/section each online Admin is managing
        if (msg.type === 'admin:focus' && role === 'admin' && msg.data) {
          const currentAcc = resolveAdminAccountForSession(conn, session);
          if (!currentAcc || currentAcc.revoked) return;
          const d = conn.devices.find((item) => item.id === deviceId);
          if (d) {
            d.managingDeviceId =
              typeof msg.data.managingDeviceId === 'string' &&
              msg.data.managingDeviceId.trim()
                ? msg.data.managingDeviceId.trim()
                : null;
            d.managingLabel =
              typeof msg.data.managingLabel === 'string'
                ? msg.data.managingLabel.trim().slice(0, 64)
                : undefined;
            d.lastSeen = new Date().toISOString();
            broadcastFullSync(conn);
          }
          return;
        }

        if (
          (msg.type === 'voice:start' ||
            msg.type === 'voice:chunk' ||
            msg.type === 'voice:stop') &&
          role === 'admin' &&
          msg.data
        ) {
          const currentAcc = resolveAdminAccountForSession(conn, session);
          if (!currentAcc || currentAcc.revoked) return;
          if (!resolveEffectivePermissions(currentAcc).remoteControl) return;

          const scope = validateScope(msg.data.targetScope);
          if (!scope) return;
          if (msg.type === 'voice:chunk') {
            const pcmBase64 =
              typeof msg.data.pcmBase64 === 'string' &&
              msg.data.pcmBase64.length <= 64000
                ? msg.data.pcmBase64
                : null;
            const sampleRate =
              typeof msg.data.sampleRate === 'number' ? msg.data.sampleRate : 16000;
            if (!pcmBase64) return;
            broadcastEvent(
              conn,
              'voice:chunk',
              () => ({ fromDeviceId: deviceId, pcmBase64, sampleRate }),
              scope
            );
          } else if (msg.type === 'voice:start') {
            const senderName =
              typeof msg.data.senderName === 'string'
                ? msg.data.senderName.slice(0, 48)
                : currentAcc.name;
            broadcastEvent(
              conn,
              'voice:start',
              () => ({ fromDeviceId: deviceId, senderName }),
              scope
            );
          } else {
            broadcastEvent(conn, 'voice:stop', () => ({ fromDeviceId: deviceId }), scope);
          }
          return;
        }

        if (msg.type === 'rtc:signal' && msg.data) {
          if (role === 'admin') {
            const currentAcc = resolveAdminAccountForSession(conn, session);
            if (
              !currentAcc ||
              currentAcc.revoked ||
              !resolveEffectivePermissions(currentAcc).monitorMedia
            ) {
              return;
            }
          }
          const toDeviceId =
            typeof msg.data.toDeviceId === 'string' ? msg.data.toDeviceId : '';
          const targetDevice = conn.devices.find((d) => d.id === toDeviceId);
          if (!targetDevice || targetDevice.role === role) return;
          sendDirectToDevice(conn, toDeviceId, 'rtc:signal', {
            fromDeviceId: deviceId,
            payload: msg.data.payload,
          });
          return;
        }

        if (msg.type === 'media:frame' && role === 'mansion' && msg.data) {
          const toDeviceId =
            typeof msg.data.toDeviceId === 'string' ? msg.data.toDeviceId : '';
          const targetDevice = conn.devices.find((d) => d.id === toDeviceId);
          const jpegDataUrl =
            typeof msg.data.jpegDataUrl === 'string' ? msg.data.jpegDataUrl : '';
          if (
            !targetDevice ||
            targetDevice.role !== 'admin' ||
            !jpegDataUrl.startsWith('data:image/jpeg;base64,') ||
            jpegDataUrl.length > 350000
          ) {
            return;
          }
          sendDirectToDevice(conn, toDeviceId, 'media:frame', {
            fromDeviceId: deviceId,
            jpegDataUrl,
          });
          return;
        }

        if (msg.type === 'media:audio' && role === 'mansion' && msg.data) {
          const toDeviceId =
            typeof msg.data.toDeviceId === 'string' ? msg.data.toDeviceId : '';
          const targetDevice = conn.devices.find((d) => d.id === toDeviceId);
          const pcmBase64 =
            typeof msg.data.pcmBase64 === 'string' ? msg.data.pcmBase64 : '';
          const sampleRate =
            typeof msg.data.sampleRate === 'number' ? msg.data.sampleRate : 16000;
          if (
            !targetDevice ||
            targetDevice.role !== 'admin' ||
            !pcmBase64 ||
            pcmBase64.length > 64000
          ) {
            return;
          }
          sendDirectToDevice(conn, toDeviceId, 'media:audio', {
            fromDeviceId: deviceId,
            pcmBase64,
            sampleRate,
          });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      handleSocketDisconnect(conn, connEntry);
    });
  });

  // Real-time scheduler loop across all active connections
  setInterval(() => {
    const nowMs = Date.now();
    let anyChanged = false;
    for (const conn of Object.values(store.connections)) {
      let connDispatched = false;
      for (const ev of conn.scheduledEvents) {
        if (ev.status !== 'Pending') continue;
        if (Date.parse(ev.triggerAt) <= nowMs) {
          ev.status = 'Dispatched';
          connDispatched = true;
          anyChanged = true;
          if (ev.kind === 'email') {
            dispatchEmail(conn, {
              sender: ev.sender || 'Clara Blackwood',
              senderRole: ev.senderRole || "The Collector's Daughter",
              senderAddress: 'clara.blackwood@oxford-alumni.org',
              subject: ev.subject || ev.title,
              body: ev.body,
              targetScope: ev.targetScope,
              fromRole: 'admin',
            });
          } else {
            dispatchNotification(conn, {
              kind: ev.kind,
              severity: ev.severity,
              title: ev.title,
              message: ev.body,
              targetScope: ev.targetScope,
              openApp:
                ev.kind === 'security-alert' ? 'security-center' : 'mansion-mail',
            });
          }
        }
      }
      if (connDispatched) {
        broadcastFullSync(conn);
      }
    }
    if (anyChanged) {
      saveStore(store);
    }
  }, 1000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MansionOS & Collector's Network listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
