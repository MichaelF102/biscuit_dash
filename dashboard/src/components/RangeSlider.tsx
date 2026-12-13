import { useEffect, useId, useState } from "react";

type Props = {
  label: string;
  unit: string;
  bounds: [number, number];
  step: number;
  value: { min: number | null; max: number | null } | undefined;
  onChange: (v: { min: number | null; max: number | null } | undefined) => void;
};

/** Two-thumb slider plus number boxes. Leaving a thumb at its end means "no limit". */
export function RangeSlider({ label, unit, bounds, step, value, onChange }: Props) {
  const id = useId();
  const [lo, hi] = bounds;
  const [draft, setDraft] = useState<[number, number]>([value?.min ?? lo, value?.max ?? hi]);

  useEffect(() => setDraft([value?.min ?? lo, value?.max ?? hi]), [value?.min, value?.max, lo, hi]);

  const commit = (a: number, b: number) => {
    const min = a <= lo ? null : a;
    const max = b >= hi ? null : b;
    onChange(min == null && max == null ? undefined : { min, max });
  };
  const span = hi - lo || 1;
  const left = ((draft[0] - lo) / span) * 100;
  const right = ((draft[1] - lo) / span) * 100;
  const active = value && (value.min != null || value.max != null);

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span id={`${id}-l`} className={`text-sm ${active ? "font-semibold text-ink" : "text-muted"}`}>
          {label} <span className="text-xs font-normal text-faint">({unit})</span>
        </span>
        {active && (
          <button type="button" className="text-xs text-accent hover:underline" onClick={() => onChange(undefined)}>
            Reset
          </button>
        )}
      </div>
      <div className="dual-range" role="group" aria-labelledby={`${id}-l`}>
        <div className="track" />
        <div className="fill" style={{ left: `${left}%`, width: `${Math.max(0, right - left)}%` }} />
        <input
          type="range" min={lo} max={hi} step={step} value={draft[0]}
          aria-label={`${label} minimum`}
          onChange={(e) => setDraft([Math.min(Number(e.target.value), draft[1]), draft[1]])}
          onPointerUp={() => commit(draft[0], draft[1])}
          onKeyUp={() => commit(draft[0], draft[1])}
        />
        <input
          type="range" min={lo} max={hi} step={step} value={draft[1]}
          aria-label={`${label} maximum`}
          onChange={(e) => setDraft([draft[0], Math.max(Number(e.target.value), draft[0])])}
          onPointerUp={() => commit(draft[0], draft[1])}
          onKeyUp={() => commit(draft[0], draft[1])}
        />
      </div>
      <div className="flex items-center gap-2 text-sm">
        {[0, 1].map((i) => (
          <input
            key={i}
            type="number"
            inputMode="decimal"
            aria-label={`${label} ${i ? "maximum" : "minimum"}`}
            className="w-full min-w-0 rounded-md border border-line bg-card px-2 py-1 tabular"
            min={lo} max={hi} step={step}
            value={draft[i]}
            onChange={(e) => {
              const v = Number(e.target.value);
              setDraft(i ? [draft[0], v] : [v, draft[1]]);
            }}
            onBlur={() => commit(Math.max(lo, Math.min(draft[0], draft[1])), Math.min(hi, Math.max(draft[0], draft[1])))}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        ))}
      </div>
      {active && <p className="text-xs text-faint">Products with no {label.toLowerCase()} data are hidden.</p>}
    </div>
  );
}
