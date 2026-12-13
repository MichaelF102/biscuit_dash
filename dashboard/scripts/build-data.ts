/**
 * Build public/data/products.json (and copy product images) from the products CSV.
 *
 *   npm run build:data                 uses the defaults below
 *   npm run build:data -- path/to.csv  uses another CSV
 *
 * Blank cells stay null ("not found"), never 0. Writes data-report.md with counts and problems.
 */
import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";

const ROOT = path.resolve(import.meta.dirname, "..");
const PROJECT = path.resolve(ROOT, "..");
const CSV_PATH = path.resolve(
  process.argv[2] ?? process.env.DATA_CSV ?? path.join(PROJECT, "Britannia Biscuits Database - Products - with image URLs.csv"),
);
const IMAGES_DIR = path.resolve(process.env.IMAGES_DIR ?? path.join(PROJECT, "biscuit_images"));
const OVERRIDES = path.join(PROJECT, "image_overrides.csv"); // "none" rows = known wrong image
const OUT_JSON = path.join(ROOT, "public", "data", "products.json");
const OUT_IMAGES = path.join(ROOT, "public", "biscuit_images");
const REPORT = path.join(ROOT, "data-report.md");

// CSV header -> field. Several spellings are accepted so a renamed column still maps.
const COL = {
  company: ["Company name", "Company"],
  brand: ["Brand (sub-range)", "Brand"],
  variant: ["Variant"],
  type: ["Type"],
  flavour: ["Flavour"],
  energy: ["Energy (kcal/100g)", "Energy (kcal)"],
  protein: ["Protein (g)"],
  carbs: ["Carbs (g)"],
  sugars: ["Total sugars (g)"],
  addedSugars: ["Added sugars (g)"],
  fat: ["Fat (g)"],
  satFat: ["Saturated fat (g)"],
  transFat: ["Trans fat (g)"],
  fibre: ["Fibre (g)"],
  sodium: ["Sodium (mg)"],
  dataBasis: ["Data basis"],
  ingredients: ["Ingredients"],
  source: ["Source", "Source URL"],
  notes: ["Notes"],
  onCompanySite: ["On company website"],
  sku: ["SKU (pack size)", "SKU"],
  mrp: ["MRP (₹)", "MRP (INR)", "MRP"],
  imageFolder: ["Image folder"],
  imageFile: ["Image file name"],
  imageUrl: ["Image URL"],
} as const;

const FLAGS = {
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
} as const;

const NUTRIENTS = ["energy", "protein", "carbs", "sugars", "addedSugars", "fat", "satFat", "transFat", "fibre", "sodium"] as const;

type Row = Record<string, string>;
const report: string[] = [];
const problems: { id: string; issue: string }[] = [];

function pick(row: Row, key: keyof typeof COL): string {
  for (const name of COL[key]) if (name in row) return (row[name] ?? "").trim();
  return "";
}

function num(text: string, id: string, field: string): number | null {
  if (!text) return null;
  const n = Number(text.replace(/,/g, ""));
  if (!Number.isFinite(n)) {
    problems.push({ id, issue: `${field}: "${text}" is not a number (treated as no data)` });
    return null;
  }
  return n;
}

function yesNo(text: string): boolean | null {
  const t = text.trim().toLowerCase();
  if (t === "yes") return true;
  if (t === "no") return false;
  return null;
}

function slug(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** "10 x 82.7 g (827 g)" -> 827, "20 x 12.5 g" -> 250, "1 kg" -> 1000, "300 g (jar)" -> 300. */
function parsePackGrams(sku: string): number | null {
  if (!sku) return null;
  const s = sku.toLowerCase();
  const unit = (n: string, u: string) => Number(n) * (u === "kg" ? 1000 : 1);
  const total = s.match(/\(\s*([\d.]+)\s*(kg|g)\s*\)/);
  if (total) return unit(total[1], total[2]);
  const multi = s.match(/^\s*(\d+)\s*x\s*([\d.]+)\s*(kg|g)\b/);
  if (multi) return Math.round(Number(multi[1]) * unit(multi[2], multi[3]) * 10) / 10;
  const single = s.match(/^\s*([\d.]+)\s*(kg|g)\b/);
  if (single) return unit(single[1], single[2]);
  return null;
}

/** Count top-level comma-separated ingredients, ignoring commas inside brackets. */
function countIngredients(text: string): number | null {
  if (!text) return null;
  let depth = 0;
  let count = 1;
  for (const ch of text) {
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) count++;
  }
  return count;
}

/** UK FSA front-of-pack thresholds for total sugars per 100 g: low <= 5 g, high > 22.5 g. */
function sugarLevel(sugars: number | null): "low" | "medium" | "high" | null {
  if (sugars == null) return null;
  if (sugars <= 5) return "low";
  if (sugars > 22.5) return "high";
  return "medium";
}

