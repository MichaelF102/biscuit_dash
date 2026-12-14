import { Link, useSearchParams } from "react-router-dom";
import { useFiltered } from "../lib/hooks";
import { FilteredLayout } from "../components/FilteredLayout";
import { Gallery, KpiRow } from "../components/products";
import { Insights } from "../components/Insights";
import {
  GradeByCompany, IngredientsByCompany, WarningsByCompany, NutrientByCompany, NutrientHistogram, NutrientsByType, PalmOilPie, PriceBar, SugarLevelByCompany, SugarLevelPie, TopTen,
} from "../components/charts/Charts";

export function Overview() {
  const { all, scope, rows, filters, setFilters } = useFiltered();
  const [params] = useSearchParams();
  const explore = `/explorer${params.toString() ? `?${params}` : ""}`;
  return (
    <FilteredLayout
      all={all} scope={scope} rows={rows} filters={filters} setFilters={setFilters}
      title="Indian biscuits at a glance"
      intro={`${all.length} products from 10 companies. Every chart follows the filters; click a bar or slice to filter. Nutrition is per 100 g.`}
    >
      <Insights rows={rows} />
      <KpiRow rows={rows} total={all.length} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SugarLevelPie rows={rows} setFilters={setFilters} />
        <PalmOilPie rows={rows} setFilters={setFilters} />
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        <SugarLevelByCompany rows={rows} setFilters={setFilters} />
        <NutrientByCompany rows={rows} setFilters={setFilters} />
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        <GradeByCompany rows={rows} setFilters={setFilters} />
        <WarningsByCompany rows={rows} setFilters={setFilters} />
      </div>
      <NutrientsByType rows={rows} setFilters={setFilters} />
      <div className="grid gap-4 xl:grid-cols-2">
        <PriceBar by="type" rows={rows} setFilters={setFilters} />
        <PriceBar by="company" rows={rows} setFilters={setFilters} />
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        <TopTen rows={rows} />
        <IngredientsByCompany rows={rows} setFilters={setFilters} />
      </div>
      <NutrientHistogram rows={rows} />
      <div className="flex items-center justify-between pt-2">
        <h2 className="text-lg font-semibold">Products</h2>
        <Link to={explore} className="text-sm font-medium text-accent hover:underline">
          Open in Explorer (table and export) →
        </Link>
      </div>
      <Gallery key={JSON.stringify(filters)} rows={rows} pageSize={12} />
    </FilteredLayout>
  );
}
