import type { Scenario } from '@/src/mock/scenarios/types';

export const newClient: Scenario = {
  id: 'new-client',
  title: 'New client, approved',
  summary: 'A first order waits for a credit decision and a client file before the warehouse sees it.',
  steps: [
    { role: 'SALESMAN', action: 'Choose "New client", enter fictional details, add a product and submit.', outcome: 'The order stops at Pending credit approval.', path: '/orders/new' },
    { role: 'CREDIT_CONTROL', action: 'Open the application and record a simulated approval.', outcome: 'The order still is not released. Sales Ledger gets a task.', path: '/credit' },
    { role: 'SALES_LEDGER', action: 'Check the copied details, tick the confirmation and complete the client file.', outcome: 'Both conditions are met, so the order is released and the client becomes active.', path: '/client-files' },
    { role: 'WAREHOUSE_TEAM', action: 'Find the order in the picking queue.', outcome: 'The warehouse sees it only now.', path: '/warehouse/pick' },
  ],
};
