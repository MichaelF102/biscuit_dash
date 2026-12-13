import type { ReactNode } from "react";
import { companyColor, companyLabel } from "../lib/companies";

export function Card({ title, subtitle, actions, children, className = "" }: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-line bg-card p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold text-ink">{title}</h2>}
            {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

/** "n of N products have this data" caption under every chart. */
export function Coverage({ n, total, what = "this data" }: { n: number; total: number; what?: string }) {
  return (
    <p className="mt-2 text-xs text-muted tabular">
      {n} of {total} products shown have {what}.
      {total > 0 && n < total && " Products without it are left out, not counted as zero."}
    </p>
  );
}

export function CompanyBadge({ company, small = false }: { company: string; small?: boolean }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full bg-soft font-medium text-ink ${small ? "px-2 py-0.5 text-xs" : "px-2.5 py-0.5 text-sm"}`}>
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: companyColor(company) }} />
      <span className="truncate">{companyLabel(company)}</span>
    </span>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-muted">
      <span>{label}</span>
      <select
        className="rounded-md border border-line bg-card px-2 py-1 text-sm text-ink"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Button({ children, onClick, variant = "plain", disabled, title, type = "button" }: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "plain" | "primary" | "ghost";
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
}) {
  const styles = {
    plain: "border border-line bg-card text-ink hover:bg-soft",
    primary: "bg-accent text-on-accent hover:bg-accent-strong",
    ghost: "text-accent hover:bg-accent-soft",
  }[variant];
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-card px-6 py-12 text-center">
      <p className="font-medium text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function NoData({ text = "No data" }: { text?: string }) {
  return <span className="text-faint italic">{text}</span>;
}
