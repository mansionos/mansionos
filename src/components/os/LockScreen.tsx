import { LockOpen } from 'lucide-react';
import { MANSION_ASSETS } from '../../data/mansionData';

interface LockScreenProps {
  onUnlock: () => void;
  lockMessage?: string;
}

export function LockScreen({ onUnlock, lockMessage }: LockScreenProps) {
  const now = new Date();
  const timeText = now.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const dateText = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 bg-zinc-950 text-zinc-100">
      <img
        src={MANSION_ASSETS.wallpaper}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/75 to-zinc-950/60" />

      <div className="relative z-10 flex flex-col items-center text-center max-w-md space-y-6">
        <div className="space-y-1 tabular-nums">
          <div className="text-5xl sm:text-6xl font-light tracking-tight text-zinc-100">
            {timeText}
          </div>
          <div className="text-sm text-zinc-400">{dateText}</div>
        </div>

        <img
          src={MANSION_ASSETS.crest}
          alt="Blackwood Manor Seal"
          referrerPolicy="no-referrer"
          className="w-24 h-24 rounded-full object-cover border-2 border-amber-400/55 shadow-2xl"
        />

        <div className="space-y-1.5">
          <h1 className="font-serif text-3xl font-semibold tracking-wide text-amber-100">
            Blackwood Manor
          </h1>
          <p className="text-xs text-zinc-400">
            Arthur Blackwood · MansionOS Workstation
          </p>
          {lockMessage && (
            <p className="mt-2 px-4 py-2 rounded-lg bg-zinc-900/90 border border-amber-500/40 text-xs text-amber-200">
              {lockMessage}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onUnlock}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 text-sm font-semibold transition-colors shadow-lg focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <LockOpen className="w-4 h-4" />
          <span>Resume MansionOS Session</span>
        </button>
      </div>
    </div>
  );
}
