import { Link } from 'react-router-dom';
import type { OrderSummaryView } from '@/src/types/domain';

export function OrderLink({ order }: { order: Pick<OrderSummaryView, 'id' | 'reference'> }) {
  return (
    <Link to={`/orders/${order.id}`} className="font-mono text-xs font-semibold whitespace-nowrap text-brand underline underline-offset-2">
      {order.reference ?? 'Draft'}
    </Link>
  );
}
