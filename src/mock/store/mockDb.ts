import {
  createInitialSeedState,
  ROLE_PERMISSION_MATRIX,
  type MockDatabaseState,
} from '@/src/mock/data/seed';
import { generateUuid } from '@/src/lib/utils';
import type {
  Order,
  OrderAllowedAction,
  OrderStatus,
  OrderStatusDetail,
  OrderSummaryView,
  PermissionCode,
  ProblemDetailsError,
  UserRecord,
} from '@/src/types/domain';

const STORAGE_KEY = 'raglan_oms_workspace_v1';

export class ApiProblemError extends Error {
  public readonly problem: ProblemDetailsError;

  constructor(problem: ProblemDetailsError) {
    super(problem.detail);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }
}

export function makeProblem(
  status: number,
  code: string,
  title: string,
  detail: string,
  rule?: ProblemDetailsError['rule'],
  errors?: ProblemDetailsError['errors'],
): ApiProblemError {
  return new ApiProblemError({
    type: `https://raglanpharma.co.uk/problems/${code.toLowerCase()}`,
    title,
    status,
    code,
    detail,
    rule,
    correlationId: generateUuid(),
    errors,
  });
}

let memoryState: MockDatabaseState | null = null;

export function loadMockState(): MockDatabaseState {
  if (memoryState) return memoryState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDatabaseState;
      if (parsed && Array.isArray(parsed.orders) && Array.isArray(parsed.users)) {
        memoryState = parsed;
        return memoryState;
      }
    }
  } catch {
    // Fallback to initial seed
  }
  memoryState = createInitialSeedState();
  saveMockState(memoryState);
  return memoryState;
}

