import { ACTIONS } from '@/appwrite/actions';
import { BUCKET_ID, DATABASE_ID, FUNCTION_ID, SIGNAL_ROW, SIGNAL_TABLE, TABLE_DEFINITIONS } from '@/appwrite/schema';
import { Server, type Backend } from '@/appwrite/server';
import { ConflictError, Store, type Database } from '@/appwrite/store';
import { createSeedState } from '@/src/mock/data';
import * as config from '@/src/services/appwrite/config';
import type { OrderSummaryView } from '@/src/types/domain';

const SALES = 'u-sales-1';
const PICKER = 'u-wh-1';
const SYSTEM = 'u-sys-1';
const MANAGER = 'u-mgr-1';

interface Operation {
  action: string;
  tableId: string;
  rowId?: string;
  data: unknown;
}
type Row = Record<string, unknown> & { $id: string };
const taken = () => Object.assign(new Error('Conflict'), { code: 409 });

/** Just enough of Appwrite's database: whole transactions, unique row IDs, and the filters the store uses. */
function fakeDatabase() {
  const tables = new Map<string, Map<string, Row>>();
  const pending = new Map<string, Operation[]>();
  const table = (id: string) => tables.get(id) ?? tables.set(id, new Map()).get(id)!;
  let transactions = 0;
  const database = {
    async listRows({ tableId, queries = [] }: { tableId: string; queries?: string[] }) {
      let rows = [...table(tableId).values()].sort((a, b) => a.$id.localeCompare(b.$id));
      for (const q of queries.map((text) => JSON.parse(text) as { method: string; attribute?: string; values: unknown[] })) {
        const field = q.attribute ?? '';
        if (q.method === 'equal') rows = rows.filter((r) => q.values.includes(r[field]));
        if (q.method === 'greaterThan') rows = rows.filter((r) => Number(r[field]) > Number(q.values[0]));
        if (q.method === 'cursorAfter') rows = rows.slice(rows.findIndex((r) => r.$id === q.values[0]) + 1);
        if (q.method === 'limit') rows = rows.slice(0, Number(q.values[0]));
      }
      return { rows, total: rows.length };
    },
    async createTransaction() {
      const $id = `t${(transactions += 1)}`;
      pending.set($id, []);
      return { $id };
    },
    async createOperations({ transactionId, operations }: { transactionId: string; operations: Operation[] }) {
      pending.get(transactionId)?.push(...operations);
    },
    async updateTransaction({ transactionId }: { transactionId: string }) {
      const operations = pending.get(transactionId) ?? [];
      if (operations.some((o) => o.action === 'create' && table(o.tableId).has(String(o.rowId)))) throw taken();
      for (const { action, tableId, rowId = '', data } of operations) {
        if (action === 'create' || action === 'upsert') table(tableId).set(rowId, { ...(data as object), $id: rowId });
        if (action === 'bulkUpsert') for (const row of data as Row[]) table(tableId).set(row.$id, row);
        if (action === 'bulkDelete') {
          const [query] = (data as { queries: string[] }).queries;
          for (const id of (JSON.parse(query) as { values: string[] }).values) table(tableId).delete(id);
        }
      }
    },
  };
  return { database: database as unknown as Database, table };
}

async function seeded() {
  const fake = fakeDatabase();
  const store = new Store(fake.database);
  await store.refresh();
  await store.save(createSeedState(), { action: 'setup', actorId: null });
  const accounts = {
    get: jest.fn(async () => ({ status: true, email: '', name: '', emailVerification: false })),
    create: jest.fn(),
    updateStatus: jest.fn(),
    updateEmail: jest.fn(),
    updateName: jest.fn(),
    updatePassword: jest.fn(),
    deleteSessions: jest.fn(),
    delete: jest.fn(async () => ({})),
  };
  const backend = { database: fake.database, accounts, files: { listFiles: async () => ({ files: [] }) } } as unknown as Backend;
  const server = new Server();
  const ask = async (actorId: string, action: string, ...args: unknown[]) => (await server.handle(backend, actorId, [{ action, args }])).results[0];
  const value = async <T,>(actorId: string, action: string, ...args: unknown[]) => {
    const result = await ask(actorId, action, ...args);
    if (!result.ok) throw new Error(result.problem.detail);
    return result.value as T;
  };
  return { ...fake, store, accounts, backend, ask, value };
}

