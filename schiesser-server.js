#!/usr/bin/env node
/**
 * schiesser-server.js — local HTTP endpoint wrapping schiesser-transform.js.
 *
 * schiesser.com has no public JSON product endpoint (see schiesser-transform.js): category
 * pages are plain server-rendered HTML on an OXID eShop backend, with pagination via a
 * ?page=N query param on the same pretty URL. Unlike peterhahn.de, there's no bot-detection
 * JS challenge here — plain fetch() gets the same HTML a browser would — so this server just
 * wraps fetch + htmlToProducts behind an HTTP endpoint, no headless browser needed.
 *
 * Usage:
 *   node schiesser-server.js [--port=3000]
 *
 * Endpoint:
 *   GET /products?category=<slug-or-url>[&all=true]
 *
 * Examples:
 *   curl "http://localhost:3000/products?category=herrenbekleidung-unterwaesche"
 *   curl "http://localhost:3000/products?category=herrenbekleidung-oberbekleidung&all=true"
 *   curl "http://localhost:3000/products?category=https://www.schiesser.com/damenbekleidung-nachtwaesche/&all=true"
 */

import { createServer } from 'http';
import { htmlToProducts } from './schiesser-transform.js';

const BASE_URL = 'https://www.schiesser.com';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function resolveCategoryUrl(input) {
  if (/^https?:\/\//i.test(input)) return input;
  return `${BASE_URL}/${input.replace(/^\/+/, '')}`;
}

async function fetchPage(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return htmlToProducts(await res.text(), url);
}

async function fetchAllPages(startUrl) {
  const base = startUrl.split('?')[0].replace(/\/$/, '');
  const first = await fetchPage(startUrl);

  const products = [...first.products];
  const totalPages = first.pageCount || 1;

  for (let page = 2; page <= totalPages; page++) {
    await sleep(300); // be polite — sequential crawl, not parallel hammering
    const result = await fetchPage(`${base}/?page=${page}`);
    products.push(...result.products);
  }

  return { pageCount: totalPages, products };
}

async function main() {
  const argv = process.argv.slice(2);
  const portArg = argv.find((a) => a.startsWith('--port='));
  const port = portArg ? parseInt(portArg.slice('--port='.length), 10) : 3000;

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
    console.error(`[schiesser-server] GET /products?category=${category}${all ? '&all=true' : ''}`);

    try {
      const result = all ? await fetchAllPages(url) : { pageCount: 1, ...(await fetchPage(url)) };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ category, sourceUrl: url, ...result }, null, 2));
    } catch (e) {
      console.error('[schiesser-server] error:', e.message);
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
  });

  server.listen(port, () => {
    console.error(`[schiesser-server] listening on http://localhost:${port}`);
    console.error(`[schiesser-server] try: curl "http://localhost:${port}/products?category=herrenbekleidung-unterwaesche"`);
  });

  const shutdown = () => {
    console.error('\n[schiesser-server] shutting down...');
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
