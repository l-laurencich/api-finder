// try writing code within this panel to modify your raw data source response
// as you write code, you'll see the return response printed in the debug panel below
// dataSourceData is automatically available so you'll have access to the raw Data Source Response
// you can include inputs like query parameters by clicking "Add a Variable" above

// easycosmetic.de /parfum listing tiles are "line" tiles ("zur Linie"), not single-SKU
// tiles: each links to a fragrance line's own page (e.g. multiple bottle sizes/concentrations),
// so — confirmed by checking the full SSR listing and a FetchNext pagination page for both
// the general /parfum and the Herrenparfum (?type=2) filter — there is no price/qty/type/care
// markup on these tiles at all, unlike the skincare grid (easycosmetic-transform.js). Only
// brand + line name + image + link are present.
//
// If dataSourceData is the FetchNext JSON response, unwrap it to the HTML string first.

let html = dataSourceData;
if (typeof html === "object" && html !== null) {
  html = (html.d && html.d.Items) || html.Items || "";
}

const doc = (new DOMParser()).parseFromString(html, "text/html");

function text(root, selector) {
  const el = root.querySelector(selector);
  if (!el) return null;
  const t = el.textContent.trim();
  return t.length ? t : null;
}

const products = [...doc.querySelectorAll("img.product")].map((img) => {
  // Each product image sits inside the line's own <a href="....aspx">.
  // Rooting on img.product (instead of the href) skips the handful of unrelated
  // .aspx links elsewhere on the page (login, returns, delivery-status, etc.).
  const a = img.closest("a");
  if (!a) return null;

  const brandImg = a.querySelector(".brand-logo img");

  const href = a.getAttribute("href") || "";
  const pathMatch = href.match(/https?:\/\/[^/]+(\/.*)$/);
  const path = pathMatch ? pathMatch[1] : href;
  const slugMatch = path.match(/([^/]+)\.aspx$/);

  const classes = (a.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean);

  return {
    sku: slugMatch ? slugMatch[1] : null,
    url: href,
    path: path,
    brand: brandImg ? brandImg.getAttribute("alt") : null,
    brandLogoUrl: brandImg ? brandImg.getAttribute("src") : null,
    line: text(a, ".range"), // the fragrance line/collection name, e.g. "Cool Water", "Terre d'Hermès"
    name: img.getAttribute("alt"),
    imageUrl: img.getAttribute("src"),
    imageAlt: img.getAttribute("alt"),
    available: classes.indexOf("available") !== -1,
    classes: classes,
  };
}).filter(Boolean);

return products;
