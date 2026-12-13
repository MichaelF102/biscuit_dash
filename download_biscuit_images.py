#!/usr/bin/env python3
"""Download front-of-pack images for the Britannia Biscuits Database, company by company.

Usage:
  python3 download_biscuit_images.py Products.csv [output_folder] [--company parle] [--list]

  --company X   only rows whose Image folder or Company name contains X (e.g. parle, bisk-farm,
                "Mrs Bector"). Run it once per company.
  --list        print the companies, their row counts and source order, then stop.

Two sources are tried, maker site first (see SOURCE_ORDER):
  site  the manufacturer's own website. Every maker page that any row of the company links to in
        its Source column forms a catalogue; each <img> in it is matched on alt text / file name.
        A product page (URL used by one row only) also offers its og:image for that row.
  off   Open Food Facts, through search.openfoodfacts.org (the old cgi/search.pl now needs an
        account), searched by company + brand + variant.
Retailer sites (BigBasket, Blinkit, Zepto, Flipkart, Swiggy) are never fetched.

Outputs:
  <output>/<Image folder>/<Image file name>      the image
  reports/<Image folder>_report.csv              one row per product: status, score, source, URL
  <csv name> - with image URLs.csv               the sheet with the Image URL column filled in;
                                                 updated after every run, so it covers all
                                                 companies run so far.
Fixing matches by hand: add rows to image_overrides.csv (columns: Image file name, Image URL).
Give a URL to download that image instead, or the word none to delete a wrong match and leave
the row empty. Overrides are applied on the next run of that company.

Re-running is safe: images already on disk are skipped. Needs: pip install requests pillow
(Pillow converts PNG/WebP downloads to JPEG so files match their .jpg names; without it they are
saved as downloaded.)

Licences: Open Food Facts images are CC BY-SA 3.0 (credit openfoodfacts.org); images from a
manufacturer's site belong to that manufacturer. The report's Source column says which is which.
"""
import argparse
import csv
import math
import os
import re
import sys
import time
from collections import Counter
from html.parser import HTMLParser
from urllib.parse import parse_qs, urljoin, urlparse

import requests

OFF_SEARCH = "https://search.openfoodfacts.org/search"
HEADERS = {
    "User-Agent": "BiscuitDatabaseImageFetcher/2.0 (personal dashboard project)",
    "Accept-Language": "en-IN,en;q=0.9",
}
OFF_PAUSE = 6.0   # stay under Open Food Facts' 10 searches a minute
SITE_PAUSE = 1.5  # be gentle with manufacturer sites
MIN_SCORE = 0.6
GOOD_SCORE = 0.8
MIN_BYTES = 4000
OVERRIDES = "image_overrides.csv"  # smaller files are icons or placeholders

# Manufacturer domains per Image folder; the row's Source must be on one of these to use "site".
MAKER_DOMAINS = {
    "britannia-industries": ["britannia.co.in"],
    "parle": ["parleproducts.com"],
    "bisk-farm": ["biskfarm.com"],
    "anmol": ["anmolindustries.com"],
    "dukes": ["dukesindia.com"],
    "mrs-bector-s": ["cremica.in", "mrsbectors.com"],
    "itc": ["itcportal.com", "sunfeast.in"],
    "priyagold": ["priyagold.com"],
    "unibic": ["unibicfoods.com"],
    "patanjali": ["patanjalifoods.com", "patanjaliayurved.net"],
}
# Maker-site images are clean pack shots; Open Food Facts ones are often phone photos, so the
# maker's site goes first everywhere. Override per Image folder here if needed.
SOURCE_ORDER = {"unibic": ["site"]}
# Maker pages to search besides those the rows link to (e.g. a range page no row cites).
EXTRA_PAGES = {
    "unibic": ["https://unibicfoods.com/cookies"],
    "priyagold": ["https://priyagold.com/biscuits.php", "https://priyagold.com/cookies.php"],
}
# Sites whose product cards name the product in a heading below the image.
HEADING_CAPTIONS = {"priyagold.com"}
# Names a company's products carry on Open Food Facts when they differ from the company's.
MAKER_ALIAS = {"itc": "Sunfeast", "mrs-bector-s": "Cremica"}
DEFAULT_ORDER = ["site", "off"]

