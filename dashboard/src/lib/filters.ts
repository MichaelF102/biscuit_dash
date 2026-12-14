import { FLAG_KEYS, type FlagKey, type Product } from "./types";
import { RANGE_FILTERS, type NumericKey } from "./fields";
import { GRADES, termRegex, WARN_KEYS, WARNINGS, type WarnKey } from "./health";

export type Range = { min: number | null; max: number | null };

const SWEETENER = /maltitol|sucralose|stevi|acesulfame|aspartame|sorbitol|isomalt|xylitol|erythritol|\b(?:INS\s*)?(?:965|955|950|951|420|953|960|967|968)\b/i;

/** Sugar checkboxes. Every ticked one must hold (AND), like the other "show only" options. */
export const SUGAR_TAGS = {
  claim: { label: "Sugar-free claim in name", test: (p: Product) => /sugar[- ]?free|no added sugar|\bzero\b/i.test(p.name) },
  sweetener: { label: "Contains sweeteners", test: (p: Product) => p.ingredients != null && SWEETENER.test(p.ingredients) },
  mostlyAdded: { label: "Mostly added sugar (≥ 90%)", test: (p: Product) => !!p.sugars && p.addedSugars != null && p.addedSugars / p.sugars >= 0.9 },
  data: { label: "With sugar data", test: (p: Product) => p.sugars != null },
} as const;
export type SugarTag = keyof typeof SUGAR_TAGS;
export const SUGAR_TAG_KEYS = Object.keys(SUGAR_TAGS) as SugarTag[];

/** "High in" checkboxes: every ticked one must hold (AND). */
export const WARN_TAGS: Record<WarnKey | "none", { label: string; test: (p: Product) => boolean }> = {
  sugar: { label: WARNINGS.sugar.label, test: (p) => p.warn.sugar === true },
  satFat: { label: WARNINGS.satFat.label, test: (p) => p.warn.satFat === true },
  sodium: { label: WARNINGS.sodium.label, test: (p) => p.warn.sodium === true },
  none: { label: "No warnings (all three checked)", test: (p) => WARN_KEYS.every((k) => p.warn[k] === false) },
};
export const WARN_TAG_KEYS = Object.keys(WARN_TAGS) as (keyof typeof WARN_TAGS)[];

const regexCache = new Map<string, RegExp>();
function termRe(t: string): RegExp {
  let re = regexCache.get(t);
  if (!re) regexCache.set(t, (re = termRegex(t)));
  return re;
}

export type Filters = {
  q: string;
  company: string[];
  brand: string[];
  type: string[];
  group: string[];
  level: string[];
  sugar: string[];
  flavour: string[];
  basis: string[];
  grade: string[];
  warn: string[];
  /** Ingredient terms the list must contain (all), and must not contain (any). */
  ing: string[];
  noing: string[];
  ranges: Partial<Record<NumericKey, Range>>;
  include: FlagKey[];
  exclude: FlagKey[];
  has: ("image" | "noimage" | "nutrition" | "price")[];
};

export const EMPTY: Filters = {
  q: "", company: [], brand: [], type: [], group: [], level: [], sugar: [], flavour: [], basis: [], grade: [], warn: [], ing: [], noing: [], ranges: {}, include: [], exclude: [], has: [],
};

const LIST_KEYS = ["company", "brand", "type", "group", "level", "sugar", "flavour", "basis", "grade", "warn", "ing", "noing"] as const;
const SEP = "|"; // values contain commas ("Butter, cumin"), never a pipe

/** URL query string <-> filters, so a filtered view can be shared as a link. */
export function readFilters(params: URLSearchParams): Filters {
  const list = (k: string) => (params.get(k) ? params.get(k)!.split(SEP).filter(Boolean) : []);
  const ranges: Filters["ranges"] = {};
  for (const key of RANGE_FILTERS) {
    const raw = params.get(key);
    if (!raw) continue;
    const [a, b] = raw.split("~");
    const min = a === "" || a == null ? null : Number(a);
    const max = b === "" || b == null ? null : Number(b);
    if ((min != null && Number.isFinite(min)) || (max != null && Number.isFinite(max))) ranges[key] = { min, max };
  }
  const flags = (k: string) => list(k).filter((f): f is FlagKey => (FLAG_KEYS as readonly string[]).includes(f));
  return {
    q: params.get("q") ?? "",
    company: list("company"),
    brand: list("brand"),
    type: list("type"),
    group: list("group"),
    level: list("level"),
    sugar: list("sugar").filter((t) => (SUGAR_TAG_KEYS as string[]).includes(t)),
    flavour: list("flavour"),
    basis: list("basis"),
    grade: list("grade").filter((g) => (GRADES as readonly string[]).includes(g)),
    warn: list("warn").filter((w) => (WARN_TAG_KEYS as string[]).includes(w)),
    ing: list("ing"),
    noing: list("noing"),
    ranges,
    include: flags("with"),
    exclude: flags("without"),
    has: list("has").filter((h): h is Filters["has"][number] => ["image", "noimage", "nutrition", "price"].includes(h)),
  };
}

