import { AMOX, ATOR, become, begin, expect, finishOrder, goTo, roleSelector, row, test } from './helpers';

test('journeys 1 and 6 to 10: existing client order, failed check, re-pick, dispatch and invoice', async ({ page }) => {
  test.slow();
  await begin(page, 'Salesman');
  await goTo(page, 'New order');
  await page.getByRole('combobox', { name: /^Client/ }).selectOption({ label: 'Quillfeather Pharmacy' });
  const reference = await finishOrder(page, [[AMOX, 4], [ATOR, 6]]);
  await expect(page.getByRole('list', { name: 'Order progress' }).locator('[aria-current="step"]')).toContainText('Released');

  await test.step('6. warehouse picks, and cannot dispatch', async () => {
    await become(page, 'Warehouse Team Member');
    await goTo(page, 'Picking');
    await row(page, reference).getByRole('button', { name: 'Pick' }).click();
    await page.getByRole('button', { name: 'Everything picked in full' }).click();
    await page.getByRole('button', { name: 'Confirm pick' }).click();
    await expect(page.getByText(`${reference} picked`)).toBeVisible();
    await goTo(page, 'Dispatch');
    await expect(row(page, 'ORD-0020')).toBeVisible();
    await expect(row(page, reference)).toHaveCount(0);
  });

  await test.step('7. supervisor fails the check', async () => {
    await become(page, 'Warehouse Supervisor');
    await goTo(page, 'Supervisor checks');
    await row(page, reference).getByRole('button', { name: 'Check' }).click();
    await page.getByRole('textbox', { name: `Quantity counted, ${AMOX}` }).fill('3');
    await page.getByRole('textbox', { name: `Quantity counted, ${ATOR}` }).fill('6');
    await page.getByRole('radio', { name: 'Fail, re-pick' }).check();
    await page.getByLabel(/^Reason/).selectOption({ label: 'Quantity below ordered' });
    await page.getByLabel(/^What was wrong/).fill('One amoxicillin pack missing.');
    await page.getByRole('button', { name: 'Fail and send back' }).click();
    await expect(page.getByText(`${reference} sent back`)).toBeVisible();
  });

  await test.step('8. re-pick shows the reason, then the check passes', async () => {
    await become(page, 'Warehouse Team Member');
    await goTo(page, 'Dispatch');
    await expect(row(page, 'ORD-0020')).toBeVisible();
    await expect(row(page, reference)).toHaveCount(0);
    await goTo(page, 'Picking');
    await expect(row(page, reference)).toContainText('One amoxicillin pack missing.');
    await row(page, reference).getByRole('button', { name: 'Re-pick' }).click();
    await page.getByRole('button', { name: 'Everything picked in full' }).click();
    await page.getByRole('button', { name: 'Confirm pick' }).click();
    await become(page, 'Warehouse Supervisor');
    await goTo(page, 'Supervisor checks');
    await row(page, reference).getByRole('button', { name: 'Check' }).click();
    await page.getByRole('textbox', { name: `Quantity counted, ${AMOX}` }).fill('4');
    await page.getByRole('textbox', { name: `Quantity counted, ${ATOR}` }).fill('6');
    await page.getByRole('radio', { name: 'Pass' }).check();
    await page.getByRole('button', { name: 'Save check' }).click();
    await expect(page.getByText(`${reference} passed`)).toBeVisible();
  });

  await test.step('9. warehouse dispatches', async () => {
    await become(page, 'Warehouse Team Member');
    await goTo(page, 'Dispatch');
    await row(page, reference).getByRole('button', { name: 'Dispatch' }).click();
    await page.getByRole('button', { name: 'Confirm dispatch' }).click();
    await expect(page.getByText('Dispatch recorded')).toBeVisible();
  });

  await test.step('10. Sales Ledger produces and views the invoice', async () => {
    await become(page, 'Sales Ledger Clerk');
    await goTo(page, 'Invoices');
    await row(page, reference).getByRole('button', { name: 'Produce invoice' }).click();
    const invoice = page.getByRole('dialog');
    await expect(invoice).toContainText('Not a demand for payment.');
    await expect(invoice).toContainText('£33.80');
    await expect(invoice).toContainText('Not calculated (OD-09)');
    await page.getByRole('button', { name: 'Close' }).first().click();
  });

  await test.step('the salesman reads who did what', async () => {
    await become(page, 'Salesman');
    await page.getByRole('searchbox', { name: 'Search orders' }).fill(reference);
    await page.keyboard.press('Enter');
    await page.getByRole('main').getByRole('link', { name: reference }).first().click();
    const timeline = page.getByRole('region', { name: 'Timeline' });
    for (const who of ['Alice Bennett', 'Tomoko Sato', 'Gareth Davies', 'Fiona Grant']) await expect(timeline.getByText(who).first()).toBeVisible();
  });
});

async function submitNewClient(page: Parameters<typeof begin>[0]) {
  await begin(page, 'Salesman');
  await goTo(page, 'New order');
  await page.getByText('New client', { exact: true }).click();
  await page.getByLabel(/^Pharmacy name/).fill('Fernmoor Pharmacy');
  await page.getByLabel(/^Contact name/).fill('Tess Marlow');
  await page.getByLabel(/^Phone/).fill('01632 960999');
  await page.getByLabel(/^Email/).fill('orders@fernmoor.example');
  await page.getByLabel(/^Address line 1/).fill('5 Mill Way');
  await page.getByLabel(/^Postcode/).fill('ZZ30 1AA');
  const reference = await finishOrder(page, [[AMOX, 2]]);
  await expect(page.getByRole('list', { name: 'Order progress' }).locator('[aria-current="step"]')).toContainText('Pending credit approval');
  await become(page, 'Credit Control Clerk');
  await goTo(page, 'Credit applications');
  await row(page, reference).getByRole('button', { name: 'Open application' }).click();
  return reference;
}

