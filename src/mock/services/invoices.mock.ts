import { loadState, nextId, nextReference, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import {
  audit,
  closeTasks,
  getActor,
  getOrder,
  moveOrder,
  notify,
  openTask,
  present,
  requirePermission,
  requireStatus,
  toView,
} from '@/src/mock/services/rules';
import type { InvoiceService } from '@/src/services/contracts';
import type { Invoice } from '@/src/types/domain';

export const invoicesMock: InvoiceService = {
  async getInvoices(actorId) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'invoice:read');
    return [...state.invoices].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  },

  async getDispatchAwaitingInvoice(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'invoice:read');
    return state.orders
      .filter((o) => o.status === 'DISPATCHED')
      .map((order) => {
        const dispatch = state.dispatches.find((d) => d.orderId === order.id);
        return dispatch
          ? { order: toView(order, actor, state), dispatch, attempts: state.invoiceAttempts.filter((a) => a.orderId === order.id) }
          : null;
      })
      .filter(present);
  },

  /**
   * BRL-04: an invoice follows dispatch, never precedes it. Prices are placeholders and no tax or
   * payable total is worked out, because Raglan has not decided either (OD-09).
   */
  async generateInvoice(actorId, orderId, simulateFailure = false) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'invoice:generate');
    const order = getOrder(state, orderId);
    const existing = state.invoices.find((i) => i.orderId === orderId);
    if (existing) return existing;
    requireStatus(order, 'DISPATCHED', 'Dispatch needed first', 'An invoice can be produced only after dispatch.', 'BRL-04');
    const dispatch = state.dispatches.find((d) => d.orderId === orderId);
    const client = state.clients.find((c) => c.id === order.clientId);
    if (!dispatch || !client) throw problem(409, 'ILLEGAL_TRANSITION', 'Dispatch needed first', 'This order has no dispatch record.', { rule: 'BRL-04' });

    const now = tick(state);
    const attempt = {
      id: nextId(state, 'ia'),
      orderId,
      attemptNo: state.invoiceAttempts.filter((a) => a.orderId === orderId).length + 1,
      attemptedByName: actor.displayName,
      attemptedAt: now,
    };
    const currency = state.config['pricing.currency'];
    if (!currency || simulateFailure) {
      const failure = currency
        ? { status: 500, code: 'INVOICE_FAILED', detail: 'Simulated failure: the invoice was not produced. Nothing was duplicated, so it is safe to try again.' }
        : { status: 503, code: 'NOT_CONFIGURED', detail: 'No currency is set. Invoicing waits until one is chosen in Administration (OD-09).' };
      state.invoiceAttempts.push({ ...attempt, outcome: 'FAILURE', errorCode: failure.code, errorDetail: failure.detail });
      openTask(state, order, 'INVOICE_EXCEPTION', failure.detail);
      notify(state, order, { role: 'SALES_LEDGER' }, 'INVOICE_EXCEPTION', `Invoice problem: ${order.reference}`, failure.detail);
      audit(state, { entityType: 'ORDER', entityId: orderId, eventType: 'INVOICE_FAILED', previousState: 'DISPATCHED', newState: 'DISPATCHED', actor, metadata: { attemptNo: attempt.attemptNo } });
      saveState(state);
      throw problem(failure.status, failure.code, 'Invoice not produced', failure.detail);
    }

    const lines = order.lines.map((l) => ({
      orderItemId: l.id,
      productCode: l.productCodeSnapshot,
      description: l.productNameSnapshot,
      quantity: l.quantity,
      unitPrice: l.unitPriceSnapshot ?? '0.00',
      lineNet: (Number(l.unitPriceSnapshot ?? 0) * l.quantity).toFixed(2),
    }));
    const invoice: Invoice = {
      id: nextId(state, 'inv'),
      orderId,
      orderReference: order.reference ?? orderId,
      dispatchId: dispatch.id,
      dispatchReference: dispatch.dispatchReference,
      invoiceNumber: nextReference(state, 'invoice'),
      generatedAt: now,
      currency,
      subtotal: lines.reduce((sum, l) => sum + Number(l.lineNet), 0).toFixed(2),
      taxTotal: null,
      total: null,
      billTo: {
        clientName: client.name,
        accountNumber: client.accountNumber,
        line1: order.delivery.line1,
        city: order.delivery.city,
        postcode: order.delivery.postcode,
        country: order.delivery.country,
      },
      deliveryStatus: 'NOT_SENT',
      lines,
    };
    state.invoices.push(invoice);
    state.invoiceAttempts.push({ ...attempt, outcome: 'SUCCESS' });
    closeTasks(state, order, ['INVOICE_EXCEPTION'], actor);
    moveOrder(state, order, 'INVOICED', { command: 'GENERATE_INVOICE', actor, note: `Mock invoice ${invoice.invoiceNumber}.` });
    saveState(state);
    return invoice;
  },
};
