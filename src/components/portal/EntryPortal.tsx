import { useEffect, useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  Laptop,
  Link2,
  PlusCircle,
  Shield,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { MANSION_ASSETS } from '../../data/mansionData';
import type { AuthRole, AuthStatusResponse } from '../../types/mansion';

interface EntryPortalProps {
  authLoading: boolean;
  authRevokedMessage?: string | null;
  authStatus: AuthStatusResponse | null;
  connectionCode: string;
  savedDeviceName: string;
  onCreateConnection: (payload: {
    name: string;
    code?: string;
    adminPin: string;
    mansionPin: string;
    deviceName?: string;
  }) => Promise<{ ok: boolean; code?: string; error?: string }>;
  onSetupInitialPins: (
    adminPin: string,
    mansionPin: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onVerifyPin: (
    role: AuthRole,
    pin: string,
    deviceName?: string,
    codeOverride?: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

type PortalMode = 'connect' | 'create';

export function EntryPortal({
  authLoading,
  authRevokedMessage,
  authStatus,
  connectionCode,
  savedDeviceName,
  onCreateConnection,
  onSetupInitialPins,
  onVerifyPin,
}: EntryPortalProps) {
  const [mode, setMode] = useState<PortalMode>('connect');
  const [selectedRole, setSelectedRole] = useState<AuthRole>(() => {
    if (typeof window === 'undefined') return 'mansion';
    const r = new URLSearchParams(window.location.search).get('role');
    return r === 'admin' ? 'admin' : 'mansion';
  });
  const [targetCode, setTargetCode] = useState(
    authStatus?.standardConnectionCode || connectionCode || 'MAIN'
  );
  const [hasTypedCode, setHasTypedCode] = useState(false);

  useEffect(() => {
    if (!hasTypedCode && connectionCode) {
      setTargetCode(connectionCode);
    }
  }, [connectionCode, hasTypedCode]);

  const [pinInput, setPinInput] = useState('');
  const [deviceLabel, setDeviceLabel] = useState(savedDeviceName);
  const [adminDisplayName, setAdminDisplayName] = useState('');

  // Initial MAIN setup state
  const [setupAdminPin, setSetupAdminPin] = useState('');
  const [setupMansionPin, setSetupMansionPin] = useState('');

  // Create Connection state
  const [newConnName, setNewConnName] = useState('');
  const [newConnCode, setNewConnCode] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [newMansionPin, setNewMansionPin] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);

  const networkInfo = authStatus?.networkInfo;
  const availableConnections = authStatus?.connections ?? [];
  const needsMainSetup =
    Boolean(authStatus && !authStatus.initialized) &&
    availableConnections.length === 0;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await onVerifyPin(
        selectedRole,
        pinInput,
        selectedRole === 'mansion'
          ? deviceLabel
          : adminDisplayName.trim() || undefined,
        targetCode.trim().toUpperCase() || 'MAIN'
      );
      if (!res.ok) {
        setErrorMsg(res.error || 'Incorrect PIN.');
      } else {
        setPinInput('');
      }
    } catch {
      setErrorMsg('Unable to reach Blackwood Manor server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await onCreateConnection({
        name: newConnName.trim(),
        code: newConnCode.trim() || undefined,
        adminPin: newAdminPin,
        mansionPin: newMansionPin,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Failed to create connection.');
      }
    } catch {
      setErrorMsg('Unable to create connection.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await onSetupInitialPins(setupAdminPin, setupMansionPin);
      if (!res.ok) {
        setErrorMsg(res.error || 'Setup failed.');
      }
    } catch {
      setErrorMsg('Unable to save initial PIN configuration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen w-screen overflow-y-auto bg-zinc-950 text-zinc-100 flex flex-col justify-between p-4 sm:p-8">
      {!wallpaperFailed ? (
        <img
          src={MANSION_ASSETS.wallpaper}
          alt="Blackwood Manor at twilight"
          referrerPolicy="no-referrer"
          onError={() => setWallpaperFailed(true)}
          className="fixed inset-0 h-full w-full object-cover opacity-35 pointer-events-none"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-b from-zinc-950/75 via-zinc-950/75 to-zinc-950/95 pointer-events-none"
      />

      {/* Top Brand Header */}
      <header className="relative z-10 max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800/80">
        <div className="flex items-center gap-3">
          <img
            src={MANSION_ASSETS.crest}
            alt="Blackwood Manor Crest"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-amber-400/60"
          />
          <div>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold tracking-wide text-amber-100">
              The Collector&apos;s Mansion
            </h1>
            <p className="text-xs text-zinc-400">
              {networkInfo?.brandName ?? 'Blackwood Guild Systems'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-300">
          <Wifi className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="tabular-nums">
            {availableConnections.length}{' '}
            {availableConnections.length === 1 ? 'Connection' : 'Connections'} Active
          </span>
        </div>
      </header>

      {/* Center Entry Workspace */}
      <section className="relative z-10 max-w-4xl w-full mx-auto my-8 space-y-6">
        {authRevokedMessage && (
          <div
            role="alert"
            className="max-w-lg mx-auto rounded-xl border border-red-500/50 bg-red-950/75 px-4 py-3 text-xs text-red-200 shadow-lg"
          >
            {authRevokedMessage}
          </div>
        )}
        {authLoading ? (
          <div className="max-w-md mx-auto rounded-xl border border-zinc-800 bg-zinc-900/90 p-8 text-center text-sm text-zinc-400">
            Connecting to Collector&apos;s Network...
          </div>
        ) : needsMainSetup && mode !== 'create' ? (
          <div className="max-w-lg mx-auto rounded-xl border border-amber-500/40 bg-zinc-900/92 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                <KeyRound className="w-4 h-4" />
                <span>Initial Estate Configuration</span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-zinc-100">
                Set MansionOS &amp; Admin PINs
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">
                Configure your initial access PINs for the main network, or create a named connection with a custom code.
              </p>
            </div>

            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="setup-admin-pin"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Admin Center PIN (4–16 characters)
                </label>
                <input
                  id="setup-admin-pin"
                  type="password"
                  required
                  minLength={4}
                  maxLength={16}
                  value={setupAdminPin}
                  onChange={(e) => setSetupAdminPin(e.target.value)}
                  placeholder="Choose administrator PIN"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="setup-mansion-pin"
                  className="block text-xs font-medium text-zinc-300"
                >
                  MansionOS Chromebook PIN (4–16 characters)
                </label>
                <input
                  id="setup-mansion-pin"
                  type="password"
                  required
                  minLength={4}
                  maxLength={16}
                  value={setupMansionPin}
                  onChange={(e) => setSetupMansionPin(e.target.value)}
                  placeholder="Choose player laptop PIN"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-zinc-950 text-sm font-semibold transition-colors"
              >
                <span>
                  {submitting
                    ? 'Configuring...'
                    : 'Save PINs & Open Admin Center'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Connection Mode Switch: Connect to Connection vs Create Connection */}
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-900/90 border border-zinc-800 backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('connect');
                    setErrorMsg('');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'connect'
                      ? 'bg-amber-600 text-zinc-950'
                      : 'text-zinc-300 hover:text-zinc-100'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Connect to Connection</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('create');
                    setErrorMsg('');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'create'
                      ? 'bg-amber-600 text-zinc-950'
                      : 'text-zinc-300 hover:text-zinc-100'
                  }`}
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Create Connection</span>
                </button>
              </div>
            </div>

            {mode === 'create' ? (
              /* CREATE CONNECTION FORM */
              <form
                onSubmit={handleCreateSubmit}
                className="max-w-lg mx-auto rounded-xl border border-zinc-800 bg-zinc-900/92 backdrop-blur-xl p-6 sm:p-7 space-y-4 shadow-2xl"
              >
                <div className="space-y-1">
                  <h2 className="font-serif text-2xl font-semibold text-amber-100">
                    Create New Network Connection
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Launch an isolated escape-room network with its own connection code, Chromebooks, mail, and Admin PINs.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="create-conn-name"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Connection Name
                  </label>
                  <input
                    id="create-conn-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={48}
                    value={newConnName}
                    onChange={(e) => setNewConnName(e.target.value)}
                    placeholder="e.g. Room 204 Escape or Period 3"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="create-conn-code"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Connection Code (optional — auto-generated if blank)
                  </label>
                  <input
                    id="create-conn-code"
                    type="text"
                    maxLength={16}
                    value={newConnCode}
                    onChange={(e) =>
                      setNewConnCode(e.target.value.toUpperCase())
                    }
                    placeholder="e.g. BW-204 (letters/numbers)"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-mono uppercase text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="create-admin-pin"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      Admin Center PIN
                    </label>
                    <input
                      id="create-admin-pin"
                      type="password"
                      required
                      minLength={4}
                      maxLength={16}
                      value={newAdminPin}
                      onChange={(e) => setNewAdminPin(e.target.value)}
                      placeholder="4–16 chars"
                      className="w-full px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="create-mansion-pin"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      MansionOS Chromebook PIN
                    </label>
                    <input
                      id="create-mansion-pin"
                      type="password"
                      required
                      minLength={4}
                      maxLength={16}
                      value={newMansionPin}
                      onChange={(e) => setNewMansionPin(e.target.value)}
                      placeholder="4–16 chars"
                      className="w-full px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-zinc-950 text-xs font-semibold transition-colors"
                >
                  <span>
                    {submitting
                      ? 'Creating Connection...'
                      : 'Create Connection & Launch MacBook Admin'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              /* CONNECT TO CONNECTION FLOW */
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('mansion');
                      setErrorMsg('');
                    }}
                    className={`text-left rounded-xl p-5 border transition-colors flex flex-col justify-between gap-3 backdrop-blur-xl ${
                      selectedRole === 'mansion'
                        ? 'bg-zinc-900/95 border-amber-400/70 shadow-2xl'
                        : 'bg-zinc-900/70 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-amber-500/35 flex items-center justify-center">
                        <Laptop className="w-5 h-5 text-amber-300" />
                      </div>
                      <div>
                        <h3 className="font-serif text-2xl font-semibold text-zinc-100">
                          MansionOS
                        </h3>
                        <p className="text-xs text-amber-300/90">
                          Phones &amp; Escape-Room Chromebooks
                        </p>
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-400">
                        Join an active connection on your phone or Chromebook with File Explorer, Mansion Mail, Security Center, Archive, Diary, and Logs.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('admin');
                      setErrorMsg('');
                    }}
                    className={`text-left rounded-xl p-5 border transition-colors flex flex-col justify-between gap-3 backdrop-blur-xl ${
                      selectedRole === 'admin'
                        ? 'bg-zinc-900/95 border-amber-400/70 shadow-2xl'
                        : 'bg-zinc-900/70 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-amber-500/35 flex items-center justify-center">
                        <Shield className="w-5 h-5 text-amber-400" />
                      </div>
                      <div>
                        <h3 className="font-serif text-2xl font-semibold text-zinc-100">
                          Admin Center
                        </h3>
                        <p className="text-xs text-amber-300/90">
                          MacBook Administrator Desktop
                        </p>
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-400">
                        Manage connections, pair phones via QR code, monitor cameras &amp; mics, speak over voice intercom, and control MansionOS.
                      </p>
                    </div>
                  </button>
                </div>

                {/* Connect Form */}
                <form
                  onSubmit={handleLoginSubmit}
                  className="max-w-lg mx-auto rounded-xl border border-zinc-800 bg-zinc-900/92 backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-2xl"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="connect-code-input"
                        className="text-xs font-medium text-zinc-300"
                      >
                        Connection Code
                      </label>
                      {availableConnections.length > 0 && (
                        <span className="text-[11px] text-zinc-400">
                          Select active or type code
                        </span>
                      )}
                    </div>

                    <input
                      id="connect-code-input"
                      type="text"
                      required
                      value={targetCode}
                      onChange={(e) => {
                        setHasTypedCode(true);
                        setTargetCode(e.target.value.toUpperCase());
                      }}
                      placeholder="Enter Connection Code (e.g. MAIN or BW-204)"
                      className="w-full px-3.5 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-mono uppercase text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />

                    {availableConnections.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {availableConnections.map((conn) => {
                          const selected =
                            targetCode.trim().toUpperCase() === conn.code;
                          return (
                            <button
                              key={conn.id}
                              type="button"
                              onClick={() => {
                                setHasTypedCode(true);
                                setTargetCode(conn.code);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
                                selected
                                  ? 'bg-amber-950/70 border-amber-500/60 text-amber-200'
                                  : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                              }`}
                            >
                              {conn.isStandard && (
                                <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                              )}
                              <span className="font-mono font-semibold">
                                {conn.code}
                              </span>
                              <span className="text-zinc-500">·</span>
                              <span>{conn.name}</span>
                              {conn.isStandard && (
                                <span className="text-[10px] text-amber-300 font-medium">
                                  Standard
                                </span>
                              )}
                              <span className="text-zinc-500 ml-0.5 tabular-nums">
                                ({conn.onlineMansionCount} online)
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {selectedRole === 'mansion' ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="portal-device-name"
                        className="block text-xs text-zinc-400"
                      >
                        Device Name (optional)
                      </label>
                      <input
                        id="portal-device-name"
                        type="text"
                        maxLength={40}
                        value={deviceLabel}
                        onChange={(e) => setDeviceLabel(e.target.value)}
                        placeholder="e.g. My Phone or Chromebook-01"
                        className="w-full px-3.5 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label
                        htmlFor="portal-admin-name"
                        className="block text-xs text-zinc-400"
                      >
                        Operator Label (optional — uses invited Admin name if blank)
                      </label>
                      <input
                        id="portal-admin-name"
                        type="text"
                        maxLength={40}
                        value={adminDisplayName}
                        onChange={(e) => setAdminDisplayName(e.target.value)}
                        placeholder="Leave blank to use account name (Owner / Invite)"
                        className="w-full px-3.5 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="password"
                      required
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder={
                        selectedRole === 'mansion'
                          ? 'Enter MansionOS PIN...'
                          : 'Enter Admin Center PIN...'
                      }
                      className="flex-1 px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>
                        {submitting
                          ? 'Connecting...'
                          : selectedRole === 'mansion'
                          ? 'Connect MansionOS'
                          : 'Connect Admin'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
                </form>
              </div>
            )}
          </div>
        )}
      </section>

      <footer className="relative z-10 max-w-5xl w-full mx-auto pt-4 border-t border-zinc-800/70 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span>
          {networkInfo?.manufacturer ??
            'Blackwood Horological & Telemetry Works (Est. 1894)'}
        </span>
        <span>Multi-Connection Real-Time Estate Network</span>
      </footer>
    </main>
  );
}
