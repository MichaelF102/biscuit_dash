import { activeCount, EMPTY, SUGAR_TAGS, type Filters, type SugarTag } from "../lib/filters";
import { FLAGS, NUMERIC, SUGAR_SHORT, fmt, type NumericKey } from "../lib/fields";
import { companyLabel } from "../lib/companies";
import { termLabel } from "../lib/health";
import { WARN_TAGS } from "../lib/filters";

type Chip = { key: string; label: string; remove: (f: Filters) => Filters };

function chips(f: Filters, hideCompany?: boolean): Chip[] {
  const out: Chip[] = [];
  if (f.q.trim()) out.push({ key: "q", label: `“${f.q.trim()}”`, remove: (x) => ({ ...x, q: "" }) });
  const lists = [
    ["company", "", companyLabel],
    ["brand", "Brand: ", (v: string) => v],
    ["group", "", (v: string) => v],
    ["level", "Sugar: ", (v: string) => SUGAR_SHORT[v as keyof typeof SUGAR_SHORT] ?? v],
    ["sugar", "", (v: string) => SUGAR_TAGS[v as SugarTag]?.label ?? v],
    ["type", "Type: ", (v: string) => v],
    ["flavour", "Flavour: ", (v: string) => v],
    ["basis", "Basis: ", (v: string) => v],
    ["grade", "Grade ", (v: string) => v],
    ["warn", "", (v: string) => WARN_TAGS[v as keyof typeof WARN_TAGS]?.label ?? v],
    ["ing", "Contains: ", termLabel],
    ["noing", "Free of: ", termLabel],
  ] as const;
  for (const [k, prefix, label] of lists) {
    if (k === "company" && hideCompany) continue;
    for (const v of f[k]) out.push({ key: `${k}:${v}`, label: `${prefix}${label(v)}`, remove: (x) => ({ ...x, [k]: x[k].filter((y) => y !== v) }) });
  }
  for (const [k, r] of Object.entries(f.ranges) as [NumericKey, Filters["ranges"][NumericKey]][]) {
    if (!r || (r.min == null && r.max == null)) continue;
    const text = r.min != null && r.max != null ? `${fmt(r.min, k, true)} – ${fmt(r.max, k, true)}` : r.min != null ? `≥ ${fmt(r.min, k, true)}` : `≤ ${fmt(r.max, k, true)}`;
    out.push({ key: `r:${k}`, label: `${NUMERIC[k].short} ${text}`, remove: (x) => ({ ...x, ranges: { ...x.ranges, [k]: undefined } }) });
  }
  for (const k of f.include) out.push({ key: `i:${k}`, label: `With ${FLAGS[k].toLowerCase()}`, remove: (x) => ({ ...x, include: x.include.filter((y) => y !== k) }) });
  for (const k of f.exclude) out.push({ key: `e:${k}`, label: `Without ${FLAGS[k].toLowerCase()}`, remove: (x) => ({ ...x, exclude: x.exclude.filter((y) => y !== k) }) });
  const hasLabel = { image: "Has image", noimage: "No image", nutrition: "Has nutrition", price: "Has price" };
  for (const h of f.has) out.push({ key: `h:${h}`, label: hasLabel[h], remove: (x) => ({ ...x, has: x.has.filter((y) => y !== h) }) });
  return out;
}

export function ActiveChips({ filters, setFilters, hideCompany }: {
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  hideCompany?: boolean;
}) {
  const list = chips(filters, hideCompany);
  if (!list.length || activeCount(filters) === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
      {list.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={() => setFilters(c.remove)}
          className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-sm text-ink hover:border-accent"
          aria-label={`Remove filter ${c.label}`}
        >
          {c.label}
          <span aria-hidden className="text-accent">×</span>
        </button>
      ))}
      <button
        type="button"
        className="ml-1 text-sm font-medium text-accent hover:underline"
        onClick={() => setFilters((f) => ({ ...EMPTY, company: hideCompany ? f.company : [] }))}
      >
        Clear all
      </button>
    </div>
  );
}
