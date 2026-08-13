/**
 * horze-transform.js — pure Algolia-hit -> product JSON transform for horze.de.
 *
 * Unlike peterhahn.de, horze.de's product grid is NOT server-rendered: it's a Shopify store whose
 * collection pages are powered client-side by Algolia (Shopify's own /collections/<handle>/products.json
 * returns an empty array for these collections because product membership is managed by the Algolia
 * index, not Shopify's native collection-product relationship). The XHR capture (capture.js /
 * analyze.js) found the real call: a POST to Algolia's multi-query endpoint with a *public,
 * search-only* API key already embedded in horze.de's own frontend JS — the same key anyone's
 * browser uses, so calling it directly is exactly what the site itself does. No headless browser,
 * no Cloudflare, no hosting required.
 *
 * Dynamic category = the human-readable `collections` facet value (e.g. "Halfter für Pferde"),
 * not Shopify's internal numeric collection_id — both work as an Algolia facetFilter, but the
 * readable name is what you'd actually want to plug in as a variable.
 *
 * No I/O, no dependencies — call hitsToProducts(hits) with the "hits" array from an Algolia response.
 */

const PRODUCT_URL_BASE = 'https://horze.de/products/';

/**
 * @param {object[]} hits - the `results[0].hits` array from an Algolia multi-query response
 * @returns {{name:string,brand:string|null,price:number,compareAtPrice:number|null,currency:string,url:string,image:string,sku:string}[]}
 */
function hitsToProducts(hits) {
  return hits.map((hit) => ({
    name: hit.product_title_full ?? hit.product_title ?? null,
    brand: hit.vendor ?? null,
    price: hit.price ?? null,
    compareAtPrice: hit.compare_at_price ?? null,
    currency: hit.currency ?? null,
    url: hit.url_canonical_localized ? `${PRODUCT_URL_BASE}${hit.url_canonical_localized}` : null,
    image: hit.image ?? null,
    sku: hit.sku ?? null,
  }));
}

export { hitsToProducts };
