/**
 * Every chart is a bar or a pie. Each one follows the active filters, says how many products it
 * covers, and (where it makes sense) filters or opens a product when a bar or slice is clicked.
 */
import { useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { FLAG_KEYS, SUGAR_LEVELS, TYPE_GROUPS, type FlagKey, type Product } from "../../lib/types";
import { COVERAGE, FLAGS, NUMERIC, PER_100G, SUGAR_LABEL, SUGAR_SHORT, fmt, unitText, type NumericKey } from "../../lib/fields";
import { companyColor, companyLabel } from "../../lib/companies";
import { groupBy, mean, median, niceStep, values } from "../../lib/stats";
import { useNarrow, useProductDrawer } from "../../lib/hooks";
import type { Filters } from "../../lib/filters";
import { Card, Coverage, EmptyState, Select } from "../ui";
import { averageGrade, GRADES, GRADE_COLOR, GRADE_TEXT, WARN_KEYS, WARNINGS, type WarnKey } from "../../lib/health";

type SetFilters = (f: Filters | ((f: Filters) => Filters)) => void;
type ChartProps = { rows: Product[]; setFilters?: SetFilters };

const AXIS = { fontSize: 12, fill: "var(--color-muted)" };
const GRID = "var(--color-grid)";
const INK = "var(--color-ink)";
const FAINT = "var(--color-faint)";
const ACCENT = "var(--color-accent)";
// colour-blind-safe and distinct from one another; every slice and bar is also labelled in text
const SUGAR_COLOR = { high: "var(--color-wine)", medium: "#E69F00", low: "#0072B2" } as const;
const FLAG_COLORS = ["var(--color-accent)", "#0072B2", "#009E73", "#CC79A7"];

const strip = (s: string) => s.replace(/ (g|mg|kcal)$/, "");
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function companiesIn(rows: Product[]): string[] {
  return [...groupBy(rows, (p) => p.company).keys()];
}

function Legend({ items }: { items: { label: string; color: string; note?: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: i.color }} />
          <span>{i.label}</span>
          {i.note && <span className="text-faint tabular">{i.note}</span>}
        </li>
      ))}
    </ul>
  );
}

function ClickHint({ text }: { text: string }) {
  return <p className="mt-1 text-xs text-faint">{text}</p>;
}

/** Value labels at the end of horizontal bars: "23.2 (56)". */
function endLabel(data: { n: number }[], format: (v: number) => string) {
  return function EndLabel(props: unknown) {
    const { x = 0, y = 0, width = 0, height = 0, index = 0, value } = props as { x?: number; y?: number; width?: number; height?: number; index?: number; value?: number };
    if (value == null) return null;
    return (
      <text x={Number(x) + Number(width) + 6} y={Number(y) + Number(height) / 2} dy={4} fontSize={12} fill={INK}>
        {format(value)} <tspan fill={FAINT}>({data[index]?.n})</tspan>
      </text>
    );
  };
}

/* ------------------------------------------------------------------ pies */

type Slice = { key: string; label: string; value: number; color: string };

