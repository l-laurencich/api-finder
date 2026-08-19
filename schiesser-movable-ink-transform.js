/**
 * schiesser-movable-ink-transform.js — paste this directly into the Movable Ink
 * transformation panel for a Schiesser category-page data source.
 *
 * Not part of the Node pipeline (capture.js/analyze.js/extract-schiesser-products.js) —
 * this runs inside Movable Ink's own sandbox, where `dataSourceData` is the raw HTML
 * MI fetched from the category page URL you configured as the "API Endpoint", and
 * DOMParser is available. See schiesser-transform.js for the equivalent regex-based
 * version used by the local Node scripts, and CLAUDE.md for background on why
 * schiesser.com has no JSON product API to begin with.
 *
 * Verified against https://www.schiesser.com/herrenbekleidung-oberbekleidung/ (48 products,
 * 0 missing fields) and a later page of https://www.schiesser.com/damenbekleidung-nachtwaesche/.
 * Sale pricing (both struck-out original and reduced price) verified against
 * https://www.schiesser.com/sale/ — all 47 real items there carry both spans.
 * Single page only — this demo's MI data source URL is a fixed one-pager, no ?page=N handling.
 */

function parsePrice(el) {
  if (!el) return null;
  const m = el.textContent.match(/([\d.,]+)\s*€/);
  return m ? parseFloat(m[1].replace(".", "").replace(",", ".")) : null;
}

const doc = (new DOMParser()).parseFromString(dataSourceData, "text/html");

const products = [...doc.querySelectorAll("[data-component-product-item]")].map((el) => {
  const o = {};

  const titleEl = el.querySelector(".product-item__info__title");
  o.name = titleEl ? titleEl.textContent.trim() : null;

  // Sale items render two price spans: the struck-out original price and the reduced
  // sale price. Non-sale items render a single plain .pricetag with no sale/striked modifier.
  const strikedEl = el.querySelector(".pricetag.pricetag--striked");
  const saleEl = el.querySelector(".pricetag.pricetag--sale");
  const plainEl = el.querySelector(".pricetag:not(.pricetag--striked):not(.pricetag--sale)");

  o.onSale = !!saleEl;
  o.price = parsePrice(saleEl || plainEl);
  o.originalPrice = saleEl ? parsePrice(strikedEl) : null;

  const linkEl = el.querySelector(".product-item__wrapper > a");
  o.url = linkEl && linkEl.getAttribute("href") ? linkEl.getAttribute("href").split("?")[0] : null;

  // Images are sometimes lazy-loaded (real image in data-src, placeholder in src).
  const imgEl = el.querySelector("img.product-item__image");
  o.image = imgEl ? (imgEl.getAttribute("data-src") || imgEl.getAttribute("src")) : null;

  // data-component-product-item's own attribute holds no id — pull it from the sibling
  // wishlist-button component's embedded JSON instead (its "aid" field is the article id).
  const wishlistEl = el.querySelector("[data-component-wishlist-button]");
  if (wishlistEl) {
    const raw = wishlistEl.getAttribute("data-component-wishlist-button");
    const idMatch = raw.match(/"key":\s*"aid"\s*,\s*"value":\s*"([^"]+)"/);
    o.id = idMatch ? idMatch[1] : null;
  } else {
    o.id = null;
  }

  return o;
});

return products;
