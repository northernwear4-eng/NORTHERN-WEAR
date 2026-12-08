/**
 * The four journeys the business depends on, end to end in a real browser:
 * try-on → order, checkout, enrol and apply. Payments use the development
 * test card, which goes through the same signed webhook Paystack uses.
 */
import { test, expect } from '@playwright/test';
import { PASSWORD, payAtCheckout, photo, signIn } from './helpers.js';

test('try a style on, then order the look', async ({ page }) => {
  await signIn(page, 'amina@northwear.test');
  await page.goto('/styles/kano-babban-riga');
  await page.getByRole('button', { name: 'Try it on' }).first().click();

  const studio = page.getByRole('dialog').last();
  await studio.getByLabel('Drop your photo here').setInputFiles(await photo());
  const consent = studio.getByLabel(/I agree North Wear can use this photo/);
  if (await consent.isVisible().catch(() => false)) await consent.check();
  await studio.getByRole('button', { name: 'Choose a garment' }).click();
  await studio.getByRole('button', { name: 'Create my look' }).click();

  // The mock provider takes a moment, like the real one.
  const order = studio.getByRole('button', { name: /Order this look/ });
  await expect(order).toBeVisible({ timeout: 60_000 });
  await order.click();

  await payAtCheckout(page);
  await expect(page.getByRole('heading', { name: /Thank you\. Your tailor has it from here/ })).toBeVisible({ timeout: 45_000 });
});

test('design a garment, add it to the bag and check out', async ({ page }) => {
  await signIn(page, 'amina@northwear.test');
  await page.goto('/customise/kano-babban-riga');
  // Accept the suggested choices at each step until the piece is in the bag.
  const next = page.locator('main').getByRole('button', { name: /^(Next: |Add to bag)/ }).first();
  const bag = page.getByRole('dialog', { name: /Your bag/ });
  for (let i = 0; i < 10; i += 1) {
    const label = (await next.textContent()).trim(); // innerText would be the CSS-uppercased label
    if (label.startsWith('Add to bag')) break;
    await next.click();
    await expect(next).not.toHaveText(label);
  }
  await next.click();
  await expect(bag).toBeVisible();
  await bag.getByRole('button', { name: 'Checkout', exact: true }).click();
  await payAtCheckout(page);
  await expect(page.getByRole('heading', { name: /Thank you\. Your tailor has it from here/ })).toBeVisible({ timeout: 45_000 });
});

test('enrol on a programme and pay the fee', async ({ page }) => {
  await signIn(page, 'zainab@northwear.test');
  await page.goto('/academy/foundations-of-tailoring');
  await page.getByRole('link', { name: /^Enrol/ }).first().click();
  await expect(page).toHaveURL(/\/academy\/enrol\//);

  await page.getByRole('button', { name: 'Continue', exact: true }).click(); // cohort
  await page.getByLabel('Phone (WhatsApp if you have it)').fill('08031234567');
  await page.getByRole('radio', { name: /I sew a little/ }).check({ force: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click(); // details
  await page.getByRole('button', { name: 'Continue', exact: true }).click(); // payment plan
  await page.getByRole('button', { name: /^Pay ₦/ }).click();
  await page.getByRole('dialog', { name: 'Test payment' }).getByRole('button', { name: /^Pay ₦/ }).click();

  await expect(page.getByRole('heading', { name: /Welcome to Foundations of Tailoring/i })).toBeVisible({ timeout: 45_000 });
});

test('apply for a job with a portfolio', async ({ page }) => {
  await signIn(page, 'zainab@northwear.test');
  await page.goto('/careers/apply/client-stylist');

  // A half-finished application is kept between visits; start from the first step either way.
  const firstStep = page.getByRole('navigation', { name: 'Progress' }).getByRole('button').first();
  if (await firstStep.isVisible().catch(() => false)) await firstStep.click();
  await page.getByLabel('Phone (WhatsApp if you have it)').fill('08031234567');
  await page.getByLabel('Town or city').fill('Kano');
  await page.getByLabel('Years of sewing or related work').fill('2');
  await page.getByLabel('Why this role?').fill('I sew kaftans for my family and neighbours and want to learn properly on a real workshop floor.');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  // Clear anything a saved draft brought back, then add three fresh photos.
  const remove = page.getByRole('button', { name: /^Remove photo/ });
  while (await remove.count()) await remove.first().click();

  await page.locator('input[type="file"]').first().setInputFiles([await photo('work-1', { colour: '#2f4f4f' }), await photo('work-2', { colour: '#7a2e2e' }), await photo('work-3', { colour: '#c9b38a' })]);
  await page.locator('input[name="skills"]').first().check({ force: true });
  await expect(page.getByRole('heading', { name: /Photos of things you’ve made 3 \/ 10/ })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await page.getByRole('button', { name: 'Send application' }).click();
  await expect(page.getByRole('heading', { name: 'Application sent' })).toBeVisible({ timeout: 30_000 });
});

test('everyone lands on their own dashboard, and only sees theirs', async ({ page }) => {
  // The team sign in to the admin console...
  await signIn(page, 'tutor@northwear.test');
  await expect(page).toHaveURL(/\/admin$/);
  // ...and the customer's account isn't theirs: they're brought back to the console.
  await page.goto('/account/orders');
  await expect(page).toHaveURL(/\/admin$/);
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());

  // Customers sign in to their account; the admin console sends them back there.
  await signIn(page, 'zainab@northwear.test');
  await expect(page).toHaveURL(/\/account$/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('link', { name: 'Learning' })).toHaveCount(0); // not a student
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());

  // Signing in from the header goes straight to the dashboard too.
  await page.goto('/collections');
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Email' }).fill('admin@northwear.test');
  await dialog.getByRole('textbox', { name: 'Password' }).fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
});