STOP = {
    "biscuit", "biscuits", "cookie", "cookies", "cracker", "crackers", "g", "gm", "gms", "kg",
    "pack", "packs", "of", "and", "the", "with", "x", "pouch", "box", "jar", "new", "india",
    "jpg", "jpeg", "png", "webp", "img", "image", "images", "product", "products", "wp",
    "content", "uploads", "scaled", "front", "pk",
}
BAD_IMG = re.compile(r"logo|icon|favicon|banner|bnr|bann|sprite|placeholder|loader|social|payment|"
                     r"blinkit|bigbasket|zepto|swiggy|instamart|amazon|flipkart|jiomart|buy[-_]?now", re.I)


SYNONYMS = {"chocolate": "choco", "chocolatey": "choco", "crunch": "krunch", "illaichi": "elaichi",
            "ilaichi": "elaichi", "cheese": "cheeze", "creme": "cream", "crème": "cream", "creamy": "cream",
            "biscut": "biscuit", "sunfest": "sunfeast", "moms": "mom", "multigrain": "grain", "ragi": "ragi", "raagi": "ragi"}


def norm(word):
    word = SYNONYMS.get(word, word)
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        word = SYNONYMS.get(word[:-1], word[:-1])  # stars -> star, almonds -> almond
    return word


def tokens(text):
    words = [norm(w) for w in re.findall(r"[a-zà-ÿ0-9]+", (text or "").lower())]
    # keep short numbers ("7 Grain", "50-50"), drop pack sizes and years
    return {w for w in words if w not in STOP and not (w.isdigit() and len(w) > 2) and (len(w) > 1 or w.isdigit())}


def kinds(text):
    """cookie / biscuit / cracker words in a text, singular."""
    return {w.rstrip("s") for w in re.findall(r"[a-z]+", (text or "").lower())} & {"cookie", "biscuit", "cracker"}


def clean_variant(variant):
    v = re.sub(r"\(.*?\)", " ", variant)
    return re.sub(r"\b\d+(\.\d+)?\s*(g|gm|gms|kg)\b", " ", v, flags=re.I).strip()


class Want:
    """What a matching image must mention, judged against the rest of the company's range."""

    def __init__(self, row, rows):
        """row: the product; rows: every product of the same company (for context)."""
        self.company = tokens(row["company"]) | tokens(MAKER_ALIAS.get(row.get("folder", ""), ""))
        self.brand = tokens(row["brand"]) - self.company
        self.variant = tokens(clean_variant(row["variant"])) - self.brand - self.company
        self.all = self.brand | self.variant or self.company
        self.kind = kinds(f"{row['brand']} {row['variant']}")

        def words(r):
            b = tokens(r["brand"]) - self.company
            return b, tokens(clean_variant(r["variant"])) - b - self.company
        # Rare words count more: "stars" says more than "choco" in a range full of choco.
        df = Counter(t for r in rows for t in set.union(*words(r)))
        self.weight = {t: math.log(1 + len(rows) / df.get(t, 1)) for t in self.all}
        # Words of the company's other brands ("nutrichoice" when looking for Good Day) ...
        self.other_brands = set().union(*(words(r)[0] for r in rows)) - self.brand
        # ... and of the variants of this brand and related ones ("zero" when looking for plain
        # Digestive, "classic" when looking for Hide & Seek Fills).
        related = [r for r in rows if words(r)[0] == self.brand or words(r)[0] & self.brand]
        self.siblings = set().union(*(words(r)[1] for r in related)) - self.all

    def frac(self, want, have):
        total = sum(self.weight[t] for t in want)
        return sum(self.weight[t] for t in want & have) / total if total else 0.0

    def score(self, have, need_maker=False, text=""):
        if need_maker and not (have & (self.company | self.brand)):
            return 0.0  # a product of some other company
        if self.brand and not (have & self.brand) and have & self.other_brands:
            return 0.0  # another brand of the same company
        if self.variant and self.frac(self.variant, have) < 0.5:
            return 0.0  # right brand, wrong flavour
        s = self.frac(self.all, have)
        if not need_maker and self.variant and self.variant <= have and (len(self.variant) > 1 or have & self.brand):
            # On the maker's own site the brand is often left out of the alt text: a full
            # variant-name match is enough. A one-word variant ("Strawberry") also needs the
            # brand, or any strawberry product on the site would match.
            s = max(s, GOOD_SCORE if len(self.variant) > 1 else MIN_SCORE)
        clash = have & self.siblings  # "Golmaal Butter Garlic" is not "Golmaal"
        if clash:
            s -= min(0.3, 0.1 * len(clash))
            if not (self.variant and self.variant <= have):
                s -= 0.3  # names another variant and misses part of ours: "Orange" for "Chocolate"
            elif len(self.variant) <= 1:
                s -= 0.25  # one-word variant inside another variant's name: "Zeera" in "Jeffs Zeera"
        other = kinds(text)
        if self.kind and other and not (self.kind & other):
            s -= 0.25  # "Nariyal Cookies" is not "Nariyal Biscuits"
        return s


