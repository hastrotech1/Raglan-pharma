import { toCsv } from '@/src/lib/csv';
import { adminService, clientFileService, clientService, creditService, invoiceService, notificationService, orderService, salesAdminService, sessionService, warehouseService } from '@/src/services';
import type { ApiProblemError } from '@/src/services/errors';
import type { OrderSummaryView } from '@/src/types/domain';

const SALES = 'u-sales-1';
const OTHER = 'u-sales-2';
const ADMIN = 'u-admin-1';
const CREDIT = 'u-credit-1';
const LEDGER = 'u-ledger-1';
const PICKER = 'u-wh-1';
const SUPERVISOR = 'u-sup-1';
const SYSTEM = 'u-sys-1';
const EMAIL = 'alice.bennett@raglan.example';

const refusal = (attempt: Promise<unknown>) => attempt.then(() => { throw new Error('It was allowed.'); }, (error: ApiProblemError) => error.problem);
const delivery = { line1: '18 High Street', city: 'Kettleford', postcode: 'ZZ10 1AA', country: 'GB' };
async function submit(lines = [{ productId: 'p-1', quantity: 4 }, { productId: 'p-2', quantity: 6 }]) {
  const draft = await orderService.createOrder(SALES, { clientRequestId: `t-${Math.random()}`, clientId: 'c-101', delivery, deliveryInstructions: '', notes: '', lines });
  return orderService.submitOrder(SALES, draft.id, draft.version);
}
const change = (order: OrderSummaryView, lines: Array<{ productId: string; quantity: number }>) => ({ expectedVersion: order.version, delivery, deliveryInstructions: '', notes: '', lines });
const product = async (id: string) => {
  const found = (await clientService.getProducts()).find((p) => p.id === id);
  if (!found) throw new Error(id);
  return found;
};
const pick = (order: OrderSummaryView, quantities: number[], backOrder = false) =>
  warehouseService.confirmPick(PICKER, order.id, order.lines.map((l, i) => ({ orderItemId: l.id, quantityPicked: quantities[i] })), backOrder);

describe('assigning clients', () => {
  it('moves the client and their submitted orders, but not drafts', async () => {
    const order = await submit();
    const draft = await orderService.createOrder(SALES, { clientRequestId: 'd', clientId: 'c-101', delivery, deliveryInstructions: '', notes: '', lines: [] });
    expect(await orderService.getOrderById(OTHER, order.id)).toBeNull();
    await clientService.assignClients(ADMIN, ['c-101'], OTHER);
    expect((await clientService.getClients(OTHER)).map((c) => c.id)).toContain('c-101');
    expect((await clientService.getClients(SALES)).map((c) => c.id)).not.toContain('c-101');
    expect(await orderService.getOrderById(OTHER, order.id)).not.toBeNull();
    expect(await orderService.getOrderById(OTHER, draft.id)).toBeNull();
  });

  it('needs permission and an active salesman', async () => {
    expect((await refusal(clientService.assignClients(SALES, ['c-101'], OTHER))).status).toBe(403);
    expect((await refusal(clientService.assignClients(ADMIN, ['c-101'], PICKER))).status).toBe(422);
    await adminService.updateUserStatus(SYSTEM, OTHER, 'DISABLED');
    expect((await refusal(clientService.assignClients(ADMIN, ['c-101'], OTHER))).status).toBe(422);
  });
});

