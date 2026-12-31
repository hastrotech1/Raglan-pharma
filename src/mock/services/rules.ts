import { permissionsForRoles } from '@/src/app/config/permissions';
import { nextId } from '@/src/mock/store/database';
import { problem } from '@/src/mock/store/network';
import type { MockDatabaseState } from '@/src/mock/types/database';
import type {
  AppNotification,
  AuditLogEntry,
  Order,
  OrderAllowedAction,
  OrderStatus,
  OrderStatusDetail,
  OrderSummaryView,
  PermissionCode,
  RoleCode,
  UserRecord,
  WarehousePick,
  WorkflowTaskType,
} from '@/src/types/domain';

/** Shared workflow rules for the mock services. BRL numbers refer to the BRD's business rules. */

const SYSTEM_ACTOR = { id: 'system', displayName: 'Workflow engine (simulated)' };
type Actor = Pick<UserRecord, 'id' | 'displayName'>;

export function getActor(state: MockDatabaseState, actorId: string): UserRecord {
  const user = state.users.find((u) => u.id === actorId);
  if (!user || user.status !== 'ACTIVE') {
    throw problem(401, 'UNAUTHENTICATED', 'Demo user unavailable', 'This demo user is disabled or missing. Choose another role.');
  }
  return user;
}

export function can(user: UserRecord, permission: PermissionCode): boolean {
  return permissionsForRoles(user.roles).has(permission);
}

export function requirePermission(user: UserRecord, permission: PermissionCode): void {
  if (!can(user, permission)) {
    throw problem(403, 'FORBIDDEN', 'Not available to this role', `This role does not have the ${permission} permission.`);
  }
}

export function getOrder(state: MockDatabaseState, orderId: string): Order {
  const order = state.orders.find((o) => o.id === orderId && !o.deletedAt);
  if (!order) throw problem(404, 'NOT_FOUND', 'Order not found', 'This order does not exist.');
  return order;
}

export function requireStatus(order: Order, status: OrderStatus, title: string, detail: string, rule?: string): void {
  if (order.status !== status) throw problem(409, 'ILLEGAL_TRANSITION', title, detail, { rule });
}

export function requireText(value: string | undefined, field: string, message: string): string {
  const text = value?.trim() ?? '';
  if (!text) {
    throw problem(422, 'VALIDATION_FAILED', 'Details missing', message, {
      errors: [{ field, code: 'REQUIRED', message }],
    });
  }
  return text;
}

export function latestPick(state: MockDatabaseState, orderId: string): WarehousePick | undefined {
  return state.picks.filter((p) => p.orderId === orderId).sort((a, b) => b.attempt - a.attempt)[0];
}

// ---------------------------------------------------------------- tasks, alerts, audit

const TASK_PERMISSION: Record<WorkflowTaskType, PermissionCode> = {
  ACCOUNT_REVIEW: 'account-review:decide',
  CREDIT_REVIEW: 'credit:decide',
  CLIENT_FILE: 'client-file:complete',
  REJECTION_NOTICE: 'rejection-notice:issue',
  PICK: 'warehouse:pick',
  REPICK: 'warehouse:pick',
  CHECK: 'warehouse:check',
  DISPATCH: 'warehouse:dispatch',
  INVOICE_EXCEPTION: 'invoice-exception:manage',
};

export function openTask(state: MockDatabaseState, order: Order, type: WorkflowTaskType, summary: string): void {
  if (hasOpenTask(state, order.id, type)) return;
  state.tasks.push({
    id: nextId(state, 'tsk'),
    orderId: order.id,
    orderReference: order.reference,
    type,
    status: 'OPEN',
    requiredPermission: TASK_PERMISSION[type],
    createdAt: state.clock,
    completedBy: null,
    completedAt: null,
    summary,
  });
}

export function hasOpenTask(state: MockDatabaseState, orderId: string, type: WorkflowTaskType): boolean {
  return state.tasks.some((t) => t.orderId === orderId && t.type === type && t.status === 'OPEN');
}

export function closeTasks(state: MockDatabaseState, order: Order, types: WorkflowTaskType[], actor: Actor): void {
  for (const task of state.tasks) {
    if (task.orderId === order.id && task.status === 'OPEN' && types.includes(task.type)) {
      task.status = 'DONE';
      task.completedBy = actor.displayName;
      task.completedAt = state.clock;
    }
  }
}

