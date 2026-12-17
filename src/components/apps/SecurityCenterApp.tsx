import { useEffect, useState } from 'react';
import {
  Camera,
  Eye,
  KeyRound,
  Lock,
  LockOpen,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useMirrorEnvironment, useMirrorState } from '../../state/MirrorContext';
import type {
  AppId,
  AppLaunchContext,
  SecurityCamera,
  SecurityZone,
} from '../../types/mansion';

interface SecurityCenterAppProps {
  cameras: SecurityCamera[];
  zones: SecurityZone[];
  launchContext: AppLaunchContext;
  onToggleZoneLock: (
    zoneId: string,
    code?: string
  ) => { ok: boolean; error?: string };
  onAcknowledgeAlert: () => void;
  onCaptureSnapshot: (cameraId: string) => void;
  onOpenApp: (appId: AppId, context?: Partial<AppLaunchContext>) => void;
}

const SECURITY_REPORTS = [
  {
    id: 'rep-1',
    time: '01:58 AM',
    title: 'Unlisted USB Drive Mounted on Study Terminal',
    detail: 'External drive #BW-1894-EXT attached for 47 seconds while study door remained bolted from inside.',
  },
  {
    id: 'rep-2',
    time: '02:14 AM',
    title: 'Zone 03 Conservatory Acoustic Sensor Tripped',
    detail: 'No broken glass detected, yet center lantern was lit and Vitrine #4 (Prague Mirror) stood unlatched.',
  },
  {
    id: 'rep-3',
    time: '02:17 AM',
    title: 'Subterranean Vault Override Seal Engaged',
    detail: 'Lower iron vault locked under 1894 Charter protocol immediately following corridor motion.',
  },
];

