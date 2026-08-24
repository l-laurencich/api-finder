const { chromium } = require('playwright');
const https = require('https');
const { URL } = require('url');

const TARGET_URL = process.argv[2] || 'https://www.easycosmetic.de/parfum?type=2';

function fetchHttp1(method, urlStr, headers, postData) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const reqHeaders = { ...headers };
    delete reqHeaders['host'];
    reqHeaders['accept-encoding'] = 'identity';
    if (reqHeaders['sec-ch-ua'] && reqHeaders['sec-ch-ua'].includes('HeadlessChrome')) {
      reqHeaders['sec-ch-ua'] = reqHeaders['sec-ch-ua']
        .replace(/"HeadlessChrome";v="[0-9]+",\s*/, '')
        .replace('"Chromium"', '"Google Chrome"');
    }

    const req = https.request(
      {
        hostname: u.hostname,
        port: 443,
        path: u.pathname + u.search,
        method,
        headers: reqHeaders,
        ALPNProtocols: ['http/1.1'],
        rejectUnauthorized: true,
        timeout: 15000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('request timeout')));
    if (postData) req.write(postData);
    req.end();
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  });
  const page = await context.newPage();
  const captured = [];

  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    let u;
    try { u = new URL(url); } catch { return route.continue(); }
    if (!u.hostname.endsWith('easycosmetic.de')) return route.continue();

    try {
      const postDataBuf = req.postDataBuffer();
      const res = await fetchHttp1(req.method(), url, req.headers(), postDataBuf);

      if (['xhr', 'fetch'].includes(req.resourceType())) {
        captured.push({
          url, method: req.method(), status: res.status,
          postData: postDataBuf ? postDataBuf.toString('utf-8').slice(0, 500) : null,
          bodySnippet: res.body.toString('utf-8').slice(0, 1000),
        });
      }

      const headers = { ...res.headers };
      delete headers['content-encoding'];
      delete headers['transfer-encoding'];
      delete headers['content-length'];
      await route.fulfill({ status: res.status, headers, body: res.body });
    } catch (e) {
      console.error('[proxy] error for', url, e.message);
      await route.abort();
    }
  });

  console.error('[price-capture] navigating to', TARGET_URL);
  await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  console.error('[price-capture] waiting for late XHR/fetch...');
  await page.waitForTimeout(5000);

  console.error(`[price-capture] ${captured.length} xhr/fetch calls captured:`);
  for (const e of captured) {
    console.error(`  ${e.method} ${e.status} ${e.url}`);
  }

  const priceElCount = await page.evaluate(() => document.querySelectorAll('.price, [class*="price"]').length);
  console.error('[price-capture] elements matching [class*="price"] in final DOM:', priceElCount);

  const sampleTile = await page.evaluate(() => {
    const img = document.querySelector('img.product');
    const a = img ? img.closest('a') : null;
    return a ? a.outerHTML.slice(0, 1500) : null;
  });
  console.error('[price-capture] first product tile outerHTML after full render:');
  console.error(sampleTile);

  require('fs').writeFileSync(
    '/private/tmp/claude-501/-Users-lucaslaurencich-code-l-laurencich-api-finder/69f52703-a0d6-48fb-94ee-4823aae1b106/scratchpad/price-capture-result.json',
    JSON.stringify(captured, null, 2)
  );

  await browser.close();
}

main().catch((e) => { console.error('fatal:', e); process.exit(1); });