/**
 * Retailer "Type" values (plus flavour and name) -> nine biscuit types. Checked in this order:
 *   Digestive, Marie, Glucose: by type ("Petit beurre" counts as Marie).
 *   Milk: "Milk biscuit", or a plain biscuit whose flavour is milk.
 *   Crackers: any cracker type, except sweet-and-salty ones (Krackjack, "sweet and salty").
 *   Cream, Cookies: by type (jeera cookies stay cookies).
 *   Sweet & Salted: other biscuits with a salty, savoury or sweet-and-salty flavour.
 *   Others: the rest (plain sweet, coconut, sugar-sprinkled, chocolate-topped, gift packs).
 */
const TYPE_GROUPS = ["Cookies", "Cream", "Crackers", "Sweet & Salted", "Digestive", "Marie", "Milk", "Glucose", "Others"] as const;
const SWEET_SALTY = /sweet\s*(and|&)\s*salt|meetha|namkeen/;
const SAVOURY = /salt|namkeen|masala|chatpat|chaat|jeera|zeera|cumin|savoury|potato|herb|daal|peppy|cheese|cheez|kalonji|spicy|piri|pizza|achari/;
const PLAIN_TYPES = /^(biscuit|sweet biscuit|thin biscuit)$/;
function typeGroup(type: string, flavour: string, name: string, brand: string): (typeof TYPE_GROUPS)[number] {
  const t = type.toLowerCase();
  const taste = `${flavour} ${name}`.toLowerCase();
  if (/digestive/.test(t)) return "Digestive";
  if (/marie|petit beurre/.test(t) || /\bpetit\b/.test(name.toLowerCase())) return "Marie";
  if (/glucose/.test(t)) return "Glucose";
  if (/milk biscuit/.test(t) || (PLAIN_TYPES.test(t) && /^milk$/i.test(flavour.trim()))) return "Milk";
  if (/cracker/.test(t)) return SWEET_SALTY.test(taste) || /krackjack/i.test(brand) ? "Sweet & Salted" : "Crackers";
  if (/cream|creme|sandwich|jam|filled biscuit/.test(t)) return "Cream";
  if (/cookie|biscotti|tart/.test(t)) return "Cookies";
  if (SWEET_SALTY.test(taste) || SAVOURY.test(taste)) return "Sweet & Salted";
  return "Others";
}

function round(n: number, places = 2): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

// ---------------------------------------------------------------- read
if (!fs.existsSync(CSV_PATH)) {
  console.error(`CSV not found: ${CSV_PATH}`);
  process.exit(1);
}
const parsed = Papa.parse<Row>(fs.readFileSync(CSV_PATH, "utf8").replace(/^\uFEFF/, ""), {
  header: true,
  skipEmptyLines: "greedy",
  transformHeader: (h) => h.trim(),
});
for (const err of parsed.errors) problems.push({ id: `CSV line ${(err.row ?? 0) + 2}`, issue: `parse error: ${err.message}` });
const headers = parsed.meta.fields ?? [];
const missingCols = Object.entries(COL).filter(([, names]) => !names.some((n) => headers.includes(n))).map(([k]) => k);
const missingFlags = Object.values(FLAGS).filter((n) => !headers.includes(n));

const blocked = new Set<string>();
if (fs.existsSync(OVERRIDES)) {
  const o = Papa.parse<Row>(fs.readFileSync(OVERRIDES, "utf8"), { header: true, skipEmptyLines: true });
  for (const r of o.data) if ((r["Image URL"] ?? "").trim().toLowerCase() === "none") blocked.add((r["Image file name"] ?? "").trim());
}

// ---------------------------------------------------------------- build
// Images are synced, not deleted and re-copied: a running `npm run dev` keeps a list of the files
// in public/ and can miss files that vanish and reappear, then serves the page instead of the image.
fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
const keptImages = new Set<string>();
function syncImage(src: string, dest: string) {
  keptImages.add(dest);
  const a = fs.statSync(src);
  const b = fs.existsSync(dest) ? fs.statSync(dest) : null;
  if (b && b.size === a.size && b.mtimeMs >= a.mtimeMs) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}
function removeStale(dir: string) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      removeStale(full);
      if (!fs.readdirSync(full).length) fs.rmdirSync(full);
    } else if (!keptImages.has(full)) fs.rmSync(full);
  }
}

const ids = new Map<string, number>();
const duplicateIds: string[] = [];
const unparsedSku: string[] = [];
const missingImages: string[] = [];
const blockedImages: string[] = [];
const looseMatches: string[] = [];

