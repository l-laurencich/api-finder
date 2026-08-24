// try writing code within this panel to modify your raw data source response
// as you write code, you'll see the return response printed in the debug panel below
// dataSourceData is automatically available so you'll have access to the raw Data Source Response
// you can include inputs like query parameters by clicking "Add a Variable" above

// This transform is for the "complete the routine" / cart-popup upsell recommendation.
// dataSourceData here is the RAW TEXT response from the add-to-cart AJAX postback
// (POST to the product page's own URL with __EVENTTARGET=cart&__EVENTARGUMENT=Insert).
// It is NOT JSON and NOT plain HTML — it's the classic ASP.NET ScriptManager
// UpdatePanel partial-postback envelope: "<len>|updatePanel|cart|<html>|0|hiddenField|...".
// The recommended product's markup lives inside that "cart" panel's <html> segment,
// which we pull out with fixed start/end markers before handing it to DOMParser.

const startMarker = "updatePanel|cart|";
const endMarker = "|0|hiddenField|__VIEWSTATE";

const startIdx = dataSourceData.indexOf(startMarker);
const endIdx = dataSourceData.indexOf(endMarker, startIdx);
const panelHtml =
  startIdx !== -1 && endIdx !== -1
    ? dataSourceData.slice(startIdx + startMarker.length, endIdx)
    : "";

const doc = (new DOMParser()).parseFromString(panelHtml, "text/html");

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

const addedProductLink = doc.querySelector("a.cart");
const cartCount = text(doc, ".checkout-inner-block.icon");

const recA = doc.querySelector(".cart-popup-product");
let recommendedProduct = null;
if (recA) {
  const img = recA.querySelector(".cart-popup-image img");
  const ratingDiv = recA.querySelector(".rating");
  const ratingText = ratingDiv ? ratingDiv.textContent : "";
  const ratingValueMatch = ratingText.match(/([\d,]+)/);
  const ratingCountMatch = ratingText.match(/\((\d+)\)/);

  const priceIntegers = text(recA, ".price-integers");
  const priceDecimals = text(recA, ".price-decimals");
  const amount =
    priceIntegers !== null && priceDecimals !== null
      ? parseFloat(`${priceIntegers}.${priceDecimals}`)
      : null;
  const currency = text(recA, ".price-currency") || "€";

  const savingBadgeText = text(recA, ".saving-badge");
  const discountMatch = savingBadgeText && savingBadgeText.match(/(\d+)\s*%/);

  const href = recA.getAttribute("href") || "";
  const url = href.startsWith("http") ? href : `https://www.easycosmetic.de${href}`;

  const upsellLink = doc.querySelector(".cart-popup-upsell");
  const upsellHref = upsellLink ? upsellLink.getAttribute("href") || "" : "";
  const upsellIdMatch = upsellHref.match(/AddUpselling\('(\d+)'\)/);

  recommendedProduct = {
    upsellId: upsellIdMatch ? upsellIdMatch[1] : null, // pass to Cart.AddUpselling(id) to add it
    url: url,
    name: text(recA, ".name"),
    type: text(recA, ".type"),
    imageUrl: img ? img.getAttribute("src") : null,
    imageAlt: img ? img.getAttribute("alt") : null,
    size: text(recA, ".quantity"),
    rating: {
      value: ratingValueMatch ? parseGermanNumber(ratingValueMatch[1]) : null,
      count: ratingCountMatch ? parseInt(ratingCountMatch[1], 10) : null,
    },
    price: {
      currency: currency,
      amount: amount,
      formatted: amount !== null ? `${currency} ${amount.toFixed(2).replace(".", ",")}` : null,
      original: parseGermanNumber(text(recA, ".retailprice-value")),
      discountPercent: discountMatch ? parseInt(discountMatch[1], 10) : null,
      pricePerUnit: text(recA, ".baseprice"),
    },
  };
}

return {
  cartItemCount: cartCount ? parseInt(cartCount, 10) : null,
  cartUrl: addedProductLink ? addedProductLink.getAttribute("href") : null,
  popupHeader: text(doc, ".cart-upsell-header"),
  popupTeaser: text(doc, ".cart-upsell-teaser"),
  recommendedProduct: recommendedProduct,
};
