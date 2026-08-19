#!/usr/bin/env python3
"""
Schiesser Storefinder scraper
=============================

Crawls https://stores.schiesser.com and exports every sales point
(own Stores, Outlets and third-party dealers) to CSV + XLSX.

Fields: country, city, name, type, street, postal_code, address_full,
        phone, email, lat, lon, services, opening hours (Mon-Sun),
        url

Usage
-----
    pip install requests beautifulsoup4 lxml openpyxl
    python schiesser_stores.py                 # everything, all countries
    python schiesser_stores.py --country DE    # Germany only
    python schiesser_stores.py --own-only      # Schiesser Stores/Outlets only
    python schiesser_stores.py --limit 50      # smoke test

Notes
-----
* HTML is cached in ./cache/ so re-runs are nearly instant and you can
  tweak the parser without re-hammering the site.
* Discovery tries sitemap.xml first, then falls back to a BFS crawl of
  the city pages linked from the index.
* Parsing tries schema.org JSON-LD first (storefinders almost always
  emit LocalBusiness markup), then falls back to DOM heuristics that
  match the page layout as of Aug 2026. If Schiesser reskins the site,
  the DOM fallback is the part to adjust -- see parse_dom().
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

BASE = "https://stores.schiesser.com"
CACHE = Path("cache")
CACHE.mkdir(exist_ok=True)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
    ),
    "Accept-Language": "de-DE,de;q=0.9,en;q=0.8",
}

DAYS_DE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag",
           "Freitag", "Samstag", "Sonntag"]
DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
# schema.org day names -> index
SCHEMA_DAYS = {
    "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3,
    "friday": 4, "saturday": 5, "sunday": 6,
}

session = requests.Session()
session.headers.update(HEADERS)


# --------------------------------------------------------------------------
# fetching
# --------------------------------------------------------------------------

def fetch(url: str, retries: int = 3, delay: float = 0.4) -> str | None:
    """GET with on-disk cache and simple retry/backoff."""
    key = hashlib.sha1(url.encode()).hexdigest()
    cached = CACHE / f"{key}.html"
    if cached.exists():
        return cached.read_text(encoding="utf-8", errors="replace")

    for attempt in range(retries):
        try:
            r = session.get(url, timeout=25)
            if r.status_code == 404:
                return None
            r.raise_for_status()
            cached.write_text(r.text, encoding="utf-8")
            time.sleep(delay)
            return r.text
        except requests.RequestException as exc:
            if attempt == retries - 1:
                print(f"  ! failed {url}: {exc}", file=sys.stderr)
                return None
            time.sleep(delay * (2 ** attempt) + 1)
    return None


# --------------------------------------------------------------------------
# URL discovery
# --------------------------------------------------------------------------

CITY_RE = re.compile(r"^/[a-z0-9\-]+/$")


def looks_like_store_url(path: str) -> bool:
    """Store detail URLs are long slugs containing a street + city.

    City pages are short single-token slugs ('/berlin/'), store pages are
    multi-token ('/schiesser-store-europaplatz-1-berlin/'). Requiring >=4
    hyphen-separated tokens separates them reliably.
    """
    if not path.startswith("/") or not path.endswith("/"):
        return False
    slug = path.strip("/")
    if "/" in slug:                       # /en/... and other sections
        return False
    return slug.count("-") >= 3


def discover_from_sitemap() -> set[str]:
    """Try the XML sitemap(s). Returns absolute store URLs."""
    urls: set[str] = set()
    candidates = [f"{BASE}/sitemap.xml", f"{BASE}/sitemap_index.xml",
                  f"{BASE}/sitemap-index.xml"]
    for cand in candidates:
        xml = fetch(cand)
        if not xml or "<urlset" not in xml and "<sitemapindex" not in xml:
            continue
        soup = BeautifulSoup(xml, "xml")
        # nested sitemap index
        for sm in soup.find_all("sitemap"):
            loc = sm.find("loc")
            if loc:
                sub = fetch(loc.text.strip())
                if sub:
                    subsoup = BeautifulSoup(sub, "xml")
                    for u in subsoup.find_all("loc"):
                        urls.add(u.text.strip())
        for u in soup.find_all("url"):
            loc = u.find("loc")
            if loc:
                urls.add(loc.text.strip())
        if urls:
            break

    store_urls = {
        u for u in urls
        if looks_like_store_url(urlparse(u).path) and "/en/" not in u
    }
    return store_urls


def discover_by_crawl(max_pages: int = 4000) -> set[str]:
    """BFS the index -> city pages -> store pages."""
    seen_pages: set[str] = set()
    store_urls: set[str] = set()
    queue: list[str] = [f"{BASE}/"]

    while queue and len(seen_pages) < max_pages:
        url = queue.pop(0)
        if url in seen_pages:
            continue
        seen_pages.add(url)

        html = fetch(url)
        if not html:
            continue
        soup = BeautifulSoup(html, "lxml")

        for a in soup.find_all("a", href=True):
            href = urljoin(BASE, a["href"].split("#")[0])
            if urlparse(href).netloc != urlparse(BASE).netloc:
                continue
            path = urlparse(href).path
            if not path.endswith("/"):
                path += "/"
                href = f"{BASE}{path}"
            if "/en/" in path or "/images/" in path:
                continue

            if looks_like_store_url(path):
                store_urls.add(href)
            elif CITY_RE.match(path) and href not in seen_pages:
                queue.append(href)

        if len(seen_pages) % 25 == 0:
            print(f"  crawled {len(seen_pages)} index pages, "
                  f"{len(store_urls)} stores found")

    return store_urls


# --------------------------------------------------------------------------
# parsing
# --------------------------------------------------------------------------

def parse_jsonld(soup: BeautifulSoup) -> dict:
    """Pull what we can out of schema.org markup."""
    out: dict = {}
    for tag in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(tag.string or "{}")
        except (json.JSONDecodeError, TypeError):
            continue
        nodes = data if isinstance(data, list) else [data]
        if isinstance(data, dict) and "@graph" in data:
            nodes = data["@graph"]

        for node in nodes:
            if not isinstance(node, dict):
                continue
            t = node.get("@type", "")
            types = t if isinstance(t, list) else [t]
            if not any("Store" in x or "Business" in x or "Organization" in x
                       or "Place" in x for x in types):
                continue

            out["name"] = node.get("name") or out.get("name")
            out["phone"] = node.get("telephone") or out.get("phone")
            out["email"] = node.get("email") or out.get("email")

            addr = node.get("address")
            if isinstance(addr, dict):
                out["street"] = addr.get("streetAddress")
                out["postal_code"] = addr.get("postalCode")
                out["city"] = addr.get("addressLocality")
                out["country"] = addr.get("addressCountry")
                if isinstance(out["country"], dict):
                    out["country"] = out["country"].get("name")

            geo = node.get("geo")
            if isinstance(geo, dict):
                out["lat"] = geo.get("latitude")
                out["lon"] = geo.get("longitude")

            spec = node.get("openingHoursSpecification")
            if isinstance(spec, list):
                hours = [""] * 7
                for s in spec:
                    if not isinstance(s, dict):
                        continue
                    days = s.get("dayOfWeek", [])
                    days = days if isinstance(days, list) else [days]
                    opens, closes = s.get("opens"), s.get("closes")
                    for d in days:
                        name = str(d).rsplit("/", 1)[-1].lower()
                        idx = SCHEMA_DAYS.get(name)
                        if idx is None:
                            continue
                        hours[idx] = (f"{opens}-{closes}"
                                      if opens and closes else "geschlossen")
                if any(hours):
                    out["hours"] = hours
    return {k: v for k, v in out.items() if v}


ADDR_RE = re.compile(r"^(?P<street>.+?),\s*(?P<plz>[A-Z]{0,2}[\s\-]?\d{4,6})\s+(?P<city>.+)$")


def parse_dom(soup: BeautifulSoup) -> dict:
    """Fallback parser matching the page layout as of Aug 2026."""
    out: dict = {}

    h1 = soup.find("h1")
    if h1:
        out["name"] = h1.get_text(strip=True)

    # Address sits in the first short text block after the h1,
    # formatted "Europaplatz 1, 10557 Berlin".
    if h1:
        for sib in h1.find_all_next(string=True, limit=40):
            text = " ".join(sib.split())
            if not text or len(text) > 120:
                continue
            m = ADDR_RE.match(text)
            if m:
                out["address_full"] = text
                out["street"] = m.group("street").strip()
                out["postal_code"] = m.group("plz").strip()
                out["city"] = m.group("city").strip()
                break

    # Opening hours: a table of German weekday -> "10:00 Uhr - 20:00 Uhr"
    hours = [""] * 7
    for row in soup.find_all("tr"):
        cells = [c.get_text(" ", strip=True) for c in row.find_all(["td", "th"])]
        if len(cells) < 2:
            continue
        day = cells[0].strip().rstrip(":")
        if day in DAYS_DE:
            val = cells[1].replace("Uhr", "").strip()
            val = re.sub(r"\s*-\s*", "-", val)
            hours[DAYS_DE.index(day)] = re.sub(r"\s+", " ", val).strip()
    if any(hours):
        out["hours"] = hours

    # Services: icons + labels under the "Services" heading
    services: list[str] = []
    svc_head = soup.find(
        lambda t: t.name in ("h2", "h3", "h4")
        and "service" in t.get_text(strip=True).lower()
    )
    if svc_head:
        for el in svc_head.find_all_next(limit=60):
            if el.name in ("h2", "h3", "h4") and el is not svc_head:
                break
            if el.name == "img":
                label = (el.next_sibling or "")
                label = label.get_text(strip=True) if hasattr(label, "get_text") \
                    else str(label).strip()
                if label and 2 < len(label) < 40:
                    services.append(label)
    # de-dupe, keep order
    out["services"] = list(dict.fromkeys(s for s in services if s))

    # phone / email
    tel = soup.find("a", href=re.compile(r"^tel:", re.I))
    if tel:
        out["phone"] = tel.get_text(strip=True)
    mail = soup.find("a", href=re.compile(r"^mailto:", re.I))
    if mail:
        out["email"] = mail.get_text(strip=True)

    # country from breadcrumb (Home > DE > Berlin > Store)
    crumbs = [a.get_text(strip=True) for a in soup.select("nav a, .breadcrumb a")]
    for c in crumbs:
        if re.fullmatch(r"[A-Z]{2}", c):
            out["country"] = c
            break

    # Google Maps route link is a reliable address backup
    route = soup.find("a", href=re.compile(r"google\.com/maps"))
    if route and "address_full" not in out:
        out["address_full"] = route["href"].rsplit("destination=", 1)[-1] \
                                           .replace("+", " ")
    return out


def classify(name: str) -> str:
    n = (name or "").lower()
    if "outlet" in n and "schiesser" in n:
        return "Schiesser Outlet"
    if "schiesser" in n:
        return "Schiesser Store"
    return "Händler"


def parse_store(url: str) -> dict | None:
    html = fetch(url)
    if not html:
        return None
    soup = BeautifulSoup(html, "lxml")

    rec = parse_dom(soup)
    rec.update(parse_jsonld(soup))     # JSON-LD wins where present

    if not rec.get("name"):
        return None

    hours = rec.get("hours") or [""] * 7
    row = {
        "country": rec.get("country", ""),
        "city": rec.get("city", ""),
        "name": rec.get("name", ""),
        "type": classify(rec.get("name", "")),
        "street": rec.get("street", ""),
        "postal_code": rec.get("postal_code", ""),
        "address_full": rec.get("address_full", ""),
        "phone": rec.get("phone", ""),
        "email": rec.get("email", ""),
        "lat": rec.get("lat", ""),
        "lon": rec.get("lon", ""),
        "services": "; ".join(rec.get("services", [])),
        "url": url,
    }
    for key, val in zip(DAY_KEYS, hours):
        row[f"hours_{key}"] = val
    return row


# --------------------------------------------------------------------------
# output
# --------------------------------------------------------------------------

COLUMNS = (["country", "city", "name", "type", "street", "postal_code",
            "address_full", "phone", "email", "lat", "lon", "services"]
           + [f"hours_{d}" for d in DAY_KEYS] + ["url"])


def write_csv(rows: list[dict], path: Path) -> None:
    with path.open("w", newline="", encoding="utf-8-sig") as fh:
        writer = csv.DictWriter(fh, fieldnames=COLUMNS, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def write_xlsx(rows: list[dict], path: Path) -> None:
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.utils import get_column_letter
    except ImportError:
        print("openpyxl not installed - skipping XLSX (pip install openpyxl)")
        return

    wb = Workbook()
    ws = wb.active
    ws.title = "Schiesser Stores"
    ws.append(COLUMNS)

    header_fill = PatternFill("solid", fgColor="1F3864")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(vertical="center")

    for row in rows:
        ws.append([row.get(c, "") for c in COLUMNS])

    widths = {"country": 9, "city": 20, "name": 34, "type": 16, "street": 28,
              "postal_code": 12, "address_full": 40, "phone": 18, "email": 30,
              "lat": 11, "lon": 11, "services": 40, "url": 55}
    for i, col in enumerate(COLUMNS, start=1):
        ws.column_dimensions[get_column_letter(i)].width = widths.get(col, 15)

    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    wb.save(path)


# --------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------

def main() -> None:
    ap = argparse.ArgumentParser(description="Scrape the Schiesser storefinder")
    ap.add_argument("--country", help="ISO code filter, e.g. DE / AT / CH")
    ap.add_argument("--own-only", action="store_true",
                    help="Schiesser Stores and Outlets only, no dealers")
    ap.add_argument("--limit", type=int, help="stop after N stores (testing)")
    ap.add_argument("--workers", type=int, default=6, help="parallel fetches")
    ap.add_argument("--out", default="schiesser_stores", help="output basename")
    args = ap.parse_args()

    print("Discovering store URLs...")
    urls = discover_from_sitemap()
    if urls:
        print(f"  sitemap: {len(urls)} store URLs")
    else:
        print("  no usable sitemap, falling back to crawl")
        urls = discover_by_crawl()
        print(f"  crawl: {len(urls)} store URLs")

    urls_list = sorted(urls)
    if args.limit:
        urls_list = urls_list[:args.limit]

    print(f"Fetching {len(urls_list)} store pages "
          f"({args.workers} workers)...")
    rows: list[dict] = []
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(parse_store, u): u for u in urls_list}
        for n, fut in enumerate(as_completed(futures), 1):
            rec = fut.result()
            if rec:
                rows.append(rec)
            if n % 50 == 0:
                print(f"  {n}/{len(urls_list)} done, {len(rows)} parsed")

    if args.country:
        want = args.country.upper()
        rows = [r for r in rows
                if (r["country"] or "").upper().startswith(want)]
    if args.own_only:
        rows = [r for r in rows if r["type"] != "Händler"]

    rows.sort(key=lambda r: (r["country"], r["city"], r["name"]))

    csv_path = Path(f"{args.out}.csv")
    xlsx_path = Path(f"{args.out}.xlsx")
    write_csv(rows, csv_path)
    write_xlsx(rows, xlsx_path)

    own = sum(1 for r in rows if r["type"] != "Händler")
    print(f"\nDone. {len(rows)} locations ({own} Schiesser-owned).")
    print(f"  {csv_path}")
    print(f"  {xlsx_path}")
    print(f"  cache: {CACHE}/ (delete to force a refetch)")


if __name__ == "__main__":
    main()