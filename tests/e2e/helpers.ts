import { expect, test as base, type Page } from '@playwright/test';

/** Appwrite answers 401 when asked who is signed in and nobody is, and the browser logs that. */
const isSignedOut = (text: string) => Boolean(process.env.DEMO_PASSWORD) && text.includes('status of 401');

/** Fails a test on any uncaught error or console error, whatever else it checks. */
export const test = base.extend<{ noErrors: void }>({
  noErrors: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => message.type() === 'error' && !isSignedOut(message.text()) && problems.push(message.text()));
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const ROLES = [
  'Salesman',
  'Sales Administration',
  'Credit Control Clerk',
  'Sales Ledger Clerk',
  'Warehouse Team Member',
  'Warehouse Supervisor',
  'Manager',
  'System Administrator',
] as const;
/** Names the role selector shows, where they differ from the full name. */
const SHORT: Partial<Record<Role, string>> = {
  'Sales Administration': 'Sales Admin',
  'Credit Control Clerk': 'Credit Control',
  'Sales Ledger Clerk': 'Sales Ledger',
  'Warehouse Team Member': 'Warehouse',
  'Warehouse Supervisor': 'Supervisor',
  'System Administrator': 'System Admin',
};
export const roleSelector = (page: Page, role: Role) => page.getByRole('button', { name: new RegExp(`^Role ${SHORT[role] ?? role} ?,`) });
export type Role = (typeof ROLES)[number];

export const openDirectory = (page: Page) => page.getByRole('button', { name: /Browse directory/ }).click();
/** The first account with this role. The role comes last in the button's name. */
export const directoryAccount = (page: Page, role: Role) =>
  page.getByRole('list', { name: 'Directory accounts' }).getByRole('button', { name: new RegExp(`${SHORT[role] ?? role}$`) }).first();

/** Set by playwright.live.config.ts, where every account needs its password. */
const PASSWORD = process.env.DEMO_PASSWORD;

/** Signs in with one of the accounts in the directory. */
export async function begin(page: Page, role: Role) {
  await page.goto('/login');
  await openDirectory(page);
  await directoryAccount(page, role).click();
  if (PASSWORD) {
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.locator('button[type=submit]').click();
  }
  await expect(page.getByRole('heading', { level: 1, name: /dashboard/i })).toBeVisible();
}

/** Changes role with the selector in the top bar. On Appwrite, signs out, then in as someone else. */
export async function become(page: Page, role: Role) {
  if (PASSWORD) {
    await page.getByRole('button', { name: /^Role .*Your account$/ }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByLabel(/^Password/)).toBeVisible();
    return begin(page, role);
  }
  await page.getByRole('button', { name: /^Role .*Change role$/ }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${role}`) }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: /dashboard/i })).toBeVisible();
  await expect(roleSelector(page, role)).toBeVisible();
}

export const goTo = (page: Page, item: string) => page.getByRole('navigation', { name: /main/i }).getByRole('link', { name: item }).click();

export const row = (page: Page, reference: string) => page.getByRole('main').getByRole('listitem').filter({ hasText: reference });

/** Fills in and submits the order form, then returns the new order's reference. */
export async function finishOrder(page: Page, products: Array<[string, number]>) {
  for (const [name, quantity] of products) {
    await page.getByRole('button', { name: `Add ${name}` }).click();
    await page.getByRole('spinbutton', { name: `Quantity of ${name}` }).fill(String(quantity));
  }
  await page.getByRole('button', { name: 'Review order' }).click();
  await page.getByRole('button', { name: 'Submit order' }).click();
  const title = page.getByRole('heading', { level: 1, name: /^ORD-/ });
  await expect(title).toBeVisible();
  return ((await title.textContent()) ?? '').split(',')[0];
}

export const AMOX = 'Amoxicillin 500mg Capsules';
export const ATOR = 'Atorvastatin 20mg Film-Coated Tablets';
