import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useCompare, useData, useFilters, useProductDrawer } from "../lib/hooks";
import { swaps, termRegex, WARN_KEYS, WARNINGS, type Swap } from "../lib/health";
import type { Product } from "../lib/types";
import { GradeScale, WarnBadges } from "./health";
import { FLAGS, NUMERIC, PER_100G, SUGAR_LABEL, fmt } from "../lib/fields";
import { FLAG_KEYS } from "../lib/types";
import { CompanyBadge, NoData } from "./ui";
import { ProductImage } from "./products";

/** Product detail as a side drawer, opened by ?product=<id>. */
export function ProductDrawer() {
  const data = useData();
  const { openId, close } = useProductDrawer();
  const { filters } = useFilters();
  const compare = useCompare();
  const panel = useRef<HTMLDivElement>(null);
  const product = data.status === "ready" && openId ? data.byId.get(openId) : undefined;

  useEffect(() => {
    if (!product) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [product, close]);

  if (!product) return null;
  const inCompare = compare.ids.includes(product.id);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div className="absolute inset-0 bg-black/35" onClick={close} />
      <div
        ref={panel}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-full flex-col bg-paper shadow-2xl outline-none md:w-1/2 md:min-w-[36rem]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-line bg-card px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={close}
              className="flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink hover:bg-soft"
            >
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              Back
            </button>
            <CompanyBadge company={product.company} />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${inCompare ? "border border-accent text-accent" : "bg-accent text-on-accent hover:bg-accent-strong"} disabled:opacity-50`}
              disabled={!inCompare && compare.ids.length >= compare.max}
              title={!inCompare && compare.ids.length >= compare.max ? `Compare holds ${compare.max} products` : undefined}
              onClick={() => compare.toggle(product.id)}
            >
              {inCompare ? "Remove from compare" : "Add to compare"}
            </button>
            <button type="button" aria-label="Close" className="rounded-md px-2 py-1 text-xl leading-none text-muted hover:bg-soft" onClick={close}>
              ×
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          <div>
            <h2 id="drawer-title" className="text-xl font-semibold leading-tight text-ink">{product.name}</h2>
            <p className="text-sm text-muted">
              {[product.brand, product.type, product.flavour].filter(Boolean).join(" · ")}
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <ProductImage product={product} eager zoomable className="aspect-[4/3]" />
            {product.imageCredit && (
              <p className="border-t border-line px-3 py-1.5 text-xs text-faint">
                Image: {product.imageSourceUrl ? <a className="underline" href={product.imageSourceUrl} target="_blank" rel="noreferrer">{product.imageCredit}</a> : product.imageCredit}
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Pack size", product.sku],
              ["MRP (retailer-listed)", product.mrp != null ? `₹${product.mrp}` : null],
              ["Price per 100 g", product.pricePer100g != null ? fmt(product.pricePer100g, "pricePer100g") : null],
              ["Sugar level", product.sugarLevel ? SUGAR_LABEL[product.sugarLevel] : null],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-line bg-card px-3 py-2">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="text-sm font-medium">{v ?? <NoData />}</dd>
              </div>
            ))}
          </dl>

          <HealthSection product={product} />

          {product.sugars != null && <SugarNote sugars={product.sugars} added={product.addedSugars ?? null} />}

          <section>
            <h3 className="mb-2 text-sm font-semibold">Nutrition per 100 g</h3>
            {product.hasNutrition || PER_100G.some((k) => product[k as keyof typeof product] != null) ? (
              <table className="w-full text-sm">
                <tbody>
                  {PER_100G.map((k) => (
                    <tr key={k} className="border-b border-line last:border-0">
                      <th scope="row" className="py-1.5 text-left font-normal text-muted">{NUMERIC[k].label}</th>
                      <td className="py-1.5 text-right tabular">
                        {product[k as keyof typeof product] != null ? fmt(product[k as keyof typeof product] as number, k) : <NoData />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-faint italic">No nutrition data found for this product.</p>
            )}
          </section>

          {data.status === "ready" && <Swaps product={product} all={data.data.products} />}

          <section>
            <h3 className="mb-2 text-sm font-semibold">Ingredient flags</h3>
            {product.ingredients ? (
              <ul className="flex flex-wrap gap-1.5">
                {FLAG_KEYS.map((k) => {
                  const v = product.flags[k];
                  return (
                    <li
                      key={k}
                      className={`rounded-full px-2.5 py-0.5 text-xs ${v ? "bg-accent-soft font-medium text-ink ring-1 ring-accent/40" : v === false ? "bg-soft text-faint line-through" : "bg-soft text-faint"}`}
                    >
                      <span className="sr-only">{v ? "Contains " : v === false ? "Does not contain " : "Unknown: "}</span>
                      {FLAGS[k]}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-faint italic">No ingredient list found.</p>
            )}
          </section>

          <section>
            <h3 className="mb-1 text-sm font-semibold">Ingredients{product.ingredientCount ? ` (${product.ingredientCount})` : ""}</h3>
            <p className="text-sm leading-relaxed text-ink">
              {product.ingredients ? <Highlighted text={product.ingredients} terms={filters.ing} /> : <NoData text="No data" />}
            </p>
          </section>

          <section className="space-y-1 text-sm">
            <h3 className="font-semibold">Source</h3>
            <p className="text-muted">Data basis: {product.dataBasis ?? "No data"}</p>
            {product.source ? (
              <a href={product.source} target="_blank" rel="noreferrer" className="break-all text-accent underline">
                {product.source}
              </a>
            ) : (
              <NoData />
            )}
            {product.notes && <p className="pt-1 text-muted">Notes: {product.notes}</p>}
          </section>

          <p className="text-sm">
            <Link className="text-accent underline" to={`/companies/${product.companySlug}`} onClick={close}>
              More from this company →
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

/** Sugar as a share of the biscuit's weight, with a warning about the percentages printed on packs. */
function SugarNote({ sugars, added }: { sugars: number; added: number | null }) {
  const tsp = sugars / 4; // 1 teaspoon of sugar is about 4 g
  return (
    <section className="rounded-xl border border-l-4 border-line border-l-wine bg-card px-4 py-3">
      <p className="text-sm">
        <span className="text-2xl font-semibold tabular">{fmt(sugars, "sugars", true)}</span> <span className="font-medium">of this biscuit is sugar</span>
      </p>
      <p className="mt-1 text-sm text-muted">
        {sugars.toLocaleString("en-IN", { maximumFractionDigits: 1 })} g of sugar in every 100 g, about{" "}
        {tsp.toLocaleString("en-IN", { maximumFractionDigits: 1 })} teaspoons.
        {added != null && ` Added sugar: ${fmt(added, "addedSugars")}.`}
      </p>
      <p className="mt-2 text-xs text-faint">
        A “%” printed on the pack is usually the share of a daily allowance in one serving of a few biscuits, not the share of the biscuit
        that is sugar, so it looks much smaller.
      </p>
    </section>
  );
}

/** Health grade with its scale, and the "high in" warnings with the rule behind each. */
function HealthSection({ product }: { product: Product }) {
  const known = WARN_KEYS.filter((k) => product.warn[k] != null);
  return (
    <section className="grid gap-4 rounded-xl border border-line bg-card px-4 py-3 sm:grid-cols-2">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Health grade</h3>
        {product.health ? (
          <>
            <GradeScale health={product.health} />
            <p className="mt-2 text-xs text-muted">
              {product.health.points} points (Nutri-Score style: lower is better).
              {product.health.partial && " Fibre or protein is missing and counted as 0, so the grade may be a step too low."}
            </p>
          </>
        ) : (
          <p className="text-sm italic text-faint">Needs energy, sugar, saturated fat and sodium.</p>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Front-of-pack warnings</h3>
        {known.length === 0 ? (
          <p className="text-sm italic text-faint">Not enough data to check.</p>
        ) : WARN_KEYS.some((k) => product.warn[k]) ? (
          <WarnBadges warn={product.warn} />
        ) : (
          <p className="text-sm text-muted">None of the checked limits is exceeded.</p>
        )}
        <ul className="mt-2 space-y-0.5 text-xs text-muted">
          {WARN_KEYS.map((k) => (
            <li key={k}>
              {WARNINGS[k].short}: {product.warn[k] == null ? "no data" : product.warn[k] ? "over the limit" : "within the limit"} ({WARNINGS[k].rule})
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function diff(v: number | null, unit: string, label: string): string | null {
  if (v == null || Math.abs(v) < 0.5) return null;
  const n = Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: unit === "mg" ? 0 : 1 });
  return `${v < 0 ? "−" : "+"}${n} ${unit} ${label}`;
}

/** 2–3 products of the same type with less sugar or saturated fat and no worse a grade. */
function Swaps({ product, all }: { product: Product; all: Product[] }) {
  const { open } = useProductDrawer();
  const list: Swap[] = swaps(product, all);
  if (!list.length) return null;
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">Healthier swaps</h3>
      <p className="mb-2 text-xs text-muted">
        Other {product.typeGroup.toLowerCase()} biscuits with at least 1 g less sugar or saturated fat per 100 g, and no worse a grade.
      </p>
      <ul className="space-y-1.5">
        {list.map((s) => (
          <li key={s.product.id}>
            <button
              type="button"
              onClick={() => open(s.product)}
              className="flex w-full items-center gap-3 rounded-lg border border-line bg-card px-3 py-2 text-left hover:border-accent"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">Try {s.product.name}</span>
                <span className="block text-xs text-muted">
                  {[diff(s.sugar, "g", "sugar"), diff(s.satFat, "g", "sat. fat"), diff(s.sodium, "mg", "sodium")].filter(Boolean).join(" · ")}
                  {" "}per 100 g
                </span>
              </span>
              {s.product.health && <span className="text-xs text-muted">Grade {s.product.health.grade}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Ingredient text with the searched terms marked. */
function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const res = terms.map((t) => new RegExp(termRegex(t).source, "gi"));
  const marks: [number, number][] = [];
  for (const re of res) for (const m of text.matchAll(re)) if (m[0]) marks.push([m.index!, m.index! + m[0].length]);
  if (!marks.length) return <>{text}</>;
  marks.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let at = 0;
  for (const [a, b] of marks) {
    if (a < at) continue;
    out.push(<Fragment key={`t${a}`}>{text.slice(at, a)}</Fragment>, <mark key={`m${a}`} className="rounded bg-accent-soft px-0.5 font-semibold text-ink">{text.slice(a, b)}</mark>);
    at = b;
  }
  out.push(<Fragment key="end">{text.slice(at)}</Fragment>);
  return <>{out}</>;
}
