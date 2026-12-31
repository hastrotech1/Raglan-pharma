import type { CreateOrderInput } from '@/src/services/contracts';
import { ApiProblemError } from '@/src/services/errors';
import {
  adminService,
  clientFileService,
  clientService,
  creditService,
  invoiceService,
  notificationService,
  orderService,
  salesAdminService,
  sessionService,
  warehouseService,
} from '@/src/services';
import type { OrderSummaryView } from '@/src/types/domain';

const SALES = 'u-sales-1';
const ADMIN = 'u-admin-1';
const CREDIT = 'u-credit-1';
const LEDGER = 'u-ledger-1';
const PICKER = 'u-wh-1';
const SUPERVISOR = 'u-sup-1';
const MANAGER = 'u-mgr-1';
const SYSTEM = 'u-sys-1';

const input = (patch: Partial<CreateOrderInput> = {}): CreateOrderInput => ({
  clientRequestId: `test-${Math.random()}`,
  clientId: 'c-101',
  delivery: { line1: '18 Demo Street', city: 'Exampleton', postcode: 'ZZ10 1AA', country: 'GB' },
  deliveryInstructions: '',
  notes: '',
  lines: [
    { productId: 'p-1', quantity: 4 },
    { productId: 'p-2', quantity: 6 },
  ],
  ...patch,
});

const newClient = { name: 'Fernmoor Pharmacy (Demo)', externalIdentifier: 'DEMO-REF-9', contactName: 'Tess Sample', phone: '01632 960999', email: 'orders@fernmoor.example' };

async function submit(patch: Partial<CreateOrderInput> = {}) {
  const draft = await orderService.createOrder(SALES, input(patch));
  return orderService.submitOrder(SALES, draft.id, draft.version);
}
const statusOf = async (id: string) => (await orderService.getOrderById(MANAGER, id))?.order.status;
const pick = (order: OrderSummaryView, short = 0) =>
  warehouseService.confirmPick(PICKER, order.id, order.lines.map((l, i) => ({ orderItemId: l.id, quantityPicked: l.quantity - (i === 0 ? short : 0) })));
const count = (order: OrderSummaryView, short = 0) => order.lines.map((l, i) => ({ orderItemId: l.id, actualQty: l.quantity - (i === 0 ? short : 0) }));

async function refusal(action: Promise<unknown>) {
  const error: unknown = await action.then(
    () => null,
    (e: unknown) => e,
  );
  if (!(error instanceof ApiProblemError)) throw new Error('Expected the service to refuse');
  return error.problem;
}

describe('existing client', () => {
  it('releases an order for an unflagged client, and the warehouse sees it', async () => {
    const order = await submit();
    expect(order.status).toBe('RELEASED');
    expect(order.reference).toMatch(/^DEMO-/);
    expect((await warehouseService.getPickQueue(PICKER)).map((i) => i.order.id)).toContain(order.id);
  });

  it('stops an order for a flagged client, which can be held and then released', async () => {
    const order = await submit({ clientId: 'c-103' });
    expect(order).toMatchObject({ status: 'SUBMITTED', holdState: expect.not.stringMatching('NONE') });
    expect((await warehouseService.getPickQueue(PICKER)).map((i) => i.order.id)).not.toContain(order.id);

    const held = await salesAdminService.decideAccountReview(ADMIN, order.id, { decision: 'HOLD', reasonCode: 'AR-01', reasonText: 'Asking' });
    expect(held).toMatchObject({ status: 'SUBMITTED', holdState: 'HELD' });
    const released = await salesAdminService.decideAccountReview(ADMIN, order.id, { decision: 'RELEASE', reasonCode: 'AR-02', reasonText: 'Cleared' });
    expect(released).toMatchObject({ status: 'RELEASED', holdState: 'NONE' });
  });

  it('refuses to submit without products or a delivery address (BRL-01)', async () => {
    const noLines = await orderService.createOrder(SALES, input({ lines: [] }));
    expect((await refusal(orderService.submitOrder(SALES, noLines.id, noLines.version))).status).toBe(422);
    const noAddress = await orderService.createOrder(SALES, input({ delivery: { line1: '', city: '', postcode: '', country: 'GB' } }));
    expect((await refusal(orderService.submitOrder(SALES, noAddress.id, noAddress.version))).rule).toBe('BRL-01');
  });

  it('creates one order when the same form is sent twice', async () => {
    const same = input({ clientRequestId: 'same' });
    const [first, second] = [await orderService.createOrder(SALES, same), await orderService.createOrder(SALES, same)];
    expect(second.id).toBe(first.id);
  });

  it('does not let a submitted order be edited or deleted', async () => {
    const order = await submit();
    await refusal(orderService.updateDraft(SALES, order.id, { ...input(), expectedVersion: order.version }));
    await refusal(orderService.deleteDraft(SALES, order.id));
  });
});

