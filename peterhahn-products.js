#!/usr/bin/env node
/**
 * peterhahn-products.js — CLI for peterhahn.de product grid extraction, for any category.
 *
 * peterhahn.de has no JSON product API (see peterhahn-transform.js for why) and its category
 * pages sit behind a Cloudflare check that rejects plain HTTP clients (fetch()/curl get a 403
 * "Just a moment..." challenge page), so a real browser (Playwright/Chromium) is required just
 * to load the page — even though the product data itself is plain server-rendered HTML/JSON-LD,
 * not something a script needs to trigger via interaction.
 *
 * Usage:
 *   node peterhahn-products.js "<category-slug-or-url>" [--out=file.json]
 *   node peterhahn-products.js "<category-slug-or-url>" --all [--out=file.json]   # paginate through the whole category
 *
 * Examples:
 *   node peterhahn-products.js wollpullover
 *   node peterhahn-products.js "https://www.peterhahn.de/jeanshosen" --all --out=jeanshosen.json
 */

import { writeFileSync } from 'fs';
import { chromium } from 'playwright';
import { htmlToProducts } from './peterhahn-transform.js';

const BASE_URL = 'https://www.peterhahn.de';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function resolveCategoryUrl(input) {
  if (/^https?:\/\//i.test(input)) return input;
  return `${BASE_URL}/${input.replace(/^\/+/, '')}`;
}

async function fetchPage(page, url) {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  if (!response || !response.ok()) {
    throw new Error(`HTTP ${response ? response.status() : 'no response'} for ${url}`);
  }
  const html = await response.text();
  return htmlToProducts(html, url);
}

async function fetchAllPages(page, startUrl) {
  const products = [];
  let url = startUrl;
  let pageNum = 1;

  for (;;) {
    const result = await fetchPage(page, url);
    console.error(`[peterhahn-products] page ${pageNum} — ${result.products.length} products`);
    products.push(...result.products);

    if (!result.hasNextPage) break;
    url = result.nextPageUrl;
    pageNum += 1;
    await sleep(300); // be polite — sequential crawl, not parallel hammering
  }

  return { pageCount: pageNum, products };
}

async function main() {
  const argv = process.argv.slice(2);
  const category = argv.find((a) => !a.startsWith('--'));
  const outArg = argv.find((a) => a.startsWith('--out='));
  const outFile = outArg ? outArg.slice('--out='.length) : null;
  const all = argv.includes('--all');

  if (!category) {
    console.error('Usage: node peterhahn-products.js "<category-slug-or-url>" [--all] [--out=file.json]');
    process.exit(1);
  }

  const url = resolveCategoryUrl(category);
  console.error(`[peterhahn-products] fetching ${url}${all ? ' (--all: paginating through entire category)' : ''}`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ userAgent: USER_AGENT });
  const page = await context.newPage();

  let result;
  try {
    result = all ? await fetchAllPages(page, url) : { pageCount: 1, ...(await fetchPage(page, url)) };
  } finally {
    await browser.close();
  }

  const out = JSON.stringify({ category, sourceUrl: url, ...result }, null, 2);

  if (outFile) {
    writeFileSync(outFile, out);
    console.error(`[peterhahn-products] ${result.products.length} products (${result.pageCount} page(s)) saved to ${outFile}`);
  } else {
    console.log(out);
  }
}

main().catch((e) => {
  console.error('[peterhahn-products] fatal error:', e.message);
  process.exit(1);
});