/** Write filters into params, keeping unrelated params (open product, view, sort). */
export function writeFilters(params: URLSearchParams, f: Filters): URLSearchParams {
  const next = new URLSearchParams(params);
  const set = (k: string, v: string) => (v ? next.set(k, v) : next.delete(k));
  set("q", f.q.trim());
  for (const k of LIST_KEYS) set(k, f[k].join(SEP));
  for (const key of RANGE_FILTERS) {
    const r = f.ranges[key];
    set(key, r && (r.min != null || r.max != null) ? `${r.min ?? ""}~${r.max ?? ""}` : "");
  }
  set("with", f.include.join(SEP));
  set("without", f.exclude.join(SEP));
  set("has", f.has.join(SEP));
  next.delete("page");
  return next;
}

export function activeCount(f: Filters): number {
  return (
    (f.q.trim() ? 1 : 0) +
    LIST_KEYS.reduce((n, k) => n + f[k].length, 0) +
    Object.values(f.ranges).filter((r) => r && (r.min != null || r.max != null)).length +
    f.include.length + f.exclude.length + f.has.length
  );
}

function searchText(p: Product): string {
  return [p.company, p.brand, p.variant, p.flavour, p.type, p.ingredients].filter(Boolean).join(" ").toLowerCase();
}
const textCache = new WeakMap<Product, string>();

/**
 * A range filter keeps only products that have a value in range: blank means "not found", so a
 * product with no data cannot be shown as matching. The sidebar says so next to each range.
 */
export function applyFilters(products: Product[], f: Filters, skip?: keyof Filters): Product[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return products.filter((p) => {
    if (words.length && skip !== "q") {
      let t = textCache.get(p);
      if (!t) textCache.set(p, (t = searchText(p)));
      if (!words.every((w) => t!.includes(w))) return false;
    }
    if (skip !== "company" && f.company.length && !f.company.includes(p.company)) return false;
    if (skip !== "brand" && f.brand.length && !f.brand.includes(p.brand)) return false;
    if (skip !== "type" && f.type.length && !(p.type && f.type.includes(p.type))) return false;
    if (skip !== "group" && f.group.length && !f.group.includes(p.typeGroup)) return false;
    if (skip !== "level" && f.level.length && !(p.sugarLevel && f.level.includes(p.sugarLevel))) return false;
    if (skip !== "sugar") for (const t of f.sugar) if (!SUGAR_TAGS[t as SugarTag]?.test(p)) return false;
    if (skip !== "flavour" && f.flavour.length && !(p.flavour && f.flavour.includes(p.flavour))) return false;
    if (skip !== "basis" && f.basis.length && !(p.dataBasis && f.basis.includes(p.dataBasis))) return false;
    if (skip !== "grade" && f.grade.length && !(p.health && f.grade.includes(p.health.grade))) return false;
    if (skip !== "warn") for (const w of f.warn) if (!WARN_TAGS[w as keyof typeof WARN_TAGS]?.test(p)) return false;
    if (skip !== "ing" && f.ing.length && !(p.ingredients && f.ing.every((t) => termRe(t).test(p.ingredients!)))) return false;
    if (skip !== "noing" && f.noing.length && !(p.ingredients && !f.noing.some((t) => termRe(t).test(p.ingredients!)))) return false;
    for (const [key, r] of Object.entries(f.ranges) as [NumericKey, Range][]) {
      if (!r || (r.min == null && r.max == null)) continue;
      const v = p[key];
      if (v == null) return false;
      if (r.min != null && v < r.min) return false;
      if (r.max != null && v > r.max) return false;
    }
    for (const k of f.include) if (p.flags[k] !== true) return false;
    for (const k of f.exclude) if (p.flags[k] !== false) return false;
    if (f.has.includes("image") && !p.hasImage) return false;
    if (f.has.includes("noimage") && p.hasImage) return false;
    if (f.has.includes("nutrition") && !p.hasNutrition) return false;
    if (f.has.includes("price") && !p.hasPrice) return false;
    return true;
  });
}

/** Distinct values with counts, for the multi-select lists. */
export function facet(products: Product[], get: (p: Product) => string | null): { value: string; count: number }[] {
  const m = new Map<string, number>();
  for (const p of products) {
    const v = get(p);
    if (v) m.set(v, (m.get(v) ?? 0) + 1);
  }
  return [...m.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}
