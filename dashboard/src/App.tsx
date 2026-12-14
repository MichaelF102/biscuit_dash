import { useEffect, useState } from "react";
import { BrowserRouter, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { CompareProvider, DataProvider } from "./lib/providers";
import { useCompare, useData } from "./lib/hooks";
import { ProductDrawer } from "./components/ProductDrawer";
import { CompareTray } from "./components/CompareTray";
import { Overview } from "./pages/Overview";
import { Explorer } from "./pages/Explorer";
import { Compare } from "./pages/Compare";
import { Companies, CompanyPage } from "./pages/Companies";
import { About } from "./pages/About";
import { Value } from "./pages/Value";
import { ThemeControls } from "./components/ThemeControls";

const NAV = [
  { to: "/", label: "Overview", end: true },
  { to: "/explorer", label: "Explorer" },
  { to: "/value", label: "Value" },
  { to: "/compare", label: "Compare" },
  { to: "/companies", label: "Companies" },
  { to: "/about", label: "About" },
];

function Header() {
  const compare = useCompare();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${isActive ? "bg-accent-soft text-accent" : "text-muted hover:bg-soft hover:text-ink"}`;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1500px] items-center justify-between gap-4 px-4 sm:px-6">
        <NavLink to="/" className="flex min-w-0 items-center gap-2 font-semibold text-ink" aria-label="Asterix Stratcomm Biscuits Dashboard, home">
          <svg aria-hidden width="26" height="26" viewBox="0 0 100 100" className="shrink-0">
            <circle cx="50" cy="50" r="44" fill="#c8893b" />
            <circle cx="35" cy="38" r="6" fill="#7a4a14" /><circle cx="62" cy="32" r="6" fill="#7a4a14" />
            <circle cx="58" cy="64" r="6" fill="#7a4a14" /><circle cx="32" cy="64" r="5" fill="#7a4a14" />
          </svg>
          {/* full name; on phones it wraps onto two short lines */}
          <span className="min-w-0 text-sm leading-tight sm:text-base">
            <span className="block sm:inline">Asterix Stratcomm</span> <span className="block text-muted sm:inline sm:text-ink">Biscuits Dashboard</span>
          </span>
        </NavLink>
        <div className="flex items-center gap-2">
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={link}>
                {n.label}
                {n.to === "/compare" && compare.ids.length > 0 && <span className="ml-1 rounded-full bg-accent px-1.5 text-xs text-on-accent">{compare.ids.length}</span>}
              </NavLink>
            ))}
          </nav>
          <ThemeControls />
          <button type="button" className="rounded-md border border-line px-3 py-1.5 text-sm lg:hidden" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            Menu
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Main" className="flex flex-col gap-1 border-t border-line px-4 py-2 lg:hidden">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={link}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}

function Body() {
  const data = useData();
  const compare = useCompare();
  if (data.status === "loading")
    return (
      <div className="mx-auto max-w-[1500px] space-y-4 px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading">
        <div className="h-8 w-64 animate-pulse rounded bg-soft" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-soft" />)}</div>
        <div className="h-80 animate-pulse rounded-xl bg-soft" />
      </div>
    );
  if (data.status === "error")
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <p className="font-semibold">The product data could not be loaded.</p>
        <p className="mt-1 text-sm text-muted">{data.message}</p>
      </div>
    );
  return (
    <div className={compare.ids.length ? "pb-16" : ""}>
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/explorer" element={<Explorer />} />
        <Route path="/value" element={<Value />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/companies" element={<Companies />} />
        <Route path="/companies/:slug" element={<CompanyPage />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<div className="px-4 py-12 text-center text-muted">Page not found.</div>} />
      </Routes>
      <ProductDrawer />
      <CompareTray />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DataProvider>
        <CompareProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">
            Skip to content
          </a>
          <Header />
          <Body />
        </CompareProvider>
      </DataProvider>
    </BrowserRouter>
  );
}
