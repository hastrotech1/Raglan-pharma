import { test as plain, type Page } from '@playwright/test';
import { begin, expect, goTo, test } from './helpers';

const PRODUCTS = /\/assets\/ProductsPage.*\.js/;
const CLIENT = 'Quillfeather Pharmacy (Demo)';

// These use the plain test, because a blocked download always logs a console error.
plain('a page that fails to download once opens by itself', async ({ page }) => {
  await begin(page, 'Salesman');
  let requests = 0;
  await page.route(PRODUCTS, (route) => (++requests === 1 ? route.abort() : route.continue()));
  await goTo(page, 'Products');
  await expect(page.getByRole('heading', { level: 1, name: 'Products' })).toBeVisible();
  expect(requests).toBe(2);
});

plain('a page that keeps failing says so without looping, and Try again recovers', async ({ page }) => {
  await begin(page, 'Salesman');
  // What a host sends for a file that an update removed.
  await page.route(PRODUCTS, (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }));
  await goTo(page, 'Products');
  await expect(page.getByRole('alert')).toContainText('could not be downloaded');
  let loads = 0;
  page.on('load', () => (loads += 1));
  await page.waitForTimeout(1500);
  expect(loads).toBe(0);
  await expect(page.getByRole('navigation', { name: /main/i })).toBeVisible();

  await page.unroute(PRODUCTS);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Products' })).toBeVisible();
});

plain('the login page explains a failed download instead of staying blank', async ({ page }) => {
  await page.route(/\/assets\/LoginPage.*\.js/, (route) => route.abort());
  await page.goto('/login');
  await expect(page.getByRole('alert')).toContainText('could not be downloaded');
});

async function saveDraft(page: Page) {
  await goTo(page, 'New order');
  await page.getByRole('combobox', { name: /^Client/ }).selectOption({ label: CLIENT });
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Draft order/ })).toBeVisible();
  return new URL(page.url()).pathname;
}

test('drafts saved in two tabs are both kept, and each tab shows the other', async ({ page, context }) => {
  const other = await context.newPage();
  await begin(page, 'Salesman');
  await begin(other, 'Salesman');
  await goTo(other, 'Orders');
  await expect(other.getByRole('table')).toBeVisible();

  const first = await saveDraft(page);
  await expect(other.locator(`a[href="${first}"]`).first()).toBeVisible();
  const second = await saveDraft(other);
  expect(second).not.toBe(first);

  await goTo(page, 'Orders');
  for (const path of [first, second]) await expect(page.locator(`a[href="${path}"]`).first()).toBeVisible();
});

test('a draft changed in another tab is not overwritten', async ({ page, context }) => {
  await begin(page, 'Salesman');
  const path = await saveDraft(page);
  const other = await context.newPage();
  // Each tab signs in for itself.
  await begin(other, 'Salesman');
  for (const tab of [page, other]) {
    await tab.goto(`${path}/edit`);
    await expect(tab.getByLabel(/^Notes/)).toBeVisible();
  }
  await page.getByLabel(/^Notes/).fill('First tab');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Draft order/ })).toBeVisible();

  await other.getByLabel(/^Notes/).fill('Second tab');
  await other.getByRole('button', { name: 'Save draft' }).click();
  await expect(other.getByText('This draft was changed in another window.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('main')).toContainText('First tab');
});
