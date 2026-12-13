import { useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router-dom";
import { CompareContext, DataContext } from "./context";
import { applyFilters, readFilters, writeFilters, type Filters } from "./filters";
import type { Product } from "./types";

export function useData() {
  return useContext(DataContext);
}

export function useCompare() {
  return useContext(CompareContext);
}

/** Filters live in the URL. `lockCompany` pins the company (company pages). */
export function useFilters(lockCompany?: string) {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => {
    const f = readFilters(params);
    return lockCompany ? { ...f, company: [lockCompany] } : f;
  }, [params, lockCompany]);

  const setFilters = useCallback(
    (next: Filters | ((f: Filters) => Filters)) => {
      setParams(
        (cur) => {
          const base = readFilters(cur);
          const value = typeof next === "function" ? next(lockCompany ? { ...base, company: [lockCompany] } : base) : next;
          return writeFilters(cur, lockCompany ? { ...value, company: [] } : value);
        },
        { replace: true },
      );
    },
    [setParams, lockCompany],
  );

  return { filters, setFilters };
}

const NONE: Product[] = [];

export function useFiltered(lockCompany?: string) {
  const data = useData();
  const { filters, setFilters } = useFilters(lockCompany);
  const all = data.status === "ready" ? data.data.products : NONE;
  const scope = useMemo(() => (lockCompany ? all.filter((p) => p.company === lockCompany) : all), [all, lockCompany]);
  const rows = useMemo(() => applyFilters(all, filters), [all, filters]);
  return { all, scope, rows, filters, setFilters };
}

/** The product drawer is opened through ?product=<id>, so a product view can be linked. */
export function useProductDrawer() {
  const [params, setParams] = useSearchParams();
  const openId = params.get("product");
  const open = useCallback(
    (p: Product | string) =>
      setParams((cur) => {
        const n = new URLSearchParams(cur);
        n.set("product", typeof p === "string" ? p : p.id);
        return n;
      }),
    [setParams],
  );
  const close = useCallback(
    () =>
      setParams((cur) => {
        const n = new URLSearchParams(cur);
        n.delete("product");
        return n;
      }),
    [setParams],
  );
  return { openId, open, close };
}

const NARROW = "(max-width: 640px)";
const subscribeNarrow = (cb: () => void) => {
  const mq = matchMedia(NARROW);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** True on phone-sized screens; charts use it to shrink axis label space. */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => matchMedia(NARROW).matches, () => false);
}
