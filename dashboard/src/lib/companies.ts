/**
 * Company colours: Okabe–Ito palette (safe for the common colour-vision deficiencies) plus two
 * Tol colours. Charts also give each company its own marker shape and always show labels, so
 * colour is never the only cue.
 */
const PALETTE = ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "var(--color-wine)", "#999933", "#B8A000", "var(--color-graphite)"];
const SHAPES = ["circle", "square", "triangle", "diamond", "star", "cross", "wye", "circle", "square", "triangle"] as const;
export type Shape = (typeof SHAPES)[number];

const SHORT: Record<string, string> = {
  "Britannia Industries": "Britannia",
  ITC: "ITC Sunfeast",
  "Mrs Bector's": "Mrs Bector's Cremica",
};

let order: string[] = [];

/** Fix the colour order once, from the full company list sorted by size. */
export function setCompanyOrder(companies: string[]) {
  order = companies;
}

export function companyIndex(company: string): number {
  const i = order.indexOf(company);
  return i === -1 ? order.length : i;
}

export function companyColor(company: string): string {
  return PALETTE[companyIndex(company) % PALETTE.length];
}

export function companyShape(company: string): Shape {
  return SHAPES[companyIndex(company) % SHAPES.length];
}

export function companyLabel(company: string): string {
  return SHORT[company] ?? company;
}