const delivery = { line1: '1 High Street', city: 'Testford', postcode: 'ZZ1 1AA', country: 'GB' };
const order = (id: string) => ({ clientRequestId: id, clientId: 'c-101', delivery, deliveryInstructions: '', notes: '', lines: [{ productId: 'p-1', quantity: 2 }] });
const status = (result: { ok: boolean } & Partial<{ problem: { status: number } }>) => (result.ok ? 'allowed' : result.problem?.status);

describe('the shared store', () => {
  it('gives back exactly what was saved, in the same order', async () => {
    const { database } = await seeded();
    const store = new Store(database);
    await store.refresh();
    const { credentials: _c, passwordResets: _p, clock: _k, ...seed } = createSeedState();
    expect(store.read('now')).toMatchObject(JSON.parse(JSON.stringify(seed)) as object);
  });

  it('refuses the second of two saves that started from the same data, and keeps the first', async () => {
    const { database, store: one } = await seeded();
    const two = new Store(database);
    await two.refresh();
    const [a, b] = [one.read('now'), two.read('now')];
    a.clients[0].name = 'First';
    b.clients[1].name = 'Second';
    await one.save(a, { action: 'x', actorId: null });
    await expect(two.save(b, { action: 'x', actorId: null })).rejects.toThrow(ConflictError);
    await two.refresh();
    expect(two.read('now').clients[0].name).toBe('First');
    expect(two.read('now').clients[1].name).not.toBe('Second');
  });

  it('notices records that another server process added or removed', async () => {
    const { database, store: one } = await seeded();
    const two = new Store(database);
    await two.refresh();
    const state = one.read('now');
    const [gone] = state.orders.splice(0, 1);
    await one.save(state, { action: 'x', actorId: null });
    await two.refresh();
    expect(two.read('now').orders.map((o) => o.id)).toEqual(state.orders.map((o) => o.id));
    expect(two.read('now').orders).not.toContainEqual(expect.objectContaining({ id: gone.id }));
  });
});

