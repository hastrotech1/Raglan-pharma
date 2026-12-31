import type { Scenario } from '@/src/mock/scenarios/types';

export const rejectedCredit: Scenario = {
  id: 'rejected-credit',
  title: 'New client, rejected',
  summary: 'A rejection shows its reason and who is told.',
  steps: [
    { role: 'CREDIT_CONTROL', action: 'Open the Larkspindle application and record a simulated rejection with a reason.', outcome: 'The order moves to Rejected and stops there.', path: '/credit' },
    { role: 'SALESMAN', action: 'Read the notification.', outcome: 'The salesman sees the reason.', path: '/notifications' },
    { role: 'SALES_ADMIN', action: 'Record the rejection notice.', outcome: 'It is an internal record. Who tells the client is still open (OD-03).', path: '/sales-admin?tab=notices' },
  ],
};
