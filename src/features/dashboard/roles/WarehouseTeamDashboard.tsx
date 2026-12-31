import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { EmptyLine, OrderTitle, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { formatDateTime, plural } from '@/src/lib/utils';
import { orderService, warehouseService } from '@/src/services';

export default function WarehouseTeamDashboard() {
  const { activeUser } = useSession();
  const picks = useQuery({ queryKey: ['pick-queue', activeUser.id], queryFn: () => warehouseService.getPickQueue(activeUser.id) });
  const dispatches = useQuery({ queryKey: ['dispatch-queue', activeUser.id], queryFn: () => warehouseService.getDispatchQueue(activeUser.id) });
  const picked = useQuery({
    queryKey: ['orders', activeUser.id, 'picked'],
    queryFn: () => orderService.getOrders(activeUser.id, { status: 'PICKED', pageSize: 50 }),
  });
  const repicks = picks.data?.filter((p) => p.isRepick).length;

  return (
    <div className="space-y-6">
      <StatStrip
        label="Warehouse numbers"
        stats={[
          { label: 'Re-picks', value: repicks ?? '…', hint: 'Do these first', to: '/warehouse/pick', attention: Boolean(repicks) },
          { label: 'Ready to pick', value: picks.data && repicks !== undefined ? picks.data.length - repicks : '…', to: '/warehouse/pick' },
          { label: 'With the supervisor', value: picked.data?.page.totalItems ?? '…', hint: 'Cannot be dispatched yet' },
          { label: 'Ready to dispatch', value: dispatches.data?.length ?? '…', to: '/warehouse/dispatch' },
        ]}
      />
      <Section title="Pick next" description="Re-picks first, then oldest released" flush>
        <QueryView query={picks}>
          {(items) =>
            items.length === 0 ? (
              <EmptyState title="Nothing to pick" description="Released orders appear here." />
            ) : (
              <WorkList>
                {items.map(({ order, pickList, isRepick, latestCheck }) => (
                  <WorkItem
                    key={order.id}
                    to={`/warehouse/pick?order=${order.id}`}
                    title={<OrderTitle order={order} />}
                    detail={isRepick ? `Failed check: ${latestCheck?.reasonText}` : `${pickList?.reference}, ${plural(order.lines.length, 'line')}`}
                    aside={isRepick && <span className="text-xs font-semibold text-danger">Re-pick</span>}
                  />
                ))}
              </WorkList>
            )
          }
        </QueryView>
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Ready to dispatch" description="Passed by a supervisor" flush>
          <QueryView query={dispatches}>
            {(items) =>
              items.length === 0 ? (
                <EmptyLine>No checked orders are waiting.</EmptyLine>
              ) : (
                <WorkList>
                  {items.map(({ order, latestCheck }) => (
                    <WorkItem key={order.id} to="/warehouse/dispatch" title={<OrderTitle order={order} />} detail={`Passed by ${latestCheck.checkedByName}`} />
                  ))}
                </WorkList>
              )
            }
          </QueryView>
        </Section>
        <Section title="Waiting for a supervisor" flush>
          <QueryView query={picked}>
            {({ data }) =>
              data.length === 0 ? (
                <EmptyLine>No picks are waiting for a check.</EmptyLine>
              ) : (
                <WorkList>
                  {data.map((order) => (
                    <WorkItem key={order.id} to={`/orders/${order.id}`} title={<OrderTitle order={order} />} detail={`Picked ${formatDateTime(order.updatedAt)}`} />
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
