import { useMemo } from 'react';
import { Download, Search } from 'lucide-react';
import { useMirrorState } from '../../state/MirrorContext';
import type { LogSeverity, SystemLogEntry } from '../../types/mansion';

interface SystemLogsAppProps {
  logs: SystemLogEntry[];
}

type LogFilter = 'All' | LogSeverity;

const SEVERITY_TABS: LogFilter[] = ['All', 'Info', 'Warning', 'Critical'];

export function SystemLogsApp({ logs }: SystemLogsAppProps) {
  const [severityFilter, setSeverityFilter] = useMirrorState<LogFilter>('log:filter', 'All');
  const [searchQuery, setSearchQuery] = useMirrorState('log:search', '');
  const [expandedId, setExpandedId] = useMirrorState<string | null>('log:expanded', null);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (severityFilter !== 'All' && entry.severity !== severityFilter) {
        return false;
      }
      if (q) {
        return (
          entry.message.toLowerCase().includes(q) ||
          entry.source.toLowerCase().includes(q) ||
          entry.timestamp.toLowerCase().includes(q) ||
          (entry.detail ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, severityFilter, searchQuery]);

  const handleExportLogs = () => {
    const lines = filteredLogs.map(
      (l) =>
        `[${l.timestamp}] [${l.severity.toUpperCase()}] [${l.source}] ${l.message}${
          l.detail ? `\n    Detail: ${l.detail}` : ''
        }`
    );
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mansion_os_audit_logs.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getSeverityTextColor = (severity: LogSeverity) => {
    switch (severity) {
      case 'Critical':
        return 'text-red-400 font-semibold';
      case 'Warning':
        return 'text-amber-300 font-medium';
      case 'Info':
        return 'text-emerald-400';
    }
  };

  return (
    <div className="h-full flex flex-col bg-zinc-950 text-zinc-100">
      <div className="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900/60 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800 overflow-x-auto">
          {SEVERITY_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSeverityFilter(tab)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                severityFilter === tab
                  ? 'bg-amber-950/75 text-amber-200 border border-amber-500/45'
                  : 'text-zinc-400 hover:text-zinc-100 border border-transparent'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search audit events..."
              className="w-40 sm:w-52 pl-8 pr-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/60"
            />
          </label>
          <button
            type="button"
            onClick={handleExportLogs}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-xs text-zinc-200 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Export</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-800/70 font-mono text-xs">
        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-zinc-500">
            No log entries match your current filter.
          </div>
        ) : (
          filteredLogs.map((entry) => {
            const isExpanded = expandedId === entry.id;
            return (
              <div
                key={entry.id}
                className="px-4 py-2.5 hover:bg-zinc-900/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedId((prev) => (prev === entry.id ? null : entry.id))
                  }
                  className="w-full flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 text-left"
                >
                  <span className="text-zinc-500 tabular-nums whitespace-nowrap shrink-0">
                    {entry.timestamp}
                  </span>
                  <span
                    className={`w-16 shrink-0 ${getSeverityTextColor(
                      entry.severity
                    )}`}
                  >
                    {entry.severity}
                  </span>
                  <span className="w-20 text-amber-300/80 shrink-0">
                    {entry.source}
                  </span>
                  <span className="text-zinc-200 flex-1 min-w-0">
                    {entry.message}
                  </span>
                </button>
                {isExpanded && entry.detail && (
                  <div className="mt-2 sm:pl-[208px] text-[11px] text-zinc-400">
                    {entry.detail}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-2 border-t border-zinc-800 bg-zinc-900/50 flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
        <span>Showing {filteredLogs.length} of {logs.length} audit events</span>
        <span>Click any row to inspect event details</span>
      </div>
    </div>
  );
}
