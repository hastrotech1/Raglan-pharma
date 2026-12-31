import type { OrderStatus, WorkflowTaskType } from '@/src/types/domain';

export const TASK_LABELS: Record<WorkflowTaskType, string> = {
  ACCOUNT_REVIEW: 'Account reviews',
  CREDIT_REVIEW: 'Credit decisions',
  CLIENT_FILE: 'Client files',
  REJECTION_NOTICE: 'Rejection notices',
  PICK: 'Picks',
  REPICK: 'Re-picks',
  CHECK: 'Supervisor checks',
  DISPATCH: 'Dispatches',
  INVOICE_EXCEPTION: 'Invoice problems',
};

export function statusColor(status: OrderStatus): string {
  if (status === 'DRAFT') return '#64748B';
  if (status === 'REJECTED') return '#B91C1C';
  if (status === 'SUBMITTED' || status === 'PENDING_CREDIT_APPROVAL') return '#D97706';
  return '#15803D';
}
