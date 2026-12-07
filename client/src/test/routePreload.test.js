// @vitest-environment node
/**
 * The build reads the public routes out of src/routes.jsx to preload each page's code.
 * If the router is ever reformatted so the pattern stops matching, nothing breaks loudly:
 * first visits just get slower. These checks make that a failing test instead.
 */
import { describe, test, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { publicRoutes } from '../../build/routePreload.js';

const routes = publicRoutes(fileURLToPath(new URL('../routes.jsx', import.meta.url)));
const byPath = Object.fromEntries(routes.map((r) => [r.path, r]));
const matches = (url) => routes.find((r) => new RegExp(r.pattern).test(url))?.page;

describe('route preload table', () => {
  test('finds the public pages', () => {
    expect(routes.length).toBeGreaterThan(20);
    expect(byPath['']?.page).toBe('home/HomePage');
    expect(byPath.faq?.page).toBe('content/FaqPage');
    expect(byPath['styles/:slug']?.page).toBe('catalogue/StylePage');
  });

  test('a URL picks the right page, first match wins', () => {
    expect(matches('/')).toBe('home/HomePage');
    expect(matches('/styles/kano-babban-riga')).toBe('catalogue/StylePage');
    expect(matches('/academy/enrolled')).toBe('academy/EnrolledPage');
    expect(matches('/academy/foundations-of-tailoring')).toBe('academy/ProgrammePage');
    expect(matches('/blog/')).toBe('content/BlogPage');
  });

  test('leaves out signed-in areas and the catch-all', () => {
    expect(routes.filter((r) => r.path === '')).toHaveLength(1);
    expect(routes.some((r) => /^(account|admin)\//.test(r.page))).toBe(false);
    expect(routes.some((r) => r.path.includes('*'))).toBe(false);
    expect(matches('/account/orders')).toBeUndefined();
  });
});
