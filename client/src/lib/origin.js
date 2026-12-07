/**
 * The site's public address, for canonical links, structured data and share links.
 * In the browser it's wherever the page was opened; when pages are prerendered at
 * build time there is no window, so the build sets it (from the API's sitemap).
 */
let configured = null;

export function setSiteOrigin(origin) {
  configured = origin ? String(origin).replace(/\/+$/, '') : null;
}

export function siteOrigin() {
  if (configured) return configured;
  return typeof window !== 'undefined' ? window.location.origin : 'https://northwear.ng';
}
