import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { QueueRow } from '@/src/components/shared/QueueRow';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/src/components/ui/Tabs';
import { InvoiceDocument } from '@/src/features/invoices/components/InvoiceDocument';
import { useAction } from '@/src/hooks/useAction';
import { useTab } from '@/src/hooks/useTab';
import { formatDateTime, formatMoney } from '@/src/lib/utils';
import { invoiceService } from '@/src/services';

function Awaiting({ onProduced }: { onProduced: (invoiceId: string) => void }) {
  const { activeUser, hasPermission } = useSession();
  const awaiting = useQuery({ queryKey: ['awaiting-invoice', activeUser.id], queryFn: () => invoiceService.getDispatchAwaitingInvoice(activeUser.id) });
  const produce = useAction({
    run: ({ orderId, fail }: { orderId: string; fail: boolean }) => invoiceService.generateInvoice(activeUser.id, orderId, fail),
    success: (invoice) => ({ title: `Mock invoice ${invoice.invoiceNumber} produced`, description: 'Nothing was sent.' }),
    failureTitle: 'Invoice not produced',
    onSuccess: (invoice) => onProduced(invoice.id),
  });

  return (
    <Section title="Dispatched, not yet invoiced" description="The real system would invoice at dispatch. Here you do it by hand, so you can see the step." flush>
      <QueryView query={awaiting}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No orders waiting for an invoice" description="Dispatched orders appear here." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map(({ order, dispatch, attempts }) => {
                const lastAttempt = attempts.at(-1);
                const failed = lastAttempt?.outcome === 'FAILURE';
                return (
                  <QueueRow
                    key={order.id}
                    order={order}
                    action={
                      hasPermission('invoice:generate') && (
                        <div className="flex flex-wrap gap-2">
                          {!failed && (
                            <Button variant="secondary" disabled={produce.isPending} onClick={() => produce.mutate({ orderId: order.id, fail: true })}>
                              Simulate a failure
                            </Button>
                          )}
                          <Button disabled={produce.isPending} onClick={() => produce.mutate({ orderId: order.id, fail: false })}>
                            {failed ? 'Try again' : 'Produce invoice'}
                          </Button>
                        </div>
                      )
                    }
                  >
                    <p className="text-xs">
                      {dispatch.dispatchReference}, dispatched by {dispatch.dispatchedByName}, {formatDateTime(dispatch.dispatchedAt)}
                    </p>
                    {failed && (
                      <p className="text-danger">
                        <strong>Attempt {lastAttempt.attemptNo} failed.</strong> {lastAttempt.errorDetail}
                      </p>
                    )}
                  </QueueRow>
                );
              })}
            </ul>
          )
        }
      </QueryView>
    </Section>
  );
}

export default function InvoicesPage() {
  const { activeUser, preferences } = useSession();
  const tab = useTab(['waiting', 'all']);
  const [params, setParams] = useSearchParams();
  const invoices = useQuery({ queryKey: ['invoices', activeUser.id], queryFn: () => invoiceService.getInvoices(activeUser.id) });
  const open = invoices.data?.find((i) => i.id === params.get('invoice'));
  const show = (id: string | null) => setParams(id ? { tab: 'all', invoice: id } : { tab: 'all' });

  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Invoices' }]} title="Invoices" description="Mock documents with placeholder prices." />
      <Tabs {...tab}>
        <TabsList aria-label="Invoices">
          <TabsTrigger value="waiting">Waiting</TabsTrigger>
          <TabsTrigger value="all">All invoices</TabsTrigger>
        </TabsList>
        <TabsPanel value="waiting">
          <Awaiting onProduced={show} />
        </TabsPanel>
        <TabsPanel value="all">
          <Section title="Mock invoices" flush>
            <QueryView query={invoices}>
              {(rows) =>
                rows.length === 0 ? (
                  <EmptyState title="No invoices yet" />
                ) : (
                  <DataTable
                    caption="Mock invoices"
                    dense={preferences.tableDensity === 'compact'}
                    rows={rows}
                    rowKey={(i) => i.id}
                    columns={[
                      {
                        header: 'Invoice',
                        cell: (i) => (
                          <button
                            type="button"
                            onClick={() => show(i.id)}
                            className="min-h-6 cursor-pointer font-mono text-xs font-semibold whitespace-nowrap text-brand underline underline-offset-2"
                          >
                            {i.invoiceNumber}
                          </button>
                        ),
                      },
                      { header: 'Client', rowHeader: true, cell: (i) => i.billTo.clientName },
                      { header: 'Order', hideBelow: 'sm', cell: (i) => <span className="font-mono text-xs">{i.orderReference}</span> },
                      { header: 'Subtotal', align: 'right', cell: (i) => formatMoney(i.subtotal, i.currency) },
                      { header: 'Produced', hideBelow: 'md', cell: (i) => formatDateTime(i.generatedAt) },
                    ]}
                  />
                )
              }
            </QueryView>
          </Section>
        </TabsPanel>
      </Tabs>
      <div className="mt-4">
        <DecisionNote id="OD-09" />
        <DecisionNote id="OD-07" />
      </div>
      <Dialog open={Boolean(open)} onOpenChange={(next) => !next && show(null)}>
        {open && (
          <DialogContent className="max-w-2xl" title={`Mock invoice ${open.invoiceNumber}`} description="Raglan OMS prototype">
            <InvoiceDocument invoice={open} />
            <div className="no-print mt-6 flex justify-end gap-3">
              <DialogClose asChild>
                <Button variant="secondary">Close</Button>
              </DialogClose>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
