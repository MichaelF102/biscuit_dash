import { Link, useLocation } from "react-router-dom";
import { useCompare, useData } from "../lib/hooks";

/** Sticky bar listing the products picked for comparison (up to 4). */
export function CompareTray() {
  const compare = useCompare();
  const data = useData();
  const loc = useLocation();
  if (!compare.ids.length || data.status !== "ready" || loc.pathname === "/compare") return null;
  const items = compare.ids.map((id) => data.byId.get(id)).filter((p) => p != null);
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)] border-t border-line bg-card/95 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
        <span className="text-sm font-semibold">Compare ({items.length}/{compare.max})</span>
        <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {items.map((p) => (
            <li key={p.id} className="inline-flex max-w-[16rem] items-center gap-1 rounded-full bg-soft px-2.5 py-0.5 text-sm">
              <span className="truncate">{p.name}</span>
              <button type="button" aria-label={`Remove ${p.name} from compare`} className="text-accent" onClick={() => compare.remove(p.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="text-sm text-muted hover:underline" onClick={compare.clear}>
          Clear
        </button>
        <Link to="/compare" className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-on-accent hover:bg-accent-strong">
          Compare
        </Link>
      </div>
    </div>
  );
}
