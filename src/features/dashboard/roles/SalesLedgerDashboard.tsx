import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { EmptyLine, OrderTitle, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { ButtonLink } from '@/src/components/ui/Button';
import { formatDateTime, formatMoney } from '@/src/lib/utils';
import { clientFileService, invoiceService } from '@/src/services';

export default function SalesLedgerDashboard() {
  const { activeUser } = useSession();
  const files = useQuery({ queryKey: ['pending-files', activeUser.id], queryFn: () => clientFileService.getPendingClientFiles(activeUser.id) });
  const waiting = useQuery({ queryKey: ['awaiting-invoice', activeUser.id], queryFn: () => invoiceService.getDispatchAwaitingInvoice(activeUser.id) });
  const invoices = useQuery({ queryKey: ['invoices', activeUser.id], queryFn: () => invoiceService.getInvoices(activeUser.id) });
  const problems = waiting.data?.filter((w) => w.order.hasOpenInvoiceException).length;

  return (
    <div className="space-y-6">
      <StatStrip
        label="Sales Ledger numbers"
        stats={[
          { label: 'Client files to complete', value: files.data?.length ?? '…', hint: 'Each one holds back an order', to: '/client-files', attention: Boolean(files.data?.length) },
          { label: 'Ready to invoice', value: waiting.data?.length ?? '…', to: '/invoices' },
          { label: 'Invoice problems', value: problems ?? '…', to: '/invoices', attention: Boolean(problems) },
          { label: 'Mock invoices', value: invoices.data?.length ?? '…', to: '/invoices?tab=all' },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Client files to complete" flush action={<ButtonLink to="/client-files" variant="ghost" size="sm">All files</ButtonLink>}>
          <QueryView query={files}>
            {(items) =>
              items.length === 0 ? (
                <EmptyLine>No client files are waiting.</EmptyLine>
              ) : (
                <WorkList>
                  {items.map(({ order, client, creditAssessment }) => (
                    <WorkItem
                      key={order.id}
                      to={`/client-files?order=${order.id}`}
                      title={client.name}
                      detail={`${order.reference}, approved ${formatDateTime(creditAssessment.decidedAt)}`}
                    />
                  ))}
                </WorkList>
              )
            }
          </QueryView>
        </Section>
        <Section title="Ready to invoice" flush action={<ButtonLink to="/invoices" variant="ghost" size="sm">Invoices</ButtonLink>}>
          <QueryView query={waiting}>
            {(items) =>
              items.length === 0 ? (
                <EmptyLine>No dispatched orders are waiting.</EmptyLine>
              ) : (
                <WorkList>
                  {items.map(({ order, dispatch }) => (
                    <WorkItem
                      key={order.id}
                      to="/invoices"
                      title={<OrderTitle order={order} />}
                      detail={`Dispatched ${formatDateTime(dispatch.dispatchedAt)}`}
                      aside={order.hasOpenInvoiceException && <span className="text-xs font-semibold text-danger">Problem</span>}
                    />
                  ))}
                </WorkList>
              )
            }
          </QueryView>
        </Section>
      </div>
      <Section title="Latest mock invoices" description="Placeholder prices. No tax is included (OD-09)." flush>
        <QueryView query={invoices}>
          {(items) => (
            <WorkList>
              {items.slice(0, 5).map((invoice) => (
                <WorkItem
                  key={invoice.id}
                  to={`/invoices?tab=all&invoice=${invoice.id}`}
                  title={invoice.billTo.clientName}
                  detail={`${invoice.invoiceNumber}, ${formatDateTime(invoice.generatedAt)}`}
                  aside={<span className="text-sm font-semibold tabular-nums">{formatMoney(invoice.subtotal, invoice.currency)}</span>}
                />
              ))}
            </WorkList>
          )}
        </QueryView>
      </Section>
    </div>
  );
}
