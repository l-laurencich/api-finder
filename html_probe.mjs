import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
});
const page = await context.newPage();
await page.goto('https://www.affenzahn.com/de-de/c/kinderschuhe/', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
await page.waitForTimeout(2000);

const html = await page.content();
console.log('HTML length:', html.length);

// look for common SSR state markers
for (const marker of ['__remixContext', '__NEXT_DATA__', 'window.__', 'categoryId', 'gid://shopify/Collection']) {
  const idx = html.indexOf(marker);
  console.log(marker, '->', idx === -1 ? 'not found' : `found at ${idx}`);
}

await browser.close();
