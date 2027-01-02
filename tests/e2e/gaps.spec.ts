import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { AMOX, ATOR, become, begin, expect, finishOrder, goTo, row, test } from './helpers';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
const scan = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
};
const CLIENT = 'Quillfeather Pharmacy';
async function newOrder(page: Page, products: Array<[string, number]>) {
  await goTo(page, 'New order');
  await page.getByRole('combobox', { name: /^Client/ }).selectOption({ label: CLIENT });
  return finishOrder(page, products);
}

test('a forgotten password is reset with a code', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await scan(page);
  await page.getByLabel('Email').fill('alice.bennett@raglan.example');
  await page.getByRole('button', { name: 'Get a code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Enter your code' })).toBeVisible();
  await scan(page);
  const code = (await page.locator('strong').filter({ hasText: /^\d{6}$/ }).textContent()) ?? '';
  await page.getByLabel('Code').fill(code === '000000' ? '111111' : '000000');
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page.getByRole('alert')).toContainText('4 tries left');
  await page.getByLabel('Code').fill(code);
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Choose a new password' })).toBeVisible();
  await page.getByLabel('New password', { exact: true }).fill('correct horse');
  await page.getByLabel('Confirm password', { exact: true }).fill('correct house');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByText('The two passwords are different.')).toBeVisible();
  await scan(page);
  await page.getByLabel('Confirm password', { exact: true }).fill('correct horse');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Raglan OMS' })).toBeVisible();
  await page.getByLabel('Email').fill('alice.bennett@raglan.example');
  await page.getByLabel('Password', { exact: true }).fill('correct horse');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Salesman dashboard' })).toBeVisible();
  // The steps cannot be opened out of order.
  await page.goto('/reset-password');
  await expect(page.getByRole('heading', { level: 1, name: 'Forgot your password?' })).toBeVisible();
});

test('an unsaved order is never lost without asking', async ({ page }) => {
  await begin(page, 'Salesman');
  await goTo(page, 'New order');
  await page.getByLabel(/^Notes/).fill('Half finished');
  const ask = page.getByRole('dialog', { name: 'Leave without saving?' });
  await goTo(page, 'Products');
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel(/^Notes/)).toHaveValue('Half finished');
  await page.goBack();
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await page.getByRole('button', { name: /Change role$/ }).click();
  await page.getByRole('menuitemradio', { name: /^Manager/ }).click();
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel(/^Notes/)).toHaveValue('Half finished');
  // Saving, and then leaving, does not ask.
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Draft order/ })).toBeVisible();
  await goTo(page, 'New order');
  await page.getByLabel(/^Notes/).fill('Throw away');
  await goTo(page, 'Products');
  await ask.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Products' })).toBeVisible();
});

test('a submitted order is changed, then cancelled', async ({ page }) => {
  await begin(page, 'Salesman');
  const reference = await newOrder(page, [[AMOX, 4]]);
  await page.getByRole('link', { name: 'Change order' }).click();
  await page.getByRole('spinbutton', { name: `Quantity of ${AMOX}` }).fill('900');
  await expect(page.getByText(/^Only \d+ in stock/)).toBeVisible();
  await page.getByRole('spinbutton', { name: `Quantity of ${AMOX}` }).fill('7');
  await scan(page);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('region', { name: 'Timeline' })).toContainText(`${AMOX} 4 to 7`);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Reason/).selectOption({ label: 'Entered by mistake' });
  await dialog.getByLabel(/^Explanation/).fill('Wrong branch.');
  await dialog.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByRole('list', { name: 'Order progress' })).toContainText('Cancelled');
  await expect(page.getByRole('link', { name: 'Change order' })).toHaveCount(0);
  await scan(page);
  await become(page, 'Warehouse Team Member');
  await goTo(page, 'Picking');
  await expect(row(page, 'ORD-0023')).toBeVisible();
  await expect(row(page, reference)).toHaveCount(0);
});

