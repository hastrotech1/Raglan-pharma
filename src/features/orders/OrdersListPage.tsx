import { useDeferredValue } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Download, Plus, Search } from 'lucide-react';
import { seesOwnRecordsOnly, seesWarehouseViewOnly } from '@/src/app/config/permissions';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/components/feedback/Toasts';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { OrderProgress, statusDetailLabel, statusLabel } from '@/src/components/shared/StatusBadge';
import { DataTable, Pagination } from '@/src/components/tables/DataTable';
import { Button, ButtonLink } from '@/src/components/ui/Button';
import { Input, Label, Select } from '@/src/components/ui/FormControls';
import { saveCsv } from '@/src/lib/csv';
import { formatDateTime, plural } from '@/src/lib/utils';
import { orderService } from '@/src/services';
import { errorMessage } from '@/src/services/errors';
import type { OrderFilterParams } from '@/src/services/contracts';
import { ORDER_STATUSES } from '@/src/types/domain';

const SORTS: Array<{ value: NonNullable<OrderFilterParams['sort']>; label: string }> = [
  { value: 'updatedAt_desc', label: 'Last updated' },
  { value: 'submittedAt_desc', label: 'Last submitted' },
  { value: 'reference_desc', label: 'Reference, newest first' },
  { value: 'reference_asc', label: 'Reference, oldest first' },
  { value: 'clientName_asc', label: 'Client, A to Z' },
];

