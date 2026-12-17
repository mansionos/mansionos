import { useState } from 'react';
import {
  Check,
  KeyRound,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import type {
  AdminAccountSummary,
  AdminPermissions,
  AdminTierRole,
  NetworkDevice,
} from '../../types/mansion';

interface AdminTeamPanelProps {
  selfAdmin: AdminAccountSummary | null;
  admins: AdminAccountSummary[];
  devices: NetworkDevice[];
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
}

const PERMISSION_LABELS: {
  key: keyof AdminPermissions;
  label: string;
  desc: string;
}[] = [
  {
    key: 'assignApps',
    label: 'Assign & Toggle Apps',
    desc: 'Deploy, enable, disable, or remove apps and collections',
  },
  {
    key: 'manageDevices',
    label: 'Manage Chromebooks',
    desc: 'Rename devices, reassign teams/groups, remove offline nodes',
  },
  {
    key: 'sendMessages',
    label: 'Send Mail & Alerts',
    desc: 'Dispatch Mansion Mail, alerts, and schedule story events',
  },
  {
    key: 'remoteControl',
    label: 'Remote OS & Voice',
    desc: 'Open apps remotely, lock/reset screens, speak via intercom',
  },
  {
    key: 'monitorMedia',
    label: 'Camera & Mic Feeds',
    desc: 'Request and view live camera & microphone monitoring streams',
  },
];

export function AdminTeamPanel({
  selfAdmin,
  admins,
  devices,
  onCreateAdmin,
  onUpdateAdmin,
  onRemoveAdmin,
}: AdminTeamPanelProps) {
  const canManageAdmins = Boolean(selfAdmin?.permissions.manageAdmins);
  const onlineAdmins = devices.filter((d) => d.role === 'admin' && d.online);

  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'Administrator' | 'Assistant'>(
    'Administrator'
  );
  const [invitePin, setInvitePin] = useState('');
  const [invitePerms, setInvitePerms] = useState<Partial<AdminPermissions>>({
    assignApps: true,
    sendMessages: true,
    manageDevices: false,
    remoteControl: false,
    monitorMedia: false,
  });
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    setSubmitting(true);
    try {
      await onCreateAdmin({
        name: inviteName.trim(),
        role: inviteRole,
        pin: invitePin.trim(),
        permissions: inviteRole === 'Assistant' ? invitePerms : undefined,
      });
      setFeedback(
        `Invited ${inviteName.trim()} (${inviteRole}). Share their unique PIN to connect.`
      );
      setInviteName('');
      setInvitePin('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to invite admin.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-5 space-y-5 text-xs">
      {/* Top Session & Online Admin Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 rounded-xl border border-white/10 bg-zinc-900/55 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <Shield className="w-4 h-4 text-amber-400" />
              <span>Your Operator Profile</span>
            </div>
            <span className="font-mono text-[11px] text-amber-300">
              {selfAdmin?.role ?? 'Owner'}
            </span>
          </div>
          <div className="text-sm font-semibold text-white">
            {selfAdmin?.name ?? 'Primary Owner'}
          </div>
          <div className="space-y-1 pt-1 border-t border-white/10 text-[11px] text-zinc-400">
            <div>Active Permissions:</div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {selfAdmin?.permissions.manageAdmins && (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">
                  Manage Team
                </span>
              )}
              {PERMISSION_LABELS.filter(
                (p) => selfAdmin?.permissions[p.key]
              ).map((p) => (
                <span
                  key={p.key}
                  className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 border border-white/10"
                >
                  {p.label}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-white/10 bg-zinc-900/55 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <Users className="w-4 h-4 text-emerald-400" />
              <span>Online Administrators ({onlineAdmins.length})</span>
            </div>
            <span className="text-[11px] text-zinc-400">Live Presence</span>
          </div>

          {onlineAdmins.length === 0 ? (
            <p className="text-zinc-500 py-2">
              Only your current session is online.
            </p>
          ) : (
            <div className="divide-y divide-white/5">
              {onlineAdmins.map((admDev) => (
                <div
                  key={admDev.id}
                  className="py-2 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-100 truncate">
                        {admDev.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        Managing: {admDev.managingLabel || 'Workspace Overview'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-sky-300 shrink-0">
                    {admDev.adminRole ?? 'Administrator'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Owner-only Invite Form */}
      {canManageAdmins ? (
        <form
          onSubmit={handleInviteSubmit}
          className="rounded-xl border border-white/10 bg-zinc-900/50 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <UserPlus className="w-4 h-4 text-[#0A84FF]" />
              <span>Invite or Register Additional Admin</span>
            </div>
            <span className="text-[11px] text-zinc-400">
              Unique PIN per admin · Enforced on backend
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              minLength={2}
              maxLength={48}
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Admin name (e.g. Ms. Chen)"
              className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <select
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value as 'Administrator' | 'Assistant')
              }
              className="px-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
            >
              <option value="Administrator">
                Administrator (All Device/App Controls)
              </option>
              <option value="Assistant">
                Assistant (Custom Permissions)
              </option>
            </select>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
              <input
                type="password"
                required
                minLength={4}
                maxLength={16}
                value={invitePin}
                onChange={(e) => setInvitePin(e.target.value)}
                placeholder="Unique Invite PIN (4–16)"
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-zinc-100 placeholder:text-zinc-500"
              />
            </div>
          </div>

          {inviteRole === 'Assistant' && (
            <div className="p-3 rounded-lg bg-zinc-950/75 border border-white/10 space-y-2">
              <div className="text-[11px] font-medium text-zinc-300">
                Grant Assistant Permissions:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PERMISSION_LABELS.map((perm) => (
                  <label
                    key={perm.key}
                    className="flex items-start gap-2 cursor-pointer text-[11px] text-zinc-300"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(invitePerms[perm.key])}
                      onChange={(e) =>
                        setInvitePerms((prev) => ({
                          ...prev,
                          [perm.key]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-zinc-600 bg-zinc-900 accent-[#0A84FF]"
                    />
                    <span>
                      <span className="font-medium text-zinc-100 block">
                        {perm.label}
                      </span>
                      <span className="text-zinc-500">{perm.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
              {feedback && (
                <p className="text-xs text-emerald-400">{feedback}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#1a8dff] disabled:opacity-60 text-white text-xs font-semibold"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{submitting ? 'Registering...' : 'Register Admin PIN'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Role management, PIN creation, and access revocation are restricted to the Connection Owner.
          </span>
        </div>
      )}

      {/* Admin Roster & Live Role/Permission Management */}
      <section className="rounded-xl border border-white/10 bg-zinc-900/45 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
          <h3 className="font-semibold text-zinc-200">
            Authorized Administrators ({admins.length})
          </h3>
          <span className="text-[11px] text-zinc-400">
            Changes sync immediately across all connected consoles
          </span>
        </div>

        <div className="divide-y divide-white/5">
          {admins.map((acc) => {
            const isOnline = onlineAdmins.some(
              (d) =>
                d.adminAccountId === acc.id ||
                (acc.isPrimaryOwner && !d.adminAccountId)
            );
            return (
              <div key={acc.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        acc.revoked
                          ? 'bg-red-500'
                          : isOnline
                          ? 'bg-emerald-400'
                          : 'bg-zinc-600'
                      }`}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-100">
                          {acc.name}
                        </span>
                        {acc.isPrimaryOwner && (
                          <span className="text-[10px] font-mono text-amber-300">
                            · Master Owner PIN
                          </span>
                        )}
                        {acc.revoked && (
                          <span className="text-[10px] font-mono text-red-400">
                            · ACCESS REVOKED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Role: {acc.role} · Added by {acc.createdBy}
                      </div>
                    </div>
                  </div>

                  {canManageAdmins && !acc.isPrimaryOwner && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={acc.role}
                        onChange={async (e) => {
                          setErrorMsg('');
                          try {
                            await onUpdateAdmin(acc.id, {
                              role: e.target.value as AdminTierRole,
                            });
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error
                                ? err.message
                                : 'Update failed'
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/10 text-xs text-zinc-100"
                      >
                        <option value="Administrator">Administrator</option>
                        <option value="Assistant">Assistant</option>
                      </select>

                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMsg('');
                          try {
                            await onUpdateAdmin(acc.id, {
                              revoked: !acc.revoked,
                            });
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error
                                ? err.message
                                : 'Action failed'
                            );
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                          acc.revoked
                            ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-600/40'
                            : 'bg-amber-600/20 border border-amber-500/40 text-amber-200 hover:bg-amber-600/35'
                        }`}
                      >
                        {acc.revoked ? (
                          <>
                            <UserCheck className="w-3 h-3" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <UserX className="w-3 h-3" />
                            <span>Revoke Access</span>
                          </>
                        )}
                      </button>

                      {confirmRemoveId === acc.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onRemoveAdmin(acc.id);
                              setConfirmRemoveId(null);
                            }}
                            className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="px-2 py-1 rounded bg-zinc-800 text-zinc-300 text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(acc.id)}
                          title="Delete Admin"
                          className="p-1.5 rounded-lg bg-zinc-950 border border-white/10 text-zinc-400 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Granular Assistant Permission Checkboxes for Owner */}
                {acc.role === 'Assistant' && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-2 border-t border-white/5 pl-4">
                    {PERMISSION_LABELS.map((perm) => (
                      <label
                        key={perm.key}
                        className={`inline-flex items-center gap-1.5 text-[11px] ${
                          canManageAdmins
                            ? 'cursor-pointer text-zinc-300'
                            : 'text-zinc-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!canManageAdmins}
                          checked={Boolean(acc.permissions[perm.key])}
                          onChange={async (e) => {
                            const nextPerms: Partial<AdminPermissions> = {
                              ...acc.permissions,
                              [perm.key]: e.target.checked,
                            };
                            await onUpdateAdmin(acc.id, {
                              permissions: nextPerms,
                            });
                          }}
                          className="rounded border-zinc-600 bg-zinc-900 accent-[#0A84FF]"
                        />
                        <span>{perm.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
