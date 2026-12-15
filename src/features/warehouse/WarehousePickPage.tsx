import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { warehouseService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Input, Label } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import type { OrderSummaryView, WarehouseCheck } from '@/src/types/domain';

interface PickLineDraft {
  orderItemId: string;
  productCode: string;
  productName: string;
  orderedQty: number;
  quantityPicked: number;
  batchNo: string;
  expiryDate: string;
}

export default function WarehousePickPage() {
  const { activeUser } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [pickingOrder, setPickingOrder] = useState<{
    order: OrderSummaryView;
    isRepick: boolean;
    latestCheck: WarehouseCheck | null;
  } | null>(null);
  const [lineDrafts, setLineDrafts] = useState<PickLineDraft[]>([]);
  const [pickError, setPickError] = useState('');

  const queueQ = useQuery({
    queryKey: ['warehouse-pick-queue', activeUser.id],
    queryFn: () => warehouseService.getPickQueue(activeUser.id),
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      warehouseService.confirmPick(
        activeUser.id,
        pickingOrder!.order.id,
        lineDrafts.map((l) => ({
          orderItemId: l.orderItemId,
          quantityPicked: l.quantityPicked,
          batchNo: l.batchNo || null,
          expiryDate: l.expiryDate || null,
        })),
      ),
    onSuccess: (pick) => {
      queryClient.invalidateQueries({ queryKey: ['warehouse-pick-queue'] });
      queryClient.invalidateQueries({ queryKey: ['warehouse-check-queue'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setPickingOrder(null);
      pushToast({
        variant: 'success',
        title: `Pick #${pick.attempt} Confirmed`,
        description: `Order ${pickingOrder?.order.reference} moved to PICKED (Awaiting Supervisor Check).`,
      });
    },
    onError: (err) => {
      setPickError(err instanceof Error ? err.message : 'Unable to confirm pick.');
    },
  });

  function openPickModal(order: OrderSummaryView, isRepick: boolean, latestCheck: WarehouseCheck | null) {
    setPickingOrder({ order, isRepick, latestCheck });
    setPickError('');
    setLineDrafts(
      order.lines.map((l) => ({
        orderItemId: l.id,
        productCode: l.productCodeSnapshot,
        productName: l.productNameSnapshot,
        orderedQty: l.quantity,
        quantityPicked: l.quantity,
        batchNo: '',
        expiryDate: '',
      })),
    );
  }

  const queue = queueQ.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Warehouse' }, { label: 'Picking & Re-Pick' }]}
        title="Warehouse Pick Lists"
        description="Pick released orders and execute priority re-picks returned from failed supervisor checks."
        actions={
          <Link to="/warehouse/dispatch">
            <Button variant="secondary" size="touch">Go to Dispatch Queue</Button>
          </Link>
        }
      />

      {queueQ.isLoading ? (
        <Skeleton className="h-64 w-full rounded-lg" />
      ) : queueQ.error ? (
        <ErrorState error={queueQ.error} onRetry={() => queueQ.refetch()} />
      ) : queue.length === 0 ? (
        <EmptyState
          title="No released orders waiting to be picked"
          description="Submit an existing-client order or complete a new-client file to release a pick list to this queue."
        />
      ) : (
        <div className="space-y-4">
          {queue.map(({ order, pickList, isRepick, latestCheck }) => (
            <div
              key={order.id}
              className={`rounded-lg border bg-white p-5 ${
                isRepick ? 'border-red-300' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/orders/${order.id}`} className="font-mono text-sm font-bold text-[#15803D] hover:underline">
                      {order.reference}
                    </Link>
                    <span className="font-mono text-xs text-slate-600">
                      Pick List: {pickList?.reference ?? '—'}
                    </span>
                    <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                  </div>
                  <p className="text-sm font-bold text-[#111827]">
                    {order.clientName} · <span className="font-mono text-xs font-normal">{order.delivery.postcode}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    {order.lines.length} line(s) · Total units:{' '}
                    <span className="font-mono font-bold tabular-nums">
                      {order.lines.reduce((s, l) => s + l.quantity, 0)}
                    </span>
                    {order.failedCheckCount > 0 && (
                      <span className="ml-2 font-semibold text-[#B91C1C]">
                        · Failed Checks: {order.failedCheckCount}
                      </span>
                    )}
                  </p>

                  {isRepick && latestCheck && (
                    <div role="note" className="mt-2 rounded-md border border-red-200 bg-red-50/80 p-3 text-xs text-[#991B1B]">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Re-Pick Required ({latestCheck.reasonCode}): {latestCheck.reasonText}
                      </div>
                      <p className="mt-0.5 text-red-900">
                        Flagged by Supervisor {latestCheck.checkedByName}.
                      </p>
                    </div>
                  )}
                </div>

                <Button
                  size="touch"
                  variant={isRepick ? 'outlineDanger' : 'primary'}
                  onClick={() => openPickModal(order, isRepick, latestCheck)}
                >
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  {isRepick ? 'Start Re-Pick' : 'Pick Order'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Touch-Friendly Pick Execution Drawer */}
      <Dialog open={Boolean(pickingOrder)} onOpenChange={(o) => !o && setPickingOrder(null)}>
        <DialogContent
          mode="drawer"
          title={`${pickingOrder?.isRepick ? 'Re-Pick' : 'Pick'} Order · ${pickingOrder?.order.reference ?? ''}`}
          description="Confirm picked quantities for each line item (cannot exceed ordered quantity)."
        >
          {pickingOrder && (
            <div className="space-y-4">
              {pickError && (
                <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-xs text-[#991B1B]">
                  {pickError}
                </div>
              )}

              <div className="space-y-3">
                {lineDrafts.map((line, idx) => (
                  <div key={line.orderItemId} className="rounded-lg border border-slate-200 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-[#15803D]">{line.productCode}</p>
                        <p className="text-sm font-bold text-[#111827]">{line.productName}</p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                        Ordered: {line.orderedQty}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <Label htmlFor={`pk-qty-${idx}`} required>Qty Picked</Label>
                        <Input
                          id={`pk-qty-${idx}`}
                          type="number"
                          min={0}
                          max={line.orderedQty}
                          value={line.quantityPicked}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setLineDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, quantityPicked: val } : item)),
                            );
                          }}
                          className="min-h-[44px] font-mono font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <Label htmlFor={`pk-batch-${idx}`}>Batch No (Optional)</Label>
                        <Input
                          id={`pk-batch-${idx}`}
                          value={line.batchNo}
                          placeholder="Optional"
                          onChange={(e) =>
                            setLineDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, batchNo: e.target.value } : item)),
                            )
                          }
                          className="min-h-[44px] font-mono text-xs"
                        />
                      </div>
                      <div>
                        <Label htmlFor={`pk-exp-${idx}`}>Expiry (Optional)</Label>
                        <Input
                          id={`pk-exp-${idx}`}
                          type="date"
                          value={line.expiryDate}
                          onChange={(e) =>
                            setLineDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, expiryDate: e.target.value } : item)),
                            )
                          }
                          className="min-h-[44px] font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <DialogClose asChild>
                  <Button variant="secondary" size="touch">Cancel</Button>
                </DialogClose>
                <Button
                  size="touch"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate()}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {confirmMutation.isPending ? 'Confirming...' : 'Confirm Pick Complete'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
