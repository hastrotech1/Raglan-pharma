import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { orderService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Input, Select } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';
import { ORDER_STATUSES, type OrderStatus } from '@/src/types/domain';
import type { OrderFilterParams } from '@/src/services/contracts';

export default function OrdersListPage() {
  const { activeUser, hasPermission, userPreferences } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [status, setStatus] = useState<OrderStatus | 'ALL'>(
    (searchParams.get('status') as OrderStatus | 'ALL') ?? 'ALL',
  );
  const [sort, setSort] = useState<OrderFilterParams['sort']>('updatedAt_desc');
  const [page, setPage] = useState(1);
  const pageSize = userPreferences.defaultOrderPageSize;
  const cellPy = userPreferences.tableDensity === 'compact' ? 'py-2' : 'py-3';

  useEffect(() => {
    const paramQ = searchParams.get('q') ?? '';
    setQ(paramQ);
  }, [searchParams]);

  const ordersQ = useQuery({
    queryKey: ['orders', activeUser.id, q, status, sort, page, pageSize],
    queryFn: () =>
      orderService.getOrders(activeUser.id, {
        q,
        status,
        sort,
        page,
        pageSize,
      }),
  });

  function handleSearchChange(val: string) {
    setQ(val);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (val) next.set('q', val);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  }

  const orders = ordersQ.data?.data ?? [];
  const pageMeta = ordersQ.data?.page;

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: 'Orders' }]}
        title="Orders"
        description="Search, filter, and track orders across the nine agreed business statuses and derived progress details."
        actions={
          (hasPermission('order:create') || hasPermission('order:create:on-behalf')) && (
            <Link to="/orders/new">
              <Button size="lg">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Order
              </Button>
            </Link>
          )
        }
      />

      {/* Filter & Search Bar */}
      <div className="mb-5 grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search
            className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={q}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search reference (RGL-...), pharmacy, salesman, or postcode..."
            aria-label="Search orders"
            className="pl-9"
          />
        </div>
        <div className="sm:col-span-3">
          <Select
            aria-label="Filter by order status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as OrderStatus | 'ALL');
              setPage(1);
            }}
          >
            <option value="ALL">All 9 Statuses</option>
            {ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st.replace(/_/g, ' ')}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select
            aria-label="Sort orders"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as OrderFilterParams['sort']);
              setPage(1);
            }}
          >
            <option value="updatedAt_desc">Sort: Recently Updated</option>
            <option value="submittedAt_desc">Sort: Recently Submitted</option>
            <option value="reference_asc">Sort: Reference (A–Z)</option>
            <option value="reference_desc">Sort: Reference (Z–A)</option>
          </Select>
        </div>
      </div>

      {ordersQ.isLoading ? (
        <Skeleton className="h-80 w-full rounded-lg" />
      ) : ordersQ.error ? (
        <ErrorState error={ordersQ.error} onRetry={() => ordersQ.refetch()} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders match your current filters"
          description="Adjust the status filter or search query, or capture a new order."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQ('');
                setStatus('ALL');
                setPage(1);
              }}
            >
              Clear Filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop Responsive Table */}
          <div className="hidden md:block rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status & Detail</th>
                    <th className="px-4 py-3 text-right">Lines / Units</th>
                    <th className="px-4 py-3">Salesman</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {orders.map((order) => {
                    const totalUnits = order.lines.reduce((sum, l) => sum + l.quantity, 0);
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className={`px-4 ${cellPy} font-mono text-xs font-bold text-[#111827] tabular-nums`}>
                          <Link to={`/orders/${order.id}`} className="hover:text-[#15803D] hover:underline">
                            {order.reference ?? 'DRAFT'}
                          </Link>
                        </td>
                        <td className={`px-4 ${cellPy}`}>
                          <p className="font-semibold text-[#111827]">{order.clientName}</p>
                          <p className="text-xs text-slate-500 font-mono">{order.delivery.postcode || 'No postcode'}</p>
                        </td>
                        <td className={`px-4 ${cellPy} text-xs text-slate-700`}>
                          {order.clientTypeAtSubmission ?? (order.clientLifecycleStatus === 'ACTIVE' ? 'EXISTING' : 'NEW')}
                        </td>
                        <td className={`px-4 ${cellPy}`}>
                          <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                        </td>
                        <td className={`px-4 ${cellPy} text-right font-mono text-xs tabular-nums text-slate-700`}>
                          {order.lines.length} / {totalUnits}
                        </td>
                        <td className={`px-4 ${cellPy} text-xs text-slate-700`}>{order.salesmanName}</td>
                        <td className={`px-4 ${cellPy} font-mono text-xs text-slate-600 tabular-nums`}>
                          {formatDateTime(order.updatedAt)}
                        </td>
                        <td className={`px-4 ${cellPy} text-right`}>
                          <Link to={`/orders/${order.id}`}>
                            <Button variant="secondary" size="sm">
                              Inspect
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {orders.map((order) => (
              <Link
                key={order.id}
                to={`/orders/${order.id}`}
                className="block rounded-lg border border-slate-200 bg-white p-4 active:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#111827]">
                      {order.reference ?? 'DRAFT'}
                    </p>
                    <p className="text-sm font-bold text-[#111827] mt-0.5">{order.clientName}</p>
                  </div>
                  <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                  <span>{order.lines.length} line(s) · {order.salesmanName}</span>
                  <span className="font-mono">{formatDateTime(order.updatedAt)}</span>
                </div>
              </Link>
            ))}
          </div>

          {/* Accessible Pagination */}
          {pageMeta && pageMeta.totalPages > 1 && (
            <nav
              aria-label="Orders pagination"
              className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700"
            >
              <span className="tabular-nums">
                Page <strong className="text-[#111827]">{pageMeta.number}</strong> of{' '}
                <strong className="text-[#111827]">{pageMeta.totalPages}</strong> ({pageMeta.totalItems} orders)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= pageMeta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
