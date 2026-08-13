#!/usr/bin/env node
/**
 * extract-products.js — CLI for top4running.de product grid extraction.
 * Category pages are server-rendered HTML (no JSON API) — see product-transform.js.
 *
 * Usage:
 *   node extract-products.js "<category-page-url>" [--out=file.json]
 *   node extract-products.js "<category-page-url>" --all [--out=file.json]   # paginate through the whole category
 */

import { writeFileSync } from 'fs';
import { htmlToProducts } from './product-transform.js';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchPage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return htmlToProducts(await res.text(), url);
}

async function fetchAllPages(startUrl) {
  const base = startUrl.replace(/\/$/, '');
  const first = await fetchPage(startUrl);

  const products = [...first.products];
  const perPage = first.products.length;
  const totalPages = perPage > 0 ? Math.ceil(first.totalCount / perPage) : 1;

  console.error(`[extract-products] page 1/${totalPages} — ${first.products.length} products (total: ${first.totalCount})`);

  for (let page = 2; page <= totalPages; page++) {
    await sleep(300); // be polite — this is a plain sequential crawl, not parallel hammering
    const pageUrl = `${base}/page-${page}`;
    const result = await fetchPage(pageUrl);
    console.error(`[extract-products] page ${page}/${totalPages} — ${result.products.length} products`);
    products.push(...result.products);
  }

  return { totalCount: first.totalCount, products };
}

async function main() {
  const argv = process.argv.slice(2);
  const url = argv.find((a) => !a.startsWith('--'));
  const outArg = argv.find((a) => a.startsWith('--out='));
  const outFile = outArg ? outArg.slice('--out='.length) : null;
  const all = argv.includes('--all');

  if (!url) {
    console.error('Usage: node extract-products.js "<category-page-url>" [--all] [--out=file.json]');
    process.exit(1);
  }

  console.error(`[extract-products] fetching ${url}${all ? ' (--all: paginating through entire category)' : ''}`);

  const result = all ? await fetchAllPages(url) : await fetchPage(url);
  const out = JSON.stringify(result, null, 2);

  if (outFile) {
    writeFileSync(outFile, out);
    console.error(`[extract-products] ${result.products.length} products (of ${result.totalCount} total) saved to ${outFile}`);
  } else {
    console.log(out);
  }
}

main().catch((e) => {
  console.error('[extract-products] fatal error:', e.message);
  process.exit(1);
});
