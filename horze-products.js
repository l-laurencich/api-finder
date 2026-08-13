#!/usr/bin/env node
/**
 * horze-products.js — CLI for horze.de product feed, for any category.
 *
 * Calls Algolia directly with the same public search-only key horze.de's own frontend uses —
 * see horze-transform.js for why this works without a browser or hosting. This script is a
 * convenience wrapper for local use/testing; the underlying endpoint (see printed curl example)
 * can be handed to a downstream platform (e.g. Movable Ink) as-is, no server of ours required.
 *
 * Usage:
 *   node horze-products.js "<category>" [--all] [--hitsPerPage=24] [--out=file.json]
 *
 * <category> is the human-readable collection name as it appears in Algolia's `collections`
 * facet (e.g. "Halfter für Pferde", "Damen Reitleggings" — check a product hit's `collections`
 * array, or the site's collection page title, for the exact spelling).
 *
 * Examples:
 *   node horze-products.js "Halfter für Pferde"
 *   node horze-products.js "Halfter für Pferde" --all --out=halfter.json
 */

import { writeFileSync } from 'fs';
import { hitsToProducts } from './horze-transform.js';

const ALGOLIA_APP_ID = '07MEEIXG9B';
const ALGOLIA_API_KEY = '44bb8554a0efcb9f87dd10120eb15c52'; // public, search-only — same key horze.de's own frontend uses
const ALGOLIA_INDEX = 'horze_products_de_de';
const ALGOLIA_URL = `https://${ALGOLIA_APP_ID.toLowerCase()}-dsn.algolia.net/1/indexes/*/queries?x-algolia-agent=Algolia%20for%20JavaScript&x-algolia-api-key=${ALGOLIA_API_KEY}&x-algolia-application-id=${ALGOLIA_APP_ID}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchPage(category, page, hitsPerPage) {
  const res = await fetch(ALGOLIA_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      requests: [
        {
          indexName: ALGOLIA_INDEX,
          query: '',
          facetFilters: [[`collections:${category}`]],
          page,
          hitsPerPage,
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for Algolia query (page ${page})`);
  const data = await res.json();
  return data.results[0];
}

async function fetchAllPages(category, hitsPerPage) {
  const first = await fetchPage(category, 0, hitsPerPage);
  const products = [...hitsToProducts(first.hits)];
  console.error(`[horze-products] page 1/${first.nbPages} — ${first.hits.length} products (nbHits: ${first.nbHits})`);

  for (let page = 1; page < first.nbPages; page++) {
    await sleep(200); // be polite — sequential crawl, not parallel hammering
    const result = await fetchPage(category, page, hitsPerPage);
    console.error(`[horze-products] page ${page + 1}/${first.nbPages} — ${result.hits.length} products`);
    products.push(...hitsToProducts(result.hits));
  }

  return { nbHits: first.nbHits, nbPages: first.nbPages, products };
}

async function main() {
  const argv = process.argv.slice(2);
  const category = argv.find((a) => !a.startsWith('--'));
  const outArg = argv.find((a) => a.startsWith('--out='));
  const outFile = outArg ? outArg.slice('--out='.length) : null;
  const hitsPerPageArg = argv.find((a) => a.startsWith('--hitsPerPage='));
  const hitsPerPage = hitsPerPageArg ? parseInt(hitsPerPageArg.slice('--hitsPerPage='.length), 10) : 24;
  const all = argv.includes('--all');

  if (!category) {
    console.error('Usage: node horze-products.js "<category>" [--all] [--hitsPerPage=24] [--out=file.json]');
    process.exit(1);
  }

  console.error(`[horze-products] querying category "${category}"${all ? ' (--all: paginating through entire category)' : ''}`);

  const result = all
    ? await fetchAllPages(category, hitsPerPage)
    : (({ nbHits, nbPages, hits }) => ({ nbHits, nbPages, products: hitsToProducts(hits) }))(await fetchPage(category, 0, hitsPerPage));

  const out = JSON.stringify({ category, ...result }, null, 2);

  if (outFile) {
    writeFileSync(outFile, out);
    console.error(`[horze-products] ${result.products.length} products (of ${result.nbHits} total) saved to ${outFile}`);
  } else {
    console.log(out);
  }
}

main().catch((e) => {
  console.error('[horze-products] fatal error:', e.message);
  process.exit(1);
});
