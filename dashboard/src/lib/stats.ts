import type { Product } from "./types";
import type { NumericKey } from "./fields";

export function values(products: Product[], key: NumericKey): number[] {
  const out: number[] = [];
  for (const p of products) {
    const v = p[key];
    if (v != null) out.push(v);
  }
  return out;
}

export function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function extent(products: Product[], key: NumericKey): [number, number] | null {
  const xs = values(products, key);
  if (!xs.length) return null;
  return [Math.min(...xs), Math.max(...xs)];
}

/** Round a number to a "nice" step for chart bins and slider steps. */
export function niceStep(span: number, target = 12): number {
  if (span <= 0) return 1;
  const raw = span / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * pow;
}

export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const list = m.get(k);
    if (list) list.push(x);
    else m.set(k, [x]);
  }
  return m;
}
