import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { seesOwnRecordsOnly } from '@/src/app/config/permissions';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Facts, Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { OrderProgress } from '@/src/components/shared/StatusBadge';
import { EmptyLine, WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { Button, ButtonLink } from '@/src/components/ui/Button';
import { Dialog, DialogContent } from '@/src/components/ui/Dialog';
import { ClientDocuments } from '@/src/features/client-files/ClientDocuments';
import { AssignClients } from '@/src/features/clients/components/AssignClients';
import { EditClientDialog } from '@/src/features/clients/components/EditClientDialog';
import { ClientBadge } from '@/src/features/clients/labels';
import { formatDate, formatDateTime, plural } from '@/src/lib/utils';
import { clientFileService, clientService, orderService } from '@/src/services';

export default function ClientDetailPage() {
  const { clientId = '' } = useParams();
  const { activeUser, usersQuery, hasPermission } = useSession();
  const client = useQuery({ queryKey: ['client', activeUser.id, clientId], queryFn: () => clientService.getClientById(activeUser.id, clientId) });
  const orders = useQuery({
    queryKey: ['orders', activeUser.id, 'client', clientId],
    queryFn: () => orderService.getOrders(activeUser.id, { clientId, pageSize: 50 }),
  });
  const canReadFile = hasPermission('client-file:read');
  const files = useQuery({ queryKey: ['client-files', activeUser.id], queryFn: () => clientFileService.getAllClientFiles(activeUser.id), enabled: canReadFile });
  const file = files.data?.find((f) => f.client.id === clientId)?.clientFile;
  const [open, setOpen] = useState<'edit' | 'assign' | null>(null);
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
                <>
                  {hasPermission('client:update') && (!seesOwnRecordsOnly(activeUser) || data.lifecycleStatus === 'PROSPECT') && (
                    <Button variant="secondary" size="lg" onClick={() => setOpen('edit')}>
                      Edit client
                    </Button>
                  )}
                  {hasPermission('client:assign') && (
                    <Button variant="secondary" size="lg" onClick={() => setOpen('assign')}>
                      Change salesman
                    </Button>
                  )}
                  {canOrder && (
                    <ButtonLink size="lg" to={`/orders/new?clientId=${data.id}`}>
                      New order
                    </ButtonLink>
                  )}
                </>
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
                {file && <ClientDocuments file={file} />}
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
            <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
              {open === 'edit' && <EditClientDialog client={data} onClose={() => setOpen(null)} />}
              {open === 'assign' && (
                <DialogContent title={`Change salesman for ${data.name}`} description="The new salesman also sees this client's submitted orders. Drafts stay with whoever wrote them.">
                  <AssignClients clientIds={[data.id]} currentId={data.allocatedSalesmanId} onDone={() => setOpen(null)} />
                  <DecisionNote id="OD-15" className="mt-4" />
                </DialogContent>
              )}
            </Dialog>
          </>
        )
      }
    </QueryView>
  );
}
