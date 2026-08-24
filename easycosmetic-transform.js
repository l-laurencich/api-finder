// try writing code within this panel to modify your raw data source response
// as you write code, you'll see the return response printed in the debug panel below
// dataSourceData is automatically available so you'll have access to the raw Data Source Response
// you can include inputs like query parameters by clicking "Add a Variable" above

// easycosmetic.de category pages are server-rendered (no JSON API for the initial grid).
// The only network call is POST /Services/Ajax.aspx/FetchNext, which returns the next batch
// of products as an HTML string (d.Items) — the same <li> markup used in the SSR page.
// This works on either: a full category page's HTML, or a raw Items HTML fragment.
// If dataSourceData is that FetchNext JSON response, unwrap it to the HTML string first.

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

// German number formatting: "." = thousands separator, "," = decimal separator.
function parseGermanNumber(str) {
  if (!str) return null;
  const cleaned = str.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? null : n;
}

const products = [...doc.querySelectorAll("img.product")].map((img) => {
  // Each product image sits inside the product's own <a href="....aspx">.
  // Rooting on img.product (instead of the href) skips the handful of unrelated
  // .aspx links elsewhere on the page (login, returns, delivery-status, etc.).
  const a = img.closest("a");
  if (!a) return null;

  const brandImg = a.querySelector(".brand-logo img");

  const priceIntegers = text(a, ".price-integers");
  const priceDecimals = text(a, ".price-decimals");
  const amount =
    priceIntegers !== null && priceDecimals !== null
      ? parseFloat(`${priceIntegers}.${priceDecimals}`)
      : null;
  const currency = text(a, ".price-currency") || "€";

  const original = parseGermanNumber(text(a, ".retail-value"));

  const savingBadgeText = text(a, ".saving-badge");
  const discountMatch = savingBadgeText && savingBadgeText.match(/(\d+)\s*%/);

  const basepriceRaw = text(a, ".baseprice");
  let pricePerUnitAmount = null;
  let pricePerUnitLabel = null;
  if (basepriceRaw) {
    const parts = basepriceRaw.split("/").map((s) => s.trim());
    pricePerUnitAmount = parseGermanNumber(parts[0]);
    pricePerUnitLabel = parts[1] || null;
  }

  // ".available" scoped to descendants of `a` only ever matches the inner
  // "verfügbar in X Größen" span (multi-variant tiles) — not the outer <a class="available">
  // stock-status class, since querySelector never matches the root element itself.
  const variantText = text(a, ".available");
  const variantMatch = variantText && variantText.match(/verfügbar in (\d+) Größen/);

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
    range: text(a, ".range"),
    type: text(a, ".type"),
    care: text(a, ".care"),
    name: img.getAttribute("alt"),
    imageUrl: img.getAttribute("src"),
    imageAlt: img.getAttribute("alt"),
    size: text(a, ".qty"),
    variantCount: variantMatch ? parseInt(variantMatch[1], 10) : null,
    available: classes.indexOf("available") !== -1,
    classes: classes,
    price: {
      currency: currency,
      amount: amount,
      formatted: amount !== null ? `${currency} ${amount.toFixed(2).replace(".", ",")}` : null,
      isFromPrice: !!a.querySelector(".price-from"),
      original: original,
      discountPercent: discountMatch ? parseInt(discountMatch[1], 10) : null,
      pricePerUnit: basepriceRaw,
      pricePerUnitAmount: pricePerUnitAmount,
      pricePerUnitLabel: pricePerUnitLabel,
    },
  };
}).filter(Boolean);

return products;
