import { Laptop, Mic, Shield, Sparkles, Video, Wifi, WifiOff } from 'lucide-react';
import type { NetworkDevice, NetworkInfo } from '../../types/mansion';

interface NetworkPanelProps {
  isOpen: boolean;
  onClose: () => void;
  wsConnected: boolean;
  wsLatencyMs?: number | null;
  networkInfo: NetworkInfo | null;
  selfDevice: NetworkDevice | null;
  devices: NetworkDevice[];
  mediaAuthorized: boolean;
  cameraActive: boolean;
  micActive: boolean;
  onToggleMediaAuthorized: () => void;
  onStopMediaStream: () => void;
  onSwitchToStandard?: () => void;
}

export function NetworkPanel({
  isOpen,
  onClose,
  wsConnected,
  wsLatencyMs = null,
  networkInfo,
  selfDevice,
  devices,
  mediaAuthorized,
  cameraActive,
  micActive,
  onToggleMediaAuthorized,
  onStopMediaStream,
  onSwitchToStandard,
}: NetworkPanelProps) {
  if (!isOpen) return null;

  const mansionDevices = devices.filter((d) => d.role === 'mansion');

  return (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Collector's Network Panel"
        className="fixed bottom-14 right-3 sm:right-24 z-50 w-[min(360px,calc(100%-24px))] rounded-xl bg-zinc-900/95 border border-zinc-700/80 shadow-2xl shadow-black/90 backdrop-blur-2xl animate-menu-in overflow-hidden"
      >
        {/* Network Header */}
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-amber-500/40 flex items-center justify-center shrink-0">
              {wsConnected ? (
                <Wifi className="w-5 h-5 text-amber-400" />
              ) : (
                <WifiOff className="w-5 h-5 text-amber-400/80" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-zinc-100 truncate">
                {networkInfo?.networkName ?? "Collector's Network"}
              </h3>
              <p
                className={`text-xs font-medium flex items-center gap-1.5 ${
                  wsConnected ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                <span>
                  {wsConnected
                    ? 'Live WebSocket · Secured'
                    : 'Sync Fallback (Reconnecting WS...)'}
                </span>
                {wsConnected && wsLatencyMs !== null && (
                  <span className="font-mono text-[10px] text-emerald-300/90 tabular-nums">
                    {wsLatencyMs}ms
                  </span>
                )}
              </p>
            </div>
          </div>

          <span className="text-xs font-mono text-amber-300 tabular-nums shrink-0">
            {networkInfo?.onlineMansionCount ?? 0} Online
          </span>
        </div>

        {/* Network & Identity Details */}
        <div className="p-4 space-y-3 text-xs">
          <div className="rounded-lg bg-zinc-950/75 border border-zinc-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Connection Code</span>
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-amber-300 tracking-wide">
                <span>{networkInfo?.connectionCode ?? 'MAIN'}</span>
                {networkInfo?.isStandard && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 font-sans text-[10px] font-medium text-emerald-300">
                    <Sparkles className="w-2.5 h-2.5" />
                    Standard
                  </span>
                )}
              </span>
            </div>

            {networkInfo && !networkInfo.isStandard && onSwitchToStandard && (
              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-400">
                  Standard Room:{' '}
                  <span className="font-mono text-amber-200">
                    {networkInfo.standardConnectionCode}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={onSwitchToStandard}
                  className="px-2 py-1 rounded bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/40 text-[10px] font-medium text-amber-200"
                >
                  Switch to Standard
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Connected Laptops</span>
              <span className="font-mono font-medium text-zinc-100 tabular-nums">
                {networkInfo?.onlineMansionCount ?? 0} online /{' '}
                {networkInfo?.totalMansionCount ?? 0} registered
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">This Chromebook</span>
              <span className="font-medium text-amber-200 truncate max-w-[170px]">
                {selfDevice ? `${selfDevice.name} (${selfDevice.group})` : 'Registered Terminal'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Admin Node</span>
              <span className="flex items-center gap-1.5 text-zinc-200 truncate">
                <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  {networkInfo?.adminIdentity ?? 'Event Administrator'}
                </span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Admin Status</span>
              <span
                className={
                  networkInfo?.adminOnline ? 'text-emerald-400' : 'text-zinc-400'
                }
              >
                {networkInfo?.adminOnline ? 'Online' : 'Standby'}
              </span>
            </div>
          </div>

          {/* Connected Peer Laptops */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
              <span>Active Terminals on Network</span>
              <span className="tabular-nums">{mansionDevices.length}</span>
            </div>
            <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950/60 divide-y divide-zinc-800/70">
              {mansionDevices.length === 0 ? (
                <div className="p-3 text-center text-[11px] text-zinc-500">
                  No Chromebooks registered yet.
                </div>
              ) : (
                mansionDevices.map((dev) => (
                  <div
                    key={dev.id}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Laptop className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">
                          {dev.name}
                          {selfDevice?.id === dev.id ? ' (You)' : ''}
                        </div>
                        <div className="text-[10px] text-zinc-500 truncate">
                          {dev.group}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        dev.online ? 'text-emerald-400' : 'text-zinc-500'
                      }`}
                    >
                      {dev.online ? 'Online' : 'Offline'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Remote Camera & Mic Assistance Control */}
          <div className="rounded-lg bg-zinc-950/75 border border-zinc-800 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video className="w-3.5 h-3.5 text-amber-400" />
                <Mic className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-medium text-zinc-200">
                  Admin Camera &amp; Mic Link
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleMediaAuthorized}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors ${
                  mediaAuthorized
                    ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-amber-500/50'
                }`}
              >
                {mediaAuthorized ? 'Pre-Authorized' : 'Ask First'}
              </button>
            </div>
            {(cameraActive || micActive) && (
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-800">
                <span className="text-[11px] text-amber-300">
                  Admin viewing live {cameraActive ? 'camera' : ''}
                  {cameraActive && micActive ? ' & ' : ''}
                  {micActive ? 'microphone' : ''}
                </span>
                <button
                  type="button"
                  onClick={onStopMediaStream}
                  className="px-2 py-1 rounded bg-red-950/80 border border-red-500/50 text-[11px] font-medium text-red-200 hover:bg-red-900/70"
                >
                  Stop
                </button>
              </div>
            )}
          </div>

          {/* Brand & Manufacturer Footer */}
          <div className="pt-2 border-t border-zinc-800 space-y-0.5 text-[11px] text-zinc-400">
            <div className="font-medium text-amber-200/90">
              {networkInfo?.brandName ?? 'Blackwood Guild Systems'}
            </div>
            <div className="text-zinc-500">
              {networkInfo?.manufacturer ??
                'Blackwood Horological & Telemetry Works (Est. 1894)'}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