export function notify(
  state: MockDatabaseState,
  order: Order,
  to: { role: RoleCode } | { userId: string },
  type: AppNotification['type'],
  title: string,
  message: string,
): void {
  state.notifications.unshift({
    id: nextId(state, 'notif'),
    orderId: order.id,
    orderReference: order.reference,
    recipientRole: 'role' in to ? to.role : null,
    recipientUserId: 'userId' in to ? to.userId : null,
    type,
    title,
    message,
    createdAt: state.clock,
    readAt: null,
  });
}

export function audit(
  state: MockDatabaseState,
  entry: Pick<AuditLogEntry, 'entityType' | 'entityId' | 'eventType' | 'previousState' | 'newState'> & {
    actor: Actor | 'system';
    metadata?: AuditLogEntry['metadata'];
  },
): void {
  const { actor, metadata = {}, ...rest } = entry;
  const who = actor === 'system' ? SYSTEM_ACTOR : actor;
  const id = state.sequences.audit;
  state.sequences.audit += 1;
  state.auditLogs.unshift({
    ...rest,
    id,
    eventId: `evt-n${id}`,
    actorId: who.id,
    actorDisplayName: who.displayName,
    actorType: actor === 'system' ? 'SYSTEM' : 'USER',
    correlationId: `corr-n${id}`,
    metadata,
    occurredAt: state.clock,
  });
}

/** The only place an order's status changes: records the history entry and the audit event together. */
export function moveOrder(
  state: MockDatabaseState,
  order: Order,
  to: OrderStatus,
  step: { command: string; actor: Actor | 'system'; note?: string; from?: OrderStatus | null },
): void {
  const from = step.from === undefined ? order.status : step.from;
  const who = step.actor === 'system' ? SYSTEM_ACTOR : step.actor;
  order.status = to;
  touch(state, order);
  state.statusHistory.push({
    id: nextId(state, 'sh'),
    orderId: order.id,
    fromStatus: from,
    toStatus: to,
    command: step.command,
    actorId: who.id,
    actorDisplayName: who.displayName,
    actorType: step.actor === 'system' ? 'SYSTEM' : 'USER',
    occurredAt: state.clock,
    correlationId: `corr-${order.id}-${order.version}`,
    note: step.note,
  });
  audit(state, {
    entityType: 'ORDER',
    entityId: order.id,
    eventType: step.command,
    previousState: from,
    newState: to,
    actor: step.actor,
  });
}

export function touch(state: MockDatabaseState, order: Order): void {
  order.version += 1;
  order.updatedAt = state.clock;
}

export function releaseToWarehouse(
  state: MockDatabaseState,
  order: Order,
  step: { command: string; actor: Actor | 'system'; note: string; pickListReference: string },
): void {
  order.holdState = 'NONE';
  order.holdReason = null;
  order.releasedAt = state.clock;
  moveOrder(state, order, 'RELEASED', step);
  state.pickLists.push({
    id: nextId(state, 'pl'),
    orderId: order.id,
    reference: step.pickListReference,
    generatedAt: state.clock,
  });
  openTask(state, order, 'PICK', `Pick list ${step.pickListReference} is ready`);
  notify(state, order, { role: 'WAREHOUSE_TEAM' }, 'ORDER_RELEASED', `Ready to pick: ${order.reference}`, `Pick list ${step.pickListReference} is in the picking queue.`);
}

// ---------------------------------------------------------------- views

export function statusDetailOf(order: Order, state: MockDatabaseState): OrderStatusDetail {
  switch (order.status) {
    case 'DRAFT':
      return 'DRAFT';
    case 'SUBMITTED':
      return order.holdState === 'HELD' ? 'ON_HOLD' : 'AWAITING_ACCOUNT_REVIEW';
    case 'PENDING_CREDIT_APPROVAL':
      return state.creditAssessments.some((a) => a.orderId === order.id && a.decision === 'APPROVED')
        ? 'AWAITING_CLIENT_FILE'
        : 'AWAITING_CREDIT_DECISION';
    case 'REJECTED':
      return hasOpenTask(state, order.id, 'REJECTION_NOTICE') ? 'REJECTED_NOTICE_PENDING' : 'REJECTED';
    case 'RELEASED':
      return order.pickAttempt > 0 ? 'AWAITING_REPICK' : 'AWAITING_PICK';
    case 'PICKED':
      return 'AWAITING_CHECK';
    case 'CHECKED':
      return 'AWAITING_DISPATCH';
    case 'DISPATCHED':
      return hasOpenTask(state, order.id, 'INVOICE_EXCEPTION') ? 'INVOICE_EXCEPTION' : 'AWAITING_INVOICE';
    case 'INVOICED':
      return 'COMPLETE';
  }
}

