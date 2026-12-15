import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle, Scale } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { adminService, clientService, creditService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { FieldError, Label, Select, Textarea } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';
import type { OrderSummaryView } from '@/src/types/domain';

export default function CreditControlPage() {
  const { activeUser } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedOrder, setSelectedOrder] = useState<OrderSummaryView | null>(null);
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [reasonCode, setReasonCode] = useState('CR-01');
  const [reasonText, setReasonText] = useState('');
  const [reasonErr, setReasonErr] = useState('');

  const queueQ = useQuery({
    queryKey: ['credit-queue', activeUser.id],
    queryFn: () => creditService.getCreditQueue(activeUser.id),
  });
  const historyQ = useQuery({
    queryKey: ['credit-history', activeUser.id],
    queryFn: () => creditService.getCreditHistory(activeUser.id),
  });
  const reasonCodesQ = useQuery({
    queryKey: ['reason-codes'],
    queryFn: () => adminService.getReasonCodes(),
  });
  const selectedClientQ = useQuery({
    queryKey: ['credit-client-detail', selectedOrder?.clientId],
    queryFn: () => clientService.getClientById(activeUser.id, selectedOrder!.clientId!),
    enabled: Boolean(selectedOrder?.clientId),
  });

  const decideMutation = useMutation({
    mutationFn: () => {
      if (!reasonText.trim()) {
        setReasonErr('A reason explanation is mandatory for both approval and rejection.');
        return Promise.reject(new Error('Reason required'));
      }
      setReasonErr('');
      return creditService.submitCreditDecision(activeUser.id, selectedOrder!.id, {
        decision,
        reasonCode,
        reasonText,
      });
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['credit-queue'] });
      queryClient.invalidateQueries({ queryKey: ['credit-history'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setSelectedOrder(null);
      setReasonText('');
      pushToast({
        variant: decision === 'APPROVED' ? 'success' : 'info',
        title: `Credit Decision: ${decision}`,
        description:
          decision === 'APPROVED'
            ? `${updated.reference} now awaits Sales Ledger client-file completion.`
            : `${updated.reference} moved to REJECTED; Sales Admin & Salesman notified.`,
      });
    },
  });

  const creditReasonCodes = (reasonCodesQ.data ?? []).filter((r) => r.category === 'CREDIT_DECISION');
  const queue = queueQ.data ?? [];
  const history = historyQ.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Credit Control' }]}
        title="Credit Control Workbench"
        description="Inspect prospective pharmacy applications and record credit control decisions."
      />

      {/* Pending Applications */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Scale className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#111827]">
            Pending Credit Applications ({queue.length})
          </h2>
        </div>

        {queueQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-36 w-full" /></div>
        ) : queueQ.error ? (
          <div className="p-5"><ErrorState error={queueQ.error} /></div>
        ) : queue.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No pending credit applications"
              description="Create and submit a new-prospect order as Salesman to see it enter this credit queue."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {queue.map((order) => (
              <div key={order.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/orders/${order.id}`} className="font-mono text-xs font-bold text-[#15803D] hover:underline">
                      {order.reference}
                    </Link>
                    <span className="text-sm font-bold text-[#111827]">{order.clientName}</span>
                    <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                  </div>
                  <p className="text-xs text-slate-600">
                    Salesman: {order.salesmanName} · Delivery Postcode: <span className="font-mono">{order.delivery.postcode}</span> · {order.lines.length} product line(s)
                  </p>
                  <p className="text-xs text-slate-500">Submitted {formatDateTime(order.submittedAt)}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outlineDanger"
                    size="sm"
                    onClick={() => {
                      setSelectedOrder(order);
                      setDecision('REJECTED');
                      setReasonCode('CR-02');
                      setReasonText('');
                      setReasonErr('');
                    }}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setSelectedOrder(order);
                      setDecision('APPROVED');
                      setReasonCode('CR-01');
                      setReasonText('');
                      setReasonErr('');
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Approve
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Decision History */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">Credit Decision History</h2>
        </div>
        {historyQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-32 w-full" /></div>
        ) : history.length === 0 ? (
          <p className="p-5 text-xs text-slate-600">No credit decisions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Applicant Pharmacy</th>
                  <th className="px-4 py-3">Decision</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Decided By</th>
                  <th className="px-4 py-3">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {history.map(({ order, assessment }) => (
                  <tr key={assessment.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      <Link to={`/orders/${order.id}`} className="text-[#15803D] hover:underline">
                        {order.reference}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#111827]">{order.clientName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${
                          assessment.decision === 'APPROVED'
                            ? 'bg-[#DCFCE7] text-[#166534] border-green-300'
                            : 'bg-red-50 text-[#991B1B] border-red-300'
                        }`}
                      >
                        {assessment.decision}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-md">
                      <span className="font-mono font-bold mr-1.5">{assessment.reasonCode}</span>
                      {assessment.reasonText}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{assessment.decidedByName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {formatDateTime(assessment.decidedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Credit Decision Modal */}
      <Dialog open={Boolean(selectedOrder)} onOpenChange={(o) => !o && setSelectedOrder(null)}>
        <DialogContent
          title={`Credit ${decision === 'APPROVED' ? 'Approval' : 'Rejection'} · ${selectedOrder?.reference ?? ''}`}
          description="Record the Credit Control decision and mandatory rationale."
        >
          {selectedOrder && (
            <div className="space-y-4">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                <p className="font-bold text-[#111827] text-sm">{selectedOrder.clientName}</p>
                {selectedClientQ.data && (
                  <>
                    <p className="text-slate-600">
                      Contact: {selectedClientQ.data.contactName} · {selectedClientQ.data.email} · {selectedClientQ.data.phone}
                    </p>
                    <p className="text-slate-600">
                      Premises Ref: <span className="font-mono">{selectedClientQ.data.externalIdentifier ?? 'Not supplied'}</span>
                    </p>
                  </>
                )}
                <p className="text-slate-600">
                  Delivery: {selectedOrder.delivery.line1}, {selectedOrder.delivery.city} {selectedOrder.delivery.postcode}
                </p>
              </div>

              <div>
                <Label htmlFor="cr-code" required>Reason Code</Label>
                <Select
                  id="cr-code"
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                >
                  {creditReasonCodes.map((rc) => (
                    <option key={rc.id} value={rc.code}>
                      {rc.code} — {rc.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="cr-text" required>Decision Reason / Notes</Label>
                <Textarea
                  id="cr-text"
                  value={reasonText}
                  hasError={Boolean(reasonErr)}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder={
                    decision === 'APPROVED'
                      ? 'e.g. Approved — transfer to Sales Ledger for client file completion.'
                      : 'e.g. Declined — outside credit policy criteria.'
                  }
                />
                <FieldError message={reasonErr} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <DialogClose asChild>
                  <Button variant="secondary">Cancel</Button>
                </DialogClose>
                <Button
                  variant={decision === 'APPROVED' ? 'primary' : 'destructive'}
                  disabled={decideMutation.isPending}
                  onClick={() => decideMutation.mutate()}
                >
                  {decideMutation.isPending
                    ? 'Recording...'
                    : decision === 'APPROVED'
                      ? 'Confirm Approval'
                      : 'Confirm Rejection'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
