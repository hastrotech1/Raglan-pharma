import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { HorizontalBarChart } from '@/src/components/charts/MetricsCharts';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { EmptyLine, OrderTitle, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { formatDateTime } from '@/src/lib/utils';
import { adminService, orderService, warehouseService } from '@/src/services';

export default function WarehouseSupervisorDashboard() {
  const { activeUser } = useSession();
  const queue = useQuery({ queryKey: ['check-queue', activeUser.id], queryFn: () => warehouseService.getCheckQueue(activeUser.id) });
  const history = useQuery({ queryKey: ['check-history', activeUser.id], queryFn: () => warehouseService.getCheckHistory(activeUser.id) });
  const released = useQuery({
    queryKey: ['orders', activeUser.id, 'released'],
    queryFn: () => orderService.getOrders(activeUser.id, { status: 'RELEASED', pageSize: 50 }),
  });
  const reasons = useQuery({ queryKey: ['reason-codes'], queryFn: () => adminService.getReasonCodes() });
  const repicks = released.data?.data.filter((o) => o.pickAttempt > 0) ?? [];
  const checks = history.data?.map((h) => h.check) ?? [];
  const failed = checks.filter((c) => c.result === 'FAIL');
  const firstTime = checks.length ? Math.round(((checks.length - failed.length) / checks.length) * 100) : null;

  return (
    <div className="space-y-6">
      <StatStrip
        label="Supervisor numbers"
        stats={[
          { label: 'Waiting for a check', value: queue.data?.length ?? '…', to: '/warehouse/check', attention: Boolean(queue.data?.length) },
          { label: 'Out for re-pick', value: repicks.length, attention: repicks.length > 0 },
          { label: 'Failed checks', value: failed.length, hint: `of ${checks.length} recorded`, to: '/warehouse/check?tab=history' },
          { label: 'Checks passed', value: firstTime === null ? '…' : `${firstTime}%`, hint: 'Mock data, no target (OD-01)' },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Check next" flush>
          <QueryView query={queue}>
            {(items) =>
              items.length === 0 ? (
                <EmptyState title="Nothing to check" description="Orders appear here once they are picked." />
              ) : (
                <WorkList>
                  {items.map(({ order, latestPick }) => (
                    <WorkItem
                      key={order.id}
                      to={`/warehouse/check?order=${order.id}`}
                      title={<OrderTitle order={order} />}
                      detail={`Attempt ${latestPick.attempt} by ${latestPick.pickedByName}, ${formatDateTime(latestPick.pickedAt)}`}
                    />
                  ))}
                </WorkList>
              )
            }
          </QueryView>
        </Section>
        <Section title="Out for re-pick" flush>
          {repicks.length === 0 ? (
            <EmptyLine>No orders are being re-picked.</EmptyLine>
          ) : (
            <WorkList>
              {repicks.map((order) => (
                <WorkItem
                  key={order.id}
                  to={`/orders/${order.id}`}
                  title={<OrderTitle order={order} />}
                  detail={history.data?.find((h) => h.order.id === order.id)?.check.reasonText}
                />
              ))}
            </WorkList>
          )}
        </Section>
      </div>
      <Section title="Failed checks by reason" description="Mock data">
        <HorizontalBarChart
          emptyMessage="No failed checks."
          data={[...new Set(failed.map((c) => c.reasonCode ?? 'Not given'))].map((code) => ({
            label: reasons.data?.find((r) => r.code === code)?.label ?? code,
            value: failed.filter((c) => (c.reasonCode ?? 'Not given') === code).length,
            color: '#B91C1C',
          }))}
        />
      </Section>
    </div>
  );
}
