import type { ReactNode } from "react";
import { TYPE_GROUPS, type Product } from "../lib/types";
import { fmt, type NumericKey, grams } from "../lib/fields";
import { mean, values } from "../lib/stats";
import { useProductDrawer } from "../lib/hooks";

const FEW = 10;

type Insight = { key: string; text: ReactNode; n: number; tone?: "warn" | "good" | "plain" };

function ProductLink({ p }: { p: Product }) {
  const { open } = useProductDrawer();
  return (
    <button type="button" onClick={() => open(p)} className="inline text-left font-semibold text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
      {p.name}
    </button>
  );
}

/** How a type reads in a sentence: "Cream biscuits", "Crackers". */
const NOUN: Record<string, string> = {
  Cookies: "Cookies", Cream: "Cream biscuits", Crackers: "Crackers", "Sweet & Salted": "Sweet & salted biscuits",
  Digestive: "Digestive biscuits", Marie: "Marie biscuits", Milk: "Milk biscuits", Glucose: "Glucose biscuits", Others: "Other biscuits",
};
const noun = (g: string) => NOUN[g] ?? g;

function pct(a: number, b: number) {
  return `${Math.round((a / b) * 100)}%`;
}

/** Average of `key` per biscuit type group, for groups with at least `min` products with data. */
function byGroup(rows: Product[], key: NumericKey, min = 3) {
  return TYPE_GROUPS.map((g) => {
    const xs = values(rows.filter((p) => p.typeGroup === g), key);
    return { group: g, avg: mean(xs), n: xs.length };
  }).filter((d) => d.avg != null && d.n >= min) as { group: string; avg: number; n: number }[];
}

function build(rows: Product[]): Insight[] {
  const out: Insight[] = [];

  const sugar = rows.filter((p) => p.sugarLevel != null);
  if (sugar.length) {
    const high = sugar.filter((p) => p.sugarLevel === "high").length;
    const low = sugar.filter((p) => p.sugarLevel === "low").length;
    out.push({
      key: "sugar",
      tone: high / sugar.length >= 0.5 ? "warn" : "plain",
      n: sugar.length,
      text: (
        <>
          <strong>{pct(high, sugar.length)}</strong> of products are <strong>high in sugar</strong> (over 22.5% sugar by weight):{" "}
          {high} of {sugar.length}. {low === 0 ? "None" : `Only ${low}`} {low === 1 ? "is" : "are"} low in sugar.
        </>
      ),
    });
  }

  const palm = rows.filter((p) => p.flags.palmOil != null);
  if (palm.length) {
    const yes = palm.filter((p) => p.flags.palmOil).length;
    out.push({
      key: "palm",
      tone: yes / palm.length >= 0.5 ? "warn" : "good",
      n: palm.length,
      text: (
        <>
          <strong>Palm oil is in {pct(yes, palm.length)}</strong> of products with a known ingredient list ({yes} of {palm.length}).
        </>
      ),
    });
  }

  const sugarGroups = byGroup(rows, "sugars").sort((a, b) => b.avg - a.avg);
  if (sugarGroups.length >= 2) {
    const top = sugarGroups[0];
    const bottom = sugarGroups[sugarGroups.length - 1];
    out.push({
      key: "type-sugar",
      n: sugarGroups.reduce((s, g) => s + g.n, 0),
      text: (
        <>
          <strong>{noun(top.group)}</strong> have the most sugar: <strong>{fmt(top.avg, "sugars", true)}</strong> of their weight on average ({grams(top.avg)} per 100 g) (n = {top.n}),
          against {fmt(bottom.avg, "sugars")} for {noun(bottom.group).toLowerCase()} (n = {bottom.n}).
        </>
      ),
    });
  }

  const saltGroups = byGroup(rows, "sodium").sort((a, b) => b.avg - a.avg);
  if (saltGroups.length >= 2) {
    const top = saltGroups[0];
    const bottom = saltGroups[saltGroups.length - 1];
    const ratio = top.avg / bottom.avg;
    out.push({
      key: "type-salt",
      n: saltGroups.reduce((s, g) => s + g.n, 0),
      text: (
        <>
          <strong>{noun(top.group)}</strong> are the saltiest: {fmt(top.avg, "sodium")} sodium per 100 g
          {ratio >= 1.3 ? <>, <strong>{ratio.toFixed(1)}×</strong> that of {noun(bottom.group).toLowerCase()} ({fmt(bottom.avg, "sodium")})</> : ""}.
        </>
      ),
    });
  }

  const priced = rows.filter((p) => p.pricePer100g != null).sort((a, b) => a.pricePer100g! - b.pricePer100g!);
  if (priced.length >= 2) {
    const cheap = priced[0];
    const dear = priced[priced.length - 1];
    out.push({
      key: "price",
      n: priced.length,
      text: (
        <>
          <strong>Cheapest per 100 g:</strong> <ProductLink p={cheap} /> at {fmt(cheap.pricePer100g, "pricePer100g")}.{" "}
          <strong>Most expensive:</strong> <ProductLink p={dear} /> at {fmt(dear.pricePer100g, "pricePer100g")}
          {cheap.pricePer100g ? ` (${Math.round(dear.pricePer100g! / cheap.pricePer100g)}× more)` : ""}.
        </>
      ),
    });
  }

  const protein = rows.filter((p) => p.protein != null).sort((a, b) => b.protein! - a.protein!);
  if (protein.length) {
    const avg = mean(values(protein, "protein"))!;
    out.push({
      key: "protein",
      tone: "good",
      n: protein.length,
      text: (
        <>
          <strong>Most protein:</strong> <ProductLink p={protein[0]} /> with {fmt(protein[0].protein, "protein")} per 100 g. The average is{" "}
          {fmt(avg, "protein")}.
        </>
      ),
    });
  }

  const both = rows.filter((p) => p.addedSugars != null && p.sugars);
  if (both.length) {
    const mostlyAdded = both.filter((p) => p.addedSugars! / p.sugars! >= 0.9).length;
    out.push({
      key: "added",
      tone: mostlyAdded / both.length >= 0.5 ? "warn" : "plain",
      n: both.length,
      text: (
        <>
          In <strong>{pct(mostlyAdded, both.length)}</strong> of products ({mostlyAdded} of {both.length}), at least 90% of the sugar is{" "}
          <strong>added sugar</strong> rather than natural.
        </>
      ),
    });
  }

  return out;
}

export function Insights({ rows }: { rows: Product[] }) {
  const items = build(rows);
  if (!items.length) return null;
  const tone = { warn: "border-l-wine", good: "border-l-[#009E73]", plain: "border-l-accent" };
  return (
    <section aria-labelledby="insights-title" className="rounded-xl border border-line bg-card p-4 sm:p-5">
      <h2 id="insights-title" className="text-base font-semibold">Key insights</h2>
      <p className="mb-3 text-sm text-muted">Worked out from the products shown; they change with the filters.</p>
      <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {items.map((i) => (
          <li key={i.key} className={`rounded-lg border border-line border-l-4 bg-paper px-3 py-2.5 text-sm leading-relaxed ${tone[i.tone ?? "plain"]}`}>
            <p>{i.text}</p>
            <p className="mt-1 text-xs text-faint tabular">
              Based on {i.n} product{i.n === 1 ? "" : "s"}
              {i.n < FEW && <span className="ml-1 font-medium text-wine">· few products, treat with care</span>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
