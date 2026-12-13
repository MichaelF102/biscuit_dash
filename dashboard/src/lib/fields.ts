import type { FlagKey, NutrientKey, Product } from "./types";

export type NumericKey = NutrientKey | "pricePer100g" | "mrp" | "packGrams" | "proteinPerRupee10" | "ingredientCount";

export const NUMERIC: Record<NumericKey, { label: string; short: string; unit: string; decimals: number }> = {
  energy: { label: "Energy", short: "Energy", unit: "kcal", decimals: 0 },
  protein: { label: "Protein", short: "Protein", unit: "g", decimals: 1 },
  carbs: { label: "Carbohydrates", short: "Carbs", unit: "g", decimals: 1 },
  sugars: { label: "Sugar %", short: "Sugar %", unit: "%", decimals: 1 },
  addedSugars: { label: "Added sugar %", short: "Added sugar %", unit: "%", decimals: 1 },
  fat: { label: "Fat", short: "Fat", unit: "g", decimals: 1 },
  satFat: { label: "Saturated fat", short: "Sat. fat", unit: "g", decimals: 1 },
  transFat: { label: "Trans fat", short: "Trans fat", unit: "g", decimals: 2 },
  fibre: { label: "Fibre", short: "Fibre", unit: "g", decimals: 1 },
  sodium: { label: "Sodium", short: "Sodium", unit: "mg", decimals: 0 },
  pricePer100g: { label: "Price per 100 g", short: "₹/100 g", unit: "₹", decimals: 1 },
  mrp: { label: "MRP (retailer-listed)", short: "MRP", unit: "₹", decimals: 0 },
  packGrams: { label: "Pack size", short: "Pack", unit: "g", decimals: 0 },
  proteinPerRupee10: { label: "Protein per ₹10", short: "Protein/₹10", unit: "g", decimals: 1 },
  ingredientCount: { label: "Ingredient count", short: "Ingredients", unit: "", decimals: 0 },
};

/** Nutrients are per 100 g. Sugars are shown as % of the biscuit's weight, which is the same number
 *  (20 g of sugar in 100 g of biscuit = 20%). */
export const PER_100G: NumericKey[] = ["energy", "protein", "carbs", "sugars", "addedSugars", "fat", "satFat", "transFat", "fibre", "sodium"];

export const FLAGS: Record<FlagKey, string> = {
  refinedFlour: "Refined flour",
  wholeGrain: "Whole grain",
  palmOil: "Palm oil",
  butterGhee: "Butter / ghee",
  milkSolids: "Milk solids",
  cocoa: "Cocoa",
  nuts: "Nuts",
  addedColour: "Added colour",
  artificialFlavour: "Artificial flavour",
  emulsifier: "Emulsifier",
  glucoseSyrup: "Glucose / invert syrup",
  egg: "Egg",
};

/** Range filters shown in the sidebar, in order. */
export const RANGE_FILTERS: NumericKey[] = ["energy", "sugars", "addedSugars", "protein", "fat", "sodium", "pricePer100g", "mrp"];
/** Range filters shown in the Sugar section instead of "Nutrition and price". */
export const SUGAR_RANGES: NumericKey[] = ["sugars", "addedSugars"];

export function unitText(key: NumericKey): string {
  const f = NUMERIC[key];
  if (key === "pricePer100g" || key === "mrp") return "₹";
  if (f.unit === "%") return "% by weight";
  return PER_100G.includes(key) ? `${f.unit}/100 g` : f.unit;
}

/** Sugar values are % of the biscuit's weight, shown with grams per 100 g: "20.2% (20.2 g)".
 *  `short` drops the grams where space is tight (chart bar labels, filter chips). */
export function fmt(value: number | null | undefined, key: NumericKey, short = false): string {
  if (value == null) return "No data";
  const f = NUMERIC[key];
  const n = value.toLocaleString("en-IN", { maximumFractionDigits: f.decimals, minimumFractionDigits: 0 });
  if (f.unit === "₹") return `₹${n}`;
  if (f.unit === "%") return short ? `${n}%` : `${n}% (${n} g)`;
  return f.unit ? `${n} ${f.unit}` : n;
}

/** Grams per 100 g, e.g. "20.2 g". */
export function grams(v: number): string {
  return `${v.toLocaleString("en-IN", { maximumFractionDigits: 1 })} g`;
}

export function value(p: Product, key: NumericKey): number | null {
  return p[key] ?? null;
}

/** Coverage fields for the heatmap and "n of N" captions. */
export const COVERAGE: { key: string; label: string; has: (p: Product) => boolean }[] = [
  { key: "image", label: "Image", has: (p) => p.hasImage },
  { key: "energy", label: "Energy", has: (p) => p.energy != null },
  { key: "sugars", label: "Sugar %", has: (p) => p.sugars != null },
  { key: "protein", label: "Protein", has: (p) => p.protein != null },
  { key: "fat", label: "Fat", has: (p) => p.fat != null },
  { key: "sodium", label: "Sodium", has: (p) => p.sodium != null },
  { key: "fibre", label: "Fibre", has: (p) => p.fibre != null },
  { key: "ingredients", label: "Ingredients", has: (p) => p.ingredients != null },
  { key: "sku", label: "Pack size", has: (p) => p.packGrams != null },
  { key: "mrp", label: "MRP", has: (p) => p.mrp != null },
];

export const SUGAR_LABEL = { high: "High (> 22.5%)", medium: "Medium (5–22.5%)", low: "Low (≤ 5%)" } as const;
export const SUGAR_SHORT = { high: "High", medium: "Medium", low: "Low" } as const;
