import { loadState, nextId, nextReference, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import type { MockDatabaseState } from '@/src/mock/types/database';
import {
  audit,
  can,
  canReadOrder,
  getActor,
  getOrder,
  moveOrder,
  notify,
  openTask,
  ownsDraft,
  releaseToWarehouse,
  requirePermission,
  requireStatus,
  toView,
  touch,
} from '@/src/mock/services/rules';
import { addProspect } from '@/src/mock/services/clients.mock';
import type { OrderFilterParams, OrderLineInput, OrderService } from '@/src/services/contracts';
import type { Order, OrderItem, OrderSummaryView, ProblemDetailsError } from '@/src/types/domain';

function buildLines(state: MockDatabaseState, lines: OrderLineInput[]): OrderItem[] {
  return lines.map((line, index) => {
    const product = state.products.find((p) => p.id === line.productId);
    if (!product) throw problem(422, 'VALIDATION_FAILED', 'Unknown product', 'One of the products no longer exists.');
    return {
      id: nextId(state, 'oi'),
      lineNo: index + 1,
      productId: product.id,
      productCodeSnapshot: product.code,
      productNameSnapshot: product.name,
      unitOfMeasureSnapshot: product.unitOfMeasure,
      quantity: line.quantity,
      unitPriceSnapshot: product.listPrice,
    };
  });
}

/** BRL-01. The field list itself is illustrative until Raglan settles OD-02. */
function missingDetails(order: Order): NonNullable<ProblemDetailsError['errors']> {
  const errors: NonNullable<ProblemDetailsError['errors']> = [];
  const need = (ok: boolean, field: string, message: string) => {
    if (!ok) errors.push({ field, code: 'REQUIRED', message });
  };
  need(Boolean(order.clientId), 'clientId', 'Choose a client.');
  need(Boolean(order.delivery.line1.trim()), 'delivery.line1', 'Enter the first line of the delivery address.');
  need(Boolean(order.delivery.postcode.trim()), 'delivery.postcode', 'Enter the delivery postcode.');
  need(order.lines.length > 0, 'lines', 'Add at least one product.');
  need(order.lines.every((l) => Number.isInteger(l.quantity) && l.quantity > 0), 'lines', 'Every quantity must be a whole number above zero.');
  return errors;
}

const SORTS: Record<NonNullable<OrderFilterParams['sort']>, (a: OrderSummaryView, b: OrderSummaryView) => number> = {
  updatedAt_desc: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  submittedAt_desc: (a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''),
  reference_asc: (a, b) => (a.reference ?? '~').localeCompare(b.reference ?? '~'),
  reference_desc: (a, b) => (b.reference ?? '').localeCompare(a.reference ?? ''),
  clientName_asc: (a, b) => a.clientName.localeCompare(b.clientName),
};

export const ordersMock: OrderService = {
  async getOrders(actorId, filters = {}) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const q = filters.q?.trim().toLowerCase();

    const items = state.orders
      .filter((o) => canReadOrder(o, actor))
      .map((o) => toView(o, actor, state))
      .filter((o) => !filters.status || filters.status === 'ALL' || o.status === filters.status)
      .filter((o) => !filters.clientId || o.clientId === filters.clientId)
      .filter(
        (o) =>
          !q ||
          [o.reference ?? 'draft', o.clientName, o.salesmanName, o.delivery.postcode].some((v) => v.toLowerCase().includes(q)),
      )
      .sort(SORTS[filters.sort ?? 'updatedAt_desc']);

    const size = filters.pageSize ?? 25;
    const totalPages = Math.max(1, Math.ceil(items.length / size));
    const number = Math.min(Math.max(1, filters.page ?? 1), totalPages);
    return {
      data: items.slice((number - 1) * size, number * size),
      page: { number, size, totalItems: items.length, totalPages },
    };
  },

  async getOrderById(actorId, orderId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || !canReadOrder(order, actor)) return null;

    // Warehouse roles see what they need to fulfil the order, not credit or account records.
    const commercial = !can(actor, 'order:read:released');
    const own = <T extends { orderId: string }>(rows: T[]) => rows.filter((r) => r.orderId === order.id);
    const first = <T,>(rows: T[]): T | null => rows[0] ?? null;

    return {
      order: toView(order, actor, state),
      client: state.clients.find((c) => c.id === order.clientId) ?? null,
      statusHistory: own(state.statusHistory),
      tasks: own(state.tasks),
      creditAssessment: commercial ? first(own(state.creditAssessments)) : null,
      rejectionNotice: commercial ? first(own(state.rejectionNotices)) : null,
      accountReview: commercial ? first(own(state.accountReviews)) : null,
      clientFile: commercial ? (state.clientFiles.find((f) => f.clientId === order.clientId) ?? null) : null,
      pickList: first(own(state.pickLists)),
      picks: own(state.picks).sort((a, b) => a.attempt - b.attempt),
      checks: own(state.checks).sort((a, b) => a.checkedAt.localeCompare(b.checkedAt)),
      dispatch: first(own(state.dispatches)),
      invoice: commercial ? first(own(state.invoices)) : null,
      invoiceAttempts: commercial ? own(state.invoiceAttempts) : [],
    };
  },

  async createOrder(actorId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const onBehalf = Boolean(input.onBehalfOfSalesmanId && input.onBehalfOfSalesmanId !== actor.id);
    requirePermission(actor, onBehalf ? 'order:create:on-behalf' : 'order:create');

    // The same request sent twice (a double tap, a retry) returns the order it already made.
    const repeat = state.orders.find((o) => o.createdByUserId === actor.id && o.clientRequestId === input.clientRequestId && !o.deletedAt);
    if (repeat) return toView(repeat, actor, state);

    const salesmanId = onBehalf && input.onBehalfOfSalesmanId ? input.onBehalfOfSalesmanId : actor.id;
    const chosen = state.clients.find((c) => c.id === input.clientId);
    if (chosen?.allocatedSalesmanId && chosen.allocatedSalesmanId !== salesmanId) {
      throw problem(403, 'FORBIDDEN', 'Client not allocated', 'This client is allocated to another salesman.');
    }

    const lines = buildLines(state, input.lines);
    const now = tick(state);
    const client = chosen ?? (input.newClient ? addProspect(state, actor, salesmanId, input.newClient, input.delivery) : null);

    const order: Order = {
      id: nextId(state, 'ord'),
      reference: null,
      clientRequestId: input.clientRequestId,
      createdByUserId: actor.id,
      salesmanId,
      clientId: client?.id ?? null,
      clientTypeAtSubmission: null,
      status: 'DRAFT',
      holdState: 'NONE',
      holdReason: null,
      source: onBehalf ? 'MANUAL_FALLBACK' : 'DIRECT',
      paperFormNumber: input.paperFormNumber?.trim() || null,
      delivery: input.delivery,
      deliveryInstructions: input.deliveryInstructions,
      notes: input.notes,
      lines,
      capturedAt: now,
      submittedAt: null,
      releasedAt: null,
      pickAttempt: 0,
      failedCheckCount: 0,
      version: 0,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    state.orders.unshift(order);
    moveOrder(state, order, 'DRAFT', { command: 'CREATE_DRAFT', actor, from: null });
    saveState(state);
    return toView(order, actor, state);
  },

  async updateDraft(actorId, orderId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const order = getOrder(state, orderId);
    if (!ownsDraft(order, actor)) throw problem(404, 'NOT_FOUND', 'Order not found', 'This order is not yours to edit.');
    requireStatus(order, 'DRAFT', 'Order already submitted', 'Submitted orders cannot be edited here.');
    if (order.version !== input.expectedVersion) {
      throw problem(409, 'VERSION_CONFLICT', 'Draft changed elsewhere', 'This draft was changed in another window. Reload it, then make your edit again.');
    }
    const lines = buildLines(state, input.lines);
    tick(state);
    Object.assign(order, {
      clientId: input.clientId,
      delivery: input.delivery,
      deliveryInstructions: input.deliveryInstructions,
      notes: input.notes,
      lines,
    });
    touch(state, order);
    saveState(state);
    return toView(order, actor, state);
  },

  async deleteDraft(actorId, orderId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const order = getOrder(state, orderId);
    requireStatus(order, 'DRAFT', 'Only drafts can be deleted', 'Submitted orders cannot be deleted.');
    if (!ownsDraft(order, actor)) throw problem(403, 'FORBIDDEN', 'Not your draft', 'Only the person who owns a draft can delete it.');
    order.deletedAt = tick(state);
    audit(state, { entityType: 'ORDER', entityId: order.id, eventType: 'DELETE_DRAFT', previousState: 'DRAFT', newState: null, actor });
    saveState(state);
  },

  async submitOrder(actorId, orderId, expectedVersion) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    const order = getOrder(state, orderId);
    if (!can(actor, 'order:create:on-behalf')) requirePermission(actor, 'order:submit');
    requireStatus(order, 'DRAFT', 'Order already submitted', 'This order has already been submitted.');
    if (!ownsDraft(order, actor)) throw problem(404, 'NOT_FOUND', 'Order not found', 'This order is not yours to submit.');
    if (order.version !== expectedVersion) {
      throw problem(409, 'VERSION_CONFLICT', 'Draft changed elsewhere', 'This draft was changed in another window. Reload it, then submit again.');
    }

    const errors = missingDetails(order);
    const client = state.clients.find((c) => c.id === order.clientId);
    if (errors.length > 0 || !client) {
      throw problem(422, 'VALIDATION_FAILED', 'Details missing', errors[0]?.message ?? 'Choose a client.', { rule: 'BRL-01', errors });
    }

    order.submittedAt = tick(state);
    order.reference = nextReference(state, 'order');
    order.clientTypeAtSubmission = client.lifecycleStatus === 'ACTIVE' ? 'EXISTING' : 'NEW';
    moveOrder(state, order, 'SUBMITTED', { command: 'SUBMIT_ORDER', actor });

    if (order.clientTypeAtSubmission === 'NEW') {
      moveOrder(state, order, 'PENDING_CREDIT_APPROVAL', {
        command: 'ROUTE_TO_CREDIT',
        actor: 'system',
        note: 'New client, so the order goes to Credit Control.',
      });
      openTask(state, order, 'CREDIT_REVIEW', `Simulated credit review for ${client.name}`);
      notify(state, order, { role: 'CREDIT_CONTROL' }, 'CREDIT_DECISION', `New application: ${order.reference}`, `${client.name}, submitted by ${actor.displayName}, needs a simulated credit decision.`);
    } else if (state.config['workflow.accountCheck.enabled'] && client.accountStatus !== 'GOOD_STANDING') {
      const reason = 'Illustrative account flag on this demo client (OD-04).';
      order.holdState = 'AWAITING_ACCOUNT_REVIEW';
      order.holdReason = reason;
      state.accountReviews.push({ id: nextId(state, 'ar'), orderId: order.id, flagReason: reason, status: 'OPEN', openedAt: state.clock, decisions: [] });
      openTask(state, order, 'ACCOUNT_REVIEW', `Review flagged account ${client.name}`);
      notify(state, order, { role: 'SALES_ADMIN' }, 'ACCOUNT_FLAGGED', `Review needed: ${order.reference}`, `${client.name} carries an illustrative account flag.`);
      audit(state, { entityType: 'ORDER', entityId: order.id, eventType: 'ACCOUNT_FLAGGED', previousState: 'SUBMITTED', newState: 'SUBMITTED', actor: 'system' });
    } else {
      releaseToWarehouse(state, order, {
        command: 'AUTO_RELEASE',
        actor: 'system',
        note: 'Existing client with no account flag. Released automatically.',
        pickListReference: nextReference(state, 'pickList'),
      });
    }
    saveState(state);
    return toView(order, actor, state);
  },
};
