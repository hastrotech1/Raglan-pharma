import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { HorizontalBarChart, TrendAreaChart, VerticalBarChart } from '@/src/components/charts/MetricsCharts';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { statusLabel } from '@/src/components/shared/StatusBadge';
import { ButtonLink } from '@/src/components/ui/Button';
import { notificationService, reportService } from '@/src/services';
import { ORDER_STATUSES } from '@/src/types/domain';
import { statusColor, TASK_LABELS } from '@/src/features/reports/labels';

export default function ManagerDashboard() {
  const { activeUser } = useSession();
  const report = useQuery({ queryKey: ['report', activeUser.id], queryFn: () => reportService.getReportSummary(activeUser.id) });
  const notices = useQuery({ queryKey: ['notifications', activeUser.id], queryFn: () => notificationService.getNotifications(activeUser.id) });
  const escalations = notices.data?.filter((n) => n.type === 'WAREHOUSE_ESCALATION') ?? [];

  return (
    <QueryView query={report}>
      {(summary) => (
        <div className="space-y-6">
          <StatStrip
            label="Operation at a glance, mock data"
            stats={[
              { label: 'Total orders', value: summary.totalOrders, to: '/orders' },
              { label: 'Pending', value: summary.byStatus.SUBMITTED + summary.pendingCredit, hint: `${summary.heldOrdersCount} on hold` },
              { label: 'Credit decision due', value: summary.awaitingCreditDecision, to: '/orders?status=PENDING_CREDIT_APPROVAL' },
              { label: 'In the warehouse', value: summary.awaitingWarehouse },
              { label: 'Dispatched', value: summary.dispatchedCount, hint: 'Not yet invoiced', to: '/orders?status=DISPATCHED' },
              { label: 'Invoiced', value: summary.invoicedCount, to: '/orders?status=INVOICED' },
            ]}
          />
          <div className="grid gap-6 lg:grid-cols-5">
            <Section title="Where work is waiting" description="Open tasks by type. The longest bar is the bottleneck. Mock data." className="lg:col-span-2">
              <HorizontalBarChart
                emptyMessage="No open tasks."
                data={summary.openTasksByType.map(({ type, count }) => ({ label: TASK_LABELS[type], value: count, color: '#D97706' }))}
              />
              <p className="mt-4 text-xs text-slate-600">{summary.openTasksCount} open tasks in total.</p>
            </Section>
            <Section
              title="Orders by status"
              description="Mock data"
              className="lg:col-span-3"
              action={<ButtonLink to="/reports" variant="ghost" size="sm">Reports</ButtonLink>}
            >
              <VerticalBarChart
                ariaLabel="Orders by status"
                data={ORDER_STATUSES.map((status) => ({
                  label: statusLabel(status),
                  shortLabel: status === 'PENDING_CREDIT_APPROVAL' ? 'Credit' : undefined,
                  value: summary.byStatus[status],
                  color: statusColor(status),
                }))}
              />
            </Section>
          </div>
          <Section title="Order volume by day" description="Mock data">
            <TrendAreaChart ariaLabel="Orders submitted and dispatched by day" primaryLabel="Submitted" secondaryLabel="Dispatched" data={summary.dailyVolume} />
          </Section>
          <Section title="Warehouse escalations">
            {escalations.length > 0 && (
              <ul className="mb-3 space-y-2">
                {escalations.map((notice) => (
                  <li key={notice.id} className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                    <p className="font-bold">{notice.title}</p>
                    <p>{notice.message}</p>
                  </li>
                ))}
              </ul>
            )}
            <DecisionNote id="OD-05">
              {escalations.length > 0
                ? 'These alerts use a trial threshold set in Administration.'
                : 'No alerts. Raglan has not chosen how many failed checks should raise one.'}
            </DecisionNote>
          </Section>
        </div>
      )}
    </QueryView>
  );
}
