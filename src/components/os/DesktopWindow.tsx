import { useEffect, useRef, useState } from 'react';
import { Columns2, Copy, Minus, PanelRight, Square, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useMirrorEnvironment } from '../../state/MirrorContext';
import type { AnyMansionAppId, SnapMode } from '../../types/mansion';
import { AppIcon } from './AppIcon';

export interface DesktopWindowModel {
  id: AnyMansionAppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  snapMode: SnapMode;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DesktopWindowProps {
  win: DesktopWindowModel;
  isActive: boolean;
  onFocus: (id: AnyMansionAppId) => void;
  onClose: (id: AnyMansionAppId) => void;
  onMinimize: (id: AnyMansionAppId) => void;
  onSnap: (id: AnyMansionAppId, mode: SnapMode) => void;
  onMove: (id: AnyMansionAppId, x: number, y: number) => void;
  onResize: (id: AnyMansionAppId, width: number, height: number) => void;
  children: ReactNode;
}

export function DesktopWindow({
  win,
  isActive,
  onFocus,
  onClose,
  onMinimize,
  onSnap,
  onMove,
  onResize,
  children,
}: DesktopWindowProps) {
  const { scaleFactor, viewportSize } = useMirrorEnvironment();
  const safeScale = scaleFactor > 0.05 ? scaleFactor : 1;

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

  const [snapPopoverOpen, setSnapPopoverOpen] = useState(false);

  const [windowViewport, setWindowViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1366,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));

