import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { seesOwnRecordsOnly } from '@/src/app/config/permissions';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Checkbox } from '@/src/components/ui/Checkbox';
import { Input, Label, Select } from '@/src/components/ui/FormControls';
import { AssignClients } from '@/src/features/clients/components/AssignClients';
import { NewClientDialog } from '@/src/features/clients/components/NewClientDialog';
import { ClientBadge } from '@/src/features/clients/labels';
import { cn, plural } from '@/src/lib/utils';
import { clientService } from '@/src/services';
import type { Client } from '@/src/types/domain';

export default function ClientsPage() {
  const { activeUser, usersQuery, preferences, hasPermission } = useSession();
  const [q, setQ] = useState('');
  const [lifecycleStatus, setLifecycleStatus] = useState('ALL');
  const [adding, setAdding] = useState(false);
  const clients = useQuery({
    queryKey: ['clients', activeUser.id, { q, lifecycleStatus }],
    queryFn: () => clientService.getClients(activeUser.id, { q, lifecycleStatus }),
    placeholderData: keepPreviousData,
  });
  const ownOnly = seesOwnRecordsOnly(activeUser);
  const canAssign = hasPermission('client:assign');
  const [salesmanId, setSalesmanId] = useState('');
  const [ticked, setTicked] = useState<string[]>([]);
  const salesmen = (usersQuery.data ?? []).filter((u) => u.roles.includes('SALESMAN'));
  const salesmanName = (id: string | null) => {
    const user = usersQuery.data?.find((u) => u.id === id);
    if (!user) return 'Nobody';
    return user.status === 'ACTIVE' ? user.displayName : `${user.displayName} (disabled)`;
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Clients' }]}
        title={ownOnly ? 'My clients' : 'Clients'}
        description={ownOnly ? 'Clients allocated to you. Who maintains allocations is undecided (OD-15).' : 'Every client and prospect.'}
        actions={
          ownOnly && (
            <Button size="lg" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add client
            </Button>
          )
        }
      />
      <div role="search" aria-label="Clients" className={cn('mb-4 grid gap-3 sm:grid-cols-3', canAssign && 'lg:grid-cols-4')}>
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
        {canAssign && (
          <div>
            <Label htmlFor="client-salesman">Salesman</Label>
            <Select id="client-salesman" value={salesmanId} onChange={(e) => setSalesmanId(e.target.value)}>
              <option value="">Anyone</option>
              <option value="none">Nobody</option>
              {salesmen.map((u) => (
                <option key={u.id} value={u.id}>
                  {salesmanName(u.id)}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      <QueryView query={clients}>
        {(all) => {
          const known = (id: string | null) => usersQuery.data?.some((u) => u.id === id) ?? false;
          const rows = all.filter((c) => !salesmanId || (salesmanId === 'none' ? !known(c.allocatedSalesmanId) : c.allocatedSalesmanId === salesmanId));
          // Only clients on screen are ever moved, so a filter cannot hide which ones are affected.
          const selected = ticked.filter((id) => rows.some((c) => c.id === id));
          const allTicked = rows.length > 0 && selected.length === rows.length;
          return (
          <div className="rounded-lg border border-slate-200 bg-white">
            {canAssign && rows.length > 0 && (
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 px-4 py-2 sm:px-5">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
                  <Checkbox checked={allTicked} partly={selected.length > 0 && !allTicked} onChange={() => setTicked(allTicked ? [] : rows.map((c) => c.id))} />
                  {selected.length > 0 ? `${plural(selected.length, 'client')} selected` : 'Select all shown'}
                </label>
                {selected.length > 0 && <AssignClients clientIds={selected} onDone={() => setTicked([])} />}
              </div>
            )}
            {rows.length === 0 ? (
              <EmptyState title="No clients match" description="Try another search." />
            ) : (
              <DataTable
                caption="Clients"
                dense={preferences.tableDensity === 'compact'}
                rows={rows}
                rowKey={(c) => c.id}
                columns={[
                  ...(canAssign
                    ? [
                        {
                          header: 'Select',
                          cell: (c: Client) => (
                            <Checkbox
                              aria-label={`Select ${c.name}`}
                              checked={selected.includes(c.id)}
                              onChange={(e) => setTicked(e.target.checked ? [...selected, c.id] : selected.filter((id) => id !== c.id))}
                            />
                          ),
                        },
                      ]
                    : []),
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
                  ...(ownOnly ? [] : [{ header: 'Salesman', hideBelow: 'md' as const, cell: (c: Client) => salesmanName(c.allocatedSalesmanId) }]),
                  { header: 'Postcode', hideBelow: 'sm', cell: (c) => c.addresses[0]?.postcode },
                ]}
              />
            )}
          </div>
          );
        }}
      </QueryView>
      <NewClientDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}
