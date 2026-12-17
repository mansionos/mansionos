import {
  Bell,
  GraduationCap,
  Laptop,
  Lock,
  Mail,
  QrCode,
  Radio,
  Settings,
  Terminal,
  Users,
  Video,
} from 'lucide-react';

export type MacAppId =
  | 'finder'
  | 'monitor'
  | 'mail'
  | 'calendar'
  | 'settings'
  | 'console'
  | 'pair'
  | 'admins'
  | 'academy';

export type MacWindowId = MacAppId | `device:${string}`;

interface MacAppIconProps {
  appId: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function MacAppIcon({
  appId,
  className = 'w-11 h-11',
  size = 'md',
}: MacAppIconProps) {
  const iconSize =
    size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  if (appId.startsWith('device:')) {
    return (
      <div
        className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#334155] to-[#0f172a]`}
      >
        <Laptop className={`${iconSize} text-sky-300 drop-shadow`} />
      </div>
    );
  }

  switch (appId) {
    case 'finder':
      return (
        <div
          className={`${className} rounded-[22%] overflow-hidden border border-white/25 shadow-lg relative flex items-center justify-center bg-gradient-to-b from-[#38a3ff] to-[#1262d6]`}
        >
          <svg viewBox="0 0 40 40" className="w-full h-full">
            <defs>
              <linearGradient id="finderLeft" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5ec2ff" />
                <stop offset="100%" stopColor="#1b74e4" />
              </linearGradient>
              <linearGradient id="finderRight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f4f8ff" />
                <stop offset="100%" stopColor="#c5d7f2" />
              </linearGradient>
            </defs>
            <rect width="22" height="40" fill="url(#finderLeft)" />
            <path
              d="M21 0 H40 V40 H19 C17 31 17 24 22 20 C17 15 18 7 21 0 Z"
              fill="url(#finderRight)"
            />
            <rect x="11" y="12" width="2.8" height="5.5" rx="1.4" fill="#0b254a" />
            <rect x="26" y="12" width="2.8" height="5.5" rx="1.4" fill="#0b254a" />
            <path
              d="M11 26 C15 31 25 31 29 26"
              fill="none"
              stroke="#0b254a"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );

    case 'monitor':
      return (
        <div
          className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#44e16b] to-[#17a33d]`}
        >
          <Video className={`${iconSize} text-white drop-shadow`} />
        </div>
      );

    case 'admins':
      return (
        <div
          className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#8b5cf6] to-[#5b21b6]`}
        >
          <Users className={`${iconSize} text-white drop-shadow`} />
        </div>
      );

    case 'mail':
      return (
        <div
          className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#48b7ff] to-[#1472e6]`}
        >
          <Mail className={`${iconSize} text-white drop-shadow`} />
        </div>
      );

    case 'calendar': {
      const today = new Date();
      const month = today
        .toLocaleString('en-US', { month: 'short' })
        .toUpperCase();
      const day = today.getDate();
      return (
        <div
          className={`${className} rounded-[22%] overflow-hidden border border-white/25 shadow-lg bg-zinc-100 flex flex-col`}
        >
          <div className="h-[34%] w-full bg-gradient-to-b from-[#ff5247] to-[#d92b21] flex items-center justify-center">
            <span
              className={`font-bold text-white tracking-wider leading-none ${
                size === 'sm' ? 'text-[6px]' : 'text-[8px]'
              }`}
            >
              {month}
            </span>
          </div>
          <div className="flex-1 flex items-center justify-center">
            <span
              className={`font-bold text-zinc-900 tabular-nums leading-none ${
                size === 'sm' ? 'text-[10px]' : size === 'lg' ? 'text-xl' : 'text-base'
              }`}
            >
              {day}
            </span>
          </div>
        </div>
      );
    }

    case 'settings':
      return (
        <div
          className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#8c939e] to-[#464b54]`}
        >
          <Settings className={`${iconSize} text-zinc-100 drop-shadow`} />
        </div>
      );

    case 'console':
      return (
        <div
          className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#2b2d33] to-[#111216]`}
        >
          <Terminal className={`${iconSize} text-emerald-400 drop-shadow`} />
        </div>
      );

    case 'academy':
      return (
        <div
          className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#f97316] to-[#c2410c]`}
        >
          <GraduationCap className={`${iconSize} text-white drop-shadow`} />
        </div>
      );

    case 'pair':
    default:
      return (
        <div
          className={`${className} rounded-[22%] border border-white/25 shadow-lg flex items-center justify-center bg-gradient-to-b from-[#f5b43b] to-[#b87514]`}
        >
          <QrCode className={`${iconSize} text-zinc-950`} />
        </div>
      );
  }
}

export { Bell, Lock, Radio };
