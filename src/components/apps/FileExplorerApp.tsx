import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronRight,
  FileImage,
  FileKey2,
  FileText,
  Folder,
  FolderLock,
  LayoutGrid,
  List,
  Lock,
  Search,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import { useMirrorEnvironment, useMirrorState } from '../../state/MirrorContext';
import type { AppId, AppLaunchContext, MansionFile } from '../../types/mansion';

interface FileExplorerAppProps {
  files: MansionFile[];
  decryptedFileIds: string[];
  vaultUnlocked: boolean;
  launchContext: AppLaunchContext;
  onDecryptFile: (fileId: string, passcode: string) => boolean;
  onOpenApp: (appId: AppId, context?: Partial<AppLaunchContext>) => void;
  onPushRecent: (label: string, appId: AppId, itemId?: string) => void;
}

export function FileExplorerApp({
  files,
  decryptedFileIds,
  vaultUnlocked,
  launchContext,
  onDecryptFile,
  onOpenApp,
  onPushRecent,
}: FileExplorerAppProps) {
  const { isRemoteMirror } = useMirrorEnvironment();
  const folders = useMemo(
    () => files.filter((f) => f.kind === 'folder'),
    [files]
  );

  const [currentFolderId, setCurrentFolderId] = useMirrorState<string>(
    'fe:folder',
    launchContext.selectedFolderId ?? 'dir-desktop'
  );
  const [selectedFileId, setSelectedFileId] = useMirrorState<string | null>(
    'fe:file',
    launchContext.selectedFileId ?? 'file-welcome'
  );
  const [searchQuery, setSearchQuery] = useMirrorState('fe:search', '');
  const [viewMode, setViewMode] = useMirrorState<'list' | 'grid'>('fe:view', 'list');
  const [sortBy, setSortBy] = useMirrorState<'name' | 'modified'>('fe:sort', 'name');
  const [passcodeInput, setPasscodeInput] = useMirrorState('fe:passcode', '');
  const [decryptError, setDecryptError] = useMirrorState('fe:err', '');
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isRemoteMirror) return;
    if (launchContext.selectedFileId) {
      const target = files.find((f) => f.id === launchContext.selectedFileId);
      if (target) {
        if (target.parentId) setCurrentFolderId(target.parentId);
        setSelectedFileId(target.id);
        setPasscodeInput('');
        setDecryptError('');
      }
    } else if (launchContext.selectedFolderId) {
      setCurrentFolderId(launchContext.selectedFolderId);
    }
  }, [
    isRemoteMirror,
    launchContext.selectedFileId,
    launchContext.selectedFolderId,
    files,
    setCurrentFolderId,
    setSelectedFileId,
    setPasscodeInput,
    setDecryptError,
  ]);

  const currentFolder = folders.find((f) => f.id === currentFolderId) ?? folders[0];

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = files.filter((f) => {
      if (f.kind === 'folder') return false;
      if (q) {
        return (
          f.name.toLowerCase().includes(q) ||
          f.summary.toLowerCase().includes(q)
        );
      }
      return f.parentId === currentFolderId;
    });

    return [...list].sort((a, b) =>
      sortBy === 'name'
        ? a.name.localeCompare(b.name)
        : b.modified.localeCompare(a.modified)
    );
  }, [files, currentFolderId, searchQuery, sortBy]);

  const selectedFile = files.find((f) => f.id === selectedFileId) ?? null;

  const isFileDecrypted = selectedFile
    ? decryptedFileIds.includes(selectedFile.id)
    : false;
  const isVaultManifestBlocked = Boolean(
    selectedFile?.requiresVaultUnlock && !vaultUnlocked
  );

  const handleSelectFile = (file: MansionFile) => {
    setSelectedFileId(file.id);
    setPasscodeInput('');
    setDecryptError('');
    if (!file.requiresVaultUnlock || vaultUnlocked) {
      onPushRecent(file.name, 'file-explorer', file.id);
    }
  };

  const handleDecryptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    const ok = onDecryptFile(selectedFile.id, passcodeInput);
    if (!ok) {
      setDecryptError('Passkey rejected. Check your Archive and Diary clues.');
    } else {
      setDecryptError('');
      setPasscodeInput('');
    }
  };

  const renderFileIcon = (file: MansionFile) => {
    if (file.kind === 'image') {
      return <FileImage className="w-4 h-4 text-amber-300 shrink-0" />;
    }
    if (file.kind === 'encrypted') {
      const unlocked = decryptedFileIds.includes(file.id);
      return unlocked ? (
        <Unlock className="w-4 h-4 text-emerald-400 shrink-0" />
      ) : (
        <FileKey2 className="w-4 h-4 text-amber-400 shrink-0" />
      );
    }
    if (file.requiresVaultUnlock && !vaultUnlocked) {
      return <Lock className="w-4 h-4 text-amber-400 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-zinc-300 shrink-0" />;
  };

  return (
    <div className="h-full flex flex-col bg-zinc-950 text-zinc-100">
      <div className="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900/60 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 text-xs text-zinc-400 min-w-0">
          <span className="text-zinc-500">MansionOS</span>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
          <span className="font-medium text-amber-200 truncate">
            {searchQuery.trim() ? 'Search Results' : currentFolder?.name}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files..."
              className="w-40 sm:w-48 pl-8 pr-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/60"
            />
          </label>

          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'name' ? 'modified' : 'name'))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-xs text-zinc-300 whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-400/80" />
            <span>Sort: {sortBy === 'name' ? 'Name' : 'Date'}</span>
          </button>

          <div className="flex items-center rounded-md border border-zinc-800 bg-zinc-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`p-1 rounded ${
                viewMode === 'list'
                  ? 'bg-zinc-800 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-1 rounded ${
                viewMode === 'grid'
                  ? 'bg-zinc-800 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <aside className="md:w-52 shrink-0 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-900/35 p-2 flex md:flex-col gap-1 overflow-x-auto">
          {folders.map((folder) => {
            const active = folder.id === currentFolderId && !searchQuery.trim();
            const isVault = folder.id === 'dir-vault';
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentFolderId(folder.id);
                }}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium text-left transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-amber-950/60 text-amber-200 border border-amber-500/40'
                    : 'text-zinc-300 hover:bg-zinc-900 border border-transparent'
                }`}
              >
                {isVault && !vaultUnlocked ? (
                  <FolderLock className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Folder className="w-4 h-4 text-amber-400/90 shrink-0" />
                )}
                <span className="truncate">{folder.name}</span>
              </button>
            );
          })}
        </aside>

        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 border-b lg:border-b-0 lg:border-r border-zinc-800">
          {visibleFiles.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-zinc-500">
              <p className="text-sm font-medium text-zinc-300">No files found</p>
              <p className="text-xs mt-1">
                Try clearing your search query or choosing another directory.
              </p>
            </div>
          ) : viewMode === 'list' ? (
            <div className="divide-y divide-zinc-800/70">
              {visibleFiles.map((file) => {
                const selected = file.id === selectedFileId;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => handleSelectFile(file)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-left transition-colors ${
                      selected
                        ? 'bg-amber-950/45 border border-amber-500/35'
                        : 'hover:bg-zinc-900/80 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {renderFileIcon(file)}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">
                          {file.name}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {file.summary}
                        </div>
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center gap-3 text-[11px] text-zinc-500 tabular-nums whitespace-nowrap shrink-0">
                      <span>{file.size}</span>
                      <span aria-hidden="true">·</span>
                      <span>{file.modified}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {visibleFiles.map((file) => {
                const selected = file.id === selectedFileId;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => handleSelectFile(file)}
                    className={`flex flex-col items-start gap-2 p-3 rounded-lg text-left transition-colors border ${
                      selected
                        ? 'bg-amber-950/45 border-amber-500/45'
                        : 'bg-zinc-900/50 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      {renderFileIcon(file)}
                      <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                        {file.size}
                      </span>
                    </div>
                    <div className="w-full">
                      <div className="text-xs font-medium text-zinc-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">
                        {file.summary}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:w-[360px] xl:w-[400px] shrink-0 min-h-[220px] lg:min-h-0 overflow-y-auto bg-zinc-900/25 p-4">
          {!selectedFile ? (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500">
              Select a file to inspect its contents.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  {renderFileIcon(selectedFile)}
                  <h3 className="text-sm font-semibold text-zinc-100 truncate">
                    {selectedFile.name}
                  </h3>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                  <span>{selectedFile.size}</span>
                  <span aria-hidden="true">·</span>
                  <span>Modified {selectedFile.modified}</span>
                </div>
              </div>

              {isVaultManifestBlocked ? (
                <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Subterranean Vault Door Sealed</span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    This manifest cannot be accessed until the Subterranean Vault override seal is released in Security Center.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenApp('security-center')}
                    className="px-3.5 py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold transition-colors"
                  >
                    Open Security Center
                  </button>
                </div>
              ) : selectedFile.kind === 'encrypted' && !isFileDecrypted ? (
                <div className="rounded-lg border border-amber-500/35 bg-zinc-900/80 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Encrypted Estate Document</span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {selectedFile.encryptionHint}
                  </p>
                  <form onSubmit={handleDecryptSubmit} className="space-y-2.5">
                    <input
                      type="text"
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="Enter passkey..."
                      className="w-full px-3 py-2 rounded-md bg-zinc-950 border border-zinc-700 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                    />
                    {decryptError && (
                      <p className="text-xs text-red-400">{decryptError}</p>
                    )}
                    <button
                      type="submit"
                      className="w-full px-3.5 py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-semibold transition-colors"
                    >
                      Decrypt Document
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedFile.imageUrl && (
                    <div className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
                      {imgFailed[selectedFile.id] ? (
                        <div className="aspect-[4/3] flex flex-col items-center justify-center p-4 text-center bg-zinc-900 text-zinc-400">
                          <FileImage className="w-8 h-8 text-amber-400/70 mb-2" />
                          <span className="text-xs font-medium text-zinc-200">
                            {selectedFile.name}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={selectedFile.imageUrl}
                          alt={selectedFile.summary}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setImgFailed((prev) => ({
                              ...prev,
                              [selectedFile.id]: true,
                            }))
                          }
                          className="w-full aspect-[4/3] object-cover"
                        />
                      )}
                    </div>
                  )}

                  <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-zinc-200 bg-zinc-950/90 border border-zinc-800 rounded-lg p-3.5">
                    {selectedFile.kind === 'encrypted'
                      ? selectedFile.decryptedContent
                      : selectedFile.content}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
