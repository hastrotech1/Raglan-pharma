import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Plus, Search, AlertTriangle } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { clientService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { FieldError, Input, Label, Select } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateShort } from '@/src/lib/utils';
import type { Client } from '@/src/types/domain';

const newClientSchema = z.object({
  name: z.string().trim().min(2, 'Pharmacy trading name is required'),
  externalIdentifier: z.string().trim().optional(),
  contactName: z.string().trim().min(2, 'Contact name is required'),
  phone: z.string().trim().min(6, 'Contact phone is required'),
  email: z.string().trim().email('Valid email address is required'),
  line1: z.string().trim().min(3, 'Street address line 1 is required'),
  city: z.string().trim().min(2, 'City or town is required'),
  postcode: z.string().trim().min(3, 'Postcode is required'),
  country: z.string().trim().min(2, 'Country code is required'),
});

type NewClientFormValues = z.infer<typeof newClientSchema>;

export default function ClientsPage() {
  const { activeUser, hasPermission } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [lifecycleFilter, setLifecycleFilter] = useState('ALL');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [duplicateWarnings, setDuplicateWarnings] = useState<Client[]>([]);

  const clientsQ = useQuery({
    queryKey: ['clients', activeUser.id, search, lifecycleFilter],
    queryFn: () =>
      clientService.getClients(activeUser.id, {
        q: search,
        lifecycleStatus: lifecycleFilter,
      }),
  });

  const form = useForm<NewClientFormValues>({
    resolver: zodResolver(newClientSchema),
    defaultValues: {
      name: '',
      externalIdentifier: '',
      contactName: '',
      phone: '',
      email: '',
      line1: '',
      city: '',
      postcode: '',
      country: 'GB',
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: NewClientFormValues) =>
      clientService.createProspectClient(activeUser.id, {
        name: values.name,
        externalIdentifier: values.externalIdentifier,
        contactName: values.contactName,
        phone: values.phone,
        email: values.email,
        address: {
          line1: values.line1,
          city: values.city,
          postcode: values.postcode,
          country: values.country,
        },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      setDuplicateWarnings(res.possibleDuplicates);
      pushToast({
        variant: 'success',
        title: `Prospect created: ${res.client.name}`,
        description:
          res.possibleDuplicates.length > 0
            ? `${res.possibleDuplicates.length} possible duplicate warning(s) flagged.`
            : 'Allocated to your account as PROSPECT (orders will route to Credit Control).',
      });
      if (res.possibleDuplicates.length === 0) {
        form.reset();
        setCreateOpen(false);
      } else {
        setSelectedClient(res.client);
      }
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Could not register prospect',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    },
  });

  const clients = clientsQ.data ?? [];

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: 'Clients' }]}
        title="Client Directory"
        description={
          hasPermission('order:read:all')
            ? 'All active, prospective, and rejected pharmacy accounts across the distribution network.'
            : 'Pharmacies allocated to your sales territory and new prospects you register.'
        }
        actions={
          hasPermission('order:create') && (
            <Button
              size="lg"
              onClick={() => {
                setDuplicateWarnings([]);
                form.reset();
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Register Prospect Pharmacy
            </Button>
          )
        }
      />

      {/* Search & Lifecycle Filter Bar */}
      <div className="mb-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by pharmacy name, account #, premises ref, or postcode..."
            aria-label="Search clients"
            className="pl-9"
          />
        </div>
        <div className="w-full sm:w-52">
          <Select
            aria-label="Filter by client lifecycle status"
            value={lifecycleFilter}
            onChange={(e) => setLifecycleFilter(e.target.value)}
          >
            <option value="ALL">All Lifecycles</option>
            <option value="ACTIVE">Active Accounts</option>
            <option value="PROSPECT">Prospects (New)</option>
            <option value="REJECTED">Rejected</option>
          </Select>
        </div>
      </div>

      {clientsQ.isLoading ? (
        <Skeleton className="h-72 w-full rounded-lg" />
      ) : clientsQ.error ? (
        <ErrorState error={clientsQ.error} onRetry={() => clientsQ.refetch()} />
      ) : clients.length === 0 ? (
        <EmptyState
          title="No matching clients found"
          description="Try clearing your search filter or register a new prospect pharmacy if this is a first-time applicant."
          action={
            hasPermission('order:create') && (
              <Button onClick={() => setCreateOpen(true)}>Register Prospect Pharmacy</Button>
            )
          }
        />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                  <th className="px-4 py-3">Pharmacy Name</th>
                  <th className="px-4 py-3">Account / Ref</th>
                  <th className="px-4 py-3">Lifecycle</th>
                  <th className="px-4 py-3">Account Standing</th>
                  <th className="px-4 py-3">Primary Postcode</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {clients.map((client) => {
                  const defaultAddr = client.addresses[0];
                  return (
                    <tr key={client.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#111827]">{client.name}</p>
                        <p className="text-xs text-slate-500">
                          {client.contactName} · {client.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                        <div>{client.accountNumber ?? 'Unassigned'}</div>
                        {client.externalIdentifier && (
                          <div className="text-[11px] text-slate-500">{client.externalIdentifier}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${
                            client.lifecycleStatus === 'ACTIVE'
                              ? 'bg-[#DCFCE7] text-[#166534] border-green-300'
                              : client.lifecycleStatus === 'PROSPECT'
                                ? 'bg-amber-50 text-amber-900 border-amber-300'
                                : 'bg-red-50 text-[#991B1B] border-red-300'
                          }`}
                        >
                          {client.lifecycleStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {client.accountStatus === 'ON_HOLD' ? (
                          <span className="font-semibold text-[#B91C1C]">ON HOLD</span>
                        ) : (
                          <span className="text-slate-700">Good Standing</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {defaultAddr?.postcode ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedClient(client)}
                          >
                            Details
                          </Button>
                          {(hasPermission('order:create') || hasPermission('order:create:on-behalf')) && (
                            <Link to={`/orders/new?clientId=${client.id}`}>
                              <Button size="sm">New Order</Button>
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Client Details Slide-Over Drawer */}
      <Dialog
        open={Boolean(selectedClient)}
        onOpenChange={(open) => {
          if (!open) setSelectedClient(null);
        }}
      >
        <DialogContent
          mode="drawer"
          title={selectedClient?.name ?? 'Client Details'}
          description={`Lifecycle: ${selectedClient?.lifecycleStatus ?? ''} · Updated ${formatDateShort(selectedClient?.updatedAt)}`}
        >
          {selectedClient && (
            <div className="space-y-5 text-sm">
              {duplicateWarnings.length > 0 && (
                <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    Possible Duplicate Accounts Detected ({duplicateWarnings.length})
                  </div>
                  <p className="mt-1 text-amber-900">
                    No automatic merge was performed. Review matching records below:
                  </p>
                  <ul className="mt-2 space-y-1 list-disc pl-4">
                    {duplicateWarnings.map((d) => (
                      <li key={d.id}>
                        {d.name} ({d.lifecycleStatus} · {d.addresses[0]?.postcode})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 p-4 bg-slate-50/60">
                <div>
                  <p className="text-xs text-slate-500">Account Number</p>
                  <p className="font-mono font-semibold text-[#111827] mt-0.5">
                    {selectedClient.accountNumber ?? 'Pending Client File'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Premises Ref</p>
                  <p className="font-mono font-semibold text-[#111827] mt-0.5">
                    {selectedClient.externalIdentifier ?? 'Not recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Lifecycle Status</p>
                  <p className="font-semibold text-[#111827] mt-0.5">{selectedClient.lifecycleStatus}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Account Standing</p>
                  <p className="font-semibold text-[#111827] mt-0.5">{selectedClient.accountStatus}</p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-slate-700 mb-2">Primary Contact</h3>
                <div className="rounded-lg border border-slate-200 p-4 space-y-1">
                  <p className="font-semibold text-[#111827]">{selectedClient.contactName}</p>
                  <p className="text-xs text-slate-600">{selectedClient.email}</p>
                  <p className="text-xs text-slate-600 font-mono">{selectedClient.phone}</p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-slate-700 mb-2">Registered Delivery Addresses</h3>
                <div className="space-y-2">
                  {selectedClient.addresses.map((addr) => (
                    <div key={addr.id} className="rounded-lg border border-slate-200 p-4 text-xs space-y-0.5">
                      <p className="font-semibold text-[#111827]">{addr.line1}</p>
                      {addr.line2 && <p className="text-slate-600">{addr.line2}</p>}
                      <p className="text-slate-600">
                        {addr.city}, <span className="font-mono font-semibold">{addr.postcode}</span> · {addr.country}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {(hasPermission('order:create') || hasPermission('order:create:on-behalf')) && (
                <div className="pt-2 flex justify-end gap-2">
                  <DialogClose asChild>
                    <Button variant="secondary">Close</Button>
                  </DialogClose>
                  <Link to={`/orders/new?clientId=${selectedClient.id}`}>
                    <Button>
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      Start Order for Client
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Register Prospect Pharmacy Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="Register Prospect Pharmacy"
          description="Creates a new PROSPECT client allocated to your territory. Orders for prospects route to Credit Control."
        >
          <form
            onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))}
            className="space-y-4"
            noValidate
          >
            <div>
              <Label htmlFor="cli-name" required>Pharmacy Trading Name</Label>
              <Input
                id="cli-name"
                hasError={Boolean(form.formState.errors.name)}
                {...form.register('name')}
                placeholder="e.g. Valley Green Pharmacy"
              />
              <FieldError message={form.formState.errors.name?.message} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cli-ext">Premises Registration Ref</Label>
                <Input
                  id="cli-ext"
                  {...form.register('externalIdentifier')}
                  placeholder="e.g. GPHC-90012"
                />
              </div>
              <div>
                <Label htmlFor="cli-contact" required>Primary Contact</Label>
                <Input
                  id="cli-contact"
                  hasError={Boolean(form.formState.errors.contactName)}
                  {...form.register('contactName')}
                />
                <FieldError message={form.formState.errors.contactName?.message} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cli-phone" required>Phone</Label>
                <Input
                  id="cli-phone"
                  hasError={Boolean(form.formState.errors.phone)}
                  {...form.register('phone')}
                />
                <FieldError message={form.formState.errors.phone?.message} />
              </div>
              <div>
                <Label htmlFor="cli-email" required>Email</Label>
                <Input
                  id="cli-email"
                  type="email"
                  hasError={Boolean(form.formState.errors.email)}
                  {...form.register('email')}
                />
                <FieldError message={form.formState.errors.email?.message} />
              </div>
            </div>

            <div>
              <Label htmlFor="cli-line1" required>Delivery Address Line 1</Label>
              <Input
                id="cli-line1"
                hasError={Boolean(form.formState.errors.line1)}
                {...form.register('line1')}
              />
              <FieldError message={form.formState.errors.line1?.message} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="cli-city" required>City</Label>
                <Input
                  id="cli-city"
                  hasError={Boolean(form.formState.errors.city)}
                  {...form.register('city')}
                />
                <FieldError message={form.formState.errors.city?.message} />
              </div>
              <div>
                <Label htmlFor="cli-postcode" required>Postcode</Label>
                <Input
                  id="cli-postcode"
                  hasError={Boolean(form.formState.errors.postcode)}
                  {...form.register('postcode')}
                />
                <FieldError message={form.formState.errors.postcode?.message} />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <Label htmlFor="cli-country" required>Country</Label>
                <Input
                  id="cli-country"
                  hasError={Boolean(form.formState.errors.country)}
                  {...form.register('country')}
                />
                <FieldError message={form.formState.errors.country?.message} />
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving...' : 'Create Prospect'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
