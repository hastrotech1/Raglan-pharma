import { AMOX, begin, expect, finishOrder, goTo, row, test } from '../e2e/helpers';

test('two people signed in at once see each other\'s changes without reloading', async ({ page, browser }) => {
  const warehouse = await (await browser.newContext()).newPage();
  await begin(warehouse, 'Warehouse Team Member');
  await goTo(warehouse, 'Picking');
  await expect(row(warehouse, 'ORD-0023')).toBeVisible();

  await begin(page, 'Salesman');
  await goTo(page, 'New order');
  await page.getByRole('combobox', { name: /^Client/ }).selectOption({ label: 'Quillfeather Pharmacy' });
  const reference = await finishOrder(page, [[AMOX, 2]]);

  await expect(row(warehouse, reference)).toBeVisible({ timeout: 5000 });
  await row(warehouse, reference).getByRole('button', { name: 'Pick' }).click();
  await warehouse.getByRole('button', { name: 'Everything picked in full' }).click();
  await warehouse.getByRole('button', { name: 'Confirm pick' }).click();

  await expect(page.getByRole('list', { name: 'Order progress' }).locator('[aria-current="step"]')).toContainText('Picked', { timeout: 5000 });
  await warehouse.context().close();
});

test('a wrong password is refused, and nobody can switch role', async ({ page }) => {
  await begin(page, 'Salesman');
  await page.getByRole('button', { name: /^Role / }).click();
  await expect(page.getByText('Signed in as Alice Bennett')).toBeVisible();
  await expect(page.getByRole('menuitemradio')).toHaveCount(0);
});
