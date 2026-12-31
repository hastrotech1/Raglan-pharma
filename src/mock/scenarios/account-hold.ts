import type { Scenario } from '@/src/mock/scenarios/types';

export const accountHold: Scenario = {
  id: 'account-hold',
  title: 'Flagged account and hold',
  summary: 'An order for a flagged client waits for Sales Administration.',
  steps: [
    { role: 'SALESMAN', action: 'Add a product for Thistlewold and submit the order.', outcome: 'It stays at Submitted, because this client carries an illustrative flag (OD-04).', path: '/orders/new?clientId=c-103' },
    { role: 'SALES_ADMIN', action: 'Open the order and keep it on hold with a reason.', outcome: 'On hold is a label, not a tenth status. How orders leave hold is open (OD-10).', path: '/sales-admin' },
    { role: 'SALES_ADMIN', action: 'Review the same order again and release it.', outcome: 'The order moves to Released and the warehouse can see it.', path: '/sales-admin' },
  ],
};
