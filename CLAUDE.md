# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A CLI pipeline that discovers which XHR/fetch API endpoint on an e-commerce page is serving its product listing data. Point it at a product listing / category page URL (or a batch of them), and it captures all network traffic in a real headless browser, then scores each captured call to find the one most likely powering the product grid.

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

There is no build step, linter, or test suite in this repo.

## Architecture

Two scripts sharing scoring logic via ES module imports, connected to each other (and to disk) by a JSON dump format — no framework.

- **`capture.js`** (Agent 1 — Network Capture, + batch orchestration): Launches one headless Chromium browser via Playwright and, for each target (a single CLI url, or every entry from `--config=<file>`), opens a page and listens for every `response` event whose request `resourceType` is `xhr` or `fetch`. For each, it records URL, method, status, headers, request post data, and the response body (capped at `MAX_BODY_CHARS` = 200k chars to keep dump files manageable). Optionally scrolls the page (`--scroll`) to trigger lazy-loaded/paginated requests, and waits an extra `--wait` ms after `networkidle` for trailing requests. Writes each target's dump as `{ sourceUrl, capturedAt, requestCount, entries[] }` to `<name>.json` (batch mode) or the given output file (single-URL mode; default `capture.json`), then immediately calls into `analyze.js` (`analyzeCapture`/`printAnalysis`) to print a ranked shortlist for that target before moving to the next. A failure capturing one target (e.g. navigation timeout) is caught and logged so the rest of the batch still runs.

- **`analyze.js`** (Agent 2 — Endpoint Identification): Exports `scoreEntry`, `analyzeCapture(dump)`, and `printAnalysis(scored, dump, opts)`, and also runs as a standalone CLI (guarded by an `import.meta.url` "is this the entry module" check) that reads a capture dump from disk and prints the same shortlist. Scoring is a heuristic, e-commerce-agnostic point system (`scoreEntry`):
  - Immediate disqualification (`score: -100`) for URLs matching `URL_NEGATIVE_HINTS` (analytics, tracking, gtm, consent, chat, sentry, etc.)
  - Immediate disqualification (`score: -50`) for non-JSON content types
  - Points for 2xx status, for product-shaped keys found in the body (`PRODUCT_KEY_HINTS`: sku, price, currency, availability, variant, facets, pagination, etc.), for many repeated object fields (regex-detected array-of-objects shape), for URL paths containing `search|product|listing|category|plp|grid|catalog`, and for substantial response size
  - `printAnalysis` renders the ranked shortlist with per-entry reasoning; `--full` (CLI) / `showFull` (API) also prints a response body snippet per candidate

Because capture and analysis are decoupled from the JSON dump format (not from each other as processes), `analyze.js` can still be re-run standalone against any existing dump file with different `--top`/`--full` settings without re-hitting the network.

When extending the endpoint-detection heuristics, edit the `PRODUCT_KEY_HINTS` / `URL_NEGATIVE_HINTS` arrays and the scoring logic in `analyze.js` — the scoring is intentionally simple and additive rather than a trained model, so new signals should be added as additional `score +=` clauses with a corresponding `reasons.push(...)`.

### SSR-only nav data (`extract-nav.js`)

Some sites (e.g. affenzahn.com, an Astro storefront) don't expose subcategory/navigation data via any XHR/fetch call at all — it's rendered server-side and only ever reaches the browser embedded in the initial HTML. `capture.js` will never find this because it only listens for network `response` events; there's nothing to capture. On affenzahn.com specifically, the full site nav tree (labels, URLs, icons, sourced from Contentful) is serialized as a JSON `props` attribute on an `<astro-island>` custom element, using Astro's tagged-tuple format (`[0, value]` = scalar, `[1, [...]]` = array).

`extract-nav.js` loads a category page, scans all `<astro-island>` elements for the one whose decoded props contain a `navigation` key, unwraps the tuple format, and walks the tree to the node matching the page's `/c/<slug>/` URL, printing that node's children as clean `{label, url, icon}` subcategory entries. If the site's build changes component filenames/hashes this still works (it doesn't hardcode a component name — it searches by shape). If the URL slug doesn't match anything in the tree, it falls back to printing the top-level category list so you can find the right slug.

This pattern (data embedded in a hydration-island prop rather than fetched) is Astro/Contentful-specific plumbing, not a general e-commerce signal — don't fold it into `analyze.js`'s scoring, since there's no network response to score in the first place.

## Notes

- Capture output files (e.g. `guess.json`) are large data dumps (raw response bodies), not source — treat them as generated artifacts, not code to read/edit by hand.
- `capture.js` sets a desktop Chrome user-agent string to reduce the chance of being served a bot-detection page instead of real content.
- In batch mode, all targets share one browser instance (one `newContext`, one fresh `page` per target) rather than relaunching the browser each time.