/** Find the image file: the exact name, else one whose name differs only in punctuation or
 * extension ("50-50-maskachaska.jpg" for "50-50-maska-chaska.jpg", ".jpeg" for ".jpg"). */
const stem = (f: string) => f.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]/g, "");
const dirCache = new Map<string, string[]>();
function findImage(folder: string, file: string): string | null {
  if (!file) return null;
  if (fs.existsSync(path.join(IMAGES_DIR, folder, file))) return file;
  const dir = path.join(IMAGES_DIR, folder);
  if (!dirCache.has(dir)) dirCache.set(dir, fs.existsSync(dir) ? fs.readdirSync(dir) : []);
  const hit = dirCache.get(dir)!.find((f) => /\.(jpe?g|png|webp)$/i.test(f) && stem(f) === stem(file));
  if (hit) looseMatches.push(`${folder}/${file} → ${hit}`);
  return hit ?? null;
}

const products = parsed.data.map((row) => {
  const company = pick(row, "company");
  const brand = pick(row, "brand");
  const variant = pick(row, "variant");
  const folder = pick(row, "imageFolder") || slug(company);
  let id = `${folder}--${slug(`${brand} ${variant}`)}`;
  if (ids.has(id)) {
    duplicateIds.push(id);
    ids.set(id, ids.get(id)! + 1);
    id = `${id}-${ids.get(id)}`;
  } else ids.set(id, 1);

  const n = Object.fromEntries(NUTRIENTS.map((k) => [k, num(pick(row, k), id, k)])) as Record<(typeof NUTRIENTS)[number], number | null>;
  const flags = Object.fromEntries(Object.entries(FLAGS).map(([k, col]) => [k, yesNo(row[col] ?? "")])) as Record<keyof typeof FLAGS, boolean | null>;
  const mrp = num(pick(row, "mrp"), id, "MRP");
  const sku = pick(row, "sku");
  const packGrams = parsePackGrams(sku);
  if (sku && packGrams == null) unparsedSku.push(`${id}: "${sku}"`);

  // image: copy it if it exists and is not a known wrong match
  const file = pick(row, "imageFile");
  let imagePath: string | null = null;
  const found = findImage(folder, file);
  if (file && blocked.has(file)) {
    if (found) blockedImages.push(`${folder}/${found}`);
  } else if (found) {
    syncImage(path.join(IMAGES_DIR, folder, found), path.join(OUT_IMAGES, folder, found));
    imagePath = `biscuit_images/${folder}/${found}`;
  } else missingImages.push(`${folder}/${file || "(no file name)"}`);
  const imageUrl = pick(row, "imageUrl");

  // sanity checks (reported, values kept)
  const grams = ["protein", "carbs", "sugars", "addedSugars", "fat", "satFat", "transFat", "fibre"] as const;
  for (const g of grams) {
    const v = n[g];
    if (v != null && (v < 0 || v > 100)) problems.push({ id, issue: `${g} = ${v} g per 100 g (outside 0-100)` });
  }
  if (n.energy != null && (n.energy < 250 || n.energy > 650)) problems.push({ id, issue: `energy = ${n.energy} kcal/100 g (unusual for a biscuit)` });
  if (n.sugars != null && n.carbs != null && n.sugars > n.carbs + 0.5) problems.push({ id, issue: `sugars ${n.sugars} g > carbs ${n.carbs} g` });
  if (n.addedSugars != null && n.sugars != null && n.addedSugars > n.sugars + 0.5) problems.push({ id, issue: `added sugars ${n.addedSugars} g > total sugars ${n.sugars} g` });
  if (n.satFat != null && n.fat != null && n.satFat > n.fat + 0.5) problems.push({ id, issue: `saturated fat ${n.satFat} g > fat ${n.fat} g` });
  if (n.protein != null && n.carbs != null && n.fat != null && n.protein + n.carbs + n.fat > 102)
    problems.push({ id, issue: `protein + carbs + fat = ${round(n.protein + n.carbs + n.fat, 1)} g > 100 g` });
  if (n.sodium != null && (n.sodium < 0 || n.sodium > 3000)) problems.push({ id, issue: `sodium = ${n.sodium} mg/100 g (unusual)` });
  if (mrp != null && mrp <= 0) problems.push({ id, issue: `MRP = ${mrp}` });

  const pricePer100g = mrp != null && packGrams ? round((mrp / packGrams) * 100) : null;
  const proteinPerRupee10 = n.protein != null && mrp != null && packGrams ? round(((n.protein / 100) * packGrams) / mrp * 10) : null;
  const ingredients = pick(row, "ingredients");

  return {
    id,
    company,
    companySlug: folder,
    brand,
    variant,
    name: variant.toLowerCase().startsWith(brand.toLowerCase()) ? variant : `${brand} ${variant}`,
    type: pick(row, "type") || null,
    typeGroup: typeGroup(pick(row, "type"), pick(row, "flavour"), variant, brand),
    flavour: pick(row, "flavour") || null,
    ...n,
    dataBasis: pick(row, "dataBasis") || null,
    ingredients: ingredients || null,
    source: pick(row, "source") || null,
    notes: pick(row, "notes") || null,
    onCompanySite: yesNo(pick(row, "onCompanySite")),
    sku: sku || null,
    mrp,
    flags,
    imagePath,
    imageSourceUrl: imagePath ? imageUrl || null : null,
    imageCredit: imagePath ? (imageUrl.includes("openfoodfacts.org") ? "Open Food Facts (CC BY-SA)" : imageUrl ? "Manufacturer website" : "Added manually") : null,
    packGrams,
    pricePer100g,
    proteinPerRupee10,
    ingredientCount: countIngredients(ingredients),
    sugarLevel: sugarLevel(n.sugars),
    hasImage: imagePath != null,
    hasNutrition: n.energy != null,
    hasPrice: mrp != null,
  };
});

