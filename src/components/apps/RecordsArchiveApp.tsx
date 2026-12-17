import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Bookmark,
  Check,
  Search,
} from 'lucide-react';
import { useMirrorEnvironment, useMirrorState } from '../../state/MirrorContext';
import type {
  AppId,
  AppLaunchContext,
  ArchiveRecord,
  ArchiveStatus,
} from '../../types/mansion';

interface RecordsArchiveAppProps {
  records: ArchiveRecord[];
  bookmarkedIds: string[];
  archiveNotes: Record<string, string>;
  launchContext: AppLaunchContext;
  onToggleBookmark: (id: string) => void;
  onSaveNote: (id: string, note: string) => void;
  onPushRecent: (label: string, appId: AppId, itemId?: string) => void;
}

type FilterTab = 'All' | ArchiveStatus | 'Bookmarked';

const FILTER_TABS: FilterTab[] = [
  'All',
  'Verified',
  'Restricted',
  'Missing',
  'Bookmarked',
];

export function RecordsArchiveApp({
  records,
  bookmarkedIds,
  archiveNotes,
  launchContext,
  onToggleBookmark,
  onSaveNote,
  onPushRecent,
}: RecordsArchiveAppProps) {
  const { isRemoteMirror } = useMirrorEnvironment();
  const [filter, setFilter] = useMirrorState<FilterTab>('arc:filter', 'All');
  const [searchQuery, setSearchQuery] = useMirrorState('arc:search', '');
  const [selectedId, setSelectedId] = useMirrorState<string>(
    'arc:selected',
    launchContext.selectedRecordId ?? records[0]?.id ?? 'arc-001'
  );
  const [draftNote, setDraftNote] = useMirrorState<string>('arc:draft', '');
  const [noteSaved, setNoteSaved] = useState<boolean>(false);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isRemoteMirror) return;
    if (launchContext.selectedRecordId) {
      setSelectedId(launchContext.selectedRecordId);
    }
  }, [isRemoteMirror, launchContext.selectedRecordId, setSelectedId]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (filter === 'Bookmarked' && !bookmarkedIds.includes(rec.id)) {
        return false;
      }
      if (
        filter !== 'All' &&
        filter !== 'Bookmarked' &&
        rec.status !== filter
      ) {
        return false;
      }
      if (q) {
        return (
          rec.title.toLowerCase().includes(q) ||
          rec.catalogNo.toLowerCase().includes(q) ||
          rec.wing.toLowerCase().includes(q) ||
          rec.origin.toLowerCase().includes(q) ||
          rec.provenance.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, filter, searchQuery, bookmarkedIds]);

  const activeRecord =
    records.find((r) => r.id === selectedId) ?? filteredRecords[0] ?? records[0];

  useEffect(() => {
    if (isRemoteMirror || !activeRecord) return;
    setDraftNote(archiveNotes[activeRecord.id] ?? '');
    setNoteSaved(false);
  }, [isRemoteMirror, activeRecord, archiveNotes, setDraftNote]);

  const getStatusClass = (status: ArchiveStatus) => {
    switch (status) {
      case 'Verified':
        return 'text-emerald-400';
      case 'Restricted':
        return 'text-amber-300';
      case 'Missing':
        return 'text-red-400';
      case 'Disputed':
        return 'text-amber-400';
    }
  };

  return (
    <div className="h-full flex flex-col bg-zinc-950 text-zinc-100">
      <div className="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900/60 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800 overflow-x-auto">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-amber-950/75 text-amber-200 border border-amber-500/45'
                  : 'text-zinc-400 hover:text-zinc-100 border border-transparent'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <label className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search records or origin..."
            className="w-44 sm:w-56 pl-8 pr-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/60"
          />
        </label>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <div className="lg:w-[340px] xl:w-[380px] shrink-0 max-h-56 lg:max-h-none overflow-y-auto border-b lg:border-b-0 lg:border-r border-zinc-800 divide-y divide-zinc-800/70">
          {filteredRecords.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">
              No catalog entries match your current filter.
            </div>
          ) : (
            filteredRecords.map((rec) => {
              const selected = activeRecord?.id === rec.id;
              const isBookmarked = bookmarkedIds.includes(rec.id);
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(rec.id);
                    onPushRecent(`${rec.catalogNo} · ${rec.title}`, 'records-archive', rec.id);
                  }}
                  className={`w-full p-3.5 text-left transition-colors ${
                    selected ? 'bg-amber-950/40' : 'hover:bg-zinc-900/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-amber-300/90 tabular-nums">
                      {rec.catalogNo} · {rec.acquiredYear}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-medium ${getStatusClass(
                          rec.status
                        )}`}
                      >
                        {rec.status}
                      </span>
                      {isBookmarked && (
                        <Bookmark className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      )}
                    </div>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-zinc-100">
                    {rec.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">
                    {rec.wing} · {rec.origin}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 sm:p-6">
          {activeRecord && (
            <div className="max-w-2xl space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono tabular-nums">
                    <span className="text-amber-300">{activeRecord.catalogNo}</span>
                    <span aria-hidden="true">·</span>
                    <span>Acquired {activeRecord.acquiredYear}</span>
                    <span aria-hidden="true">·</span>
                    <span className={getStatusClass(activeRecord.status)}>
                      {activeRecord.status}
                    </span>
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-amber-100">
                    {activeRecord.title}
                  </h3>
                  <div className="text-xs text-zinc-400">
                    {activeRecord.wing} · Origin: {activeRecord.origin} · Valuation:{' '}
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {activeRecord.valuation}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleBookmark(activeRecord.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    bookmarkedIds.includes(activeRecord.id)
                      ? 'bg-amber-950/55 border-amber-500/45 text-amber-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      bookmarkedIds.includes(activeRecord.id)
                        ? 'fill-amber-400 text-amber-400'
                        : ''
                    }`}
                  />
                  <span>
                    {bookmarkedIds.includes(activeRecord.id)
                      ? 'Bookmarked'
                      : 'Bookmark'}
                  </span>
                </button>
              </div>

              {activeRecord.imageUrl && !imgFailed[activeRecord.id] ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                  <div className="sm:col-span-5 overflow-hidden rounded-lg border border-amber-500/25 bg-zinc-900">
                    <img
                      src={activeRecord.imageUrl}
                      alt={activeRecord.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgFailed((p) => ({ ...p, [activeRecord.id]: true }))
                      }
                      className="w-full h-full aspect-square object-cover"
                    />
                  </div>
                  <div className="sm:col-span-7 flex flex-col justify-between space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-4">
                    <div>
                      <h4 className="text-xs font-semibold text-zinc-400 mb-1.5">
                        Physical Description
                      </h4>
                      <p className="text-sm leading-relaxed text-zinc-200">
                        {activeRecord.summary}
                      </p>
                    </div>
                    {activeRecord.clueTag && (
                      <div className="pt-2 border-t border-zinc-800 font-mono text-xs text-amber-300">
                        Archivist Highlight: {activeRecord.clueTag}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-zinc-400">
                      Physical Description
                    </h4>
                    <Archive className="w-4 h-4 text-amber-400/70" />
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-200">
                    {activeRecord.summary}
                  </p>
                  {activeRecord.clueTag && (
                    <div className="pt-2 border-t border-zinc-800 font-mono text-xs text-amber-300">
                      Archivist Highlight: {activeRecord.clueTag}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/30 p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-zinc-400">
                    Provenance Chain
                  </h4>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {activeRecord.provenance}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/30 p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-zinc-400">
                    Custodian Note
                  </h4>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {activeRecord.custodianNote}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="archive-note-input"
                    className="text-xs font-semibold text-zinc-300"
                  >
                    Investigator Annotation
                  </label>
                  {noteSaved && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                      <Check className="w-3 h-3" />
                      <span>Saved</span>
                    </span>
                  )}
                </div>
                <textarea
                  id="archive-note-input"
                  rows={3}
                  value={draftNote}
                  onChange={(e) => {
                    setDraftNote(e.target.value);
                    setNoteSaved(false);
                  }}
                  placeholder="Record provenance clues, cross-references, or inspection notes..."
                  className="w-full px-3 py-2 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveNote(activeRecord.id, draftNote);
                      setNoteSaved(true);
                    }}
                    className="px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold transition-colors"
                  >
                    Save Annotation
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
