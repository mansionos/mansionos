export type AppId =
  | 'file-explorer'
  | 'mansion-mail'
  | 'security-center'
  | 'records-archive'
  | 'collectors-diary'
  | 'system-logs';

export type AssignedAppId =
  | 'portrait-registry'
  | 'security-override'
  | 'personal-accounts'
  | 'hidden-files'
  | 'library-catalogue'
  | 'security-archive'
  | 'research-terminal'
  | 'escape-protocol';

export type AnyMansionAppId = AppId | AssignedAppId;

export type AssignedTeamCategory =
  | 'Gallery Team'
  | 'Study Team'
  | 'Final Challenge';

export interface AssignedAppCatalogItem {
  id: AssignedAppId;
  title: string;
  shortTitle: string;
  team: AssignedTeamCategory;
  description: string;
  defaultSize: { width: number; height: number };
}

export interface AssignedAppEntry {
  appId: AssignedAppId;
  enabled: boolean;
  assignedAt: string;
  assignedBy: string;
}

export interface AppCollection {
  id: string;
  name: string;
  appIds: AssignedAppId[];
  createdBy: string;
  createdAt: string;
}

export type SnapMode = 'none' | 'left' | 'right' | 'maximized';

export interface WindowState {
  id: AppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  snapMode: SnapMode;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type FileKind = 'folder' | 'text' | 'dossier' | 'image' | 'encrypted';

export interface MansionFile {
  id: string;
  name: string;
  parentId: string | null;
  kind: FileKind;
  size: string;
  modified: string;
  summary: string;
  content?: string;
  imageUrl?: string;
  encryptionHint?: string;
  passcode?: string;
  decryptedContent?: string;
  linkedApp?: AppId;
  linkedItemId?: string;
  requiresVaultUnlock?: boolean;
}

export type MailFolder = 'inbox' | 'flagged' | 'sent' | 'drafts' | 'trash';

export interface MailAttachment {
  label: string;
  targetApp: AppId;
  targetItemId?: string;
}

export interface MansionEmail {
  id: string;
  folder: MailFolder;
  sender: string;
  senderRole: string;
  senderAddress: string;
  recipient: string;
  subject: string;
  timestamp: string;
  preview: string;
  body: string;
  isRead: boolean;
  isFlagged: boolean;
  isLiveAdminMessage?: boolean;
  targetLabel?: string;
  attachments?: MailAttachment[];
}

export interface SecurityCamera {
  id: string;
  code: string;
  name: string;
  wing: string;
  imageUrl: string;
  lastMotion: string;
  status: 'Active' | 'Motion Alert' | 'Low Light';
  note: string;
}

export interface SecurityZone {
  id: string;
  name: string;
  wing: string;
  isLocked: boolean;
  sensorStatus: 'Clear' | 'Vibration Alert' | 'Override Sealed';
  requiresCode?: string;
  codeHint?: string;
  lastChanged: string;
}

export type ArchiveStatus = 'Verified' | 'Restricted' | 'Disputed' | 'Missing';

export interface ArchiveRecord {
  id: string;
  catalogNo: string;
  title: string;
  origin: string;
  acquiredYear: number;
  wing: string;
  valuation: string;
  status: ArchiveStatus;
  imageUrl?: string;
  summary: string;
  provenance: string;
  custodianNote: string;
  clueTag?: string;
}

export interface DiaryEntry {
  id: string;
  entryNumber: string;
  dateLabel: string;
  title: string;
  mood: string;
  location: string;
  excerpt: string;
  body: string;
  isLocked?: boolean;
  unlockCode?: string;
  unlockHint?: string;
}

export type LogSeverity = 'Info' | 'Warning' | 'Critical';

export interface SystemLogEntry {
  id: string;
  timestamp: string;
  source: string;
  severity: LogSeverity;
  message: string;
  detail?: string;
}

export interface AppLaunchContext {
  selectedFileId?: string;
  selectedFolderId?: string;
  selectedEmailId?: string;
  selectedRecordId?: string;
  selectedDiaryId?: string;
  selectedCameraId?: string;
}

// Multi-Admin RBAC & Shared Network Types
export type AuthRole = 'mansion' | 'admin';

export type AdminTierRole = 'Owner' | 'Administrator' | 'Assistant';

export interface AdminPermissions {
  manageAdmins: boolean;
  manageDevices: boolean;
  assignApps: boolean;
  sendMessages: boolean;
  remoteControl: boolean;
  monitorMedia: boolean;
}

export interface AdminAccountSummary {
  id: string;
  name: string;
  role: AdminTierRole;
  permissions: AdminPermissions;
  createdBy: string;
  createdAt: string;
  revoked: boolean;
  isPrimaryOwner?: boolean;
}

export interface DeviceControlLock {
  adminAccountId: string;
  adminName: string;
  lockedAt: string;
}

export type TargetScope =
  | { type: 'all' }
  | { type: 'group'; group: string }
  | { type: 'device'; deviceId: string }
  | { type: 'devices'; deviceIds: string[] };

export interface DeviceRuntimeState {
  activeApp: AppId | null;
  openApps: AppId[];
  activeAssignedApp?: AssignedAppId | null;
  openAssignedApps?: AssignedAppId[];
  activityProgress?: Record<string, string>;
  isLocked: boolean;
  vaultUnlocked: boolean;
  cameraActive: boolean;
  micActive: boolean;
  mediaAuthorized: boolean;
}

export type RemoteCommandAction =
  | { type: 'open-app'; appId: AppId }
  | { type: 'open-assigned-app'; appId: AssignedAppId }
  | { type: 'minimize-all' }
  | { type: 'lock-screen'; locked: boolean; message?: string }
  | { type: 'reset-session' }
  | { type: 'unlock-vault' }
  | { type: 'set-sound'; enabled: boolean }
  | { type: 'media-request'; camera: boolean; mic: boolean; adminDeviceId: string }
  | { type: 'media-stop'; adminDeviceId: string }
  | { type: 'spoken-announcement'; text: string; senderName: string };

export interface DeviceControlSession {
  adminAccountId: string;
  adminName: string;
  adminDeviceId: string;
  startedAt: string;
}

export interface MirrorWindowEntry {
  id: AnyMansionAppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  snapMode: SnapMode;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MansionMirrorPayload {
  viewport: { width: number; height: number };
  os: {
    windows: WindowState[];
    assignedWindows: MirrorWindowEntry[];
    startMenuOpen: boolean;
    actionCenterOpen: boolean;
    networkPanelOpen: boolean;
    isLocked: boolean;
    dimWallpaper: boolean;
    vaultUnlocked: boolean;
    launchContext: AppLaunchContext;
    decryptedFileIds: string[];
    unlockedDiaryIds: string[];
    zones: SecurityZone[];
    bookmarkedRecords: string[];
    archiveNotes: Record<string, string>;
    diaryNotes: Record<string, string>;
    activityProgress: Record<string, string>;
  };
  appUi: Record<string, unknown>;
  pointer?: { xPct: number; yPct: number; clicking?: boolean; label?: string } | null;
  updatedAt: number;
}

export interface NetworkDevice {
  id: string;
  name: string;
  group: string;
  role: AuthRole;
  online: boolean;
  lastSeen: string;
  connectedAt: string;
  model: string;
  runtime?: DeviceRuntimeState;
  assignedApps?: AssignedAppEntry[];
  adminAccountId?: string;
  adminRole?: AdminTierRole;
  managingDeviceId?: string | null;
  managingLabel?: string;
  controlSession?: DeviceControlSession | null;
}

export interface NetworkEmail {
  id: string;
  sender: string;
  senderRole: string;
  senderAddress: string;
  recipientLabel: string;
  subject: string;
  body: string;
  preview: string;
  timestamp: string;
  createdAt: string;
  targetScope: TargetScope;
  fromRole: AuthRole;
  fromDeviceId?: string;
  deliveredToDeviceIds: string[];
  readByDeviceIds: string[];
}

export interface NetworkNotification {
  id: string;
  kind: 'notification' | 'security-alert' | 'story-event';
  severity: LogSeverity;
  title: string;
  message: string;
  targetScope: TargetScope;
  openApp?: AppId;
  createdAt: string;
  deliveredToDeviceIds: string[];
  acknowledgedByDeviceIds: string[];
}

export interface ScheduledEvent {
  id: string;
  kind: 'email' | 'notification' | 'security-alert' | 'story-event';
  title: string;
  sender?: string;
  senderRole?: string;
  subject?: string;
  body: string;
  severity: LogSeverity;
  targetScope: TargetScope;
  triggerAt: string;
  status: 'Pending' | 'Dispatched' | 'Cancelled';
  createdAt: string;
}

export interface ConnectionSummary {
  id: string;
  code: string;
  name: string;
  onlineMansionCount: number;
  totalMansionCount: number;
  adminOnline: boolean;
  createdAt: string;
  isStandard?: boolean;
}

export interface NetworkInfo {
  connectionId: string;
  connectionCode: string;
  networkName: string;
  brandName: string;
  manufacturer: string;
  adminIdentity: string;
  adminOnline: boolean;
  onlineMansionCount: number;
  totalMansionCount: number;
  standardConnectionCode: string;
  isStandard: boolean;
  defaultGroup?: string;
  defaultAssignedApps?: AssignedAppId[];
}

export interface AuthStatusResponse {
  initialized: boolean;
  envAdminConfigured: boolean;
  envMansionConfigured: boolean;
  standardConnectionCode: string;
  networkInfo: NetworkInfo;
  connections: ConnectionSummary[];
}

export interface NetworkSnapshot {
  networkInfo: NetworkInfo;
  selfDevice: NetworkDevice | null;
  selfAdmin: AdminAccountSummary | null;
  admins: AdminAccountSummary[];
  customCollections: AppCollection[];
  deviceLocks: Record<string, DeviceControlLock>;
  devices: NetworkDevice[];
  groups: string[];
  messages: NetworkEmail[];
  notifications: NetworkNotification[];
  scheduledEvents: ScheduledEvent[];
  networkLogs: SystemLogEntry[];
  mirrorStates?: Record<string, MansionMirrorPayload>;
}