describe('new client', () => {
  it('releases only after both the approval and the completed client file (BRL-02)', async () => {
    const order = await submit({ clientId: null, newClient });
    expect(order.status).toBe('PENDING_CREDIT_APPROVAL');
    expect((await creditService.getCreditQueue(CREDIT)).map((o) => o.id)).toContain(order.id);

    const approved = await creditService.submitCreditDecision(CREDIT, order.id, { decision: 'APPROVED', reasonCode: 'CR-01', reasonText: 'Demo' });
    expect(approved.status).toBe('PENDING_CREDIT_APPROVAL');
    const task = (await clientFileService.getPendingClientFiles(LEDGER)).find((f) => f.order.id === order.id);
    if (!task) throw new Error('No client file task');

    await refusal(clientFileService.completeClientFile(LEDGER, order.id, { ...task.clientFile.data, verifiedChecklistConfirmed: false }));
    expect(await statusOf(order.id)).toBe('PENDING_CREDIT_APPROVAL');
    const released = await clientFileService.completeClientFile(LEDGER, order.id, { ...task.clientFile.data, verifiedChecklistConfirmed: true });
    expect(released.status).toBe('RELEASED');
    expect((await clientService.getClientById(SALES, task.client.id))?.lifecycleStatus).toBe('ACTIVE');
  });

  it('rejects with a reason, and tells the salesman and Sales Administration', async () => {
    const order = await submit({ clientId: null, newClient });
    await refusal(creditService.submitCreditDecision(CREDIT, order.id, { decision: 'REJECTED', reasonCode: 'CR-02', reasonText: ' ' }));
    const rejected = await creditService.submitCreditDecision(CREDIT, order.id, { decision: 'REJECTED', reasonCode: 'CR-02', reasonText: 'Demo reason' });
    expect(rejected.status).toBe('REJECTED');
    expect((await notificationService.getNotifications(SALES)).some((n) => n.orderId === order.id)).toBe(true);
    expect((await salesAdminService.getPendingRejections(ADMIN)).map((r) => r.order.id)).toContain(order.id);
    await salesAdminService.issueRejectionNotice(ADMIN, order.id, '');
    expect((await salesAdminService.getPendingRejections(ADMIN)).map((r) => r.order.id)).not.toContain(order.id);
  });
});

describe('warehouse', () => {
  it('refuses dispatch before a passing check, including after a failed one (BRL-03)', async () => {
    const order = await submit();
    expect((await refusal(warehouseService.confirmDispatch(PICKER, order.id))).rule).toBe('BRL-03');
    await pick(order, 1);
    await refusal(warehouseService.confirmDispatch(PICKER, order.id));

    expect((await refusal(warehouseService.submitCheck(SUPERVISOR, order.id, { result: 'PASS', lines: count(order, 1) }))).rule).toBe('BRL-03');
    await refusal(warehouseService.submitCheck(SUPERVISOR, order.id, { result: 'FAIL', lines: count(order, 1) }));
    const failed = await warehouseService.submitCheck(SUPERVISOR, order.id, { result: 'FAIL', reasonCode: 'DC-01', reasonText: 'One short', lines: count(order, 1) });
    expect(failed).toMatchObject({ order: { status: 'RELEASED' }, escalationRaised: false });
    await refusal(warehouseService.confirmDispatch(PICKER, order.id));
    expect((await warehouseService.getPickQueue(PICKER)).find((i) => i.order.id === order.id)).toMatchObject({ isRepick: true, latestCheck: { reasonText: 'One short' } });

    await pick(order);
    expect((await warehouseService.submitCheck(SUPERVISOR, order.id, { result: 'PASS', lines: count(order) })).order.status).toBe('CHECKED');
    await warehouseService.confirmDispatch(PICKER, order.id);
    expect(await statusOf(order.id)).toBe('DISPATCHED');
  });

  it('raises no manager alert until a threshold is set (OD-05)', async () => {
    const order = await submit();
    await adminService.updateConfig(SYSTEM, 'warehouse.failedCheckAlertThreshold', 1);
    await pick(order, 1);
    const failed = await warehouseService.submitCheck(SUPERVISOR, order.id, { result: 'FAIL', reasonCode: 'DC-01', reasonText: 'One short', lines: count(order, 1) });
    expect(failed.escalationRaised).toBe(true);
  });

  it('refuses a pick above the quantity ordered', async () => {
    const order = await submit();
    expect((await refusal(pick(order, -1))).status).toBe(422);
  });
});

