/**
 * schiesser-transform.js — pure HTML -> product JSON transform for schiesser.com category pages.
 *
 * schiesser.com (OXID eShop under the hood — cookies show sid_key=oxid, and pretty-URL
 * category pages are internally served by index.php?cl=...) has no JSON product API.
 * Category pages (e.g. /herrenbekleidung-unterwaesche/) are plain server-rendered HTML —
 * no XHR/fetch call fires for the product grid at all, even after scrolling. NOTE:
 * /herrenbekleidung/ and similar top-level "-bekleidung/" URLs are WordPress landing/teaser
 * pages (WPBakery markup), not real listings — use the "-unterwaesche" / "-oberbekleidung" /
 * "-nachtwaesche" / "-themen" / "-bademode" style subcategory URLs from the main nav instead.
 *
 * Pagination is a plain query param on the same pretty URL: ?page=<n> (confirmed via the
 * rendered pagination widget's <a href="...?page=N" data-sch357-page="N"> links — the naive
 * guess of ?currentPage=N hits a generic sitewide search instead and ignores the category).
 * Each page embeds its own total page count in an HTML-entity-encoded JSON blob
 * (...&quot;pageCount&quot;:7,&quot;currentPage&quot;:1...) inside the
 * data-component-product-overview attribute.
 *
 * No I/O, no dependencies — call htmlToProducts(html, pageUrl) with a fetched page body.
 */

function decodeEntities(str) {
  return (str || '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

/**
 * @param {string} html - raw HTML of a schiesser.com category page (optionally ?page=<n>)
 * @param {string} pageUrl - the URL the HTML was fetched from (unused for link resolution —
 *   schiesser product links are already absolute — kept for signature parity with the other
 *   *-transform.js modules in this repo)
 * @returns {{totalCount: number|null, pageCount: number|null, currentPage: number|null, products: {id,name,price,url,image}[]}}
 */
function htmlToProducts(html, pageUrl) {
  const pageCountMatch = html.match(/pageCount&quot;:(\d+)/);
  const currentPageMatch = html.match(/currentPage&quot;:(\d+)/);
  const pageCount = pageCountMatch ? parseInt(pageCountMatch[1], 10) : null;
  const currentPage = currentPageMatch ? parseInt(currentPageMatch[1], 10) : null;

  const blocks = html.split("data-component-product-item=''").slice(1);
  const products = [];

  for (const block of blocks) {
    const idMatch = block.match(/"key":\s*"aid"\s*,\s*"value":\s*"([^"]+)"/);
    const urlMatch = block.match(/<a href="(https:\/\/www\.schiesser\.com\/[^"]+\.html[^"]*)"/);
    const nameMatch = block.match(/product-item__info__title">([^<]*)</);
    // Images can be lazy-loaded (placeholder in src, real image in data-src) or eager
    // (real image directly in src) — prefer data-src when the tag has one.
    const imgTagMatch = block.match(/<img\b[^>]*>/);
    let image = null;
    if (imgTagMatch) {
      const dataSrcMatch = imgTagMatch[0].match(/data-src="([^"]+)"/);
      const srcMatch = imgTagMatch[0].match(/\bsrc="([^"]+)"/);
      image = dataSrcMatch ? dataSrcMatch[1] : srcMatch ? srcMatch[1] : null;
    }
    // Sale items render two spans: pricetag--striked (crossed-out original) and
    // pricetag--sale (current price) — prefer the sale price when both are present.
    const priceMatch =
      block.match(/class="pricetag pricetag--sale">[\s\S]*?([\d.,]+)\s*€/) ||
      block.match(/class="pricetag">[\s\S]*?([\d.,]+)\s*€/);

    products.push({
      id: idMatch ? idMatch[1] : null,
      name: nameMatch ? decodeEntities(nameMatch[1]).trim() : null,
      price: priceMatch ? parseFloat(priceMatch[1].replace('.', '').replace(',', '.')) : null,
      url: urlMatch ? urlMatch[1].split('?')[0] : null,
      image,
    });
  }

  return { totalCount: null, pageCount, currentPage, products };
}

export { htmlToProducts };
