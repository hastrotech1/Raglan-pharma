import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { adminService, warehouseService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { FieldError, Input, Label, Select, Textarea } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';
import type { OrderSummaryView, WarehousePick } from '@/src/types/domain';

interface CheckLineInput {
  orderItemId: string;
  productCode: string;
  productName: string;
  expectedQty: number;
  actualQty: number;
  reasonCode: string;
}

export default function WarehouseCheckPage() {
  const { activeUser } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [checkingItem, setCheckingItem] = useState<{
    order: OrderSummaryView;
    latestPick: WarehousePick;
  } | null>(null);
  const [checkMode, setCheckMode] = useState<'PASS' | 'FAIL'>('PASS');
  const [reasonCode, setReasonCode] = useState('DC-01');
  const [reasonText, setReasonText] = useState('');
  const [lineInputs, setLineInputs] = useState<CheckLineInput[]>([]);
  const [formErr, setFormErr] = useState('');

  const queueQ = useQuery({
    queryKey: ['warehouse-check-queue', activeUser.id],
    queryFn: () => warehouseService.getCheckQueue(activeUser.id),
  });
  const historyQ = useQuery({
    queryKey: ['warehouse-check-history', activeUser.id],
    queryFn: () => warehouseService.getCheckHistory(activeUser.id),
  });
  const reasonCodesQ = useQuery({
    queryKey: ['reason-codes'],
    queryFn: () => adminService.getReasonCodes(),
  });

  const submitCheckMutation = useMutation({
    mutationFn: () => {
      if (checkMode === 'FAIL' && !reasonText.trim()) {
        setFormErr('Discrepancy reason explanation is mandatory when failing a check.');
        return Promise.reject(new Error('Reason text required'));
      }
      setFormErr('');
      return warehouseService.submitCheck(activeUser.id, checkingItem!.order.id, {
        result: checkMode,
        reasonCode: checkMode === 'FAIL' ? reasonCode : undefined,
        reasonText: checkMode === 'FAIL' ? reasonText : undefined,
        lines: lineInputs.map((l) => ({
          orderItemId: l.orderItemId,
          expectedQty: l.expectedQty,
          actualQty: l.actualQty,
          reasonCode: checkMode === 'FAIL' && l.actualQty !== l.expectedQty ? reasonCode : undefined,
        })),
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['warehouse-check-queue'] });
      queryClient.invalidateQueries({ queryKey: ['warehouse-check-history'] });
      queryClient.invalidateQueries({ queryKey: ['warehouse-pick-queue'] });
      queryClient.invalidateQueries({ queryKey: ['warehouse-dispatch-queue'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setCheckingItem(null);
      setReasonText('');
      pushToast({
        variant: res.check.result === 'PASS' ? 'success' : 'error',
        title:
          res.check.result === 'PASS'
            ? `Verification PASSED — ${res.order.reference}`
            : `Check FAILED — ${res.order.reference} Returned for Re-Pick`,
        description: res.escalationRaised
          ? 'Escalation threshold reached: Manager alert raised.'
          : res.check.result === 'PASS'
            ? 'Order is now CHECKED and eligible for dispatch.'
            : 'Order returned to RELEASED (AWAITING_REPICK).',
      });
    },
    onError: (err) => {
      setFormErr(err instanceof Error ? err.message : 'Check failed to submit.');
    },
  });

  function openCheckModal(order: OrderSummaryView, latestPick: WarehousePick, mode: 'PASS' | 'FAIL') {
    setCheckingItem({ order, latestPick });
    setCheckMode(mode);
    setReasonCode('DC-01');
    setReasonText('');
    setFormErr('');
    setLineInputs(
      latestPick.lines.map((l) => ({
        orderItemId: l.orderItemId,
        productCode: l.productCode,
        productName: l.productName,
        expectedQty: l.orderedQty,
        actualQty: l.quantityPicked,
        reasonCode: l.quantityPicked < l.orderedQty ? 'DC-01' : '',
      })),
    );
  }

  const discrepancyCodes = (reasonCodesQ.data ?? []).filter((r) => r.category === 'CHECK_DISCREPANCY');
  const queue = queueQ.data ?? [];
  const history = historyQ.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Warehouse' }, { label: 'Supervisor Checks' }]}
        title="Supervisor Verification Desk"
        description="Verify picked quantities against ordered quantities under independent supervisor review and re-pick routing."
      />

      {/* Awaiting Check Queue */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#111827]">
            Orders Awaiting Verification ({queue.length})
          </h2>
        </div>

        {queueQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-40 w-full" /></div>
        ) : queueQ.error ? (
          <div className="p-5"><ErrorState error={queueQ.error} /></div>
        ) : queue.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No picked orders awaiting verification"
              description="Confirm a pick as Warehouse Team Member to queue an order for supervisor inspection here."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {queue.map(({ order, latestPick, previousChecks }) => {
              const hasDiscrepancy = latestPick.lines.some((l) => l.quantityPicked !== l.orderedQty);
              return (
                <div key={order.id} className="p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/orders/${order.id}`} className="font-mono text-sm font-bold text-[#15803D] hover:underline">
                          {order.reference}
                        </Link>
                        <span className="text-sm font-bold text-[#111827]">{order.clientName}</span>
                        <span className="text-xs font-mono text-slate-600">
                          Pick Attempt #{latestPick.attempt}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Picked by <strong>{latestPick.pickedByName}</strong> · {formatDateTime(latestPick.pickedAt)}
                        {previousChecks.length > 0 && ` · Prior checks: ${previousChecks.length}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="touch"
                        variant="outlineDanger"
                        onClick={() => openCheckModal(order, latestPick, 'FAIL')}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Fail &amp; Request Re-Pick
                      </Button>
                      <Button
                        size="touch"
                        variant="primary"
                        onClick={() => openCheckModal(order, latestPick, 'PASS')}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Verify PASS
                      </Button>
                    </div>
                  </div>

                  {/* Expected vs Picked Comparison Table */}
                  <div className="overflow-x-auto rounded border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-700">
                          <th className="px-3 py-2">Code</th>
                          <th className="px-3 py-2">Product</th>
                          <th className="px-3 py-2 text-right">Ordered (Expected)</th>
                          <th className="px-3 py-2 text-right">Picked</th>
                          <th className="px-3 py-2 text-right">Variance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {latestPick.lines.map((line) => {
                          const diff = line.quantityPicked - line.orderedQty;
                          return (
                            <tr key={line.orderItemId}>
                              <td className="px-3 py-2 font-mono font-semibold">{line.productCode}</td>
                              <td className="px-3 py-2">{line.productName}</td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums">{line.orderedQty}</td>
                              <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                                {line.quantityPicked}
                              </td>
                              <td
                                className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                                  diff !== 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                                }`}
                              >
                                {diff === 0 ? '0 (Match)' : diff}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {hasDiscrepancy && (
                    <p className="text-xs font-semibold text-[#B91C1C] flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      Quantity variance detected on pick lines. Consider failing check for re-pick.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Check History */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">Supervisor Check History ({history.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3">Failure Reason / Notes</th>
                <th className="px-4 py-3">Checked By</th>
                <th className="px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {history.map(({ order, check }) => (
                <tr key={check.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">
                    <Link to={`/orders/${order.id}`} className="text-[#15803D] hover:underline">
                      {order.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${
                        check.result === 'PASS'
                          ? 'bg-[#DCFCE7] text-[#166534] border-green-300'
                          : 'bg-red-50 text-[#991B1B] border-red-300'
                      }`}
                    >
                      {check.result}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 max-w-md">
                    {check.result === 'FAIL' ? (
                      <>
                        <span className="font-mono font-bold text-[#991B1B] mr-1.5">
                          {check.reasonCode}
                        </span>
                        {check.reasonText}
                      </>
                    ) : (
                      'All line quantities verified.'
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{check.checkedByName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                    {formatDateTime(check.checkedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Check Confirmation Modal */}
      <Dialog open={Boolean(checkingItem)} onOpenChange={(o) => !o && setCheckingItem(null)}>
        <DialogContent
          title={
            checkMode === 'PASS'
              ? `Verify PASS · ${checkingItem?.order.reference ?? ''}`
              : `Fail Check & Request Re-Pick · ${checkingItem?.order.reference ?? ''}`
          }
          description={
            checkMode === 'PASS'
              ? 'Moves order to CHECKED so the Warehouse Team can dispatch it.'
              : 'Returns order to RELEASED (AWAITING_REPICK) with mandatory discrepancy explanation.'
          }
        >
          {checkingItem && (
            <div className="space-y-4">
              {formErr && <FieldError message={formErr} />}

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">Verified Line Counts</p>
                {lineInputs.map((l, idx) => (
                  <div key={l.orderItemId} className="flex items-center justify-between gap-3 rounded border border-slate-200 p-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono font-bold">{l.productCode}</p>
                      <p className="text-slate-600 truncate">Expected: {l.expectedQty}</p>
                    </div>
                    <div className="w-24">
                      <Label htmlFor={`chk-act-${idx}`} className="text-[11px] mb-0.5">Actual</Label>
                      <Input
                        id={`chk-act-${idx}`}
                        type="number"
                        min={0}
                        value={l.actualQty}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value));
                          setLineInputs((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, actualQty: val } : x)),
                          );
                        }}
                        className="h-9 font-mono font-bold tabular-nums"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {checkMode === 'FAIL' && (
                <>
                  <div>
                    <Label htmlFor="chk-reason-code" required>Discrepancy Reason Code</Label>
                    <Select
                      id="chk-reason-code"
                      value={reasonCode}
                      onChange={(e) => setReasonCode(e.target.value)}
                    >
                      {discrepancyCodes.map((rc) => (
                        <option key={rc.id} value={rc.code}>
                          {rc.code} — {rc.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="chk-reason-text" required>Discrepancy Explanation</Label>
                    <Textarea
                      id="chk-reason-text"
                      value={reasonText}
                      onChange={(e) => setReasonText(e.target.value)}
                      placeholder="e.g. Line 1 short by 2 packs on staging pallet; re-pick requested."
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <DialogClose asChild>
                  <Button variant="secondary" size="touch">Cancel</Button>
                </DialogClose>
                <Button
                  size="touch"
                  variant={checkMode === 'PASS' ? 'primary' : 'destructive'}
                  disabled={submitCheckMutation.isPending}
                  onClick={() => submitCheckMutation.mutate()}
                >
                  {checkMode === 'PASS' ? 'Confirm Check PASS' : 'Confirm FAIL & Create Re-Pick'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
