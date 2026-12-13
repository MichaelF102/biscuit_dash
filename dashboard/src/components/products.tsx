import { useState } from "react";
import type { Product } from "../lib/types";
import { fmt, grams } from "../lib/fields";
import { mean, values } from "../lib/stats";
import { useCompare, useProductDrawer } from "../lib/hooks";
import { CompanyBadge, EmptyState } from "./ui";

export function KpiRow({ rows, total }: { rows: Product[]; total: number }) {
  const companies = new Set(rows.map((p) => p.company)).size;
  const energy = values(rows, "energy");
  const sugars = values(rows, "sugars");
  const withNutrition = rows.filter((p) => p.hasNutrition).length;
  const items = [
    { label: "Products shown", value: `${rows.length}`, note: `of ${total}` },
    { label: "Companies", value: `${companies}`, note: "" },
    { label: "Average energy", value: energy.length ? fmt(mean(energy), "energy") : "No data", note: `per 100 g · n = ${energy.length}` },
    { label: "Average sugar %", value: sugars.length ? fmt(mean(sugars), "sugars") : "No data", note: `of biscuit weight · n = ${sugars.length}` },
    { label: "Nutrition coverage", value: rows.length ? `${Math.round((withNutrition / rows.length) * 100)}%` : "–", note: `${withNutrition} with energy data` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {items.map((k) => (
        <div key={k.label} className="rounded-xl border border-line bg-card px-4 py-3">
          <div className="text-xs font-medium uppercase tracking-wide text-muted">{k.label}</div>
          <div className="mt-1 text-2xl font-semibold text-ink tabular">{k.value}</div>
          {k.note && <div className="text-xs text-faint tabular">{k.note}</div>}
        </div>
      ))}
    </div>
  );
}

export function ProductImage({ product, className = "", eager = false }: { product: Product; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = product.imagePath ? `${import.meta.env.BASE_URL}${product.imagePath}` : null;
  return (
    <div className={`relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-white ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={`${product.name} pack`}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full object-contain p-2"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-soft text-faint">
          <svg aria-hidden width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="12" r="9" />
            <circle cx="9" cy="10" r="1" fill="currentColor" />
            <circle cx="14.5" cy="9" r="1" fill="currentColor" />
            <circle cx="13" cy="14.5" r="1" fill="currentColor" />
          </svg>
          <span className="text-xs">No image</span>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-faint">{label}</div>
      <div className={`truncate text-sm tabular ${value === "No data" ? "italic text-faint" : "font-medium text-ink"}`}>{value}</div>
      {sub && <div className="truncate text-[11px] text-muted tabular">{sub}</div>}
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { open } = useProductDrawer();
  const compare = useCompare();
  const inCompare = compare.ids.includes(product.id);
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-line bg-card transition-shadow hover:shadow-md">
      <button type="button" className="text-left" onClick={() => open(product)} aria-label={`Open ${product.name}`}>
        <ProductImage product={product} className="border-b border-line" />
      </button>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <CompanyBadge company={product.company} small />
          <span className="text-sm font-semibold text-ink tabular">{product.mrp != null ? `₹${product.mrp}` : ""}</span>
        </div>
        <button type="button" onClick={() => open(product)} className="text-left">
          <h3 className="line-clamp-2 font-semibold leading-snug text-ink group-hover:text-accent">{product.name}</h3>
          <p className="text-xs text-muted">
            {[product.type, product.sku].filter(Boolean).join(" · ") || " "}
          </p>
        </button>
        <div className="mt-auto grid grid-cols-3 gap-1.5 border-t border-line pt-2">
          <Stat label="kcal" value={product.energy != null ? String(Math.round(product.energy)) : "No data"} />
          <Stat label="Sugar" value={fmt(product.sugars, "sugars", true)} sub={product.sugars != null ? grams(product.sugars) : undefined} />
          <Stat label="Protein" value={fmt(product.protein, "protein")} />
        </div>
        <label className="-my-1 flex cursor-pointer items-center gap-2 py-1.5 text-xs text-muted">
          <input
            type="checkbox"
            className="accent-accent"
            checked={inCompare}
            disabled={!inCompare && compare.ids.length >= compare.max}
            onChange={() => compare.toggle(product.id)}
          />
          Compare
        </label>
      </div>
    </article>
  );
}

export function Gallery({ rows, pageSize = 24 }: { rows: Product[]; pageSize?: number }) {
  const [shown, setShown] = useState(pageSize);
  if (!rows.length) return <EmptyState title="No products match these filters.">Remove a filter or clear them all.</EmptyState>;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {rows.slice(0, shown).map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
      {shown < rows.length && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            className="rounded-md border border-line bg-card px-4 py-2 text-sm font-medium hover:bg-soft"
            onClick={() => setShown((s) => s + pageSize * 2)}
          >
            Show more ({rows.length - shown} left)
          </button>
        </div>
      )}
    </div>
  );
}