removeStale(OUT_IMAGES);
fs.writeFileSync(OUT_JSON, JSON.stringify({ generatedAt: new Date().toISOString(), source: path.basename(CSV_PATH), products }));

// ---------------------------------------------------------------- report
const count = (f: (p: (typeof products)[number]) => boolean) => products.filter(f).length;
const pct = (k: number) => `${Math.round((k / products.length) * 100)}%`;
const companies = [...new Set(products.map((p) => p.company))];

report.push(`# Data report`, ``, `Built ${new Date().toISOString().slice(0, 16).replace("T", " ")} from \`${path.basename(CSV_PATH)}\`.`, ``);
report.push(`## Counts`, ``, `| | Products | Share |`, `|---|---:|---:|`);
report.push(`| Total | ${products.length} | |`);
for (const [label, f] of [
  ["With image", (p: (typeof products)[number]) => p.hasImage],
  ["With energy (nutrition)", (p: (typeof products)[number]) => p.hasNutrition],
  ["With total sugars", (p: (typeof products)[number]) => p.sugars != null],
  ["With ingredients", (p: (typeof products)[number]) => p.ingredients != null],
  ["With MRP", (p: (typeof products)[number]) => p.hasPrice],
  ["With pack size parsed", (p: (typeof products)[number]) => p.packGrams != null],
  ["With price per 100 g", (p: (typeof products)[number]) => p.pricePer100g != null],
] as const)
  report.push(`| ${label} | ${count(f)} | ${pct(count(f))} |`);
report.push(``, `## Biscuit type groups`, ``, `| Group | Products | Types included |`, `|---|---:|---|`);
for (const g of TYPE_GROUPS) {
  const ps = products.filter((p) => p.typeGroup === g);
  report.push(`| ${g} | ${ps.length} | ${[...new Set(ps.map((p) => p.type ?? "(blank)"))].join(", ")} |`);
}
report.push(``, `## By company`, ``, `| Company | Products | Images | Nutrition | Ingredients | MRP |`, `|---|---:|---:|---:|---:|---:|`);
for (const c of companies) {
  const ps = products.filter((p) => p.company === c);
  const k = (f: (p: (typeof products)[number]) => boolean) => ps.filter(f).length;
  report.push(`| ${c} | ${ps.length} | ${k((p) => p.hasImage)} | ${k((p) => p.hasNutrition)} | ${k((p) => p.ingredients != null)} | ${k((p) => p.hasPrice)} |`);
}
const list = (title: string, items: string[], empty = "None.") => {
  report.push(``, `## ${title} (${items.length})`, ``);
  report.push(...(items.length ? items.map((i) => `- ${i}`) : [empty]));
};
list("Columns not found in the CSV", [...missingCols, ...missingFlags]);
list("Duplicate ids (renamed with a suffix)", duplicateIds);
list("Unparseable pack sizes", unparsedSku);
list("Images blocked as wrong matches (image_overrides.csv)", blockedImages);
list("Images matched by a similar file name", looseMatches);
list("Products without an image", missingImages);
list("Suspicious values (kept as they are; check the source)", problems.map((p) => `\`${p.id}\`: ${p.issue}`));
fs.writeFileSync(REPORT, report.join("\n") + "\n");

console.log(`Wrote ${products.length} products to ${path.relative(ROOT, OUT_JSON)} (${count((p) => p.hasImage)} with images).`);
console.log(`Report: ${path.relative(ROOT, REPORT)} — ${problems.length} suspicious values, ${unparsedSku.length} unparsed pack sizes.`);
