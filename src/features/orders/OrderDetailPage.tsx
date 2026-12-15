import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Trash2,
  Send,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { adminService, orderService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge, formatStatusDetailLabel } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime, formatMoney } from '@/src/lib/utils';
import { ORDER_STATUSES } from '@/src/types/domain';

export default function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeUser, hasPermission } = useSession();
  const { pushToast } = useToast();
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const bundleQ = useQuery({
    queryKey: ['order', activeUser.id, orderId],
    queryFn: () => orderService.getOrderById(activeUser.id, orderId!),
    enabled: Boolean(orderId),
  });

  const auditQ = useQuery({
    queryKey: ['audit-order', orderId],
    queryFn: () => adminService.getAuditLogs(orderId),
    enabled: Boolean(orderId) && hasPermission('audit:read'),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      orderService.submitOrder(activeUser.id, orderId!, bundleQ.data!.order.version),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['order'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      pushToast({
        variant: 'success',
        title: `Submitted ${updated.reference}`,
        description: `Order routed to ${updated.status} (${formatStatusDetailLabel(updated.statusDetail)}).`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Submission blocked',
        description: err instanceof Error ? err.message : 'Check mandatory fields.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => orderService.deleteDraft(activeUser.id, orderId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      pushToast({ variant: 'info', title: 'Draft deleted' });
      navigate('/orders');
    },
  });

  if (bundleQ.isLoading) return <Skeleton className="h-96 w-full rounded-lg" />;
  if (bundleQ.error) return <ErrorState error={bundleQ.error} onRetry={() => bundleQ.refetch()} />;
  if (!bundleQ.data) {
    return (
      <EmptyState
        title="Order not visible in current role scope"
        description="Either the order does not exist, or your assigned role cannot view this order (such as another salesman's order or a pre-release order in Warehouse view)."
        action={
          <Link to="/orders">
            <Button variant="secondary">Back to Orders</Button>
          </Link>
        }
      />
    );
  }

  const {
    order,
    client,
    statusHistory,
    creditAssessment,
    rejectionNotice,
    accountReview,
    clientFile,
    pickList,
    picks,
    checks,
    dispatch,
    invoice,
  } = bundleQ.data;

  const actions = order.allowedActions;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Orders', to: '/orders' },
          { label: order.reference ?? 'Draft Order' },
        ]}
        title={`${order.reference ?? 'Draft Order'} · ${order.clientName}`}
        description={`Salesman: ${order.salesmanName} · Captured ${formatDateTime(order.capturedAt)}${
          order.source === 'MANUAL_FALLBACK'
            ? ` · Manual Outage Fallback (Form ${order.paperFormNumber || 'N/A'})`
            : ''
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {actions.includes('edit') && (
              <Link to={`/orders/${order.id}/edit`}>
                <Button variant="secondary" size="md">
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  Edit Draft
                </Button>
              </Link>
            )}
            {actions.includes('delete') && (
              <Button variant="outlineDanger" size="md" onClick={() => setDeleteConfirmOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete Draft
              </Button>
            )}
            {actions.includes('submit') && (
              <Button
                variant="primary"
                size="md"
                disabled={submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {submitMutation.isPending ? 'Submitting...' : 'Submit Order'}
              </Button>
            )}
            {actions.includes('account-review') && (
              <Link to="/sales-admin">
                <Button size="md">
                  Review Flagged Account <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
            {actions.includes('credit-decision') && (
              <Link to="/credit">
                <Button size="md">
                  Open Credit Decision <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
            {actions.includes('issue-rejection-notice') && (
              <Link to="/sales-admin">
                <Button size="md">
                  Issue Rejection Notice <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
            {actions.includes('complete-client-file') && (
              <Link to="/client-files">
                <Button size="md">
                  Complete Client File <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
            {(actions.includes('pick') || actions.includes('re-pick')) && (
              <Link to="/warehouse/pick">
                <Button size="touch">
                  {actions.includes('re-pick') ? 'Go to Re-Pick' : 'Go to Pick List'}{' '}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
            {actions.includes('check') && (
              <Link to="/warehouse/check">
                <Button size="touch">
                  Perform Supervisor Check <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
            {actions.includes('dispatch') && (
              <Link to="/warehouse/dispatch">
                <Button size="touch">
                  Confirm Dispatch <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
            {actions.includes('generate-invoice') && (
              <Link to="/invoices">
                <Button size="md">
                  Generate Invoice <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
          </div>
        }
      />

      {/* Lifecycle Strip */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">Order Status & Derived Progress</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Canonical business status: <strong>{order.status}</strong> · Progress detail:{' '}
              <strong>{formatStatusDetailLabel(order.statusDetail)}</strong>
            </p>
          </div>
          <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
        </div>

        <ol className="grid grid-cols-3 sm:grid-cols-9 gap-2 text-[11px]">
          {ORDER_STATUSES.map((st) => {
            const isCurrent = order.status === st;
            const visited = statusHistory.some((h) => h.toStatus === st);
            return (
              <li
                key={st}
                className={`rounded border px-2 py-1.5 text-center font-semibold truncate ${
                  isCurrent
                    ? st === 'REJECTED'
                      ? 'bg-red-50 border-red-400 text-[#991B1B]'
                      : 'bg-[#15803D] border-[#15803D] text-white'
                    : visited
                      ? 'bg-[#DCFCE7] border-green-300 text-[#166534]'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
                title={st}
              >
                {st.replace(/_/g, ' ')}
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Order Items & Department Records */}
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111827]">Order Items ({order.lines.length})</h2>
              <span className="text-xs text-slate-500">Unit list prices at submission</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Product Description</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Snapshot Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {order.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">{line.lineNo}</td>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#111827]">
                        {line.productCodeSnapshot}
                      </td>
                      <td className="px-4 py-2.5 text-[#111827]">
                        {line.productNameSnapshot}{' '}
                        <span className="text-xs text-slate-500">({line.unitOfMeasureSnapshot})</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                        {line.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {formatMoney(line.unitPriceSnapshot)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Status Timeline */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-[#111827] mb-4">Status Timeline</h2>
            {statusHistory.length === 0 ? (
              <p className="text-xs text-slate-500">No history events recorded yet.</p>
            ) : (
              <ol className="space-y-4">
                {statusHistory.map((h) => (
                  <li key={h.id} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-[#166534]">
                      {h.actorType === 'SYSTEM' ? (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#111827]">
                          {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                          <span className="ml-2 font-mono font-normal text-slate-500">{h.command}</span>
                        </p>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatDateTime(h.occurredAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Performed by <strong>{h.actorDisplayName}</strong> ({h.actorType})
                      </p>
                      {h.note && <p className="text-xs text-slate-700 mt-1">{h.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Warehouse Picks & Checks */}
          {(picks.length > 0 || checks.length > 0) && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#111827]">Warehouse Pick & Check Records</h2>
              {picks.map((pk) => {
                const matchingCheck = checks.find((c) => c.pickId === pk.id);
                return (
                  <div key={pk.id} className="rounded-md border border-slate-200 p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#111827]">
                        Pick Attempt #{pk.attempt} · Picked by {pk.pickedByName}
                      </span>
                      <span className="font-mono text-slate-500">{formatDateTime(pk.pickedAt)}</span>
                    </div>
                    <div className="text-slate-600">
                      {pk.lines.map((l) => (
                        <div key={l.orderItemId} className="flex justify-between py-0.5 font-mono">
                          <span>{l.productCode}</span>
                          <span>Picked {l.quantityPicked} / {l.orderedQty}</span>
                        </div>
                      ))}
                    </div>
                    {matchingCheck && (
                      <div
                        className={`mt-2 rounded border p-2.5 ${
                          matchingCheck.result === 'PASS'
                            ? 'bg-[#DCFCE7]/50 border-green-300 text-[#166534]'
                            : 'bg-red-50 border-red-200 text-[#991B1B]'
                        }`}
                      >
                        <p className="font-bold">
                          Supervisor Check: {matchingCheck.result} · Checked by {matchingCheck.checkedByName}
                        </p>
                        {matchingCheck.reasonText && (
                          <p className="mt-0.5">
                            {matchingCheck.reasonCode}: {matchingCheck.reasonText}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </div>

        {/* Right Sidebar: Client, Summary & Governance Cards */}
        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-[#111827]">Client & Delivery</h2>
            <div>
              <p className="text-slate-500">Pharmacy</p>
              <p className="font-semibold text-sm text-[#111827]">{client?.name ?? order.clientName}</p>
              {client && (
                <p className="text-slate-600 mt-0.5">
                  Lifecycle: {client.lifecycleStatus} · Account: {client.accountNumber ?? 'Pending'}
                </p>
              )}
            </div>
            <div className="border-t border-slate-100 pt-3">
              <p className="text-slate-500">Delivery Address</p>
              <p className="font-semibold text-[#111827] mt-0.5">{order.delivery.line1 || '—'}</p>
              <p className="text-slate-600">
                {order.delivery.city} {order.delivery.postcode} · {order.delivery.country}
              </p>
              {order.deliveryInstructions && (
                <p className="text-slate-600 mt-1">Instructions: {order.deliveryInstructions}</p>
              )}
            </div>
            {order.notes && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-slate-500">Notes</p>
                <p className="text-slate-700 mt-0.5">{order.notes}</p>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-bold text-[#111827]">Workflow Summary</h2>
            <div className="flex justify-between">
              <span className="text-slate-500">Client Type at Submission</span>
              <span className="font-mono font-semibold">{order.clientTypeAtSubmission ?? 'DRAFT'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pick List Ref</span>
              <span className="font-mono font-semibold">{pickList?.reference ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pick Attempts / Failed Checks</span>
              <span className="font-mono font-semibold tabular-nums">
                {order.pickAttempt} / {order.failedCheckCount}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Dispatch Ref</span>
              <span className="font-mono font-semibold">{dispatch?.dispatchReference ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice</span>
              <span className="font-mono font-semibold">{invoice?.invoiceNumber ?? '—'}</span>
            </div>
            {invoice && (
              <Link to="/invoices" className="block pt-2">
                <Button variant="secondary" size="sm" className="w-full">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  View Invoice {invoice.invoiceNumber}
                </Button>
              </Link>
            )}
          </section>

          {accountReview && (
            <section className="rounded-lg border border-amber-200 bg-amber-50/50 p-5 space-y-2 text-xs">
              <h2 className="text-sm font-bold text-[#111827]">Account Review</h2>
              <p className="text-slate-700">{accountReview.flagReason}</p>
              <p className="font-semibold">Status: {accountReview.status}</p>
            </section>
          )}

          {creditAssessment && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-2 text-xs">
              <h2 className="text-sm font-bold text-[#111827]">Credit Decision</h2>
              <p className="font-semibold">
                {creditAssessment.decision} ({creditAssessment.reasonCode})
              </p>
              <p className="text-slate-600">{creditAssessment.reasonText}</p>
              <p className="text-slate-500">
                By {creditAssessment.decidedByName} · {formatDateTime(creditAssessment.decidedAt)}
              </p>
              {rejectionNotice && (
                <div className="mt-2 rounded border border-slate-200 bg-slate-50 p-2.5 whitespace-pre-line">
                  {rejectionNotice.standardText}
                </div>
              )}
              {clientFile && (
                <p className="pt-1 font-semibold text-[#15803D]">
                  Client File Status: {clientFile.status}
                </p>
              )}
            </section>
          )}

          {hasPermission('audit:read') && auditQ.data && auditQ.data.length > 0 && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-2 text-xs">
              <h2 className="text-sm font-bold text-[#111827]">Audit Events ({auditQ.data.length})</h2>
              <ul className="space-y-2 max-h-56 overflow-y-auto">
                {auditQ.data.map((a) => (
                  <li key={a.id} className="border-b border-slate-100 pb-2 last:border-none">
                    <p className="font-mono font-bold text-[#111827]">{a.eventType}</p>
                    <p className="text-slate-500">
                      {a.actorDisplayName} · {formatDateTime(a.occurredAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {/* Delete Draft Confirmation Modal */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent
          title="Delete Draft Order?"
          description="Only unsubmitted drafts can be deleted."
        >
          <p className="text-sm text-slate-700">
            This will remove the draft for <strong>{order.clientName}</strong> from your active drafts list.
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              Delete Draft
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
