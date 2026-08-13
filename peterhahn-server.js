#!/usr/bin/env node
/**
 * peterhahn-server.js — local HTTP endpoint wrapping peterhahn-products.js.
 *
 * peterhahn.de has no public JSON endpoint you can curl directly (unlike e.g. a Gatsby site's
 * /page-data/<path>/page-data.json): its category pages sit behind a Cloudflare JS challenge that
 * rejects plain HTTP clients, and the product grid is embedded HTML/JSON-LD, not a separate API
 * response (see peterhahn-transform.js). This server is the workaround — it keeps one headless
 * Chromium warm and exposes a plain HTTP endpoint in front of it, so you get curl/fetch-style
 * ergonomics locally even though the origin site doesn't offer that itself.
 *
 * Usage:
 *   node peterhahn-server.js [--port=3000]
 *
 * Endpoint:
 *   GET /products?category=<slug-or-url>[&all=true]
 *
 * Examples:
 *   curl "http://localhost:3000/products?category=wollpullover"
 *   curl "http://localhost:3000/products?category=jeanshosen&all=true"
 *   curl "http://localhost:3000/products?category=https://www.peterhahn.de/damen-schuhe&all=true"
 */

import { createServer } from 'http';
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

async function fetchPage(context, url) {
  const page = await context.newPage();
  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    if (!response || !response.ok()) {
      throw new Error(`HTTP ${response ? response.status() : 'no response'} for ${url}`);
    }
    const html = await response.text();
    return htmlToProducts(html, url);
  } finally {
    await page.close();
  }
}

async function fetchAllPages(context, startUrl) {
  const products = [];
  let url = startUrl;
  let pageNum = 1;

  for (;;) {
    const result = await fetchPage(context, url);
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
  const portArg = argv.find((a) => a.startsWith('--port='));
  const port = portArg ? parseInt(portArg.slice('--port='.length), 10) : 3000;

  console.error('[peterhahn-server] launching browser...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ userAgent: USER_AGENT });

  const server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://localhost:${port}`);

    if (reqUrl.pathname !== '/products') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'not found', hint: 'GET /products?category=<slug-or-url>[&all=true]' }));
      return;
    }

    const category = reqUrl.searchParams.get('category');
    if (!category) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'missing required query param: category' }));
      return;
    }

    const all = reqUrl.searchParams.get('all') === 'true';
    const url = resolveCategoryUrl(category);
    console.error(`[peterhahn-server] GET /products?category=${category}${all ? '&all=true' : ''}`);

    try {
      const result = all ? await fetchAllPages(context, url) : { pageCount: 1, ...(await fetchPage(context, url)) };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ category, sourceUrl: url, ...result }, null, 2));
    } catch (e) {
      console.error('[peterhahn-server] error:', e.message);
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
  });

  server.listen(port, () => {
    console.error(`[peterhahn-server] listening on http://localhost:${port}`);
    console.error(`[peterhahn-server] try: curl "http://localhost:${port}/products?category=wollpullover"`);
  });

  const shutdown = async () => {
    console.error('\n[peterhahn-server] shutting down...');
    server.close();
    await browser.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
