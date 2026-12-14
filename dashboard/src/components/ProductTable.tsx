import { useMemo, useState } from "react";
import {
  flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState, type VisibilityState,
} from "@tanstack/react-table";
import Papa from "papaparse";
import type { Product } from "../lib/types";
import { FLAGS, NUMERIC, fmt, type NumericKey } from "../lib/fields";
import { companyLabel } from "../lib/companies";
import { useProductDrawer } from "../lib/hooks";
import { CompanyBadge, EmptyState } from "./ui";
import { GradeBadge, WarnBadges } from "./health";
import { WARN_KEYS, WARNINGS } from "../lib/health";

const num = (key: NumericKey): ColumnDef<Product> => ({
  id: key,
  header: `${NUMERIC[key].short}${NUMERIC[key].unit === "%" ? " (g/100 g)" : NUMERIC[key].unit && NUMERIC[key].unit !== "₹" ? ` (${NUMERIC[key].unit})` : ""}`,
  // undefined (not null) so "No data" rows sort last in both directions
  accessorFn: (p) => p[key] ?? undefined,
  sortUndefined: "last",
  sortingFn: "basic",
  cell: (c) => {
    const v = (c.getValue() as number | undefined) ?? null;
    return v == null ? <span className="italic text-faint">No data</span> : <span className="tabular">{fmt(v, key).replace(/ (g|mg|kcal)$/, "")}</span>;
  },
  meta: { numeric: true },
});

const COLUMNS: ColumnDef<Product>[] = [
  {
    id: "name",
    header: "Product",
    accessorFn: (p) => p.name,
    enableHiding: false,
    cell: (c) => <span className="font-medium">{c.row.original.name}</span>,
  },
  { id: "company", header: "Company", accessorFn: (p) => companyLabel(p.company), cell: (c) => <CompanyBadge company={c.row.original.company} small /> },
  {
    id: "grade",
    header: "Grade",
    // sorts by points, so A (lowest) comes first ascending; no grade sorts last
    accessorFn: (p) => p.health?.points ?? undefined,
    sortUndefined: "last",
    sortingFn: "basic",
    cell: (c) => <GradeBadge health={c.row.original.health} size="xs" showNone />,
  },
  {
    id: "highIn",
    header: "High in",
    accessorFn: (p) => WARN_KEYS.filter((k) => p.warn[k]).length,
    cell: (c) => <WarnBadges warn={c.row.original.warn} compact />,
  },
  { id: "brand", header: "Brand", accessorFn: (p) => p.brand },
  { id: "type", header: "Type", accessorFn: (p) => p.type ?? "" },
  { id: "flavour", header: "Flavour", accessorFn: (p) => p.flavour ?? "" },
  num("energy"), num("protein"), num("carbs"), num("sugars"), num("addedSugars"), num("fat"), num("satFat"), num("transFat"), num("fibre"), num("sodium"),
  { id: "sku", header: "Pack", accessorFn: (p) => p.sku ?? "" },
  num("mrp"), num("pricePer100g"), num("proteinPerRupee10"), num("ingredientCount"),
  { id: "sugarLevel", header: "Sugar level", accessorFn: (p) => p.sugarLevel ?? "" },
  { id: "dataBasis", header: "Data basis", accessorFn: (p) => p.dataBasis ?? "" },
  { id: "image", header: "Image", accessorFn: (p) => (p.hasImage ? "Yes" : "No") },
];

const DEFAULT_HIDDEN: VisibilityState = {
  brand: false, flavour: false, carbs: false, addedSugars: false, satFat: false, transFat: false, fibre: false,
  proteinPerRupee10: false, ingredientCount: false, sugarLevel: false, dataBasis: false, image: false,
};

