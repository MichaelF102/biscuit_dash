import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useData } from "../lib/hooks";
import { COVERAGE } from "../lib/fields";
import { Card } from "../components/ui";
import { CoverageBars } from "../components/charts/Charts";

const SECTIONS = [
  { id: "start", label: "Quick start" },
  { id: "pages", label: "Pages" },
  { id: "filters", label: "Filters" },
  { id: "details", label: "Product details" },
  { id: "compare", label: "Comparing" },
  { id: "tips", label: "Tips" },
  { id: "numbers", label: "Reading the numbers" },
  { id: "data", label: "Data and sources" },
  { id: "built", label: "How it is built" },
];

/** Card with an anchor so the table of contents can jump to it. */
function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-20">
      <Card title={title} subtitle={subtitle}>{children}</Card>
    </div>
  );
}

function Items({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">{children}</ul>;
}

function PageCard({ to, name, children }: { to: string; name: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-paper p-3">
      <Link to={to} className="font-semibold text-accent hover:underline">{name}</Link>
      <div className="mt-1 text-sm leading-relaxed text-muted">{children}</div>
    </div>
  );
}

export function About() {
  const data = useData();
  if (data.status !== "ready") return null;
  const ps = data.data.products;
  const off = ps.filter((p) => p.imageCredit?.startsWith("Open Food Facts")).length;
  const maker = ps.filter((p) => p.imageCredit === "Manufacturer website").length;
  const manual = ps.filter((p) => p.imageCredit === "Added manually").length;
  const basis = new Map<string, number>();
  for (const p of ps) basis.set(p.dataBasis ?? "Unknown", (basis.get(p.dataBasis ?? "Unknown") ?? 0) + 1);
  const built = new Date(data.data.generatedAt);
  const withSugar = ps.filter((p) => p.sugars != null).length;

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold">About this dashboard</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          The Asterix Stratcomm Biscuits Dashboard lets you look up, filter and compare {ps.length} biscuits and cookies from{" "}
          {data.companies.length} companies sold in India: nutrition per 100 g, sugar as a share of the biscuit, ingredients,
          pack sizes, prices and pack images. Data last built on{" "}
          <strong>{built.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</strong>.
        </p>
      </div>

      <nav aria-label="On this page" className="rounded-xl border border-line bg-card p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">On this page</p>
        <ul className="flex flex-wrap gap-1.5">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="inline-block rounded-full border border-line bg-soft px-2.5 py-0.5 text-sm hover:border-accent hover:text-accent">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <Section id="start" title="Quick start" subtitle="Four steps cover most questions.">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>Open <Link to="/" className="text-accent underline">Overview</Link> for the big picture: key insights, sugar and palm oil, prices and top 10 lists.</li>
          <li>Narrow it down with the <strong>Filters</strong> on the left, for example one company, “Cream” biscuits or “Low” sugar. Every number and chart updates at once.</li>
          <li>Switch to <Link to="/explorer" className="text-accent underline">Explorer</Link> to see the matching products as pictures or a table, sorted how you like.</li>
          <li>Click a product for its full details, or tick <strong>Compare</strong> on up to four products and open the <Link to="/compare" className="text-accent underline">Compare</Link> page.</li>
        </ol>
      </Section>

      <Section id="pages" title="Pages" subtitle="The menu at the top switches between them.">
        <div className="grid gap-3 sm:grid-cols-2">
          <PageCard to="/" name="Overview">
            Key insights written from the current filters, summary figures (products, companies, average energy, average sugar %,
            nutrition coverage) and charts: sugar levels, palm oil, sugar level by company, nutrients by company and biscuit type,
            price per 100 g, top 10 lists, ingredients by company and the spread of any nutrient.{" "}
            <strong>Click a bar or slice to filter by it.</strong>
          </PageCard>
          <PageCard to="/explorer" name="Explorer">
            Every product that matches the filters. <strong>Gallery</strong> shows pack images with energy, sugar % and protein;{" "}
            <strong>Table</strong> shows all values, with sortable columns, a <em>Columns</em> menu to show or hide fields, 25/50/100
            rows per page and <em>Export filtered CSV</em>. Sort by company, name, lowest energy, lowest or highest sugar %,
            most protein, best health grade or cheapest per 100 g. The table has <em>Grade</em> and <em>High in</em> columns.
          </PageCard>
          <PageCard to="/value" name="Value">
            Value for money from MRP and pack size: a ranked list (cheapest per 100 g, most protein per ₹10, cheapest not high in sugar,
            cheapest with grade A–C), sugar, protein and health score across budget, mid and premium price bands, and a chart of
            which companies’ products lack an MRP.
          </PageCard>
          <PageCard to="/compare" name="Compare">
            Up to four products side by side: a bar chart of the main nutrients and a table of every value, including price.
            Your choice is remembered in this browser.
          </PageCard>
          <PageCard to="/companies" name="Companies">
            Health grade and warning charts that compare the companies, then one card per company with product count, brands, average energy and sugar %, average health grade and warning counts. Open a company to see its brands (click one
            to filter), its own charts and its products, with the same filters as everywhere else.
          </PageCard>
        </div>
      </Section>

      <Section id="filters" title="Filters" subtitle="The sidebar on Overview, Explorer and company pages. On a phone, tap the Filters button.">
        <Items>
          <li><strong>Search</strong> looks in company, brand, variant, flavour, type and ingredients. Several words must all match.</li>
          <li><strong>Company</strong> and <strong>Biscuit type</strong> (Cookies, Cream, Crackers, Sweet &amp; Salted, Digestive, Marie, Milk, Glucose, Others).</li>
          <li>
            <strong>Sugar</strong>: sugar level (low, medium, high), sliders for <em>Sugar %</em> and <em>Added sugar %</em>, and
            “show only” options: sugar-free claim in the name, contains sweeteners, mostly added sugar (90% or more of the sugar is
            added), with sugar data.
          </li>
          <li><strong>Brand</strong>, <strong>Detailed type</strong> and <strong>Flavour</strong>: long lists with a find box.</li>
          <li><strong>Nutrition and price</strong>: sliders for energy, protein, fat, sodium, price per 100 g and MRP. Drag the ends or type exact numbers.</li>
          <li><strong>Health grade and warnings</strong>: grades A–E, and products high in sugar, saturated fat or sodium (or with no warnings).</li>
          <li><strong>Ingredient search</strong>: find or exclude products by what the full ingredient list says. Ready-made searches cover hydrogenated fat, palm oil, tartrazine (INS 102), sunset yellow, caramel colour, maltitol, sucralose, invert syrup, MSG, soy/lecithin and artificial flavour; or type any word or INS number. Matches are highlighted in the product details.</li>
          <li><strong>Ingredients</strong>: for each ingredient (palm oil, whole grain, nuts, added colour and so on) choose Any, With or Without.</li>
          <li><strong>Data basis</strong> and <strong>Show only</strong>: where the figures came from; products with or without an image, with nutrition data or with a price.</li>
        </Items>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The number beside each option says how many products you would get if you ticked it. Active filters appear as chips above
          the results: click a chip to remove it, or use <strong>Reset filters</strong> to clear everything. Filters of different kinds
          combine (company <em>and</em> type); ticking several options in one list widens the match (Parle <em>or</em> Britannia).
        </p>
      </Section>

      <Section id="details" title="Product details" subtitle="Click any product card, table row or top-10 bar.">
        <Items>
          <li>A large pack image with its source.</li>
          <li>Pack size, retailer-listed MRP, price per 100 g and sugar level.</li>
          <li>The <strong>health grade</strong> on an A–E scale and any <strong>front-of-pack warnings</strong>, with the rule behind each.</li>
          <li><strong>Healthier swaps</strong>: up to three biscuits of the same type with at least 1 g less sugar or saturated fat per 100 g and no worse a grade. Click one to open it.</li>
          <li>A <strong>sugar box</strong>: sugar as % of the biscuit, grams per 100 g, teaspoons and added sugar.</li>
          <li>The full nutrition table per 100 g, the ingredient list with its flags, the data source and notes.</li>
          <li><strong>Add to compare</strong> at the top. Close with the × button, the Esc key or by clicking outside.</li>
        </Items>
      </Section>

      <Section id="compare" title="Comparing products">
        <Items>
          <li>Tick <strong>Compare</strong> on a card, or use <strong>Add to compare</strong> in the details. Up to four products.</li>
          <li>A bar at the bottom of the screen shows what you have picked, with a link to the Compare page. The menu shows the count.</li>
          <li>Remove one product or <em>Clear all</em> on the Compare page.</li>
        </Items>
      </Section>

      <Section id="tips" title="Tips">
        <Items>
          <li><strong>Share a view.</strong> Filters, sort, view and the open product are all in the page address, so copying the link shares exactly what you see.</li>
          <li><strong>Charts are filters.</strong> Clicking a slice or bar on Overview applies it as a filter; clicking a top-10 bar opens that product.</li>
          <li><strong>Themes.</strong> The moon/sun button at the top right switches light and dark. The palette button next to it picks Light, Dark or System mode and a colour theme: Biscuit, Forest, Ocean, Berry or Slate. Both are remembered in this browser.</li>
          <li><strong>Export.</strong> In Explorer’s table, <em>Export filtered CSV</em> downloads just the products currently shown.</li>
          <li><strong>Check “n”.</strong> Charts and averages say how many products they are based on. A small n means treat the result with care.</li>
        </Items>
      </Section>

      <Section id="numbers" title="Reading the numbers">
        <Items>
          <li><strong>Sugar %</strong> is the share of the biscuit’s weight that is sugar: grams of total sugars in 100 g of biscuit (20 g in 100 g = 20%). All {withSugar} sugar values come from per-100 g nutrition tables; per-serving tables were not used.</li>
          <li><strong>Percentages on packs are different.</strong> A pack’s “%” is usually the share of a daily allowance (RDA or GDA) in one serving of a few biscuits, so it looks much smaller than the share of the biscuit that is sugar. Compare biscuits by Sugar % here, or by the “per 100 g” column on the pack.</li>
          <li><strong>Sugar levels</strong> follow the UK front-of-pack thresholds: low ≤ 5%, medium 5–22.5%, high &gt; 22.5%.</li>
          <li>
            <strong>Health grade</strong> follows the Nutri-Score (2017) model for solid foods: 0–10 points each for energy, sugars,
            saturated fat and sodium, minus 0–5 each for fibre and protein (protein does not count when the bad points reach 11).
            Fruit, vegetable and nut content is not known and scores 0. Grades: A ≤ −1, B 0–2, C 3–10, D 11–18, E ≥ 19. A grade needs energy,
            sugar, saturated fat and sodium; when fibre or protein is missing it counts as 0 and the grade is marked with *. It is an
            independent estimate, not a grade printed by the maker. A company’s average grade is the grade of its mean points.
          </li>
          <li>
            <strong>Front-of-pack warnings</strong> use the energy-share approach of FSSAI’s draft front-of-pack rules and the WHO/PAHO
            nutrient profile: high in sugar when sugar gives more than 10% of the energy, high in saturated fat when saturated fat gives
            more than 10%, high in sodium above 1 mg per kcal. FSSAI has not finalised its thresholds, so treat these as indicative.
          </li>
          <li><strong>Blank means not found, never zero.</strong> Products without a value are left out of averages and charts.</li>
          <li><strong>Prices vary.</strong> MRP is as listed by a retailer and differs by city, pack and date. Price per 100 g is MRP ÷ pack size.</li>
          <li><strong>Biscuit types</strong> are grouped from the retailer’s type and, for Sweet &amp; Salted and Milk, the flavour. Sweet-and-salty crackers (such as Krackjack) count as Sweet &amp; Salted; plain salted crackers stay Crackers.</li>
          <li><strong>Ingredient flags</strong> (palm oil, nuts and so on) are read from the ingredient list and exist only where one was found.</li>
          <li><strong>Check the pack.</strong> Recipes and labels change, and retailer listings can be out of date or wrong.</li>
        </Items>
      </Section>

      <Section id="data" title="Data and sources">
        <Items>
          <li>Company websites: product lists, pack images and, where given, nutrition.</li>
          <li>Indian retailers (Blinkit, Zepto, BigBasket, Swiggy Instamart, Flipkart): nutrition panels, ingredients, MRP and pack sizes.</li>
          <li>
            Open Food Facts for some pack images and a few nutrition values. These images are user-contributed and licensed{" "}
            <a className="text-accent underline" href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>,
            and each is credited in the product details.
          </li>
        </Items>
        <p className="mt-3 text-sm text-muted">
          Images: {maker} from manufacturer websites, {off} from Open Food Facts, {manual} added manually
          {ps.length - maker - off - manual > 0 ? `, ${ps.length - maker - off - manual} without an image` : ""}. Manufacturer images remain the property of their companies.
          The list is not exhaustive: each company sells more products and pack sizes than are listed here.
        </p>

        <h3 className="mt-4 mb-1 text-sm font-semibold">How much data each field has</h3>
        <table className="w-full text-sm">
          <tbody>
            {COVERAGE.map((c) => {
              const n = ps.filter(c.has).length;
              return (
                <tr key={c.key} className="border-b border-line last:border-0">
                  <th scope="row" className="py-1.5 text-left font-normal text-muted">{c.label}</th>
                  <td className="py-1.5 text-right tabular">{n} of {ps.length}</td>
                  <td className="w-40 py-1.5 pl-3">
                    <div className="h-2 rounded bg-soft"><div className="h-2 rounded bg-accent" style={{ width: `${(n / ps.length) * 100}%` }} /></div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h3 className="mt-4 mb-1 text-sm font-semibold">Data basis</h3>
        <ul className="text-sm text-muted">
          {[...basis.entries()].sort((a, b) => b[1] - a[1]).map(([b, n]) => <li key={b}>{b}: {n}</li>)}
        </ul>
        <p className="mt-2 text-xs text-faint">“Name only” means the product is listed, but no nutrition panel was found for it.</p>
      </Section>

      <CoverageBars rows={ps} />

      <Section id="built" title="How it is built" subtitle="For whoever maintains the dashboard.">
        <Items>
          <li><strong>Source data:</strong> one CSV of products (<code className="rounded bg-soft px-1 text-xs">{data.data.source}</code>) and pack images in <code className="rounded bg-soft px-1 text-xs">biscuit_images/&lt;company&gt;/</code>.</li>
          <li><strong>Build step:</strong> <code className="rounded bg-soft px-1 text-xs">npm run build:data</code> reads the CSV, works out sugar levels, biscuit types, price per 100 g and ingredient flags, copies the images and writes <code className="rounded bg-soft px-1 text-xs">public/data/products.json</code> plus a data-quality report. Run it after changing the CSV or adding images.</li>
          <li><strong>Wrong images:</strong> list a file name with “none” in <code className="rounded bg-soft px-1 text-xs">image_overrides.csv</code> to hide it.</li>
          <li><strong>App:</strong> React and TypeScript, built with Vite, styled with Tailwind CSS, charts by Recharts and the table by TanStack Table. It runs in the browser with no server or database; <code className="rounded bg-soft px-1 text-xs">npm run dev</code> to work on it, <code className="rounded bg-soft px-1 text-xs">npm run build</code> for a static site.</li>
          <li><strong>Accessibility:</strong> colour-blind-safe palette, every chart labelled in text, keyboard focus outlines and a skip-to-content link.</li>
        </Items>
      </Section>
    </div>
  );
}
