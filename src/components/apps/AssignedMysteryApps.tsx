import {
  BookOpen,
  CheckCircle2,
  Eye,
  FileLock2,
  Frame,
  KeyRound,
  Landmark,
  Lock,
  ShieldAlert,
  Terminal,
  Unlock,
} from 'lucide-react';
import { useMirrorState } from '../../state/MirrorContext';
import type { AssignedAppId } from '../../types/mansion';

interface AssignedAppRendererProps {
  appId: AssignedAppId;
  onProgress: (appId: AssignedAppId, statusLabel: string) => void;
}

export function AssignedMysteryAppView({
  appId,
  onProgress,
}: AssignedAppRendererProps) {
  switch (appId) {
    case 'portrait-registry':
      return <PortraitRegistryApp onProgress={onProgress} />;
    case 'security-override':
      return <SecurityOverrideApp onProgress={onProgress} />;
    case 'personal-accounts':
      return <PersonalAccountsApp onProgress={onProgress} />;
    case 'hidden-files':
      return <HiddenFilesApp onProgress={onProgress} />;
    case 'library-catalogue':
      return <LibraryCatalogueApp onProgress={onProgress} />;
    case 'security-archive':
      return <SecurityArchiveApp onProgress={onProgress} />;
    case 'research-terminal':
      return <ResearchTerminalApp onProgress={onProgress} />;
    case 'escape-protocol':
      return <EscapeProtocolApp onProgress={onProgress} />;
  }
}

const PORTRAITS = [
  {
    id: 'p1',
    title: 'Arthur Blackwood (Founder)',
    year: 1894,
    wing: 'North Gallery · Alcove A',
    normalNote: 'Oil on canvas. Shows Arthur holding an astral pocket chronometer.',
    uvNote: 'UV Scan: Faint chalk numerals "07-19" behind the gilded frame.',
  },
  {
    id: 'p2',
    title: 'Lady Eleanor Blackwood',
    year: 1898,
    wing: 'North Gallery · Wall II',
    normalNote: 'Oil on linen. Restored in 1922 after conservatory dampness.',
    uvNote: 'UV Scan: Hidden signature "Clara B." etched along lower-right varnish.',
  },
  {
    id: 'p3',
    title: 'The Missing Steward (Unlisted)',
    year: 1903,
    wing: 'East Stair Landing',
    normalNote: 'Canvas damaged around nameplate; frame screws recently loosened.',
    uvNote: 'UV Scan: Magnetic latch marks detected behind canvas stretcher bar.',
  },
];

function PortraitRegistryApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [selectedId, setSelectedId] = useMirrorState('assigned:portrait:selected', PORTRAITS[0].id);
  const [uvEnabled, setUvEnabled] = useMirrorState('assigned:portrait:uv', false);
  const [verifiedIds, setVerifiedIds] = useMirrorState<string[]>('assigned:portrait:verified', []);
  const active = PORTRAITS.find((p) => p.id === selectedId) ?? PORTRAITS[0];

  const handleVerify = () => {
    const next = verifiedIds.includes(active.id)
      ? verifiedIds
      : [...verifiedIds, active.id];
    setVerifiedIds(next);
    onProgress('portrait-registry', `${next.length}/${PORTRAITS.length} portraits inspected`);
  };

  return (
    <div className="h-full flex flex-col sm:flex-row bg-zinc-950 text-zinc-100 text-xs">
      <aside className="sm:w-56 border-b sm:border-b-0 sm:border-r border-zinc-800 bg-zinc-900/50 p-3 space-y-1.5">
        <div className="text-[11px] font-semibold text-amber-300 px-2 pb-1">
          Gallery Portrait Registry
        </div>
        {PORTRAITS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={`w-full text-left px-2.5 py-2 rounded border transition-colors ${
              p.id === active.id
                ? 'bg-amber-950/60 border-amber-500/50 text-amber-100'
                : 'border-transparent hover:bg-zinc-800/70 text-zinc-300'
            }`}
          >
            <div className="font-medium truncate">{p.title}</div>
            <div className="text-[10px] text-zinc-400">
              {p.year} · {verifiedIds.includes(p.id) ? 'Verified' : p.wing}
            </div>
          </button>
        ))}
      </aside>
      <div className="flex-1 p-5 overflow-y-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800">
          <div>
            <h3 className="font-serif text-lg text-amber-100">{active.title}</h3>
            <p className="text-zinc-400">
              Cataloged {active.year} · {active.wing}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const nextUv = !uvEnabled;
              setUvEnabled(nextUv);
              if (nextUv) {
                onProgress('portrait-registry', `UV scan on ${active.title}`);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-medium ${
              uvEnabled
                ? 'bg-violet-600 text-white'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{uvEnabled ? 'UV Spectrum Active' : 'Enable UV Scan'}</span>
          </button>
        </div>

        <div
          className={`rounded-lg border p-4 space-y-2 transition-colors ${
            uvEnabled
              ? 'border-violet-500/50 bg-violet-950/25'
              : 'border-zinc-800 bg-zinc-900/50'
          }`}
        >
          <div className="flex items-center gap-2 font-medium text-amber-200">
            <Frame className="w-4 h-4" />
            <span>{uvEnabled ? 'Ultraviolet Layer Analysis' : 'Standard Surface Record'}</span>
          </div>
          <p className="leading-relaxed text-zinc-200">
            {uvEnabled ? active.uvNote : active.normalNote}
          </p>
        </div>

        <button
          type="button"
          onClick={handleVerify}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 font-semibold"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Log Portrait Verification</span>
        </button>
      </div>
    </div>
  );
}

function SecurityOverrideApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [relays, setRelays] = useMirrorState('assigned:override:relays', [false, false, false, false]);
  const [code, setCode] = useMirrorState('assigned:override:code', '');
  const [overridden, setOverridden] = useMirrorState('assigned:override:done', false);
  const [err, setErr] = useMirrorState('assigned:override:err', '');

  const activeCount = relays.filter(Boolean).length;

  const toggleRelay = (idx: number) => {
    const next = relays.map((v, i) => (i === idx ? !v : v));
    setRelays(next);
    const count = next.filter(Boolean).length;
    onProgress('security-override', `${count}/4 Gallery relays armed`);
  };

  const handleOverride = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (activeCount < 4) {
      setErr('Engage all 4 Gallery Sector Relays before entering code.');
      return;
    }
    if (code.trim().toUpperCase() === '1894') {
      setOverridden(true);
      onProgress('security-override', 'Gallery Containment Overridden');
    } else {
      setErr('Invalid override cipher (Hint: Year of Founding Chronometer).');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-950 text-zinc-100 text-xs space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400" />
          <h3 className="font-semibold text-sm text-amber-100">
            Gallery Security Override Console
          </h3>
        </div>
        <span
          className={`font-mono ${
            overridden ? 'text-emerald-400' : 'text-amber-300'
          }`}
        >
          {overridden ? 'CONTAINMENT DISARMED' : 'SEALED'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {relays.map((on, i) => (
          <button
            key={i}
            type="button"
            disabled={overridden}
            onClick={() => toggleRelay(i)}
            className={`p-3 rounded-lg border text-left space-y-1 transition-colors ${
              on
                ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-100'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
            }`}
          >
            <div className="font-mono text-[11px]">Relay 0{i + 1}</div>
            <div className="font-semibold">{on ? 'ARMED' : 'STANDBY'}</div>
          </button>
        ))}
      </div>

      <form
        onSubmit={handleOverride}
        className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 space-y-3"
      >
        <label className="block font-medium text-zinc-300">
          Master Gallery Override Key
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            disabled={overridden}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="4-digit founding year..."
            className="flex-1 px-3 py-2 rounded bg-zinc-950 border border-zinc-700 font-mono text-zinc-100"
          />
          <button
            type="submit"
            disabled={overridden}
            className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-zinc-950 font-semibold"
          >
            {overridden ? 'Overridden' : 'Execute'}
          </button>
        </div>
        {err && <p className="text-red-400">{err}</p>}
        {overridden && (
          <p className="text-emerald-400">
            Gallery display cases unlocked. Seal Token: GAL-07-CLEAR.
          </p>
        )}
      </form>
    </div>
  );
}