  useEffect(() => {
    const handleResize = () => {
      setWindowViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const viewport = viewportSize
    ? { w: viewportSize.width, h: viewportSize.height }
    : windowViewport;

  if (!win.isOpen || win.isMinimized) return null;

  const isCompactViewport = viewport.w < 768;
  const effectiveSnap: SnapMode = isCompactViewport ? 'maximized' : win.snapMode;

  const taskbarHeight = 48;
  const usableH = Math.max(280, viewport.h - taskbarHeight);

  let style: React.CSSProperties;
  if (effectiveSnap === 'maximized') {
    style = {
      left: 0,
      top: 0,
      width: '100%',
      height: `${usableH}px`,
      zIndex: win.zIndex,
    };
  } else if (effectiveSnap === 'left') {
    style = {
      left: 0,
      top: 0,
      width: `${Math.floor(viewport.w / 2)}px`,
      height: `${usableH}px`,
      zIndex: win.zIndex,
    };
  } else if (effectiveSnap === 'right') {
    const halfW = Math.floor(viewport.w / 2);
    style = {
      left: `${halfW}px`,
      top: 0,
      width: `${viewport.w - halfW}px`,
      height: `${usableH}px`,
      zIndex: win.zIndex,
    };
  } else {
    const clampedW = Math.min(win.width, viewport.w - 16);
    const clampedH = Math.min(win.height, usableH - 16);
    const clampedX = Math.max(8, Math.min(win.x, viewport.w - clampedW - 8));
    const clampedY = Math.max(8, Math.min(win.y, usableH - clampedH - 8));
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
    if (effectiveSnap === 'maximized') return;

    const currentTarget = e.currentTarget;
    currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: effectiveSnap === 'none' ? win.x : 16,
      origY: effectiveSnap === 'none' ? win.y : 16,
    };
  };

  const handlePointerMoveTitle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = (e.clientX - dragRef.current.startX) / safeScale;
    const dy = (e.clientY - dragRef.current.startY) / safeScale;
    const nextX = Math.max(0, Math.min(dragRef.current.origX + dx, viewport.w - 200));
    const nextY = Math.max(0, Math.min(dragRef.current.origY + dy, usableH - 40));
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
    const dx = (e.clientX - resizeRef.current.startX) / safeScale;
    const dy = (e.clientY - resizeRef.current.startY) / safeScale;
    const nextW = Math.max(520, Math.min(resizeRef.current.origW + dx, viewport.w - 16));
    const nextH = Math.max(360, Math.min(resizeRef.current.origH + dy, usableH - 16));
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

  return (
    <section
      aria-label={win.title}
      style={style}
      onMouseDown={() => onFocus(win.id)}
      className={`fixed flex flex-col overflow-hidden animate-window-in transition-shadow duration-150 ${
        effectiveSnap !== 'none' ? 'rounded-none' : 'rounded-lg'
      } ${
        isActive
          ? 'bg-zinc-950/96 border border-amber-500/45 shadow-[0_18px_48px_rgba(0,0,0,0.85)]'
          : 'bg-zinc-950/92 border border-zinc-800 shadow-[0_12px_32px_rgba(0,0,0,0.65)]'
      } backdrop-blur-xl`}
    >
      {/* Windows-style Title Bar with full-height right-aligned caption controls */}
      <header
        onPointerDown={handlePointerDownTitle}
        onPointerMove={handlePointerMoveTitle}
        onPointerUp={handlePointerUpTitle}
        onDoubleClick={() => {
          if (!isCompactViewport) {
            onSnap(win.id, effectiveSnap === 'maximized' ? 'none' : 'maximized');
          }
        }}
        className={`relative flex items-center justify-between pl-3.5 h-9 shrink-0 border-b select-none touch-none ${
          isActive
            ? 'bg-zinc-900/98 border-zinc-800 text-zinc-100'
            : 'bg-zinc-900/80 border-zinc-800/70 text-zinc-400'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 pr-2">
          <AppIcon appId={win.id} className="w-4 h-4 shrink-0" />
          <h2 className="text-xs font-medium tracking-wide truncate">
            {win.title}
          </h2>
        </div>

        {/* Classic Windows Caption Buttons (Flush Right, 44x36px) */}
        <div
          className="flex items-stretch h-full shrink-0"
          onMouseLeave={() => setSnapPopoverOpen(false)}
        >
          <button
            type="button"
            onClick={() => onMinimize(win.id)}
            title="Minimize"
            aria-label={`Minimize ${win.title}`}
            className="inline-flex items-center justify-center w-11 h-full text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {!isCompactViewport && (
            <div
              className="relative h-full"
              onMouseEnter={() => setSnapPopoverOpen(true)}
            >
              <button
                type="button"
                onClick={() =>
                  onSnap(
                    win.id,
                    effectiveSnap === 'maximized' ? 'none' : 'maximized'
                  )
                }
                title={effectiveSnap === 'maximized' ? 'Restore Down' : 'Maximize'}
                aria-label={
                  effectiveSnap === 'maximized'
                    ? `Restore ${win.title}`
                    : `Maximize ${win.title}`
                }
                className="inline-flex items-center justify-center w-11 h-full text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                {effectiveSnap === 'maximized' ? (
                  <Copy className="w-3 h-3 rotate-90" />
                ) : (
                  <Square className="w-3 h-3" />
                )}
              </button>

              {/* Windows 11 Snap Layouts Hover Flyout */}
              {snapPopoverOpen && (
                <div className="hidden sm:flex items-center gap-1.5 p-2 rounded-lg bg-zinc-900 border border-zinc-700 shadow-2xl absolute right-0 top-9 z-50">
                  <button
                    type="button"
                    onClick={() => {
                      onSnap(win.id, 'left');
                      setSnapPopoverOpen(false);
                    }}
                    title="Snap Left"
                    className={`flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-medium whitespace-nowrap ${
                      win.snapMode === 'left'
                        ? 'bg-amber-600 text-zinc-950'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>Left</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSnap(win.id, 'right');
                      setSnapPopoverOpen(false);
                    }}
                    title="Snap Right"
                    className={`flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-medium whitespace-nowrap ${
                      win.snapMode === 'right'
                        ? 'bg-amber-600 text-zinc-950'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                    }`}
                  >
                    <PanelRight className="w-3 h-3" />
                    <span>Right</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => onClose(win.id)}
            title="Close"
            aria-label={`Close ${win.title}`}
            className="inline-flex items-center justify-center w-11 h-full text-zinc-300 hover:bg-[#c42b1c] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-hidden bg-zinc-950/96">
        {children}
      </div>

      {/* Bottom-Right Windows Resize Grip */}
      {effectiveSnap === 'none' && !isCompactViewport && (
        <div
          onPointerDown={handlePointerDownResize}
          onPointerMove={handlePointerMoveResize}
          onPointerUp={handlePointerUpResize}
          title="Drag to resize window"
          aria-hidden="true"
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-20 flex items-end justify-end p-0.5 text-zinc-600 hover:text-amber-400"
        >
          <svg viewBox="0 0 10 10" className="w-2.5 h-2.5 fill-current">
            <path d="M9 1v8H1l8-8z" opacity="0.45" />
          </svg>
        </div>
      )}
    </section>
  );
}