export function SecurityCenterApp({
  cameras,
  zones,
  launchContext,
  onToggleZoneLock,
  onAcknowledgeAlert,
  onCaptureSnapshot,
  onOpenApp,
}: SecurityCenterAppProps) {
  const { isRemoteMirror } = useMirrorEnvironment();
  const [selectedCameraId, setSelectedCameraId] = useMirrorState<string>(
    'sec:cam',
    launchContext.selectedCameraId ?? cameras[0]?.id ?? 'cam-01'
  );
  const [nightEnhance, setNightEnhance] = useMirrorState<boolean>('sec:night', false);
  const [vaultCode, setVaultCode] = useMirrorState<string>('sec:vaultCode', '');
  const [vaultFeedback, setVaultFeedback] = useMirrorState<string>('sec:vaultFeedback', '');
  const [snapshotFlash, setSnapshotFlash] = useState<string>('');
  const [camImgError, setCamImgError] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isRemoteMirror) return;
    if (launchContext.selectedCameraId) {
      setSelectedCameraId(launchContext.selectedCameraId);
    }
  }, [isRemoteMirror, launchContext.selectedCameraId, setSelectedCameraId]);

  const activeCamera =
    cameras.find((c) => c.id === selectedCameraId) ?? cameras[0];

  const hasConservatoryAlert = zones.some(
    (z) => z.id === 'zone-conservatory' && z.sensorStatus === 'Vibration Alert'
  );

  const handleVaultSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onToggleZoneLock('zone-vault', vaultCode);
    if (!res.ok) {
      setVaultFeedback(res.error ?? 'Override denied.');
    } else {
      setVaultFeedback('Subterranean Vault unsealed. Manifest available in File Explorer.');
      setVaultCode('');
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-zinc-950 text-zinc-100 p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          {hasConservatoryAlert ? (
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              {hasConservatoryAlert
                ? 'Active Perimeter Notice: Zone 03 East Conservatory'
                : 'Perimeter Sensors Nominal'}
            </h3>
            <p className="text-xs text-zinc-400">
              {hasConservatoryAlert
                ? 'Acoustic glass vibration tripped at 02:14 AM · Camera 03 frame archived'
                : 'All manor wings monitored · Audit events synced to System Logs'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasConservatoryAlert && (
            <button
              type="button"
              onClick={onAcknowledgeAlert}
              className="px-3.5 py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Acknowledge Zone 03
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenApp('system-logs')}
            className="px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            View System Logs
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {cameras.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setSelectedCameraId(cam.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    cam.id === activeCamera.id
                      ? 'bg-amber-950/70 text-amber-200 border border-amber-500/50'
                      : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  {cam.code} · {cam.name}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setNightEnhance((n) => !n)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                nightEnhance
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Low-Light Boost</span>
            </button>
          </div>

          <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
            {camImgError[activeCamera.id] ? (
              <div className="aspect-[4/3] flex flex-col items-center justify-center p-6 text-center text-zinc-400">
                <Camera className="w-8 h-8 text-amber-400/70 mb-2" />
                <div className="text-sm font-medium text-zinc-200">
                  {activeCamera.code} — {activeCamera.name}
                </div>
                <div className="text-xs text-zinc-400 mt-1">
                  {activeCamera.note}
                </div>
              </div>
            ) : (
              <img
                src={activeCamera.imageUrl}
                alt={`${activeCamera.code} ${activeCamera.name}`}
                referrerPolicy="no-referrer"
                onError={() =>
                  setCamImgError((prev) => ({
                    ...prev,
                    [activeCamera.id]: true,
                  }))
                }
                className={`w-full aspect-[4/3] object-cover transition-all duration-200 ${
                  nightEnhance
                    ? 'brightness-125 contrast-125 saturate-0'
                    : 'brightness-95 contrast-105'
                }`}
              />
            )}

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3.5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="font-mono text-xs text-amber-300 tabular-nums">
                  {activeCamera.code} · {activeCamera.wing} · Last Motion{' '}
                  {activeCamera.lastMotion}
                </div>
                <p className="text-xs text-zinc-200 mt-0.5">
                  {activeCamera.note}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onCaptureSnapshot(activeCamera.id);
                  setSnapshotFlash(`${activeCamera.code} snapshot logged.`);
                  window.setTimeout(() => setSnapshotFlash(''), 2500);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900/90 border border-zinc-700 hover:border-amber-500/60 text-xs font-medium text-zinc-100 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>Log Snapshot</span>
              </button>
            </div>
          </div>

          {snapshotFlash && (
            <p className="text-xs font-mono text-amber-300">{snapshotFlash}</p>
          )}

          {/* Overnight Incident Reports */}
          <div className="pt-2 space-y-2">
            <h4 className="text-xs font-semibold tracking-wide text-amber-300/90">
              Overnight Security Reports
            </h4>
            <div className="divide-y divide-zinc-800/80 rounded-lg border border-zinc-800 bg-zinc-900/35">
              {SECURITY_REPORTS.map((rep) => (
                <div key={rep.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      {rep.title}
                    </span>
                    <span className="font-mono text-[11px] text-amber-300 tabular-nums shrink-0">
                      {rep.time}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {rep.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <h4 className="text-xs font-semibold tracking-wide text-amber-300/90">
            Estate Wing Locks & Sensors
          </h4>

          <div className="divide-y divide-zinc-800/80 rounded-lg border border-zinc-800 bg-zinc-900/40">
            {zones.map((zone) => {
              const isVaultLocked =
                Boolean(zone.requiresCode) && zone.isLocked;
              return (
                <div key={zone.id} className="p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-100 truncate">
                        {zone.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-400 tabular-nums">
                        <span>{zone.wing}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            zone.sensorStatus === 'Vibration Alert'
                              ? 'text-amber-400 font-medium'
                              : zone.sensorStatus === 'Override Sealed'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                          }
                        >
                          {zone.sensorStatus}
                        </span>
                      </div>
                    </div>

                    {!isVaultLocked && (
                      <button
                        type="button"
                        onClick={() => onToggleZoneLock(zone.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                          zone.isLocked
                            ? 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-amber-500/50'
                            : 'bg-amber-950/55 border-amber-500/45 text-amber-200 hover:bg-amber-950/80'
                        }`}
                      >
                        {zone.isLocked ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                            <span>Locked</span>
                          </>
                        ) : (
                          <>
                            <LockOpen className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Unlocked</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {isVaultLocked && (
                    <form
                      onSubmit={handleVaultSubmit}
                      className="pt-2 border-t border-zinc-800/80 space-y-2"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <KeyRound className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>{zone.codeHint}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={vaultCode}
                          onChange={(e) => setVaultCode(e.target.value)}
                          placeholder="4-digit code"
                          maxLength={8}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-zinc-950 border border-zinc-700 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500 tabular-nums"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          Release Seal
                        </button>
                      </div>
                      {vaultFeedback && (
                        <p className="text-[11px] text-amber-300">
                          {vaultFeedback}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              );
            })}
          </div>

          {!zones.find((z) => z.id === 'zone-vault')?.isLocked && (
            <button
              type="button"
              onClick={() =>
                onOpenApp('file-explorer', {
                  selectedFolderId: 'dir-vault',
                  selectedFileId: 'file-vault-manifest',
                })
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-amber-950/60 border border-amber-500/45 hover:bg-amber-950 text-amber-200 text-xs font-medium transition-colors"
            >
              Inspect Vault_Manifest_1894.txt in File Explorer
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