describe('changing and cancelling a submitted order', () => {
  it('can change until picking starts, keeping the agreed price', async () => {
    const order = await submit();
    const before = await product('p-1');
    await clientService.saveProduct(SYSTEM, { ...before, listPrice: '99.00' });
    const changed = await orderService.amendOrder(SALES, order.id, change(order, [{ productId: 'p-1', quantity: 9 }, { productId: 'p-3', quantity: 1 }]));
    expect(changed.status).toBe('RELEASED');
    expect(changed.lines.map((l) => [l.productId, l.quantity, l.unitPriceSnapshot])).toEqual([['p-1', 9, '4.25'], ['p-3', 1, '3.15']]);
    expect((await orderService.getOrderById(SALES, order.id))?.statusHistory.at(-1)?.note).toContain('Amoxicillin 500mg Capsules 4 to 9');
    expect((await notificationService.getNotifications(PICKER)).some((n) => n.type === 'ORDER_CHANGED')).toBe(true);
    expect((await refusal(orderService.amendOrder(SALES, order.id, change(order, [{ productId: 'p-1', quantity: 1 }])))).code).toBe('VERSION_CONFLICT');
    await pick(changed, [9, 1]);
    expect((await refusal(orderService.amendOrder(SALES, order.id, change(changed, [{ productId: 'p-1', quantity: 1 }])))).status).toBe(409);
    expect((await refusal(orderService.cancelOrder(SALES, order.id, { reasonCode: 'OC-01', reasonText: 'Late' }))).status).toBe(409);
  });

  it('cancels with a reason, closes the tasks and frees the stock', async () => {
    const free = (await product('p-1')).available;
    const order = await submit();
    expect((await product('p-1')).available).toBe(free - 4);
    expect((await refusal(orderService.cancelOrder(SALES, order.id, { reasonCode: 'OC-01', reasonText: ' ' }))).status).toBe(422);
    expect((await refusal(orderService.cancelOrder(OTHER, order.id, { reasonCode: 'OC-01', reasonText: 'No' }))).status).toBe(409);
    const cancelled = await orderService.cancelOrder(SALES, order.id, { reasonCode: 'OC-01', reasonText: 'Not needed' });
    expect(cancelled).toMatchObject({ status: 'REJECTED', statusDetail: 'CANCELLED', allowedActions: [] });
    expect((await product('p-1')).available).toBe(free);
    expect((await warehouseService.getPickQueue(PICKER)).some((i) => i.order.id === order.id)).toBe(false);
  });

  it('takes a cancelled order out of review and credit queues', async () => {
    await orderService.cancelOrder(ADMIN, 'ord-127', { reasonCode: 'OC-02', reasonText: 'Mistake' });
    expect((await salesAdminService.getAccountReviews(ADMIN)).some((r) => r.order.id === 'ord-127')).toBe(false);
    await orderService.cancelOrder(ADMIN, 'ord-125', { reasonCode: 'OC-02', reasonText: 'Mistake' });
    expect((await creditService.getCreditQueue(CREDIT)).some((o) => o.id === 'ord-125')).toBe(false);
  });

  it('does not change an order once its credit is decided', async () => {
    const bundle = await orderService.getOrderById(ADMIN, 'ord-124');
    expect(bundle?.order.allowedActions).toContain('cancel');
    expect(bundle?.order.allowedActions).not.toContain('amend');
  });
});

describe('stock and back orders', () => {
  it('sends part, back-orders the rest, and releases it when stock arrives', async () => {
    const order = await submit();
    const { backOrderReference } = await pick(order, [3, 0], true);
    expect(backOrderReference).toMatch(/^ORD-/);
    const sent = (await orderService.getOrderById(ADMIN, order.id))?.order;
    expect(sent?.lines.map((l) => [l.productId, l.quantity])).toEqual([['p-1', 3]]);
    const [waiting] = await salesAdminService.getBackOrders(ADMIN);
    expect(waiting.order).toMatchObject({ reference: backOrderReference, statusDetail: 'AWAITING_STOCK', backOrderOfId: order.id });
    expect(waiting.order.lines.map((l) => [l.productId, l.quantity])).toEqual([['p-1', 1], ['p-2', 6]]);

    // The part that was sent goes all the way through, and is invoiced for what was sent.
    const stock = (await product('p-1')).stockOnHand;
    await warehouseService.submitCheck(SUPERVISOR, order.id, { result: 'PASS', lines: (sent?.lines ?? []).map((l) => ({ orderItemId: l.id, actualQty: l.quantity })) });
    await warehouseService.confirmDispatch(PICKER, order.id);
    expect((await product('p-1')).stockOnHand).toBe(stock - 3);
    expect((await invoiceService.generateInvoice(LEDGER, order.id)).subtotal).toBe('12.75');

    const result = await clientService.adjustStock(SUPERVISOR, 'p-2', { kind: 'RECEIVE', quantity: 50, note: '' });
    expect(result.releasedReferences).toEqual([backOrderReference]);
    expect((await orderService.getOrderById(ADMIN, waiting.order.id))?.order.status).toBe('RELEASED');
    expect(await salesAdminService.getBackOrders(ADMIN)).toEqual([]);
  });

  it('keeps a back order waiting while stock is short, and releases the oldest first', async () => {
    await clientService.adjustStock(SUPERVISOR, 'p-8', { kind: 'COUNT', quantity: 0, note: 'Damaged' });
    const first = await submit([{ productId: 'p-8', quantity: 5 }, { productId: 'p-1', quantity: 1 }]);
    const a = await pick(first, [0, 1], true);
    const second = await submit([{ productId: 'p-8', quantity: 5 }, { productId: 'p-1', quantity: 1 }]);
    const b = await pick(second, [0, 1], true);
    const claimed = (await product('p-8')).reserved;
    expect((await clientService.adjustStock(SUPERVISOR, 'p-8', { kind: 'RECEIVE', quantity: claimed + 4, note: '' })).releasedReferences).toEqual([]);
    expect((await clientService.adjustStock(SUPERVISOR, 'p-8', { kind: 'RECEIVE', quantity: 1, note: '' })).releasedReferences).toEqual([a.backOrderReference]);
    expect((await salesAdminService.getBackOrders(ADMIN)).map((i) => i.order.reference)).toEqual([b.backOrderReference]);
  });

  it('will not send nothing, or record nonsense', async () => {
    const order = await submit();
    expect((await refusal(pick(order, [0, 0], true))).detail).toContain('Nothing was picked');
    expect((await refusal(clientService.adjustStock(SUPERVISOR, 'p-1', { kind: 'RECEIVE', quantity: -5, note: '' }))).status).toBe(422);
    expect((await refusal(clientService.adjustStock(SUPERVISOR, 'p-1', { kind: 'COUNT', quantity: 5, note: '' }))).status).toBe(422);
    expect((await refusal(clientService.adjustStock(PICKER, 'p-1', { kind: 'RECEIVE', quantity: 5, note: '' }))).status).toBe(403);
  });
});

