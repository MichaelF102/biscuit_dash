import { useEffect, useState, type ReactNode } from "react";
import { activeCount, type Filters } from "../lib/filters";
import type { Product } from "../lib/types";
import { ActiveChips } from "./ActiveChips";
import { FilterSidebar } from "./FilterSidebar";

type Props = {
  all: Product[];
  scope: Product[];
  rows: Product[];
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  hideCompany?: boolean;
  title: ReactNode;
  intro?: ReactNode;
  children: ReactNode;
};

/** Page with the shared filter sidebar (a slide-over panel below the lg breakpoint). */
export function FilteredLayout({ all, scope, rows, filters, setFilters, hideCompany, title, intro, children }: Props) {
  const [open, setOpen] = useState(false);
  const n = activeCount(hideCompany ? { ...filters, company: [] } : filters);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const sidebar = <FilterSidebar all={all} scope={scope} filters={filters} setFilters={setFilters} hideCompany={hideCompany} />;

  return (
    <div className="mx-auto flex max-w-[1500px] gap-6 px-4 py-5 sm:px-6">
      <aside className="hidden w-72 shrink-0 lg:block" aria-label="Filters">
        <div className="sticky top-[72px] max-h-[calc(100vh-88px)] overflow-y-auto pr-2">{sidebar}</div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(340px,90vw)] flex-col bg-paper shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-semibold">Filters</span>
              <button type="button" className="rounded px-2 py-1 text-sm text-accent" onClick={() => setOpen(false)}>
                Show {rows.length} products
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">{sidebar}</div>
          </div>
        </div>
      )}

      <main id="main" className="min-w-0 flex-1 space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
              {intro && <div className="text-sm text-muted">{intro}</div>}
            </div>
            <button
              type="button"
              className="rounded-md border border-line bg-card px-3 py-1.5 text-sm font-medium lg:hidden"
              onClick={() => setOpen(true)}
            >
              Filters{n ? ` (${n})` : ""}
            </button>
          </div>
          <ActiveChips filters={filters} setFilters={setFilters} hideCompany={hideCompany} />
        </div>
        {children}
      </main>
    </div>
  );
}
