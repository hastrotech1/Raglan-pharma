import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { OrderProgress } from '@/src/components/shared/StatusBadge';
import { EmptyLine, OrderTitle, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { ButtonLink } from '@/src/components/ui/Button';
import { formatDateTime } from '@/src/lib/utils';
import { orderService, salesAdminService } from '@/src/services';

export default function SalesAdminDashboard() {
  const { activeUser } = useSession();
  const reviews = useQuery({
    queryKey: ['account-reviews', activeUser.id],
    queryFn: () => salesAdminService.getAccountReviews(activeUser.id),
  });
  const rejections = useQuery({
    queryKey: ['pending-rejections', activeUser.id],
    queryFn: () => salesAdminService.getPendingRejections(activeUser.id),
  });
  const recent = useQuery({
    queryKey: ['orders', activeUser.id, 'recent'],
    queryFn: () => orderService.getOrders(activeUser.id, { pageSize: 6, sort: 'submittedAt_desc' }),
  });

  return (
    <QueryView query={reviews}>
      {(all) => {
        const open = all.filter((r) => r.review.status === 'OPEN');
        const held = all.filter((r) => r.review.status === 'HELD');
        const stale = held.filter((r) => r.isStale);
        return (
          <div className="space-y-6">
            <StatStrip
              label="Sales Administration numbers"
              stats={[
                { label: 'Waiting for review', value: open.length, to: '/sales-admin', attention: open.length > 0 },
                { label: 'On hold', value: held.length, to: '/sales-admin', hint: stale.length ? `${stale.length} for over 24 hours` : undefined, attention: stale.length > 0 },
                { label: 'Rejection notices due', value: rejections.data?.length ?? '…', to: '/sales-admin?tab=notices', attention: Boolean(rejections.data?.length) },
              ]}
            />
            <div className="grid gap-6 lg:grid-cols-2">
              <Section title="Orders to review" flush action={<ButtonLink to="/sales-admin" variant="ghost" size="sm">Review queue</ButtonLink>}>
                {all.length === 0 ? (
                  <EmptyLine>No flagged or held orders.</EmptyLine>
                ) : (
                  <WorkList>
                    {all.map(({ order, review, isStale }) => (
                      <WorkItem
                        key={review.id}
                        to={`/sales-admin?order=${order.id}`}
                        title={<OrderTitle order={order} />}
                        detail={`${isStale ? 'Held for over 24 hours. ' : ''}${order.holdReason ?? review.flagReason}`}
                        aside={<OrderProgress order={order} />}
                      />
                    ))}
                  </WorkList>
                )}
              </Section>
              <Section title="Rejection notices due" flush>
                <QueryView query={rejections}>
                  {(due) =>
                    due.length === 0 ? (
                      <EmptyLine>No notices to record.</EmptyLine>
                    ) : (
                      <WorkList>
                        {due.map(({ order, assessment }) => (
                          <WorkItem
                            key={order.id}
                            to="/sales-admin?tab=notices"
                            title={<OrderTitle order={order} />}
                            detail={`Rejected ${formatDateTime(assessment.decidedAt)}`}
                          />
                        ))}
                      </WorkList>
                    )
                  }
                </QueryView>
              </Section>
            </div>
            <Section title="Recently submitted" flush>
              <QueryView query={recent}>
                {({ data }) => (
                  <WorkList>
                    {data
                      .filter((o) => o.submittedAt)
                      .map((order) => (
                        <WorkItem
                          key={order.id}
                          to={`/orders/${order.id}`}
                          title={<OrderTitle order={order} />}
                          detail={`${order.salesmanName}, ${formatDateTime(order.submittedAt)}`}
                          aside={<OrderProgress order={order} />}
                        />
                      ))}
                  </WorkList>
                )}
              </QueryView>
            </Section>
          </div>
        );
      }}
    </QueryView>
  );
}