describe('editing clients, products and reasons', () => {
  const details = { name: 'Quillfeather Chemist', contactName: 'Priya Nayar', phone: '01632 960000', email: 'new@quillfeather.example', address: { ...delivery, line1: '20 High Street' } };

  it('corrects a client, and leaves placed orders alone', async () => {
    const order = await submit();
    expect(await clientService.updateClient(LEDGER, 'c-101', details)).toMatchObject({ name: 'Quillfeather Chemist' });
    expect((await orderService.getOrderById(ADMIN, order.id))?.order.delivery.line1).toBe('18 High Street');
    expect((await refusal(clientService.updateClient(SALES, 'c-101', details))).status).toBe(403);
    expect((await refusal(clientService.updateClient(PICKER, 'c-101', details))).status).toBe(403);
  });

  it('keeps product codes unique', async () => {
    const input = { code: 'new-1', name: 'New product', packSize: '10', unitOfMeasure: 'Pack', listPrice: null, active: true };
    expect(await clientService.saveProduct(SYSTEM, input)).toMatchObject({ code: 'NEW-1', stockOnHand: 0, available: 0 });
    expect((await refusal(clientService.saveProduct(SYSTEM, { ...input, code: 'AMOX-500-21' }))).status).toBe(409);
    expect((await refusal(clientService.saveProduct(SYSTEM, { ...input, code: 'X', listPrice: '1,50' }))).status).toBe(422);
  });

  it('adds and retires reasons, but never the last one', async () => {
    const added = await adminService.saveReasonCode(SYSTEM, { category: 'ACCOUNT_REVIEW', outcome: 'HOLD', label: 'Director asked', active: true });
    const old = (await adminService.getAllReasonCodes(SYSTEM)).find((r) => r.code === 'AR-01');
    if (!old) throw new Error('AR-01');
    await adminService.saveReasonCode(SYSTEM, { ...old, active: false });
    expect((await adminService.getReasonCodes()).some((r) => r.code === 'AR-01')).toBe(false);
    expect((await refusal(adminService.saveReasonCode(SYSTEM, { ...added, active: false }))).code).toBe('LAST_REASON');
  });
});

