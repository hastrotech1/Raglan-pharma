import { loadState } from '@/src/mock/store/database';
import { request } from '@/src/mock/store/network';
import { getActor, requirePermission } from '@/src/mock/services/rules';
import type { ReportService } from '@/src/services/contracts';
import { ORDER_STATUSES, type OrderStatus, type WorkflowTaskType } from '@/src/types/domain';

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const minutesBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 60_000;
const average = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

export const reportsMock: ReportService = {
  async getReportSummary(actorId) {
    await request();
    const state = loadState();
    requirePermission(getActor(state, actorId), 'report:read');
    const orders = state.orders.filter((o) => !o.deletedAt);
    const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<OrderStatus, number>;
    for (const order of orders) byStatus[order.status] += 1;

    const toRelease: number[] = [];
    const toDispatch: number[] = [];
    for (const order of orders) {
      // First release only. A failed check also returns an order to RELEASED.
      const release = state.statusHistory.find((h) => h.orderId === order.id && h.toStatus === 'RELEASED');
      const released = release?.occurredAt;
      const dispatched = state.dispatches.find((d) => d.orderId === order.id)?.dispatchedAt;
      if (order.submittedAt && released && release.actorType === 'USER') toRelease.push(minutesBetween(order.submittedAt, released));
      if (released && dispatched) toDispatch.push(minutesBetween(released, dispatched));
    }

    const failures = new Map<string, number>();
    for (const check of state.checks) {
      if (check.result === 'FAIL' && check.reasonCode) failures.set(check.reasonCode, (failures.get(check.reasonCode) ?? 0) + 1);
    }

    const openTasks = state.tasks.filter((t) => t.status === 'OPEN');
    const byType = new Map<WorkflowTaskType, number>();
    for (const task of openTasks) byType.set(task.type, (byType.get(task.type) ?? 0) + 1);

    const days = new Map<string, { value: number; secondaryValue: number }>();
    const count = (iso: string | null | undefined, key: 'value' | 'secondaryValue') => {
      if (!iso) return;
      const day = iso.slice(0, 10);
      const entry = days.get(day) ?? { value: 0, secondaryValue: 0 };
      entry[key] += 1;
      days.set(day, entry);
    };
    for (const order of orders) count(order.submittedAt, 'value');
    for (const dispatch of state.dispatches) count(dispatch.dispatchedAt, 'secondaryValue');

    return {
      totalOrders: orders.length,
      byStatus,
      pendingCredit: byStatus.PENDING_CREDIT_APPROVAL,
      awaitingCreditDecision: byType.get('CREDIT_REVIEW') ?? 0,
      awaitingWarehouse: byStatus.RELEASED + byStatus.PICKED + byStatus.CHECKED,
      dispatchedCount: byStatus.DISPATCHED,
      invoicedCount: byStatus.INVOICED,
      openTasksCount: openTasks.length,
      openTasksByType: [...byType].map(([type, total]) => ({ type, count: total })).sort((a, b) => b.count - a.count),
      cancelledCount: orders.filter((o) => o.cancelled).length,
      heldOrdersCount: orders.filter((o) => o.holdState === 'HELD').length,
      failedChecksTotal: state.checks.filter((c) => c.result === 'FAIL').length,
      checksTotal: state.checks.length,
      avgSubmitToReleaseMinutes: average(toRelease),
      avgReleaseToDispatchMinutes: average(toDispatch),
      checkFailureReasons: [...failures].map(([code, total]) => ({
        code,
        count: total,
        label: state.reasonCodes.find((r) => r.code === code)?.label ?? code,
      })),
      dailyVolume: [...days]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([day, counts]) => ({ label: dayFormat.format(new Date(day)), ...counts })),
    };
  },
};