/** CSV of the filtered products, every field (blank = no data). */
function exportCsv(rows: Product[]) {
  const data = rows.map((p) => ({
    Company: p.company, Brand: p.brand, Variant: p.variant, Type: p.type, Flavour: p.flavour,
    "Energy (kcal/100g)": p.energy, "Protein (g)": p.protein, "Carbs (g)": p.carbs, "Total sugars (g)": p.sugars,
    "Added sugars (g)": p.addedSugars, "Fat (g)": p.fat, "Saturated fat (g)": p.satFat, "Trans fat (g)": p.transFat,
    "Fibre (g)": p.fibre, "Sodium (mg)": p.sodium, "Pack size": p.sku, "Pack (g)": p.packGrams,
    "MRP (retailer-listed, ₹)": p.mrp, "Price per 100 g (₹)": p.pricePer100g, "Protein per ₹10 (g)": p.proteinPerRupee10,
    "Sugar level": p.sugarLevel, "Health grade": p.health?.grade ?? "", "Health points": p.health?.points ?? "",
    ...Object.fromEntries(WARN_KEYS.map((k) => [WARNINGS[k].label, p.warn[k] == null ? "" : p.warn[k] ? "Yes" : "No"])),
    ...Object.fromEntries(Object.entries(FLAGS).map(([k, l]) => [l, p.flags[k as keyof typeof FLAGS] == null ? "" : p.flags[k as keyof typeof FLAGS] ? "Yes" : "No"])),
    Ingredients: p.ingredients, "Data basis": p.dataBasis, Source: p.source, Notes: p.notes,
  }));
  const csv = Papa.unparse(data);
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `biscuits-filtered-${rows.length}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProductTable({ rows }: { rows: Product[] }) {
  const { open } = useProductDrawer();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [visibility, setVisibility] = useState<VisibilityState>(DEFAULT_HIDDEN);
  const [pickerOpen, setPickerOpen] = useState(false);
  const data = useMemo(() => rows, [rows]);

  const table = useReactTable({
    data,
    columns: COLUMNS,
    state: { sorting, columnVisibility: visibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
    autoResetPageIndex: true,
  });

  if (!rows.length) return <EmptyState title="No products match these filters.">Remove a filter or clear them all.</EmptyState>;
  const { pageIndex, pageSize } = table.getState().pagination;

  return (
    <div className="rounded-xl border border-line bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="relative">
          <button
            type="button"
            className="rounded-md border border-line px-3 py-1.5 text-sm font-medium hover:bg-soft"
            aria-expanded={pickerOpen}
            onClick={() => setPickerOpen((o) => !o)}
          >
            Columns
          </button>
          {pickerOpen && (
            <div className="absolute left-0 z-20 mt-1 grid w-72 grid-cols-2 gap-1 rounded-lg border border-line bg-card p-3 shadow-lg">
              {table.getAllLeafColumns().filter((c) => c.getCanHide()).map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="accent-accent" checked={c.getIsVisible()} onChange={c.getToggleVisibilityHandler()} />
                  {String(c.columnDef.header)}
                </label>
              ))}
            </div>
          )}
        </div>
        <button type="button" className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-on-accent hover:bg-accent-strong" onClick={() => exportCsv(table.getSortedRowModel().rows.map((r) => r.original))}>
          Export filtered CSV ({rows.length})
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line bg-soft">
                {hg.headers.map((h) => {
                  const sorted = h.column.getIsSorted();
                  const numeric = (h.column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric;
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
                      className={`whitespace-nowrap px-3 py-2 font-semibold text-muted ${numeric ? "text-right" : "text-left"}`}
                    >
                      <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <span aria-hidden className="text-xs">{sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "↕"}</span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr
                key={r.id}
                className="cursor-pointer border-b border-line last:border-0 hover:bg-accent-soft/50"
                onClick={() => open(r.original)}
                onKeyDown={(e) => e.key === "Enter" && open(r.original)}
                tabIndex={0}
                aria-label={`Open ${r.original.name}`}
              >
                {r.getVisibleCells().map((c) => {
                  const numeric = (c.column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric;
                  return (
                    <td key={c.id} className={`px-3 py-2 ${numeric ? "text-right" : ""} ${c.column.id === "name" ? "min-w-48" : "whitespace-nowrap"}`}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-sm text-muted">
        <span className="tabular">
          {pageIndex * pageSize + 1}–{Math.min(rows.length, (pageIndex + 1) * pageSize)} of {rows.length}
        </span>
        <div className="flex items-center gap-2">
          <select
            aria-label="Rows per page"
            className="rounded-md border border-line bg-card px-2 py-1"
            value={pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
          >
            {[25, 50, 100].map((n) => <option key={n} value={n}>{n} per page</option>)}
          </select>
          <button type="button" className="rounded-md border border-line px-2 py-1 disabled:opacity-40" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
            Previous
          </button>
          <button type="button" className="rounded-md border border-line px-2 py-1 disabled:opacity-40" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
