import type { OrderStatus, OrderStatusDetail, OrderSummaryView } from '@/src/types/domain';
import { cn } from '@/src/lib/utils';

/** The nine agreed statuses. Colour repeats what the words say, and never replaces them. */
const STATUS: Record<OrderStatus, { label: string; classes: string }> = {
  DRAFT: { label: 'Draft', classes: 'bg-white text-slate-700 border-slate-400 border-dashed' },
  SUBMITTED: { label: 'Submitted', classes: 'bg-slate-100 text-slate-800 border-slate-300' },
  PENDING_CREDIT_APPROVAL: { label: 'Pending credit approval', classes: 'bg-amber-50 text-amber-900 border-amber-300' },
  REJECTED: { label: 'Rejected', classes: 'bg-red-50 text-danger-dark border-red-300' },
  RELEASED: { label: 'Released', classes: 'bg-brand-soft text-brand-dark border-green-300' },
  PICKED: { label: 'Picked', classes: 'bg-brand-soft text-brand-dark border-green-300' },
  CHECKED: { label: 'Checked', classes: 'bg-brand-soft text-brand-dark border-green-600' },
  DISPATCHED: { label: 'Dispatched', classes: 'bg-brand text-white border-brand' },
  INVOICED: { label: 'Invoiced', classes: 'bg-brand-deep text-white border-brand-deep' },
};

/** Progress notes for the interface only. They are worked out from the records, never stored as a status. */
const DETAIL: Record<OrderStatusDetail, string> = {
  DRAFT: 'Not submitted',
  AWAITING_ACCOUNT_REVIEW: 'Waiting for account review',
  ON_HOLD: 'On hold',
  AWAITING_STOCK: 'Back order, waiting for stock',
  AWAITING_CREDIT_DECISION: 'Waiting for a credit decision',
  AWAITING_CLIENT_FILE: 'Approved, waiting for client file',
  REJECTED_NOTICE_PENDING: 'Notice to be recorded',
  CANCELLED: 'Cancelled',
  REJECTED: 'Closed',
  AWAITING_PICK: 'Ready to pick',
  AWAITING_REPICK: 'Failed check, needs re-pick',
  AWAITING_CHECK: 'Waiting for supervisor check',
  AWAITING_DISPATCH: 'Ready to dispatch',
  INVOICE_EXCEPTION: 'Invoice problem',
  AWAITING_INVOICE: 'Ready to invoice',
  COMPLETE: 'Complete',
};

export const statusLabel = (status: OrderStatus) => STATUS[status].label;
export const statusDetailLabel = (detail: OrderStatusDetail) => DETAIL[detail];

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={cn('inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap', STATUS[status].classes)}>
      {STATUS[status].label}
    </span>
  );
}

/** A cancelled order is stored as Rejected, because the BRD fixes the nine statuses. */
export function CancelledBadge() {
  return <span className="inline-flex items-center rounded border border-slate-400 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">Cancelled</span>;
}

export function OrderProgress({ order }: { order: Pick<OrderSummaryView, 'status' | 'statusDetail'> }) {
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      {order.statusDetail === 'CANCELLED' ? (
        <CancelledBadge />
      ) : (
        <>
          <StatusBadge status={order.status} />
          <span className="text-xs text-slate-600">{DETAIL[order.statusDetail]}</span>
        </>
      )}
    </span>
  );
}
