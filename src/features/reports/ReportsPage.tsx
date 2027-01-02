import { Download } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { HorizontalBarChart, TrendAreaChart } from '@/src/components/charts/MetricsCharts';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { StatusBadge, statusLabel } from '@/src/components/shared/StatusBadge';
import { Button } from '@/src/components/ui/Button';
import { DataTable } from '@/src/components/tables/DataTable';
import { TASK_LABELS } from '@/src/features/reports/labels';
import { saveCsv } from '@/src/lib/csv';
import { formatDuration, plural } from '@/src/lib/utils';
import { reportService } from '@/src/services';
import type { ReportSummary } from '@/src/services/contracts';
import { ORDER_STATUSES } from '@/src/types/domain';

function reportRows(summary: ReportSummary): Array<Array<string | number>> {
  return [
    ['Section', 'Measure', 'Value'],
    ['Summary', 'Total orders', summary.totalOrders],
    ['Summary', 'Submission to release, average minutes', summary.avgSubmitToReleaseMinutes ?? 'No data'],
    ['Summary', 'Release to dispatch, average minutes', summary.avgReleaseToDispatchMinutes ?? 'No data'],
    ['Summary', 'Checks', summary.checksTotal],
    ['Summary', 'Failed checks', summary.failedChecksTotal],
    ...ORDER_STATUSES.map((status) => ['Orders by status', statusLabel(status), summary.byStatus[status]]),
    ['Orders by status', 'Cancelled, counted in Rejected', summary.cancelledCount],
    ...summary.openTasksByType.map(({ type, count }) => ['Open tasks', TASK_LABELS[type], count]),
    ...summary.checkFailureReasons.map(({ label, count }) => ['Failed checks by reason', label, count]),
    ...summary.dailyVolume.flatMap((day) => [
      ['Submitted by day', day.label, day.value],
      ['Dispatched by day', day.label, day.secondaryValue],
    ]),
  ];
}

export default function ReportsPage() {
  const { activeUser } = useSession();
  const report = useQuery({ queryKey: ['report', activeUser.id], queryFn: () => reportService.getReportSummary(activeUser.id) });

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Reports' }]}
        title="Reports"
        description="Calculated from the orders in the system."
        actions={
          report.data && (
            <Button variant="secondary" size="lg" onClick={() => report.data && saveCsv('raglan-report.csv', reportRows(report.data))}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export
            </Button>
          )
        }
      />
      <QueryView query={report} skeletonClassName="h-96">
        {(summary) => (
          <>
            <StatStrip
              label="Report summary"
              stats={[
                { label: 'Total orders', value: summary.totalOrders },
                { label: 'Submission to release', value: formatDuration(summary.avgSubmitToReleaseMinutes), hint: 'Average, when a person released it' },
                { label: 'Release to dispatch', value: formatDuration(summary.avgReleaseToDispatchMinutes), hint: 'Average' },
                { label: 'Failed checks', value: summary.failedChecksTotal, hint: `of ${summary.checksTotal} checks` },
              ]}
            />
            <DecisionNote id="OD-01">Raglan has not agreed the measures or their targets, so none is shown.</DecisionNote>
            <Section title="Order volume by day">
              <TrendAreaChart ariaLabel="Orders submitted and dispatched by day" primaryLabel="Submitted" secondaryLabel="Dispatched" data={summary.dailyVolume} />
            </Section>
            <div className="grid gap-6 lg:grid-cols-2">
              <Section title="Orders by status" flush>
                <DataTable
                  caption="Orders by status"
                  dense
                  rows={[...ORDER_STATUSES]}
                  rowKey={(status) => status}
                  columns={[
                    { header: 'Status', rowHeader: true, cell: (status) => <StatusBadge status={status} /> },
                    { header: 'Orders', align: 'right', cell: (status) => summary.byStatus[status] },
                    { header: 'Share', align: 'right', cell: (status) => `${Math.round((summary.byStatus[status] / Math.max(1, summary.totalOrders)) * 100)}%` },
                  ]}
                />
                {summary.cancelledCount > 0 && <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-600">Rejected includes {plural(summary.cancelledCount, 'cancelled order')}.</p>}
              </Section>
              <div className="space-y-6">
                <Section title="Open tasks by type">
                  <HorizontalBarChart
                    emptyMessage="No open tasks."
                    data={summary.openTasksByType.map(({ type, count }) => ({ label: TASK_LABELS[type], value: count, color: '#D97706' }))}
                  />
                </Section>
                <Section title="Failed checks by reason">
                  <HorizontalBarChart
                    emptyMessage="No failed checks."
                    data={summary.checkFailureReasons.map(({ label, count }) => ({ label, value: count, color: '#B91C1C' }))}
                  />
                </Section>
              </div>
            </div>
          </>
        )}
      </QueryView>
    </div>
  );
}
