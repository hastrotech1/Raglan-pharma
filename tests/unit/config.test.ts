import { readFileSync } from 'node:fs';
import { DECISION_BY_ID } from '@/src/app/config/decisions';
import { GUIDES } from '@/src/app/config/guides';
import { NAV_ITEMS, navForRole, navItemForPath } from '@/src/app/config/navigation';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { addressFields, draftSchema, initialValues, submitSchema } from '@/src/features/orders/orderFormSchema';
import { checkSchema } from '@/src/features/warehouse/components/CheckForm';
import { quantitySchema } from '@/src/features/warehouse/quantities';
import { seedClients } from '@/src/mock/data/clients';

const messages = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) =>
  Object.fromEntries((result.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]));

describe('order form rules', () => {
  const empty = initialValues({ salesmanId: 'u-sales-1' });

  it('names each missing detail when submitting', () => {
    expect(Object.keys(messages(submitSchema.safeParse(empty)))).toEqual(expect.arrayContaining(['clientId', 'line1', 'postcode', 'lines']));
  });

  it('saves an unfinished draft', () => {
    expect(draftSchema.safeParse(empty).success).toBe(true);
    expect(messages(draftSchema.safeParse({ ...empty, clientMode: 'NEW' }))).toHaveProperty('newClientName');
  });

  it('accepts a complete order and refuses a bad quantity or email', () => {
    const client = seedClients[0];
    const complete = { ...empty, clientId: client.id, ...addressFields(client), lines: [{ productId: 'p-1', quantity: 2 }] };
    expect(submitSchema.safeParse(complete).success).toBe(true);
    for (const quantity of [0, 1.5, Number.NaN, 10000]) {
      expect(messages(submitSchema.safeParse({ ...complete, lines: [{ productId: 'p-1', quantity }] }))).toHaveProperty(['lines.0.quantity']);
    }
    expect(messages(submitSchema.safeParse({ ...complete, clientMode: 'NEW', newClientEmail: 'nope' })).newClientEmail).toMatch(/name@pharmacy/);
  });
});

describe('warehouse form rules', () => {
  const check = (counted: string, result: string, reason = '') =>
    messages(checkSchema.safeParse({ lines: [{ orderItemId: 'l1', ordered: 5, counted }], result, reasonCode: reason && 'DC-01', reasonText: reason }));

  it('passes only when the count equals the order', () => {
    expect(check('5', 'PASS')).toEqual({});
    expect(check('4', 'PASS')).toHaveProperty('result');
  });

  it('needs a reason to fail', () => {
    expect(Object.keys(check('4', 'FAIL'))).toEqual(['reasonCode', 'reasonText']);
    expect(check('4', 'FAIL', 'One short')).toEqual({});
  });

  it('treats an empty box as not counted', () => {
    expect(quantitySchema.safeParse('').success).toBe(false);
    expect(quantitySchema.safeParse('0').success).toBe(true);
    expect(quantitySchema.safeParse('-1').success).toBe(false);
  });
});

describe('navigation', () => {
  it('gives each of the eight roles a different menu', () => {
    const menus = ROLE_DEFINITIONS.map((r) => navForRole(r.code).map((i) => i.path).join());
    expect(menus).toHaveLength(8);
    expect(new Set(menus).size).toBe(8);
  });

  it.each([
    ['/orders/new', ['SALESMAN', 'SALES_ADMIN']],
    ['/orders/123/edit', ['SALESMAN', 'SALES_ADMIN']],
    ['/credit', ['CREDIT_CONTROL']],
    ['/warehouse/check', ['WAREHOUSE_SUPERVISOR']],
    ['/warehouse/dispatch', ['WAREHOUSE_TEAM']],
    ['/admin', ['SYSTEM_ADMIN']],
  ])('opens %s only to %j', (path, roles) => {
    expect(navItemForPath(path)?.roles).toEqual(roles);
  });

  it('gives every role its own guides, on pages that role can open', () => {
    for (const { code } of ROLE_DEFINITIONS) {
      expect(GUIDES[code].length).toBeGreaterThan(0);
      for (const { path } of GUIDES[code].flatMap((g) => g.steps)) {
        expect({ code, path, allowed: navItemForPath(path.split('?')[0])?.roles.includes(code) }).toEqual({ code, path, allowed: true });
      }
    }
    const ids = Object.values(GUIDES).flatMap((guides) => guides.map((g) => g.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(NAV_ITEMS.length).toBeGreaterThan(0);
  });
});

it('keeps every open decision from the directive in the register', () => {
  for (let n = 3; n <= 25; n += 1) expect(DECISION_BY_ID).toHaveProperty(`OD-${String(n).padStart(2, '0')}`);
});

it('keeps docs/DECISION_REGISTER.md in step with the register in the app', () => {
  const page = readFileSync('docs/DECISION_REGISTER.md', 'utf8');
  for (const [id, d] of Object.entries(DECISION_BY_ID)) expect(page).toContain(`| ${id} | **${d.topic}.** ${d.question} | ${d.currentBehaviour} | ${d.owner} |`);
});
