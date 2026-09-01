# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Started as a single CLI pipeline for discovering which XHR/fetch API endpoint on an e-commerce
page serves its product listing data (`capture.js` + `analyze.js`, see below). It has since grown
into a working area for **per-site scraping/transform pipelines**: once the right endpoint (or the
fact that there isn't one) is found for a given site, that site typically gets its own
`<site>-transform.js` / `<site>-products.js` / `<site>-server.js` files implementing the actual
extraction, often destined for **Movable Ink** (an email/content personalization platform) as a
custom data-source transform.

There is no build step, linter, or test suite in this repo. Most site-specific scripts are run
directly with `node <file>.js`, not via npm scripts — only the original two are wired into
`package.json`.

## Commands

```bash
npm install                                   # install (playwright)

# Single URL: capture + analyze in one go
node capture.js "<url>" [outputFile] [--wait=3000] [--scroll]
# or: npm run capture -- "<url>" [outputFile]

# Batch: capture + analyze every {name, url} pair in a config file,
# saving each capture dump as <name>.json
node capture.js --config=categories.json [--wait=3000] [--scroll]

# Re-analyze an existing capture dump without re-hitting the network
node analyze.js <captureFile> [--top=5] [--full]
# or: npm run analyze -- <captureFile> [--top=5]

# Extract server-rendered subcategory nav (for sites where subcategories aren't
# behind any XHR/fetch call — see "SSR-only nav data" in Architecture below)
node extract-nav.js "<category-page-url>" [--full] [--out=file.json]
```

Typical flow for a new site:

```bash
node capture.js "https://example.com/category/shoes" example.json --scroll
node analyze.js example.json --top=3 --full
```

Batch config file (e.g. `categories.json`) format:

```json
[
  { "name": "mens-new-in", "url": "https://..." },
  { "name": "womens-sale", "url": "https://..." }
]
```

Once a site's extraction approach is nailed down, its scripts follow this shape (see
"Per-site extraction pipelines" below):

```bash
# One-off CLI extraction to a file
node <site>-products.js "<category-slug-or-url>" [--all] [--out=file.json]

# Or, for sites that need a persistent headless browser / bypass Cloudflare:
# run a local HTTP server wrapping the same transform
node <site>-server.js [--port=3000]
curl "http://localhost:3000/products?category=<slug-or-url>[&all=true]"
```

## Architecture

### Core discovery pipeline

Two scripts sharing scoring logic via ES module imports, connected to each other (and to disk) by
a JSON dump format — no framework.

- **`capture.js`** (Agent 1 — Network Capture, + batch orchestration): Launches one headless Chromium browser via Playwright and, for each target (a single CLI url, or every entry from `--config=<file>`), opens a page and listens for every `response` event whose request `resourceType` is `xhr` or `fetch`. For each, it records URL, method, status, headers, request post data, and the response body (capped at `MAX_BODY_CHARS` = 200k chars to keep dump files manageable). Optionally scrolls the page (`--scroll`) to trigger lazy-loaded/paginated requests, and waits an extra `--wait` ms after `networkidle` for trailing requests. Writes each target's dump as `{ sourceUrl, capturedAt, requestCount, entries[] }` to `<name>.json` (batch mode) or the given output file (single-URL mode; default `capture.json`), then immediately calls into `analyze.js` (`analyzeCapture`/`printAnalysis`) to print a ranked shortlist for that target before moving to the next. A failure capturing one target (e.g. navigation timeout) is caught and logged so the rest of the batch still runs.

- **`analyze.js`** (Agent 2 — Endpoint Identification): Exports `scoreEntry`, `analyzeCapture(dump)`, and `printAnalysis(scored, dump, opts)`, and also runs as a standalone CLI (guarded by an `import.meta.url` "is this the entry module" check) that reads a capture dump from disk and prints the same shortlist. Scoring is a heuristic, e-commerce-agnostic point system (`scoreEntry`):
  - Immediate disqualification (`score: -100`) for URLs matching `URL_NEGATIVE_HINTS` (analytics, tracking, gtm, consent, chat, sentry, etc.)
  - Immediate disqualification (`score: -50`) for non-JSON content types
  - Points for 2xx status, for product-shaped keys found in the body (`PRODUCT_KEY_HINTS`: sku, price, currency, availability, variant, facets, pagination, etc.), for many repeated object fields (regex-detected array-of-objects shape), for URL paths containing `search|product|listing|category|plp|grid|catalog`, and for substantial response size
  - `printAnalysis` renders the ranked shortlist with per-entry reasoning; `--full` (CLI) / `showFull` (API) also prints a response body snippet per candidate

