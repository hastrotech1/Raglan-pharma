import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { FormField } from '@/src/components/forms/FormField';
import { ReasonedDecisionForm } from '@/src/components/forms/ReasonedDecisionForm';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Facts, Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { QueueRow } from '@/src/components/shared/QueueRow';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Textarea } from '@/src/components/ui/FormControls';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/src/components/ui/Tabs';
import { useAction } from '@/src/hooks/useAction';
import { useSelectedOrder } from '@/src/hooks/useSelectedOrder';
import { useTab } from '@/src/hooks/useTab';
import { formatDateTime, plural } from '@/src/lib/utils';
import { salesAdminService } from '@/src/services';
import type { AccountReviewDecisionInput } from '@/src/services/contracts';
import type { OrderSummaryView } from '@/src/types/domain';

function ReviewQueue() {
  const { activeUser } = useSession();
  const [selectedId, select] = useSelectedOrder();
  const reviews = useQuery({ queryKey: ['account-reviews', activeUser.id], queryFn: () => salesAdminService.getAccountReviews(activeUser.id) });
  const selected = reviews.data?.find((r) => r.order.id === selectedId);
  const decide = useAction({
    run: ({ orderId, ...input }: AccountReviewDecisionInput & { orderId: string }) => salesAdminService.decideAccountReview(activeUser.id, orderId, input),
    success: (order, input) => ({
      title: input.decision === 'RELEASE' ? `${order.reference} released` : `${order.reference} kept on hold`,
      description: input.decision === 'RELEASE' ? 'The warehouse can see it now.' : 'The salesman has a notification.',
    }),
    onSuccess: () => select(null),
  });

  return (
    <Section title="Flagged and held orders" description="Orders from existing clients whose account carries a flag." flush>
      <QueryView query={reviews}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No orders to review" description="An order for a flagged client, such as Thistlewold, appears here." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map(({ order, review, isStale }) => (
                <QueueRow key={review.id} order={order} action={order.allowedActions.includes('account-review') && <Button onClick={() => select(order.id)}>Review</Button>}>
                  <p>
                    <strong className="text-warning">{review.status === 'HELD' ? 'On hold.' : 'Waiting for review.'}</strong> {order.holdReason}
                  </p>
                  <p className="text-xs">
                    From {order.salesmanName}, submitted {formatDateTime(order.submittedAt)}
                    {isStale && <strong className="text-danger">. Held for over 24 hours</strong>}
                  </p>
                </QueueRow>
              ))}
            </ul>
          )
        }
      </QueryView>
      <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
        <DecisionNote id="OD-04" />
        <DecisionNote id="OD-10" />
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
        {selected && (
          <DialogContent title={`Review ${selected.order.reference}`} description={selected.order.clientName}>
            <div className="space-y-5">
              <Facts
                columns={2}
                items={[
                  ['Flag', selected.review.flagReason],
                  ['Salesman', selected.order.salesmanName],
                  ['Order', `${plural(selected.order.lines.length, 'product')}, ${plural(selected.order.lines.reduce((sum, l) => sum + l.quantity, 0), 'unit')}`],
                  ['Account', selected.order.clientAccountNumber ?? 'None'],
                ]}
              />
              {selected.review.decisions.length > 0 && (
                <div className="text-sm">
                  <h3 className="font-bold">Earlier decisions</h3>
                  <ul className="mt-1 space-y-1 text-slate-600">
                    {selected.review.decisions.map((d) => (
                      <li key={d.id}>
                        {d.decidedByName}, {formatDateTime(d.decidedAt)}: {d.reasonText}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ReasonedDecisionForm
                category="ACCOUNT_REVIEW"
                busy={decide.isPending}
                onSubmit={(input) => decide.mutate({ orderId: selected.order.id, ...input })}
                options={[
                  { value: 'RELEASE', label: 'Release the order', effect: 'It moves to Released and enters the picking queue.', submitLabel: 'Release order', tone: 'primary' },
                  { value: 'HOLD', label: 'Keep it on hold', effect: 'It stays at Submitted. The salesman is told why.', submitLabel: 'Keep on hold', tone: 'primary' },
                ]}
              />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </Section>
  );
}

function RejectionNotices() {
  const { activeUser } = useSession();
  const [selected, setSelected] = useState<OrderSummaryView | null>(null);
  const [note, setNote] = useState('');
  const rejections = useQuery({ queryKey: ['pending-rejections', activeUser.id], queryFn: () => salesAdminService.getPendingRejections(activeUser.id) });
  const record = useAction({
    run: (orderId: string) => salesAdminService.issueRejectionNotice(activeUser.id, orderId, note),
    success: (order) => ({ title: `Notice recorded for ${order.reference}`, description: 'Nothing was sent to the client.' }),
    onSuccess: () => {
      setSelected(null);
      setNote('');
    },
  });

  return (
    <Section title="Rejection notices to record" flush>
      <QueryView query={rejections}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No notices to record" description="A credit rejection creates one." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map(({ order, assessment }) => (
                <QueueRow key={order.id} order={order} action={<Button onClick={() => setSelected(order)}>Record notice</Button>}>
                  <p>{assessment.reasonText}</p>
                  <p className="text-xs">
                    Rejected by {assessment.decidedByName}, {formatDateTime(assessment.decidedAt)}
                  </p>
                </QueueRow>
              ))}
            </ul>
          )
        }
      </QueryView>
      <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
        <DecisionNote id="OD-03" />
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        {selected && (
          <DialogContent title={`Record notice for ${selected.reference}`} description="This closes the internal task. Nothing is sent to the client.">
            <div className="space-y-5">
              <blockquote className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-sm">
                Order {selected.reference} for {selected.clientName} will not proceed. The final wording is subject to Raglan approval.
              </blockquote>
              <FormField label="Internal note">{(control) => <Textarea {...control} value={note} onChange={(e) => setNote(e.target.value)} />}</FormField>
              <div className="flex justify-end gap-3">
                <DialogClose asChild>
                  <Button variant="secondary">Cancel</Button>
                </DialogClose>
                <Button disabled={record.isPending} onClick={() => record.mutate(selected.id)}>
                  Record notice
                </Button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </Section>
  );
}

function BackOrders() {
  const { activeUser } = useSession();
  const backOrders = useQuery({ queryKey: ['back-orders', activeUser.id], queryFn: () => salesAdminService.getBackOrders(activeUser.id) });
  const release = useAction({
    run: (orderId: string) => salesAdminService.releaseBackOrder(activeUser.id, orderId),
    success: (order) => ({ title: `${order.reference} released`, description: 'The warehouse can see it now.' }),
    failureTitle: 'Back order not released',
  });
  return (
    <Section title="Waiting for stock" description="Released automatically, oldest first, when enough stock is recorded." flush>
      <QueryView query={backOrders}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No back orders" description="One appears when the warehouse sends part of an order." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map(({ order, originalReference, inStock }) => (
                <QueueRow
                  key={order.id}
                  order={order}
                  action={
                    order.allowedActions.includes('release-back-order') && (
                      <Button variant={inStock ? 'primary' : 'secondary'} disabled={release.isPending} onClick={() => release.mutate(order.id)}>
                        Release now
                      </Button>
                    )
                  }
                >
                  <p>{order.lines.map((l) => `${l.quantity} x ${l.productNameSnapshot}`).join(', ')}</p>
                  <p className="text-xs">
                    Short on {originalReference ?? 'an earlier order'}. {inStock ? 'Enough stock is free.' : 'Not enough stock is free yet.'}
                  </p>
                </QueueRow>
              ))}
            </ul>
          )
        }
      </QueryView>
      <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
        <DecisionNote id="OD-12" />
      </div>
    </Section>
  );
}

export default function SalesAdminPage() {
  const tab = useTab(['review', 'notices', 'back-orders']);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Review queue' }]} title="Review queue" description="Flagged orders, rejection notices and back orders." />
      <Tabs {...tab}>
        <TabsList aria-label="Sales Administration work">
          <TabsTrigger value="review">Orders to review</TabsTrigger>
          <TabsTrigger value="notices">Rejection notices</TabsTrigger>
          <TabsTrigger value="back-orders">Back orders</TabsTrigger>
        </TabsList>
        <TabsPanel value="review">
          <ReviewQueue />
        </TabsPanel>
        <TabsPanel value="notices">
          <RejectionNotices />
        </TabsPanel>
        <TabsPanel value="back-orders">
          <BackOrders />
        </TabsPanel>
      </Tabs>
    </>
  );
}
