import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { OrderSummaryView } from '@/src/types/domain';

/** Rows of work, each one a link to where the work is done. */
export function WorkList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-slate-200">{children}</ul>;
}

export function WorkItem({ to, title, detail, aside }: { to: string; title: ReactNode; detail?: ReactNode; aside?: ReactNode }) {
  return (
    <li>
      <Link to={to} className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2 sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          {detail && <span className="mt-0.5 block text-xs text-slate-600">{detail}</span>}
        </span>
        {aside && <span className="shrink-0 text-right [&>span]:items-end">{aside}</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function OrderTitle({ order }: { order: Pick<OrderSummaryView, 'reference' | 'clientName'> }) {
  return (
    <>
      <span className="mr-2 inline-block font-mono text-xs whitespace-nowrap tabular-nums">{order.reference ?? 'Draft'}</span>
      {order.clientName}
    </>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">{children}</p>;
}
