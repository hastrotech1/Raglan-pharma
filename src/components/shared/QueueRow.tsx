import type { ReactNode } from 'react';
import { OrderLink } from '@/src/components/shared/OrderLink';
import type { OrderSummaryView } from '@/src/types/domain';

/** One order in a work queue: what it is, why it is here, and the action to take. */
export function QueueRow({ order, children, action }: { order: OrderSummaryView; children: ReactNode; action: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-baseline gap-x-2.5">
          <OrderLink order={order} />
          <span className="font-bold">{order.clientName}</span>
        </p>
        <div className="mt-1 space-y-0.5 text-slate-600">{children}</div>
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}
