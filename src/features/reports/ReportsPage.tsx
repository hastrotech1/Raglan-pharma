import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { notificationService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import {
  DonutChart,
  HorizontalBarChart,
  VerticalBarChart,
} from '@/src/components/charts/MetricsCharts';
import { ErrorState } from '@/src/components/shared/StateDisplays';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDurationMinutes } from '@/src/lib/utils';
import { ORDER_STATUSES } from '@/src/types/domain';

const SHORT_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  PENDING_CREDIT_APPROVAL: 'Credit',
  REJECTED: 'Rejected',
  RELEASED: 'Released',
  PICKED: 'Picked',
  CHECKED: 'Checked',
  DISPATCHED: 'Dispatched',
  INVOICED: 'Invoiced',
};

export default function ReportsPage() {
  const { activeUser } = useSession();

  const reportQ = useQuery({
    queryKey: ['report-summary', activeUser.id],
    queryFn: () => notificationService.getReportSummary(activeUser.id),
  });

  if (reportQ.isLoading) return <Skeleton className="h-80 w-full rounded-lg" />;
  if (reportQ.error || !reportQ.data) return <ErrorState error={reportQ.error} />;

  const summary = reportQ.data;

  const statusBars = ORDER_STATUSES.map((st) => ({
    label: st.replace(/_/g, ' '),
    shortLabel: SHORT_STATUS_LABELS[st] ?? st,
    value: summary.byStatus[st],
    color:
      st === 'REJECTED'
        ? '#B91C1C'
        : st === 'PENDING_CREDIT_APPROVAL' || st === 'SUBMITTED'
          ? '#D97706'
          : st === 'DRAFT'
            ? '#64748B'
            : '#15803D',
  }));

  const discrepancyBars = summary.checkFailureReasons.map((item) => ({
    label: `${item.code} · ${item.label}`,
    value: item.count,
    color: '#B91C1C',
  }));

  const cycleBars = [
    {
      label: 'Submit → Release Turnaround',
      value: Math.round(summary.avgSubmitToReleaseMinutes ?? 0),
      color: '#15803D',
    },
    {
      label: 'Release → Dispatch Turnaround',
      value: Math.round(summary.avgReleaseToDispatchMinutes ?? 0),
      color: '#16A34A',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Operations Reports' }]}
        title="Operations & Cycle-Time Reports"
        description="Operational metrics and turnaround times computed from order status history."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-600">Total Active Orders</p>
          <p className="mt-1.5 text-2xl font-bold text-[#111827] tabular-nums">{summary.totalOrders}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-600">Submit → Release Avg</p>
          <p className="mt-1.5 text-2xl font-bold text-[#15803D] tabular-nums">
            {formatDurationMinutes(summary.avgSubmitToReleaseMinutes)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-600">Release → Dispatch Avg</p>
          <p className="mt-1.5 text-2xl font-bold text-[#15803D] tabular-nums">
            {formatDurationMinutes(summary.avgReleaseToDispatchMinutes)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-600">Failed Supervisor Checks</p>
          <p className="mt-1.5 text-2xl font-bold text-[#B91C1C] tabular-nums">{summary.failedChecksTotal}</p>
        </div>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Order Volume by Status</h2>
          <VerticalBarChart
            data={statusBars}
            height={220}
            ariaLabel="Order volume by canonical status"
          />
        </section>

        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Fulfilment Stage Share</h2>
          <DonutChart
            centerValue={summary.totalOrders}
            centerLabel="Orders"
            ariaLabel="Fulfilment stage share"
            segments={[
              {
                label: 'Dispatched & Invoiced',
                value: summary.dispatchedCount + summary.invoicedCount,
                color: '#15803D',
              },
              {
                label: 'In Warehouse',
                value: summary.awaitingWarehouse,
                color: '#22C55E',
              },
              {
                label: 'Submitted & Credit',
                value: summary.byStatus.SUBMITTED + summary.pendingCredit,
                color: '#D97706',
              },
              {
                label: 'Draft & Rejected',
                value: summary.byStatus.DRAFT + summary.byStatus.REJECTED,
                color: '#B91C1C',
              },
            ]}
          />
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Orders by Canonical Status</h2>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold text-slate-600">
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Count</th>
                <th className="py-2 text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ORDER_STATUSES.map((st) => {
                const count = summary.byStatus[st];
                const pct = summary.totalOrders > 0 ? Math.round((count / summary.totalOrders) * 100) : 0;
                return (
                  <tr key={st}>
                    <td className="py-2.5 font-semibold text-[#111827] text-xs">{st.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 text-right font-mono font-bold tabular-nums">{count}</td>
                    <td className="py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-[#111827] mb-4">Turnaround Cycle Times</h2>
            <HorizontalBarChart
              data={cycleBars}
              valueFormatter={(v) => formatDurationMinutes(v)}
            />
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-[#111827] mb-4">Warehouse Check Discrepancy Breakdown</h2>
            <HorizontalBarChart
              data={discrepancyBars}
              emptyMessage="No failed supervisor checks recorded in current state."
            />
          </section>
        </div>
      </div>
    </div>
  );
}
