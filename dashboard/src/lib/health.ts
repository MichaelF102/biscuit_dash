/**
 * Health grade (Nutri-Score style) and "high in" warnings, worked out from per-100 g nutrition.
 * Both are computed in the browser when the data loads, so the method lives in one place.
 */
import type { Product } from "./types";

export const GRADES = ["A", "B", "C", "D", "E"] as const;
export type Grade = (typeof GRADES)[number];

export const GRADE_COLOR: Record<Grade, string> = { A: "#038141", B: "#85BB2F", C: "#FECB02", D: "#EE8100", E: "#E63E11" };
export const GRADE_TEXT: Record<Grade, string> = { A: "#fff", B: "#1a1a1a", C: "#1a1a1a", D: "#1a1a1a", E: "#fff" };

/** Points: one for every threshold the value is above. */
const points = (v: number, steps: number[]) => steps.filter((s) => v > s).length;

const ENERGY_KJ = [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350];
const SUGARS = [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45];
const SAT_FAT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SODIUM = [90, 180, 270, 360, 450, 540, 630, 720, 810, 900];
const FIBRE = [0.9, 1.9, 2.8, 3.7, 4.7];
const PROTEIN = [1.6, 3.2, 4.8, 6.4, 8.0];

export type Health = {
  /** Nutri-Score points: lower is healthier. */
  points: number;
  grade: Grade;
  /** Fibre or protein missing: counted as 0, so the grade may be one step too harsh. */
  partial: boolean;
};

export function gradeFor(points: number): Grade {
  return points <= -1 ? "A" : points <= 2 ? "B" : points <= 10 ? "C" : points <= 18 ? "D" : "E";
}

/**
 * Nutri-Score (2017 solid-food model): bad points for energy, sugars, saturated fat and sodium,
 * minus good points for fibre and protein. Fruit, vegetable and nut share is not known, so it
 * scores 0. Needs energy, sugars, saturated fat and sodium; otherwise null.
 */
export function health(p: Pick<Product, "energy" | "sugars" | "satFat" | "sodium" | "fibre" | "protein">): Health | null {
  if (p.energy == null || p.sugars == null || p.satFat == null || p.sodium == null) return null;
  const bad = points(p.energy * 4.184, ENERGY_KJ) + points(p.sugars, SUGARS) + points(p.satFat, SAT_FAT) + points(p.sodium, SODIUM);
  const fibre = p.fibre != null ? points(p.fibre, FIBRE) : 0;
  const protein = p.protein != null ? points(p.protein, PROTEIN) : 0;
  // with 11 or more bad points, protein only counts if fruit/veg scores 5 (never, here)
  const score = bad >= 11 ? bad - fibre : bad - fibre - protein;
  return { points: score, grade: gradeFor(score), partial: p.fibre == null || (bad < 11 && p.protein == null) };
}

/* ------------------------------------------------------------------ warnings */

export const WARN_KEYS = ["sugar", "satFat", "sodium"] as const;
export type WarnKey = (typeof WARN_KEYS)[number];

/**
 * "High in" tests on the energy-share basis of FSSAI's front-of-pack draft (and the WHO/PAHO
 * model it follows). FSSAI has not finalised numbers, so these are indicative.
 * Each returns null when the needed values are missing.
 */
export const WARNINGS: Record<WarnKey, { label: string; short: string; rule: string; test: (p: Product) => boolean | null }> = {
  sugar: {
    label: "High in sugar",
    short: "Sugar",
    rule: "sugar gives more than 10% of the energy",
    test: (p) => (p.sugars == null || !p.energy ? null : (p.sugars * 4) / p.energy > 0.1),
  },
  satFat: {
    label: "High in saturated fat",
    short: "Sat. fat",
    rule: "saturated fat gives more than 10% of the energy",
    test: (p) => (p.satFat == null || !p.energy ? null : (p.satFat * 9) / p.energy > 0.1),
  },
  sodium: {
    label: "High in sodium",
    short: "Sodium",
    rule: "more than 1 mg of sodium per kcal",
    test: (p) => (p.sodium == null || !p.energy ? null : p.sodium / p.energy > 1),
  },
};

export type Warnings = Record<WarnKey, boolean | null>;

export function warnings(p: Product): Warnings {
  return { sugar: WARNINGS.sugar.test(p), satFat: WARNINGS.satFat.test(p), sodium: WARNINGS.sodium.test(p) };
}

