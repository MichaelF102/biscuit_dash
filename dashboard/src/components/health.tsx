import { GRADES, GRADE_COLOR, GRADE_TEXT, WARN_KEYS, WARNINGS, type Grade, type Health, type Warnings } from "../lib/health";

/** A Nutri-Score-style letter. `partial` adds an asterisk (fibre or protein missing). */
export function GradeBadge({ health, size = "sm", showNone = false }: { health: Health | null; size?: "xs" | "sm" | "lg"; showNone?: boolean }) {
  if (!health) return showNone ? <span className="text-xs italic text-faint">No grade</span> : null;
  return <GradeLetter grade={health.grade} size={size} partial={health.partial} title={`Health grade ${health.grade} (${health.points} points)${health.partial ? ". Fibre or protein missing, counted as 0" : ""}`} />;
}

export function GradeLetter({ grade, size = "sm", partial = false, title }: { grade: Grade; size?: "xs" | "sm" | "lg"; partial?: boolean; title?: string }) {
  const dims = size === "lg" ? "h-10 w-10 text-xl" : size === "xs" ? "h-5 w-5 text-[11px]" : "h-6 w-6 text-sm";
  return (
    <span
      title={title ?? `Health grade ${grade}`}
      aria-label={`Health grade ${grade}${partial ? " (estimated)" : ""}`}
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-bold leading-none ${dims}`}
      style={{ background: GRADE_COLOR[grade], color: GRADE_TEXT[grade] }}
    >
      {grade}
      {partial && <span aria-hidden className="text-[0.6em] align-super">*</span>}
    </span>
  );
}

/** The A–E scale with one letter picked out, as on a Nutri-Score label. */
export function GradeScale({ health }: { health: Health }) {
  return (
    <span className="inline-flex items-end gap-0.5" aria-label={`Health grade ${health.grade}`}>
      {GRADES.map((g) => (
        <span
          key={g}
          aria-hidden
          className={`inline-flex items-center justify-center rounded font-bold ${g === health.grade ? "h-9 w-8 text-lg shadow ring-2 ring-ink/70" : "h-6 w-6 text-xs opacity-60"}`}
          style={{ background: GRADE_COLOR[g], color: GRADE_TEXT[g] }}
        >
          {g}
        </span>
      ))}
    </span>
  );
}

/** Red "High in …" badges; nothing when no warning applies. */
export function WarnBadges({ warn, compact = false }: { warn: Warnings; compact?: boolean }) {
  const on = WARN_KEYS.filter((k) => warn[k]);
  if (!on.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {on.map((k) => (
        <span
          key={k}
          title={`${WARNINGS[k].label}: ${WARNINGS[k].rule}`}
          className={`inline-flex items-center gap-1 rounded-full bg-wine/10 font-medium text-wine ring-1 ring-wine/30 ${compact ? "px-1.5 py-px text-[10px]" : "px-2 py-0.5 text-xs"}`}
        >
          <svg aria-hidden width={compact ? 9 : 11} height={compact ? 9 : 11} viewBox="0 0 24 24" fill="currentColor">
            <path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z" />
          </svg>
          {compact ? WARNINGS[k].short : WARNINGS[k].label}
        </span>
      ))}
    </span>
  );
}
