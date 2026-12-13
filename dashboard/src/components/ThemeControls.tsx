import { useEffect, useRef, useState } from "react";

type Mode = "light" | "dark" | "system";
type Resolved = "light" | "dark";

export const ACCENTS = [
  { id: "biscuit", label: "Biscuit", swatch: "#9a5b13" },
  { id: "forest", label: "Forest", swatch: "#2f7a4b" },
  { id: "ocean", label: "Ocean", swatch: "#1f66b3" },
  { id: "berry", label: "Berry", swatch: "#8e3b74" },
  { id: "slate", label: "Slate", swatch: "#3f4a5a" },
] as const;
type Accent = (typeof ACCENTS)[number]["id"];

const root = document.documentElement;
const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private mode: the choice still applies for this visit */
  }
};

const initialMode = (): Mode => {
  const t = read("theme");
  return t === "light" || t === "dark" ? t : "system";
};
const initialAccent = (): Accent => {
  const a = read("accent");
  return ACCENTS.some((x) => x.id === a) ? (a as Accent) : "biscuit";
};

const Sun = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const Moon = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);
const Palette = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.8-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" />
    <circle cx="7.5" cy="11" r="1" fill="currentColor" /><circle cx="10" cy="7" r="1" fill="currentColor" />
    <circle cx="14.5" cy="7" r="1" fill="currentColor" /><circle cx="17" cy="11" r="1" fill="currentColor" />
  </svg>
);

const iconBtn = "inline-flex h-9 w-9 items-center justify-center rounded-md border border-line text-muted hover:bg-soft hover:text-ink";

/**
 * Header controls: a quick light/dark switch and a theme menu (mode: light, dark or system; colour theme).
 * Choices are saved in localStorage and applied as data-theme / data-accent on <html>; index.html
 * applies them before first paint.
 */
export function ThemeControls() {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [accent, setAccent] = useState<Accent>(initialAccent);
  const [sys, setSys] = useState<Resolved>(systemDark() ? "dark" : "light");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const resolved: Resolved = mode === "system" ? sys : mode;

  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSys(mq.matches ? "dark" : "light");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    root.dataset.theme = resolved;
    write("theme", mode === "system" ? null : mode);
  }, [resolved, mode]);

  useEffect(() => {
    if (accent === "biscuit") delete root.dataset.accent;
    else root.dataset.accent = accent;
    write("accent", accent === "biscuit" ? null : accent);
  }, [accent]);

  // close the menu on outside click or Esc
  useEffect(() => {
    if (!open) return;
    const click = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const next: Resolved = resolved === "dark" ? "light" : "dark";

  return (
    <div ref={box} className="relative flex items-center gap-1.5">
      <button type="button" className={iconBtn} onClick={() => setMode(next)} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
        {resolved === "dark" ? <Sun /> : <Moon />}
      </button>
      <button type="button" className={iconBtn} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label="Theme" title="Theme">
        <Palette />
      </button>
      {open && (
        <div role="dialog" aria-label="Theme" className="absolute right-0 top-11 z-50 w-64 rounded-xl border border-line bg-card p-3 shadow-xl">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-faint">Mode</p>
          <div role="radiogroup" aria-label="Mode" className="grid grid-cols-3 overflow-hidden rounded-md border border-line text-sm">
            {(["light", "dark", "system"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`px-2 py-1.5 capitalize ${mode === m ? "bg-accent text-on-accent" : "text-muted hover:bg-soft"}`}
              >
                {m}
              </button>
            ))}
          </div>
          <p className="mb-1.5 mt-3 text-xs font-semibold uppercase tracking-wide text-faint">Colour theme</p>
          <div role="radiogroup" aria-label="Colour theme" className="space-y-1">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={accent === a.id}
                onClick={() => setAccent(a.id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm ${accent === a.id ? "bg-accent-soft font-medium text-ink" : "text-muted hover:bg-soft"}`}
              >
                <span aria-hidden className="h-4 w-4 rounded-full ring-1 ring-line" style={{ background: a.swatch }} />
                <span className="flex-1">{a.label}</span>
                {accent === a.id && <span aria-hidden className="text-accent">✓</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