describe('invoice', () => {
  it('comes only after dispatch (BRL-04), survives a failure, and never calculates tax', async () => {
    const order = await submit();
    await refusal(invoiceService.generateInvoice(LEDGER, order.id));
    await pick(order);
    await warehouseService.submitCheck(SUPERVISOR, order.id, { result: 'PASS', lines: count(order) });
    await warehouseService.confirmDispatch(PICKER, order.id);

    await refusal(invoiceService.generateInvoice(LEDGER, order.id, true));
    expect(await statusOf(order.id)).toBe('DISPATCHED');
    const invoice = await invoiceService.generateInvoice(LEDGER, order.id);
    expect(invoice).toMatchObject({ subtotal: '33.80', taxTotal: null, total: null, deliveryStatus: 'NOT_SENT' });
    expect(await statusOf(order.id)).toBe('INVOICED');
    expect((await invoiceService.generateInvoice(LEDGER, order.id)).id).toBe(invoice.id);
  });
});

describe('roles and data', () => {
  it('refuses actions outside a role', async () => {
    const order = await submit();
    for (const attempt of [
      orderService.createOrder(PICKER, input()),
      warehouseService.confirmPick(SALES, order.id, []),
      warehouseService.confirmDispatch(SUPERVISOR, order.id),
      creditService.getCreditQueue(SALES),
      adminService.getUsers(MANAGER),
    ]) {
      expect((await refusal(attempt)).status).toBe(403);
    }
  });

  it('shows a salesman only their own orders', async () => {
    const { data } = await orderService.getOrders('u-sales-2', { pageSize: 100 });
    expect(data.length).toBeGreaterThan(0);
    expect(new Set(data.map((o) => o.salesmanId))).toEqual(new Set(['u-sales-2']));
    expect(await orderService.getOrderById('u-sales-2', 'ord-123')).toBeNull();
  });

  it('marks every seeded record as demonstration data', async () => {
    const clients = await clientService.getClients(MANAGER);
    const orders = await orderService.getOrders(MANAGER, { pageSize: 100 });
    expect(clients.every((c) => c.name.includes('(Demo)') && c.email.endsWith('.example'))).toBe(true);
    expect(orders.data.filter((o) => o.reference).every((o) => o.reference?.startsWith('DEMO-'))).toBe(true);
    expect((await clientService.getProducts()).every((p) => p.code.startsWith('DEMO-'))).toBe(true);
  });

  it('starts the same way each time, and reset brings that back', async () => {
    const before = await orderService.getOrders(MANAGER, { pageSize: 100 });
    await submit();
    await sessionService.resetDemoData();
    expect(await orderService.getOrders(MANAGER, { pageSize: 100 })).toEqual(before);
  });

  it('fails every request while an outage is simulated', async () => {
    await sessionService.setOutage(true);
    expect((await refusal(orderService.getOrders(MANAGER))).status).toBe(503);
  });

  it('hands out copies, so a screen cannot change the dataset', async () => {
    const [client] = await clientService.getClients(MANAGER);
    client.name = 'Changed';
    expect((await clientService.getClients(MANAGER))[0].name).not.toBe('Changed');
  });
});
