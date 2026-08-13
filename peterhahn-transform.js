/**
 * peterhahn-transform.js — pure HTML -> product JSON transform for peterhahn.de category pages.
 *
 * peterhahn.de has no JSON product API: category pages are server-rendered HTML, protected by a
 * Cloudflare JS challenge (plain fetch() gets a 403 "Just a moment..." page — a real browser via
 * Playwright is required, see peterhahn-products.js). Each page embeds its full product grid as
 * schema.org structured data in a <script type="application/ld+json"> ItemList block (used for SEO
 * rich results), which is a cleaner source than scraping product-tile markup. Pagination is a plain
 * path suffix: /<slug>, /<slug>-2, /<slug>-3, ... signaled by <link rel="next" href="..."> in <head>.
 *
 * No I/O, no dependencies — call htmlToProducts(html, pageUrl) with a fetched page body.
 */

function extractItemListJsonLd(html) {
  const re = /<script type="application\/ld\+json">(\{[^]*?"@type":"ItemList"[^]*?\})<\/script>/;
  const m = html.match(re);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/**
 * @param {string} html - raw HTML of a peterhahn.de category page (e.g. /wollpullover or /wollpullover-2)
 * @param {string} pageUrl - the URL the HTML was fetched from (unused for absolute links; peterhahn URLs are already absolute)
 * @returns {{products: {position:number,name:string,brand:string|null,price:number,currency:string,url:string,image:string}[], hasNextPage:boolean, nextPageUrl:string|null}}
 */
function htmlToProducts(html, pageUrl) {
  const listData = extractItemListJsonLd(html);
  const items = listData?.itemListElement ?? [];

  const products = items.map((entry) => {
    const item = entry.item ?? {};
    const url = item.url ?? null;
    // Brand isn't in the JSON-LD; it's the first path segment of the product slug
    // (e.g. "emilia-lay-rundhals-pullover-..." -> "Emilia Lay"), so leave it null here
    // and let callers derive it from the page if needed.
    return {
      position: entry.position ?? null,
      name: item.name ?? null,
      price: item.offers?.price ?? null,
      currency: item.offers?.priceCurrency ?? null,
      url,
      image: item.image ?? null,
    };
  });

  const nextMatch = html.match(/<link rel="next" href="([^"]+)">/);
  const nextPageUrl = nextMatch ? nextMatch[1] : null;

  return { products, hasNextPage: Boolean(nextPageUrl), nextPageUrl };
}

export { htmlToProducts };
