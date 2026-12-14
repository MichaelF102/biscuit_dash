import { useEffect, useMemo, useState, type ReactNode } from "react";
import { activeCount, applyFilters, EMPTY, facet, SUGAR_TAG_KEYS, SUGAR_TAGS, WARN_TAG_KEYS, WARN_TAGS, type Filters } from "../lib/filters";
import { GRADES, ING_PRESETS, termLabel, termRegex, type Grade } from "../lib/health";
import { GradeLetter } from "./health";
import { FLAGS, NUMERIC, RANGE_FILTERS, SUGAR_RANGES, unitText, type NumericKey } from "../lib/fields";
import { companyColor, companyLabel } from "../lib/companies";
import { extent, niceStep } from "../lib/stats";
import { FLAG_KEYS, SUGAR_LEVELS, type FlagKey, type Product } from "../lib/types";
import { SUGAR_LABEL } from "../lib/fields";
import { RangeSlider } from "./RangeSlider";

type Props = {
  all: Product[];
  scope: Product[];
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  hideCompany?: boolean;
};

function Section({ title, count, defaultOpen = false, children }: { title: string; count?: number; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details className="group border-b border-line py-3" open={defaultOpen || (count ?? 0) > 0}>
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink">
        <span>
          {title}
          {count ? <span className="ml-1.5 rounded-full bg-accent px-1.5 text-xs text-on-accent">{count}</span> : null}
        </span>
        <span aria-hidden className="text-faint transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

function MultiSelect({ options, selected, onChange, render, searchable }: {
  options: { value: string; count: number }[];
  selected: string[];
  onChange: (v: string[]) => void;
  render?: (v: string) => ReactNode;
  searchable?: boolean;
}) {
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const shown = options.filter((o) => !q || o.value.toLowerCase().includes(q.toLowerCase()));
  // selected values stay listed even when no product currently matches them
  for (const s of selected) if (!shown.some((o) => o.value === s)) shown.unshift({ value: s, count: 0 });
  const limit = showAll || q ? shown.length : 8;
  return (
    <div className="space-y-1">
      {searchable && options.length > 8 && (
        <input
          type="search"
          placeholder="Find…"
          aria-label="Find in list"
          className="mb-1 w-full rounded-md border border-line bg-card px-2 py-1 text-sm"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
      {shown.slice(0, limit).map((o) => {
        const on = selected.includes(o.value);
        return (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-sm hover:bg-soft lg:py-0.5">
            <input
              type="checkbox"
              className="accent-accent"
              checked={on}
              onChange={() => onChange(on ? selected.filter((s) => s !== o.value) : [...selected, o.value])}
            />
            <span className="min-w-0 flex-1 truncate">{render ? render(o.value) : o.value}</span>
            <span className="text-xs text-faint tabular">{o.count}</span>
          </label>
        );
      })}
      {shown.length > limit && (
        <button type="button" className="text-xs text-accent hover:underline" onClick={() => setShowAll(true)}>
          Show all {shown.length}
        </button>
      )}
      {!shown.length && <p className="text-xs text-faint">Nothing matches.</p>}
    </div>
  );
}

function FlagRow({ flag, state, onChange }: { flag: FlagKey; state: "any" | "with" | "without"; onChange: (s: "any" | "with" | "without") => void }) {
  const name = `flag-${flag}`;
  return (
    <fieldset className="flex items-center justify-between gap-2">
      <legend className="sr-only">{FLAGS[flag]}</legend>
      <span className={`text-sm ${state !== "any" ? "font-semibold" : ""}`} aria-hidden>{FLAGS[flag]}</span>
      <div className="flex shrink-0 overflow-hidden rounded-md border border-line text-xs">
        {(["any", "with", "without"] as const).map((s) => (
          <label key={s} className={`cursor-pointer px-2 py-1 ${state === s ? "bg-accent text-on-accent" : "bg-card text-muted hover:bg-soft"}`}>
            <input type="radio" className="sr-only" name={name} checked={state === s} onChange={() => onChange(s)} />
            {s === "any" ? "Any" : s === "with" ? "With" : "Without"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Tri = "any" | "with" | "without";

function TriRow({ name, label, count, state, onChange, labels = ["Any", "With", "Without"] }: {
  name: string;
  label: ReactNode;
  count?: number;
  state: Tri;
  onChange: (s: Tri) => void;
  labels?: [string, string, string];
}) {
  return (
    <fieldset className="flex items-center justify-between gap-2">
      <legend className="sr-only">{label}</legend>
      <span className={`min-w-0 text-sm ${state !== "any" ? "font-semibold" : ""}`} aria-hidden>
        {label}
        {count != null && <span className="ml-1 text-xs font-normal text-faint tabular">{count}</span>}
      </span>
      <div className="flex shrink-0 overflow-hidden rounded-md border border-line text-xs">
        {(["any", "with", "without"] as const).map((s, i) => (
          <label key={s} className={`cursor-pointer px-2 py-1 ${state === s ? "bg-accent text-on-accent" : "bg-card text-muted hover:bg-soft"}`}>
            <input type="radio" className="sr-only" name={name} checked={state === s} onChange={() => onChange(s)} />
            {labels[i]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Ingredient text search: named presets (INS numbers and spellings) plus any typed word. */
function IngredientSearch({ scope, filters, setFilters }: Pick<Props, "scope" | "filters" | "setFilters">) {
  const [text, setText] = useState("");
  const withIng = scope.filter((p) => p.ingredients);
  const state = (t: string): Tri => (filters.ing.includes(t) ? "with" : filters.noing.includes(t) ? "without" : "any");
  const set = (t: string, s: Tri) =>
    setFilters((f) => ({
      ...f,
      ing: s === "with" ? [...f.ing.filter((x) => x !== t), t] : f.ing.filter((x) => x !== t),
      noing: s === "without" ? [...f.noing.filter((x) => x !== t), t] : f.noing.filter((x) => x !== t),
    }));
  const count = (t: string) => {
    const re = termRegex(t);
    return withIng.filter((p) => re.test(p.ingredients!)).length;
  };
  const custom = [...filters.ing, ...filters.noing].filter((t) => !ING_PRESETS.some((x) => x.key === t));
  const add = (mode: "with" | "without") => {
    const t = text.trim().toLowerCase().replace(/\|/g, " ");
    if (!t) return;
    set(t, mode);
    setText("");
  };
  return (
    <>
      <p className="text-xs text-faint">
        Searches the full ingredient list ({withIng.length} of {scope.length} products have one). INS and E numbers are matched too.
        “Contains” and “Free of” keep only products with a known list.
      </p>
      <div className="flex gap-1">
        <input
          type="search"
          className="min-w-0 flex-1 rounded-md border border-line bg-card px-2 py-1 text-sm"
          placeholder="e.g. ins 471, jaggery"
          aria-label="Ingredient to search for"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add("with")}
        />
        <button type="button" className="rounded-md border border-line px-2 text-xs hover:bg-soft disabled:opacity-40" disabled={!text.trim()} onClick={() => add("with")}>
          Contains
        </button>
        <button type="button" className="rounded-md border border-line px-2 text-xs hover:bg-soft disabled:opacity-40" disabled={!text.trim()} onClick={() => add("without")}>
          Free of
        </button>
      </div>
      {custom.map((t) => (
        <TriRow key={t} name={`ing-${t}`} label={`“${termLabel(t)}”`} count={count(t)} state={state(t)} onChange={(s) => set(t, s)} labels={["Any", "Contains", "Free of"]} />
      ))}
      {ING_PRESETS.map((x) => (
        <TriRow key={x.key} name={`ing-${x.key}`} label={x.label} count={count(x.key)} state={state(x.key)} onChange={(s) => set(x.key, s)} labels={["Any", "Contains", "Free of"]} />
      ))}
    </>
  );
}

export function FilterSidebar({ all, scope, filters, setFilters, hideCompany }: Props) {
  const [q, setQ] = useState(filters.q);
  useEffect(() => setQ(filters.q), [filters.q]);
  useEffect(() => {
    if (q === filters.q) return;
    const t = setTimeout(() => setFilters((f) => ({ ...f, q })), 250);
    return () => clearTimeout(t);
  }, [q, filters.q, setFilters]);

  // facet counts: each list counts products matching every other filter
  const counted = (skip: keyof Filters) => applyFilters(all, filters, skip);
  const facets = useMemo(
    () => ({
      company: facet(counted("company"), (p) => p.company),
      brand: facet(counted("brand"), (p) => p.brand),
      type: facet(counted("type"), (p) => p.type),
      group: facet(counted("group"), (p) => p.typeGroup),
      level: SUGAR_LEVELS.map((l) => ({ value: l, count: counted("level").filter((p) => p.sugarLevel === l).length })),
      flavour: facet(counted("flavour"), (p) => p.flavour),
      basis: facet(counted("basis"), (p) => p.dataBasis),
      sugar: SUGAR_TAG_KEYS.map((t) => ({ value: t, count: counted("sugar").filter(SUGAR_TAGS[t].test).length })),
      grade: GRADES.map((g) => ({ value: g, count: counted("grade").filter((p) => p.health?.grade === g).length })),
      warn: WARN_TAG_KEYS.map((w) => ({ value: w, count: counted("warn").filter(WARN_TAGS[w].test).length })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, filters],
  );
  const bounds = useMemo(
    () => Object.fromEntries(RANGE_FILTERS.map((k) => [k, extent(scope, k)])) as Record<(typeof RANGE_FILTERS)[number], [number, number] | null>,
    [scope],
  );

  const flagState = (k: FlagKey) => (filters.include.includes(k) ? "with" : filters.exclude.includes(k) ? "without" : "any");
  const setFlag = (k: FlagKey, s: "any" | "with" | "without") =>
    setFilters((f) => ({
      ...f,
      include: s === "with" ? [...f.include.filter((x) => x !== k), k] : f.include.filter((x) => x !== k),
      exclude: s === "without" ? [...f.exclude.filter((x) => x !== k), k] : f.exclude.filter((x) => x !== k),
    }));
  const isSet = (k: NumericKey) => {
    const r = filters.ranges[k];
    return !!r && (r.min != null || r.max != null);
  };
  const rangeCount = RANGE_FILTERS.filter((k) => !SUGAR_RANGES.includes(k) && isSet(k)).length;
  const sugarCount = filters.level.length + filters.sugar.length + SUGAR_RANGES.filter(isSet).length;
  const slider = (k: NumericKey) => {
    const b = bounds[k];
    if (!b) return null;
    const lo = Math.floor(b[0]);
    const hi = Math.ceil(b[1]);
    return (
      <RangeSlider
        key={k}
        label={NUMERIC[k].label}
        unit={unitText(k)}
        bounds={[lo, hi]}
        step={niceStep(hi - lo, 100)}
        value={filters.ranges[k] ?? undefined}
        onChange={(v) => setFilters((f) => ({ ...f, ranges: { ...f.ranges, [k]: v } }))}
      />
    );
  };

  const active = activeCount(hideCompany ? { ...filters, company: [] } : filters);

  return (
    <div className="text-ink">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-3">
        <span className="text-sm font-semibold">
          Filters
          {active > 0 && <span className="ml-1.5 rounded-full bg-accent px-1.5 text-xs text-on-accent tabular">{active}</span>}
        </span>
        <button
          type="button"
          disabled={active === 0}
          onClick={() => {
            setQ("");
            setFilters(EMPTY); // a company page keeps its company: useFilters pins it
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-card px-2.5 py-1 text-sm font-medium text-accent hover:border-accent hover:bg-accent-soft disabled:cursor-not-allowed disabled:text-faint disabled:hover:border-line disabled:hover:bg-card"
          title={active ? "Clear every filter" : "No filters are set"}
        >
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 3-6.7" />
            <path d="M3 4v5h5" />
          </svg>
          Reset filters
        </button>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold">Search</span>
        <input
          type="search"
          className="w-full rounded-md border border-line bg-card px-3 py-2 text-sm"
          placeholder="Company, brand, variant, ingredient…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>

      {!hideCompany && (
        <Section title="Company" count={filters.company.length} defaultOpen>
          <MultiSelect
            options={facets.company}
            selected={filters.company}
            onChange={(company) => setFilters((f) => ({ ...f, company }))}
            render={(c) => (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: companyColor(c) }} />
                {companyLabel(c)}
              </span>
            )}
          />
        </Section>
      )}
      <Section title="Biscuit type" count={filters.group.length} defaultOpen>
        <MultiSelect options={facets.group} selected={filters.group} onChange={(group) => setFilters((f) => ({ ...f, group }))} />
      </Section>
      <Section title="Sugar" count={sugarCount}>
        <p className="text-xs text-faint">Sugar as % of biscuit weight (g per 100 g). Products without sugar data are hidden when a level or range is set.</p>
        <p className="text-xs font-medium text-muted">Sugar level</p>
        <MultiSelect options={facets.level} selected={filters.level} onChange={(level) => setFilters((f) => ({ ...f, level }))} render={(l) => SUGAR_LABEL[l as keyof typeof SUGAR_LABEL]} />
        {SUGAR_RANGES.map(slider)}
        <p className="text-xs font-medium text-muted">Show only</p>
        <MultiSelect options={facets.sugar} selected={filters.sugar} onChange={(sugar) => setFilters((f) => ({ ...f, sugar }))} render={(t) => SUGAR_TAGS[t as keyof typeof SUGAR_TAGS].label} />
        <p className="text-xs text-faint">Sweeteners: maltitol, sucralose, stevia and similar, from the ingredient list. Mostly added sugar: at least 90% of the sugar is added.</p>
      </Section>
      <Section title="Health grade and warnings" count={filters.grade.length + filters.warn.length}>
        <p className="text-xs text-faint">Nutri-Score-style grade from energy, sugar, saturated fat, sodium, fibre and protein per 100 g. Products without enough data have no grade.</p>
        <MultiSelect
          options={facets.grade}
          selected={filters.grade}
          onChange={(grade) => setFilters((f) => ({ ...f, grade }))}
          render={(g) => (
            <span className="inline-flex items-center gap-2">
              <GradeLetter grade={g as Grade} size="xs" />
              Grade {g}
            </span>
          )}
        />
        <p className="text-xs font-medium text-muted">Front-of-pack warnings</p>
        <MultiSelect options={facets.warn} selected={filters.warn} onChange={(warn) => setFilters((f) => ({ ...f, warn }))} render={(w) => WARN_TAGS[w as keyof typeof WARN_TAGS].label} />
        <p className="text-xs text-faint">On the energy-share basis of FSSAI’s draft: sugar or saturated fat over 10% of energy, sodium over 1 mg per kcal.</p>
      </Section>
      <Section title="Brand" count={filters.brand.length}>
        <MultiSelect searchable options={facets.brand} selected={filters.brand} onChange={(brand) => setFilters((f) => ({ ...f, brand }))} />
      </Section>
      <Section title="Detailed type" count={filters.type.length}>
        <MultiSelect searchable options={facets.type} selected={filters.type} onChange={(type) => setFilters((f) => ({ ...f, type }))} />
      </Section>
      <Section title="Flavour" count={filters.flavour.length}>
        <MultiSelect searchable options={facets.flavour} selected={filters.flavour} onChange={(flavour) => setFilters((f) => ({ ...f, flavour }))} />
      </Section>

      <Section title="Nutrition and price" count={rangeCount}>
        <p className="text-xs text-faint">Nutrition is per 100 g. MRP is retailer-listed and varies by city.</p>
        {RANGE_FILTERS.filter((k) => !SUGAR_RANGES.includes(k)).map(slider)}
      </Section>

      <Section title="Ingredient search" count={filters.ing.length + filters.noing.length}>
        <IngredientSearch scope={scope} filters={filters} setFilters={setFilters} />
      </Section>

      <Section title="Ingredients" count={filters.include.length + filters.exclude.length}>
        <p className="text-xs text-faint">"With" and "Without" keep only products whose ingredient list is known.</p>
        {FLAG_KEYS.map((k) => (
          <FlagRow key={k} flag={k} state={flagState(k)} onChange={(s) => setFlag(k, s)} />
        ))}
      </Section>

      <Section title="Data basis" count={filters.basis.length}>
        <MultiSelect options={facets.basis} selected={filters.basis} onChange={(basis) => setFilters((f) => ({ ...f, basis }))} />
      </Section>

      <Section title="Show only" count={filters.has.length} defaultOpen>
        {(["image", "noimage", "nutrition", "price"] as const).map((h) => {
          // "with" and "without" an image exclude each other: ticking one unticks the other
          const opposite = h === "image" ? "noimage" : h === "noimage" ? "image" : null;
          const count = h === "image" ? scope.filter((p) => p.hasImage).length : h === "noimage" ? scope.filter((p) => !p.hasImage).length : null;
          return (
            <label key={h} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-accent"
                checked={filters.has.includes(h)}
                onChange={() =>
                  setFilters((f) => ({
                    ...f,
                    has: f.has.includes(h) ? f.has.filter((x) => x !== h) : [...f.has.filter((x) => x !== opposite), h],
                  }))
                }
              />
              <span className="flex-1">
                {{ image: "With an image", noimage: "Without an image", nutrition: "With nutrition data", price: "With a price (MRP)" }[h]}
              </span>
              {count != null && <span className="text-xs text-faint tabular">{count}</span>}
            </label>
          );
        })}
      </Section>
    </div>
  );
}