def get(url, **kw):
    """GET with retries on rate limits and server errors."""
    for attempt in range(4):
        r = requests.get(url, headers=HEADERS, timeout=(10, 30), **kw)
        if r.status_code in (429, 500, 502, 503, 504) and attempt < 3:
            time.sleep(10 * (attempt + 1))
            continue
        r.raise_for_status()
        return r


# ---------------------------------------------------------------- Open Food Facts
_last_off = 0.0


def off_search(query):
    global _last_off
    wait = OFF_PAUSE - (time.time() - _last_off)
    if wait > 0:
        time.sleep(wait)
    try:
        params = {"q": query, "page_size": 25, "fields": "code,product_name,brands,image_front_url"}
        return get(OFF_SEARCH, params=params).json().get("hits", [])
    finally:
        _last_off = time.time()


def from_off(row, want):
    """Open Food Facts matches only products containing every search word, so start short
    (brand + key variant words) and widen only while nothing good has been found."""
    def plain(text):  # plain words only: "/" or ":" break the search syntax
        return [w for w in re.findall(r"[A-Za-z0-9]+", text) if len(w) > 1 or w.isdigit()]
    brand = plain(row["brand"])
    variant = [w for w in plain(clean_variant(row["variant"]))
               if norm(w.lower()) not in STOP and not (w.isdigit() and len(w) > 2)]
    rare = sorted(variant, key=lambda w: -want.weight.get(norm(w.lower()), 0))[:2]
    maker = MAKER_ALIAS.get(row["folder"], row["company"].split()[0])  # ITC sells as Sunfeast
    queries = [brand + variant, [maker] + brand + variant, brand + rare, [maker] + rare]
    found, tried = {}, []
    for q in queries:
        q = " ".join(dict.fromkeys(q))
        if not q or q in tried:
            continue
        tried.append(q)
        for p in off_search(q):
            if not p.get("image_front_url"):
                continue
            brands = p.get("brands") or ""
            brands = " ".join(b.split(":")[-1] for b in brands) if isinstance(brands, list) else brands
            if brands.strip() and not tokens(brands) & (want.company | want.brand):
                continue  # listed under another maker's brand: Rasna, or Parle's Nice
            text = f"{brands} {p.get('product_name', '')}"
            s = want.score(tokens(text), need_maker=True, text=text)
            if s > found.get(p["image_front_url"], (0,))[0]:
                found[p["image_front_url"]] = (s, p["image_front_url"], f"{brands} - {p.get('product_name', '')}".strip(" -"))
        if any(c[0] >= GOOD_SCORE for c in found.values()):
            break
    return sorted(found.values(), key=lambda c: -c[0])[:3] or [(0.0, None, "nothing found for: " + " / ".join(tried))]


