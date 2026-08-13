/**
 * nav-transform.js — pure HTML -> subcategory JSON transform for affenzahn.com category pages.
 *
 * No I/O, no dependencies. Portable: paste into any transform step that can run JS
 * (Movable Ink custom transform, a Lambda, etc.) — just call htmlToSubcategories(html, pageUrl).
 */

// Astro serializes hydration props as tagged tuples: [0, scalar] | [1, arrayOfNodes].
function unwrapAstroProps(node) {
  if (Array.isArray(node) && node.length === 2 && (node[0] === 0 || node[0] === 1)) {
    const [tag, payload] = node;
    return tag === 1 ? payload.map(unwrapAstroProps) : unwrapAstroProps(payload);
  }
  if (node && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, unwrapAstroProps(v)]));
  }
  return node;
}

function normalizeNavItem(entry) {
  if (!entry || typeof entry !== 'object' || !entry.value) return null;
  const fields = entry.value.fields || {};
  const fv = (key) => (fields[key] && typeof fields[key] === 'object' ? fields[key].value : undefined);

  const childrenWrap = fields.navigationItems;
  const children = Array.isArray(childrenWrap?.value)
    ? childrenWrap.value.map(normalizeNavItem).filter(Boolean)
    : [];

  const icon = fields.menuIcon && fields.menuIcon.value;

  return {
    label: fv('label') || null,
    url: fv('url') || null,
    icon: icon ? `https:${icon}` : null,
    children,
  };
}

function findNavigationRoot(html) {
  const islandRe = /<astro-island\b[^>]*\bprops="([^"]*)"[^>]*>/g;
  let match;
  while ((match = islandRe.exec(html))) {
    const decoded = match[1]
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
    let data;
    try {
      data = JSON.parse(decoded);
    } catch {
      continue;
    }
    if (data && data.navigation) return unwrapAstroProps(data).navigation;
  }
  return null;
}

// The CMS is inconsistent about trailing slashes on nav item urls (e.g. "c/sale/" vs "c/kinderschuhe") —
// normalize both sides before comparing.
function normSlug(u) {
  return (u || '').replace(/^c\//, '').replace(/\/$/, '');
}

function findBySlug(items, slug) {
  for (const item of items) {
    if (normSlug(item.url) === slug) return item;
    const nested = findBySlug(item.children, slug);
    if (nested) return nested;
  }
  return null;
}

// Some categories (e.g. "Tiere") nest real subcategories inside one or more "group" wrapper
// nodes that self-reference their parent's own url (a CMS placeholder for grouping, not a real
// destination — and there can be more than one, e.g. Tiere -> [Tiere, Specials], each wrapping
// their own leaves). Flatten those away; keep any node with a genuinely distinct url as-is.
function collectSubcategories(node) {
  const result = [];
  for (const child of node.children) {
    if (child.url === node.url && child.children.length > 0) {
      result.push(...collectSubcategories(child));
    } else {
      result.push(child);
    }
  }
  return result;
}

/**
 * @param {string} html - raw HTML of an affenzahn.com /c/<slug>/ category page
 * @param {string} pageUrl - the URL the HTML was fetched from (used to resolve the slug + build absolute links)
 * @returns {{label:string,url:string,icon:string|null}[]} subcategories, or the top-level category
 *   list (with a `_note`) if the slug couldn't be matched.
 */
function htmlToSubcategories(html, pageUrl) {
  const navRoot = findNavigationRoot(html);
  if (!navRoot) {
    throw new Error('No astro-island with a "navigation" prop found in this HTML.');
  }

  const topItems = navRoot?.main?.desktop?.fields?.navigationItems?.value || [];
  const topLevel = topItems.map(normalizeNavItem).filter(Boolean);

  const parsedUrl = new URL(pageUrl);
  const slugMatch = parsedUrl.pathname.match(/\/c\/([^/]+)\/?/);
  const slug = slugMatch ? normSlug(slugMatch[1]) : null;
  const match = slug ? findBySlug(topLevel, slug) : null;

  if (!match) {
    return {
      _note: `couldn't match slug "${slug}" — returning top-level categories`,
      categories: topLevel.map(({ label, url }) => ({ label, url })),
    };
  }

  const pathPrefix = parsedUrl.pathname.split('/c/')[0]; // e.g. "/de-de"
  return collectSubcategories(match).map(({ label, url: relUrl, icon }) => ({
    label,
    url: relUrl ? `${parsedUrl.origin}${pathPrefix}/c/${normSlug(relUrl)}/` : null,
    icon,
  }));
}

export { htmlToSubcategories };