/** A draft belongs to its salesman, or to the Sales Administration user who entered it for them. */
export function ownsDraft(order: Order, actor: UserRecord): boolean {
  return (
    (order.salesmanId === actor.id && can(actor, 'order:update:own')) ||
    (order.createdByUserId === actor.id && can(actor, 'order:create:on-behalf'))
  );
}

function allowedActionsFor(order: Order, actor: UserRecord, state: MockDatabaseState): OrderAllowedAction[] {
  switch (statusDetailOf(order, state)) {
    case 'DRAFT':
      return ownsDraft(order, actor) ? ['edit', 'delete', 'submit'] : [];
    case 'AWAITING_ACCOUNT_REVIEW':
    case 'ON_HOLD':
      return can(actor, 'account-review:decide') ? ['account-review'] : [];
    case 'AWAITING_CREDIT_DECISION':
      return can(actor, 'credit:decide') ? ['credit-decision'] : [];
    case 'AWAITING_CLIENT_FILE':
      return can(actor, 'client-file:complete') ? ['complete-client-file'] : [];
    case 'REJECTED_NOTICE_PENDING':
      return can(actor, 'rejection-notice:issue') ? ['issue-rejection-notice'] : [];
    case 'AWAITING_PICK':
      return can(actor, 'warehouse:pick') ? ['pick'] : [];
    case 'AWAITING_REPICK':
      return can(actor, 'warehouse:pick') ? ['re-pick'] : [];
    case 'AWAITING_CHECK':
      return can(actor, 'warehouse:check') ? ['check'] : [];
    case 'AWAITING_DISPATCH':
      return can(actor, 'warehouse:dispatch') ? ['dispatch'] : [];
    case 'AWAITING_INVOICE':
    case 'INVOICE_EXCEPTION':
      return can(actor, 'invoice:generate') ? ['generate-invoice'] : [];
    case 'REJECTED':
    case 'COMPLETE':
      return [];
  }
}

const RELEASED_ONWARDS: OrderStatus[] = ['RELEASED', 'PICKED', 'CHECKED', 'DISPATCHED', 'INVOICED'];

export function canReadOrder(order: Order, actor: UserRecord): boolean {
  if (order.deletedAt) return false;
  if (can(actor, 'order:read:all')) return true;
  if (can(actor, 'order:read:own') && order.salesmanId === actor.id) return true;
  if (can(actor, 'credit:read') && order.clientTypeAtSubmission === 'NEW') return true;
  if (can(actor, 'invoice:read') || can(actor, 'order:read:released')) {
    if (RELEASED_ONWARDS.includes(order.status)) return true;
  }
  return can(actor, 'client-file:read') && order.status === 'PENDING_CREDIT_APPROVAL';
}

export function toView(order: Order, actor: UserRecord, state: MockDatabaseState): OrderSummaryView {
  const client = state.clients.find((c) => c.id === order.clientId);
  return {
    ...order,
    statusDetail: statusDetailOf(order, state),
    clientName: client?.name ?? 'No client selected',
    clientLifecycleStatus: client?.lifecycleStatus ?? null,
    clientAccountNumber: client?.accountNumber ?? null,
    salesmanName: state.users.find((u) => u.id === order.salesmanId)?.displayName ?? 'Unknown salesman',
    allowedActions: allowedActionsFor(order, actor, state),
    hasOpenInvoiceException: hasOpenTask(state, order.id, 'INVOICE_EXCEPTION'),
    hasOpenRejectionNotice: hasOpenTask(state, order.id, 'REJECTION_NOTICE'),
  };
}

export function present<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}
