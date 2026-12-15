import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Plus,
  Clock,
  Package,
  ShieldAlert,
} from 'lucide-react';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import {
  adminService,
  clientFileService,
  clientService,
  creditService,
  invoiceService,
  notificationService,
  orderService,
  salesAdminService,
  warehouseService,
} from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import {
  DonutChart,
  HorizontalBarChart,
  TrendAreaChart,
  VerticalBarChart,
} from '@/src/components/charts/MetricsCharts';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { Button } from '@/src/components/ui/Button';
import { formatDateTime, formatDurationMinutes } from '@/src/lib/utils';
import { ORDER_STATUSES, type OrderSummaryView } from '@/src/types/domain';

function buildOrderDayTrend(orders: OrderSummaryView[]) {
  const buckets = new Map<string, { intake: number; dispatched: number }>();
  for (const ord of orders) {
    const intakeDate = (ord.submittedAt ?? ord.createdAt).slice(0, 10);
    const existing = buckets.get(intakeDate) ?? { intake: 0, dispatched: 0 };
    existing.intake += 1;
    if (ord.status === 'DISPATCHED' || ord.status === 'INVOICED') {
      existing.dispatched += 1;
    }
    buckets.set(intakeDate, existing);
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([iso, counts]) => {
      const d = new Date(`${iso}T00:00:00Z`);
      const label = Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
      return {
        label,
        value: counts.intake,
        secondaryValue: counts.dispatched,
      };
    });
}

function StatCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: 'green' | 'amber' | 'red' | 'neutral';
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="rounded-lg border border-slate-200 bg-white p-4"
    >
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      <p
        className={`mt-1.5 text-2xl font-bold tabular-nums ${
          accent === 'green'
            ? 'text-[#15803D]'
            : accent === 'amber'
              ? 'text-amber-700'
              : accent === 'red'
                ? 'text-[#B91C1C]'
                : 'text-[#111827]'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </motion.div>
  );
}

function SalesmanDashboard({ actorId }: { actorId: string }) {
  const ordersQ = useQuery({
    queryKey: ['orders', actorId, 'dash'],
    queryFn: () => orderService.getOrders(actorId, { pageSize: 50 }),
  });
  const clientsQ = useQuery({
    queryKey: ['clients', actorId, 'dash'],
    queryFn: () => clientService.getClients(actorId),
  });
  const notifQ = useQuery({
    queryKey: ['notifications', actorId],
    queryFn: () => notificationService.getNotifications(actorId),
  });

  if (ordersQ.isLoading || clientsQ.isLoading) {
    return <Skeleton className="h-64 w-full rounded-lg" />;
  }
  if (ordersQ.error) return <ErrorState error={ordersQ.error} />;

  const orders = ordersQ.data?.data ?? [];
  const drafts = orders.filter((o) => o.status === 'DRAFT');
  const submitted = orders.filter((o) => o.status !== 'DRAFT').slice(0, 6);
  const clients = clientsQ.data ?? [];
  const unread = (notifQ.data ?? []).filter((n) => !n.readAt).length;

  const draftCount = drafts.length;
  const reviewCount = orders.filter(
    (o) => o.status === 'SUBMITTED' || o.status === 'PENDING_CREDIT_APPROVAL',
  ).length;
  const warehouseCount = orders.filter(
    (o) => o.status === 'RELEASED' || o.status === 'PICKED' || o.status === 'CHECKED',
  ).length;
  const completedCount = orders.filter(
    (o) => o.status === 'DISPATCHED' || o.status === 'INVOICED',
  ).length;
  const rejectedCount = orders.filter((o) => o.status === 'REJECTED').length;

  const clientVolumeMap = new Map<string, number>();
  for (const o of orders) {
    clientVolumeMap.set(o.clientName, (clientVolumeMap.get(o.clientName) ?? 0) + 1);
  }
  const clientVolumeBars = Array.from(clientVolumeMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({
      label: name,
      value: count,
      color: '#15803D',
      meta: count === 1 ? '1 order' : `${count} orders`,
    }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="My Orders" value={orders.length} hint="Scoped to your allocation" />
        <StatCard label="Draft Orders" value={drafts.length} hint="Ready to edit & submit" accent={drafts.length > 0 ? 'amber' : 'neutral'} />
        <StatCard label="Allocated Clients" value={clients.length} hint="Active & prospect pharmacies" accent="green" />
        <StatCard label="Unread Notices" value={unread} hint="Credit & status alerts" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">My Orders by Workflow Stage</h2>
          <DonutChart
            centerValue={orders.length}
            centerLabel="Total Orders"
            ariaLabel="Salesman orders by workflow stage"
            segments={[
              { label: 'Completed / Invoiced', value: completedCount, color: '#15803D' },
              { label: 'In Warehouse', value: warehouseCount, color: '#22C55E' },
              { label: 'Review & Credit', value: reviewCount, color: '#D97706' },
              { label: 'Drafts', value: draftCount, color: '#64748B' },
              { label: 'Rejected', value: rejectedCount, color: '#B91C1C' },
            ]}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Order Activity by Client</h2>
          <HorizontalBarChart
            data={clientVolumeBars}
            emptyMessage="Submit orders for your allocated pharmacies to view client volume."
          />
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Recent Orders & Progress</h2>
            <Link to="/orders" className="text-xs font-semibold text-[#15803D] hover:underline">
              View all orders
            </Link>
          </div>
          {submitted.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No submitted orders yet"
                description="Capture an order for an existing pharmacy or new prospect to watch it move through the workflow."
                action={
                  <Link to="/orders/new">
                    <Button size="sm">Create Order</Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {submitted.map((order) => (
                <Link
                  key={order.id}
                  to={`/orders/${order.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#111827] tabular-nums">
                        {order.reference ?? 'DRAFT'}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-sm font-semibold text-[#111827] truncate">
                        {order.clientName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {order.lines.length} line(s) · Submitted {formatDateTime(order.submittedAt)}
                    </p>
                  </div>
                  <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white flex flex-col">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Drafts & Quick Start</h2>
            <Link to="/clients" className="text-xs font-semibold text-[#15803D] hover:underline">
              Clients
            </Link>
          </div>
          <div className="p-4 space-y-3 flex-1">
            {drafts.length === 0 ? (
              <p className="text-xs text-slate-600">No saved drafts at the moment.</p>
            ) : (
              drafts.map((d) => (
                <div key={d.id} className="rounded-md border border-slate-200 p-3 bg-slate-50/60">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#111827] truncate">
                      {d.clientName}
                    </p>
                    <span className="text-[11px] font-mono text-slate-500">v{d.version}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {d.lines.length} item(s) · Updated {formatDateTime(d.updatedAt)}
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <Link to={`/orders/${d.id}/edit`} className="flex-1">
                      <Button variant="secondary" size="sm" className="w-full">
                        Edit Draft
                      </Button>
                    </Link>
                    <Link to={`/orders/${d.id}`} className="flex-1">
                      <Button variant="primary" size="sm" className="w-full">
                        Review & Submit
                      </Button>
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function SalesAdminDashboard({ actorId }: { actorId: string }) {
  const reviewsQ = useQuery({
    queryKey: ['sales-admin-reviews', actorId],
    queryFn: () => salesAdminService.getAccountReviews(actorId),
  });
  const rejectionsQ = useQuery({
    queryKey: ['sales-admin-rejections', actorId],
    queryFn: () => salesAdminService.getPendingRejections(actorId),
  });
  const ordersQ = useQuery({
    queryKey: ['orders', actorId, 'admin-dash'],
    queryFn: () => orderService.getOrders(actorId, { pageSize: 10 }),
  });

  if (reviewsQ.isLoading || rejectionsQ.isLoading) {
    return <Skeleton className="h-64 w-full rounded-lg" />;
  }

  const reviews = reviewsQ.data ?? [];
  const awaitingReview = reviews.filter((r) => r.review.status === 'OPEN');
  const heldOrders = reviews.filter((r) => r.review.status === 'HELD');
  const rejections = rejectionsQ.data ?? [];

  const trackedOrders = ordersQ.data?.data ?? [];
  const statusBarData = [
    { label: 'Submitted', value: trackedOrders.filter((o) => o.status === 'SUBMITTED').length, color: '#D97706' },
    { label: 'Credit', value: trackedOrders.filter((o) => o.status === 'PENDING_CREDIT_APPROVAL').length, color: '#F59E0B' },
    { label: 'Released', value: trackedOrders.filter((o) => o.status === 'RELEASED').length, color: '#15803D' },
    { label: 'Dispatched', value: trackedOrders.filter((o) => o.status === 'DISPATCHED').length, color: '#16A34A' },
    { label: 'Invoiced', value: trackedOrders.filter((o) => o.status === 'INVOICED').length, color: '#166534' },
    { label: 'Rejected', value: trackedOrders.filter((o) => o.status === 'REJECTED').length, color: '#B91C1C' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Awaiting Account Review" value={awaitingReview.length} hint="Flagged existing accounts" accent={awaitingReview.length > 0 ? 'amber' : 'neutral'} />
        <StatCard label="Orders Currently Held" value={heldOrders.length} hint="Pending clearance" accent={heldOrders.length > 0 ? 'red' : 'neutral'} />
        <StatCard label="Rejection Notices Pending" value={rejections.length} hint="Standard notices to issue" />
        <StatCard label="Total Tracked Orders" value={ordersQ.data?.page.totalItems ?? 0} hint="All visible orders" accent="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Exception & Notice Queue Mix</h2>
          <DonutChart
            centerValue={awaitingReview.length + heldOrders.length + rejections.length}
            centerLabel="Queue Tasks"
            ariaLabel="Sales administration queue mix"
            segments={[
              { label: 'Open Account Reviews', value: awaitingReview.length, color: '#D97706' },
              { label: 'Held Orders', value: heldOrders.length, color: '#B91C1C' },
              { label: 'Pending Rejection Notices', value: rejections.length, color: '#15803D' },
            ]}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Tracked Orders by Status</h2>
          <VerticalBarChart
            data={statusBarData}
            height={190}
            ariaLabel="Sales administration tracked orders by status"
          />
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Account Reviews & Held Orders</h2>
            <Link to="/sales-admin" className="text-xs font-semibold text-[#15803D] hover:underline">
              Open queue
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {reviews.length === 0 ? (
              <div className="p-5 text-xs text-slate-600">No orders currently flagged or held.</div>
            ) : (
              reviews.map(({ order, review, isStale }) => (
                <Link
                  key={review.id}
                  to="/sales-admin"
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">
                      <span className="font-mono text-xs mr-2">{order.reference}</span>
                      {order.clientName}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {review.flagReason}
                      {isStale ? ' · Stale Hold (>24h)' : ''}
                    </p>
                  </div>
                  <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Rejection Notices Queue</h2>
            <Link to="/sales-admin" className="text-xs font-semibold text-[#15803D] hover:underline">
              Issue notices
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {rejections.length === 0 ? (
              <div className="p-5 text-xs text-slate-600">No pending rejection notices.</div>
            ) : (
              rejections.map(({ order, assessment }) => (
                <Link
                  key={order.id}
                  to="/sales-admin"
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">
                      <span className="font-mono text-xs mr-2">{order.reference}</span>
                      {order.clientName}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {assessment.reasonCode} · Decided {formatDateTime(assessment.decidedAt)}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function CreditControlDashboard({ actorId }: { actorId: string }) {
  const queueQ = useQuery({
    queryKey: ['credit-queue', actorId],
    queryFn: () => creditService.getCreditQueue(actorId),
  });
  const historyQ = useQuery({
    queryKey: ['credit-history', actorId],
    queryFn: () => creditService.getCreditHistory(actorId),
  });

  if (queueQ.isLoading || historyQ.isLoading) return <Skeleton className="h-64 w-full rounded-lg" />;

  const queue = queueQ.data ?? [];
  const history = historyQ.data ?? [];
  const approvedCount = history.filter((h) => h.assessment.decision === 'APPROVED').length;
  const rejectedCount = history.filter((h) => h.assessment.decision === 'REJECTED').length;

  const reasonMap = new Map<string, { label: string; count: number; color: string }>();
  for (const item of history) {
    const code = item.assessment.reasonCode || 'CR-00';
    const curr = reasonMap.get(code) ?? {
      label: code,
      count: 0,
      color: item.assessment.decision === 'APPROVED' ? '#15803D' : '#B91C1C',
    };
    curr.count += 1;
    reasonMap.set(code, curr);
  }
  const reasonBars = Array.from(reasonMap.values()).map((r) => ({
    label: `Reason ${r.label}`,
    value: r.count,
    color: r.color,
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Pending Credit Applications" value={queue.length} hint="Ordered oldest first" accent={queue.length > 0 ? 'amber' : 'neutral'} />
        <StatCard label="Approved Applications" value={approvedCount} hint="Routed to Sales Ledger client file" accent="green" />
        <StatCard label="Rejected Applications" value={rejectedCount} hint="Routed for rejection notice" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Credit Decision Outcomes</h2>
          <DonutChart
            centerValue={queue.length + approvedCount + rejectedCount}
            centerLabel="Applications"
            ariaLabel="Credit control outcomes chart"
            segments={[
              { label: 'Approved', value: approvedCount, color: '#15803D' },
              { label: 'Pending Decision', value: queue.length, color: '#D97706' },
              { label: 'Rejected', value: rejectedCount, color: '#B91C1C' },
            ]}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Decisions by Reason Code</h2>
          <HorizontalBarChart
            data={reasonBars}
            emptyMessage="Record credit decisions to view reason code trends."
          />
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">Applications Awaiting Decision</h2>
          <Link to="/credit" className="text-xs font-semibold text-[#15803D] hover:underline">
            Open Credit Workbench
          </Link>
        </div>
        {queue.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No pending credit applications"
              description="Submit a new-client order as Salesman to trigger a new credit review task here."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {queue.map((order) => (
              <div key={order.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-sm font-bold text-[#111827]">
                    <span className="font-mono text-xs mr-2">{order.reference}</span>
                    {order.clientName}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Salesman: {order.salesmanName} · Submitted {formatDateTime(order.submittedAt)} · {order.lines.length} line(s)
                  </p>
                </div>
                <Link to="/credit">
                  <Button size="sm">Review Application</Button>
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SalesLedgerDashboard({ actorId }: { actorId: string }) {
  const filesQ = useQuery({
    queryKey: ['pending-client-files', actorId],
    queryFn: () => clientFileService.getPendingClientFiles(actorId),
  });
  const awaitingInvQ = useQuery({
    queryKey: ['awaiting-invoices', actorId],
    queryFn: () => invoiceService.getDispatchAwaitingInvoice(actorId),
  });
  const invoicesQ = useQuery({
    queryKey: ['invoices', actorId],
    queryFn: () => invoiceService.getInvoices(actorId),
  });

  if (filesQ.isLoading || awaitingInvQ.isLoading) return <Skeleton className="h-64 w-full rounded-lg" />;

  const pendingFiles = filesQ.data ?? [];
  const awaitingInv = awaitingInvQ.data ?? [];
  const invoices = invoicesQ.data ?? [];

  const invoiceValueBars = invoices.slice(0, 5).map((inv) => ({
    label: `${inv.invoiceNumber} · ${inv.billTo.clientName}`,
    value: Number.parseFloat(inv.total) || 0,
    color: '#15803D',
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Incomplete Client Files" value={pendingFiles.length} hint="Blocking warehouse release" accent={pendingFiles.length > 0 ? 'amber' : 'neutral'} />
        <StatCard label="Dispatched Awaiting Invoice" value={awaitingInv.length} hint="Ready for invoice generation" accent="green" />
        <StatCard label="Issued Invoices" value={invoices.length} hint="Sales ledger billing records" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Sales Ledger Task Distribution</h2>
          <DonutChart
            centerValue={pendingFiles.length + awaitingInv.length + invoices.length}
            centerLabel="Records"
            ariaLabel="Sales ledger task distribution"
            segments={[
              { label: 'Issued Invoices', value: invoices.length, color: '#15803D' },
              { label: 'Awaiting Invoice', value: awaitingInv.length, color: '#22C55E' },
              { label: 'Incomplete Client Files', value: pendingFiles.length, color: '#D97706' },
            ]}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Recent Invoice Values (GBP)</h2>
          <HorizontalBarChart
            data={invoiceValueBars}
            valueFormatter={(v) => `£${v.toFixed(2)}`}
            emptyMessage="Generate invoices from dispatched orders to view billing values."
          />
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Client Files Awaiting Completion</h2>
            <Link to="/client-files" className="text-xs font-semibold text-[#15803D] hover:underline">
              Complete files
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {pendingFiles.length === 0 ? (
              <p className="p-5 text-xs text-slate-600">All approved new-client files are complete.</p>
            ) : (
              pendingFiles.map(({ order, client }) => (
                <Link key={order.id} to="/client-files" className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">{client.name}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Order {order.reference} · Credit approved
                    </p>
                  </div>
                  <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Invoicing Queue</h2>
            <Link to="/invoices" className="text-xs font-semibold text-[#15803D] hover:underline">
              Open Invoicing
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {awaitingInv.length === 0 ? (
              <p className="p-5 text-xs text-slate-600">No dispatched orders awaiting invoicing.</p>
            ) : (
              awaitingInv.map(({ order, dispatch }) => (
                <Link key={order.id} to="/invoices" className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50">
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      <span className="font-mono text-xs mr-2">{order.reference}</span>
                      {order.clientName}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Dispatch {dispatch.dispatchReference} · {formatDateTime(dispatch.dispatchedAt)}
                    </p>
                  </div>
                  <StatusBadge status={order.status} statusDetail={order.statusDetail} showDetail />
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function WarehouseTeamDashboard({ actorId }: { actorId: string }) {
  const pickQ = useQuery({
    queryKey: ['warehouse-pick-queue', actorId],
    queryFn: () => warehouseService.getPickQueue(actorId),
  });
  const dispatchQ = useQuery({
    queryKey: ['warehouse-dispatch-queue', actorId],
    queryFn: () => warehouseService.getDispatchQueue(actorId),
  });
  const pickedQ = useQuery({
    queryKey: ['orders', actorId, 'picked-wait'],
    queryFn: () => orderService.getOrders(actorId, { status: 'PICKED' }),
  });

  if (pickQ.isLoading || dispatchQ.isLoading) return <Skeleton className="h-64 w-full rounded-lg" />;

  const picks = pickQ.data ?? [];
  const repicks = picks.filter((p) => p.isRepick);
  const freshPicks = picks.filter((p) => !p.isRepick);
  const dispatches = dispatchQ.data ?? [];
  const awaitingCheck = pickedQ.data?.page.totalItems ?? 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Re-Pick Tasks" value={repicks.length} hint="Priority failed-check returns" accent={repicks.length > 0 ? 'red' : 'neutral'} />
        <StatCard label="Orders Ready to Pick" value={freshPicks.length} hint="Released pick lists" accent="green" />
        <StatCard label="Awaiting Supervisor Check" value={awaitingCheck} hint="Requires supervisor PASS" />
        <StatCard label="Ready for Dispatch" value={dispatches.length} hint="Checked PASS by supervisor" accent="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Warehouse Floor Workload</h2>
          <VerticalBarChart
            height={190}
            ariaLabel="Warehouse floor workload by stage"
            data={[
              { label: 'Priority Re-Picks', shortLabel: 'Re-Picks', value: repicks.length, color: '#B91C1C' },
              { label: 'Standard Picks', shortLabel: 'To Pick', value: freshPicks.length, color: '#15803D' },
              { label: 'Awaiting Check', shortLabel: 'Picked', value: awaitingCheck, color: '#D97706' },
              { label: 'Dispatch Ready', shortLabel: 'Checked', value: dispatches.length, color: '#16A34A' },
            ]}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Fulfilment Queue Share</h2>
          <DonutChart
            centerValue={repicks.length + freshPicks.length + awaitingCheck + dispatches.length}
            centerLabel="Active Queue"
            ariaLabel="Warehouse fulfilment share"
            segments={[
              { label: 'Ready to Pick', value: freshPicks.length, color: '#15803D' },
              { label: 'Dispatch Ready', value: dispatches.length, color: '#22C55E' },
              { label: 'Awaiting Check', value: awaitingCheck, color: '#D97706' },
              { label: 'Priority Re-Pick', value: repicks.length, color: '#B91C1C' },
            ]}
          />
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Active Pick & Re-Pick Queue</h2>
            <Link to="/warehouse/pick" className="text-xs font-semibold text-[#15803D] hover:underline">
              Open Picking Bench
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {picks.length === 0 ? (
              <p className="p-5 text-xs text-slate-600">No released orders waiting to be picked.</p>
            ) : (
              picks.map(({ order, pickList, isRepick }) => (
                <div key={order.id} className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111827]">
                      <span className="font-mono text-xs mr-2">{order.reference}</span>
                      {order.clientName}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {pickList?.reference} · {order.lines.length} line(s) · {isRepick ? 'RE-PICK REQUIRED' : 'Standard Pick'}
                    </p>
                  </div>
                  <Link to="/warehouse/pick">
                    <Button size="touch" variant={isRepick ? 'outlineDanger' : 'primary'}>
                      {isRepick ? 'Re-Pick' : 'Pick Order'}
                    </Button>
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#111827]">Dispatch-Ready Orders (Checked PASS)</h2>
            <Link to="/warehouse/dispatch" className="text-xs font-semibold text-[#15803D] hover:underline">
              Open Dispatch
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {dispatches.length === 0 ? (
              <p className="p-5 text-xs text-slate-600">No verified orders ready for dispatch.</p>
            ) : (
              dispatches.map(({ order, latestCheck }) => (
                <div key={order.id} className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111827]">
                      <span className="font-mono text-xs mr-2">{order.reference}</span>
                      {order.clientName}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Verified PASS by {latestCheck.checkedByName}
                    </p>
                  </div>
                  <Link to="/warehouse/dispatch">
                    <Button size="touch">Dispatch</Button>
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function WarehouseSupervisorDashboard({ actorId }: { actorId: string }) {
  const checkQ = useQuery({
    queryKey: ['warehouse-check-queue', actorId],
    queryFn: () => warehouseService.getCheckQueue(actorId),
  });
  const historyQ = useQuery({
    queryKey: ['warehouse-check-history', actorId],
    queryFn: () => warehouseService.getCheckHistory(actorId),
  });
  const pickQ = useQuery({
    queryKey: ['warehouse-pick-queue', actorId],
    queryFn: () => orderService.getOrders(actorId, { status: 'RELEASED' }),
  });

  if (checkQ.isLoading || historyQ.isLoading) return <Skeleton className="h-64 w-full rounded-lg" />;

  const checksPending = checkQ.data ?? [];
  const history = historyQ.data ?? [];
  const failedHistory = history.filter((h) => h.check.result === 'FAIL');
  const repickQueueCount = (pickQ.data?.data ?? []).filter((o) => o.pickAttempt > 0).length;

  const passedChecks = history.length - failedHistory.length;
  const checkOutcomeBars = [
    { label: 'Verification Passed (Released to Dispatch)', value: passedChecks, color: '#15803D' },
    { label: 'Failed Verification (Returned for Re-Pick)', value: failedHistory.length, color: '#B91C1C' },
    { label: 'Pending Supervisor Verification', value: checksPending.length, color: '#D97706' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Awaiting Verification" value={checksPending.length} hint="Picked orders needing check" accent={checksPending.length > 0 ? 'amber' : 'neutral'} />
        <StatCard label="Active Re-Pick Queue" value={repickQueueCount} hint="Returned after failed check" accent={repickQueueCount > 0 ? 'red' : 'neutral'} />
        <StatCard label="Passed Checks" value={passedChecks} hint="Verified accurate" accent="green" />
        <StatCard label="Failed Checks Recorded" value={failedHistory.length} hint="Discrepancies logged" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Verification Quality Split</h2>
          <DonutChart
            centerValue={history.length + checksPending.length}
            centerLabel="Total Checks"
            ariaLabel="Supervisor verification quality split"
            segments={[
              { label: 'Passed Checks', value: passedChecks, color: '#15803D' },
              { label: 'Awaiting Check', value: checksPending.length, color: '#D97706' },
              { label: 'Failed Checks', value: failedHistory.length, color: '#B91C1C' },
            ]}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Check Volume Comparison</h2>
          <HorizontalBarChart data={checkOutcomeBars} />
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">Orders Awaiting Supervisor Check</h2>
          <Link to="/warehouse/check" className="text-xs font-semibold text-[#15803D] hover:underline">
            Open Verification Desk
          </Link>
        </div>
        <div className="divide-y divide-slate-200">
          {checksPending.length === 0 ? (
            <p className="p-5 text-xs text-slate-600">No picked orders awaiting verification.</p>
          ) : (
            checksPending.map(({ order, latestPick }) => (
              <div key={order.id} className="flex items-center justify-between gap-4 px-5 py-4">
                <div>
                  <p className="text-sm font-bold text-[#111827]">
                    <span className="font-mono text-xs mr-2">{order.reference}</span>
                    {order.clientName}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Pick #{latestPick.attempt} by {latestPick.pickedByName} · {formatDateTime(latestPick.pickedAt)}
                  </p>
                </div>
                <Link to="/warehouse/check">
                  <Button size="touch">Verify Pick</Button>
                </Link>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function ManagerDashboard({ actorId }: { actorId: string }) {
  const reportQ = useQuery({
    queryKey: ['report-summary', actorId],
    queryFn: () => notificationService.getReportSummary(actorId),
  });
  const ordersQ = useQuery({
    queryKey: ['orders', actorId, 'manager-trend'],
    queryFn: () => orderService.getOrders(actorId, { pageSize: 100 }),
  });
  const notifQ = useQuery({
    queryKey: ['notifications', actorId],
    queryFn: () => notificationService.getNotifications(actorId),
  });

  if (reportQ.isLoading) return <Skeleton className="h-64 w-full rounded-lg" />;
  if (reportQ.error || !reportQ.data) return <ErrorState error={reportQ.error} />;

  const summary = reportQ.data;
  const escalations = (notifQ.data ?? []).filter((n) => n.type === 'WAREHOUSE_ESCALATION');
  const allOrders = ordersQ.data?.data ?? [];
  const trendData = buildOrderDayTrend(allOrders);

  const SHORT_STATUS_LABELS: Record<string, string> = {
    DRAFT: 'Draft',
    SUBMITTED: 'Submitted',
    PENDING_CREDIT_APPROVAL: 'Credit',
    REJECTED: 'Rejected',
    RELEASED: 'Released',
    PICKED: 'Picked',
    CHECKED: 'Checked',
    DISPATCHED: 'Dispatched',
    INVOICED: 'Invoiced',
  };

  const pipelineBars = ORDER_STATUSES.map((st) => ({
    label: st.replace(/_/g, ' '),
    shortLabel: SHORT_STATUS_LABELS[st] ?? st,
    value: summary.byStatus[st],
    color:
      st === 'REJECTED'
        ? '#B91C1C'
        : st === 'PENDING_CREDIT_APPROVAL' || st === 'SUBMITTED'
          ? '#D97706'
          : st === 'DRAFT'
            ? '#64748B'
            : '#15803D',
  }));

  const completedTotal = summary.dispatchedCount + summary.invoicedCount;
  const reviewTotal = summary.byStatus.SUBMITTED + summary.pendingCredit;
  const cycleBars = [
    {
      label: 'Submit → Release Turnaround',
      value: Math.round(summary.avgSubmitToReleaseMinutes ?? 0),
      color: '#15803D',
    },
    {
      label: 'Release → Dispatch Turnaround',
      value: Math.round(summary.avgReleaseToDispatchMinutes ?? 0),
      color: '#16A34A',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Total Orders" value={summary.totalOrders} />
        <StatCard label="Pending Credit" value={summary.pendingCredit} accent={summary.pendingCredit > 0 ? 'amber' : 'neutral'} />
        <StatCard label="In Warehouse" value={summary.awaitingWarehouse} accent="green" />
        <StatCard label="Dispatched" value={summary.dispatchedCount} />
        <StatCard label="Invoiced" value={summary.invoicedCount} accent="green" />
        <StatCard label="Open Tasks" value={summary.openTasksCount} />
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#111827]">Order Pipeline by Status</h2>
            <Link to="/reports" className="text-xs font-semibold text-[#15803D] hover:underline">
              Full Reports
            </Link>
          </div>
          <VerticalBarChart
            data={pipelineBars}
            height={220}
            ariaLabel="Orders across all 9 canonical statuses"
          />
        </section>

        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Operational Stage Mix</h2>
          <DonutChart
            centerValue={summary.totalOrders}
            centerLabel="Total Orders"
            ariaLabel="Order operational stage mix"
            segments={[
              { label: 'Dispatched & Invoiced', value: completedTotal, color: '#15803D' },
              { label: 'In Warehouse', value: summary.awaitingWarehouse, color: '#22C55E' },
              { label: 'Submitted & Credit', value: reviewTotal, color: '#D97706' },
              { label: 'Draft', value: summary.byStatus.DRAFT, color: '#64748B' },
              { label: 'Rejected', value: summary.byStatus.REJECTED, color: '#B91C1C' },
            ]}
          />
        </section>
      </div>

      {/* Trend Line & Cycle-Time Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Order Intake vs Fulfilled Volume</h2>
          <TrendAreaChart
            data={trendData}
            primaryLabel="Orders Submitted"
            secondaryLabel="Dispatched / Invoiced"
            ariaLabel="Daily order intake versus dispatched volume"
          />
        </section>

        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#111827]">Measured Cycle Times & Alerts</h2>
          <HorizontalBarChart
            data={cycleBars}
            valueFormatter={(v) => formatDurationMinutes(v)}
          />

          <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                Submit → Release (Avg)
              </span>
              <span className="font-mono font-bold text-[#111827] tabular-nums">
                {formatDurationMinutes(summary.avgSubmitToReleaseMinutes)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                Release → Dispatch (Avg)
              </span>
              <span className="font-mono font-bold text-[#111827] tabular-nums">
                {formatDurationMinutes(summary.avgReleaseToDispatchMinutes)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                Held Orders
              </span>
              <span className="font-mono font-bold text-[#111827] tabular-nums">
                {summary.heldOrdersCount}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-bold text-[#111827] mb-2">
              Escalation Alerts ({escalations.length})
            </p>
            {escalations.length === 0 ? (
              <p className="text-xs text-slate-500">
                No warehouse escalation alerts triggered. Escalations appear automatically when repeated check failures exceed the configured threshold.
              </p>
            ) : (
              <ul className="space-y-2">
                {escalations.slice(0, 3).map((esc) => (
                  <li key={esc.id} className="rounded border border-red-200 bg-red-50/70 p-2.5 text-xs">
                    <p className="font-semibold text-[#991B1B]">{esc.title}</p>
                    <p className="text-red-900 mt-0.5">{esc.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function SystemAdminDashboard() {
  const usersQ = useQuery({ queryKey: ['admin-users'], queryFn: () => adminService.getUsers() });
  const configQ = useQuery({ queryKey: ['admin-config'], queryFn: () => adminService.getConfig() });
  const auditQ = useQuery({ queryKey: ['admin-audit'], queryFn: () => adminService.getAuditLogs() });

  if (usersQ.isLoading || configQ.isLoading) return <Skeleton className="h-64 w-full rounded-lg" />;

  const users = usersQ.data ?? [];
  const activeUsers = users.filter((u) => u.status === 'ACTIVE').length;
  const config = configQ.data;
  const allLogs = auditQ.data ?? [];
  const logs = allLogs.slice(0, 6);

  const roleCountMap = new Map<string, number>();
  for (const u of users) {
    const role = u.roles[0];
    if (role) {
      roleCountMap.set(role, (roleCountMap.get(role) ?? 0) + 1);
    }
  }
  const roleBars = Array.from(roleCountMap.entries()).map(([role, count]) => ({
    label: ROLE_BY_CODE[role as keyof typeof ROLE_BY_CODE]?.label ?? role,
    shortLabel: ROLE_BY_CODE[role as keyof typeof ROLE_BY_CODE]?.shortLabel ?? role,
    value: count,
    color: '#15803D',
  }));

  const entityAuditBars = [
    { label: 'Order Lifecycle Events', value: allLogs.filter((l) => l.entityType === 'ORDER').length, color: '#15803D' },
    { label: 'Client Account Events', value: allLogs.filter((l) => l.entityType === 'CLIENT').length, color: '#16A34A' },
    { label: 'User & Access Events', value: allLogs.filter((l) => l.entityType === 'USER').length, color: '#0D9488' },
    { label: 'System Config Changes', value: allLogs.filter((l) => l.entityType === 'CONFIG').length, color: '#D97706' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Active Staff Accounts" value={`${activeUsers} / ${users.length}`} hint="Across 8 operational roles" accent="green" />
        <StatCard label="Account Check Policy" value={config?.['workflow.accountCheck.enabled'] ? 'Enabled' : 'Disabled'} hint="Existing-client hold verification" />
        <StatCard label="Audit Log Events" value={allLogs.length} hint="Append-only event stream" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Directory Accounts by Role</h2>
          <VerticalBarChart
            data={roleBars}
            height={190}
            ariaLabel="Staff directory accounts by role"
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-[#111827] mb-4">Audit Events by Entity</h2>
          <HorizontalBarChart data={entityAuditBars} />
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#111827]">Recent Audit Trail</h2>
          <Link to="/admin" className="text-xs font-semibold text-[#15803D] hover:underline">
            Manage Users & Config
          </Link>
        </div>
        <div className="divide-y divide-slate-200">
          {logs.map((entry) => (
            <div key={entry.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 text-xs">
              <div>
                <span className="font-mono font-bold text-[#111827]">{entry.eventType}</span>
                <span className="text-slate-500 ml-2">
                  by {entry.actorDisplayName} · {entry.entityType} {entry.entityId}
                </span>
              </div>
              <span className="font-mono text-slate-500 tabular-nums">{formatDateTime(entry.occurredAt)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  const { activeRole, activeUser } = useSession();
  const roleDef = ROLE_BY_CODE[activeRole];

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: `${roleDef.label} Dashboard` }]}
        title={`${roleDef.label} Workspace`}
        description={`${roleDef.summary} Signed in as ${activeUser.displayName}.`}
        actions={
          (activeRole === 'SALESMAN' || activeRole === 'SALES_ADMIN') ? (
            <Link to="/orders/new">
              <Button size="lg">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {activeRole === 'SALES_ADMIN' ? 'Manual Order' : 'New Order'}
              </Button>
            </Link>
          ) : undefined
        }
      />

      {activeRole === 'SALESMAN' && <SalesmanDashboard actorId={activeUser.id} />}
      {activeRole === 'SALES_ADMIN' && <SalesAdminDashboard actorId={activeUser.id} />}
      {activeRole === 'CREDIT_CONTROL' && <CreditControlDashboard actorId={activeUser.id} />}
      {activeRole === 'SALES_LEDGER' && <SalesLedgerDashboard actorId={activeUser.id} />}
      {activeRole === 'WAREHOUSE_TEAM' && <WarehouseTeamDashboard actorId={activeUser.id} />}
      {activeRole === 'WAREHOUSE_SUPERVISOR' && <WarehouseSupervisorDashboard actorId={activeUser.id} />}
      {activeRole === 'MANAGER' && <ManagerDashboard actorId={activeUser.id} />}
      {activeRole === 'SYSTEM_ADMIN' && <SystemAdminDashboard />}
    </div>
  );
}
