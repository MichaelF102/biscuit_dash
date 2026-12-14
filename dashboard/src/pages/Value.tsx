import { useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFiltered, useNarrow, useProductDrawer } from "../lib/hooks";
import { FilteredLayout } from "../components/FilteredLayout";
import { Card, CompanyBadge, Coverage, EmptyState, Select } from "../components/ui";
import { GradeBadge } from "../components/health";
import { companyLabel } from "../lib/companies";
import { fmt, NUMERIC, type NumericKey } from "../lib/fields";
import { averageGrade } from "../lib/health";
import { groupBy, mean, median, quantile, values } from "../lib/stats";
import type { Product } from "../lib/types";

const AXIS = { fontSize: 12, fill: "var(--color-muted)" };
const INK = "var(--color-ink)";
const PRICED = "var(--color-accent)";
const NO_MRP = "#E69F00";
const NO_PACK = "var(--color-faint)";

/** Per company: products with a price, with a pack size but no MRP, and with neither. */
function PriceCoverage({ rows }: { rows: Product[] }) {
  const narrow = useNarrow();
  const data = [...groupBy(rows, (p) => p.company).entries()]
    .map(([c, ps]) => {
      const priced = ps.filter((p) => p.pricePer100g != null).length;
      const noMrp = ps.filter((p) => p.mrp == null && p.packGrams != null).length;
      return { label: companyLabel(c), priced, noMrp, none: ps.length - priced - noMrp, n: ps.length };
    })
    .sort((a, b) => b.noMrp - a.noMrp || b.n - a.n);
  const noMrp = rows.filter((p) => p.mrp == null && p.packGrams != null);
  const graded = rows.filter((p) => p.health);
  const gradedPriced = graded.filter((p) => p.pricePer100g != null).length;
  return (
    <Card
      title="Where a missing MRP matters"
      subtitle="Price per 100 g needs both an MRP and a pack size. Orange products already have a pack size: an MRP alone would add them to every value comparison."
    >
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {[["Priced", PRICED], ["Pack size, no MRP", NO_MRP], ["No pack size", NO_PACK]].map(([l, c]) => (
          <li key={l} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: c }} />
            {l}
          </li>
        ))}
      </ul>
      {data.length ? (
        <div style={{ height: data.length * 36 + 40 }}>
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
              <CartesianGrid stroke="var(--color-grid)" horizontal={false} />
              <XAxis type="number" tick={AXIS} allowDecimals={false} />
              <YAxis type="category" dataKey="label" tick={AXIS} width={narrow ? 96 : 150} interval={0} />
              <Tooltip cursor={{ fill: "var(--color-soft)" }} />
              <Bar dataKey="priced" name="Priced" stackId="s" fill={PRICED} isAnimationActive={false}>
                <LabelList dataKey="priced" position="center" fill="#fff" fontSize={11} formatter={(v: number) => (v >= 3 ? v : "")} />
              </Bar>
              <Bar dataKey="noMrp" name="Pack size, no MRP" stackId="s" fill={NO_MRP} isAnimationActive={false}>
                <LabelList dataKey="noMrp" position="center" fill="#1a1a1a" fontSize={11} formatter={(v: number) => (v >= 3 ? v : "")} />
              </Bar>
              <Bar dataKey="none" name="No pack size" stackId="s" fill={NO_PACK} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title="No products match these filters." />
      )}
      <p className="mt-2 text-sm text-muted">
        <strong className="text-ink">{noMrp.length}</strong> products have a pack size but no MRP. Only{" "}
        <strong className="text-ink">{gradedPriced}</strong> of the {graded.length} products with a health grade also have a price, so the value
        comparisons below cover a small, uneven sample.
      </p>
    </Card>
  );
}

const BAND_METRICS: { key: NumericKey | "points"; label: string; unit: string }[] = [
  { key: "sugars", label: "Median sugar", unit: "g/100 g" },
  { key: "protein", label: "Median protein", unit: "g/100 g" },
  { key: "points", label: "Average health points", unit: "lower is better" },
];