describe('client documents', () => {
  const pdf = { name: 'licence.pdf', type: 'application/pdf', data: new Uint8Array([1, 2, 3]).buffer as ArrayBuffer };
  it('are stored, returned whole, and removed', async () => {
    const [{ client }] = await clientFileService.getPendingClientFiles(LEDGER);
    const added = await clientFileService.addDocument(LEDGER, client.id, pdf);
    expect([...new Uint8Array((await clientFileService.getDocument(LEDGER, client.id, added.id)).data)]).toEqual([1, 2, 3]);
    expect((await refusal(clientFileService.getDocument(PICKER, client.id, added.id))).status).toBe(403);
    await clientFileService.removeDocument(LEDGER, client.id, added.id);
    expect((await refusal(clientFileService.getDocument(LEDGER, client.id, added.id))).status).toBe(404);
  });
  it('refuse other types and large files', async () => {
    const [{ client }] = await clientFileService.getPendingClientFiles(LEDGER);
    expect((await refusal(clientFileService.addDocument(LEDGER, client.id, { ...pdf, type: 'text/html' }))).status).toBe(415);
    expect((await refusal(clientFileService.addDocument(LEDGER, client.id, { ...pdf, data: new ArrayBuffer(5 * 1024 * 1024 + 1) }))).status).toBe(413);
  });
});

describe('passwords', () => {
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
  it('reset with a code, once', async () => {
    const { code } = await sessionService.requestPasswordReset(EMAIL.toUpperCase());
    expect((await refusal(sessionService.verifyResetCode(EMAIL, wrong(code)))).detail).toContain('4 tries left');
    const { token } = await sessionService.verifyResetCode(EMAIL, code);
    expect((await refusal(sessionService.resetPassword(token, 'short'))).status).toBe(422);
    expect((await refusal(sessionService.resetPassword(token, 'RaglanOMS'))).status).toBe(422);
    await sessionService.resetPassword(token, 'correct horse');
    expect((await refusal(sessionService.resetPassword(token, 'another one'))).status).toBe(410);
    expect((await refusal(sessionService.signIn(EMAIL, 'RaglanOMS'))).status).toBe(401);
    expect((await sessionService.signIn(EMAIL, 'correct horse')).id).toBe(SALES);
    expect(JSON.stringify({ ...localStorage })).not.toContain('correct horse');
  });

  it('stop a code after five wrong tries, or ten minutes', async () => {
    const { code } = await sessionService.requestPasswordReset(EMAIL);
    for (let i = 0; i < 5; i += 1) await refusal(sessionService.verifyResetCode(EMAIL, wrong(code)));
    expect((await refusal(sessionService.verifyResetCode(EMAIL, code))).status).toBe(410);
    const next = await sessionService.requestPasswordReset(EMAIL);
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + 11 * 60_000);
    expect((await refusal(sessionService.verifyResetCode(EMAIL, next.code))).status).toBe(410);
    jest.restoreAllMocks();
  });

  it('change only with the current one', async () => {
    expect((await refusal(sessionService.changePassword(SALES, 'nope', 'correct horse'))).code).toBe('WRONG_PASSWORD');
    await sessionService.changePassword(SALES, 'RaglanOMS', 'correct horse');
    expect((await sessionService.signIn(EMAIL, 'correct horse')).id).toBe(SALES);
  });
});

it('writes CSV that a spreadsheet cannot run as a formula', () => {
  expect(toCsv([['a,b', 'say "hi"', 3, null], ['=SUM(A1)', '-1+2', -4, 'line\nbreak']])).toBe('"a,b","say ""hi""",3,\r\n\'=SUM(A1),\'-1+2,-4,"line\nbreak"');
});

it('brings data saved by the previous version up to date without losing it', async () => {
  const order = await submit();
  const stored = JSON.parse(localStorage.getItem('raglan-oms-data-v3') ?? '');
  for (const p of stored.products) delete p.stockOnHand;
  for (const r of stored.reasonCodes) delete r.outcome;
  for (const f of stored.clientFiles) delete f.documents;
  stored.reasonCodes = stored.reasonCodes.filter((r: { category: string }) => r.category !== 'ORDER_CANCELLATION');
  delete stored.credentials;
  delete stored.passwordResets;
  localStorage.setItem('raglan-oms-data-v3', JSON.stringify(stored));
  expect((await orderService.getOrderById(SALES, order.id))?.order.reference).toBe(order.reference);
  expect((await product('p-1')).stockOnHand).toBe(400);
  const reasons = await adminService.getReasonCodes();
  expect(reasons.find((r) => r.code === 'CR-01')?.outcome).toBe('APPROVED');
  expect(reasons.some((r) => r.category === 'ORDER_CANCELLATION')).toBe(true);
  expect((await clientFileService.getAllClientFiles(LEDGER)).every((f) => Array.isArray(f.clientFile.documents))).toBe(true);
  await sessionService.requestPasswordReset(EMAIL);
});
