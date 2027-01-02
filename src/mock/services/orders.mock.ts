import { seesWarehouseViewOnly } from '@/src/app/config/permissions';
import { loadState, nextId, nextReference, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import type { MockDatabaseState } from '@/src/mock/types/database';
import {
  audit,
  can,
  canAmend,
  canCancel,
  canReadOrder,
  closeTasks,
  getActor,
  getOrder,
  moveOrder,
  notify,
  openTask,
  ownsDraft,
  releaseToWarehouse,
  requirePermission,
  requireStatus,
  requireText,
  salesmanFor,
  toView,
  touch,
} from '@/src/mock/services/rules';
import { addProspect } from '@/src/mock/services/clients.mock';
import type { OrderFilterParams, OrderLineInput, OrderService } from '@/src/services/contracts';
import type { Client, Order, OrderItem, OrderSummaryView, ProblemDetailsError } from '@/src/types/domain';

/** `existing` lines keep the price they were ordered at. */
function buildLines(state: MockDatabaseState, lines: OrderLineInput[], existing: OrderItem[] = []): OrderItem[] {
  return lines.map((line, index) => {
    const before = existing.find((l) => l.productId === line.productId);
    if (before) return { ...before, lineNo: index + 1, quantity: line.quantity };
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

/** Refuses a client that is missing, or that another salesman looks after. */
function requireOwnClient(state: MockDatabaseState, clientId: string | null, salesmanId: string): Client | undefined {
  if (!clientId) return undefined;
  const client = state.clients.find((c) => c.id === clientId);
  if (!client) throw problem(422, 'VALIDATION_FAILED', 'Unknown client', 'This client no longer exists.');
  if (client.allocatedSalesmanId && client.allocatedSalesmanId !== salesmanId) {
    throw problem(403, 'FORBIDDEN', 'Client not allocated', 'This client is allocated to another salesman.');
  }
  return client;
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

/** "Amoxicillin 4 to 6, Ramipril added (2)" */
function lineChanges(before: OrderItem[], after: OrderItem[]): string {
  const changes = after.flatMap((line) => {
    const old = before.find((l) => l.productId === line.productId);
    if (!old) return [`${line.productNameSnapshot} added (${line.quantity})`];
    return old.quantity === line.quantity ? [] : [`${line.productNameSnapshot} ${old.quantity} to ${line.quantity}`];
  });
  const gone = before.filter((l) => !after.some((a) => a.productId === l.productId)).map((l) => `${l.productNameSnapshot} removed`);
  return [...changes, ...gone].join(', ') || 'Delivery details or notes';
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
      .filter((o) => canReadOrder(o, actor, state))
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
    if (!order || !canReadOrder(order, actor, state)) return null;

    // Warehouse roles see what they need to fulfil the order, not credit or account records.
    const commercial = !seesWarehouseViewOnly(actor);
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
    if (onBehalf && !state.users.some((u) => u.id === salesmanId && u.status === 'ACTIVE' && u.roles.includes('SALESMAN'))) {
      throw problem(422, 'VALIDATION_FAILED', 'Choose a salesman', 'Orders can be entered only for an active salesman.');
    }
    const chosen = requireOwnClient(state, input.clientId, salesmanId);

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
    if (input.clientId !== order.clientId) requireOwnClient(state, input.clientId, order.salesmanId);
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
      openTask(state, order, 'CREDIT_REVIEW', `Credit review for ${client.name}`);
      notify(state, order, { role: 'CREDIT_CONTROL' }, 'CREDIT_DECISION', `New application: ${order.reference}`, `${client.name}, submitted by ${actor.displayName}, needs a credit decision.`);
    } else if (state.config['workflow.accountCheck.enabled'] && client.accountStatus !== 'GOOD_STANDING') {
      const reason = 'This account is flagged for review (OD-04).';
      order.holdState = 'AWAITING_ACCOUNT_REVIEW';
      order.holdReason = reason;
      state.accountReviews.push({ id: nextId(state, 'ar'), orderId: order.id, flagReason: reason, status: 'OPEN', openedAt: state.clock, decisions: [] });
      openTask(state, order, 'ACCOUNT_REVIEW', `Review flagged account ${client.name}`);
      notify(state, order, { role: 'SALES_ADMIN' }, 'ACCOUNT_FLAGGED', `Review needed: ${order.reference}`, `${client.name} carries an account flag.`);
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

  /** Proposed: allowed until picking starts. Who may do it, and until when, is open (OD-17). */
  async amendOrder(actorId, orderId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'order:amend');
    const order = getOrder(state, orderId);
    if (!canAmend(order, actor, state)) {
      throw problem(409, 'ILLEGAL_TRANSITION', 'Order can no longer be changed', 'Picking has started, credit has been decided, or this order is not yours.', { rule: 'OD-17' });
    }
    if (order.version !== input.expectedVersion) {
      throw problem(409, 'VERSION_CONFLICT', 'Order changed elsewhere', 'This order was changed in another window. Reload it, then make your change again.');
    }
    const lines = buildLines(state, input.lines, order.lines);
    const errors = missingDetails({ ...order, delivery: input.delivery, lines });
    if (errors.length > 0) throw problem(422, 'VALIDATION_FAILED', 'Details missing', errors[0].message, { rule: 'BRL-01', errors });
    const note = `Changed: ${lineChanges(order.lines, lines)}.`;
    tick(state);
    Object.assign(order, { lines, delivery: input.delivery, deliveryInstructions: input.deliveryInstructions, notes: input.notes });
    moveOrder(state, order, order.status, { command: 'AMEND_ORDER', actor, note });
    if (order.status === 'RELEASED') notify(state, order, { role: 'WAREHOUSE_TEAM' }, 'ORDER_CHANGED', `Changed before picking: ${order.reference}`, note);
    if (salesmanFor(state, order) !== actor.id) notify(state, order, { userId: salesmanFor(state, order) }, 'ORDER_CHANGED', `Changed: ${order.reference}`, `${actor.displayName} changed this order. ${note}`);
    saveState(state);
    return toView(order, actor, state);
  },

  async cancelOrder(actorId, orderId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'order:cancel');
    const order = getOrder(state, orderId);
    if (!canCancel(order, actor, state)) {
      throw problem(409, 'ILLEGAL_TRANSITION', 'Order can no longer be cancelled', 'Picking has started, the order is closed, or it is not yours.', { rule: 'OD-17' });
    }
    requireText(input.reasonCode, 'reasonCode', 'Choose a reason.');
    const reason = requireText(input.reasonText, 'reasonText', 'Explain why the order is cancelled.');
    const wasReleased = order.status === 'RELEASED';
    const at = tick(state);
    order.cancelled = { at, byName: actor.displayName, reason };
    order.holdState = 'NONE';
    order.holdReason = null;
    closeTasks(state, order, ['ACCOUNT_REVIEW', 'CREDIT_REVIEW', 'CLIENT_FILE', 'PICK'], actor);
    moveOrder(state, order, 'REJECTED', { command: 'CANCEL_ORDER', actor, note: reason });
    if (wasReleased) notify(state, order, { role: 'WAREHOUSE_TEAM' }, 'ORDER_CANCELLED', `Cancelled, do not pick: ${order.reference}`, reason);
    if (salesmanFor(state, order) !== actor.id) notify(state, order, { userId: salesmanFor(state, order) }, 'ORDER_CANCELLED', `Cancelled: ${order.reference}`, `${actor.displayName} cancelled this order. ${reason}`);
    saveState(state);
    return toView(order, actor, state);
  },
};
