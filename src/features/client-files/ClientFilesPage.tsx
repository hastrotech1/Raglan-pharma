import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderCheck, CheckCircle2 } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { clientFileService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { FieldError, Input, Label, Textarea } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';
import type { ClientFile } from '@/src/types/domain';

export default function ClientFilesPage() {
  const { activeUser } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [formData, setFormData] = useState<ClientFile['data'] | null>(null);
  const [formError, setFormError] = useState('');

  const pendingQ = useQuery({
    queryKey: ['pending-client-files', activeUser.id],
    queryFn: () => clientFileService.getPendingClientFiles(activeUser.id),
  });
  const allFilesQ = useQuery({
    queryKey: ['all-client-files', activeUser.id],
    queryFn: () => clientFileService.getAllClientFiles(activeUser.id),
  });

  const saveProgressMutation = useMutation({
    mutationFn: () => clientFileService.saveClientFileProgress(activeUser.id, editingOrderId!, formData!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending-client-files'] });
      queryClient.invalidateQueries({ queryKey: ['all-client-files'] });
      pushToast({ variant: 'info', title: 'Client file progress saved', description: 'Order remains held awaiting client file completion.' });
    },
  });

  const completeMutation = useMutation({
    mutationFn: () => {
      if (!formData?.tradingName.trim() || !formData.billingAddressLine1.trim() || !formData.billingPostcode.trim()) {
        setFormError('Trading name, billing address line 1, and postcode are required.');
        return Promise.reject(new Error('Missing required fields'));
      }
      if (!formData.verifiedChecklistConfirmed) {
        setFormError('Confirm the client-file verification checkbox before releasing.');
        return Promise.reject(new Error('Verification required'));
      }
      setFormError('');
      return clientFileService.completeClientFile(activeUser.id, editingOrderId!, formData);
    },
    onSuccess: (releasedOrder) => {
      queryClient.invalidateQueries({ queryKey: ['pending-client-files'] });
      queryClient.invalidateQueries({ queryKey: ['all-client-files'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setEditingOrderId(null);
      setFormData(null);
      pushToast({
        variant: 'success',
        title: `Client Activated & ${releasedOrder.reference} Released`,
        description: `Account ${releasedOrder.clientAccountNumber} assigned; pick list generated for warehouse.`,
      });
    },
  });

  const pending = pendingQ.data ?? [];
  const allFiles = allFilesQ.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Client Files' }]}
        title="Sales Ledger Client Files"
        description="Complete approved new-client records to activate accounts and release orders to the warehouse."
      />

      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <FolderCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#111827]">
            Client Files Awaiting Completion ({pending.length})
          </h2>
        </div>

        {pendingQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-36 w-full" /></div>
        ) : pendingQ.error ? (
          <div className="p-5"><ErrorState error={pendingQ.error} /></div>
        ) : pending.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No incomplete client files"
              description="When Credit Control approves a new-client order, a pre-populated client file task appears here."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {pending.map(({ order, client, clientFile, creditAssessment }) => (
              <div key={clientFile.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#111827]">{client.name}</span>
                    <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                  </div>
                  <p className="text-xs text-slate-600">
                    Order <Link to={`/orders/${order.id}`} className="font-mono font-bold text-[#15803D] hover:underline">{order.reference}</Link> · Credit approved by {creditAssessment.decidedByName} on {formatDateTime(creditAssessment.decidedAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingOrderId(order.id);
                    setFormData({ ...clientFile.data });
                    setFormError('');
                  }}
                >
                  Open &amp; Complete File
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Client Records Archive */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">New-Client File Records ({allFiles.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                <th className="px-4 py-3">Client Name</th>
                <th className="px-4 py-3">Account #</th>
                <th className="px-4 py-3">File Status</th>
                <th className="px-4 py-3">Completed By</th>
                <th className="px-4 py-3">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {allFiles.map(({ client, clientFile }) => (
                <tr key={clientFile.id}>
                  <td className="px-4 py-3 font-semibold text-[#111827]">{client.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{client.accountNumber ?? 'Pending'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${
                        clientFile.status === 'COMPLETE'
                          ? 'bg-[#DCFCE7] text-[#166534] border-green-300'
                          : 'bg-amber-50 text-amber-900 border-amber-300'
                      }`}
                    >
                      {clientFile.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{clientFile.completedByName ?? '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                    {formatDateTime(clientFile.completedAt ?? clientFile.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Complete Client File Modal */}
      <Dialog
        open={Boolean(editingOrderId && formData)}
        onOpenChange={(o) => {
          if (!o) {
            setEditingOrderId(null);
            setFormData(null);
          }
        }}
      >
        <DialogContent
          mode="drawer"
          title="Complete New Client File"
          description="Pre-populated from the submitted order. Completing promotes the client to ACTIVE and releases the order."
        >
          {formData && (
            <div className="space-y-4">
              {formError && <FieldError message={formError} />}
              <div>
                <Label htmlFor="cf-trading" required>Trading Name</Label>
                <Input
                  id="cf-trading"
                  value={formData.tradingName}
                  onChange={(e) => setFormData({ ...formData, tradingName: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="cf-ref">Premises Registration Ref</Label>
                <Input
                  id="cf-ref"
                  value={formData.premisesRegRef}
                  onChange={(e) => setFormData({ ...formData, premisesRegRef: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="cf-contact">Primary Contact</Label>
                  <Input
                    id="cf-contact"
                    value={formData.primaryContactName}
                    onChange={(e) => setFormData({ ...formData, primaryContactName: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="cf-phone">Phone</Label>
                  <Input
                    id="cf-phone"
                    value={formData.primaryContactPhone}
                    onChange={(e) => setFormData({ ...formData, primaryContactPhone: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="cf-email">Accounts Email</Label>
                <Input
                  id="cf-email"
                  type="email"
                  value={formData.primaryContactEmail}
                  onChange={(e) => setFormData({ ...formData, primaryContactEmail: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="cf-addr" required>Billing Address Line 1</Label>
                <Input
                  id="cf-addr"
                  value={formData.billingAddressLine1}
                  onChange={(e) => setFormData({ ...formData, billingAddressLine1: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="cf-city">City</Label>
                  <Input
                    id="cf-city"
                    value={formData.billingCity}
                    onChange={(e) => setFormData({ ...formData, billingCity: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="cf-pc" required>Postcode</Label>
                  <Input
                    id="cf-pc"
                    value={formData.billingPostcode}
                    onChange={(e) => setFormData({ ...formData, billingPostcode: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="cf-notes">Ledger Notes</Label>
                <Textarea
                  id="cf-notes"
                  value={formData.accountReferenceNotes}
                  onChange={(e) => setFormData({ ...formData, accountReferenceNotes: e.target.value })}
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.verifiedChecklistConfirmed}
                  onChange={(e) =>
                    setFormData({ ...formData, verifiedChecklistConfirmed: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-[#15803D]"
                />
                <span>
                  I confirm Sales Ledger account setup and verification checks are complete.
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
                <DialogClose asChild>
                  <Button variant="secondary">Cancel</Button>
                </DialogClose>
                <Button
                  variant="secondary"
                  disabled={saveProgressMutation.isPending}
                  onClick={() => saveProgressMutation.mutate()}
                >
                  Save Progress
                </Button>
                <Button
                  variant="primary"
                  disabled={completeMutation.isPending}
                  onClick={() => completeMutation.mutate()}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Complete File &amp; Release Order
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
