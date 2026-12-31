import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { DonutChart } from '@/src/components/charts/MetricsCharts';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { OrderProgress } from '@/src/components/shared/StatusBadge';
import { EmptyLine, OrderTitle, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { ButtonLink } from '@/src/components/ui/Button';
import { formatDateTime, plural } from '@/src/lib/utils';
import { clientService, notificationService, orderService } from '@/src/services';
import type { OrderStatus } from '@/src/types/domain';

const STAGES: Array<{ label: string; color: string; statuses: OrderStatus[] }> = [
  { label: 'Draft', color: '#64748B', statuses: ['DRAFT'] },
  { label: 'Review or credit', color: '#D97706', statuses: ['SUBMITTED', 'PENDING_CREDIT_APPROVAL'] },
  { label: 'In the warehouse', color: '#22C55E', statuses: ['RELEASED', 'PICKED', 'CHECKED'] },
  { label: 'Dispatched or invoiced', color: '#15803D', statuses: ['DISPATCHED', 'INVOICED'] },
  { label: 'Rejected', color: '#B91C1C', statuses: ['REJECTED'] },
];

export default function SalesmanDashboard() {
  const { activeUser } = useSession();
  const orders = useQuery({
    queryKey: ['orders', activeUser.id, 'dashboard'],
    queryFn: () => orderService.getOrders(activeUser.id, { pageSize: 100, sort: 'submittedAt_desc' }),
  });
  const clients = useQuery({ queryKey: ['clients', activeUser.id], queryFn: () => clientService.getClients(activeUser.id) });
  const notices = useQuery({
    queryKey: ['notifications', activeUser.id],
    queryFn: () => notificationService.getNotifications(activeUser.id),
  });

  return (
    <QueryView query={orders}>
      {({ data, page }) => {
        const drafts = data.filter((o) => o.status === 'DRAFT');
        const inProgress = data.filter((o) => !['DRAFT', 'REJECTED', 'INVOICED'].includes(o.status));
        const unread = notices.data?.filter((n) => !n.readAt) ?? [];
        return (
          <div className="space-y-6">
            <StatStrip
              label="My numbers"
              stats={[
                { label: 'My orders', value: page.totalItems, to: '/orders' },
                { label: 'In progress', value: inProgress.length, hint: 'Submitted, not yet invoiced' },
                { label: 'Drafts', value: drafts.length, to: '/orders?status=DRAFT', attention: drafts.length > 0 },
                { label: 'My clients', value: clients.data?.length ?? '…', to: '/clients' },
              ]}
            />
            <div className="grid gap-6 lg:grid-cols-3">
              <Section title="Orders in progress" className="lg:col-span-2" flush action={<ButtonLink to="/orders" variant="ghost" size="sm">All orders</ButtonLink>}>
                {inProgress.length === 0 ? (
                  <EmptyState title="No orders in progress" action={<ButtonLink to="/orders/new">New order</ButtonLink>} />
                ) : (
                  <WorkList>
                    {inProgress.slice(0, 7).map((order) => (
                      <WorkItem
                        key={order.id}
                        to={`/orders/${order.id}`}
                        title={<OrderTitle order={order} />}
                        detail={`Submitted ${formatDateTime(order.submittedAt)}`}
                        aside={<OrderProgress order={order} />}
                      />
                    ))}
                  </WorkList>
                )}
              </Section>
              <div className="space-y-6">
                <Section title="Drafts to finish" flush>
                  {drafts.length === 0 ? (
                    <EmptyLine>No drafts.</EmptyLine>
                  ) : (
                    <WorkList>
                      {drafts.map((order) => (
                        <WorkItem
                          key={order.id}
                          to={`/orders/${order.id}/edit`}
                          title={order.clientName}
                          detail={`${plural(order.lines.length, 'product')}, saved ${formatDateTime(order.updatedAt)}`}
                        />
                      ))}
                    </WorkList>
                  )}
                </Section>
                <Section title="Unread notifications" flush>
                  {unread.length === 0 ? (
                    <EmptyLine>Nothing new.</EmptyLine>
                  ) : (
                    <WorkList>
                      {unread.slice(0, 3).map((notice) => (
                        <WorkItem key={notice.id} to={`/orders/${notice.orderId}`} title={notice.title} detail={notice.message} />
                      ))}
                    </WorkList>
                  )}
                </Section>
              </div>
            </div>
            <Section title="My orders by stage">
              <DonutChart
                centerValue={page.totalItems}
                centerLabel="orders"
                ariaLabel="My orders by stage"
                segments={STAGES.map((stage) => ({
                  label: stage.label,
                  color: stage.color,
                  value: data.filter((o) => stage.statuses.includes(o.status)).length,
                }))}
              />
            </Section>
          </div>
        );
      }}
    </QueryView>
  );
}
