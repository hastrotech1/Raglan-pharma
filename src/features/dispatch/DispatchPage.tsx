import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Facts, Section } from '@/src/components/layout/Section';
import { QueueRow } from '@/src/components/shared/QueueRow';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { useAction } from '@/src/hooks/useAction';
import { formatDateTime, plural } from '@/src/lib/utils';
import { warehouseService } from '@/src/services';
import type { OrderSummaryView } from '@/src/types/domain';

export default function DispatchPage() {
  const { activeUser } = useSession();
  const [selected, setSelected] = useState<OrderSummaryView | null>(null);
  const queue = useQuery({ queryKey: ['dispatch-queue', activeUser.id], queryFn: () => warehouseService.getDispatchQueue(activeUser.id) });
  const dispatch = useAction({
    run: (orderId: string) => warehouseService.confirmDispatch(activeUser.id, orderId),
    success: (record) => ({ title: 'Dispatch recorded (simulated)', description: `${record.dispatchReference}. Sales Ledger can now see it.` }),
    failureTitle: 'Order not dispatched',
    onSuccess: () => setSelected(null),
  });

  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Dispatch' }]} title="Dispatch" description="Only orders that passed a supervisor check appear here." />
      <Section title="Ready to dispatch" flush>
        <QueryView query={queue}>
          {(items) =>
            items.length === 0 ? (
              <EmptyState title="Nothing ready to dispatch" description="Picked orders still need a passing supervisor check." />
            ) : (
              <ul className="divide-y divide-slate-200">
                {items.map(({ order, latestCheck }) => (
                  <QueueRow
                    key={order.id}
                    order={order}
                    action={
                      <Button size="lg" className="w-full sm:w-auto" onClick={() => setSelected(order)}>
                        Dispatch
                      </Button>
                    }
                  >
                    <p>
                      {plural(order.lines.length, 'product')} to {[order.delivery.city, order.delivery.postcode].filter(Boolean).join(', ')}
                    </p>
                    <p className="text-xs">
                      Passed by {latestCheck.checkedByName}, {formatDateTime(latestCheck.checkedAt)}
                    </p>
                  </QueueRow>
                ))}
              </ul>
            )
          }
        </QueryView>
      </Section>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        {selected && (
          <DialogContent title={`Dispatch ${selected.reference}?`} description="This is simulated and cannot be undone. No courier is booked.">
            <div className="space-y-5">
              <Facts
                items={[
                  ['Client', selected.clientName],
                  ['Deliver to', [selected.delivery.line1, selected.delivery.line2, selected.delivery.city, selected.delivery.postcode].filter(Boolean).join(', ')],
                  ['Delivery instructions', selected.deliveryInstructions || 'None'],
                ]}
              />
              <div className="flex justify-end gap-3">
                <DialogClose asChild>
                  <Button variant="secondary">Cancel</Button>
                </DialogClose>
                <Button disabled={dispatch.isPending} onClick={() => dispatch.mutate(selected.id)}>
                  Confirm dispatch
                </Button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