function Donut({ slices, total, center, caption, onSlice }: { slices: Slice[]; total: number; center: string; caption: string; onSlice?: (key: string) => void }) {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,220px)_1fr]">
      <div className="relative mx-auto h-[200px] w-[200px]">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius={58}
              outerRadius={92}
              paddingAngle={1.5}
              stroke="var(--color-card)"
              isAnimationActive={false}
              onClick={(d: { key?: string; payload?: Slice }) => onSlice?.(d?.payload?.key ?? d?.key ?? "")}
              cursor={onSlice ? "pointer" : undefined}
            >
              {slices.map((s) => <Cell key={s.key} fill={s.color} />)}
            </Pie>
            <Tooltip formatter={(v: number, name: string) => [`${v} products (${Math.round((v / total) * 100)}%)`, name]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold leading-none tabular">{center}</span>
          <span className="mt-1 text-xs text-muted">{caption}</span>
        </div>
      </div>
      <ul className="space-y-2">
        {slices.map((s) => {
          const pct = total ? Math.round((s.value / total) * 100) : 0;
          const body = (
            <>
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.color }} />
              <span className="flex-1">{s.label}</span>
              <span className="font-semibold tabular">{pct}%</span>
              <span className="w-10 text-right text-faint tabular">{s.value}</span>
            </>
          );
          return (
            <li key={s.key}>
              {onSlice ? (
                <button type="button" onClick={() => onSlice(s.key)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-soft">
                  {body}
                </button>
              ) : (
                <div className="flex items-center gap-2 px-1 py-0.5 text-sm">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Pie: share of products by sugar level (UK front-of-pack thresholds). */
export function SugarLevelPie({ rows, setFilters }: ChartProps) {
  const known = rows.filter((p) => p.sugarLevel != null);
  const slices = SUGAR_LEVELS.map((l) => ({ key: l, label: SUGAR_LABEL[l], value: known.filter((p) => p.sugarLevel === l).length, color: SUGAR_COLOR[l] })).filter((s) => s.value);
  const high = known.filter((p) => p.sugarLevel === "high").length;
  return (
    <Card title="How sugary are they?" subtitle="Sugar % = grams of sugar in 100 g of biscuit: low ≤ 5%, high > 22.5%.">
      {known.length ? (
        <Donut
          slices={slices}
          total={known.length}
          center={`${Math.round((high / known.length) * 100)}%`}
          caption="high sugar"
          onSlice={setFilters ? (l) => setFilters((f) => ({ ...f, level: toggle(f.level, l) })) : undefined}
        />
      ) : (
        <EmptyState title="No products here have sugar data." />
      )}
      {setFilters && known.length > 0 && <ClickHint text="Click a slice or a row to filter by sugar level." />}
      <Coverage n={known.length} total={rows.length} what="a value for total sugars" />
    </Card>
  );
}

/** Pie: palm oil yes / no, among products with a known ingredient list. */
export function PalmOilPie({ rows, setFilters }: ChartProps) {
  const known = rows.filter((p) => p.flags.palmOil != null);
  const yes = known.filter((p) => p.flags.palmOil).length;
  const slices = [
    { key: "with", label: "Contains palm oil", value: yes, color: ACCENT },
    { key: "without", label: "No palm oil", value: known.length - yes, color: "var(--color-mark-neutral)" },
  ].filter((s) => s.value);
  return (
    <Card title="Palm oil" subtitle="Share of products whose ingredient list includes palm oil.">
      {known.length ? (
        <Donut
          slices={slices}
          total={known.length}
          center={`${Math.round((yes / known.length) * 100)}%`}
          caption="with palm oil"
          onSlice={
            setFilters
              ? (k) =>
                  setFilters((f) => ({
                    ...f,
                    include: k === "with" ? toggle(f.include, "palmOil") as FlagKey[] : f.include.filter((x) => x !== "palmOil"),
                    exclude: k === "without" ? toggle(f.exclude, "palmOil") as FlagKey[] : f.exclude.filter((x) => x !== "palmOil"),
                  }))
              : undefined
          }
        />
      ) : (
        <EmptyState title="No products here have an ingredient list." />
      )}
      {setFilters && known.length > 0 && <ClickHint text="Click a slice or a row to filter." />}
      <Coverage n={known.length} total={rows.length} what="an ingredient list" />
    </Card>
  );
}

/* ------------------------------------------------------------------ bars */

/** 100% stacked bar: sugar level mix per company. */
export function SugarLevelByCompany({ rows, setFilters }: ChartProps) {
  const narrow = useNarrow();
  const known = rows.filter((p) => p.sugarLevel != null);
  const data = companiesIn(known)
    .map((c) => {
      const ps = known.filter((p) => p.company === c);
      const row: Record<string, number | string> = { company: c, label: companyLabel(c), n: ps.length };
      for (const l of SUGAR_LEVELS) row[l] = Math.round((ps.filter((p) => p.sugarLevel === l).length / ps.length) * 1000) / 10;
      row.count_high = ps.filter((p) => p.sugarLevel === "high").length;
      row.count_medium = ps.filter((p) => p.sugarLevel === "medium").length;
      row.count_low = ps.filter((p) => p.sugarLevel === "low").length;
      return row;
    })
    .sort((a, b) => Number(b.high) - Number(a.high));
  return (
    <Card title="Sugar level by company" subtitle="Share of each company's products (with sugar data) that are high, medium or low in sugar. n in brackets.">
      <Legend items={SUGAR_LEVELS.map((l) => ({ label: SUGAR_LABEL[l], color: SUGAR_COLOR[l] }))} />
      {data.length ? (
        <div style={{ height: data.length * 38 + 40 }} className="mt-2">
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} stackOffset="expand">
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" tick={AXIS} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} />
              <YAxis type="category" dataKey="label" tick={AXIS} width={narrow ? 96 : 150} interval={0} tickFormatter={(l: string) => `${l} (${data.find((d) => d.label === l)?.n})`} />
              <Tooltip
                cursor={{ fill: "var(--color-soft)" }}
                formatter={(v: number, name: string, item) => [`${v}% (${(item.payload as Record<string, number>)[`count_${name}`]} products)`, SUGAR_SHORT[name as keyof typeof SUGAR_SHORT]]}
              />
              {SUGAR_LEVELS.map((l) => (
                <Bar
                  key={l}
                  dataKey={l}
                  stackId="s"
                  fill={SUGAR_COLOR[l]}
                  isAnimationActive={false}
                  cursor={setFilters ? "pointer" : undefined}
                  onClick={(d: { payload?: { company: string } }) =>
                    setFilters && d?.payload && setFilters((f) => ({ ...f, company: [d.payload!.company], level: [l] }))
                  }
                >
                  <LabelList dataKey={l} position="center" fill="#fff" fontSize={11} formatter={(v: number) => (v >= 12 ? `${Math.round(v)}%` : "")} />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title="No products here have sugar data." />
      )}
      {setFilters && data.length > 0 && <ClickHint text="Click a segment to see those products." />}
      <Coverage n={known.length} total={rows.length} what="a value for total sugars" />
    </Card>
  );
}

/** Three small bar charts: average sugar, fat and sodium by biscuit type group. */
export function NutrientsByType({ rows, setFilters }: ChartProps) {
  const narrow = useNarrow();
  const metrics: NumericKey[] = ["sugars", "fat", "sodium"];
  const colors = { sugars: SUGAR_COLOR.high, fat: ACCENT, sodium: "#0072B2" } as Record<string, string>;
  const groups = TYPE_GROUPS.filter((g) => rows.some((p) => p.typeGroup === g));
  const covered = rows.filter((p) => metrics.some((k) => p[k] != null)).length;
  return (
    <Card title="Sugar, fat and salt by biscuit type" subtitle="Average per 100 g among products with data (n in brackets). Click a bar to filter by type.">
      {groups.length ? (
        <div className="grid gap-4 md:grid-cols-3">
          {metrics.map((k) => {
            const data = groups
              .map((g) => {
                const xs = values(rows.filter((p) => p.typeGroup === g), k);
                return { group: g, avg: mean(xs), n: xs.length };
              })
              .filter((d) => d.avg != null);
            return (
              <div key={k} className="min-w-0">
                <h3 className="mb-1 text-sm font-semibold">
                  {NUMERIC[k].label} <span className="font-normal text-muted">({unitText(k)})</span>
                </h3>
                {data.length ? (
                  <div style={{ height: data.length * 34 + 30 }}>
                    <ResponsiveContainer>
                      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }}>
                        <XAxis type="number" hide domain={[0, "auto"]} />
                        <YAxis type="category" dataKey="group" tick={AXIS} width={narrow ? 76 : 104} interval={0} />
                        <Tooltip cursor={{ fill: "var(--color-soft)" }} formatter={(v: number, _n, item) => [`${fmt(v, k)} (n = ${(item.payload as { n: number }).n})`, `Average ${NUMERIC[k].short.toLowerCase()}`]} />
                        <Bar
                          dataKey="avg"
                          fill={colors[k]}
                          radius={[0, 4, 4, 0]}
                          isAnimationActive={false}
                          cursor={setFilters ? "pointer" : undefined}
                          onClick={(d: { payload?: { group: string } }) => setFilters && d?.payload && setFilters((f) => ({ ...f, group: toggle(f.group, d.payload!.group) }))}
                        >
                          <LabelList dataKey="avg" content={endLabel(data, (v) => strip(fmt(v, k, true)))} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm italic text-faint">No data</p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No products match these filters." />
      )}
      <Coverage n={covered} total={rows.length} what="at least one of these values" />
    </Card>
  );
}

/** Bar: median price per 100 g by biscuit type group, or by company. */
export function PriceBar({ rows, setFilters, by }: ChartProps & { by: "type" | "company" }) {
  const narrow = useNarrow();
  const priced = rows.filter((p) => p.pricePer100g != null);
  const keys = by === "type" ? TYPE_GROUPS.filter((g) => priced.some((p) => p.typeGroup === g)) : companiesIn(priced);
  const data = keys
    .map((k) => {
      const xs = values(priced.filter((p) => (by === "type" ? p.typeGroup === k : p.company === k)), "pricePer100g");
      return { key: k, label: by === "type" ? k : companyLabel(k), med: median(xs), n: xs.length };
    })
    .filter((d) => d.med != null)
    .sort((a, b) => b.med! - a.med!);
  return (
    <Card
      title={by === "type" ? "Price per 100 g by biscuit type" : "Price per 100 g by company"}
      subtitle="Median of MRP (retailer-listed) ÷ pack size; n in brackets. Prices vary by city."
    >
      {data.length ? (
        <div style={{ height: data.length * 36 + 40 }}>
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 72, bottom: 4, left: 4 }}>
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" tick={AXIS} domain={[0, "auto"]} tickFormatter={(v: number) => `₹${v}`} />
              <YAxis type="category" dataKey="label" tick={AXIS} width={narrow ? 84 : 128} interval={0} />
              <Tooltip cursor={{ fill: "var(--color-soft)" }} formatter={(v: number, _n, item) => [`₹${v.toFixed(1)} per 100 g (n = ${(item.payload as { n: number }).n})`, "Median"]} />
              <Bar
                dataKey="med"
                radius={[0, 4, 4, 0]}
                isAnimationActive={false}
                cursor={setFilters ? "pointer" : undefined}
                onClick={(d: { payload?: { key: string } }) =>
                  setFilters && d?.payload && setFilters((f) => (by === "type" ? { ...f, group: toggle(f.group, d.payload!.key) } : { ...f, company: toggle(f.company, d.payload!.key) }))
                }
              >
                {data.map((d) => <Cell key={d.key} fill={by === "company" ? companyColor(d.key) : ACCENT} />)}
                <LabelList dataKey="med" content={endLabel(data, (v) => `₹${v.toFixed(0)}`)} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title="No products here have both an MRP and a pack size." />
      )}
      {setFilters && data.length > 0 && <ClickHint text={`Click a bar to filter by ${by === "type" ? "biscuit type" : "company"}.`} />}
      <Coverage n={priced.length} total={rows.length} what="an MRP and a pack size" />
    </Card>
  );
}

const TOP_METRICS: { value: string; label: string; key: NumericKey; dir: 1 | -1 }[] = [
  { value: "sugars-high", label: "Highest sugar", key: "sugars", dir: -1 },
  { value: "sugars-low", label: "Lowest sugar", key: "sugars", dir: 1 },
  { value: "protein-high", label: "Highest protein", key: "protein", dir: -1 },
  { value: "fibre-high", label: "Highest fibre", key: "fibre", dir: -1 },
  { value: "sodium-high", label: "Highest sodium", key: "sodium", dir: -1 },
  { value: "energy-low", label: "Lowest energy", key: "energy", dir: 1 },
  { value: "price-low", label: "Cheapest per 100 g", key: "pricePer100g", dir: 1 },
  { value: "price-high", label: "Most expensive per 100 g", key: "pricePer100g", dir: -1 },
  { value: "value-high", label: "Most protein per ₹10", key: "proteinPerRupee10", dir: -1 },
];

/** Bar: top 10 products for a chosen measure; click a bar to open the product. */
export function TopTen({ rows }: ChartProps) {
  const narrow = useNarrow();
  const [metric, setMetric] = useState("sugars-high");
  const { open } = useProductDrawer();
  const m = TOP_METRICS.find((x) => x.value === metric)!;
  const withValue = rows.filter((p) => p[m.key] != null);
  const data = [...withValue]
    .sort((a, b) => (a[m.key]! - b[m.key]!) * m.dir)
    .slice(0, 10)
    .map((p) => ({ id: p.id, product: p, label: p.name.length > (narrow ? 20 : 34) ? `${p.name.slice(0, narrow ? 19 : 33)}…` : p.name, v: p[m.key]! }));
  return (
    <Card
      title={`Top 10: ${m.label.toLowerCase()}`}
      subtitle={`${NUMERIC[m.key].label} (${unitText(m.key)}). Bar colour shows the company; click a bar to open the product.`}
      actions={<Select label="Show" value={metric} onChange={setMetric} options={TOP_METRICS.map((x) => ({ value: x.value, label: x.label }))} />}
    >
      {data.length ? (
        <>
          <Legend items={companiesIn(data.map((d) => d.product)).map((c) => ({ label: companyLabel(c), color: companyColor(c) }))} />
          <div style={{ height: data.length * 34 + 30 }} className="mt-2">
            <ResponsiveContainer>
              <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 4 }}>
                <CartesianGrid stroke={GRID} horizontal={false} />
                <XAxis type="number" tick={AXIS} domain={[0, "auto"]} />
                <YAxis type="category" dataKey="label" tick={{ ...AXIS, fontSize: 11 }} width={narrow ? 124 : 230} interval={0} />
                <Tooltip
                  cursor={{ fill: "var(--color-soft)" }}
                  formatter={(v: number, _n, item) => [fmt(v, m.key), companyLabel((item.payload as { product: Product }).product.company)]}
                  labelFormatter={(_l, p) => (p?.[0]?.payload as { product?: Product } | undefined)?.product?.name ?? ""}
                />
                <Bar dataKey="v" radius={[0, 4, 4, 0]} isAnimationActive={false} cursor="pointer" onClick={(d: { payload?: { product: Product } }) => d?.payload && open(d.payload.product)}>
                  {data.map((d) => <Cell key={d.id} fill={companyColor(d.product.company)} />)}
                  <LabelList dataKey="v" position="right" fontSize={12} fill={INK} formatter={(v: number) => strip(fmt(v, m.key, true))} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <EmptyState title={`No products here have a value for ${NUMERIC[m.key].label.toLowerCase()}.`} />
      )}
      <Coverage n={withValue.length} total={rows.length} what={`a value for ${NUMERIC[m.key].label.toLowerCase()}`} />
    </Card>
  );
}

/** Bar: average of a chosen nutrient by company. */
export function NutrientByCompany({ rows, setFilters }: ChartProps) {
  const narrow = useNarrow();
  const [key, setKey] = useState<NumericKey>("sugars");
  const data = useMemo(
    () =>
      companiesIn(rows)
        .map((c) => {
          const xs = values(rows.filter((p) => p.company === c), key);
          return { company: c, label: companyLabel(c), avg: mean(xs), n: xs.length };
        })
        .filter((d) => d.avg != null)
        .sort((a, b) => b.avg! - a.avg!),
    [rows, key],
  );
  return (
    <Card
      title={`Average ${NUMERIC[key].label.toLowerCase()} by company`}
      subtitle={`Mean of products with data (${unitText(key)}); n in brackets.`}
      actions={<Select label="Nutrient" value={key} onChange={setKey} options={PER_100G.map((k) => ({ value: k, label: NUMERIC[k].label }))} />}
    >
      {data.length ? (
        <div style={{ height: Math.max(120, data.length * 36 + 40) }}>
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 72, bottom: 4, left: 4 }}>
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" tick={AXIS} domain={[0, "auto"]} />
              <YAxis type="category" dataKey="label" tick={AXIS} width={narrow ? 84 : 128} interval={0} />
              <Tooltip cursor={{ fill: "var(--color-soft)" }} formatter={(v: number, _n, item) => [`${fmt(v, key)} (n = ${(item.payload as { n: number }).n})`, `Average ${NUMERIC[key].short.toLowerCase()}`]} />
              <Bar
                dataKey="avg"
                radius={[0, 4, 4, 0]}
                isAnimationActive={false}
                cursor={setFilters ? "pointer" : undefined}
                onClick={(d: { payload?: { company: string } }) => setFilters && d?.payload && setFilters((f) => ({ ...f, company: toggle(f.company, d.payload!.company) }))}
              >
                {data.map((d) => <Cell key={d.company} fill={companyColor(d.company)} />)}
                <LabelList dataKey="avg" content={endLabel(data, (v) => strip(fmt(v, key, true)))} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title={`No ${NUMERIC[key].label.toLowerCase()} data for these products.`} />
      )}
      <Coverage n={values(rows, key).length} total={rows.length} what={`a value for ${NUMERIC[key].label.toLowerCase()}`} />
    </Card>
  );
}

/** Grouped bar: % of each company's products containing up to 4 chosen ingredients. */
export function IngredientsByCompany({ rows, setFilters }: ChartProps) {
  const narrow = useNarrow();
  const [picked, setPicked] = useState<FlagKey[]>(["palmOil", "wholeGrain", "addedColour", "artificialFlavour"]);
  const known = rows.filter((p) => p.ingredients != null);
  const data = companiesIn(known).map((c) => {
    const ps = known.filter((p) => p.company === c);
    const row: Record<string, string | number> = { company: c, label: companyLabel(c), n: ps.length };
    for (const k of picked) {
      const withFlag = ps.filter((p) => p.flags[k] != null);
      row[k] = withFlag.length ? Math.round((withFlag.filter((p) => p.flags[k]).length / withFlag.length) * 100) : 0;
    }
    return row;
  });
  const flip = (k: FlagKey) =>
    setPicked((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : cur.length >= 4 ? cur : [...cur, k]));
  return (
    <Card title="Ingredients by company" subtitle="% of each company's products (with a known ingredient list) containing each ingredient. Pick up to 4.">
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Ingredients to show">
        {FLAG_KEYS.map((k) => {
          const i = picked.indexOf(k);
          const on = i !== -1;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              disabled={!on && picked.length >= 4}
              onClick={() => flip(k)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs disabled:opacity-40 ${on ? "border-ink/30 bg-card font-medium" : "border-line bg-soft text-muted"}`}
            >
              {on && <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: FLAG_COLORS[i] }} />}
              {FLAGS[k]}
            </button>
          );
        })}
      </div>
      {data.length && picked.length ? (
        <div style={{ height: data.length * (picked.length * 9 + 22) + 40 }}>
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 4 }} barGap={1} barCategoryGap="22%">
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tick={AXIS} tickFormatter={(v: number) => `${v}%`} />
              <YAxis type="category" dataKey="label" tick={AXIS} width={narrow ? 96 : 150} interval={0} tickFormatter={(l: string) => `${l} (${data.find((d) => d.label === l)?.n})`} />
              <Tooltip cursor={{ fill: "var(--color-soft)" }} formatter={(v: number, name: string) => [`${v}%`, FLAGS[name as FlagKey]]} />
              {picked.map((k, i) => (
                <Bar
                  key={k}
                  dataKey={k}
                  fill={FLAG_COLORS[i]}
                  isAnimationActive={false}
                  radius={[0, 3, 3, 0]}
                  cursor={setFilters ? "pointer" : undefined}
                  onClick={(d: { payload?: { company: string } }) =>
                    setFilters && d?.payload && setFilters((f) => ({ ...f, company: [d.payload!.company], include: [...f.include.filter((x) => x !== k), k] }))
                  }
                >
                  <LabelList dataKey={k} position="right" fontSize={10} fill={FAINT} formatter={(v: number) => `${v}%`} />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title={picked.length ? "No products here have an ingredient list." : "Pick at least one ingredient."} />
      )}
      {setFilters && data.length > 0 && <ClickHint text="Click a bar to see that company's products with that ingredient." />}
      <Coverage n={known.length} total={rows.length} what="an ingredient list" />
    </Card>
  );
}

/** Bar: distribution of a chosen nutrient. */
export function NutrientHistogram({ rows }: ChartProps) {
  const [key, setKey] = useState<NumericKey>("energy");
  const xs = values(rows, key);
  const bins = useMemo(() => {
    if (!xs.length) return [];
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const step = niceStep(hi - lo || 1, 12);
    const start = Math.floor(lo / step) * step;
    const count = Math.max(1, Math.floor((hi - start) / step) + 1);
    const out = Array.from({ length: count }, (_, i) => ({ from: start + i * step, to: start + (i + 1) * step, n: 0 }));
    for (const x of xs) out[Math.min(count - 1, Math.floor((x - start) / step))].n++;
    const dec = step < 1 ? 1 : 0;
    return out.map((b) => ({ ...b, label: `${b.from.toFixed(dec)}–${b.to.toFixed(dec)}` }));
  }, [xs]);
  return (
    <Card
      title={`Spread of ${NUMERIC[key].label.toLowerCase()}`}
      subtitle={`Number of products in each band (${unitText(key)}).`}
      actions={<Select label="Measure" value={key} onChange={setKey} options={[...PER_100G, "pricePer100g" as NumericKey, "mrp" as NumericKey].map((k) => ({ value: k, label: NUMERIC[k].label }))} />}
    >
      {bins.length ? (
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={bins} margin={{ top: 16, right: 8, bottom: 24, left: 0 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={{ ...AXIS, fontSize: 11 }} interval="preserveStartEnd" angle={-30} textAnchor="end" height={44} />
              <YAxis allowDecimals={false} tick={AXIS} width={32} />
              <Tooltip cursor={{ fill: "var(--color-soft)" }} formatter={(v: number) => [`${v} products`, "Count"]} labelFormatter={(l) => `${l} ${unitText(key)}`} />
              <Bar dataKey="n" fill={ACCENT} radius={[3, 3, 0, 0]} isAnimationActive={false}>
                <LabelList dataKey="n" position="top" fontSize={11} fill={FAINT} formatter={(v: number) => (v ? v : "")} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title={`No ${NUMERIC[key].label.toLowerCase()} data for these products.`} />
      )}
      <Coverage n={xs.length} total={rows.length} what={`a value for ${NUMERIC[key].label.toLowerCase()}`} />
    </Card>
  );
}

/** Grouped bar: % of each company's products with nutrition, price and image. */
export function CoverageBars({ rows }: ChartProps) {
  const narrow = useNarrow();
  const fields = COVERAGE.filter((c) => ["image", "energy", "ingredients", "mrp"].includes(c.key));
  const colors = ["#0072B2", "#E69F00", "#009E73", "var(--color-wine)"];
  const data = companiesIn(rows).map((c) => {
    const ps = rows.filter((p) => p.company === c);
    const row: Record<string, string | number> = { label: companyLabel(c), n: ps.length };
    for (const f of fields) row[f.key] = Math.round((ps.filter(f.has).length / ps.length) * 100);
    return row;
  });
  return (
    <Card title="Data coverage by company" subtitle="% of each company's products for which each field was found. Use it to judge how far the charts can be trusted.">
      <Legend items={fields.map((f, i) => ({ label: f.label === "Energy" ? "Nutrition" : f.label, color: colors[i] }))} />
      <div style={{ height: data.length * 52 + 40 }} className="mt-2">
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 4 }} barGap={1} barCategoryGap="18%">
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" domain={[0, 100]} tick={AXIS} tickFormatter={(v: number) => `${v}%`} />
            <YAxis type="category" dataKey="label" tick={AXIS} width={narrow ? 96 : 150} interval={0} tickFormatter={(l: string) => `${l} (${data.find((d) => d.label === l)?.n})`} />
            <Tooltip cursor={{ fill: "var(--color-soft)" }} formatter={(v: number, name: string) => [`${v}%`, fields.find((f) => f.key === name)?.label ?? name]} />
            {fields.map((f, i) => (
              <Bar key={f.key} dataKey={f.key} fill={colors[i]} isAnimationActive={false} radius={[0, 3, 3, 0]}>
                <LabelList dataKey={f.key} position="right" fontSize={10} fill={FAINT} formatter={(v: number) => `${v}%`} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted tabular">Covers all {rows.length} products shown.</p>
    </Card>
  );
}

/* ------------------------------------------------------------------ health */

/** 100% stacked bar: health grade mix per company, with the average grade at the end. */
export function GradeByCompany({ rows, setFilters }: ChartProps) {
  const narrow = useNarrow();
  const graded = rows.filter((p) => p.health != null);
  const data = companiesIn(graded)
    .map((c) => {
      const ps = graded.filter((p) => p.company === c);
      const avg = averageGrade(ps)!;
      const row: Record<string, number | string> = { company: c, label: companyLabel(c), n: ps.length, avg: avg.points, avgGrade: avg.grade };
      for (const g of GRADES) {
        const k = ps.filter((p) => p.health!.grade === g).length;
        row[g] = Math.round((k / ps.length) * 1000) / 10;
        row[`count_${g}`] = k;
      }
      return row;
    })
    .sort((a, b) => Number(a.avg) - Number(b.avg));
  return (
    <Card
      title="Health grade by company"
      subtitle="Share of each company's graded products at each grade, best average first. Average grade and n in brackets."
    >
      <Legend items={GRADES.map((g) => ({ label: `Grade ${g}`, color: GRADE_COLOR[g] }))} />
      {data.length ? (
        <div style={{ height: data.length * 38 + 40 }} className="mt-2">
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} stackOffset="expand">
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" tick={AXIS} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} />
              <YAxis
                type="category"
                dataKey="label"
                tick={AXIS}
                width={narrow ? 110 : 170}
                interval={0}
                tickFormatter={(l: string) => {
                  const d = data.find((x) => x.label === l);
                  return `${l} (${d?.avgGrade}, ${d?.n})`;
                }}
              />
              <Tooltip
                cursor={{ fill: "var(--color-soft)" }}
                formatter={(v: number, name: string, item) => [`${v}% (${(item.payload as Record<string, number>)[`count_${name}`]} products)`, `Grade ${name}`]}
              />
              {GRADES.map((g) => (
                <Bar
                  key={g}
                  dataKey={g}
                  stackId="g"
                  fill={GRADE_COLOR[g]}
                  isAnimationActive={false}
                  cursor={setFilters ? "pointer" : undefined}
                  onClick={(d: { payload?: { company: string } }) => setFilters && d?.payload && setFilters((f) => ({ ...f, company: [d.payload!.company], grade: [g] }))}
                >
                  <LabelList dataKey={g} position="center" fill={GRADE_TEXT[g]} fontSize={11} formatter={(v: number) => (v >= 12 ? `${Math.round(v)}%` : "")} />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title="No products here have enough data for a grade." />
      )}
      {setFilters && data.length > 0 && <ClickHint text="Click a segment to see those products." />}
      <Coverage n={graded.length} total={rows.length} what="energy, sugar, saturated fat and sodium (needed for a grade)" />
    </Card>
  );
}

/** Grouped bar: share of each company's checkable products over each warning limit. */
export function WarningsByCompany({ rows, setFilters }: ChartProps) {
  const narrow = useNarrow();
  const colors: Record<WarnKey, string> = { sugar: SUGAR_COLOR.high, satFat: "#E69F00", sodium: "#0072B2" };
  const checked = rows.filter((p) => WARN_KEYS.some((k) => p.warn[k] != null));
  const data = companiesIn(checked).map((c) => {
    const ps = checked.filter((p) => p.company === c);
    const row: Record<string, number | string> = { company: c, label: companyLabel(c), n: ps.length };
    for (const k of WARN_KEYS) {
      const known = ps.filter((p) => p.warn[k] != null);
      const high = known.filter((p) => p.warn[k]).length;
      row[k] = known.length ? Math.round((high / known.length) * 100) : 0;
      row[`count_${k}`] = high;
      row[`n_${k}`] = known.length;
    }
    return row;
  });
  return (
    <Card
      title="Front-of-pack warnings by company"
      subtitle="Share of products over each limit, among products with the data. Sugar or saturated fat over 10% of energy; sodium over 1 mg per kcal."
    >
      <Legend items={WARN_KEYS.map((k) => ({ label: WARNINGS[k].label, color: colors[k] }))} />
      {data.length ? (
        <div style={{ height: data.length * 64 + 40 }} className="mt-2">
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 4 }} barCategoryGap={8}>
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" tick={AXIS} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
              <YAxis type="category" dataKey="label" tick={AXIS} width={narrow ? 96 : 150} interval={0} />
              <Tooltip
                cursor={{ fill: "var(--color-soft)" }}
                formatter={(v: number, name: string, item) => {
                  const r = item.payload as Record<string, number>;
                  return [`${v}% (${r[`count_${name}`]} of ${r[`n_${name}`]})`, WARNINGS[name as WarnKey].label];
                }}
              />
              {WARN_KEYS.map((k) => (
                <Bar
                  key={k}
                  dataKey={k}
                  fill={colors[k]}
                  isAnimationActive={false}
                  radius={[0, 3, 3, 0]}
                  cursor={setFilters ? "pointer" : undefined}
                  onClick={(d: { payload?: { company: string } }) => setFilters && d?.payload && setFilters((f) => ({ ...f, company: [d.payload!.company], warn: [k] }))}
                >
                  <LabelList dataKey={k} position="right" fontSize={11} fill={INK} formatter={(v: number) => `${v}%`} />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title="No products here have the data to check." />
      )}
      {setFilters && data.length > 0 && <ClickHint text="Click a bar to see those products." />}
      <Coverage n={checked.length} total={rows.length} what="energy and at least one of sugar, saturated fat or sodium" />
    </Card>
  );
}
