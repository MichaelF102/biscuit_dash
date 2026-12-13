# Asterix Stratcomm Biscuits Dashboard

A static, client-side dashboard for the Indian biscuits database: 446 products from 10 companies, with
filters, charts, a product gallery and table, product details, comparison and per-company pages.

React + Vite + TypeScript, Tailwind CSS, PapaParse, TanStack Table, Recharts and React Router. No backend:
the build is plain files that any static host can serve.

## Setup

```bash
npm install
npm run build:data   # CSV + images -> public/data/products.json and public/biscuit_images/ (generated, not in git)
npm run dev          # http://localhost:5173
```

Other scripts: `npm run build` (type-check and production build into `dist/`), `npm run preview` (serve
`dist/`), `npm run lint`.

## Refreshing the data

The data script reads, from the folder above this one:

| Input | Default path | Override |
|---|---|---|
| Products CSV | `../Britannia Biscuits Database - Products - with image URLs.csv` | `npm run build:data -- path/to/Products.csv` or `DATA_CSV=…` |
| Pack images | `../biscuit_images/<Image folder>/<Image file name>` | `IMAGES_DIR=…` |
| Wrong-image list | `../image_overrides.csv` (rows whose Image URL is `none` are not shown) | |

To refresh: replace the CSV (same columns), add or replace images, run `npm run build:data`, then read
`data-report.md`. It lists counts per company, products without an image, pack sizes that could not be
parsed, duplicate ids and suspicious values (for example macros over 100 g per 100 g). Values are kept as
they are and reported, not silently fixed.

Column names are matched by their header text (`Company name` or `Company`, `MRP (₹)` or `MRP`, and so
on; see `COL` in `scripts/build-data.ts`). A missing column is listed at the top of the report.

### Data rules

- A blank cell means "not found", never zero. The UI shows "No data", averages and charts leave the
  product out, and every chart says how many products it covers.
- Nutrition is per 100 g. MRP is retailer-listed and varies by city.
- Derived per product: `packGrams` (parsed from the pack size, e.g. `10 x 82.7 g (827 g)` → 827),
  `pricePer100g`, `proteinPerRupee10`, `ingredientCount`, and `sugarLevel` (UK front-of-pack thresholds
  for total sugars: low ≤ 5 g, high > 22.5 g per 100 g).
- If an image file name differs from the sheet only in punctuation or extension
  (`50-50-maskachaska.jpg` for `50-50-maska-chaska.jpg`), it is still used and listed in the report.

## Shareable views

Filters, the Explorer view and sort order, and the open product are kept in the URL query string, so a
filtered view can be shared as a link, for example
`/explorer?company=Parle|Unibic&sugars=~20&view=table` or `/?product=parle--fab-bourbon`.
The compare tray (up to 4 products) is kept in the browser's local storage.

## Deploying

See the repository README: Vercel builds from the repository root using `../vercel.json`, which runs
`npm run build:all` here (data, then app). For Netlify, set *Base directory* to `dashboard` and the build
command to `npm run build:all`; `netlify.toml` and `public/_redirects` already handle routing.

## Structure

```
scripts/build-data.ts        CSV -> products.json, image copy, data-report.md
src/lib/                     types, field labels, filters <-> URL, data and compare providers, stats
src/components/              filter sidebar, chips, gallery, table, drawer, compare tray, charts
src/pages/                   Overview, Explorer, Compare, Companies (+ company page), About data
```

## Credits

Data compiled from company websites and Indian retailers (Blinkit, Zepto, BigBasket, Swiggy Instamart,
Flipkart). Some pack images come from Open Food Facts (CC BY-SA 3.0) and are credited in each product's
details; manufacturer images remain the property of their companies.