Because capture and analysis are decoupled from the JSON dump format (not from each other as processes), `analyze.js` can still be re-run standalone against any existing dump file with different `--top`/`--full` settings without re-hitting the network.

When extending the endpoint-detection heuristics, edit the `PRODUCT_KEY_HINTS` / `URL_NEGATIVE_HINTS` arrays and the scoring logic in `analyze.js` — the scoring is intentionally simple and additive rather than a trained model, so new signals should be added as additional `score +=` clauses with a corresponding `reasons.push(...)`.

#### SSR-only nav data (`extract-nav.js`)

Some sites (e.g. affenzahn.com, an Astro storefront) don't expose subcategory/navigation data via any XHR/fetch call at all — it's rendered server-side and only ever reaches the browser embedded in the initial HTML. `capture.js` will never find this because it only listens for network `response` events; there's nothing to capture. On affenzahn.com specifically, the full site nav tree (labels, URLs, icons, sourced from Contentful) is serialized as a JSON `props` attribute on an `<astro-island>` custom element, using Astro's tagged-tuple format (`[0, value]` = scalar, `[1, [...]]` = array).

`extract-nav.js` loads a category page, scans all `<astro-island>` elements for the one whose decoded props contain a `navigation` key, unwraps the tuple format, and walks the tree to the node matching the page's `/c/<slug>/` URL, printing that node's children as clean `{label, url, icon}` subcategory entries. If the site's build changes component filenames/hashes this still works (it doesn't hardcode a component name — it searches by shape). If the URL slug doesn't match anything in the tree, it falls back to printing the top-level category list so you can find the right slug.

This pattern (data embedded in a hydration-island prop rather than fetched) is Astro/Contentful-specific plumbing, not a general e-commerce signal — don't fold it into `analyze.js`'s scoring, since there's no network response to score in the first place. The same class of problem shows up again under different frameworks — see `nav-transform.js` (Astro, same site) and the Nuxt `__NUXT_DATA__` variant noted under "Per-site extraction pipelines" below.

### Per-site extraction pipelines

Once `capture.js`/`analyze.js` (or manual inspection) has established *how* a given site's product
data can be gotten — a real JSON API, server-rendered HTML, an embedded SSR data island, a
third-party search index the frontend calls directly, etc. — that knowledge gets encoded as a
small, consistent set of files named `<site>-*`. Not every site has every layer; add what's needed:

1. **`<site>-transform.js`** — the pure extraction logic, no I/O. Exports a function (commonly
   `htmlToProducts(html, pageUrl)` or `hitsToProducts(hits)`) that takes an already-fetched
   payload and returns structured JSON. Each file's header comment documents *why* the site needs
   this approach (no JSON API? Cloudflare challenge? Algolia instead of the platform's native
   search? pagination scheme?) — read it before re-deriving that research. Examples:
   `peterhahn-transform.js` (JSON-LD `ItemList` in `<head>`), `schiesser-transform.js` (regex
   over `data-component-product-item` blocks + an HTML-entity-encoded pagination blob),
   `horze-transform.js` (Algolia hit shape — the site's *own* public search-only key, called
   directly, no browser needed), `product-transform.js` (top4running.de, plain `data-*`
   attributes on product tiles).

2. **`<site>-products.js`** (or `extract-<site>-products.js`) — CLI wrapper around the transform:
   fetches a category page (via `fetch()` if the site has no bot-detection, via Playwright if it
   does), calls the transform, and either prints JSON or writes it with `--out=file.json`.
   `--all` paginates through an entire category by following each page's "next page" signal
   (a `<link rel="next">`, an embedded page-count, etc. — whatever the transform's return shape
   exposes) rather than requiring the caller to loop manually.

