import { loadState, nextId, nextReference, saveState, tick } from '@/src/mock/store/database';
import { problem, request } from '@/src/mock/store/network';
import {
  audit,
  closeTasks,
  getActor,
  getOrder,
  hasOpenTask,
  notify,
  present,
  releaseToWarehouse,
  requirePermission,
  requireStatus,
  requireText,
  toView,
  touch,
} from '@/src/mock/services/rules';
import type { SalesAdminService } from '@/src/services/contracts';

const DAY_MS = 24 * 60 * 60 * 1000;

export const salesAdminMock: SalesAdminService = {
  async getAccountReviews(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'account-review:read');
    return state.accountReviews
      .filter((r) => r.status !== 'RELEASED')
      .map((review) => ({
        order: toView(getOrder(state, review.orderId), actor, state),
        review,
        isStale: review.status === 'HELD' && Date.parse(state.clock) - Date.parse(review.openedAt) > DAY_MS,
      }))
      .sort((a, b) => a.review.openedAt.localeCompare(b.review.openedAt));
  },

  /** Release or keep on hold. Whether Sales Administration may also reject is open (OD-10). */
  async decideAccountReview(actorId, orderId, input) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'account-review:decide');
    const order = getOrder(state, orderId);
    requireStatus(order, 'SUBMITTED', 'Order has moved on', 'Only submitted orders can be reviewed.');
    if (order.createdByUserId === actor.id) {
      throw problem(422, 'SEGREGATION_OF_DUTIES', 'A colleague must review this', 'You entered this order, so someone else must review it.');
    }
    const review = state.accountReviews.find((r) => r.orderId === orderId && r.status !== 'RELEASED');
    if (!review) throw problem(404, 'NOT_FOUND', 'Review not found', 'This order has no open review.');
    const reason = requireText(input.reasonText, 'reasonText', 'Enter a reason for this decision.');

    review.decisions.push({
      id: nextId(state, 'ard'),
      decision: input.decision,
      reasonCode: input.reasonCode,
      reasonText: reason,
      decidedByUserId: actor.id,
      decidedByName: actor.displayName,
      decidedAt: tick(state),
    });

    if (input.decision === 'HOLD') {
      review.status = 'HELD';
      order.holdState = 'HELD';
      order.holdReason = reason;
      touch(state, order);
      audit(state, { entityType: 'ORDER', entityId: order.id, eventType: 'ACCOUNT_REVIEW_HELD', previousState: 'SUBMITTED', newState: 'SUBMITTED', actor, metadata: { reasonCode: input.reasonCode } });
      notify(state, order, { userId: order.salesmanId }, 'ORDER_HELD', `On hold: ${order.reference}`, `Sales Administration kept this order on hold. ${reason}`);
    } else {
      review.status = 'RELEASED';
      closeTasks(state, order, ['ACCOUNT_REVIEW'], actor);
      releaseToWarehouse(state, order, {
        command: 'ACCOUNT_REVIEW_RELEASE',
        actor,
        note: `Released after review. ${reason}`,
        pickListReference: nextReference(state, 'pickList'),
      });
    }
    saveState(state);
    return toView(order, actor, state);
  },

  async getPendingRejections(actorId) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'rejection-notice:issue');
    return state.tasks
      .filter((t) => t.type === 'REJECTION_NOTICE' && t.status === 'OPEN')
      .map((t) => {
        const assessment = state.creditAssessments.find((a) => a.orderId === t.orderId);
        return assessment ? { order: toView(getOrder(state, t.orderId), actor, state), assessment } : null;
      })
      .filter(present);
  },

  /** Records an internal note that a notice is due. Nothing is sent to anyone (OD-03). */
  async issueRejectionNotice(actorId, orderId, note) {
    await request();
    const state = loadState();
    const actor = getActor(state, actorId);
    requirePermission(actor, 'rejection-notice:issue');
    const order = getOrder(state, orderId);
    requireStatus(order, 'REJECTED', 'Order is not rejected', 'A rejection notice needs a rejected order.');
    if (!hasOpenTask(state, orderId, 'REJECTION_NOTICE')) {
      throw problem(409, 'ILLEGAL_TRANSITION', 'Notice already recorded', 'This notice has already been recorded.');
    }
    const client = state.clients.find((c) => c.id === order.clientId);
    const issuedAt = tick(state);
    closeTasks(state, order, ['REJECTION_NOTICE'], actor);
    state.rejectionNotices.push({
      id: nextId(state, 'rn'),
      orderId,
      issuedByUserId: actor.id,
      issuedByName: actor.displayName,
      issuedAt,
      recipientSummary: `${client?.contactName ?? 'Applicant'}, ${client?.name ?? 'client'}`,
      standardText: [
        'DEMONSTRATION NOTICE. Not sent to anyone.',
        `Order ${order.reference} for ${client?.name ?? 'this client'} will not proceed.`,
        'The final wording and who sends it are subject to Raglan approval.',
        note?.trim() ? `Internal note: ${note.trim()}` : null,
      ]
        .filter(present)
        .join('\n'),
    });
    audit(state, { entityType: 'ORDER', entityId: orderId, eventType: 'REJECTION_NOTICE_RECORDED', previousState: 'REJECTED', newState: 'REJECTED', actor });
    notify(state, order, { userId: order.salesmanId }, 'REJECTION_NOTICE', `Notice recorded: ${order.reference}`, 'Sales Administration recorded the simulated rejection notice.');
    saveState(state);
    return toView(order, actor, state);
  },
};
