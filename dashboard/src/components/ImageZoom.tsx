import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const MIN = 1;
const MAX = 8;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type View = { s: number; x: number; y: number };
const START: View = { s: 1, x: 0, y: 0 };

/** Full-screen image viewer: wheel / pinch / double-click / buttons to zoom, drag to pan, Esc to close. */
export function ImageZoom({ src, alt, caption, onClose }: { src: string; alt: string; caption?: string; onClose: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>(START);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; view: View; mid: { x: number; y: number } } | null>(null);
  const drag = useRef<{ x: number; y: number; view: View } | null>(null);
  const moved = useRef(false);
  const img = useRef<HTMLImageElement>(null);
  const [active, setActive] = useState(false);

  /** Zoom to scale `s`, keeping the screen point (px, py) (relative to stage centre) fixed. */
  const zoomAt = useCallback((s: number, px = 0, py = 0, from?: View) => {
    setView((cur) => {
      const v = from ?? cur;
      const ns = clamp(s, MIN, MAX);
      if (ns === MIN) return START;
      const k = ns / v.s;
      return { s: ns, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  const rel = (clientX: number, clientY: number) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
  };

  // Keyboard: Esc closes (and stops the drawer underneath from also closing), +/- zoom, 0 resets.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onClose(); }
      else if (e.key === "+" || e.key === "=") setView((v) => ({ ...v, s: clamp(v.s * 1.5, MIN, MAX) }));
      else if (e.key === "-") setView((v) => (v.s / 1.5 <= MIN ? START : { ...v, s: v.s / 1.5 }));
      else if (e.key === "0") setView(START);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      prev?.focus?.();
    };
  }, [onClose]);

  // Wheel zoom needs a non-passive listener so the page does not scroll.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = rel(e.clientX, e.clientY);
      setView((v) => {
        const ns = clamp(v.s * Math.exp(-e.deltaY * 0.0015), MIN, MAX);
        if (ns === MIN) return START;
        const k = ns / v.s;
        return { s: ns, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = false;
    setActive(true);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), view, mid: rel((a.x + b.x) / 2, (a.y + b.y) / 2) };
      drag.current = null;
    } else if (pointers.current.size === 1) {
      drag.current = { x: e.clientX, y: e.clientY, view };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const g = gesture.current;
      zoomAt(g.view.s * (Math.hypot(a.x - b.x, a.y - b.y) / g.dist), g.mid.x, g.mid.y, g.view);
      moved.current = true;
    } else if (drag.current) {
      const dx = e.clientX - drag.current.x;
      const dy = e.clientY - drag.current.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved.current = true;
      if (drag.current.view.s > 1) setView({ ...drag.current.view, x: drag.current.view.x + dx, y: drag.current.view.y + dy });
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
    if (pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      drag.current = { x: p.x, y: p.y, view };
    } else if (pointers.current.size === 0) {
      drag.current = null;
      setActive(false);
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const p = rel(e.clientX, e.clientY);
    if (view.s > 1) setView(START);
    else zoomAt(2.5, p.x, p.y);
  };

  // A plain click outside the picture (not the end of a drag) closes.
  const onBackdropClick = (e: React.MouseEvent) => {
    if (moved.current || !img.current) return;
    const r = img.current.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) onClose();
  };

  const btn = "flex h-9 min-w-9 items-center justify-center rounded-md bg-white/10 px-2 text-lg text-white hover:bg-white/20 disabled:opacity-40";

  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/95" role="dialog" aria-modal="true" aria-label={`Zoomed image: ${alt}`}>
      <div className="flex items-center justify-between gap-3 px-4 py-2 text-white">
        <p className="min-w-0 truncate text-sm text-white/80">{caption ?? alt}</p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" className={btn} aria-label="Zoom out" disabled={view.s <= MIN} onClick={() => zoomAt(view.s / 1.5, 0, 0)}>−</button>
          <span className="w-14 text-center text-sm tabular-nums text-white/80">{Math.round(view.s * 100)}%</span>
          <button type="button" className={btn} aria-label="Zoom in" disabled={view.s >= MAX} onClick={() => zoomAt(view.s * 1.5, 0, 0)}>+</button>
          <button type="button" className={`${btn} text-sm`} disabled={view.s === 1 && view.x === 0 && view.y === 0} onClick={() => setView(START)}>Reset</button>
          <button ref={closeBtn} type="button" className={`${btn} ml-2 text-2xl`} aria-label="Close" onClick={onClose}>×</button>
        </div>
      </div>
      <div
        ref={stage}
        className={`relative flex-1 touch-none select-none overflow-hidden ${view.s > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onClick={onBackdropClick}
      >
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <img
            ref={img}
            src={src}
            alt={alt}
            draggable={false}
            className="max-h-full max-w-full rounded bg-white object-contain shadow-2xl"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, transition: active ? "none" : "transform 120ms ease-out" }}
          />
        </div>
      </div>
      <p className="px-4 pb-2 text-center text-xs text-white/50">Scroll, pinch or double-click to zoom · drag to move · Esc to close</p>
    </div>,
    document.body,
  );
}
