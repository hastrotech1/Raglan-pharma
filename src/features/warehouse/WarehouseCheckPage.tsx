import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { OrderLink } from '@/src/components/shared/OrderLink';
import { QueueRow } from '@/src/components/shared/QueueRow';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogContent } from '@/src/components/ui/Dialog';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/src/components/ui/Tabs';
import { CheckForm } from '@/src/features/warehouse/components/CheckForm';
import { useSelectedOrder } from '@/src/hooks/useSelectedOrder';
import { useTab } from '@/src/hooks/useTab';
import { formatDateTime, plural } from '@/src/lib/utils';
import { warehouseService } from '@/src/services';

function Queue() {
  const { activeUser } = useSession();
  const [selectedId, select] = useSelectedOrder();
  const queue = useQuery({ queryKey: ['check-queue', activeUser.id], queryFn: () => warehouseService.getCheckQueue(activeUser.id) });
  const selected = queue.data?.find((i) => i.order.id === selectedId);
  return (
    <Section title="Orders waiting for a check" description="Oldest pick first" flush>
      <QueryView query={queue}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No checks waiting" description="An order appears here once it is picked." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map(({ order, latestPick, previousChecks }) => {
                const lastFailure = previousChecks.filter((c) => c.result === 'FAIL').at(-1);
                const short = latestPick.lines.filter((l) => l.quantityPicked !== l.orderedQty).length;
                return (
                  <QueueRow
                    key={order.id}
                    order={order}
                    action={
                      order.allowedActions.includes('check') && (
                        <Button size="lg" className="w-full sm:w-auto" onClick={() => select(order.id)}>
                          Check
                        </Button>
                      )
                    }
                  >
                    <p>
                      {plural(order.lines.length, 'product')}, attempt {latestPick.attempt}
                      {short > 0 && <strong className="text-danger">, {plural(short, 'product')} short</strong>}
                    </p>
                    {lastFailure && <p>Last failure: {lastFailure.reasonText}</p>}
                    <p className="text-xs">
                      Picked by {latestPick.pickedByName}, {formatDateTime(latestPick.pickedAt)}
                    </p>
                  </QueueRow>
                );
              })}
            </ul>
          )
        }
      </QueryView>
      <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
        <DecisionNote id="OD-18" />
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
        {selected && (
          <DialogContent mode="drawer" title={`Check ${selected.order.reference}`} description={`${selected.order.clientName}, attempt ${selected.latestPick.attempt}`}>
            <CheckForm order={selected.order} pick={selected.latestPick} onDone={() => select(null)} />
          </DialogContent>
        )}
      </Dialog>
    </Section>
  );
}

function History() {
  const { activeUser } = useSession();
  const history = useQuery({ queryKey: ['check-history', activeUser.id], queryFn: () => warehouseService.getCheckHistory(activeUser.id) });
  return (
    <Section title="Check history" description="Newest first" flush>
      <QueryView query={history}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No checks yet" />
          ) : (
            <DataTable
              caption="Check history"
              rows={items}
              rowKey={(i) => i.check.id}
              columns={[
                { header: 'Order', cell: (i) => <OrderLink order={i.order} /> },
                { header: 'Client', rowHeader: true, hideBelow: 'sm', cell: (i) => i.order.clientName },
                {
                  header: 'Result',
                  cell: (i) => (i.check.result === 'PASS' ? <strong className="text-brand">Passed</strong> : <strong className="text-danger">Failed</strong>),
                },
                { header: 'Reason', cell: (i) => i.check.reasonText ?? 'None' },
                {
                  header: 'Checked',
                  cell: (i) => (
                    <>
                      <span className="block">{i.check.checkedByName}</span>
                      <span className="block text-xs whitespace-nowrap text-slate-600">{formatDateTime(i.check.checkedAt)}</span>
                    </>
                  ),
                },
              ]}
            />
          )
        }
      </QueryView>
    </Section>
  );
}

export default function WarehouseCheckPage() {
  const tab = useTab(['waiting', 'history']);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Supervisor checks' }]} title="Supervisor checks" description="An order can be dispatched only after it passes here." />
      <Tabs {...tab}>
        <TabsList aria-label="Supervisor checks">
          <TabsTrigger value="waiting">Waiting</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsPanel value="waiting">
          <Queue />
        </TabsPanel>
        <TabsPanel value="history">
          <History />
        </TabsPanel>
      </Tabs>
    </>
  );
}