# ---------------------------------------------------------------- manufacturer site
class ImgParser(HTMLParser):
    def __init__(self, heading_captions=False):
        super().__init__()
        self.meta, self.imgs, self._link = {}, [], None
        # Product cards that put the name in a heading after the image (Priyagold): the heading
        # becomes the image's caption, replacing its alt text.
        self.heading_captions, self._pending, self._heading = heading_captions, None, None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            key = (a.get("property") or a.get("name") or "").lower()
            if key in ("og:image", "og:image:secure_url", "twitter:image") and a.get("content"):
                self.meta.setdefault(key, a["content"])
        elif tag == "a":
            self._link = a.get("href", "") + " " + (a.get("title") or "")
        elif tag in ("img", "source"):
            src = a.get("data-src") or a.get("data-lazy-src") or a.get("src") or ""
            srcset = a.get("data-srcset") or a.get("srcset") or ""
            if srcset:  # take the largest candidate
                src = srcset.split(",")[-1].strip().split(" ")[0] or src
            if src and not src.startswith("data:"):
                own = " ".join(filter(None, [a.get("alt"), a.get("title")]))
                self.imgs.append((src, " ".join(filter(None, [own, src, self._link])), own))
                self._pending = len(self.imgs) - 1
        elif tag in ("h2", "h3", "h4", "h5") and self.heading_captions:
            self._heading = []

    def handle_data(self, data):
        if self._heading is not None:
            self._heading.append(data)

    def handle_endtag(self, tag):
        if tag == "a":
            self._link = None
        elif tag in ("h2", "h3", "h4", "h5") and self._heading is not None:
            name = " ".join("".join(self._heading).split())
            self._heading = None
            if name and self._pending is not None:
                src, _, _ = self.imgs[self._pending]
                self.imgs[self._pending] = (src, f"{name} {src}", name)
            self._pending = None


_page_cache = {}


def fetch_page(url):
    """Pages are fetched once per run; a failure is remembered too, so a dead site costs one
    timeout, not one per row."""
    if url not in _page_cache:
        time.sleep(SITE_PAUSE)
        try:
            r = get(url)
            p = ImgParser(heading_captions=urlparse(url).netloc.removeprefix("www.") in HEADING_CAPTIONS)
            p.feed(r.text)
            # Pages built by JavaScript (Next.js etc.) list their images in embedded data, not
            # in <img> tags: add every image path found in the source, named by its file name.
            seen = {src for src, _, _ in p.imgs}
            for src in dict.fromkeys(re.findall(r"""(?:https?:)?/[^"'\s\\()<>]+?\.(?:webp|png|jpe?g)""", r.text, re.I)):
                if src not in seen:
                    name = os.path.splitext(os.path.basename(src))[0]
                    p.imgs.append((src, f"{name.replace('-', ' ')} {src}", name.replace("-", " ")))
            _page_cache[url] = p
        except Exception as e:
            _page_cache[url] = e
    if isinstance(_page_cache[url], Exception):
        raise _page_cache[url]
    return _page_cache[url]


def is_maker(url, folder):
    host = urlparse(url).netloc.lower().removeprefix("www.")
    return any(host == d or host.endswith("." + d) for d in MAKER_DOMAINS.get(folder, []))


def original(url):
    """Next.js / CDN resizer URLs (/_next/image?url=...&w=96) -> the full-size original."""
    u = urlparse(url)
    if u.path.endswith("/_next/image"):
        inner = parse_qs(u.query).get("url", [""])[0]
        if inner:
            return urljoin(url, inner)
    return url


def from_site(row, want, catalogue, shared_urls):
    """catalogue: the maker pages linked from any row of this company; the row's own page first."""
    pages = sorted(catalogue, key=lambda u: u != row["source"])
    if not pages:
        return [(0.0, None, "no maker pages for this company")]
    found, errors = {}, []
    for url in pages:
        try:
            page = fetch_page(url)
        except Exception as e:
            errors.append(f"{url}: {e}")
            continue
        for src, text, own in page.imgs:
            full = original(urljoin(url, src))
            # Judge the image by its own address and alt text, not by where it links to
            # (Parle wraps product pictures in BigBasket links).
            if BAD_IMG.search(full) or BAD_IMG.search(own):
                continue
            s = want.score(tokens(text), text=text)
            if s > found.get(full, (0,))[0]:
                found[full] = (s, full, f"img on {url}: {text[:80]}")
        og = page.meta.get("og:image") or page.meta.get("og:image:secure_url") or page.meta.get("twitter:image")
        # The row's own product page (a URL no other row uses) shows this product: trust its og:image.
        if url == row["source"] and og and url not in shared_urls and not BAD_IMG.search(og):
            full = original(urljoin(url, og))
            found[full] = (max(GOOD_SCORE, found.get(full, (0,))[0]), full, "og:image of the row's product page")
    if not found:
        return [(0.0, None, "; ".join(errors)[:200] or "no image on the maker's pages matched")]
    return sorted(found.values(), key=lambda c: -c[0])[:3]