describe('the server', () => {
  it('runs two requests at once from two processes without losing either', async () => {
    const { backend, value } = await seeded();
    const other = new Server();
    await Promise.all([
      value(SALES, 'orders.createOrder', order('one')),
      other.handle(backend, SALES, [{ action: 'orders.createOrder', args: [order('two')] }]),
    ]);
    const drafts = await value<{ data: OrderSummaryView[] }>(SALES, 'orders.getOrders', { status: 'DRAFT', pageSize: 100 });
    const seed = createSeedState().orders.filter((o) => o.status === 'DRAFT' && o.salesmanId === SALES).length;
    expect(drafts.data).toHaveLength(seed + 2);
  });

  it('refuses what a role may not do', async () => {
    const { ask, value } = await seeded();
    const draft = await value<OrderSummaryView>(SALES, 'orders.createOrder', order('a'));
    expect(status(await ask(PICKER, 'orders.createOrder', order('b')))).toBe(403);
    expect(status(await ask(SALES, 'warehouse.confirmPick', draft.id, []))).toBe(403);
    expect(status(await ask(PICKER, 'clients.getClients'))).toBe(403);
    expect(status(await ask(MANAGER, 'session.resetData'))).toBe(403);
    expect(status(await ask(MANAGER, 'admin.issueTemporaryPassword', SYSTEM))).toBe(403);
    expect(await value('u-sales-2', 'orders.getOrderById', draft.id)).toBeNull();
    // c-104 belongs to another salesman.
    expect(status(await ask(SALES, 'orders.createOrder', { ...order('d'), clientId: 'c-104' }))).toBe(403);
    expect(status(await ask(SALES, 'orders.updateDraft', draft.id, { expectedVersion: draft.version, clientId: 'c-104', delivery, deliveryInstructions: '', notes: '', lines: [] }))).toBe(403);
  });

  it('refuses unknown actions, unknown people and wrong shapes', async () => {
    const { ask } = await seeded();
    expect(status(await ask(SALES, 'constructor'))).toBe(404);
    expect(status(await ask('stranger', 'orders.getOrders'))).not.toBe('allowed');
    expect(status(await ask(SALES, 'orders.createOrder', { ...order('c'), lines: [{ productId: 'p-1', quantity: -5 }] }))).toBe(422);
    expect(status(await ask(SALES, 'orders.getOrderById', { $ne: null }))).toBe(422);
  });

  it("shows colleagues only each other's name, email, role and status", async () => {
    const { value } = await seeded();
    const people = await value<object[]>(SALES, 'session.getAccounts');
    expect(people).toContainEqual(expect.objectContaining({ id: PICKER }));
    expect(people.find((p) => 'id' in p && p.id === PICKER)).not.toHaveProperty('phone');
    expect(await value('stranger', 'session.getAccounts')).toEqual([]);
  });

  it('carries user changes and temporary passwords over to the sign-in accounts', async () => {
    const { value, accounts } = await seeded();
    await value(SYSTEM, 'admin.updateUserStatus', PICKER, 'DISABLED');
    expect(accounts.updateStatus).toHaveBeenCalledWith({ userId: PICKER, status: false });
    expect(accounts.deleteSessions).toHaveBeenCalledWith({ userId: PICKER });
    const { password } = await value<{ password: string }>(SYSTEM, 'admin.issueTemporaryPassword', SALES);
    expect(password.length).toBeGreaterThanOrEqual(8);
    expect(accounts.updatePassword).toHaveBeenCalledWith({ userId: SALES, password });
  });

  it('replaces an account that a stranger registered under a new user\'s ID', async () => {
    const { value, accounts } = await seeded();
    const person = { displayName: 'Nia Cole', email: 'nia.cole@raglan.example', phone: '01632 960777', role: 'MANAGER', jobTitle: '', department: '', branch: '' };
    accounts.get.mockRejectedValue(Object.assign(new Error('Missing'), { code: 404 }));
    const { id } = await value<{ id: string }>(SYSTEM, 'admin.createUser', person);
    expect(accounts.delete).toHaveBeenCalledWith({ userId: id });
    expect(accounts.create).toHaveBeenCalledWith(expect.objectContaining({ userId: id }));
    expect(accounts.delete.mock.invocationCallOrder[0]).toBeLessThan(accounts.create.mock.invocationCallOrder[0]);
  });

  describe('an administrator who signs up', () => {
    const newcomer = (confirmed: boolean) => ({ status: true, email: 'Owner@company.test', name: 'Olu Owner', emailVerification: confirmed });

    it('gets in once their email is confirmed, and can then add people at any address', async () => {
      const { ask, value, accounts } = await seeded();
      accounts.get.mockResolvedValue(newcomer(false));
      expect(await ask('first', 'session.startSession')).toMatchObject({ ok: false, problem: { code: 'EMAIL_NOT_CONFIRMED' } });
      expect(await ask('first', 'admin.getUsers')).toMatchObject({ ok: false });
      accounts.get.mockResolvedValue(newcomer(true));
      expect(await value('first', 'session.startSession')).toMatchObject({ id: 'first', roles: ['SYSTEM_ADMIN'], email: 'owner@company.test' });
      expect(accounts.delete).not.toHaveBeenCalled();
      const person = { displayName: 'Nia Cole', email: 'nia@company.test', phone: '1', role: 'MANAGER', jobTitle: '', department: '', branch: 'Head office' };
      expect(await value('first', 'admin.createUser', person)).toMatchObject({ email: 'nia@company.test' });
    });

    it('needs an address at the allowed domain, once there is one', async () => {
      const { ask, value, accounts } = await seeded();
      await value(SYSTEM, 'session.setOnboarding', { adminSignUpOpen: true, emailDomain: 'Company.test' });
      accounts.get.mockResolvedValue({ ...newcomer(true), email: 'x@fake-company.test' });
      expect(await ask('fake', 'session.startSession')).toMatchObject({ ok: false, problem: { code: 'ADDRESS_NOT_ALLOWED' } });
      const person = { displayName: 'Nia Cole', email: 'nia@gmail.test', phone: '1', role: 'MANAGER', jobTitle: '', department: '', branch: 'Head office' };
      expect(status(await ask(SYSTEM, 'admin.createUser', person))).toBe(422);
      accounts.get.mockResolvedValue(newcomer(true));
      expect(await value('real', 'session.startSession')).toMatchObject({ roles: ['SYSTEM_ADMIN'] });
      expect(status(await ask(SYSTEM, 'session.setOnboarding', { adminSignUpOpen: true, emailDomain: '@company.test' }))).toBe(422);
    });

    it('is refused once sign-up is closed, even after a reset', async () => {
      const { ask, value, accounts, table } = await seeded();
      accounts.get.mockResolvedValue(newcomer(true));
      expect(status(await ask(MANAGER, 'session.setOnboarding', { adminSignUpOpen: false, emailDomain: null }))).toBe(403);
      await value(SYSTEM, 'session.setOnboarding', { adminSignUpOpen: false, emailDomain: null });
      expect(table(SIGNAL_TABLE).get(SIGNAL_ROW)).toMatchObject({ adminSignUpOpen: false });
      await value(SYSTEM, 'session.resetData');
      expect(await ask('late', 'session.startSession')).toMatchObject({ ok: false, problem: { code: 'NO_ACCESS' } });
      await value(SYSTEM, 'session.setOnboarding', { adminSignUpOpen: true, emailDomain: null });
      expect(await value('late', 'session.startSession')).toMatchObject({ roles: ['SYSTEM_ADMIN'] });
    });
  });

  it('never writes a password to the database', async () => {
    const { value, table } = await seeded();
    const { password } = await value<{ password: string }>(SYSTEM, 'admin.issueTemporaryPassword', SALES);
    for (const { id } of TABLE_DEFINITIONS) expect(JSON.stringify([...table(id).values()])).not.toContain(password);
  });

  it('resets orders and clients but keeps the users', async () => {
    const { value } = await seeded();
    await value(SALES, 'orders.createOrder', order('a'));
    await value(SYSTEM, 'admin.updateUserStatus', PICKER, 'DISABLED');
    await value(SYSTEM, 'session.resetData');
    expect((await value<{ totalOrders: number }>(MANAGER, 'reports.getReportSummary')).totalOrders).toBe(createSeedState().orders.length);
    expect((await value<Array<{ id: string; status: string }>>(SYSTEM, 'admin.getUsers')).find((u) => u.id === PICKER)?.status).toBe('DISABLED');
  });
});