test('a short pick is sent in part, and stock releases the back order', async ({ page }) => {
  await begin(page, 'Salesman');
  const reference = await newOrder(page, [[AMOX, 4], [ATOR, 2]]);
  await become(page, 'Warehouse Team Member');
  await goTo(page, 'Picking');
  await row(page, reference).getByRole('button', { name: 'Pick' }).click();
  await page.getByRole('textbox', { name: `Quantity picked, ${AMOX}` }).fill('1');
  await page.getByRole('textbox', { name: `Quantity picked, ${ATOR}` }).fill('2');
  await expect(page.getByRole('radio', { name: /^Send what was picked/ })).toBeChecked();
  await scan(page);
  await page.getByRole('button', { name: 'Confirm pick' }).click();
  await expect(page.getByText(/^The shortage is on back order ORD-/)).toBeVisible();
  await become(page, 'Sales Administration');
  await page.goto('/sales-admin?tab=back-orders');
  await expect(page.getByRole('main')).toContainText(`3 x ${AMOX}`);
  await become(page, 'Warehouse Supervisor');
  await goTo(page, 'Products');
  await page.getByRole('button', { name: `Record stock of ${AMOX}` }).click();
  await page.getByLabel(/^Units received/).fill('20');
  await scan(page);
  await page.getByRole('button', { name: 'Record stock', exact: true }).click();
  await expect(page.getByText(/^Back orders released: ORD-/)).toBeVisible();
});

test('clients are assigned together, and one is corrected', async ({ page }) => {
  await begin(page, 'Sales Administration');
  await goTo(page, 'Clients');
  await page.getByRole('combobox', { name: 'Salesman' }).selectOption({ label: 'Alice Bennett' });
  await page.getByRole('checkbox', { name: `Select ${CLIENT}` }).check();
  await page.getByLabel('Assign to').selectOption({ label: 'David Owen' });
  await scan(page);
  await page.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByText('1 client assigned to David Owen')).toBeVisible();
  await expect(page.getByRole('link', { name: CLIENT })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Salesman' }).selectOption({ label: 'David Owen' });
  await page.getByRole('link', { name: CLIENT }).click();
  await page.getByRole('button', { name: 'Edit client' }).click();
  await page.getByRole('dialog').getByLabel(/^Phone/).fill('01632 960555');
  await scan(page);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('main')).toContainText('01632 960555');
});

test('a document is added to a client file and comes back the same', async ({ page }) => {
  await begin(page, 'Sales Ledger Clerk');
  await goTo(page, 'Client files');
  await page.getByRole('button', { name: 'Open file' }).first().click();
  const content = Buffer.from('%PDF-1.4 licence');
  await page.getByLabel('Choose a document').setInputFiles({ name: 'licence.pdf', mimeType: 'application/pdf', buffer: content });
  await expect(page.getByRole('list', { name: 'Documents' })).toContainText('licence.pdf');
  await scan(page);
  await page.reload();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download licence.pdf' }).click();
  expect(await readFile(await (await download).path())).toEqual(content);
  await page.getByLabel('Choose a document').setInputFiles({ name: 'page.html', mimeType: 'text/html', buffer: content });
  await expect(page.getByText('Choose a PDF, JPG or PNG file.')).toBeVisible();
});

test('orders and the report are exported', async ({ page }) => {
  await begin(page, 'Manager');
  await goTo(page, 'Orders');
  await page.getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Invoiced' });
  const save = async () => {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export' }).click();
    return readFile(await (await download).path(), 'utf8');
  };
  await expect(page.getByRole('table')).toBeVisible();
  const lines = (await save()).split('\r\n');
  expect(lines[0]).toContain('Reference,Client,Account,Status');
  expect(lines.length).toBeGreaterThan(16);
  expect(lines.slice(1).every((l) => l.includes(',Invoiced,'))).toBe(true);
  await goTo(page, 'Reports');
  expect(await save()).toContain('Summary,Total orders,');
});

test('a new reason and a new product can be used straight away', async ({ page }) => {
  await begin(page, 'System Administrator');
  await page.goto('/admin?tab=reference');
  await page.getByRole('button', { name: 'Add a reason: Order cancelled' }).click();
  await page.getByRole('dialog').getByLabel(/^Reason/).fill('Price disagreement');
  await page.getByRole('button', { name: 'Save reason' }).click();
  await expect(page.getByText('Price disagreement')).toBeVisible();
  await scan(page);
  await goTo(page, 'Products');
  await page.getByRole('button', { name: 'Add product' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Name/).fill('Sertraline 50mg Tablets');
  await dialog.getByLabel(/^Code/).fill('SERT-50-28');
  await dialog.getByLabel(/^Pack size/).fill('28 Tablets');
  await dialog.getByLabel(/^Price/).fill('3.10');
  await scan(page);
  await dialog.getByRole('button', { name: 'Add product' }).click();
  await become(page, 'Salesman');
  await newOrder(page, [['Sertraline 50mg Tablets', 1]]);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.getByRole('dialog').getByLabel(/^Reason/).selectOption({ label: 'Price disagreement' });
});
