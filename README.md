# Asterix Stratcomm Biscuits Dashboard

An interactive dashboard of **446 biscuits and cookies from 10 companies sold in India**: nutrition per
100 g, **sugar as a % of the biscuit's weight**, ingredients, pack sizes, prices and pack images.

- **Overview**: key insights and bar/pie charts that follow the filters (click a bar or slice to filter)
- **Explorer**: gallery or sortable table, CSV export, sort by sugar %, energy, protein or price
- **Compare**: up to four products side by side
- **Companies**: per-company pages with brands and charts
- **Filters**: company, type, sugar (level, sugar %, added sugar %, sugar-free claims, sweeteners),
  nutrition, price and ingredients; every view is a shareable link
- **Themes**: light, dark or system mode and five colour themes; works on phones

It is a static site (React, TypeScript, Vite, Tailwind CSS, Recharts) with no server or database.

## Repository layout

```
Britannia Biscuits Database - Products - with image URLs.csv   the product data (source of truth)
biscuit_images/<company>/                                      pack images, named as in the CSV
image_overrides.csv                                            image files known to be wrong ("none")
dashboard/                                                     the web app (see dashboard/README.md)
download_biscuit_images.py                                     script that fetched the first images
reports/                                                       per-company image download reports
vercel.json                                                    Vercel build and routing settings
```

`dashboard/public/data/` and `dashboard/public/biscuit_images/` are generated from the CSV and images by
`npm run build:data`, so they are not committed.

## Run locally

Needs Node.js 22 (see `.nvmrc`).

```bash
cd dashboard
npm install
npm run build:data   # CSV + images -> public/data/products.json and public/biscuit_images/
npm run dev          # http://localhost:5173
```

## Deploy on Vercel

1. In Vercel, choose **Add New → Project** and import this GitHub repository.
2. **Root Directory** can be the repository root or `dashboard` (Vercel's suggestion); both work.
   `vercel.json` (root) and `dashboard/vercel.json` make Vercel build the data from the CSV and images
   first (`npm run build:all`), then the app, with client-side routing and caching headers. Leave the
   other build settings at their defaults; the files override them.
3. Click **Deploy**. Every push to `main` redeploys.

## Updating the data

1. Edit the CSV (keep the column names) and add or replace images in `biscuit_images/<company>/`,
   named as in the CSV's `Image file name` column.
2. Run `npm run build:data` in `dashboard/` and read `dashboard/data-report.md` for problems.
3. Commit and push; Vercel rebuilds the site.

Image credits: manufacturer websites (property of their companies), Open Food Facts (CC BY-SA 3.0) and
photos added manually. Nutrition and prices come from company sites and Indian retailers and can be out
of date; check the pack.
