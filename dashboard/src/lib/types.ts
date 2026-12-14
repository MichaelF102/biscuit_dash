import type { Health, Warnings } from "./health";

export const NUTRIENT_KEYS = ["energy", "protein", "carbs", "sugars", "addedSugars", "fat", "satFat", "transFat", "fibre", "sodium"] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export const FLAG_KEYS = [
  "refinedFlour", "wholeGrain", "palmOil", "butterGhee", "milkSolids", "cocoa",
  "nuts", "addedColour", "artificialFlavour", "emulsifier", "glucoseSyrup", "egg",
] as const;
export type FlagKey = (typeof FLAG_KEYS)[number];

export const TYPE_GROUPS = ["Cookies", "Cream", "Crackers", "Sweet & Salted", "Digestive", "Marie", "Milk", "Glucose", "Others"] as const;
export type TypeGroup = (typeof TYPE_GROUPS)[number];
export const SUGAR_LEVELS = ["high", "medium", "low"] as const;
export type SugarLevel = (typeof SUGAR_LEVELS)[number];

export type Product = {
  id: string;
  company: string;
  companySlug: string;
  brand: string;
  variant: string;
  name: string;
  type: string | null;
  typeGroup: TypeGroup;
  flavour: string | null;
  dataBasis: string | null;
  ingredients: string | null;
  source: string | null;
  notes: string | null;
  onCompanySite: boolean | null;
  sku: string | null;
  mrp: number | null;
  flags: Record<FlagKey, boolean | null>;
  imagePath: string | null;
  imageSourceUrl: string | null;
  imageCredit: string | null;
  packGrams: number | null;
  pricePer100g: number | null;
  proteinPerRupee10: number | null;
  ingredientCount: number | null;
  sugarLevel: SugarLevel | null;
  hasImage: boolean;
  hasNutrition: boolean;
  hasPrice: boolean;
  /** Worked out in the browser when the data loads (lib/health.ts). */
  health: Health | null;
  warn: Warnings;
} & Record<NutrientKey, number | null>;

export type Dataset = { generatedAt: string; source: string; products: Product[] };
