import type { MockDatabaseState } from '@/src/mock/types/database';
import type { AuditLogEntry, OrderStatus, OrderStatusHistoryEntry } from '@/src/types/domain';

const SYSTEM = { id: 'system', name: 'Workflow engine (simulated)', type: 'SYSTEM' as const };

/**
 * Writes the status history and audit trail that each seeded order implies, from its own picks,
 * checks, dispatch and invoice. Deriving them keeps the timeline and the records in agreement.
 */
export function deriveHistory(state: MockDatabaseState): {
  statusHistory: OrderStatusHistoryEntry[];
  auditLogs: AuditLogEntry[];
} {
  const history: OrderStatusHistoryEntry[] = [];
  const person = (id: string) => ({
    id,
    name: state.users.find((u) => u.id === id)?.displayName ?? 'Unknown user',
    type: 'USER' as const,
  });

  for (const order of state.orders) {
    let from: OrderStatus | null = null;
    let step = 0;
    const move = (
      to: OrderStatus,
      command: string,
      actor: { id: string; name: string; type: 'USER' | 'SYSTEM' },
      occurredAt: string,
      note?: string,
    ) => {
      step += 1;
      history.push({
        id: `sh-${order.id}-${step}`,
        orderId: order.id,
        fromStatus: from,
        toStatus: to,
        command,
        actorId: actor.id,
        actorDisplayName: actor.name,
        actorType: actor.type,
        occurredAt,
        correlationId: `corr-${order.id}-${step}`,
        note,
      });
      from = to;
    };

    const salesman = person(order.salesmanId);
    move('DRAFT', 'CREATE_DRAFT', salesman, order.createdAt);
    if (!order.submittedAt) continue;
    move('SUBMITTED', 'SUBMIT_ORDER', salesman, order.submittedAt);

    if (order.clientTypeAtSubmission === 'NEW') {
      move('PENDING_CREDIT_APPROVAL', 'ROUTE_TO_CREDIT', SYSTEM, order.submittedAt, 'New client, so the order goes to Credit Control.');
      const decision = state.creditAssessments.find((a) => a.orderId === order.id);
      if (decision?.decision === 'REJECTED') {
        move(
          'REJECTED',
          'CREDIT_REJECTED',
          { id: decision.decidedByUserId, name: decision.decidedByName, type: 'USER' },
          decision.decidedAt,
          decision.reasonText,
        );
      }
    }
    if (order.releasedAt) {
      move('RELEASED', 'AUTO_RELEASE', SYSTEM, order.releasedAt, 'Existing client with no account flag. Released automatically.');
    }

    const picks = state.picks.filter((p) => p.orderId === order.id).sort((a, b) => a.attempt - b.attempt);
    for (const pick of picks) {
      move(
        'PICKED',
        pick.attempt > 1 ? 'CONFIRM_REPICK' : 'CONFIRM_PICK',
        { id: pick.pickedByUserId, name: pick.pickedByName, type: 'USER' },
        pick.pickedAt,
        `Pick attempt ${pick.attempt} confirmed.`,
      );
      const check = state.checks.find((c) => c.pickId === pick.id);
      if (!check) continue;
      const checker = { id: check.checkedByUserId, name: check.checkedByName, type: 'USER' as const };
      if (check.result === 'PASS') move('CHECKED', 'CHECK_PASS', checker, check.checkedAt, 'All quantities match.');
      else move('RELEASED', 'CHECK_FAIL_REPICK', checker, check.checkedAt, `Check failed: ${check.reasonText}`);
    }

    const dispatch = state.dispatches.find((d) => d.orderId === order.id);
    if (dispatch) {
      move(
        'DISPATCHED',
        'DISPATCH_ORDER',
        { id: dispatch.dispatchedByUserId, name: dispatch.dispatchedByName, type: 'USER' },
        dispatch.dispatchedAt,
        `Simulated dispatch ${dispatch.dispatchReference}.`,
      );
    }
    const invoice = state.invoices.find((i) => i.orderId === order.id);
    if (invoice) {
      move('INVOICED', 'GENERATE_INVOICE', person('u-ledger-1'), invoice.generatedAt, `Mock invoice ${invoice.invoiceNumber}.`);
    }
  }

  const auditLogs = history
    .filter((h) => h.occurredAt >= '2026-12-10')
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map<AuditLogEntry>((h, index) => ({
      id: index + 1,
      eventId: `evt-${h.id}`,
      entityType: 'ORDER',
      entityId: h.orderId,
      eventType: h.command,
      actorId: h.actorId,
      actorDisplayName: h.actorDisplayName,
      actorType: h.actorType,
      previousState: h.fromStatus,
      newState: h.toStatus,
      correlationId: h.correlationId,
      metadata: {},
      occurredAt: h.occurredAt,
    }))
    .reverse();

  return { statusHistory: history, auditLogs };
}
