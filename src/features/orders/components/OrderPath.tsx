import { Check, X } from 'lucide-react';
import { statusLabel } from '@/src/components/shared/StatusBadge';
import { cn } from '@/src/lib/utils';
import type { OrderStatus, OrderSummaryView } from '@/src/types/domain';

const AFTER_RELEASE: OrderStatus[] = ['RELEASED', 'PICKED', 'CHECKED', 'DISPATCHED', 'INVOICED'];

/** Only the statuses this order can pass through. A new client's order has the credit step. */
function pathFor(order: OrderSummaryView): OrderStatus[] {
  if (order.cancelled) return ['DRAFT', 'SUBMITTED', 'REJECTED'];
  if (order.status === 'REJECTED') return ['DRAFT', 'SUBMITTED', 'PENDING_CREDIT_APPROVAL', 'REJECTED'];
  const isNew = order.clientTypeAtSubmission === 'NEW' || (!order.submittedAt && order.clientLifecycleStatus === 'PROSPECT');
  return ['DRAFT', 'SUBMITTED', ...(isNew ? (['PENDING_CREDIT_APPROVAL'] as const) : []), ...AFTER_RELEASE];
}

export function OrderPath({ order }: { order: OrderSummaryView }) {
  const path = pathFor(order);
  const current = path.indexOf(order.status);
  const finished = order.status === 'INVOICED';
  return (
    <ol aria-label="Order progress" className="flex flex-col gap-2 md:flex-row md:gap-0">
      {path.map((status, index) => {
        const isCurrent = index === current;
        const done = index < current || (isCurrent && finished);
        const rejected = isCurrent && status === 'REJECTED';
        return (
          <li key={status} aria-current={isCurrent ? 'step' : undefined} className="relative flex items-center gap-2.5 md:flex-1 md:flex-col md:gap-1.5 md:text-center">
            {index > 0 && (
              <span
                aria-hidden="true"
                className={cn('absolute top-3 right-1/2 -z-0 hidden h-0.5 w-full md:block', index <= current ? 'bg-brand' : 'bg-slate-200')}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold',
                done && 'border-brand bg-brand text-white',
                isCurrent && !done && !rejected && 'border-brand bg-white text-brand ring-4 ring-brand-soft',
                rejected && 'border-danger bg-danger text-white',
                index > current && 'border-slate-300 bg-white text-slate-600',
              )}
            >
              {rejected ? <X className="h-3.5 w-3.5" /> : done ? <Check className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span className={cn('text-xs', isCurrent ? 'font-bold text-ink' : 'text-slate-600')}>
              {rejected && order.cancelled ? 'Cancelled' : statusLabel(status)}
              {done && !isCurrent && <span className="sr-only">, done</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
