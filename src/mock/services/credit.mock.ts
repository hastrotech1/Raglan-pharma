import { loadState, nextId, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import {
  audit,
  closeTasks,
  getActor,
  getOrder,
  moveOrder,
  notify,
  openTask,
  requirePermission,
  requireStatus,
  requireText,
  salesmanFor,
  toView,
  touch,
} from '@/src/mock/services/rules';
import type { CreditService } from '@/src/services/contracts';

/** Records a person's simulated decision. It never scores, recommends or decides anything itself. */
export const creditMock: CreditService = {
  async getCreditQueue(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'credit:read');
    return state.orders
      .filter((o) => o.status === 'PENDING_CREDIT_APPROVAL' && !state.creditAssessments.some((a) => a.orderId === o.id))
      .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
      .map((o) => toView(o, actor, state));
  },

  async getCreditHistory(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'credit:read');
    return state.creditAssessments
      .map((assessment) => ({ order: toView(getOrder(state, assessment.orderId), actor, state), assessment }))
      .sort((a, b) => b.assessment.decidedAt.localeCompare(a.assessment.decidedAt));
  },

  async submitCreditDecision(actorId, orderId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'credit:decide');
    const order = getOrder(state, orderId);
    requireStatus(order, 'PENDING_CREDIT_APPROVAL', 'Order has moved on', 'This order is not waiting for a credit decision.');
    if (order.salesmanId === actor.id) {
      throw problem(422, 'SEGREGATION_OF_DUTIES', 'A colleague must decide this', 'The salesman on an order cannot make its credit decision.');
    }
    if (state.creditAssessments.some((a) => a.orderId === orderId)) {
      throw problem(409, 'DUPLICATE_RESOURCE', 'Decision already recorded', 'A decision has already been recorded for this order.');
    }
    const reason = requireText(input.reasonText, 'reasonText', 'Enter a reason for this decision.');
    const client = state.clients.find((c) => c.id === order.clientId);
    if (!client) throw problem(404, 'NOT_FOUND', 'Client not found', 'The client on this order no longer exists.');

    state.creditAssessments.push({
      id: nextId(state, 'ca'),
      orderId,
      clientId: client.id,
      decision: input.decision,
      reasonCode: input.reasonCode,
      reasonText: reason,
      decidedByUserId: actor.id,
      decidedByName: actor.displayName,
      decidedAt: tick(state),
    });
    closeTasks(state, order, ['CREDIT_REVIEW'], actor);

    if (input.decision === 'REJECTED') {
      moveOrder(state, order, 'REJECTED', { command: 'CREDIT_REJECTED', actor, note: reason });
      openTask(state, order, 'REJECTION_NOTICE', `Record the rejection notice for ${client.name}`);
      notify(state, order, { userId: salesmanFor(state, order) }, 'REJECTION_NOTICE', `Rejected: ${order.reference}`, `Decision for ${client.name}. Reason: ${reason}`);
      notify(state, order, { role: 'SALES_ADMIN' }, 'REJECTION_NOTICE', `Notice due: ${order.reference}`, `Record the rejection notice for ${client.name}.`);
    } else {
      // The status stays PENDING_CREDIT_APPROVAL until the client file is complete (BRL-02).
      touch(state, order);
      if (!state.clientFiles.some((f) => f.clientId === client.id)) {
        state.clientFiles.push({
          id: nextId(state, 'cf'),
          clientId: client.id,
          status: 'IN_PROGRESS',
          prepopulatedFromOrderId: orderId,
          data: {
            tradingName: client.name,
            premisesRegRef: client.externalIdentifier ?? '',
            primaryContactName: client.contactName,
            primaryContactEmail: client.email,
            primaryContactPhone: client.phone,
            billingAddressLine1: order.delivery.line1,
            billingCity: order.delivery.city,
            billingPostcode: order.delivery.postcode,
            accountReferenceNotes: `Copied from ${order.reference}.`,
            verifiedChecklistConfirmed: false,
          },
          documents: [],
          completedByUserId: null,
          completedByName: null,
          completedAt: null,
          updatedAt: state.clock,
        });
      }
      openTask(state, order, 'CLIENT_FILE', `Complete the client file for ${client.name}`);
      notify(state, order, { role: 'SALES_LEDGER' }, 'CLIENT_FILE_REQUIRED', `Client file needed: ${order.reference}`, `${client.name} was approved. The order waits for its client file.`);
      audit(state, { entityType: 'ORDER', entityId: orderId, eventType: 'CREDIT_APPROVED', previousState: 'PENDING_CREDIT_APPROVAL', newState: 'PENDING_CREDIT_APPROVAL', actor, metadata: { reasonCode: input.reasonCode } });
    }
    saveState(state);
    return toView(order, actor, state);
  },
};
