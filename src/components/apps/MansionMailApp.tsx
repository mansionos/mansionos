import { useEffect, useMemo } from 'react';
import {
  Inbox,
  Mail,
  MailOpen,
  Paperclip,
  PenSquare,
  Radio,
  Reply,
  RotateCcw,
  Search,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import { useMirrorEnvironment, useMirrorState } from '../../state/MirrorContext';
import type {
  AppId,
  AppLaunchContext,
  MailFolder,
  MansionEmail,
} from '../../types/mansion';

interface MansionMailAppProps {
  emails: MansionEmail[];
  launchContext: AppLaunchContext;
  onMarkRead: (id: string, read: boolean) => void;
  onToggleFlag: (id: string) => void;
  onMoveFolder: (id: string, folder: MailFolder) => void;
  onSendEmail: (recipient: string, subject: string, body: string, asDraft?: boolean) => string;
  onOpenApp: (appId: AppId, context?: Partial<AppLaunchContext>) => void;
  onPushRecent: (label: string, appId: AppId, itemId?: string) => void;
}

const FOLDERS: { id: MailFolder; label: string; icon: typeof Inbox }[] = [
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'flagged', label: 'Flagged', icon: Star },
  { id: 'sent', label: 'Sent', icon: Send },
  { id: 'drafts', label: 'Drafts', icon: PenSquare },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

export function MansionMailApp({
  emails,
  launchContext,
  onMarkRead,
  onToggleFlag,
  onMoveFolder,
  onSendEmail,
  onOpenApp,
  onPushRecent,
}: MansionMailAppProps) {
  const { isRemoteMirror } = useMirrorEnvironment();
  const [activeFolder, setActiveFolder] = useMirrorState<MailFolder>('mail:folder', 'inbox');
  const [selectedEmailId, setSelectedEmailId] = useMirrorState<string | null>(
    'mail:selected',
    launchContext.selectedEmailId ?? emails[0]?.id ?? null
  );
  const [searchQuery, setSearchQuery] = useMirrorState('mail:search', '');
  const [unreadOnly, setUnreadOnly] = useMirrorState('mail:unreadOnly', false);
  const [isComposing, setIsComposing] = useMirrorState('mail:composing', false);
  const [composeTo, setComposeTo] = useMirrorState('mail:to', '');
  const [composeSubject, setComposeSubject] = useMirrorState('mail:subject', '');
  const [composeBody, setComposeBody] = useMirrorState('mail:body', '');

  useEffect(() => {
    if (isRemoteMirror) return;
    if (launchContext.selectedEmailId) {
      const target = emails.find((e) => e.id === launchContext.selectedEmailId);
      if (target) {
        setActiveFolder(target.folder);
        setSelectedEmailId(target.id);
        setIsComposing(false);
      }
    }
  }, [
    isRemoteMirror,
    launchContext.selectedEmailId,
    emails,
    setActiveFolder,
    setSelectedEmailId,
    setIsComposing,
  ]);

  const folderEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return emails.filter((mail) => {
      const matchesFolder =
        activeFolder === 'flagged'
          ? mail.isFlagged && mail.folder !== 'trash'
          : mail.folder === activeFolder;
      if (!matchesFolder) return false;
      if (unreadOnly && mail.isRead) return false;
      if (q) {
        return (
          mail.subject.toLowerCase().includes(q) ||
          mail.sender.toLowerCase().includes(q) ||
          mail.body.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [emails, activeFolder, searchQuery, unreadOnly]);

  const selectedEmail =
    emails.find((m) => m.id === selectedEmailId) ?? folderEmails[0] ?? null;

  const handleSelectMail = (mail: MansionEmail) => {
    setIsComposing(false);
    setSelectedEmailId(mail.id);
    if (!mail.isRead) {
      onMarkRead(mail.id, true);
    }
    onPushRecent(mail.subject, 'mansion-mail', mail.id);
  };

  const handleReply = (mail: MansionEmail) => {
    setIsComposing(true);
    setComposeTo(mail.senderAddress);
    setComposeSubject(
      mail.subject.startsWith('Re:') ? mail.subject : `Re: ${mail.subject}`
    );
    setComposeBody(`\n\n--- On ${mail.timestamp}, ${mail.sender} wrote ---\n${mail.body}`);
  };

  const handleSendSubmit = (asDraft: boolean) => {
    if (!composeSubject.trim() && !composeBody.trim()) return;
    const newId = onSendEmail(
      composeTo.trim() || 'clara.blackwood@oxford-alumni.org',
      composeSubject.trim() || '(No Subject)',
      composeBody.trim(),
      asDraft
    );
    setIsComposing(false);
    setComposeTo('');
    setComposeSubject('');
    setComposeBody('');
    setActiveFolder(asDraft ? 'drafts' : 'sent');
    setSelectedEmailId(newId);
  };

  const inboxUnreadCount = emails.filter(
    (e) => e.folder === 'inbox' && !e.isRead
  ).length;

  return (
    <div className="h-full flex flex-col bg-zinc-950 text-zinc-100">
      {/* Modern Windows Mail Ribbon Bar */}
      <div className="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900/75 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsComposing(true);
              setComposeTo('');
              setComposeSubject('');
              setComposeBody('');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>New Mail</span>
          </button>

          <button
            type="button"
            onClick={() => setUnreadOnly((u) => !u)}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              unreadOnly
                ? 'bg-amber-950/60 border-amber-500/45 text-amber-200'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            Unread ({inboxUnreadCount})
          </button>
        </div>

        <label className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search mail..."
            className="w-44 sm:w-56 pl-8 pr-2.5 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/60"
          />
        </label>
      </div>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        {/* Folders Sidebar */}
        <aside className="md:w-44 shrink-0 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-900/40 p-2 flex md:flex-col gap-1 overflow-x-auto">
          {FOLDERS.map((folder) => {
            const Icon = folder.icon;
            const active = activeFolder === folder.id;
            const count =
              folder.id === 'inbox'
                ? inboxUnreadCount
                : folder.id === 'flagged'
                ? emails.filter((e) => e.isFlagged && e.folder !== 'trash').length
                : folder.id === 'sent'
                ? emails.filter((e) => e.folder === 'sent').length
                : 0;

            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  setActiveFolder(folder.id);
                  setIsComposing(false);
                }}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-amber-950/60 text-amber-200 border border-amber-500/40'
                    : 'text-zinc-300 hover:bg-zinc-900 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-3.5 h-3.5 text-amber-400/90" />
                  <span>{folder.label}</span>
                </span>
                {count > 0 && (
                  <span className="text-[11px] font-mono text-amber-300/90 tabular-nums">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Message List */}
        <div className="md:w-72 lg:w-80 shrink-0 max-h-56 md:max-h-none overflow-y-auto border-b md:border-b-0 md:border-r border-zinc-800 divide-y divide-zinc-800/70">
          {folderEmails.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">
              No messages in {activeFolder}.
            </div>
          ) : (
            folderEmails.map((mail) => {
              const selected = !isComposing && selectedEmail?.id === mail.id;
              return (
                <button
                  key={mail.id}
                  type="button"
                  onClick={() => handleSelectMail(mail)}
                  className={`relative w-full p-3 pl-4 text-left transition-colors ${
                    selected ? 'bg-amber-950/40' : 'hover:bg-zinc-900/70'
                  }`}
                >
                  {!mail.isRead && (
                    <span
                      aria-label="Unread"
                      className="absolute left-1.5 top-4 w-1.5 h-1.5 rounded-full bg-amber-400"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs truncate flex items-center gap-1.5 ${
                        mail.isRead
                          ? 'font-medium text-zinc-300'
                          : 'font-semibold text-white'
                      }`}
                    >
                      <span className="truncate">{mail.sender}</span>
                      {mail.isLiveAdminMessage && (
                        <Radio className="w-3 h-3 text-amber-400 shrink-0" />
                      )}
                    </span>
                    <span className="text-[11px] text-zinc-500 tabular-nums whitespace-nowrap shrink-0">
                      {mail.timestamp}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span
                      className={`text-xs truncate ${
                        mail.isRead ? 'text-zinc-400' : 'text-amber-300 font-medium'
                      }`}
                    >
                      {mail.subject}
                    </span>
                    {mail.isFlagged && (
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500 line-clamp-2">
                    {mail.preview}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Reading or Compose Pane */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 sm:p-6 bg-zinc-950">
          {isComposing ? (
            <div className="space-y-4 max-w-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <h3 className="text-sm font-semibold text-zinc-100">
                  New Estate Dispatch
                </h3>
                <button
                  type="button"
                  onClick={() => setIsComposing(false)}
                  className="text-xs text-zinc-400 hover:text-zinc-100"
                >
                  Cancel
                </button>
              </div>
              <div className="space-y-3">
                <input
                  type="text"
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="Recipient (e.g. clara.blackwood@oxford-alumni.org or Event Administrator)"
                  className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <textarea
                  rows={8}
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full px-3 py-2.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSendSubmit(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Message</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendSubmit(true)}
                    className="px-4 py-2 rounded-md bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-200 text-xs font-medium"
                  >
                    Save Draft
                  </button>
                </div>
              </div>
            </div>
          ) : !selectedEmail ? (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500">
              Select a message to read.
            </div>
          ) : (
            <article className="space-y-4 max-w-2xl">
              <div className="border-b border-zinc-800 pb-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-serif text-2xl font-semibold text-amber-100">
                    {selectedEmail.subject}
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReply(selectedEmail)}
                      title="Reply"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-xs text-zinc-200"
                    >
                      <Reply className="w-3.5 h-3.5 text-amber-400" />
                      <span>Reply</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFlag(selectedEmail.id)}
                      title={selectedEmail.isFlagged ? 'Remove flag' : 'Flag message'}
                      className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-zinc-300"
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          selectedEmail.isFlagged
                            ? 'text-amber-400 fill-amber-400'
                            : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMarkRead(selectedEmail.id, !selectedEmail.isRead)
                      }
                      title={
                        selectedEmail.isRead ? 'Mark as unread' : 'Mark as read'
                      }
                      className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-zinc-300"
                    >
                      {selectedEmail.isRead ? (
                        <Mail className="w-3.5 h-3.5" />
                      ) : (
                        <MailOpen className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {selectedEmail.folder === 'trash' ? (
                      <button
                        type="button"
                        onClick={() => onMoveFolder(selectedEmail.id, 'inbox')}
                        title="Restore to Inbox"
                        className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-amber-300"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMoveFolder(selectedEmail.id, 'trash')}
                        title="Move to Trash"
                        className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 hover:border-red-500/50 text-zinc-400 hover:text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                  <span className="font-medium text-amber-200">
                    {selectedEmail.sender}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedEmail.senderRole}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px]">
                    {selectedEmail.senderAddress}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{selectedEmail.timestamp}</span>
                  {selectedEmail.targetLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-300/90">
                        To: {selectedEmail.targetLabel}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                {selectedEmail.body}
              </div>

              {selectedEmail.attachments && selectedEmail.attachments.length > 0 && (
                <div className="pt-3 border-t border-zinc-800/80 space-y-2">
                  <div className="text-xs font-medium text-zinc-400">
                    Linked References
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedEmail.attachments.map((att) => (
                      <button
                        key={att.label}
                        type="button"
                        onClick={() => {
                          if (att.targetApp === 'file-explorer') {
                            onOpenApp('file-explorer', {
                              selectedFileId: att.targetItemId,
                            });
                          } else if (att.targetApp === 'records-archive') {
                            onOpenApp('records-archive', {
                              selectedRecordId: att.targetItemId,
                            });
                          } else if (att.targetApp === 'collectors-diary') {
                            onOpenApp('collectors-diary', {
                              selectedDiaryId: att.targetItemId,
                            });
                          } else if (att.targetApp === 'security-center') {
                            onOpenApp('security-center', {
                              selectedCameraId: att.targetItemId,
                            });
                          } else {
                            onOpenApp(att.targetApp);
                          }
                        }}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-zinc-900 border border-amber-500/30 hover:border-amber-400/60 text-xs font-medium text-amber-300 transition-colors"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>{att.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
