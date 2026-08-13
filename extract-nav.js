#!/usr/bin/env node
/**
 * extract-nav.js — CLI for affenzahn.com subcategory nav extraction.
 *
 * The data is server-rendered (no XHR/fetch call carries it — see nav-transform.js for why).
 * A plain HTTP GET returns it, no browser needed. Transform logic lives in nav-transform.js.
 *
 * Usage:
 *   node extract-nav.js "<category-page-url>" [--out=file.json]
 */

import { writeFileSync } from 'fs';
import { htmlToSubcategories } from './nav-transform.js';

async function main() {
  const argv = process.argv.slice(2);
  const url = argv.find((a) => !a.startsWith('--'));
  const outArg = argv.find((a) => a.startsWith('--out='));
  const outFile = outArg ? outArg.slice('--out='.length) : null;

  if (!url) {
    console.error('Usage: node extract-nav.js "<category-page-url>" [--out=file.json]');
    process.exit(1);
  }

  console.error(`[extract-nav] fetching ${url}`);
  const res = await fetch(url);
  if (!res.ok) {
    console.error(`[extract-nav] request failed: HTTP ${res.status}`);
    process.exit(1);
  }
  const html = await res.text();

  const result = htmlToSubcategories(html, url);
  const out = JSON.stringify(result, null, 2);

  if (outFile) {
    writeFileSync(outFile, out);
    console.error(`[extract-nav] saved to ${outFile}`);
  } else {
    console.log(out);
  }
}

main().catch((e) => {
  console.error('[extract-nav] fatal error:', e.message);
  process.exit(1);
});
