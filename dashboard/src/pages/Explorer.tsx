import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useFiltered } from "../lib/hooks";
import { FilteredLayout } from "../components/FilteredLayout";
import { Gallery } from "../components/products";
import { ProductTable } from "../components/ProductTable";
import { Select } from "../components/ui";
import type { Product } from "../lib/types";

type Sort = "grade" | "name" | "energy-asc" | "sugars-asc" | "sugars-desc" | "protein-desc" | "price-asc" | "company";
const SORTS: { value: Sort; label: string }[] = [
  { value: "company", label: "Company" },
  { value: "name", label: "Name" },
  { value: "grade", label: "Best health grade" },
  { value: "energy-asc", label: "Lowest energy" },
  { value: "sugars-asc", label: "Lowest sugar %" },
  { value: "sugars-desc", label: "Highest sugar %" },
  { value: "protein-desc", label: "Most protein" },
  { value: "price-asc", label: "Cheapest per 100 g" },
];

/** Products without the sorted value go last. */
function sortRows(rows: Product[], sort: Sort): Product[] {
  const by = (get: (p: Product) => number | null, dir: 1 | -1) => (a: Product, b: Product) => {
    const x = get(a);
    const y = get(b);
    if (x == null && y == null) return a.name.localeCompare(b.name);
    if (x == null) return 1;
    if (y == null) return -1;
    return (x - y) * dir;
  };
  const r = [...rows];
  switch (sort) {
    case "name": return r.sort((a, b) => a.name.localeCompare(b.name));
    case "grade": return r.sort(by((p) => p.health?.points ?? null, 1));
    case "energy-asc": return r.sort(by((p) => p.energy, 1));
    case "sugars-asc": return r.sort(by((p) => p.sugars, 1));
    case "sugars-desc": return r.sort(by((p) => p.sugars, -1));
    case "protein-desc": return r.sort(by((p) => p.protein, -1));
    case "price-asc": return r.sort(by((p) => p.pricePer100g, 1));
    default: return r;
  }
}

export function Explorer() {
  const { all, scope, rows, filters, setFilters } = useFiltered();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "table" ? "table" : "gallery";
  const sort = (SORTS.find((s) => s.value === params.get("sort"))?.value ?? "company") as Sort;
  const sorted = useMemo(() => sortRows(rows, sort), [rows, sort]);
  const setParam = (k: string, v: string, dflt: string) =>
    setParams((cur) => {
      const n = new URLSearchParams(cur);
      if (v === dflt) n.delete(k);
      else n.set(k, v);
      return n;
    }, { replace: true });

  return (
    <FilteredLayout
      all={all} scope={scope} rows={rows} filters={filters} setFilters={setFilters}
      title="Explorer"
      intro={`${rows.length} of ${all.length} products. Click a product for details.`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="View" className="inline-flex overflow-hidden rounded-md border border-line bg-card text-sm">
          {(["gallery", "table"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              type="button"
              className={`px-3 py-1.5 font-medium ${view === v ? "bg-accent text-on-accent" : "text-muted hover:bg-soft"}`}
              onClick={() => setParam("view", v, "gallery")}
            >
              {v === "gallery" ? "Gallery" : "Table"}
            </button>
          ))}
        </div>
        {view === "gallery" && <Select label="Sort" value={sort} options={SORTS} onChange={(v) => setParam("sort", v, "company")} />}
      </div>
      {view === "gallery" ? <Gallery key={JSON.stringify(filters) + sort} rows={sorted} /> : <ProductTable rows={rows} />}
    </FilteredLayout>
  );
}
