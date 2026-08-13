#!/usr/bin/env node
/**
 * analyze.js — Agent 2: Endpoint Identification
 *
 * Reads the JSON dump produced by capture.js and scores each captured
 * XHR/fetch call on how likely it is to be the endpoint powering the
 * product grid/listing on the page. Prints a ranked shortlist.
 *
 * Usage:
 *   node analyze.js <captureFile> [--top=5] [--full]
 *
 * Example:
 *   node analyze.js guess.json --top=3
 */

import { readFileSync } from 'fs';

// Keys commonly present in product-listing API payloads (e-commerce agnostic)
const PRODUCT_KEY_HINTS = [
  'sku', 'productid', 'product_id', 'price', 'salesprice', 'listprice',
  'currency', 'imageurl', 'image', 'thumbnail', 'availability', 'instock',
  'variant', 'colorway', 'productname', 'title', 'brand', 'category',
  'masterid', 'itemgroupid', 'hits', 'facets', 'pagination', 'totalcount',
];

const URL_NEGATIVE_HINTS = [
  'analytics', 'tracking', 'pixel', 'gtm', 'segment', 'optimizely',
  'newsletter', 'consent', 'cookie', 'chat', 'recaptcha', 'sentry',
];

export function scoreEntry(entry) {
  let score = 0;
  const reasons = [];

  const urlLower = entry.url.toLowerCase();

  if (URL_NEGATIVE_HINTS.some(h => urlLower.includes(h))) {
    return { score: -100, reasons: ['looks like analytics/tracking/consent call'] };
  }

  if ((entry.contentType || '').includes('json')) {
    score += 3;
    reasons.push('JSON content-type');
  } else {
    return { score: -50, reasons: ['non-JSON response'] };
  }

  if (entry.status >= 200 && entry.status < 300) {
    score += 1;
  } else {
    score -= 5;
    reasons.push(`non-2xx status (${entry.status})`);
  }

  const bodyLower = (entry.bodySnippet || '').toLowerCase();
  let keyHits = 0;
  for (const hint of PRODUCT_KEY_HINTS) {
    if (bodyLower.includes(`"${hint}"`) || bodyLower.includes(hint)) {
      keyHits++;
    }
  }
  score += keyHits * 2;
  if (keyHits > 0) reasons.push(`${keyHits} product-like key(s) found in body`);

  // Arrays of repeated similar objects are a strong signal of a product list
  const arrayMatches = bodyLower.match(/\{\s*"[a-z0-9_]+"\s*:/g);
  if (arrayMatches && arrayMatches.length > 20) {
    score += 2;
    reasons.push('body contains many repeated object fields (likely a list)');
  }

  // URL path hints
  if (/search|product|listing|category|plp|grid|catalog/i.test(urlLower)) {
    score += 2;
    reasons.push('URL path suggests product listing endpoint');
  }

  // Bigger payloads are more likely to be data, not tiny beacons
  const bodyLen = (entry.bodySnippet || '').length;
  if (bodyLen > 2000) {
    score += 1;
    reasons.push('substantial response size');
  }

  return { score, reasons };
}

// Scores every entry in a capture dump and returns them sorted best-first.
export function analyzeCapture(dump) {
  const scored = dump.entries.map(entry => {
    const { score, reasons } = scoreEntry(entry);
    return { entry, score, reasons };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

// Prints a ranked shortlist (as produced by analyzeCapture) to the console.
export function printAnalysis(scored, dump, { topN = 5, showFull = false } = {}) {
  console.log(`\nAnalyzed ${dump.entries.length} XHR/fetch calls from: ${dump.sourceUrl}\n`);
  console.log(`Top ${Math.min(topN, scored.length)} candidate(s) for the product-data endpoint:\n`);

  scored.slice(0, topN).forEach((s, i) => {
    console.log(`#${i + 1}  [score ${s.score}]  ${s.entry.method} ${s.entry.url}`);
    console.log(`     status: ${s.entry.status}   content-type: ${s.entry.contentType}`);
    console.log(`     why: ${s.reasons.join('; ')}`);
    if (s.entry.requestPostData) {
      console.log(`     request body: ${s.entry.requestPostData.slice(0, 300)}`);
    }
    if (showFull) {
      console.log(`     response snippet:\n${s.entry.bodySnippet.slice(0, 1000)}\n`);
    }
    console.log('');
  });

  if (scored.length === 0 || scored[0].score <= 0) {
    console.log('No strong candidate found. Try re-running capture.js with --scroll,');
    console.log('or increase --wait, in case the product grid loads lazily.');
  }
}

// CLI entry point — only runs when this file is executed directly,
// not when imported (e.g. by capture.js for batch mode).
const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith('--'));
  const topArg = args.find(a => a.startsWith('--top='));
  const showFull = args.includes('--full');
  const topN = topArg ? parseInt(topArg.split('=')[1], 10) : 5;

  if (!file) {
    console.error('Usage: node analyze.js <captureFile> [--top=5] [--full]');
    process.exit(1);
  }

  const dump = JSON.parse(readFileSync(file, 'utf-8'));
  const scored = analyzeCapture(dump);
  printAnalysis(scored, dump, { topN, showFull });
}