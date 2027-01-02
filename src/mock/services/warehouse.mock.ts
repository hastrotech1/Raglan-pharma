import { loadState, nextId, nextReference, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import {
  audit,
  closeTasks,
  getActor,
  getOrder,
  latestPick,
  moveOrder,
  notify,
  openTask,
  present,
  requirePermission,
  requireStatus,
  requireText,
  salesmanFor,
  toView,
} from '@/src/mock/services/rules';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type { WarehouseService } from '@/src/services/contracts';
import type { DispatchRecord, Order, WarehouseCheck, WarehousePick } from '@/src/types/domain';

/** Matches submitted lines to the order: every line once, nothing extra, whole numbers only. */
function matchLines<T extends { orderItemId: string }>(order: Order, lines: T[], quantity: (line: T) => number) {
  return order.lines.map((item) => {
    const matches = lines.filter((l) => l.orderItemId === item.id);
    if (matches.length !== 1 || lines.length !== order.lines.length) {
      throw problem(422, 'VALIDATION_FAILED', 'Lines missing', 'Enter a quantity for every line on the order.');
    }
    const value = quantity(matches[0]);
    if (!Number.isInteger(value) || value < 0) {
      throw problem(422, 'VALIDATION_FAILED', 'Check the quantity', `Enter a whole number for ${item.productNameSnapshot}.`);
    }
    return { item, line: matches[0], value };
  });
}

function passingCheck(state: MockDatabaseState, order: Order): WarehouseCheck | undefined {
  const pick = latestPick(state, order.id);
  return state.checks.find((c) => c.orderId === order.id && c.pickId === pick?.id && c.result === 'PASS');
}

export const warehouseMock: WarehouseService = {
  async getPickQueue(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:picklist:read');
    return state.orders
      .filter((o) => o.status === 'RELEASED')
      .map((order) => ({
        order: toView(order, actor, state),
        pickList: state.pickLists.find((p) => p.orderId === order.id) ?? null,
        isRepick: order.pickAttempt > 0,
        latestCheck:
          state.checks.filter((c) => c.orderId === order.id).sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))[0] ?? null,
      }))
      .sort((a, b) => Number(b.isRepick) - Number(a.isRepick) || (a.order.releasedAt ?? '').localeCompare(b.order.releasedAt ?? ''));
  },

  /** A shortage can go on a back order, so the rest is sent now. Proposed: see OD-12. */
  async confirmPick(actorId, orderId, lines, backOrderShortage = false) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:pick');
    const order = getOrder(state, orderId);
    requireStatus(order, 'RELEASED', 'Order has moved on', 'Only released orders can be picked.');
    const matched = matchLines(order, lines, (l) => l.quantityPicked);
    for (const { item, value } of matched) {
      if (value > item.quantity) {
        throw problem(422, 'VALIDATION_FAILED', 'Check the quantity', `${item.productNameSnapshot}: picked quantity is above the ${item.quantity} ordered.`);
      }
    }

    const short = matched.filter(({ item, value }) => value < item.quantity);
    const splitting = backOrderShortage && short.length > 0;
    if (splitting && matched.every(({ value }) => value === 0)) {
      throw problem(422, 'VALIDATION_FAILED', 'Nothing to send', 'Nothing was picked, so there is no part to send. Leave the order in the queue, or ask for it to be cancelled.');
    }
    const shortages = short.map(({ item, value }) => ({ ...item, quantity: item.quantity - value }));

    const attempt = order.pickAttempt + 1;
    const pick: WarehousePick = {
      id: nextId(state, 'pk'),
      orderId,
      attempt,
      pickedByUserId: actor.id,
      pickedByName: actor.displayName,
      pickedAt: tick(state),
      lines: matched.filter(({ value }) => !splitting || value > 0).map(({ item, value }) => ({
        orderItemId: item.id,
        productCode: item.productCodeSnapshot,
        productName: item.productNameSnapshot,
        orderedQty: splitting ? value : item.quantity,
        quantityPicked: value,
        batchNo: null,
        expiryDate: null,
      })),
    };
    state.picks.push(pick);
    order.pickAttempt = attempt;
    let backOrder: Order | null = null;
    if (splitting) {
      // This order keeps only what was picked, so the check, dispatch and invoice all agree with it.
      order.lines = matched.filter(({ value }) => value > 0).map(({ item, value }, index) => ({ ...item, lineNo: index + 1, quantity: value }));
      backOrder = {
        ...order,
        id: nextId(state, 'ord'),
        reference: nextReference(state, 'order'),
        clientRequestId: `back-order-${order.id}-${attempt}`,
        backOrderOfId: order.id,
        status: 'SUBMITTED',
        holdState: 'AWAITING_STOCK',
        holdReason: `Back order for what ${order.reference} was short of.`,
        lines: shortages.map((item, index) => ({ ...item, id: nextId(state, 'oi'), lineNo: index + 1 })),
        capturedAt: state.clock,
        submittedAt: state.clock,
        releasedAt: null,
        pickAttempt: 0,
        failedCheckCount: 0,
        version: 0,
        createdAt: state.clock,
        updatedAt: state.clock,
      };
      state.orders.unshift(backOrder);
      moveOrder(state, backOrder, 'SUBMITTED', { command: 'CREATE_BACK_ORDER', actor, from: null, note: `Short on ${order.reference}. Waiting for stock.` });
      const missing = shortages.map((l) => `${l.productNameSnapshot} (${l.quantity})`).join(', ');
      for (const to of [{ userId: salesmanFor(state, order) }, { role: 'SALES_ADMIN' as const }]) {
        notify(state, backOrder, to, 'BACK_ORDER', `Back order: ${backOrder.reference}`, `${order.reference} was short of ${missing}. The rest is being sent.`);
      }
    }
    closeTasks(state, order, ['PICK', 'REPICK'], actor);
    moveOrder(state, order, 'PICKED', { command: attempt > 1 ? 'CONFIRM_REPICK' : 'CONFIRM_PICK', actor, note: `Pick attempt ${attempt} confirmed.${backOrder ? ` Shortage moved to ${backOrder.reference}.` : ''}` });
    openTask(state, order, 'CHECK', `Check pick ${attempt} by ${actor.displayName}`);
    notify(state, order, { role: 'WAREHOUSE_SUPERVISOR' }, 'CHECK_REQUIRED', `Check needed: ${order.reference}`, `${actor.displayName} confirmed pick attempt ${attempt}.`);
    saveState(state);
    return { pick, backOrderReference: backOrder?.reference ?? null };
  },

  async getCheckQueue(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:check:read');
    return state.orders
      .filter((o) => o.status === 'PICKED')
      .map((order) => {
        const pick = latestPick(state, order.id);
        return pick
          ? { order: toView(order, actor, state), latestPick: pick, previousChecks: state.checks.filter((c) => c.orderId === order.id) }
          : null;
      })
      .filter(present);
  },

  async getCheckHistory(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:check:read');
    return state.checks
      .map((check) => ({ order: toView(getOrder(state, check.orderId), actor, state), check }))
      .sort((a, b) => b.check.checkedAt.localeCompare(a.check.checkedAt));
  },

  /** BRL-03: only a complete, matching pick can pass. A failed check goes back for re-picking. */
  async submitCheck(actorId, orderId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:check');
    const order = getOrder(state, orderId);
    requireStatus(order, 'PICKED', 'Order has moved on', 'Only picked orders can be checked.', 'BRL-03');
    const pick = latestPick(state, orderId);
    if (!pick) throw problem(404, 'NOT_FOUND', 'Pick not found', 'This order has no pick to check.');
    if (state.config['warehouse.segregationPickCheck'] && pick.pickedByUserId === actor.id) {
      throw problem(422, 'SEGREGATION_OF_DUTIES', 'A colleague must check this', 'The person who picked an order cannot also check it.');
    }

    const matched = matchLines(order, input.lines, (l) => l.actualQty);
    const failed = input.result === 'FAIL';
    if (!failed && matched.some(({ item, value }) => value !== item.quantity)) {
      throw problem(422, 'VALIDATION_FAILED', 'Quantities do not match', 'A check can pass only when every counted quantity equals the quantity ordered.', { rule: 'BRL-03' });
    }
    const reasonCode = failed ? requireText(input.reasonCode, 'reasonCode', 'Choose a reason for the failed check.') : undefined;
    const reasonText = failed ? requireText(input.reasonText, 'reasonText', 'Explain what was wrong.') : undefined;

    const check: WarehouseCheck = {
      id: nextId(state, 'chk'),
      orderId,
      pickId: pick.id,
      result: input.result,
      checkedByUserId: actor.id,
      checkedByName: actor.displayName,
      checkedAt: tick(state),
      reasonCode,
      reasonText,
      lines: matched.map(({ item, value }) => ({
        orderItemId: item.id,
        productCode: item.productCodeSnapshot,
        productName: item.productNameSnapshot,
        expectedQty: item.quantity,
        actualQty: value,
        reasonCode: value !== item.quantity ? reasonCode : undefined,
      })),
    };
    state.checks.push(check);
    closeTasks(state, order, ['CHECK'], actor);

    let escalationRaised = false;
    if (!failed) {
      moveOrder(state, order, 'CHECKED', { command: 'CHECK_PASS', actor, note: 'All quantities match.' });
      openTask(state, order, 'DISPATCH', `Checked by ${actor.displayName}. Ready to dispatch`);
      notify(state, order, { role: 'WAREHOUSE_TEAM' }, 'DISPATCH_READY', `Ready to dispatch: ${order.reference}`, `${actor.displayName} passed the check.`);
    } else {
      // Returning to RELEASED is the proposed default. Raglan has not confirmed it (OD-11).
      order.failedCheckCount += 1;
      moveOrder(state, order, 'RELEASED', { command: 'CHECK_FAIL_REPICK', actor, note: `Check failed: ${reasonText}` });
      openTask(state, order, 'REPICK', `Re-pick needed. ${reasonText}`);
      notify(state, order, { role: 'WAREHOUSE_TEAM' }, 'REPICK_REQUIRED', `Re-pick: ${order.reference}`, `The check failed. ${reasonText}`);

      const threshold = state.config['warehouse.failedCheckAlertThreshold'];
      if (threshold !== null && order.failedCheckCount >= threshold) {
        escalationRaised = true;
        notify(state, order, { role: 'MANAGER' }, 'WAREHOUSE_ESCALATION', `Repeated failed checks: ${order.reference}`, `${order.failedCheckCount} failed checks, against a trial threshold of ${threshold}. Latest reason: ${reasonText}`);
        audit(state, { entityType: 'ORDER', entityId: orderId, eventType: 'ESCALATION_RAISED', previousState: 'RELEASED', newState: 'RELEASED', actor: 'system', metadata: { failedCheckCount: order.failedCheckCount } });
      }
    }
    saveState(state);
    return { order: toView(order, actor, state), check, escalationRaised };
  },

  async getDispatchQueue(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:dispatch');
    return state.orders
      .filter((o) => o.status === 'CHECKED')
      .map((order) => {
        const latestCheck = passingCheck(state, order);
        return latestCheck ? { order: toView(order, actor, state), latestCheck } : null;
      })
      .filter(present);
  },

  /** BRL-03: dispatch needs a passing supervisor check of the latest pick. */
  async confirmDispatch(actorId, orderId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'warehouse:dispatch');
    const order = getOrder(state, orderId);
    const check = passingCheck(state, order);
    if (order.status !== 'CHECKED' || !check) {
      throw problem(409, 'ILLEGAL_TRANSITION', 'Supervisor check needed', 'This order cannot be dispatched until a supervisor passes its check.', { rule: 'BRL-03' });
    }
    const dispatch: DispatchRecord = {
      id: nextId(state, 'dsp'),
      orderId,
      checkId: check.id,
      dispatchReference: nextReference(state, 'dispatch'),
      dispatchedByUserId: actor.id,
      dispatchedByName: actor.displayName,
      dispatchedAt: tick(state),
    };
    state.dispatches.push(dispatch);
    for (const line of order.lines) {
      const product = state.products.find((p) => p.id === line.productId);
      if (product) product.stockOnHand = Math.max(0, product.stockOnHand - line.quantity);
    }
    closeTasks(state, order, ['DISPATCH'], actor);
    moveOrder(state, order, 'DISPATCHED', { command: 'DISPATCH_ORDER', actor, note: `Dispatch ${dispatch.dispatchReference}.` });
    notify(state, order, { role: 'SALES_LEDGER' }, 'ORDER_DISPATCHED', `Ready to invoice: ${order.reference}`, `Dispatch ${dispatch.dispatchReference} is recorded.`);
    notify(state, order, { userId: salesmanFor(state, order) }, 'ORDER_DISPATCHED', `Dispatched: ${order.reference}`, `Dispatch ${dispatch.dispatchReference} is recorded.`);
    saveState(state);
    return dispatch;
  },
};
