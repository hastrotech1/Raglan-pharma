import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { become, begin, expect, test } from './helpers';

const scan = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
};
const main = (page: Page) => page.getByRole('navigation', { name: 'Main' });

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('an administrator adds, edits and deletes a user', async ({ page }) => {
  await begin(page, 'System Administrator');
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Add user' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add user' }).click();
  await expect(dialog.getByText('Choose a role.')).toBeVisible();
  await dialog.getByLabel(/^Full name/).fill('Nia Cole');
  await dialog.getByLabel(/^Email/).fill('nia.cole@elsewhere.example');
  await dialog.getByLabel(/^Phone/).fill('01632 960777');
  await dialog.getByLabel(/^Role/).selectOption({ label: 'Manager' });
  await dialog.getByLabel(/^Location/).selectOption('Head office');
  await dialog.getByRole('button', { name: 'Add user' }).click();
  await expect(dialog.getByText('Use a company address ending in @raglan.example.')).toBeVisible();
  await scan(page);
  await dialog.getByLabel(/^Email/).fill('nia.cole@raglan.example');
  await dialog.getByRole('button', { name: 'Add user' }).click();
  await expect(page.getByText('Nia Cole added')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('nia');
  await expect(page.getByRole('row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Actions for Nia Cole' }).click();
  await page.getByRole('menuitem', { name: 'Edit user' }).click();
  await dialog.getByLabel(/^Full name/).fill('Nia Hart');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Actions for Nia Hart' }).click();
  await page.getByRole('menuitem', { name: 'Delete user' }).click();
  await dialog.getByRole('button', { name: 'Delete user' }).click();
  await expect(page.getByText('No users match')).toBeVisible();
});

test('permissions change what one person can open', async ({ page }) => {
  await begin(page, 'System Administrator');
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Actions for Marcus Patel' }).click();
  await page.getByRole('menuitem', { name: 'Manage permissions' }).click();
  const editor = page.getByRole('dialog', { name: 'Permissions for Marcus Patel' });
  await editor.getByRole('checkbox', { name: /^See invoices/ }).check();
  await editor.getByRole('checkbox', { name: /^Record credit decisions/ }).uncheck();
  await expect(editor.getByText('2 changes')).toBeVisible();
  await scan(page);

  // Closing by accident does not lose the changes.
  await page.keyboard.press('Escape');
  await expect(editor.getByRole('alert')).toContainText('Close without saving?');
  await editor.getByRole('button', { name: 'Keep editing' }).click();
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(editor.getByRole('alert')).toContainText('will lose: record credit decisions.');
  await editor.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByRole('row', { name: /Marcus Patel/ })).toContainText('1 added, 1 removed');
  await page.getByRole('tab', { name: 'Audit log' }).click();
  await expect(page.getByRole('main')).toContainText('Added: See invoices. Removed: Record credit decisions.');

  await become(page, 'Credit Control Clerk');
  await main(page).getByRole('link', { name: 'Invoices' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible();
  await main(page).getByRole('link', { name: 'Credit applications' }).click();
  await expect(page.getByRole('main')).toContainText('ORD-0025');
  await expect(page.getByRole('button', { name: 'Open application' })).toHaveCount(0);
});

test('one permission is removed from several people, and their page closes', async ({ page }) => {
  await begin(page, 'System Administrator');
  await page.goto('/admin?tab=permissions');
  await page.getByLabel('Has permission').selectOption({ label: 'Dispatch checked orders' });
  await page.getByRole('checkbox', { name: 'Select all shown' }).check();
  const bar = page.getByRole('region', { name: 'Change selected users' });
  await expect(bar).toContainText('2 users selected');
  await bar.getByLabel('Permission').selectOption({ label: 'Dispatch checked orders' });
  await scan(page);
  await bar.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm removal' }).click();
  await expect(page.getByText('No users match')).toBeVisible();

  await become(page, 'Warehouse Team Member');
  await expect(main(page).getByRole('link', { name: 'Picking' })).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'Dispatch' })).toHaveCount(0);
  await page.goto('/warehouse/dispatch');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You do not have access to Dispatch');
});
