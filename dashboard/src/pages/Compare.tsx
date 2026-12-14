import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCompare, useData, useProductDrawer } from "../lib/hooks";
import { FLAGS, NUMERIC, fmt, type NumericKey } from "../lib/fields";
import { FLAG_KEYS, type Product } from "../lib/types";
import { Card, CompanyBadge, EmptyState, NoData } from "../components/ui";
import { ProductImage } from "../components/products";

// distinct from company colours: products, not companies, are compared here
const SLOT = ["#0072B2", "#E69F00", "#009E73", "#CC79A7"];
const BAR_KEYS: NumericKey[] = ["protein", "carbs", "sugars", "addedSugars", "fat", "satFat", "fibre"];
const ROWS: NumericKey[] = ["energy", "protein", "carbs", "sugars", "addedSugars", "fat", "satFat", "transFat", "fibre", "sodium", "mrp", "pricePer100g", "proteinPerRupee10", "ingredientCount"];

export function Compare() {
  const data = useData();
  const compare = useCompare();
  const { open } = useProductDrawer();
  if (data.status !== "ready") return null;
  const items = compare.ids.map((id) => data.byId.get(id)).filter((p): p is Product => p != null);

  if (!items.length)
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="mb-4 text-2xl font-semibold">Compare</h1>
        <EmptyState title="Nothing to compare yet.">
          Tick “Compare” on up to {compare.max} products in the <Link className="text-accent underline" to="/explorer">Explorer</Link>, or use “Add to compare” in a product's details.
        </EmptyState>
      </div>
    );

  const chart = BAR_KEYS.map((k) => ({
    nutrient: NUMERIC[k].short,
    ...Object.fromEntries(items.map((p, i) => [`p${i}`, p[k] ?? undefined])),
  }));
  const short = (p: Product) => (p.name.length > 28 ? `${p.name.slice(0, 27)}…` : p.name);

  return (
    <div className="mx-auto max-w-[1300px] space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Compare</h1>
          <p className="text-sm text-muted">Side by side, per 100 g. Gaps mean the value was not found.</p>
        </div>
        <button type="button" className="text-sm text-accent hover:underline" onClick={compare.clear}>Clear all</button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((p, i) => (
          <div key={p.id} className="overflow-hidden rounded-xl border-2 bg-card" style={{ borderColor: SLOT[i] }}>
            <button type="button" className="block w-full" onClick={() => open(p)} aria-label={`Open ${p.name}`}>
              <ProductImage product={p} zoomable className="border-b border-line" />
            </button>
            <div className="space-y-1 p-3">
              <CompanyBadge company={p.company} small />
              <p className="font-semibold leading-snug">{p.name}</p>
              <button type="button" className="text-xs text-accent hover:underline" onClick={() => compare.remove(p.id)}>Remove</button>
            </div>
          </div>
        ))}
      </div>

      <Card title="Nutrients (g per 100 g)" subtitle="Bars are missing where a value was not found.">
        <div className="h-80">
          <ResponsiveContainer>
            <BarChart data={chart} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="var(--color-grid)" vertical={false} />
              <XAxis dataKey="nutrient" tick={{ fontSize: 12, fill: "var(--color-muted)" }} interval={0} />
              <YAxis tick={{ fontSize: 12, fill: "var(--color-muted)" }} width={36} />
              <Tooltip formatter={(v: number) => `${v} g`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {items.map((p, i) => (
                <Bar key={p.id} dataKey={`p${i}`} name={short(p)} fill={SLOT[i]} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="All values">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-2 text-left font-semibold text-muted">Per 100 g</th>
                {items.map((p, i) => (
                  <th key={p.id} scope="col" className="py-2 text-right font-semibold">
                    <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: SLOT[i] }} />{short(p)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((k) => {
                const vals = items.map((p) => p[k]);
                const present = vals.filter((v): v is number => v != null);
                return (
                  <tr key={k} className="border-b border-line last:border-0">
                    <th scope="row" className="py-1.5 text-left font-normal text-muted">{NUMERIC[k].label}</th>
                    {vals.map((v, i) => (
                      <td key={i} className={`py-1.5 text-right tabular ${present.length > 1 && v != null && (v === Math.max(...present) || v === Math.min(...present)) ? "font-semibold" : ""}`}>
                        {v == null ? <NoData /> : fmt(v, k)}
                      </td>
                    ))}
                  </tr>
                );
              })}
              <tr className="border-b border-line">
                <th scope="row" className="py-1.5 text-left font-normal text-muted">Pack size</th>
                {items.map((p) => <td key={p.id} className="py-1.5 text-right">{p.sku ?? <NoData />}</td>)}
              </tr>
              {FLAG_KEYS.map((k) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <th scope="row" className="py-1.5 text-left font-normal text-muted">{FLAGS[k]}</th>
                  {items.map((p) => (
                    <td key={p.id} className="py-1.5 text-right">{p.flags[k] == null ? <NoData /> : p.flags[k] ? "Yes" : "No"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Bold marks the highest and lowest value in a row.</p>
      </Card>
    </div>
  );
}
