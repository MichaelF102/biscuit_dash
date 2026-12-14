import { Fragment } from "react";
import { Link, useParams } from "react-router-dom";
import { useData, useFiltered } from "../lib/hooks";
import { companyColor, companyLabel } from "../lib/companies";
import { fmt } from "../lib/fields";
import { groupBy, mean, values } from "../lib/stats";
import { FilteredLayout } from "../components/FilteredLayout";
import { Gallery, KpiRow, ProductImage } from "../components/products";
import { GradeByCompany, IngredientsByCompany, WarningsByCompany, NutrientHistogram, NutrientsByType, PalmOilPie, PriceBar, SugarLevelPie, TopTen } from "../components/charts/Charts";
import { Insights } from "../components/Insights";
import { Card, EmptyState } from "../components/ui";
import { GradeLetter } from "../components/health";
import { averageGrade, WARN_KEYS, WARNINGS } from "../lib/health";

export function Companies() {
  const data = useData();
  if (data.status !== "ready") return null;
  const byCo = groupBy(data.data.products, (p) => p.company);
  return (
    <div className="mx-auto max-w-[1300px] space-y-4 px-4 py-5 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold">Companies</h1>
        <p className="text-sm text-muted">Averages use only products with data (n shown). Nutrition is per 100 g.</p>
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        <GradeByCompany rows={data.data.products} />
        <WarningsByCompany rows={data.data.products} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.companies.map((c) => {
          const ps = byCo.get(c)!;
          const energy = values(ps, "energy");
          const sugars = values(ps, "sugars");
          const brands = new Set(ps.map((p) => p.brand)).size;
          const pics = ps.filter((p) => p.hasImage).slice(0, 3);
          const grade = averageGrade(ps);
          return (
            <Link
              key={c}
              to={`/companies/${ps[0].companySlug}`}
              className="group overflow-hidden rounded-xl border border-line bg-card hover:shadow-md"
            >
              <div className="grid grid-cols-3 gap-px border-b border-line bg-line">
                {pics.map((p) => <ProductImage key={p.id} product={p} zoomable />)}
                {Array.from({ length: 3 - pics.length }, (_, i) => <div key={i} className="aspect-[4/3] bg-soft" />)}
              </div>
              <div className="space-y-2 p-4">
                <div className="flex items-center gap-2">
                  <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: companyColor(c) }} />
                  <h2 className="flex-1 text-lg font-semibold group-hover:text-accent">{companyLabel(c)}</h2>
                  {grade && <GradeLetter grade={grade.grade} title={`Average health grade ${grade.grade} (${grade.points.toFixed(1)} points, n=${grade.n})`} />}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted">Products</dt><dd className="text-right tabular">{ps.length}</dd>
                  <dt className="text-muted">Brands</dt><dd className="text-right tabular">{brands}</dd>
                  <dt className="text-muted">Avg energy</dt><dd className="text-right tabular">{energy.length ? `${fmt(mean(energy), "energy")} (n=${energy.length})` : "No data"}</dd>
                  <dt className="text-muted">Avg sugar %</dt><dd className="text-right tabular">{sugars.length ? `${fmt(mean(sugars), "sugars")} (n=${sugars.length})` : "No data"}</dd>
                  <dt className="text-muted">Avg grade</dt><dd className="text-right tabular">{grade ? `${grade.grade}, ${grade.points.toFixed(1)} pts (n=${grade.n})` : "No data"}</dd>
                  {WARN_KEYS.map((k) => {
                    const known = ps.filter((p) => p.warn[k] != null);
                    return (
                      <Fragment key={k}>
                        <dt className="text-muted">{WARNINGS[k].label}</dt>
                        <dd className="text-right tabular">{known.length ? `${known.filter((p) => p.warn[k]).length} of ${known.length}` : "No data"}</dd>
                      </Fragment>
                    );
                  })}
                  <dt className="text-muted">With image</dt><dd className="text-right tabular">{ps.filter((p) => p.hasImage).length}</dd>
                </dl>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function CompanyPage() {
  const { slug } = useParams();
  const data = useData();
  const company = data.status === "ready" ? data.data.products.find((p) => p.companySlug === slug)?.company : undefined;
  const { all, scope, rows, filters, setFilters } = useFiltered(company);
  if (data.status !== "ready") return null;
  if (!company)
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState title="Company not found."><Link className="text-accent underline" to="/companies">All companies</Link></EmptyState>
      </div>
    );
  const brands = groupBy(rows, (p) => p.brand);
  return (
    <FilteredLayout
      all={all} scope={scope} rows={rows} filters={filters} setFilters={setFilters} hideCompany
      title={
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-4 w-4 rounded-full" style={{ background: companyColor(company) }} />
          {companyLabel(company)}
        </span>
      }
      intro={<><Link to="/companies" className="text-accent hover:underline">Companies</Link> · {scope.length} products, {new Set(scope.map((p) => p.brand)).size === 1 ? "1 brand" : `${new Set(scope.map((p) => p.brand)).size} brands`}</>}
    >
      <Insights rows={rows} />
      <KpiRow rows={rows} total={scope.length} />
      <Card title="Brands" subtitle="Click a brand to filter.">
        <div className="flex flex-wrap gap-1.5">
          {[...brands.entries()].sort((a, b) => b[1].length - a[1].length).map(([b, ps]) => {
            const on = filters.brand.includes(b);
            return (
              <button
                key={b}
                type="button"
                aria-pressed={on}
                className={`rounded-full border px-2.5 py-0.5 text-sm ${on ? "border-accent bg-accent text-on-accent" : "border-line bg-soft hover:border-accent"}`}
                onClick={() => setFilters((f) => ({ ...f, brand: on ? f.brand.filter((x) => x !== b) : [...f.brand, b] }))}
              >
                {b} <span className={on ? "text-on-accent/80" : "text-faint"}>{ps.length}</span>
              </button>
            );
          })}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <SugarLevelPie rows={rows} setFilters={setFilters} />
        <PalmOilPie rows={rows} setFilters={setFilters} />
      </div>
      <WarningsByCompany rows={rows} setFilters={setFilters} />
      <NutrientsByType rows={rows} setFilters={setFilters} />
      <div className="grid gap-4 2xl:grid-cols-2">
        <TopTen rows={rows} />
        <PriceBar by="type" rows={rows} setFilters={setFilters} />
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        <IngredientsByCompany rows={rows} />
        <NutrientHistogram rows={rows} />
      </div>
      <h2 className="pt-2 text-lg font-semibold">Products</h2>
      <Gallery key={JSON.stringify(filters)} rows={rows} />
    </FilteredLayout>
  );
}