describe('settings', () => {
  it('match between the browser and the server', () => {
    expect(config.FUNCTION_ID).toBe(FUNCTION_ID);
    expect(config.SIGNAL_PATH).toBe(`/tablesdb/${DATABASE_ID}/tables/${SIGNAL_TABLE}/rows/${SIGNAL_ROW}`);
    expect(config.SIGNAL_CHANNEL).toBe(`tablesdb.${DATABASE_ID}.tables.${SIGNAL_TABLE}.rows`);
  });

  it('let browsers read the signal table and no other', () => {
    expect(TABLE_DEFINITIONS.filter((t) => t.isPublic).map((t) => t.id)).toEqual([SIGNAL_TABLE]);
  });

  it('use IDs that Appwrite accepts', () => {
    for (const id of [DATABASE_ID, FUNCTION_ID, BUCKET_ID, ...TABLE_DEFINITIONS.map((t) => t.id)]) expect(id).toMatch(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/);
  });

  it('cover every service the app calls', async () => {
    const mocks = {
      orders: (await import('@/src/mock/services/orders.mock')).ordersMock,
      clients: (await import('@/src/mock/services/clients.mock')).clientsMock,
      salesAdmin: (await import('@/src/mock/services/sales-admin.mock')).salesAdminMock,
      credit: (await import('@/src/mock/services/credit.mock')).creditMock,
      clientFiles: (await import('@/src/mock/services/client-files.mock')).clientFilesMock,
      warehouse: (await import('@/src/mock/services/warehouse.mock')).warehouseMock,
      invoices: (await import('@/src/mock/services/invoices.mock')).invoicesMock,
      admin: (await import('@/src/mock/services/admin.mock')).adminMock,
      notifications: (await import('@/src/mock/services/notifications.mock')).notificationsMock,
      reports: (await import('@/src/mock/services/reports.mock')).reportsMock,
    };
    const expected = Object.entries(mocks).flatMap(([name, methods]) => Object.keys(methods).map((method) => `${name}.${method}`));
    expect(Object.keys(ACTIONS).filter((a) => !a.startsWith('session.')).sort()).toEqual(expected.sort());
  });
});
