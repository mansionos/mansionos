import {
  Archive,
  BookMarked,
  BookOpen,
  FileLock2,
  FolderOpen,
  Frame,
  KeyRound,
  Landmark,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Unlock,
} from 'lucide-react';
import type { AnyMansionAppId } from '../../types/mansion';

interface AppIconProps {
  appId: AnyMansionAppId;
  className?: string;
}

export function AppIcon({ appId, className = 'w-5 h-5' }: AppIconProps) {
  switch (appId) {
    case 'file-explorer':
      return <FolderOpen className={`${className} text-amber-300`} />;
    case 'mansion-mail':
      return <Mail className={`${className} text-amber-200`} />;
    case 'security-center':
      return <ShieldAlert className={`${className} text-amber-400`} />;
    case 'records-archive':
      return <Archive className={`${className} text-amber-300`} />;
    case 'collectors-diary':
      return <BookOpen className={`${className} text-amber-200`} />;
    case 'system-logs':
      return <Terminal className={`${className} text-amber-400/90`} />;
    case 'portrait-registry':
      return <Frame className={`${className} text-amber-200`} />;
    case 'security-override':
      return <ShieldCheck className={`${className} text-emerald-300`} />;
    case 'personal-accounts':
      return <Landmark className={`${className} text-amber-300`} />;
    case 'hidden-files':
      return <FileLock2 className={`${className} text-amber-400`} />;
    case 'library-catalogue':
      return <BookMarked className={`${className} text-amber-200`} />;
    case 'security-archive':
      return <KeyRound className={`${className} text-amber-300`} />;
    case 'research-terminal':
      return <Terminal className={`${className} text-emerald-400`} />;
    case 'escape-protocol':
      return <Unlock className={`${className} text-amber-300`} />;
  }
}