3. **`<site>-server.js`** — only needed when a *persistent* resource (a warm headless browser to
   survive a Cloudflare JS challenge, e.g. `peterhahn-server.js`) makes a one-shot CLI too slow to
   call repeatedly. Wraps the same transform behind a local HTTP server, exposing
   `GET /products?category=<slug-or-url>[&all=true]` so a downstream system (Movable Ink) gets
   plain curl/fetch ergonomics even though the origin site doesn't offer that itself. Sites
   without bot-detection (e.g. schiesser.com) still get a `-server.js` for convenience, but it's
   plain `fetch()` under the hood, no browser.

Not all sites need a browser or a server: `horze-products.js` calls Algolia's public API directly
(no Cloudflare, no SSR HTML to parse), so there's no `horze-server.js` — the Algolia endpoint
*is* already curl-able, and the printed example in that script's usage comment is meant to be
handed straight to Movable Ink as its data source.

#### Movable Ink transform scripts — a different code shape, don't confuse with the above

Some `*-transform.js`-named files are **not** Node ES modules — they're meant to be pasted
directly into Movable Ink's own transform panel and run in *its* sandbox, which provides a
`dataSourceData` global (the raw response MI fetched) and expects a plain `return <value>;` at
the top level (no `import`/`export`). Recognizable by the standard header comment ("try writing
code within this panel...") and by using `DOMParser` instead of regex. Examples:
`easycosmetic-transform.js`, `easycosmetic-fragrance-transform.js`,
`easycosmetic-upsell-transform.js`, `schiesser-movable-ink-transform.js`. The last of these is
explicitly a DOMParser port of `schiesser-transform.js`'s regex logic for MI's sandbox — when a
site has both a Node-module transform and an MI-paste transform, keep their extraction logic in
sync manually; they're not shared code.

When writing a new one of these, default to: `dataSourceData` in scope (not a parameter), no
`import`/`export`, `DOMParser` for parsing (not regex), and if the data source might be a JSON
envelope around an HTML fragment (e.g. an ASP.NET AJAX postback, an UpdatePanel partial-postback
string, a `{d: {Items: "<li>..."}}` response), guard for that and unwrap before parsing.

#### DAX chart image demo (`dax-chart-server.js` / `dax-data.js`)

A different kind of Movable Ink integration: not scraping, but rendering a **dynamic image**.
`dax-data.js` exports `generateIntradayDax()` — currently a seeded-random-walk mock of an
intraday DAX series (Xetra trading day, 09:00–17:30 CET, 5-min steps), standing in for Börse
Stuttgart's real market-data feed. `dax-chart-server.js` turns that into a Chart.js config,
renders it to PNG via the public QuickChart API (quickchart.io), and streams the PNG back from
`GET /chart/dax.png` — the kind of plain-image URL Movable Ink can point a "dynamic image" block
at, since email clients can't run JS. Both files' header comments flag two things to fix before
any production use: swap `generateIntradayDax()` for a real internal feed, and self-host
QuickChart (or an equivalent) rather than sending market data through the public instance.

## Notes

- Capture output files (e.g. `guess.json`, `*.json` dumps in `affenzahn-captures/`) are large data dumps (raw response bodies), not source — treat them as generated artifacts, not code to read/edit by hand. The same goes for `cache/` (fetched-page cache, keyed by hash) and the `schiesser_stores.*` CSV/XLSX exports.
- `capture.js` sets a desktop Chrome user-agent string to reduce the chance of being served a bot-detection page instead of real content; several `*-products.js`/`*-server.js` scripts do the same for the same reason.
- In batch mode, all targets share one browser instance (one `newContext`, one fresh `page` per target) rather than relaunching the browser each time.
- `postman/` holds Postman collections for a few endpoints found during discovery (Algolia guess.json search, affenzahn subcategory nav, top4running products) — reference artifacts for manually poking a known-good endpoint, not something scripts read.
- `schiesser_stores.py` (store-locator scraper, CSV/XLSX output) and `html_probe.mjs` / `.scratch-price-capture.cjs` (one-off Playwright probes) are standalone scratch scripts, unrelated to the `<site>-transform.js` pipeline pattern above — don't assume they follow its conventions.
