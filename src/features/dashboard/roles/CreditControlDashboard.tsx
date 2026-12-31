import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { EmptyLine, OrderTitle, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { ButtonLink } from '@/src/components/ui/Button';
import { formatDateTime } from '@/src/lib/utils';
import { creditService } from '@/src/services';

export default function CreditControlDashboard() {
  const { activeUser } = useSession();
  const queue = useQuery({ queryKey: ['credit-queue', activeUser.id], queryFn: () => creditService.getCreditQueue(activeUser.id) });
  const history = useQuery({ queryKey: ['credit-history', activeUser.id], queryFn: () => creditService.getCreditHistory(activeUser.id) });
  const decided = (decision: string) => history.data?.filter((h) => h.assessment.decision === decision).length ?? '…';

  return (
    <div className="space-y-6">
      <StatStrip
        label="Credit Control numbers"
        stats={[
          { label: 'Waiting for a decision', value: queue.data?.length ?? '…', to: '/credit', attention: Boolean(queue.data?.length) },
          { label: 'Approved (simulated)', value: decided('APPROVED'), to: '/credit?tab=history' },
          { label: 'Rejected (simulated)', value: decided('REJECTED'), to: '/credit?tab=history' },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Applications waiting" description="Oldest first" flush action={<ButtonLink to="/credit" variant="ghost" size="sm">All applications</ButtonLink>}>
          <QueryView query={queue}>
            {(orders) =>
              orders.length === 0 ? (
                <EmptyState title="No applications waiting" description="A new-client order submitted by a salesman appears here." />
              ) : (
                <WorkList>
                  {orders.map((order) => (
                    <WorkItem
                      key={order.id}
                      to={`/credit?order=${order.id}`}
                      title={<OrderTitle order={order} />}
                      detail={`From ${order.salesmanName}, ${formatDateTime(order.submittedAt)}`}
                    />
                  ))}
                </WorkList>
              )
            }
          </QueryView>
        </Section>
        <Section title="Recently decided" flush>
          <QueryView query={history}>
            {(items) =>
              items.length === 0 ? (
                <EmptyLine>No decisions yet.</EmptyLine>
              ) : (
                <WorkList>
                  {items.slice(0, 5).map(({ order, assessment }) => (
                    <WorkItem
                      key={assessment.id}
                      to={`/orders/${order.id}`}
                      title={<OrderTitle order={order} />}
                      detail={`${assessment.decision === 'APPROVED' ? 'Approved' : 'Rejected'} by ${assessment.decidedByName}, ${formatDateTime(assessment.decidedAt)}`}
                    />
                  ))}
                </WorkList>
              )
            }
          </QueryView>
        </Section>
      </div>
    </div>
  );
}
