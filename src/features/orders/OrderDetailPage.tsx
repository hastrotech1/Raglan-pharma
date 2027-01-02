import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { seesWarehouseViewOnly } from '@/src/app/config/permissions';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Facts, Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { OrderProgress } from '@/src/components/shared/StatusBadge';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button, ButtonLink } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { CancelOrderDialog } from '@/src/features/orders/components/CancelOrderDialog';
import { OrderPath } from '@/src/features/orders/components/OrderPath';
import { OrderTimeline } from '@/src/features/orders/components/OrderTimeline';
import { WarehouseRecords } from '@/src/features/orders/components/WarehouseRecords';
import { useAction } from '@/src/hooks/useAction';
import { formatDateTime, formatMoney } from '@/src/lib/utils';
import { orderService } from '@/src/services';
import type { OrderAllowedAction, OrderDetailBundle } from '@/src/types/domain';

/** Where each remaining action is done. `edit` covers submitting too, because the form reviews first. */
const ACTIONS: Partial<Record<OrderAllowedAction, { label: string; to: (orderId: string) => string }>> = {
  edit: { label: 'Edit or submit', to: (id) => `/orders/${id}/edit` },
  'account-review': { label: 'Review order', to: (id) => `/sales-admin?order=${id}` },
  'credit-decision': { label: 'Open application', to: (id) => `/credit?order=${id}` },
  'issue-rejection-notice': { label: 'Record notice', to: () => '/sales-admin?tab=notices' },
  'complete-client-file': { label: 'Complete client file', to: (id) => `/client-files?order=${id}` },
  pick: { label: 'Pick order', to: (id) => `/warehouse/pick?order=${id}` },
  're-pick': { label: 'Re-pick order', to: (id) => `/warehouse/pick?order=${id}` },
  check: { label: 'Check order', to: (id) => `/warehouse/check?order=${id}` },
  dispatch: { label: 'Dispatch order', to: () => '/warehouse/dispatch' },
  'release-back-order': { label: 'Release back order', to: () => '/sales-admin?tab=back-orders' },
  'generate-invoice': { label: 'Produce invoice', to: () => '/invoices' },
};

