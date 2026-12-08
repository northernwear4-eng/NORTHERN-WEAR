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
  await expect(
    page.getByRole('heading', { name: /Thank you\. Your tailor has it from here/ })
  ).toBeVisible({ timeout: 45_000 });
});

test('design a garment, add it to the bag and check out', async ({ page }) => {
  await signIn(page, 'amina@northwear.test');
  await page.goto('/customise/kano-babban-riga');
  // Accept the suggested choices at each step until the piece is in the bag.
  const next = page
    .locator('main')
    .getByRole('button', { name: /^(Next: |Add to bag)/ })
    .first();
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
  await expect(
    page.getByRole('heading', { name: /Thank you\. Your tailor has it from here/ })
  ).toBeVisible({ timeout: 45_000 });
});

test('enrol on a programme and pay the fee', async ({ page }) => {
  await signIn(page, 'zainab@northwear.test');
  await page.goto('/academy/foundations-of-tailoring');
  await page
    .getByRole('link', { name: /^Enrol/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/academy\/enrol\//);

  await page.getByRole('button', { name: 'Continue', exact: true }).click(); // cohort
  await page.getByLabel('Phone (WhatsApp if you have it)').fill('08031234567');
  await page.getByRole('radio', { name: /I sew a little/ }).check({ force: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click(); // details
  await page.getByRole('button', { name: 'Continue', exact: true }).click(); // payment plan
  await page.getByRole('button', { name: /^Pay ₦/ }).click();
  await page
    .getByRole('dialog', { name: 'Test payment' })
    .getByRole('button', { name: /^Pay ₦/ })
    .click();

  await expect(
    page.getByRole('heading', { name: /Welcome to Foundations of Tailoring/i })
  ).toBeVisible({ timeout: 45_000 });
});

/** Fills in and sends a job application, three portfolio photos included. */
async function sendApplication(page, slug = 'client-stylist') {
  await page.goto(`/careers/apply/${slug}`);

  // A half-finished application is kept between visits; start from the first step either way.
  const firstStep = page.getByRole('navigation', { name: 'Progress' }).getByRole('button').first();
  if (await firstStep.isVisible().catch(() => false)) await firstStep.click();
  await page.getByLabel('Phone (WhatsApp if you have it)').fill('08031234567');
  await page.getByLabel('Town or city').fill('Kano');
  await page.getByLabel('Years of sewing or related work').fill('2');
  await page
    .getByLabel('Why this role?')
    .fill(
      'I sew kaftans for my family and neighbours and want to learn properly on a real workshop floor.'
    );
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  // Clear anything a saved draft brought back, then add three fresh photos.
  const remove = page.getByRole('button', { name: /^Remove photo/ });
  while (await remove.count()) await remove.first().click();

  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([
      await photo('work-1', { colour: '#2f4f4f' }),
      await photo('work-2', { colour: '#7a2e2e' }),
      await photo('work-3', { colour: '#c9b38a' }),
    ]);
  // Tick a skill the way a person does: on its label (the box itself is styled away).
  const skill = page.locator('input[name="skills"]').first();
  if (!(await skill.isChecked())) await page.locator('label:has(input[name="skills"])').first().click();
  await expect(skill).toBeChecked();
  await expect(
    page.getByRole('heading', { name: /Photos of things you’ve made 3 \/ 10/ })
  ).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await page.getByRole('button', { name: 'Send application' }).click();
  await expect(page.getByRole('heading', { name: 'Application sent' })).toBeVisible({
    timeout: 30_000,
  });
}

test('apply for a job with a portfolio', async ({ page }) => {
  await signIn(page, 'zainab@northwear.test');
  await sendApplication(page);
});

test('someone who signs up only to apply gets a careers dashboard, not a shop', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Hauwa Sani');
  await page.getByLabel('Email').fill(`hauwa${Date.now()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('needle-and-thread-1');
  await page.locator('#main').getByRole('button', { name: 'Create my account' }).click();
  await expect(page).not.toHaveURL(/\/register/);
  await sendApplication(page);

  await page.goto('/account');
  await expect(page.getByRole('heading', { name: 'Your applications' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Client Stylist' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Account' });
  await expect(nav.getByRole('link', { name: 'Applications' })).toBeVisible();
  for (const shop of ['Orders', 'Measurements', 'Wishlist', 'My try-ons']) {
    await expect(nav.getByRole('link', { name: shop })).toHaveCount(0);
  }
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
  // (Ibrahim, because the enrolment test makes Zainab a student.)
  await signIn(page, 'ibrahim@northwear.test');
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

test('buy shadda by the yard from the Market: paid in full, no measurements', async ({ page }) => {
  await signIn(page, 'ibrahim@northwear.test');
  await page.goto('/market');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Ready to wear, ready to cut' })
  ).toBeVisible();

  // Into the shadda shelf, then the product.
  await page
    .getByRole('navigation', { name: 'Market shelves' })
    .getByRole('link', { name: 'Shadda & brocade' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shadda & brocade' })).toBeVisible();
  await page
    .getByRole('link', { name: /Midnight Shadda/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Midnight Shadda' })).toBeVisible();

  // It's cut from 4 yards: the stepper starts there and can't go lower. Six yards, please.
  const qty = page.getByRole('group', { name: 'How many yards' });
  await expect(qty.getByRole('button', { name: 'One fewer' })).toBeDisabled();
  await qty.getByRole('button', { name: 'One more' }).click();
  await qty.getByRole('button', { name: 'One more' }).click();
  await expect(page.locator('main').getByText('₦90,000').first()).toBeVisible();
  await page.locator('main').getByRole('button', { name: 'Add to bag' }).click();

  const bag = page.getByRole('dialog', { name: /Your bag/ });
  await expect(bag.getByRole('link', { name: 'Midnight Shadda' })).toBeVisible();
  await bag.getByRole('button', { name: 'Checkout', exact: true }).click();

  // A Market-only bag skips measurements and the deposit option.
  await expect(page.getByRole('heading', { level: 2, name: 'Measurements' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'How you’d like to pay' })).toHaveCount(
    0
  );
  await payAtCheckout(page);
  await expect(page.getByRole('heading', { name: /We’re packing your order/ })).toBeVisible({
    timeout: 45_000,
  });
});

test('buy cloth and have it sewn: style, yards, measurements and a deposit on the sewing', async ({ page }) => {
  await signIn(page, 'amina@northwear.test');
  await page.goto('/market/midnight-shadda');
  await expect(page.getByRole('heading', { level: 1, name: 'Midnight Shadda' })).toBeVisible();

  // Sewing needs a style first.
  await page.getByText('Sew it for me').click();
  await page.locator('main').getByRole('button', { name: 'Add to bag' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Choose the style' })).toBeVisible();

  // A babban riga takes 9–12 yards: picking it tops the length up, and the total adds the sewing.
  await page.locator('label').filter({ hasText: 'Kano Babban Riga' }).click();
  await expect(page.getByRole('radio', { name: /Kano Babban Riga/ })).toBeChecked();
  await expect(page.getByRole('group', { name: 'How many yards' })).toContainText('9');
  await expect(page.locator('main dl').getByText('₦210,000')).toBeVisible(); // 9 × ₦15,000 + ₦75,000
  await page.getByPlaceholder(/Short sleeves/).fill('Wide sleeves, please');
  await page.locator('main').getByRole('button', { name: 'Add to bag' }).click();

  const bag = page.getByRole('dialog', { name: /Your bag/ });
  await expect(bag.getByText(/Sewn into/)).toContainText('Kano Babban Riga');
  await bag.getByRole('button', { name: 'Checkout', exact: true }).click();

  // Sewn cloth is measured, and the sewing can go on a deposit.
  await expect(page.getByRole('heading', { level: 2, name: 'Measurements' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'How you’d like to pay' })).toBeVisible();
  await payAtCheckout(page);
  await expect(page.getByRole('heading', { name: /Thank you/ })).toBeVisible({ timeout: 45_000 });
});

test('staff add a product to the Market and shoppers can buy it', async ({ page }) => {
  await signIn(page, 'staff@northwear.test');
  await page.goto('/admin/market');
  await expect(page.getByRole('heading', { level: 1, name: 'Products' })).toBeVisible();
  await page.getByRole('link', { name: 'Add product' }).click();

  const name = `Test Cap ${Date.now()}`;
  await page.getByLabel('Name').first().fill(name);
  await page.getByLabel('Category').selectOption({ label: 'Caps' });
  await page.getByLabel('Price per piece').fill('9500');
  await page.getByLabel('In stock').fill('3');
  await page.getByRole('button', { name: 'Add to the Market' }).click();
  await expect(page).toHaveURL(/\/admin\/market$/);
  await expect(page.getByRole('cell', { name: `${name} Caps` })).toBeVisible();

  // It's on the shelf straight away, with its stock.
  await page.goto('/market/c/caps');
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.locator('main').getByText('Only 3 pieces left')).toBeVisible();
});
