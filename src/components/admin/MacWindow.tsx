import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { MacAppIcon } from './MacAppIcon';

export interface MacWindowState {
  id: string;
  title: string;
  subtitle?: string;
  statusBadge?: 'online' | 'offline' | 'locked';
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface MacWindowProps {
  win: MacWindowState;
  isActive: boolean;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  children: ReactNode;
}

export function MacWindow({
  win,
  isActive,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onMove,
  onResize,
  children,
}: MacWindowProps) {
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: win.x,
    origY: win.y,
  });

  const resizeRef = useRef<{
    resizing: boolean;
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  }>({
    resizing: false,
    startX: 0,
    startY: 0,
    origW: win.width,
    origH: win.height,
  });

  const [lightsHovered, setLightsHovered] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  useEffect(() => {
    const handleResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (!win.isOpen || win.isMinimized) return null;

  const menuBarH = 28;
  const dockSpaceH = 82;
  const isCompact = viewport.w < 768;
  const maximized = isCompact || win.isMaximized;
  const usableH = Math.max(300, viewport.h - menuBarH - dockSpaceH);

  let style: React.CSSProperties;
  if (maximized) {
    style = {
      left: isCompact ? 0 : 10,
      top: isCompact ? menuBarH : menuBarH + 6,
      width: isCompact ? '100%' : `${viewport.w - 20}px`,
      height: isCompact
        ? `${Math.max(320, viewport.h - menuBarH - 68)}px`
        : `${usableH}px`,
      zIndex: win.zIndex,
    };
  } else {
    const clampedW = Math.min(win.width, viewport.w - 20);
    const clampedH = Math.min(win.height, usableH);
    const clampedX = Math.max(10, Math.min(win.x, viewport.w - clampedW - 10));
    const clampedY = Math.max(
      menuBarH + 8,
      Math.min(win.y, viewport.h - dockSpaceH - 44)
    );
    style = {
      left: `${clampedX}px`,
      top: `${clampedY}px`,
      width: `${clampedW}px`,
      height: `${clampedH}px`,
      zIndex: win.zIndex,
    };
  }

  const handlePointerDownTitle = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    if (maximized) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };
  };

  const handlePointerMoveTitle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextX = Math.max(0, Math.min(dragRef.current.origX + dx, viewport.w - 180));
    const nextY = Math.max(
      menuBarH + 4,
      Math.min(dragRef.current.origY + dy, viewport.h - dockSpaceH - 44)
    );
    onMove(win.id, nextX, nextY);
  };

  const handlePointerUpTitle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.dragging) return;
    dragRef.current.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handlePointerDownResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onFocus(win.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      resizing: true,
      startX: e.clientX,
      startY: e.clientY,
      origW: win.width,
      origH: win.height,
    };
  };

  const handlePointerMoveResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current.resizing) return;
    const dx = e.clientX - resizeRef.current.startX;
    const dy = e.clientY - resizeRef.current.startY;
    const nextW = Math.max(460, Math.min(resizeRef.current.origW + dx, viewport.w - 20));
    const nextH = Math.max(320, Math.min(resizeRef.current.origH + dy, usableH));
    onResize(win.id, nextW, nextH);
  };

  const handlePointerUpResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current.resizing) return;
    resizeRef.current.resizing = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const isDeviceWin = win.id.startsWith('device:');

  return (
    <section
      aria-label={win.title}
      style={style}
      onMouseDown={() => onFocus(win.id)}
      className={`fixed flex flex-col overflow-hidden animate-window-in backdrop-blur-2xl transition-shadow duration-150 ${
        isCompact ? 'rounded-none' : 'rounded-2xl'
      } ${
        isActive
          ? isDeviceWin
            ? 'bg-[#1a1b20]/95 ring-1 ring-[#0A84FF]/70 shadow-[0_28px_80px_rgba(0,0,0,0.85)]'
            : 'bg-[#1a1b20]/94 ring-1 ring-white/25 shadow-[0_28px_80px_rgba(0,0,0,0.82)]'
          : 'bg-[#18191e]/86 ring-1 ring-white/10 shadow-[0_18px_50px_rgba(0,0,0,0.6)]'
      }`}
    >
      {/* macOS Title Bar with Traffic Lights */}
      <header
        onPointerDown={handlePointerDownTitle}
        onPointerMove={handlePointerMoveTitle}
        onPointerUp={handlePointerUpTitle}
        onDoubleClick={() => {
          if (!isCompact) onToggleMaximize(win.id);
        }}
        className={`relative h-10 px-3.5 shrink-0 border-b border-white/10 flex items-center justify-between select-none touch-none ${
          isActive
            ? isDeviceWin
              ? 'bg-[#1f2633]/95'
              : 'bg-[#26272e]/90'
            : 'bg-[#1f2026]/80'
        }`}
      >
        {/* Left: Authentic macOS Traffic Lights */}
        <div
          className="flex items-center gap-2 z-10"
          onMouseEnter={() => setLightsHovered(true)}
          onMouseLeave={() => setLightsHovered(false)}
        >
          <button
            type="button"
            onClick={() => onClose(win.id)}
            aria-label={`Close ${win.title}`}
            title="Close"
            className={`w-3 h-3 rounded-full flex items-center justify-center transition-colors ${
              isActive ? 'bg-[#FF5F57]' : 'bg-zinc-600 hover:bg-[#FF5F57]'
            }`}
          >
            {lightsHovered && (
              <span className="text-[9px] font-bold leading-none text-black/80">
                ×
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onMinimize(win.id)}
            aria-label={`Minimize ${win.title}`}
            title="Minimize"
            className={`w-3 h-3 rounded-full flex items-center justify-center transition-colors ${
              isActive ? 'bg-[#FEBC2E]' : 'bg-zinc-600 hover:bg-[#FEBC2E]'
            }`}
          >
            {lightsHovered && (
              <span className="text-[10px] font-bold leading-none text-black/80">
                −
              </span>
            )}
          </button>

          {!isCompact && (
            <button
              type="button"
              onClick={() => onToggleMaximize(win.id)}
              aria-label={win.isMaximized ? `Restore ${win.title}` : `Zoom ${win.title}`}
              title={win.isMaximized ? 'Restore' : 'Zoom'}
              className={`w-3 h-3 rounded-full flex items-center justify-center transition-colors ${
                isActive ? 'bg-[#28C840]' : 'bg-zinc-600 hover:bg-[#28C840]'
              }`}
            >
              {lightsHovered && (
                <span className="text-[9px] font-bold leading-none text-black/80">
                  +
                </span>
              )}
            </button>
          )}
        </div>

        {/* Center: macOS Centered Title */}
        <div className="absolute inset-x-24 flex items-center justify-center gap-2 pointer-events-none">
          <MacAppIcon appId={win.id} size="sm" className="w-4 h-4 shrink-0" />
          <h2 className="text-xs font-semibold text-zinc-100 truncate">
            {win.title}
          </h2>
          {win.statusBadge && (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                win.statusBadge === 'online'
                  ? 'bg-emerald-400'
                  : win.statusBadge === 'locked'
                  ? 'bg-amber-400'
                  : 'bg-zinc-500'
              }`}
            />
          )}
          {win.subtitle && (
            <span className="hidden sm:inline text-[11px] text-zinc-400 truncate">
              · {win.subtitle}
            </span>
          )}
        </div>

        <div className="w-12 flex justify-end">
          {isActive && isDeviceWin && (
            <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-wider text-sky-400">
              Controlling
            </span>
          )}
        </div>
      </header>

      {/* Window Content */}
      <div className="flex-1 min-h-0 overflow-hidden bg-[#15161a]/95">
        {children}
      </div>

      {/* Bottom-right macOS corner resize grip */}
      {!maximized && !isCompact && (
        <div
          onPointerDown={handlePointerDownResize}
          onPointerMove={handlePointerMoveResize}
          onPointerUp={handlePointerUpResize}
          aria-hidden="true"
          title="Drag to resize"
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-20"
        />
      )}
    </section>
  );
}
