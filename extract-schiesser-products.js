#!/usr/bin/env node
/**
 * extract-schiesser-products.js — CLI for schiesser.com product grid extraction.
 * Category pages are server-rendered HTML (no JSON API) — see schiesser-transform.js.
 *
 * Usage:
 *   node extract-schiesser-products.js "<category-page-url>" [--out=file.json]
 *   node extract-schiesser-products.js "<category-page-url>" --all [--out=file.json]   # paginate through the whole category
 */

import { writeFileSync } from 'fs';
import { htmlToProducts } from './schiesser-transform.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchPage(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return htmlToProducts(await res.text(), url);
}

async function fetchAllPages(startUrl) {
  const base = startUrl.split('?')[0].replace(/\/$/, '');
  const first = await fetchPage(startUrl);

  const products = [...first.products];
  const totalPages = first.pageCount || 1;

  console.error(`[extract-schiesser-products] page 1/${totalPages} — ${first.products.length} products`);

  for (let page = 2; page <= totalPages; page++) {
    await sleep(300); // be polite — this is a plain sequential crawl, not parallel hammering
    const pageUrl = `${base}/?page=${page}`;
    const result = await fetchPage(pageUrl);
    console.error(`[extract-schiesser-products] page ${page}/${totalPages} — ${result.products.length} products`);
    products.push(...result.products);
  }

  return { totalCount: products.length, products };
}

async function main() {
  const argv = process.argv.slice(2);
  const url = argv.find((a) => !a.startsWith('--'));
  const outArg = argv.find((a) => a.startsWith('--out='));
  const outFile = outArg ? outArg.slice('--out='.length) : null;
  const all = argv.includes('--all');

  if (!url) {
    console.error('Usage: node extract-schiesser-products.js "<category-page-url>" [--all] [--out=file.json]');
    process.exit(1);
  }

  console.error(`[extract-schiesser-products] fetching ${url}${all ? ' (--all: paginating through entire category)' : ''}`);

  const result = all ? await fetchAllPages(url) : await fetchPage(url);
  const out = JSON.stringify(result, null, 2);

  if (outFile) {
    writeFileSync(outFile, out);
    console.error(`[extract-schiesser-products] ${result.products.length} products saved to ${outFile}`);
  } else {
    console.log(out);
  }
}

main().catch((e) => {
  console.error('[extract-schiesser-products] fatal error:', e.message);
  process.exit(1);
});
