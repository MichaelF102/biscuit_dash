import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { CompareContext, DataContext, type DataState } from "./context";
import { setCompanyOrder } from "./companies";
import type { Dataset } from "./types";
import { health, warnings } from "./health";

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DataState>({ status: "loading" });

  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}data/products.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`products.json: HTTP ${r.status}. Run "npm run build:data" first.`);
        return r.json() as Promise<Dataset>;
      })
      .then((data) => {
        if (!alive) return;
        for (const p of data.products) {
          p.health = health(p);
          p.warn = warnings(p);
        }
        const sizes = new Map<string, number>();
        for (const p of data.products) sizes.set(p.company, (sizes.get(p.company) ?? 0) + 1);
        const companies = [...sizes.keys()].sort((a, b) => sizes.get(b)! - sizes.get(a)! || a.localeCompare(b));
        setCompanyOrder(companies);
        setState({ status: "ready", data, byId: new Map(data.products.map((p) => [p.id, p])), companies });
      })
      .catch((e: Error) => alive && setState({ status: "error", message: e.message }));
    return () => {
      alive = false;
    };
  }, []);

  return <DataContext.Provider value={state}>{children}</DataContext.Provider>;
}

const KEY = "biscuits.compare";
const MAX = 4;

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function CompareProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {
      /* storage unavailable: the tray still works for this visit */
    }
  }, [ids]);

  const toggle = useCallback(
    (id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX ? cur : [...cur, id])),
    [],
  );
  const remove = useCallback((id: string) => setIds((cur) => cur.filter((x) => x !== id)), []);
  const clear = useCallback(() => setIds([]), []);
  const value = useMemo(() => ({ ids, toggle, remove, clear, max: MAX }), [ids, toggle, remove, clear]);

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}
