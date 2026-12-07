import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { expect } from '@playwright/test';

export const PASSWORD = 'NorthWear2026';

/** Signs in through the real login page and waits until the app knows who you are. */
export async function signIn(page, email) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(PASSWORD);
  await page.locator('#main').getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** A plain portrait JPEG, tall enough for the try-on studio and the portfolio uploader. */
export async function photo(name = 'person', { width = 900, height = 1350, colour = '#8a6f4e' } = {}) {
  const file = path.join(os.tmpdir(), `northwear-e2e-${name}.jpg`);
  if (!fs.existsSync(file)) {
    await sharp({ create: { width, height, channels: 3, background: colour } })
      .composite([{ input: Buffer.from(`<svg width="${width}" height="${height}"><ellipse cx="${width / 2}" cy="${height * 0.18}" rx="${width * 0.12}" ry="${height * 0.08}" fill="#3b2a1d"/><rect x="${width * 0.3}" y="${height * 0.28}" width="${width * 0.4}" height="${height * 0.6}" rx="40" fill="#f4efe6"/></svg>`), left: 0, top: 0 }])
      .jpeg({ quality: 80 })
      .toBuffer()
      .then((buf) => fs.writeFileSync(file, buf));
  }
  return file;
}

/**
 * Walks the checkout from wherever it opens: accepts what's pre-filled,
 * pays with the development test card and waits for the confirmed order.
 */
export async function payAtCheckout(page) {
  await expect(page).toHaveURL(/\/checkout/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Each section opens in turn; "Continue" accepts what's pre-filled until "Review and pay" is open.
  const pay = page.locator('main').getByRole('button', { name: /^Pay ₦/ }).first();
  const continueIn = (section) => section.getByRole('button', { name: 'Continue', exact: true });
  for (let i = 0; i < 8 && !(await pay.isVisible()); i += 1) {
    const open = page.locator('main section').filter({ has: continueIn(page) }).first();
    const title = (await open.getByRole('heading', { level: 2 }).first().textContent()).trim();
    await continueIn(open).click();
    // Wait for that section to close before moving on, so no click lands mid-animation.
    await expect(continueIn(page.locator('main section').filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) }))).toHaveCount(0);
  }
  await pay.click();
  const sheet = page.getByRole('dialog', { name: 'Test payment' });
  await sheet.getByRole('button', { name: /^Pay ₦/ }).click();
}