export function saveMockState(state: MockDatabaseState): void {
  memoryState = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function resetMockState(): MockDatabaseState {
  const fresh = createInitialSeedState();
  saveMockState(fresh);
  return fresh;
}

export function simulateLatency(ms = 140): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getUserPermissions(user: UserRecord): Set<PermissionCode> {
  const perms = new Set<PermissionCode>();
  for (const role of user.roles) {
    for (const p of ROLE_PERMISSION_MATRIX[role] ?? []) {
      perms.add(p);
    }
  }
  return perms;
}

export function getActor(state: MockDatabaseState, actorId: string): UserRecord {
  const user = state.users.find((u) => u.id === actorId);
  if (!user || user.status !== 'ACTIVE') {
    throw makeProblem(401, 'UNAUTHENTICATED', 'Session invalid', 'User account is inactive or missing.');
  }
  return user;
}

export function requirePermission(user: UserRecord, permission: PermissionCode): void {
  const perms = getUserPermissions(user);
  if (!perms.has(permission)) {
    throw makeProblem(
      403,
      'FORBIDDEN',
      'Insufficient permission',
      `Assigned role(s) [${user.roles.join(', ')}] do not hold permission '${permission}'.`,
    );
  }
}

export function computeStatusDetail(
  order: Order,
  state: MockDatabaseState,
): OrderStatusDetail {
  switch (order.status) {
    case 'DRAFT':
      return 'DRAFT';
    case 'SUBMITTED':
      return order.holdState === 'HELD' ? 'ON_HOLD' : 'AWAITING_ACCOUNT_REVIEW';
    case 'PENDING_CREDIT_APPROVAL': {
      const assessment = state.creditAssessments.find((a) => a.orderId === order.id);
      if (assessment?.decision === 'APPROVED') {
        return 'AWAITING_CLIENT_FILE';
      }
      return 'AWAITING_CREDIT_DECISION';
    }
    case 'REJECTED': {
      const openNotice = state.tasks.some(
        (t) => t.orderId === order.id && t.type === 'REJECTION_NOTICE' && t.status === 'OPEN',
      );
      return openNotice ? 'REJECTED_NOTICE_PENDING' : 'REJECTED';
    }
    case 'RELEASED':
      return order.pickAttempt > 0 ? 'AWAITING_REPICK' : 'AWAITING_PICK';
    case 'PICKED':
      return 'AWAITING_CHECK';
    case 'CHECKED':
      return 'AWAITING_DISPATCH';
    case 'DISPATCHED': {
      const openExc = state.tasks.some(
        (t) => t.orderId === order.id && t.type === 'INVOICE_EXCEPTION' && t.status === 'OPEN',
      );
      return openExc ? 'INVOICE_EXCEPTION' : 'AWAITING_INVOICE';
    }
    case 'INVOICED':
      return 'COMPLETE';
  }
}

export function computeAllowedActions(
  order: Order,
  actor: UserRecord,
  state: MockDatabaseState,
): OrderAllowedAction[] {
  const perms = getUserPermissions(actor);
  const actions: OrderAllowedAction[] = [];

  if (order.status === 'DRAFT' && order.salesmanId === actor.id) {
    if (perms.has('order:update:own')) {
      actions.push('edit', 'delete');
    }
    if (perms.has('order:submit')) {
      actions.push('submit');
    }
  }

  if (order.status === 'SUBMITTED' && perms.has('account-review:decide')) {
    actions.push('account-review');
  }

  if (order.status === 'PENDING_CREDIT_APPROVAL') {
    const assessment = state.creditAssessments.find((a) => a.orderId === order.id);
    if (!assessment && perms.has('credit:decide')) {
      actions.push('credit-decision');
    }
    if (assessment?.decision === 'APPROVED' && perms.has('client-file:complete')) {
      actions.push('complete-client-file');
    }
  }

  if (order.status === 'REJECTED' && perms.has('rejection-notice:issue')) {
    const hasOpen = state.tasks.some(
      (t) => t.orderId === order.id && t.type === 'REJECTION_NOTICE' && t.status === 'OPEN',
    );
    if (hasOpen) actions.push('issue-rejection-notice');
  }

  if (order.status === 'RELEASED' && perms.has('warehouse:pick')) {
    actions.push(order.pickAttempt > 0 ? 're-pick' : 'pick');
  }

  if (order.status === 'PICKED' && perms.has('warehouse:check')) {
    actions.push('check');
  }

  if (order.status === 'CHECKED' && perms.has('warehouse:dispatch')) {
    actions.push('dispatch');
  }

  if (order.status === 'DISPATCHED' && perms.has('invoice:generate')) {
    actions.push('generate-invoice');
  }

  return actions;
}

export function canUserReadOrder(
  order: Order,
  actor: UserRecord,
): boolean {
  if (order.deletedAt) return false;
  const perms = getUserPermissions(actor);
  if (perms.has('order:read:all') || perms.has('user:manage')) return true;
  if (perms.has('order:read:own') && order.salesmanId === actor.id) return true;
  if (perms.has('credit:read') && (order.clientTypeAtSubmission === 'NEW' || order.status === 'PENDING_CREDIT_APPROVAL' || order.status === 'REJECTED')) {
    return true;
  }
  if (perms.has('client-file:read') || perms.has('invoice:read')) {
    const allowedStatuses: OrderStatus[] = [
      'PENDING_CREDIT_APPROVAL',
      'RELEASED',
      'PICKED',
      'CHECKED',
      'DISPATCHED',
      'INVOICED',
    ];
    if (allowedStatuses.includes(order.status)) return true;
  }
  if (perms.has('order:read:released')) {
    const warehouseStatuses: OrderStatus[] = ['RELEASED', 'PICKED', 'CHECKED', 'DISPATCHED', 'INVOICED'];
    if (warehouseStatuses.includes(order.status)) return true;
  }
  return false;
}

export function toOrderSummaryView(
  order: Order,
  actor: UserRecord,
  state: MockDatabaseState,
): OrderSummaryView {
  const client = order.clientId ? state.clients.find((c) => c.id === order.clientId) : null;
  const salesman = state.users.find((u) => u.id === order.salesmanId);
  return {
    ...order,
    statusDetail: computeStatusDetail(order, state),
    clientName: client?.name ?? 'Unselected Client',
    clientLifecycleStatus: client?.lifecycleStatus ?? null,
    clientAccountNumber: client?.accountNumber ?? null,
    salesmanName: salesman?.displayName ?? 'Unknown Salesman',
    allowedActions: computeAllowedActions(order, actor, state),
    hasOpenInvoiceException: state.tasks.some(
      (t) => t.orderId === order.id && t.type === 'INVOICE_EXCEPTION' && t.status === 'OPEN',
    ),
    hasOpenRejectionNotice: state.tasks.some(
      (t) => t.orderId === order.id && t.type === 'REJECTION_NOTICE' && t.status === 'OPEN',
    ),
  };
}

export function appendAuditAndHistory(
  state: MockDatabaseState,
  params: {
    order?: Order;
    fromStatus?: OrderStatus | null;
    toStatus?: OrderStatus;
    command?: string;
    entityType: 'ORDER' | 'CLIENT' | 'USER' | 'CONFIG';
    entityId: string;
    eventType: string;
    actorId: string;
    actorDisplayName: string;
    actorType: 'USER' | 'SYSTEM';
    previousState: string | null;
    newState: string | null;
    correlationId: string;
    note?: string;
    metadata?: Record<string, string | number | boolean | null>;
  },
): void {
  const now = new Date().toISOString();
  if (params.order && params.toStatus && params.command) {
    state.statusHistory.push({
      id: `sh-${generateUuid().slice(0, 8)}`,
      orderId: params.order.id,
      fromStatus: params.fromStatus ?? null,
      toStatus: params.toStatus,
      command: params.command,
      actorId: params.actorId,
      actorDisplayName: params.actorDisplayName,
      actorType: params.actorType,
      occurredAt: now,
      correlationId: params.correlationId,
      note: params.note,
    });
  }

  state.auditLogs.unshift({
    id: state.nextAuditId++,
    eventId: `evt-${generateUuid().slice(0, 8)}`,
    entityType: params.entityType,
    entityId: params.entityId,
    eventType: params.eventType,
    actorId: params.actorId,
    actorDisplayName: params.actorDisplayName,
    actorType: params.actorType,
    previousState: params.previousState,
    newState: params.newState,
    correlationId: params.correlationId,
    metadata: params.metadata ?? {},
    occurredAt: now,
  });
}

export function allocateRef(prefix: string, seq: number): string {
  const padWidth = prefix === 'RGL' ? 4 : 6;
  return `${prefix}-${String(seq).padStart(padWidth, '0')}`;
}
