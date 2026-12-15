import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Truck, Lock, CheckCircle2 } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { orderService, warehouseService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';

export default function WarehouseDispatchPage() {
  const { activeUser } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const dispatchQ = useQuery({
    queryKey: ['warehouse-dispatch-queue', activeUser.id],
    queryFn: () => warehouseService.getDispatchQueue(activeUser.id),
  });
  const pickedBlockedQ = useQuery({
    queryKey: ['orders', activeUser.id, 'blocked-dispatch'],
    queryFn: () => orderService.getOrders(activeUser.id, { status: 'PICKED' }),
  });

  const dispatchMutation = useMutation({
    mutationFn: (orderId: string) => warehouseService.confirmDispatch(activeUser.id, orderId),
    onSuccess: (record) => {
      queryClient.invalidateQueries({ queryKey: ['warehouse-dispatch-queue'] });
      queryClient.invalidateQueries({ queryKey: ['awaiting-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      pushToast({
        variant: 'success',
        title: `Dispatched (${record.dispatchReference})`,
        description: 'Order transitioned to DISPATCHED and queued for Sales Ledger invoicing.',
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Dispatch blocked',
        description: err instanceof Error ? err.message : 'Verification check required.',
      });
    },
  });

  const queue = dispatchQ.data ?? [];
  const blockedOrders = pickedBlockedQ.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Warehouse' }, { label: 'Dispatch Queue' }]}
        title="Warehouse Dispatch Queue"
        description="Dispatch orders verified PASS by a Warehouse Supervisor."
      />

      {dispatchQ.isLoading ? (
        <Skeleton className="h-56 w-full rounded-lg" />
      ) : dispatchQ.error ? (
        <ErrorState error={dispatchQ.error} onRetry={() => dispatchQ.refetch()} />
      ) : queue.length === 0 ? (
        <EmptyState
          title="No orders ready for dispatch"
          description="Verify a picked order as Warehouse Supervisor to move it to CHECKED and unlock dispatch here."
        />
      ) : (
        <div className="space-y-4">
          {queue.map(({ order, latestCheck }) => (
            <div key={order.id} className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/orders/${order.id}`} className="font-mono text-sm font-bold text-[#15803D] hover:underline">
                    {order.reference}
                  </Link>
                  <span className="text-sm font-bold text-[#111827]">{order.clientName}</span>
                  <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                </div>
                <p className="text-xs text-slate-600 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  Verified PASS by <strong>{latestCheck.checkedByName}</strong> · {formatDateTime(latestCheck.checkedAt)}
                </p>
                <p className="text-xs text-slate-500">
                  Deliver to: {order.delivery.line1}, {order.delivery.city}{' '}
                  <span className="font-mono">{order.delivery.postcode}</span>
                </p>
              </div>
              <Button
                size="touch"
                disabled={dispatchMutation.isPending}
                onClick={() => dispatchMutation.mutate(order.id)}
              >
                <Truck className="h-4 w-4" aria-hidden="true" />
                Confirm Dispatch
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Blocked from Dispatch visibility pending supervisor check */}
      {blockedOrders.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-5">
          <div className="flex items-center gap-2 mb-3">
            <Lock className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#111827]">
              Blocked from Dispatch — Awaiting Supervisor Check ({blockedOrders.length})
            </h2>
          </div>
          <div className="space-y-2">
            {blockedOrders.map((ord) => (
              <div key={ord.id} className="flex items-center justify-between rounded border border-slate-200 bg-white px-4 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-bold mr-2">{ord.reference}</span>
                  <span className="font-semibold text-[#111827]">{ord.clientName}</span>
                </div>
                <span className="text-amber-800 font-semibold">
                  Locked until Supervisor PASS
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
