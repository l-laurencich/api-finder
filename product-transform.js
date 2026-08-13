/**
 * product-transform.js — pure HTML -> product JSON transform for top4running.de category pages.
 *
 * top4running has no JSON product API: category pages are server-rendered HTML, and each
 * product tile carries clean data-* attributes (data-id, data-price, data-brand, data-category,
 * data-position, data-name) directly on its <a class="product-box-item-small"> tag. Pagination
 * is a plain path segment: /c/<slug>/page-<n> (36 products per page).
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

function attr(tag, name) {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`));
  return m ? decodeEntities(m[1]) : null;
}

/**
 * @param {string} html - raw HTML of a top4running.de /c/<slug>/ (or /c/<slug>/page-<n>/) category page
 * @param {string} pageUrl - the URL the HTML was fetched from (used to build absolute product links)
 * @returns {{totalCount: number|null, products: {id,name,brand,category,price,position,url,image}[]}}
 */
function htmlToProducts(html, pageUrl) {
  const origin = new URL(pageUrl).origin;

  const countMatch = html.match(/data-products-count="(\d+)"/);
  const totalCount = countMatch ? parseInt(countMatch[1], 10) : null;

  const tileRe = /<a\b[^>]*class="product-box-item-small[^"]*"[^>]*>/g;
  const products = [];
  let m;
  while ((m = tileRe.exec(html))) {
    const tag = m[0];
    const href = attr(tag, 'href');
    if (!href) continue;

    // Image lives just after the opening tag, inside a <picture>/<img> block.
    const afterTag = html.slice(tileRe.lastIndex, tileRe.lastIndex + 1000);
    const imgMatch = afterTag.match(/<img src="([^"]+)"/);

    products.push({
      id: attr(tag, 'data-id'),
      name: attr(tag, 'data-name'),
      brand: attr(tag, 'data-brand'),
      category: attr(tag, 'data-category'),
      price: attr(tag, 'data-price') !== null ? parseFloat(attr(tag, 'data-price')) : null,
      position: attr(tag, 'data-position') !== null ? parseInt(attr(tag, 'data-position'), 10) : null,
      url: `${origin}${href}`,
      image: imgMatch ? imgMatch[1] : null,
    });
  }

  return { totalCount, products };
}

export { htmlToProducts };
