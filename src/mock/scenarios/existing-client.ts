import type { Scenario } from '@/src/mock/scenarios/types';

export const existingClient: Scenario = {
  id: 'existing-client',
  title: 'Existing client, start to finish',
  summary: 'A straightforward order moves from the salesman to an invoice.',
  steps: [
    { role: 'SALESMAN', action: 'Choose Quillfeather Pharmacy, add two products, review the order and submit it.', outcome: 'The order goes straight to Released, because this client has no flag.', path: '/orders/new?clientId=c-101' },
    { role: 'WAREHOUSE_TEAM', action: 'Open your new order, confirm the quantities and finish the pick.', outcome: 'The order moves to Picked. Dispatch does not offer it yet.', path: '/warehouse/pick' },
    { role: 'WAREHOUSE_SUPERVISOR', action: 'Enter the quantities you count and pass the check.', outcome: 'The order moves to Checked, with your name and the time.', path: '/warehouse/check' },
    { role: 'WAREHOUSE_TEAM', action: 'Dispatch the order.', outcome: 'Only checked orders are listed here.', path: '/warehouse/dispatch' },
    { role: 'SALES_LEDGER', action: 'Produce the mock invoice and open it.', outcome: 'The invoice shows placeholder prices and no tax.', path: '/invoices' },
    { role: 'SALESMAN', action: 'Open the order and read its timeline.', outcome: 'Every step shows who did it and when.', path: '/orders' },
  ],
};
