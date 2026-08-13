#!/usr/bin/env node
/**
 * capture.js — Agent 1: Network Capture (+ batch orchestration)
 *
 * Loads a URL in a real (headless) browser, waits for the page to finish
 * its initial data loading, and records every XHR/fetch request + response
 * body it sees. Dumps the result to a JSON file, then runs analyze.js's
 * scoring against it and prints a ranked shortlist.
 *
 * Single-URL usage:
 *   node capture.js "<url>" [outputFile] [--wait=3000] [--scroll]
 *
 * Example:
 *   node capture.js "https://www.guess.eu/de-de/guess/herren/neu-eingetroffen?subcategory=Guess-Men-NewIn%234d9bbf42-0196-4cd4-96a9-160f6e9c4f15&page=1" guess.json --scroll
 *
 * Batch usage (run capture + analyze for every {name, url} pair in a config file):
 *   node capture.js --config=categories.json [--wait=3000] [--scroll]
 *
 * Config file format:
 *   [
 *     { "name": "mens-new-in", "url": "https://..." },
 *     { "name": "womens-sale", "url": "https://..." }
 *   ]
 *
 * Each entry's capture dump is saved as <name>.json.
 */

import { chromium } from 'playwright';
import { writeFileSync, readFileSync } from 'fs';
import { analyzeCapture, printAnalysis } from './analyze.js';

const MAX_BODY_CHARS = 200_000; // don't blow up the dump file on huge responses

function getFlag(argv, prefix) {
  const found = argv.find(a => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

function parseArgs(argv) {
  const positional = argv.filter(a => !a.startsWith('--'));
  const waitArg = getFlag(argv, '--wait=');
  return {
    url: positional[0],
    outFileArg: positional[1],
    configFile: getFlag(argv, '--config='),
    waitMs: waitArg ? parseInt(waitArg, 10) : 3000,
    doScroll: argv.includes('--scroll'),
  };
}

function loadTargets({ url, outFileArg, configFile }) {
  if (configFile) {
    const config = JSON.parse(readFileSync(configFile, 'utf-8'));
    if (!Array.isArray(config)) {
      throw new Error(`${configFile} must contain a JSON array of {name, url} objects`);
    }
    return config.map((item, i) => {
      if (!item.name || !item.url) {
        throw new Error(`${configFile}: entry ${i} is missing "name" or "url"`);
      }
      return { name: item.name, url: item.url, outFile: `${item.name}.json` };
    });
  }

  return [{ name: null, url, outFile: outFileArg || 'capture.json' }];
}

// Captures every XHR/fetch call made while loading `url` in `page`.
async function captureUrl(page, url, { waitMs, doScroll }) {
  const entries = [];

  const onResponse = async (response) => {
    const request = response.request();
    const resourceType = request.resourceType();

    // We only care about calls that could be carrying structured data
    if (!['xhr', 'fetch'].includes(resourceType)) return;

    const entry = {
      url: response.url(),
      method: request.method(),
      status: response.status(),
      resourceType,
      requestHeaders: request.headers(),
      requestPostData: request.postData() || null,
      contentType: response.headers()['content-type'] || null,
      bodySnippet: null,
      bodyParsed: false,
    };

    try {
      const buf = await response.body();
      let text = buf.toString('utf-8');
      if (text.length > MAX_BODY_CHARS) {
        text = text.slice(0, MAX_BODY_CHARS) + '...[truncated]';
      }
      entry.bodySnippet = text;
      entry.bodyParsed = (entry.contentType || '').includes('json');
    } catch (e) {
      entry.bodySnippet = `[error reading body: ${e.message}]`;
    }

    entries.push(entry);
  };

  page.on('response', onResponse);

  console.error(`[capture] navigating to ${url}`);
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 }).catch((e) => {
    console.error(`[capture] navigation warning: ${e.message} (continuing anyway)`);
  });

  if (doScroll) {
    console.error('[capture] scrolling to trigger lazy-loaded / paginated requests...');
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(800);
    }
  }

  console.error(`[capture] waiting ${waitMs}ms for trailing requests...`);
  await page.waitForTimeout(waitMs);

  page.off('response', onResponse);

  return {
    sourceUrl: url,
    capturedAt: new Date().toISOString(),
    requestCount: entries.length,
    entries,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.url && !args.configFile) {
    console.error('Usage: node capture.js "<url>" [outputFile] [--wait=3000] [--scroll]');
    console.error('   or: node capture.js --config=<file.json> [--wait=3000] [--scroll]');
    process.exit(1);
  }

  const targets = loadTargets(args);

  console.error('[capture] launching browser...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  });

  for (const target of targets) {
    console.error(`\n[capture] === ${target.name || target.url} ===`);

    const page = await context.newPage();
    let dump;
    try {
      dump = await captureUrl(page, target.url, { waitMs: args.waitMs, doScroll: args.doScroll });
    } catch (e) {
      console.error(`[capture] failed to capture ${target.url}: ${e.message}`);
      await page.close();
      continue;
    }
    await page.close();

    writeFileSync(target.outFile, JSON.stringify(dump, null, 2));
    console.error(`[capture] done — ${dump.entries.length} XHR/fetch calls saved to ${target.outFile}`);

    const scored = analyzeCapture(dump);
    printAnalysis(scored, dump, { topN: 5 });
  }

  await browser.close();
}

main().catch((e) => {
  console.error('[capture] fatal error:', e);
  process.exit(1);
});
