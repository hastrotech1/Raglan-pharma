import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Printer, RefreshCw, AlertTriangle } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { invoiceService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime, formatMoney } from '@/src/lib/utils';
import type { Invoice } from '@/src/types/domain';

export default function InvoicesPage() {
  const { activeUser, hasPermission } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  const awaitingQ = useQuery({
    queryKey: ['awaiting-invoices', activeUser.id],
    queryFn: () => invoiceService.getDispatchAwaitingInvoice(activeUser.id),
  });
  const invoicesQ = useQuery({
    queryKey: ['invoices', activeUser.id],
    queryFn: () => invoiceService.getInvoices(activeUser.id),
  });

  const generateMutation = useMutation({
    mutationFn: ({ orderId, simulateFailure }: { orderId: string; simulateFailure?: boolean }) =>
      invoiceService.generateInvoice(activeUser.id, orderId, simulateFailure),
    onSuccess: (inv) => {
      queryClient.invalidateQueries({ queryKey: ['awaiting-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      pushToast({
        variant: 'success',
        title: `Invoice Generated: ${inv.invoiceNumber}`,
        description: `Order ${inv.orderReference} transitioned to INVOICED.`,
      });
      setPreviewInvoice(inv);
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['awaiting-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      pushToast({
        variant: 'error',
        title: 'Invoice Generation Exception',
        description: err instanceof Error ? err.message : 'See exception details and retry.',
      });
    },
  });

  const awaiting = awaitingQ.data ?? [];
  const invoices = invoicesQ.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Invoices' }]}
        title="Invoicing & Documents"
        description="Generate invoices for dispatched orders, manage billing exceptions, and inspect print-ready invoice documents."
      />

      {/* Dispatched Orders Awaiting Invoice */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">
            Dispatched Orders Awaiting Invoice ({awaiting.length})
          </h2>
        </div>
        {awaitingQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-32 w-full" /></div>
        ) : awaitingQ.error ? (
          <div className="p-5"><ErrorState error={awaitingQ.error} /></div>
        ) : awaiting.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No dispatched orders awaiting invoicing"
              description="Dispatch a checked order in Warehouse View to queue it for invoice generation."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {awaiting.map(({ order, dispatch, attempts }) => {
              const latestAttempt = attempts[attempts.length - 1];
              return (
                <div key={order.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/orders/${order.id}`} className="font-mono text-sm font-bold text-[#15803D] hover:underline">
                        {order.reference}
                      </Link>
                      <span className="text-sm font-bold text-[#111827]">{order.clientName}</span>
                      <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                    </div>
                    <p className="text-xs text-slate-600">
                      Dispatch <span className="font-mono font-semibold">{dispatch.dispatchReference}</span> ·{' '}
                      {formatDateTime(dispatch.dispatchedAt)}
                    </p>
                    {latestAttempt?.outcome === 'FAILURE' && (
                      <div role="alert" className="mt-1.5 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B] flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <span className="font-bold">Attempt #{latestAttempt.attemptNo} Failed ({latestAttempt.errorCode}): </span>
                          {latestAttempt.errorDetail}
                        </div>
                      </div>
                    )}
                  </div>

                  {hasPermission('invoice:generate') && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={generateMutation.isPending}
                        onClick={() => generateMutation.mutate({ orderId: order.id, simulateFailure: true })}
                      >
                        Trigger Billing Exception
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={generateMutation.isPending}
                        onClick={() => generateMutation.mutate({ orderId: order.id, simulateFailure: false })}
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        {attempts.length > 0 ? 'Retry Invoice Generation' : 'Generate Invoice'}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Generated Invoices */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">Generated Invoices ({invoices.length})</h2>
        </div>
        {invoicesQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-40 w-full" /></div>
        ) : invoices.length === 0 ? (
          <p className="p-5 text-xs text-slate-600">No invoices generated yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Order / Dispatch</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Delivery Mode</th>
                  <th className="px-4 py-3">Generated</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#111827]">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      <Link to={`/orders/${inv.orderId}`} className="text-[#15803D] hover:underline font-bold">
                        {inv.orderReference}
                      </Link>
                      <span className="text-slate-400 mx-1">/</span>
                      {inv.dispatchReference}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#111827]">{inv.billTo.clientName}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      {formatMoney(inv.total, inv.currency)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {inv.deliveryStatus} (Print fallback)
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {formatDateTime(inv.generatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="secondary" size="sm" onClick={() => setPreviewInvoice(inv)}>
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        View Invoice
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Invoice Document Preview Modal */}
      <Dialog open={Boolean(previewInvoice)} onOpenChange={(o) => !o && setPreviewInvoice(null)}>
        <DialogContent
          mode="modal"
          className="max-w-2xl"
          title={`Invoice Preview · ${previewInvoice?.invoiceNumber ?? ''}`}
          description="Print-ready customer invoice document."
        >
          {previewInvoice && (
            <div className="space-y-5 text-sm">
              <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-base font-bold text-[#111827]">Raglan Pharmaceuticals</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Bill To: <strong>{previewInvoice.billTo.clientName}</strong>
                  </p>
                  <p className="text-xs text-slate-600">
                    Account: <span className="font-mono">{previewInvoice.billTo.accountNumber ?? 'N/A'}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    {previewInvoice.billTo.line1}, {previewInvoice.billTo.city} {previewInvoice.billTo.postcode}
                  </p>
                </div>
                <div className="text-xs space-y-1 sm:text-right font-mono">
                  <p>Invoice: <strong>{previewInvoice.invoiceNumber}</strong></p>
                  <p>Order: {previewInvoice.orderReference}</p>
                  <p>Dispatch: {previewInvoice.dispatchReference}</p>
                  <p>Date: {formatDateTime(previewInvoice.generatedAt)}</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Unit Price</th>
                      <th className="px-3 py-2 text-right">Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewInvoice.lines.map((l) => (
                      <tr key={l.orderItemId}>
                        <td className="px-3 py-2 font-mono">{l.productCode}</td>
                        <td className="px-3 py-2">{l.description}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{l.quantity}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {formatMoney(l.unitPrice, previewInvoice.currency)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                          {formatMoney(l.lineNet, previewInvoice.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end border-t border-slate-200 pt-3">
                <div className="w-60 space-y-1 text-xs font-mono tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{formatMoney(previewInvoice.subtotal, previewInvoice.currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>VAT / Tax</span>
                    <span>{formatMoney(previewInvoice.taxTotal, previewInvoice.currency)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#111827] border-t border-slate-200 pt-1.5">
                    <span>Total</span>
                    <span>{formatMoney(previewInvoice.total, previewInvoice.currency)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 no-print">
                <DialogClose asChild>
                  <Button variant="secondary">Close</Button>
                </DialogClose>
                <Button variant="primary" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Print Invoice
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
