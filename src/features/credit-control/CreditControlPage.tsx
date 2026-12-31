import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { ReasonedDecisionForm } from '@/src/components/forms/ReasonedDecisionForm';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Facts, Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { OrderLink } from '@/src/components/shared/OrderLink';
import { QueueRow } from '@/src/components/shared/QueueRow';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogContent } from '@/src/components/ui/Dialog';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/src/components/ui/Tabs';
import { useAction } from '@/src/hooks/useAction';
import { useSelectedOrder } from '@/src/hooks/useSelectedOrder';
import { useTab } from '@/src/hooks/useTab';
import { formatDateTime, formatMoney, plural } from '@/src/lib/utils';
import { clientService, creditService } from '@/src/services';
import type { CreditDecisionInput } from '@/src/services/contracts';
import type { OrderSummaryView } from '@/src/types/domain';

function Application({ order, onDone }: { order: OrderSummaryView; onDone: () => void }) {
  const { activeUser } = useSession();
  const client = useQuery({
    queryKey: ['client', activeUser.id, order.clientId],
    queryFn: () => (order.clientId ? clientService.getClientById(activeUser.id, order.clientId) : null),
  });
  const decide = useAction({
    run: (input: CreditDecisionInput) => creditService.submitCreditDecision(activeUser.id, order.id, input),
    success: (updated, { decision }) =>
      decision === 'APPROVED'
        ? { title: `${updated.reference} approved (simulated)`, description: 'Sales Ledger now has a client file to complete.' }
        : { title: `${updated.reference} rejected (simulated)`, description: 'The salesman and Sales Administration are notified in the app.' },
    onSuccess: onDone,
  });

  return (
    <div className="space-y-5">
      <Notice>This is a simulated decision by a person. Nothing is scored, and no credit criteria are shown because Raglan has not supplied any.</Notice>
      <QueryView query={client} skeletonClassName="h-40">
        {(applicant) => (
          <Facts
            columns={2}
            items={[
              ['Applicant', order.clientName],
              ['Contact', applicant?.contactName],
              ['Phone', applicant?.phone],
              ['Email', applicant?.email],
              ['Identifying reference', applicant?.externalIdentifier ?? 'None given'],
              ['Salesman', order.salesmanName],
              ['Deliver to', [order.delivery.line1, order.delivery.city, order.delivery.postcode].filter(Boolean).join(', ')],
              ['Submitted', formatDateTime(order.submittedAt)],
            ]}
          />
        )}
      </QueryView>
      <DataTable
        caption="First order"
        dense
        rows={order.lines}
        rowKey={(l) => l.id}
        columns={[
          { header: 'First order', rowHeader: true, cell: (l) => l.productNameSnapshot },
          { header: 'Quantity', align: 'right', cell: (l) => l.quantity },
          { header: 'Net (placeholder)', align: 'right', cell: (l) => formatMoney(Number(l.unitPriceSnapshot ?? 0) * l.quantity) },
        ]}
      />
      <ReasonedDecisionForm
        busy={decide.isPending}
        onSubmit={(input) => decide.mutate(input)}
        note={<DecisionNote id="OD-13" />}
        options={[
          { value: 'APPROVED', label: 'Approve', effect: 'The order waits until Sales Ledger completes the client file.', reasonCodes: ['CR-01'], submitLabel: 'Record approval', tone: 'primary' },
          { value: 'REJECTED', label: 'Reject', effect: 'The order stops at Rejected. This cannot be undone.', reasonCodes: ['CR-02', 'CR-03'], submitLabel: 'Record rejection', tone: 'destructive' },
        ]}
      />
    </div>
  );
}

function Queue() {
  const { activeUser } = useSession();
  const [selectedId, select] = useSelectedOrder();
  const queue = useQuery({ queryKey: ['credit-queue', activeUser.id], queryFn: () => creditService.getCreditQueue(activeUser.id) });
  const selected = queue.data?.find((o) => o.id === selectedId);
  return (
    <Section title="Applications waiting" description="Oldest first" flush>
      <QueryView query={queue}>
        {(orders) =>
          orders.length === 0 ? (
            <EmptyState title="No applications waiting" description="A new-client order submitted by a salesman appears here." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {orders.map((order) => (
                <QueueRow key={order.id} order={order} action={<Button onClick={() => select(order.id)}>Open application</Button>}>
                  <p>
                    First order: {plural(order.lines.length, 'product')}, delivery to {order.delivery.city || order.delivery.postcode}
                  </p>
                  <p className="text-xs">
                    From {order.salesmanName}, submitted {formatDateTime(order.submittedAt)}
                  </p>
                </QueueRow>
              ))}
            </ul>
          )
        }
      </QueryView>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
        {selected && (
          <DialogContent mode="drawer" title={`Application ${selected.reference}`} description={selected.clientName}>
            <Application order={selected} onDone={() => select(null)} />
          </DialogContent>
        )}
      </Dialog>
    </Section>
  );
}

function History() {
  const { activeUser } = useSession();
  const history = useQuery({ queryKey: ['credit-history', activeUser.id], queryFn: () => creditService.getCreditHistory(activeUser.id) });
  return (
    <Section title="Decision history" description="Simulated decisions, newest first" flush>
      <QueryView query={history}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No decisions yet" />
          ) : (
            <DataTable
              caption="Credit decision history"
              rows={items}
              rowKey={(i) => i.assessment.id}
              columns={[
                { header: 'Order', cell: (i) => <OrderLink order={i.order} /> },
                { header: 'Applicant', rowHeader: true, cell: (i) => i.order.clientName },
                {
                  header: 'Decision',
                  cell: (i) =>
                    i.assessment.decision === 'APPROVED' ? <strong className="text-brand">Approved</strong> : <strong className="text-danger">Rejected</strong>,
                },
                { header: 'Explanation', cell: (i) => i.assessment.reasonText },
                {
                  header: 'Decided',
                  cell: (i) => (
                    <>
                      <span className="block">{i.assessment.decidedByName}</span>
                      <span className="block text-xs whitespace-nowrap text-slate-600">{formatDateTime(i.assessment.decidedAt)}</span>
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

export default function CreditControlPage() {
  const tab = useTab(['waiting', 'history']);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Credit applications' }]} title="Credit applications" description="First orders from new clients." />
      <Tabs {...tab}>
        <TabsList aria-label="Credit applications">
          <TabsTrigger value="waiting">Waiting</TabsTrigger>
          <TabsTrigger value="history">Decision history</TabsTrigger>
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
