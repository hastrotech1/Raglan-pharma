import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Input, Label, Select } from '@/src/components/ui/FormControls';
import { NewClientDialog } from '@/src/features/clients/components/NewClientDialog';
import { ClientBadge } from '@/src/features/clients/labels';
import { clientService } from '@/src/services';

export default function ClientsPage() {
  const { activeUser, hasPermission, preferences } = useSession();
  const [q, setQ] = useState('');
  const [lifecycleStatus, setLifecycleStatus] = useState('ALL');
  const [adding, setAdding] = useState(false);
  const clients = useQuery({
    queryKey: ['clients', activeUser.id, { q, lifecycleStatus }],
    queryFn: () => clientService.getClients(activeUser.id, { q, lifecycleStatus }),
    placeholderData: keepPreviousData,
  });
  const ownOnly = hasPermission('order:read:own');

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Clients' }]}
        title={ownOnly ? 'My clients' : 'Clients'}
        description={ownOnly ? 'Clients allocated to you. Who maintains allocations is undecided (OD-15).' : 'All fictional clients in this demonstration.'}
        actions={
          ownOnly && (
            <Button size="lg" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add client
            </Button>
          )
        }
      />
      <div role="search" aria-label="Clients" className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Label htmlFor="client-search">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input id="client-search" type="search" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, account, contact or postcode" />
          </div>
        </div>
        <div>
          <Label htmlFor="client-status">Type</Label>
          <Select id="client-status" value={lifecycleStatus} onChange={(e) => setLifecycleStatus(e.target.value)}>
            <option value="ALL">All clients</option>
            <option value="ACTIVE">Active</option>
            <option value="PROSPECT">Prospects</option>
          </Select>
        </div>
      </div>
      <QueryView query={clients}>
        {(rows) => (
          <div className="rounded-lg border border-slate-200 bg-white">
            {rows.length === 0 ? (
              <EmptyState title="No clients match" description="Try another search." />
            ) : (
              <DataTable
                caption="Clients"
                dense={preferences.tableDensity === 'compact'}
                rows={rows}
                rowKey={(c) => c.id}
                columns={[
                  {
                    header: 'Client',
                    rowHeader: true,
                    cell: (c) => (
                      <Link to={`/clients/${c.id}`} className="text-brand underline underline-offset-2">
                        {c.name}
                      </Link>
                    ),
                  },
                  { header: 'Type', cell: (c) => <ClientBadge client={c} /> },
                  { header: 'Account', hideBelow: 'sm', cell: (c) => c.accountNumber ?? 'None yet' },
                  { header: 'Contact', hideBelow: 'md', cell: (c) => c.contactName },
                  { header: 'Postcode', hideBelow: 'sm', cell: (c) => c.addresses[0]?.postcode },
                ]}
              />
            )}
          </div>
        )}
      </QueryView>
      <NewClientDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}
