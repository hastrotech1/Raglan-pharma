import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, CheckCircle2, PauseCircle, MailWarning } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { adminService, salesAdminService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { FieldError, Label, Select, Textarea } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';

export default function SalesAdminPage() {
  const { activeUser } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [decision, setDecision] = useState<'RELEASE' | 'HOLD'>('RELEASE');
  const [reasonCode, setReasonCode] = useState('AR-02');
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState('');

  const [noticeOrderId, setNoticeOrderId] = useState<string | null>(null);
  const [noticeNote, setNoticeNote] = useState('');

  const reviewsQ = useQuery({
    queryKey: ['sales-admin-reviews', activeUser.id],
    queryFn: () => salesAdminService.getAccountReviews(activeUser.id),
  });
  const rejectionsQ = useQuery({
    queryKey: ['sales-admin-rejections', activeUser.id],
    queryFn: () => salesAdminService.getPendingRejections(activeUser.id),
  });
  const reasonCodesQ = useQuery({
    queryKey: ['reason-codes'],
    queryFn: () => adminService.getReasonCodes(),
  });

  const decideMutation = useMutation({
    mutationFn: () => {
      if (!reasonText.trim()) {
        setReasonError('Mandatory reason text is required.');
        return Promise.reject(new Error('Reason text required'));
      }
      setReasonError('');
      return salesAdminService.decideAccountReview(activeUser.id, reviewOrderId!, {
        decision,
        reasonCode,
        reasonText,
      });
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['sales-admin-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setReviewOrderId(null);
      setReasonText('');
      pushToast({
        variant: 'success',
        title: decision === 'RELEASE' ? `Released ${updated.reference}` : `Placed ${updated.reference} on Hold`,
        description:
          decision === 'RELEASE'
            ? 'Order released to warehouse pick queue.'
            : 'Order remains in SUBMITTED with holdState = HELD.',
      });
    },
  });

  const issueNoticeMutation = useMutation({
    mutationFn: () => salesAdminService.issueRejectionNotice(activeUser.id, noticeOrderId!, noticeNote),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['sales-admin-rejections'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setNoticeOrderId(null);
      setNoticeNote('');
      pushToast({
        variant: 'success',
        title: `Rejection notice recorded for ${updated.reference}`,
        description: 'Standard rejection notice logged and salesman notified.',
      });
    },
  });

  const accountReasonCodes = (reasonCodesQ.data ?? []).filter((r) => r.category === 'ACCOUNT_REVIEW');
  const reviews = reviewsQ.data ?? [];
  const rejections = rejectionsQ.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Sales Administration' }]}
        title="Sales Administration Queues"
        description="Manage flagged existing-client account reviews, held orders, and rejection notices."
        actions={
          <Link to="/orders/new">
            <Button variant="secondary">Manual Order Entry</Button>
          </Link>
        }
      />

      {/* Account Review & Stale Hold Queue */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#111827]">
              Existing-Client Account Reviews & Held Orders ({reviews.length})
            </h2>
          </div>
        </div>

        {reviewsQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-32 w-full" /></div>
        ) : reviewsQ.error ? (
          <div className="p-5"><ErrorState error={reviewsQ.error} /></div>
        ) : reviews.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No account reviews open"
              description="Submit an order for an ON_HOLD existing client (e.g. Severn Valley Pharmacy) while account checks are enabled to trigger a review."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {reviews.map(({ order, review, isStale }) => (
              <div key={review.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/orders/${order.id}`} className="font-mono text-xs font-bold text-[#15803D] hover:underline">
                      {order.reference}
                    </Link>
                    <span className="text-sm font-bold text-[#111827]">{order.clientName}</span>
                    <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                    {isStale && (
                      <span className="rounded border border-red-300 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#991B1B]">
                        Stale Hold (&gt;24h)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{review.flagReason}</p>
                  <p className="text-xs text-slate-500">
                    Salesman: {order.salesmanName} · Opened {formatDateTime(review.openedAt)}
                  </p>
                  {review.decisions.length > 0 && (
                    <p className="text-xs text-amber-900 bg-amber-50 rounded px-2.5 py-1 inline-block mt-1">
                      Latest decision: {review.decisions[review.decisions.length - 1].decision} —{' '}
                      {review.decisions[review.decisions.length - 1].reasonText}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setReviewOrderId(order.id);
                      setDecision('HOLD');
                      setReasonCode('AR-01');
                      setReasonText('');
                      setReasonError('');
                    }}
                  >
                    <PauseCircle className="h-4 w-4" aria-hidden="true" />
                    Hold Order
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setReviewOrderId(order.id);
                      setDecision('RELEASE');
                      setReasonCode('AR-02');
                      setReasonText('');
                      setReasonError('');
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Release Order
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rejection Notice Queue */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <MailWarning className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#111827]">
            Pending Rejection Notices ({rejections.length})
          </h2>
        </div>

        {rejectionsQ.isLoading ? (
          <div className="p-5"><Skeleton className="h-28 w-full" /></div>
        ) : rejections.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No rejection notices pending"
              description="When Credit Control rejects a new-client application, the notice task appears here."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {rejections.map(({ order, assessment }) => (
              <div key={order.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Link to={`/orders/${order.id}`} className="font-mono text-xs font-bold text-[#15803D] hover:underline">
                      {order.reference}
                    </Link>
                    <span className="text-sm font-bold text-[#111827]">{order.clientName}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Credit Decision: <strong>{assessment.reasonCode}</strong> — {assessment.reasonText}
                  </p>
                  <p className="text-xs text-slate-500">
                    Decided by {assessment.decidedByName} · {formatDateTime(assessment.decidedAt)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setNoticeOrderId(order.id);
                    setNoticeNote('');
                  }}
                >
                  Prepare &amp; Issue Standard Notice
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Account Review Decision Modal */}
      <Dialog open={Boolean(reviewOrderId)} onOpenChange={(o) => !o && setReviewOrderId(null)}>
        <DialogContent
          title={decision === 'RELEASE' ? 'Release Order from Account Hold' : 'Place Order on Hold'}
          description="Record a Sales Administration review decision with mandatory rationale."
        >
          <div className="space-y-4">
            <div>
              <Label htmlFor="ar-reason-code" required>Reason Code</Label>
              <Select
                id="ar-reason-code"
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value)}
              >
                {accountReasonCodes.map((rc) => (
                  <option key={rc.id} value={rc.code}>
                    {rc.code} — {rc.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="ar-reason-text" required>Decision Rationale</Label>
              <Textarea
                id="ar-reason-text"
                value={reasonText}
                hasError={Boolean(reasonError)}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder={
                  decision === 'RELEASE'
                    ? 'e.g. Verified clearance payment received; releasing to warehouse.'
                    : 'e.g. Holding order pending overdue balance confirmation.'
                }
              />
              <FieldError message={reasonError} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button
                variant={decision === 'RELEASE' ? 'primary' : 'outlineWarning'}
                disabled={decideMutation.isPending}
                onClick={() => decideMutation.mutate()}
              >
                {decision === 'RELEASE' ? 'Confirm Release' : 'Confirm Hold'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Issue Rejection Notice Modal */}
      <Dialog open={Boolean(noticeOrderId)} onOpenChange={(o) => !o && setNoticeOrderId(null)}>
        <DialogContent
          title="Issue Standard Rejection Notice"
          description="Records that the standard rejection notice has been issued and notifies the assigned salesman."
        >
          <div className="space-y-4">
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              Standard wording owned by Sales Administration. Salesman is also notified in-app for follow-up.
            </div>
            <div>
              <Label htmlFor="rn-note">Optional Administration Note</Label>
              <Textarea
                id="rn-note"
                value={noticeNote}
                onChange={(e) => setNoticeNote(e.target.value)}
                placeholder="Optional note appended to the rejection notice record..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button
                disabled={issueNoticeMutation.isPending}
                onClick={() => issueNoticeMutation.mutate()}
              >
                Record Notice Issued
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