const TRANSACTIONS = [
  {
    id: 'tx1',
    date: 'Oct 12',
    payee: 'Sotheby & Sons, London',
    amount: '£14,200',
    note: 'Chronometer casing restoration deposit',
    suspicious: false,
  },
  {
    id: 'tx2',
    date: 'Oct 18',
    payee: 'Vance Private Escrow #44',
    amount: '£68,500',
    note: 'Unscheduled Midnight Courier Retainer — No Invoice',
    suspicious: true,
  },
  {
    id: 'tx3',
    date: 'Oct 24',
    payee: 'Blackwood Greenhouse Fuel',
    amount: '£410',
    note: 'Routine heating coal delivery',
    suspicious: false,
  },
  {
    id: 'tx4',
    date: 'Oct 29',
    payee: 'Zurich Safe Deposit 902',
    amount: '£29,000',
    note: 'Emergency charter transfer authorized under alias "H.M."',
    suspicious: true,
  },
];

function PersonalAccountsApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [flaggedIds, setFlaggedIds] = useMirrorState<string[]>('assigned:accounts:flagged', []);

  const toggleFlag = (id: string) => {
    const next = flaggedIds.includes(id)
      ? flaggedIds.filter((x) => x !== id)
      : [...flaggedIds, id];
    setFlaggedIds(next);
    onProgress('personal-accounts', `Flagged ${next.length} financial entries`);
  };

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-950 text-zinc-100 text-xs space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <Landmark className="w-4 h-4 text-amber-300" />
          <h3 className="font-semibold text-sm text-amber-100">
            Household &amp; Auction Personal Accounts
          </h3>
        </div>
        <span className="text-zinc-400">
          {flaggedIds.length} Flagged for Audit
        </span>
      </div>

      <div className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-900/40">
        {TRANSACTIONS.map((tx) => {
          const isFlagged = flaggedIds.includes(tx.id);
          return (
            <div
              key={tx.id}
              className="p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="font-medium text-zinc-100">
                  {tx.date} · {tx.payee}
                </div>
                <div className="text-[11px] text-zinc-400">{tx.note}</div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-amber-200">{tx.amount}</span>
                <button
                  type="button"
                  onClick={() => toggleFlag(tx.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                    isFlagged
                      ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                      : 'bg-zinc-950 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  {isFlagged ? 'Flagged' : 'Flag Audit'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const DARKROOM_PLATES = [
  {
    id: 'hf1',
    name: 'Plate_09_SubVault_Blueprint.raw',
    code: 'PLATE09',
    text: 'Hidden passage behind the West Study Globe leads directly under the North Gallery stairs.',
  },
  {
    id: 'hf2',
    name: 'Plate_14_Courier_Manifest.raw',
    code: 'VANCE',
    text: 'Receipt signed at 02:14 AM: "Package transferred to Conservatory Annex."',
  },
];

function HiddenFilesApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [unlocked, setUnlocked] = useMirrorState<string[]>('assigned:hidden:unlocked', ['hf1']);

  const unlockPlate = (id: string, name: string) => {
    const next = unlocked.includes(id) ? unlocked : [...unlocked, id];
    setUnlocked(next);
    onProgress('hidden-files', `Inspected ${name}`);
  };

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-950 text-zinc-100 text-xs space-y-4">
      <div className="flex items-center gap-2 pb-3 border-b border-zinc-800">
        <FileLock2 className="w-4 h-4 text-amber-400" />
        <h3 className="font-semibold text-sm text-amber-100">
          Hidden Darkroom Partition
        </h3>
      </div>
      <div className="space-y-3">
        {DARKROOM_PLATES.map((plate) => {
          const open = unlocked.includes(plate.id);
          return (
            <div
              key={plate.id}
              className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-amber-200">{plate.name}</span>
                {!open && (
                  <button
                    type="button"
                    onClick={() => unlockPlate(plate.id, plate.name)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 text-zinc-950 font-semibold text-[11px]"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>Decrypt Plate</span>
                  </button>
                )}
              </div>
              <p className="text-zinc-300 leading-relaxed">
                {open ? plate.text : 'Encrypted darkroom sector — click Decrypt Plate to render.'}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FOLIOS = [
  { callNo: 'VII-A', title: 'Compendium of Clockwork Automata', shelf: 'West Wall, Tier 3', clue: 'Standard treatise — intact.' },
  { callNo: 'VII-B', title: 'Blackwood Private Ledger of Acquisitions', shelf: 'Behind Rotating Brass Sconce', clue: 'Hollow binding contains Study Safe PIN hint: "Eleanor’s Birth Month + Year 94".' },
  { callNo: 'IX-C', title: 'Atlas of European Horology', shelf: 'Reading Desk', clue: 'Page 184 bookmarked with torn train stub from Oxford.' },
];

function LibraryCatalogueApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [query, setQuery] = useMirrorState('assigned:library:query', '');
  const filtered = FOLIOS.filter(
    (f) =>
      f.title.toLowerCase().includes(query.toLowerCase()) ||
      f.callNo.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-950 text-zinc-100 text-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-amber-300" />
          <h3 className="font-semibold text-sm text-amber-100">
            West Study Library Catalogue
          </h3>
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search call number or title..."
          className="px-3 py-1.5 rounded bg-zinc-900 border border-zinc-700 text-xs text-zinc-100"
        />
      </div>

      <div className="space-y-2.5">
        {filtered.map((f) => (
          <div
            key={f.callNo}
            className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3.5 flex flex-wrap items-start justify-between gap-3"
          >
            <div className="space-y-1 max-w-lg">
              <div className="font-semibold text-amber-200">
                [{f.callNo}] {f.title}
              </div>
              <div className="text-[11px] text-zinc-400">Location: {f.shelf}</div>
              <p className="text-zinc-200">{f.clue}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                onProgress('library-catalogue', `Pull request: Folio ${f.callNo}`)
              }
              className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200"
            >
              Mark Located
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

const SWIPE_LOGS = [
  { id: 'sw1', time: '22:10', badge: 'Thorne #04', wing: 'Main Foyer', status: 'Authorized Patrol' },
  { id: 'sw2', time: '01:55', badge: 'Vance #02', wing: 'East Conservatory', status: 'Off-Hours Access' },
  { id: 'sw3', time: '02:14', badge: 'UNKNOWN #00', wing: 'West Study Safe', status: 'Tamper Bypass Alert' },
];

function SecurityArchiveApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [flagged, setFlagged] = useMirrorState<string[]>('assigned:secarchive:flagged', []);

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-950 text-zinc-100 text-xs space-y-4">
      <div className="flex items-center gap-2 pb-3 border-b border-zinc-800">
        <KeyRound className="w-4 h-4 text-amber-400" />
        <h3 className="font-semibold text-sm text-amber-100">
          Study Security &amp; Keycard Archive
        </h3>
      </div>
      <div className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-900/50">
        {SWIPE_LOGS.map((row) => (
          <div
            key={row.id}
            className="p-3.5 flex items-center justify-between gap-3"
          >
            <div>
              <div className="font-mono text-amber-200">
                {row.time} · {row.badge}
              </div>
              <div className="text-zinc-300">
                {row.wing} — {row.status}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = flagged.includes(row.id)
                  ? flagged
                  : [...flagged, row.id];
                setFlagged(next);
                onProgress('security-archive', `Reviewed ${row.time} (${row.badge})`);
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                flagged.includes(row.id)
                  ? 'bg-emerald-700/40 text-emerald-200'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
              }`}
            >
              {flagged.includes(row.id) ? 'Logged' : 'Verify Entry'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ResearchTerminalApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [cmd, setCmd] = useMirrorState('assigned:terminal:cmd', '');
  const [lines, setLines] = useMirrorState<string[]>('assigned:terminal:lines', [
    'BLACKWOOD STUDY RESEARCH TERMINAL v3.2',
    'Type "help" for available investigation commands.',
  ]);

  const handleRun = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cmd.trim();
    if (!raw) return;
    const lower = raw.toLowerCase();
    let reply = `Unknown command "${raw}". Type "help".`;
    if (lower === 'help') {
      reply = 'Commands: help | status | decode astral | seal';
    } else if (lower === 'status') {
      reply = 'West Study Seal: LOCKED · Cipher Key Required: "astral"';
    } else if (lower === 'decode astral' || lower === 'seal') {
      reply = 'DECODED: Final Study Verification Fragment -> "STUDY-19-CLEAR"';
      onProgress('research-terminal', 'Decoded STUDY-19-CLEAR');
    } else {
      onProgress('research-terminal', `Ran query: ${raw}`);
    }
    setLines((prev) => [...prev, `> ${raw}`, reply]);
    setCmd('');
  };

  return (
    <div className="h-full flex flex-col bg-[#0b0d10] text-emerald-300 font-mono text-xs p-4 space-y-3">
      <div className="flex items-center gap-2 text-amber-300 pb-2 border-b border-zinc-800">
        <Terminal className="w-4 h-4" />
        <span>Arthur Blackwood — Study Research Terminal</span>
      </div>
      <div className="flex-1 overflow-y-auto space-y-1.5">
        {lines.map((line, i) => (
          <div key={i} className="whitespace-pre-wrap">
            {line}
          </div>
        ))}
      </div>
      <form onSubmit={handleRun} className="flex gap-2 pt-2 border-t border-zinc-800">
        <input
          type="text"
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          placeholder="Enter terminal command (try help or decode astral)..."
          className="flex-1 px-3 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-emerald-200 focus:outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          className="px-3.5 py-1.5 rounded bg-amber-600 text-zinc-950 font-semibold"
        >
          Run
        </button>
      </form>
    </div>
  );
}

function EscapeProtocolApp({
  onProgress,
}: {
  onProgress: (id: AssignedAppId, msg: string) => void;
}) {
  const [galleryToken, setGalleryToken] = useMirrorState('assigned:escape:gallery', '');
  const [studyToken, setStudyToken] = useMirrorState('assigned:escape:study', '');
  const [unlocked, setUnlocked] = useMirrorState('assigned:escape:done', false);
  const [err, setErr] = useMirrorState('assigned:escape:err', '');

  const handleComplete = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const g = galleryToken.trim().toUpperCase();
    const s = studyToken.trim().toUpperCase();
    if (
      (g.includes('07') || g.includes('1894')) &&
      (s.includes('19') || s.includes('STUDY'))
    ) {
      setUnlocked(true);
      onProgress('escape-protocol', 'FINAL ESCAPE PROTOCOL UNLOCKED');
    } else {
      setErr('Combine Gallery Seal (07 / 1894) and Study Seal (19 / STUDY-19-CLEAR) to disarm Mansion Exit.');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 bg-zinc-950 text-zinc-100 text-xs space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          {unlocked ? (
            <Unlock className="w-4 h-4 text-emerald-400" />
          ) : (
            <Lock className="w-4 h-4 text-amber-400" />
          )}
          <h3 className="font-serif text-lg text-amber-100">
            Final Escape Protocol
          </h3>
        </div>
        <span
          className={`font-mono ${
            unlocked ? 'text-emerald-400 font-semibold' : 'text-amber-300'
          }`}
        >
          {unlocked ? 'EXIT UNSEALED' : 'AWAITING SEALS'}
        </span>
      </div>

      <form
        onSubmit={handleComplete}
        className="rounded-xl border border-zinc-800 bg-zinc-900/55 p-4 space-y-3"
      >
        <div className="space-y-1">
          <label className="block text-zinc-300">
            Gallery Team Seal Code
          </label>
          <input
            type="text"
            disabled={unlocked}
            value={galleryToken}
            onChange={(e) => setGalleryToken(e.target.value)}
            placeholder="e.g. GAL-07-CLEAR or 1894"
            className="w-full px-3 py-2 rounded bg-zinc-950 border border-zinc-700 font-mono text-zinc-100"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-zinc-300">
            Study Team Seal Code
          </label>
          <input
            type="text"
            disabled={unlocked}
            value={studyToken}
            onChange={(e) => setStudyToken(e.target.value)}
            placeholder="e.g. STUDY-19-CLEAR"
            className="w-full px-3 py-2 rounded bg-zinc-950 border border-zinc-700 font-mono text-zinc-100"
          />
        </div>
        {err && <p className="text-red-400">{err}</p>}
        <button
          type="submit"
          disabled={unlocked}
          className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-zinc-950 font-semibold"
        >
          {unlocked ? 'Mansion Exit Unlocked' : 'Execute Final Escape Sequence'}
        </button>
      </form>

      {unlocked && (
        <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/35 p-4 text-emerald-200 space-y-1">
          <div className="font-semibold">Containment Doors Disarmed</div>
          <p>
            The Grand Foyer electromagnetic latches have released. Inform the Event Administrator or proceed to the exit!
          </p>
        </div>
      )}
    </div>
  );
}
