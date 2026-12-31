import type { Scenario } from '@/src/mock/scenarios/types';

export const warehouseRepick: Scenario = {
  id: 'warehouse-repick',
  title: 'Failed check and re-pick',
  summary: 'A supervisor finds a short pick, sends it back, and passes the second attempt.',
  steps: [
    { role: 'WAREHOUSE_SUPERVISOR', action: 'Open DEMO-0022, enter a lower count on one line and fail the check with a reason.', outcome: 'The order returns to Released (a proposed default, OD-11).', path: '/warehouse/check' },
    { role: 'WAREHOUSE_TEAM', action: 'Open DEMO-0022. Read the reason, then pick it again.', outcome: 'Re-picks come first and show what went wrong.', path: '/warehouse/pick' },
    { role: 'WAREHOUSE_SUPERVISOR', action: 'Count it again and pass the check.', outcome: 'Both attempts stay in the check history.', path: '/warehouse/check' },
    { role: 'WAREHOUSE_TEAM', action: 'Dispatch the order.', outcome: 'It was not available here until the check passed.', path: '/warehouse/dispatch' },
  ],
};