function OrderDetail({ bundle }: { bundle: OrderDetailBundle }) {
  const navigate = useNavigate();
  const { activeUser, hasPermission } = useSession();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const { order, client, creditAssessment, rejectionNotice, accountReview, pickList, picks, checks, dispatch, invoice, invoiceAttempts } = bundle;
  const warehouseView = seesWarehouseViewOnly(activeUser);
  const failedInvoice = order.hasOpenInvoiceException ? invoiceAttempts.filter((a) => a.outcome === 'FAILURE').at(-1) : undefined;
  const subtotal = order.lines.reduce((sum, l) => sum + Number(l.unitPriceSnapshot ?? 0) * l.quantity, 0);

  const remove = useAction({
    run: () => orderService.deleteDraft(activeUser.id, order.id),
    success: () => ({ title: 'Draft deleted' }),
    onSuccess: () => navigate('/orders', { replace: true }),
  });

  const references: Array<[string, ReactNode]> = [
    ['Salesman', order.salesmanName],
    ['Submitted', formatDateTime(order.submittedAt)],
    ...(order.source === 'MANUAL_FALLBACK' ? ([['Entered from paper', order.paperFormNumber || 'No form number']] as Array<[string, string]>) : []),
    ...(order.backOrderOfId
      ? ([
          [
            'Back order of',
            <Link key="original" to={`/orders/${order.backOrderOfId}`} className="text-brand underline underline-offset-2">
              Original order
            </Link>,
          ],
        ] as Array<[string, ReactNode]>)
      : []),
    ...(pickList ? ([['Pick list', pickList.reference]] as Array<[string, string]>) : []),
    ...(dispatch ? ([['Dispatch', dispatch.dispatchReference]] as Array<[string, string]>) : []),
    ...(invoice
      ? ([
          [
            'Invoice',
            hasPermission('invoice:read') ? (
              <Link key="invoice" to={`/invoices?tab=all&invoice=${invoice.id}`} className="text-brand underline underline-offset-2">
                {invoice.invoiceNumber}
              </Link>
            ) : (
              invoice.invoiceNumber
            ),
          ],
        ] as Array<[string, ReactNode]>)
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Orders', to: '/orders' }, { label: order.reference ?? 'Draft' }]}
        title={`${order.reference ?? 'Draft order'}, ${order.clientName}`}
        actions={
          <>
            {order.allowedActions.includes('delete') && (
              <Button variant="outlineDanger" size="lg" onClick={() => setConfirmDelete(true)}>
                Delete draft
              </Button>
            )}
            {order.allowedActions.includes('cancel') && (
              <Button variant="outlineDanger" size="lg" onClick={() => setCancelling(true)}>
                Cancel order
              </Button>
            )}
            {order.allowedActions.includes('amend') && (
              <ButtonLink variant="secondary" size="lg" to={`/orders/${order.id}/change`}>
                Change order
              </ButtonLink>
            )}
            {order.allowedActions.map((action) => {
              const target = ACTIONS[action];
              return (
                target && (
                  <ButtonLink key={action} size="lg" to={target.to(order.id)}>
                    {target.label}
                  </ButtonLink>
                )
              );
            })}
          </>
        }
      />

      <Section title="Progress" action={<OrderProgress order={order} />}>
        <OrderPath order={order} />
      </Section>

      {order.cancelled && (
        <Notice title="Cancelled">
          <p>{order.cancelled.reason}</p>
          <p className="text-xs">
            {order.cancelled.byName}, {formatDateTime(order.cancelled.at)}
          </p>
        </Notice>
      )}
      {order.holdState === 'AWAITING_STOCK' && (
        <Notice tone="warning" title="Waiting for stock">
          <p>{order.holdReason} It is released when enough stock is recorded.</p>
          <DecisionNote id="OD-12" className="mt-1" />
        </Notice>
      )}
      {(order.holdState === 'HELD' || order.holdState === 'AWAITING_ACCOUNT_REVIEW') && (
        <Notice tone="warning" title={order.holdState === 'HELD' ? 'On hold' : 'Waiting for Sales Administration'}>
          <p>{order.holdReason}</p>
          <DecisionNote id="OD-10" className="mt-1">How a held order leaves hold is undecided.</DecisionNote>
        </Notice>
      )}
      {creditAssessment?.decision === 'REJECTED' && (
        <Notice tone="danger" title="Rejected">
          <p>{creditAssessment.reasonText}</p>
          <p className="text-xs">
            {creditAssessment.decidedByName}, {formatDateTime(creditAssessment.decidedAt)}
          </p>
        </Notice>
      )}
      {failedInvoice && (
        <Notice tone="danger" title="Invoice not produced">
          {failedInvoice.errorDetail}
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Section title="Products" flush>
            <DataTable
              caption="Products on this order"
              rows={order.lines}
              rowKey={(l) => l.id}
              columns={[
                {
                  header: 'Product',
                  rowHeader: true,
                  cell: (l) => (
                    <>
                      <span className="block">{l.productNameSnapshot}</span>
                      <span className="block font-mono text-xs font-normal text-slate-600">{l.productCodeSnapshot}</span>
                    </>
                  ),
                },
                { header: 'Quantity', align: 'right', cell: (l) => l.quantity },
                ...(warehouseView
                  ? []
                  : [
                      { header: 'Unit price', align: 'right' as const, hideBelow: 'sm' as const, cell: (l: (typeof order.lines)[number]) => formatMoney(l.unitPriceSnapshot) },
                      { header: 'Net', align: 'right' as const, cell: (l: (typeof order.lines)[number]) => formatMoney(Number(l.unitPriceSnapshot ?? 0) * l.quantity) },
                    ]),
              ]}
            />
            {!warehouseView && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
                <DecisionNote id="OD-09">Prices are not final. Tax is not included.</DecisionNote>
                <p className="text-sm">
                  Subtotal <strong className="ml-1 tabular-nums">{formatMoney(subtotal)}</strong>
                </p>
              </div>
            )}
          </Section>
          {picks.length > 0 && (
            <Section title="Picking and checks" flush>
              <WarehouseRecords picks={picks} checks={checks} />
            </Section>
          )}
          <Section title="Timeline" description="Who did what, and when. Newest first.">
            <OrderTimeline bundle={bundle} />
          </Section>
        </div>

        <div className="min-w-0 space-y-6">
          <Section title="Summary">
            <Facts items={references} />
          </Section>
          <Section title="Client and delivery">
            <Facts
              items={[
                [
                  'Client',
                  client && !warehouseView ? (
                    <Link key="client" to={`/clients/${client.id}`} className="text-brand underline underline-offset-2">
                      {client.name}
                    </Link>
                  ) : (
                    order.clientName
                  ),
                ],
                ['Account', client?.accountNumber ?? 'None yet'],
                ['Deliver to', [order.delivery.line1, order.delivery.line2, order.delivery.city, order.delivery.postcode].filter(Boolean).join(', ') || 'Not entered'],
                ['Delivery instructions', order.deliveryInstructions || 'None'],
                ['Notes', order.notes || 'None'],
              ]}
            />
          </Section>
          {accountReview && (
            <Section title="Account review">
              <p className="text-sm">{accountReview.flagReason}</p>
              <DecisionNote id="OD-04" className="mt-2" />
            </Section>
          )}
          {rejectionNotice && (
            <Section title="Rejection notice">
              <p className="text-sm whitespace-pre-line">{rejectionNotice.standardText}</p>
              <p className="mt-2 text-xs text-slate-600">
                Recorded by {rejectionNotice.issuedByName}, {formatDateTime(rejectionNotice.issuedAt)}
              </p>
            </Section>
          )}
        </div>
      </div>

      <Dialog open={cancelling} onOpenChange={setCancelling}>
        {cancelling && <CancelOrderDialog order={order} onClose={() => setCancelling(false)} />}
      </Dialog>
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent title="Delete this draft?" description={`The draft for ${order.clientName} will be removed.`}>
          <div className="flex justify-end gap-3">
            <DialogClose asChild>
              <Button variant="secondary">Keep draft</Button>
            </DialogClose>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(undefined)}>
              Delete draft
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function OrderDetailPage() {
  const { orderId = '' } = useParams();
  const { activeUser } = useSession();
  const bundle = useQuery({
    queryKey: ['order', activeUser.id, orderId],
    queryFn: () => orderService.getOrderById(activeUser.id, orderId),
  });
  return (
    <QueryView query={bundle} skeletonClassName="h-96">
      {(data) =>
        data ? (
          <OrderDetail bundle={data} />
        ) : (
          <>
            <PageHeader breadcrumbs={[{ label: 'Orders', to: '/orders' }, { label: 'Not available' }]} title="Order not available" />
            <EmptyState
              title="This role cannot see this order"
              description="It may not exist, or it may not have reached this role yet. The warehouse, for example, sees an order only after release."
              action={<ButtonLink to="/orders">All orders</ButtonLink>}
            />
          </>
        )
      }
    </QueryView>
  );
}