export default function OrdersListPage() {
  const { activeUser, hasPermission, preferences } = useSession();
  const { pushToast } = useToast();
  // Filters live in the address, so a filtered list can be bookmarked and survives the Back button.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const searchFor = useDeferredValue(q);
  const status = ORDER_STATUSES.find((s) => s === params.get('status')) ?? 'ALL';
  const sort = SORTS.find((s) => s.value === params.get('sort'))?.value ?? 'updatedAt_desc';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const canCreate = hasPermission('order:create') || hasPermission('order:create:on-behalf');

  function setFilter(key: string, value: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: key !== 'page' },
    );
  }

  const filters = { q: searchFor, status, sort, page, pageSize: preferences.defaultOrderPageSize } satisfies OrderFilterParams;
  const orders = useQuery({
    queryKey: ['orders', activeUser.id, filters],
    queryFn: () => orderService.getOrders(activeUser.id, filters),
    placeholderData: keepPreviousData,
  });

  const exporting = useMutation({
    mutationFn: () => orderService.getOrders(activeUser.id, { ...filters, page: 1, pageSize: 100_000 }),
    onSuccess: ({ data }) => {
      const showPrices = !seesWarehouseViewOnly(activeUser);
      saveCsv('raglan-orders.csv', [
        ['Reference', 'Client', 'Account', 'Status', 'Progress', 'Salesman', 'Postcode', 'Lines', 'Units', ...(showPrices ? ['Subtotal'] : []), 'Submitted', 'Updated'],
        ...data.map((o) => [
          o.reference ?? 'Draft',
          o.clientName,
          o.clientAccountNumber,
          o.cancelled ? 'Cancelled' : statusLabel(o.status),
          statusDetailLabel(o.statusDetail),
          o.salesmanName,
          o.delivery.postcode,
          o.lines.length,
          o.lines.reduce((sum, l) => sum + l.quantity, 0),
          ...(showPrices ? [o.lines.reduce((sum, l) => sum + Number(l.unitPriceSnapshot ?? 0) * l.quantity, 0).toFixed(2)] : []),
          o.submittedAt ? formatDateTime(o.submittedAt) : '',
          formatDateTime(o.updatedAt),
        ]),
      ]);
      pushToast({ tone: 'success', title: `${plural(data.length, 'order')} exported`, description: 'Every order that matches your search, on all pages.' });
    },
    onError: (error) => pushToast({ tone: 'danger', title: 'Orders not exported', description: errorMessage(error) }),
  });

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Orders' }]}
        title="Orders"
        description={seesOwnRecordsOnly(activeUser) ? 'Orders you have captured.' : 'Orders this role can see.'}
        actions={
          <>
            <Button variant="secondary" size="lg" disabled={exporting.isPending} onClick={() => exporting.mutate()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export
            </Button>
            {canCreate && (
              <ButtonLink to="/orders/new" size="lg">
                <Plus className="h-4 w-4" aria-hidden="true" />
                New order
              </ButtonLink>
            )}
          </>
        }
      />
      <div role="search" aria-label="Orders" className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Label htmlFor="order-search">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input id="order-search" type="search" className="pl-9" value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Reference, client, salesman or postcode" />
          </div>
        </div>
        <div>
          <Label htmlFor="order-status">Status</Label>
          <Select id="order-status" value={status} onChange={(e) => setFilter('status', e.target.value === 'ALL' ? '' : e.target.value)}>
            <option value="ALL">All statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="order-sort">Sort by</Label>
          <Select id="order-sort" value={sort} onChange={(e) => setFilter('sort', e.target.value)}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <QueryView query={orders} skeletonClassName="h-96">
        {({ data, page: meta }) => (
          <div className="rounded-lg border border-slate-200 bg-white">
            {data.length === 0 ? (
              <EmptyState
                title={q || status !== 'ALL' ? 'No orders match' : 'No orders yet'}
                description={q || status !== 'ALL' ? 'Try another search or status.' : undefined}
                action={
                  q || status !== 'ALL' ? (
                    <Button variant="secondary" onClick={() => setParams({})}>
                      Clear filters
                    </Button>
                  ) : (
                    canCreate && <ButtonLink to="/orders/new">New order</ButtonLink>
                  )
                }
              />
            ) : (
              <>
                <div className="hidden md:block">
                  <DataTable
                    caption="Orders"
                    dense={preferences.tableDensity === 'compact'}
                    rows={data}
                    rowKey={(o) => o.id}
                    columns={[
                      {
                        header: 'Reference',
                        rowHeader: true,
                        cell: (o) => (
                          <Link to={`/orders/${o.id}`} className="font-mono text-xs font-semibold whitespace-nowrap text-brand underline underline-offset-2">
                            {o.reference ?? 'Draft'}
                          </Link>
                        ),
                      },
                      {
                        header: 'Client',
                        cell: (o) => (
                          <>
                            <span className="block font-semibold">{o.clientName}</span>
                            <span className="text-xs text-slate-600">{o.delivery.postcode}</span>
                          </>
                        ),
                      },
                      { header: 'Status', cell: (o) => <OrderProgress order={o} /> },
                      { header: 'Lines', align: 'right', cell: (o) => o.lines.length },
                      { header: 'Units', align: 'right', hideBelow: 'lg', cell: (o) => o.lines.reduce((sum, l) => sum + l.quantity, 0) },
                      { header: 'Salesman', hideBelow: 'lg', cell: (o) => o.salesmanName },
                      { header: 'Updated', cell: (o) => <span className="whitespace-nowrap">{formatDateTime(o.updatedAt)}</span> },
                    ]}
                  />
                </div>
                <ul className="divide-y divide-slate-200 md:hidden">
                  {data.map((order) => (
                    <li key={order.id}>
                      <Link to={`/orders/${order.id}`} className="block space-y-2 px-4 py-3.5 active:bg-slate-50">
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block font-mono text-xs">{order.reference ?? 'Draft'}</span>
                            <span className="block font-bold">{order.clientName}</span>
                          </span>
                          <OrderProgress order={order} />
                        </span>
                        <span className="block text-xs text-slate-600">
                          {plural(order.lines.length, 'line')}, updated {formatDateTime(order.updatedAt)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {meta.totalItems > 0 && <Pagination label="Order pages" page={meta} onChange={(next) => setFilter('page', String(next))} />}
          </div>
        )}
      </QueryView>
    </>
  );
}