# ---------------------------------------------------------------- main
def download(url, dest):
    r = get(url)
    ctype = r.headers.get("Content-Type", "")
    if not ctype.startswith("image/") or len(r.content) < MIN_BYTES:
        raise ValueError(f"not a usable image ({ctype}, {len(r.content)} bytes)")
    data = r.content
    if dest.lower().endswith((".jpg", ".jpeg")) and not data.startswith(b"\xff\xd8"):
        data = to_jpeg(data)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "wb") as out:
        out.write(data)


def to_jpeg(data):
    """PNG/WebP -> JPEG, transparent areas on white. Returns data unchanged without Pillow."""
    try:
        from io import BytesIO
        from PIL import Image
    except ImportError:
        return data
    img = Image.open(BytesIO(data))
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, "white")
        bg.paste(img, mask=img.split()[-1])
        img = bg
    out = BytesIO()
    img.convert("RGB").save(out, "JPEG", quality=90)
    return out.getvalue()


def read_rows(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv")
    ap.add_argument("output", nargs="?", default="biscuit_images")
    ap.add_argument("--company", "--only", dest="company")
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()

    fields, raw = read_rows(args.csv)
    rows = []
    for i, r in enumerate(raw, start=2):
        rows.append({
            "line": i,
            "company": r.get("Company name") or r.get("Company", ""),
            "brand": r.get("Brand (sub-range)") or r.get("Brand", ""),
            "variant": r.get("Variant", ""),
            "source": (r.get("Source") or "").strip(),
            "folder": r.get("Image folder", ""),
            "fname": r.get("Image file name", ""),
        })

    if args.list:
        for (folder, name), n in Counter((r["folder"], r["company"]) for r in rows).most_common():
            print(f"{folder:22} {name:22} {n:4} rows  order: {' > '.join(SOURCE_ORDER.get(folder, DEFAULT_ORDER))}")
        return

    pick = (args.company or "").lower()
    todo = [r for r in rows if r["folder"] and r["fname"] and r["variant"]
            and (not pick or pick in r["folder"].lower() or pick in r["company"].lower())]
    if not todo:
        sys.exit(f"No rows match --company {args.company!r}. Try --list.")

    shared_urls = {u for u, n in Counter(r["source"] for r in rows).items() if n > 1}
    by_company = {}
    for r in rows:
        by_company.setdefault(r["folder"], []).append(r)
    catalogues = {}
    for r in rows:
        if r["source"] and is_maker(r["source"], r["folder"]):
            catalogues.setdefault(r["folder"], {})[r["source"]] = None
    for folder, pages in EXTRA_PAGES.items():
        for u in pages:
            catalogues.setdefault(folder, {})[u] = None

    # The sheet with Image URL filled in: start from the last run's copy so earlier companies stay.
    base, _ = os.path.splitext(args.csv)
    out_csv = f"{base} - with image URLs.csv"
    _, out_rows = read_rows(out_csv) if os.path.exists(out_csv) else (fields, [dict(r) for r in raw])
    if "Image URL" not in fields:
        fields = fields + ["Image URL"]

    # image_overrides.csv: "Image file name,Image URL" rows. A URL is downloaded instead of
    # searching; the word none removes a wrong match and keeps the row empty.
    overrides = {}
    if os.path.exists(OVERRIDES):
        for o in read_rows(OVERRIDES)[1]:
            if o.get("Image file name") and (o.get("Image URL") or "").strip():
                overrides[o["Image file name"].strip()] = o["Image URL"].strip()

    reports = {}
    for n, row in enumerate(todo, 1):
        dest = os.path.join(args.output, row["folder"], row["fname"])
        rep = [row["line"], row["company"], row["brand"], row["variant"], dest, "", "", "", "", ""]
        fixed = overrides.get(row["fname"])
        if fixed == "none":
            rep[5] = "no image (override)"
            if os.path.exists(dest):
                os.remove(dest)
            out_rows[row["line"] - 2]["Image URL"] = ""
        elif fixed and out_rows[row["line"] - 2].get("Image URL") != fixed:
            try:
                download(fixed, dest)
                rep[5:10] = ["downloaded (override)", "", "image_overrides.csv", fixed, ""]
                out_rows[row["line"] - 2]["Image URL"] = fixed
            except Exception as e:
                rep[5], rep[9] = "error (override)", str(e)
        elif fixed or os.path.exists(dest):
            rep[5] = "already downloaded"
        else:
            want = Want(row, by_company[row["folder"]])
            cands, notes, done = [], [], False
            try:
                for src in SOURCE_ORDER.get(row["folder"], DEFAULT_ORDER):
                    try:
                        if src == "site":
                            found = from_site(row, want, catalogues.get(row["folder"], {}), shared_urls)
                        else:
                            found = from_off(row, want)
                    except Exception as e:
                        found = [(0.0, None, f"error: {e}")]
                    notes.append(f"{src}: {round(found[0][0], 2) if found else 0} {found[0][2] if found else ''}".strip())
                    cands += [(c[0], c[1], c[2], src) for c in found if c[1] and c[0] >= MIN_SCORE]
                    if any(c[0] >= GOOD_SCORE for c in cands):
                        break
                # Best first; if a download fails (dead link, icon), try the next candidate.
                for s, url, why, src in sorted(cands, key=lambda c: -c[0]):
                    try:
                        download(url, dest)
                    except Exception as e:
                        notes.append(f"skipped {url}: {e}")
                        continue
                    rep[5] = "downloaded" if s >= GOOD_SCORE else "downloaded (weak match, check)"
                    rep[6:10] = [round(s, 2), "Open Food Facts (CC BY-SA)" if src == "off" else "manufacturer site", url, why]
                    done = True
                    break
                if not done:
                    out_rows[row["line"] - 2]["Image URL"] = ""  # drop a link left by an earlier run
                    rep[5] = "no match"
                    rep[6], rep[9] = round(max([c[0] for c in cands] or [0]), 2), " | ".join(notes)
            except Exception as e:  # keep going on network errors
                rep[5], rep[9] = "error", f"{e} | " + " | ".join(notes)
            if rep[8]:
                out_rows[row["line"] - 2]["Image URL"] = rep[8]
        reports.setdefault(row["folder"], []).append(rep)
        print(f"[{n}/{len(todo)}] row {row['line']} {row['variant'][:40]:40} {rep[5]} {rep[7]}")

    os.makedirs("reports", exist_ok=True)
    head = ["Sheet row", "Company", "Brand", "Variant", "Saved as", "Status", "Match score",
            "Source", "Image URL", "Matched / notes"]
    for folder, reps in reports.items():
        path = os.path.join("reports", f"{folder}_report.csv")
        old = {}
        if os.path.exists(path):  # keep earlier results for rows skipped this time
            _, prev = read_rows(path)
            old = {int(p["Sheet row"]): [p.get(h, "") for h in head] for p in prev}
        for r in reps:
            if r[5] != "already downloaded" or r[0] not in old:
                old[r[0]] = r
        # Flag images picked for more than one product (this run and earlier ones).
        used = Counter(r[8] for r in old.values() if r[8])
        for r in old.values():
            if r[8] and used[r[8]] > 1 and str(r[5]).startswith("downloaded"):
                r[5] = "downloaded (same image as another row, check)"
            elif r[5] == "downloaded (same image as another row, check)":
                r[5] = "downloaded"  # the other row was fixed since
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(head)
            w.writerows(old[k] for k in sorted(old))
        print(f"Report: {path}  " + ", ".join(f"{k}: {v}" for k, v in Counter(r[5] for r in old.values()).items()))

    with open(out_csv, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(out_rows)
    print(f"Sheet with image URLs: {out_csv}")


if __name__ == "__main__":
    main()