/** Average grade of a set of products: the grade of the mean points. */
export function averageGrade(ps: Product[]): { grade: Grade; points: number; n: number } | null {
  const xs = ps.map((p) => p.health?.points).filter((x): x is number => x != null);
  if (!xs.length) return null;
  const pts = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { grade: gradeFor(Math.round(pts)), points: pts, n: xs.length };
}

/* ------------------------------------------------------------------ swaps */

export type Swap = { product: Product; sugar: number | null; satFat: number | null; sodium: number | null; points: number | null };

/**
 * Up to `max` products of the same biscuit type that have at least 1 g less sugar or saturated
 * fat per 100 g and are not worse on the health score. Best score first, then least sugar.
 */
export function swaps(p: Product, all: Product[], max = 3): Swap[] {
  if (p.sugars == null && p.satFat == null) return [];
  const less = (a: number | null, b: number | null) => (a != null && b != null ? a - b : null);
  return all
    .filter((q) => q.id !== p.id && q.typeGroup === p.typeGroup)
    .map((q) => ({ product: q, sugar: less(q.sugars, p.sugars), satFat: less(q.satFat, p.satFat), sodium: less(q.sodium, p.sodium), points: less(q.health?.points ?? null, p.health?.points ?? null) }))
    .filter((s) => (s.sugar != null && s.sugar <= -1) || (s.satFat != null && s.satFat <= -1))
    // never suggest a swap that is worse on a measure we can compare
    .filter((s) => (s.sugar == null || s.sugar <= 0.5) && (s.satFat == null || s.satFat <= 0.5) && (s.points == null || s.points <= 0))
    .sort((a, b) => (a.points ?? 0) - (b.points ?? 0) || (a.sugar ?? 0) - (b.sugar ?? 0))
    .slice(0, max);
}

/* ------------------------------------------------------------------ ingredient search */

/** Named ingredient searches; each matches the common spellings and INS / E numbers. */
export const ING_PRESETS: { key: string; label: string; re: RegExp }[] = [
  { key: "hydrogenated", label: "Hydrogenated fat", re: /hydrogenated|vanaspati|shortening/i },
  { key: "palm", label: "Palm oil", re: /palm/i },
  { key: "tartrazine", label: "Tartrazine (INS 102)", re: /tartrazine|\b(?:INS|E)\s*-?\s*102\b|\(\s*102\s*\)/i },
  { key: "sunset", label: "Sunset yellow (INS 110)", re: /sunset yellow|\b(?:INS|E)\s*-?\s*110\b|\(\s*110\s*\)/i },
  { key: "caramel", label: "Caramel colour (INS 150)", re: /caramel colou?r|\b(?:INS|E)\s*-?\s*150[a-d]?\b|\(\s*150[a-d]?\s*\)/i },
  { key: "maltitol", label: "Maltitol (INS 965)", re: /maltitol|\b(?:INS|E)\s*-?\s*965\b|\(\s*965\s*\)/i },
  { key: "sucralose", label: "Sucralose (INS 955)", re: /sucralose|\b(?:INS|E)\s*-?\s*955\b|\(\s*955\s*\)/i },
  { key: "invert", label: "Invert / glucose syrup", re: /invert (?:sugar )?syrup|glucose syrup|liquid glucose/i },
  { key: "msg", label: "MSG (INS 621)", re: /monosodium glutamate|\b(?:INS|E)\s*-?\s*621\b|\(\s*621\s*\)/i },
  { key: "soy", label: "Soy / lecithin (INS 322)", re: /soy|lecithin|\b(?:INS|E)\s*-?\s*322\b/i },
  { key: "artificial", label: "Artificial flavour", re: /artificial(?:ly)? flavou?r|nature[- ]identical/i },
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A term is a preset key or any text, matched case-insensitively ("ins 102" also finds "INS102"). */
export function termRegex(term: string): RegExp {
  const preset = ING_PRESETS.find((x) => x.key === term);
  if (preset) return preset.re;
  const words = term.trim().split(/\s+/).map(escape);
  return new RegExp(words.join("\\s*[-:]?\\s*"), "i");
}

export function termLabel(term: string): string {
  return ING_PRESETS.find((x) => x.key === term)?.label ?? term;
}
