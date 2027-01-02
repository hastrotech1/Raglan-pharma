import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { AMOX, begin, expect, finishOrder, goTo, row, ROLES, test } from './helpers';

const settled = async (page: Page) => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(page.locator('[style*="opacity: 0"]')).toHaveCount(0);
};
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function scan(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect(violations.map((v) => `${page.url()} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test.describe('every page of every role', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  for (const role of ROLES) {
    test(`${role}: accessible, and no sideways scrolling at three widths`, async ({ page }) => {
      test.slow();
      await begin(page, role);
      const paths = await page
        .getByRole('navigation', { name: /main/i })
        .getByRole('link')
        .evaluateAll((links) => links.map((l) => l.getAttribute('href') ?? '/'));
      for (const path of paths) {
        await page.goto(path);
        await settled(page);
        await scan(page);
        for (const width of [768, 375]) {
          await page.setViewportSize({ width, height: 800 });
          expect.soft(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
        }
        await page.setViewportSize({ width: 1280, height: 800 });
      }
    });
  }

  for (const [role, path] of [
    ['Credit Control Clerk', '/credit?order=ord-125'],
    ['Sales Ledger Clerk', '/client-files?order=ord-124'],
    ['Sales Ledger Clerk', '/invoices?tab=all&invoice=inv-118'],
    ['Sales Administration', '/sales-admin?order=ord-127'],
    ['Warehouse Team Member', '/warehouse/pick?order=ord-121'],
    ['Warehouse Supervisor', '/warehouse/check?order=ord-122'],
    ['Manager', '/orders/ord-121'],
    ['Manager', '/clients/c-101'],
    ['System Administrator', '/admin?tab=audit'],
    ['System Administrator', '/admin?tab=permissions'],
    ['System Administrator', '/admin?tab=config'],
  ] as const) {
    test(`${path} is accessible`, async ({ page }) => {
      await begin(page, role);
      await page.goto(path);
      await (path.includes('=ord') || path.includes('=inv') ? expect(page.getByRole('dialog')).toBeVisible() : settled(page));
      await scan(page);
    });
  }

  test('the login page is accessible, and fits a phone', async ({ page }) => {
    await page.goto('/login');
    await settled(page);
    await page.getByText('Guided scenarios').click();
    await scan(page);
    await page.setViewportSize({ width: 375, height: 740 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});

test('a pick can be done with the keyboard alone', async ({ page }) => {
  await page.goto('/login');
  const card = page.getByRole('main').getByRole('button', { name: /^Warehouse Team Member/ }).first();
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: /dashboard/i })).toBeVisible();

  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: /skip/i });
  if (!(await skip.evaluate((el) => el === document.activeElement))) await skip.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  await page.goto('/warehouse/pick');
  const open = row(page, 'DEMO-0023').getByRole('button', { name: 'Pick' });
  await open.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Everything picked in full' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('textbox').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('DEMO-0023 picked')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  test('a salesman can open the menu and submit an order', async ({ page }) => {
    await begin(page, 'Salesman');
    await page.getByRole('button', { name: 'Open menu' }).tap();
    await page.getByRole('dialog').getByRole('link', { name: 'New order' }).tap();
    await page.getByRole('combobox', { name: /^Client/ }).selectOption({ label: 'Quillfeather Pharmacy (Demo)' });
    await finishOrder(page, [[AMOX, 3]]);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});

test('reduced motion removes movement', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await begin(page, 'Credit Control Clerk');
  await goTo(page, 'Credit applications');
  await page.getByRole('button', { name: 'Open application' }).first().click();
  const seconds = await page.getByRole('dialog').evaluate((d) => parseFloat(getComputedStyle(d).animationDuration));
  expect(seconds).toBeLessThan(0.02);
  await context.close();
});

test('an outage shows an error, and turning it off recovers', async ({ page }) => {
  await begin(page, 'Manager');
  await goTo(page, 'Orders');
  await page.getByRole('button', { name: 'Demo controls' }).click();
  await page.getByRole('menuitemcheckbox', { name: /Simulate an outage/ }).click();
  await expect(page.getByRole('alert').first()).toContainText('unavailable');
  await page.getByRole('button', { name: 'Demo controls' }).click();
  await page.getByRole('menuitemcheckbox', { name: /Simulate an outage/ }).click();
  await expect(page.getByRole('main')).toContainText('DEMO-0027');
});

test('the first load leaves out other pages', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', (r) => r.url().endsWith('.js') && scripts.push(r.url()));
  await page.goto('/login');
  await settled(page);
  expect(scripts.filter((s) => /AdminPage|OrderFormPage|ReportsPage|WarehouseCheckPage/.test(s))).toEqual([]);
});
