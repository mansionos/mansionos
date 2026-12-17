import { useEffect, useState } from 'react';
import { BookOpen, Check, KeyRound, Lock } from 'lucide-react';
import { useMirrorEnvironment, useMirrorState } from '../../state/MirrorContext';
import type { AppId, AppLaunchContext, DiaryEntry } from '../../types/mansion';

interface CollectorsDiaryAppProps {
  entries: DiaryEntry[];
  unlockedIds: string[];
  diaryNotes: Record<string, string>;
  launchContext: AppLaunchContext;
  onUnlockEntry: (entryId: string, code: string) => boolean;
  onSaveNote: (entryId: string, note: string) => void;
  onPushRecent: (label: string, appId: AppId, itemId?: string) => void;
}

export function CollectorsDiaryApp({
  entries,
  unlockedIds,
  diaryNotes,
  launchContext,
  onUnlockEntry,
  onSaveNote,
  onPushRecent,
}: CollectorsDiaryAppProps) {
  const { isRemoteMirror } = useMirrorEnvironment();
  const [selectedId, setSelectedId] = useMirrorState<string>(
    'diary:selected',
    launchContext.selectedDiaryId ?? entries[0]?.id ?? 'diary-1'
  );
  const [sealInput, setSealInput] = useMirrorState('diary:seal', '');
  const [sealError, setSealError] = useMirrorState('diary:err', '');
  const [marginDraft, setMarginDraft] = useMirrorState('diary:draft', '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isRemoteMirror) return;
    if (launchContext.selectedDiaryId) {
      setSelectedId(launchContext.selectedDiaryId);
    }
  }, [isRemoteMirror, launchContext.selectedDiaryId, setSelectedId]);

  const activeEntry =
    entries.find((e) => e.id === selectedId) ?? entries[0];

  useEffect(() => {
    if (isRemoteMirror || !activeEntry) return;
    setMarginDraft(diaryNotes[activeEntry.id] ?? '');
    setSavedNotice(false);
    setSealError('');
    setSealInput('');
  }, [isRemoteMirror, activeEntry, diaryNotes, setMarginDraft, setSealError, setSealInput]);

  const isSealed = Boolean(
    activeEntry?.isLocked && !unlockedIds.includes(activeEntry.id)
  );

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEntry) return;
    const ok = onUnlockEntry(activeEntry.id, sealInput);
    if (!ok) {
      setSealError('Incorrect keyphrase. Consult Reliquary_Cipher.enc in File Explorer.');
    } else {
      setSealError('');
      setSealInput('');
    }
  };

  return (
    <div className="h-full flex flex-col md:flex-row bg-zinc-950 text-zinc-100">
      <aside className="md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-900/40 p-2.5 flex md:flex-col gap-1.5 overflow-x-auto">
        {entries.map((entry) => {
          const selected = activeEntry?.id === entry.id;
          const locked = Boolean(entry.isLocked && !unlockedIds.includes(entry.id));
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                setSelectedId(entry.id);
                onPushRecent(entry.title, 'collectors-diary', entry.id);
              }}
              className={`min-w-[200px] md:min-w-0 text-left p-3 rounded-lg border transition-colors shrink-0 ${
                selected
                  ? 'bg-amber-950/50 border-amber-500/45'
                  : 'bg-zinc-900/40 border-zinc-800/80 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="font-mono text-amber-300/90">{entry.entryNumber}</span>
                {locked ? (
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
                )}
              </div>
              <div className="mt-1 text-xs font-semibold text-zinc-100 truncate">
                {entry.title}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-500 truncate">
                {entry.dateLabel}
              </div>
            </button>
          );
        })}
      </aside>

      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-5 sm:p-8 bg-gradient-to-b from-zinc-950 via-zinc-950 to-zinc-900/60">
        {activeEntry && (
          <article className="max-w-2xl mx-auto space-y-6">
            <header className="border-b border-zinc-800 pb-4 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="font-mono text-amber-300">
                  {activeEntry.entryNumber}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeEntry.dateLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{activeEntry.location}</span>
                <span aria-hidden="true">·</span>
                <span>Mood: {activeEntry.mood}</span>
              </div>
              <h3 className="font-serif text-3xl font-semibold text-amber-100 tracking-wide">
                {activeEntry.title}
              </h3>
            </header>

            {isSealed ? (
              <div className="rounded-xl border border-amber-500/35 bg-zinc-900/75 p-6 space-y-4">
                <div className="flex items-center gap-2.5 text-amber-300">
                  <KeyRound className="w-5 h-5 shrink-0" />
                  <h4 className="text-sm font-semibold">
                    Wax & Keyword Seal Engaged
                  </h4>
                </div>
                <p className="text-xs leading-relaxed text-zinc-300">
                  {activeEntry.unlockHint}
                </p>
                <form onSubmit={handleUnlockSubmit} className="flex flex-wrap gap-2.5">
                  <input
                    type="text"
                    value={sealInput}
                    onChange={(e) => setSealInput(e.target.value)}
                    placeholder="Enter seal keyphrase..."
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-md bg-zinc-950 border border-zinc-700 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold transition-colors"
                  >
                    Break Seal
                  </button>
                </form>
                {sealError && (
                  <p className="text-xs text-red-400">{sealError}</p>
                )}
              </div>
            ) : (
              <div className="space-y-4 font-serif text-lg sm:text-xl leading-relaxed text-zinc-200 whitespace-pre-wrap">
                {activeEntry.body}
              </div>
            )}

            <section className="pt-5 border-t border-zinc-800/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="diary-margin-note"
                  className="text-xs font-semibold text-zinc-400"
                >
                  Margin Notes ({activeEntry.entryNumber})
                </label>
                {savedNotice && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                    <Check className="w-3 h-3" />
                    <span>Saved to terminal</span>
                  </span>
                )}
              </div>
              <textarea
                id="diary-margin-note"
                rows={3}
                value={marginDraft}
                onChange={(e) => {
                  setMarginDraft(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="Jot down observations or suspected keyphrases..."
                className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onSaveNote(activeEntry.id, marginDraft);
                    setSavedNotice(true);
                  }}
                  className="px-3.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-amber-500/25 text-amber-100 text-xs font-medium transition-colors"
                >
                  Save Margin Note
                </button>
              </div>
            </section>
          </article>
        )}
      </div>
    </div>
  );
}