test('journeys 2, 4 and 5: new client, approval, client file, release', async ({ page }) => {
  const reference = await submitNewClient(page);
  await page.getByRole('radio', { name: /^Approve/ }).check();
  await page.getByLabel(/^Reason/).selectOption({ index: 1 });
  await page.getByLabel(/^Explanation/).fill('Details are complete.');
  await page.getByRole('button', { name: 'Record approval' }).click();
  await expect(page.getByText(`${reference} approved`)).toBeVisible();

  await become(page, 'Warehouse Team Member');
  await goTo(page, 'Picking');
  await expect(row(page, 'ORD-0023')).toBeVisible();
  await expect(row(page, reference)).toHaveCount(0);

  await become(page, 'Sales Ledger Clerk');
  await goTo(page, 'Client files');
  await row(page, reference).getByRole('button', { name: 'Open file' }).click();
  await page.getByRole('button', { name: 'Complete file and release order' }).click();
  await expect(page.getByText('Tick the box to complete the file.')).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Complete file and release order' }).click();
  await expect(page.getByText(`${reference} released`)).toBeVisible();

  await become(page, 'Warehouse Team Member');
  await goTo(page, 'Picking');
  await expect(row(page, reference)).toBeVisible();
});

test('journey 3: new client, rejection, internal notices', async ({ page }) => {
  const reference = await submitNewClient(page);
  await page.getByRole('radio', { name: /^Reject/ }).check();
  await page.getByLabel(/^Reason/).selectOption({ index: 1 });
  await page.getByLabel(/^Explanation/).fill('Not enough trading history.');
  await page.getByRole('button', { name: 'Record rejection' }).click();
  await expect(page.getByText(`${reference} rejected`)).toBeVisible();

  await become(page, 'Salesman');
  await goTo(page, 'Notifications');
  await page.getByRole('link', { name: `Open order ${reference}` }).first().click();
  await expect(page.getByRole('main')).toContainText('Not enough trading history.');

  await become(page, 'Sales Administration');
  await goTo(page, 'Review queue');
  await page.getByRole('tab', { name: 'Rejection notices' }).click();
  await row(page, reference).getByRole('button', { name: 'Record notice' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record notice' }).click();
  await expect(page.getByText('Nothing was sent to the client.')).toBeVisible();
});

test('a held order is kept, then released', async ({ page }) => {
  await begin(page, 'Sales Administration');
  await goTo(page, 'Review queue');
  await row(page, 'ORD-0027').getByRole('button', { name: 'Review' }).click();
  await page.getByRole('radio', { name: /^Keep it on hold/ }).check();
  await page.getByLabel(/^Reason/).selectOption({ index: 1 });
  await page.getByLabel(/^Explanation/).fill('Asking the client.');
  await page.getByRole('button', { name: 'Keep on hold' }).click();
  await expect(row(page, 'ORD-0027')).toContainText('On hold.');
  await row(page, 'ORD-0027').getByRole('button', { name: 'Review' }).click();
  await page.getByRole('radio', { name: /^Release the order/ }).check();
  await page.getByLabel(/^Reason/).selectOption({ index: 1 });
  await page.getByLabel(/^Explanation/).fill('Cleared.');
  await page.getByRole('button', { name: 'Release order' }).click();
  await expect(row(page, 'ORD-0027')).toHaveCount(0);
});

test('a draft can be saved half finished, survives a refresh, and can be deleted', async ({ page }) => {
  await begin(page, 'Salesman');
  await goTo(page, 'New order');
  await page.getByRole('combobox', { name: /^Client/ }).selectOption({ label: 'Quillfeather Pharmacy' });
  await page.getByRole('button', { name: `Add ${AMOX}` }).click();
  await page.getByRole('button', { name: `Remove ${AMOX}` }).click();
  await page.getByRole('button', { name: `Add ${ATOR}` }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Draft order/ })).toBeVisible();
  await page.reload();
  await page.getByRole('link', { name: 'Edit or submit' }).click();
  await expect(page.getByRole('spinbutton', { name: `Quantity of ${ATOR}` })).toHaveValue('1');
  await page.goBack();
  await page.getByRole('button', { name: 'Delete draft' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Orders' })).toBeVisible();
});

test('a dashboard guide leads one role through its own steps', async ({ page }) => {
  await begin(page, 'Warehouse Supervisor');
  await page.getByRole('button', { name: 'My guide' }).click();
  await expect(page.getByRole('menuitem', { name: /Pick an order/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: /Check a pick/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Supervisor checks' })).toBeVisible();
  const guide = page.getByRole('region', { name: 'Guide' });
  await expect(guide).toContainText('step 1 of 2');
  await guide.getByRole('button', { name: 'Next step' }).click();
  await expect(page.getByRole('tab', { name: 'History' })).toHaveAttribute('aria-selected', 'true');
  await expect(roleSelector(page, 'Warehouse Supervisor')).toBeVisible();

  // Another role does not see it.
  await become(page, 'Manager');
  await expect(guide).toHaveCount(0);
  await become(page, 'Warehouse Supervisor');
  // Signing out closes the guide. Only built-in data changes role without signing out.
  if (!process.env.DEMO_PASSWORD) await guide.getByRole('button', { name: 'Finish' }).click();
  await expect(guide).toHaveCount(0);
});
