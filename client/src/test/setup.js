import '@testing-library/jest-dom/vitest';

// Browser shims, only where there is a DOM: build-tool tests run in plain Node.
if (typeof window !== 'undefined') {
  // jsdom lacks matchMedia; components use it.
  if (!window.matchMedia) {
    window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  }

  // jsdom has no layout: scrolling is a no-op in tests.
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
}
