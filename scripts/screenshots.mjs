// Takes the review screenshots. Start "npm run preview" first.
// Usage: npm run screenshots -- [folder] [address]
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const [folder = 'screenshots', address = 'http://localhost:4173'] = process.argv.slice(2);
const DESKTOP = { width: 1440, height: 900 };
const TABLET = { width: 820, height: 1180 };
const PHONE = { width: 390, height: 844 };

const SHOTS = [
  ['01-login', null, '/login', DESKTOP],
  ['02-salesman-dashboard', 'u-sales-1', '/', DESKTOP],
  ['03-new-order', 'u-sales-1', '/orders/new?clientId=c-101', DESKTOP],
  ['04-orders', 'u-sales-1', '/orders', DESKTOP],
  ['05-order-details', 'u-mgr-1', '/orders/ord-121', DESKTOP, true],
  ['06-sales-administration-review', 'u-admin-1', '/sales-admin?order=ord-127', DESKTOP],
  ['07-credit-application', 'u-credit-1', '/credit?order=ord-125', DESKTOP],
  ['08-client-file', 'u-ledger-1', '/client-files?order=ord-124', DESKTOP],
  ['09-picking', 'u-wh-1', '/warehouse/pick', DESKTOP],
  ['10-supervisor-check', 'u-sup-1', '/warehouse/check?order=ord-122', DESKTOP],
  ['11-dispatch', 'u-wh-1', '/warehouse/dispatch', DESKTOP],
  ['12-mock-invoice', 'u-ledger-1', '/invoices?tab=all&invoice=inv-118', DESKTOP],
  ['13-manager-dashboard', 'u-mgr-1', '/', DESKTOP, true],
  ['14-reports', 'u-mgr-1', '/reports', DESKTOP, true],
  ['15-administration', 'u-sys-1', '/admin', DESKTOP],
  ['16-permissions', 'u-sys-1', '/admin?tab=permissions', DESKTOP],
  ['17-demo-guide', 'u-mgr-1', '/demo-guide', DESKTOP],
  ['18-tablet-order-details', 'u-mgr-1', '/orders/ord-121', TABLET],
  ['19-phone-salesman-dashboard', 'u-sales-1', '/', PHONE],
  ['20-phone-new-order', 'u-sales-1', '/orders/new?clientId=c-101', PHONE],
  ['21-phone-re-pick', 'u-wh-1', '/warehouse/pick?order=ord-121', PHONE],
  ['22-phone-login', null, '/login', PHONE],
];

await mkdir(folder, { recursive: true });
const browser = await chromium.launch();
for (const [name, user, path, viewport, fullPage = false] of SHOTS) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const page = await context.newPage();
  if (user) await page.addInitScript((id) => sessionStorage.setItem('raglan-oms-demo-user', JSON.stringify(id)), user);
  await page.goto(address + path);
  await page.getByRole('heading', { level: 1, includeHidden: true }).waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${folder}/${name}.png`, fullPage });
  await context.close();
  console.log(name);
}
await browser.close();