/** Priced products split into three equal-sized price bands; nutrition per band. */
function PriceBands({ rows }: { rows: Product[] }) {
  const priced = rows.filter((p) => p.pricePer100g != null).sort((a, b) => a.pricePer100g! - b.pricePer100g!);
  if (priced.length < 6)
    return (
      <Card title="Does paying more buy a better biscuit?">
        <EmptyState title="Too few priced products here to compare price bands." />
      </Card>
    );
  const prices = priced.map((p) => p.pricePer100g!);
  const cut1 = quantile(prices, 1 / 3);
  const cut2 = quantile(prices, 2 / 3);
  const bands = [
    { label: "Budget", ps: priced.filter((p) => p.pricePer100g! <= cut1), range: `≤ ₹${cut1.toFixed(0)}` },
    { label: "Mid", ps: priced.filter((p) => p.pricePer100g! > cut1 && p.pricePer100g! <= cut2), range: `₹${cut1.toFixed(0)}–${cut2.toFixed(0)}` },
    { label: "Premium", ps: priced.filter((p) => p.pricePer100g! > cut2), range: `> ₹${cut2.toFixed(0)}` },
  ];
  return (
    <Card
      title="Does paying more buy a better biscuit?"
      subtitle="Priced products split into three equal groups by price per 100 g. n in brackets: products in the band with that value."
    >
      <div className="grid gap-4 md:grid-cols-3">
        {BAND_METRICS.map((m) => {
          const data = bands.map((b) => {
            if (m.key === "points") {
              const avg = averageGrade(b.ps);
              return { label: `${b.label} ${b.range}`, v: avg ? Math.round(avg.points * 10) / 10 : null, n: avg?.n ?? 0 };
            }
            const xs = values(b.ps, m.key);
            const med = median(xs);
            return { label: `${b.label} ${b.range}`, v: med != null ? Math.round(med * 10) / 10 : null, n: xs.length };
          });
          return (
            <div key={m.key} className="min-w-0">
              <h3 className="mb-1 text-sm font-semibold">
                {m.label} <span className="font-normal text-muted">({m.unit})</span>
              </h3>
              <div style={{ height: 3 * 40 + 20 }}>
                <ResponsiveContainer>
                  <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }}>
                    <XAxis type="number" hide domain={[0, "auto"]} />
                    <YAxis type="category" dataKey="label" tick={{ ...AXIS, fontSize: 11 }} width={112} interval={0} />
                    <Tooltip cursor={{ fill: "var(--color-soft)" }} formatter={(v: number, _n, item) => [`${v} (n = ${(item.payload as { n: number }).n})`, m.label]} />
                    <Bar dataKey="v" fill={m.key === "sugars" ? "var(--color-wine)" : m.key === "protein" ? "#0072B2" : PRICED} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                      <LabelList
                        dataKey="v"
                        content={(props: unknown) => {
                          const { x = 0, y = 0, width = 0, height = 0, index = 0, value } = props as { x?: number; y?: number; width?: number; height?: number; index?: number; value?: number };
                          if (value == null) return null;
                          return (
                            <text x={Number(x) + Number(width) + 6} y={Number(y) + Number(height) / 2} dy={4} fontSize={12} fill={INK}>
                              {value} <tspan fill="var(--color-faint)">({data[index]?.n})</tspan>
                            </text>
                          );
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </div>
      <Coverage n={priced.length} total={rows.length} what="an MRP and a pack size" />
    </Card>
  );
}

const RANKS = [
  { value: "cheap", label: "Cheapest per 100 g" },
  { value: "protein", label: "Most protein per ₹10" },
  { value: "cheapNotHigh", label: "Cheapest not high in sugar" },
  { value: "cheapGood", label: "Cheapest with grade A–C" },
] as const;
type Rank = (typeof RANKS)[number]["value"];

/** Ranked list of priced products. */
function ValueTable({ rows }: { rows: Product[] }) {
  const [rank, setRank] = useState<Rank>("cheap");
  const [limit, setLimit] = useState(15);
  const { open } = useProductDrawer();
  let list = rows.filter((p) => p.pricePer100g != null);
  if (rank === "cheapNotHigh") list = list.filter((p) => p.sugarLevel != null && p.sugarLevel !== "high");
  if (rank === "cheapGood") list = list.filter((p) => p.health && ["A", "B", "C"].includes(p.health.grade));
  if (rank === "protein") list = list.filter((p) => p.proteinPerRupee10 != null).sort((a, b) => b.proteinPerRupee10! - a.proteinPerRupee10!);
  else list.sort((a, b) => a.pricePer100g! - b.pricePer100g!);
  const cols: NumericKey[] = ["pricePer100g", "mrp", "sugars", "protein", "proteinPerRupee10"];
  const typical = median(values(rows, "pricePer100g"));
  return (
    <Card
      title="Best value"
      subtitle={`Click a product for details. Median price here: ${typical != null ? fmt(typical, "pricePer100g") : "no data"} per 100 g. MRP is retailer-listed and varies by city.`}
      actions={<Select label="Rank by" value={rank} onChange={(v) => { setRank(v); setLimit(15); }} options={RANKS.map((r) => ({ value: r.value, label: r.label }))} />}
    >
      {list.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th className="py-1.5 pr-2 font-semibold">#</th>
                <th className="py-1.5 pr-2 font-semibold">Product</th>
                <th className="py-1.5 pr-2 font-semibold">Grade</th>
                {cols.map((k) => <th key={k} className="py-1.5 pl-2 text-right font-semibold">{NUMERIC[k].short}</th>)}
              </tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map((p, i) => (
                <tr key={p.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-accent-soft/50" onClick={() => open(p)}>
                  <td className="py-1.5 pr-2 text-faint tabular">{i + 1}</td>
                  <td className="py-1.5 pr-2">
                    <button type="button" className="text-left font-medium hover:text-accent" onClick={(e) => { e.stopPropagation(); open(p); }}>
                      {p.name}
                    </button>
                    <div className="mt-0.5"><CompanyBadge company={p.company} small /></div>
                  </td>
                  <td className="py-1.5 pr-2"><GradeBadge health={p.health} size="xs" showNone /></td>
                  {cols.map((k) => (
                    <td key={k} className="py-1.5 pl-2 text-right tabular">
                      {p[k] != null ? fmt(p[k], k, true) : <span className="italic text-faint">No data</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No priced products match." />
      )}
      {list.length > limit && (
        <button type="button" className="mt-2 text-sm text-accent hover:underline" onClick={() => setLimit((l) => l + 30)}>
          Show more ({list.length - limit} left)
        </button>
      )}
    </Card>
  );
}

export function Value() {
  const { all, scope, rows, filters, setFilters } = useFiltered();
  const priced = rows.filter((p) => p.pricePer100g != null);
  const avg = mean(values(priced, "pricePer100g"));
  return (
    <FilteredLayout
      all={all} scope={scope} rows={rows} filters={filters} setFilters={setFilters}
      title="Value for money"
      intro={`${priced.length} of ${rows.length} products have a price per 100 g${avg != null ? ` (average ${fmt(avg, "pricePer100g")})` : ""}. Prices follow the filters.`}
    >
      <ValueTable rows={rows} />
      <PriceBands rows={rows} />
      <PriceCoverage rows={rows} />
    </FilteredLayout>
  );
}
