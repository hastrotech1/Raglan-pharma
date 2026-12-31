import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Facts, Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { OrderProgress } from '@/src/components/shared/StatusBadge';
import { EmptyLine, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { ButtonLink } from '@/src/components/ui/Button';
import { ClientBadge } from '@/src/features/clients/labels';
import { formatDate, formatDateTime, plural } from '@/src/lib/utils';
import { clientService, orderService } from '@/src/services';

export default function ClientDetailPage() {
  const { clientId = '' } = useParams();
  const { activeUser, usersQuery, hasPermission } = useSession();
  const client = useQuery({ queryKey: ['client', activeUser.id, clientId], queryFn: () => clientService.getClientById(activeUser.id, clientId) });
  const orders = useQuery({
    queryKey: ['orders', activeUser.id, 'client', clientId],
    queryFn: () => orderService.getOrders(activeUser.id, { clientId, pageSize: 50 }),
  });
  const canOrder = hasPermission('order:create') || hasPermission('order:create:on-behalf');

  return (
    <QueryView query={client} skeletonClassName="h-96">
      {(data) =>
        !data ? (
          <>
            <PageHeader breadcrumbs={[{ label: 'Clients', to: '/clients' }, { label: 'Not available' }]} title="Client not available" />
            <EmptyState
              title="This role cannot see this client"
              description="It may not exist, or it may be allocated to another salesman."
              action={<ButtonLink to="/clients">All clients</ButtonLink>}
            />
          </>
        ) : (
          <>
            <PageHeader
              breadcrumbs={[{ label: 'Clients', to: '/clients' }, { label: data.name }]}
              title={data.name}
              actions={
                canOrder && (
                  <ButtonLink size="lg" to={`/orders/new?clientId=${data.id}`}>
                    New order
                  </ButtonLink>
                )
              }
            />
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="min-w-0 space-y-6">
                <Section title="Account" action={<ClientBadge client={data} />}>
                  <Facts
                    items={[
                      ['Account number', data.accountNumber ?? 'Given when the client file is complete'],
                      ['Identifying reference', data.externalIdentifier ?? 'None'],
                      ['Salesman', usersQuery.data?.find((u) => u.id === data.allocatedSalesmanId)?.displayName ?? 'Not allocated'],
                      ['Added', formatDate(data.createdAt)],
                    ]}
                  />
                  {data.accountStatus === 'ON_HOLD' && <DecisionNote id="OD-04" className="mt-4" />}
                </Section>
                <Section title="Contact">
                  <Facts
                    items={[
                      ['Name', data.contactName],
                      ['Phone', data.phone],
                      ['Email', data.email],
                    ]}
                  />
                </Section>
                <Section title={data.addresses.length > 1 ? 'Addresses' : 'Address'}>
                  <ul className="space-y-3 text-sm">
                    {data.addresses.map((address) => (
                      <li key={address.id}>{[address.line1, address.line2, address.city, address.postcode].filter(Boolean).join(', ')}</li>
                    ))}
                  </ul>
                </Section>
              </div>
              <Section title="Orders" className="self-start lg:col-span-2" flush>
                <QueryView query={orders}>
                  {({ data: rows }) =>
                    rows.length === 0 ? (
                      <EmptyLine>No orders that this role can see.</EmptyLine>
                    ) : (
                      <WorkList>
                        {rows.map((order) => (
                          <WorkItem
                            key={order.id}
                            to={`/orders/${order.id}`}
                            title={order.reference ?? 'Draft'}
                            detail={`${plural(order.lines.length, 'line')}, updated ${formatDateTime(order.updatedAt)}`}
                            aside={<OrderProgress order={order} />}
                          />
                        ))}
                      </WorkList>
                    )
                  }
                </QueryView>
              </Section>
            </div>
          </>
        )
      }
    </QueryView>
  );
}
