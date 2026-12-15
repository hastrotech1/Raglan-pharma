import type { OrderStatus, OrderStatusDetail } from '@/src/types/domain';
import { cn } from '@/src/lib/utils';

const STATUS_STYLES: Record<
  OrderStatus,
  { label: string; classes: string }
> = {
  DRAFT: {
    label: 'Draft',
    classes: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  SUBMITTED: {
    label: 'Submitted',
    classes: 'bg-slate-100 text-slate-900 border-slate-300',
  },
  PENDING_CREDIT_APPROVAL: {
    label: 'Pending Credit Approval',
    classes: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'bg-red-50 text-[#991B1B] border-red-300',
  },
  RELEASED: {
    label: 'Released',
    classes: 'bg-[#DCFCE7] text-[#166534] border-green-300',
  },
  PICKED: {
    label: 'Picked',
    classes: 'bg-[#DCFCE7] text-[#166534] border-green-300',
  },
  CHECKED: {
    label: 'Checked',
    classes: 'bg-[#DCFCE7] text-[#166534] border-green-400',
  },
  DISPATCHED: {
    label: 'Dispatched',
    classes: 'bg-[#15803D] text-white border-[#15803D]',
  },
  INVOICED: {
    label: 'Invoiced',
    classes: 'bg-[#14532D] text-white border-[#14532D]',
  },
};

const DETAIL_LABELS: Record<OrderStatusDetail, string> = {
  DRAFT: 'Draft (Unsaved / Editable)',
  AWAITING_ACCOUNT_REVIEW: 'Awaiting Account Review',
  ON_HOLD: 'On Hold (Sales Admin)',
  AWAITING_CREDIT_DECISION: 'Awaiting Credit Decision',
  AWAITING_CLIENT_FILE: 'Credit Approved · Awaiting Client File',
  REJECTED_NOTICE_PENDING: 'Rejection Notice Pending',
  REJECTED: 'Closed — Rejected',
  AWAITING_PICK: 'Awaiting Warehouse Pick',
  AWAITING_REPICK: 'Failed Check · Awaiting Re-Pick',
  AWAITING_CHECK: 'Awaiting Supervisor Check',
  AWAITING_DISPATCH: 'Checked Pass · Awaiting Dispatch',
  INVOICE_EXCEPTION: 'Invoice Exception — Retry Needed',
  AWAITING_INVOICE: 'Dispatched · Awaiting Invoice',
  COMPLETE: 'Complete',
};

export function formatStatusDetailLabel(detail: OrderStatusDetail): string {
  return DETAIL_LABELS[detail] ?? detail;
}

export function StatusBadge({
  status,
  statusDetail,
  showDetail = false,
}: {
  status: OrderStatus;
  statusDetail?: OrderStatusDetail;
  showDetail?: boolean;
}) {
  const style = STATUS_STYLES[status];
  return (
    <div className="inline-flex flex-col items-start gap-0.5">
      <span
        className={cn(
          'inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0',
          style.classes,
        )}
      >
        {style.label}
      </span>
      {showDetail && statusDetail && statusDetail !== status && (
        <span className="text-[11px] text-slate-600 whitespace-nowrap">
          {formatStatusDetailLabel(statusDetail)}
        </span>
      )}
    </div>
  );
}
