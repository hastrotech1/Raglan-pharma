import { seedClients } from '@/src/mock/data/clients';
import { buildCompletedOrders } from '@/src/mock/data/completed-orders';
import { seedAccountReviews, seedClientFiles, seedCreditAssessments } from '@/src/mock/data/credit';
import { deriveHistory } from '@/src/mock/data/history';
import { seedInvoiceAttempts, seedInvoices } from '@/src/mock/data/invoices';
import { seedNotifications } from '@/src/mock/data/notifications';
import { seedOrders } from '@/src/mock/data/orders';
import { seedProducts } from '@/src/mock/data/products';
import { seedConfig, seedReasonCodes } from '@/src/mock/data/reference';
import { seedTasks } from '@/src/mock/data/tasks';
import { seedUsers } from '@/src/mock/data/users';
import { seedChecks, seedDispatches, seedPickLists, seedPicks } from '@/src/mock/data/warehouse';
import type { MockDatabaseState } from '@/src/mock/types/database';

export const CLOCK_START = '2026-12-14T09:00:00.000Z';

/** A fresh copy of the built-in dataset. Same input, same output, every time. */
export function createSeedState(): MockDatabaseState {
  const completed = buildCompletedOrders();
  const state: MockDatabaseState = structuredClone({
    clock: CLOCK_START,
    users: seedUsers,
    clients: seedClients,
    products: seedProducts,
    orders: [...seedOrders, ...completed.orders],
    statusHistory: [],
    tasks: seedTasks,
    creditAssessments: seedCreditAssessments,
    rejectionNotices: [],
    accountReviews: seedAccountReviews,
    clientFiles: seedClientFiles,
    pickLists: [...seedPickLists, ...completed.pickLists],
    picks: [...seedPicks, ...completed.picks],
    checks: [...seedChecks, ...completed.checks],
    dispatches: [...seedDispatches, ...completed.dispatches],
    invoices: [...seedInvoices, ...completed.invoices],
    invoiceAttempts: seedInvoiceAttempts,
    notifications: seedNotifications,
    auditLogs: [],
    reasonCodes: seedReasonCodes,
    config: seedConfig,
    credentials: {},
    passwordResets: [],
    onboarding: { adminSignUpOpen: true, emailDomain: null },
    sequences: { order: 29, pickList: 24, dispatch: 20, invoice: 19, account: 10610, audit: 1, record: 1 },
  });
  const { statusHistory, auditLogs } = deriveHistory(state);
  state.statusHistory = statusHistory;
  state.auditLogs = auditLogs;
  state.sequences.audit = auditLogs.length + 1;
  return state;
}
