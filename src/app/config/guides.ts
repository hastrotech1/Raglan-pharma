import type { RoleCode } from '@/src/types/domain';

export interface GuideStep {
  /** What to do, as an instruction. */
  action: string;
  /** What happens next. */
  outcome: string;
  path: string;
}

export interface Guide {
  id: string;
  title: string;
  summary: string;
  steps: [GuideStep, ...GuideStep[]];
}

/** Each role's own guides. They work on live records, and never switch role or reset anything. */
export const GUIDES: Record<RoleCode, Guide[]> = {
  SALESMAN: [
    {
      id: 'sales-order',
      title: 'Place an order',
      summary: 'For one of your existing clients',
      steps: [
        { path: '/orders/new', action: 'Choose a client, add products, then review and submit the order.', outcome: 'If the client has no account flag, the order goes straight to the warehouse.' },
        { path: '/orders', action: 'Open your order. You can change or cancel it until picking starts.', outcome: 'Every step shows who did it and when.' },
      ],
    },
    {
      id: 'sales-new-client',
      title: 'Order for a new client',
      summary: 'The first order waits for Credit Control',
      steps: [
        { path: '/orders/new', action: 'Choose "New client", enter their details, add a product and submit.', outcome: 'The order waits at Pending credit approval.' },
        { path: '/notifications', action: 'Look here for news of the order.', outcome: 'If Credit Control rejects it, you see the reason.' },
      ],
    },
  ],
  SALES_ADMIN: [
    {
      id: 'admin-assign',
      title: 'Assign clients',
      summary: 'Give a salesman their clients',
      steps: [{ path: '/clients', action: 'Tick the clients, choose a salesman and press Assign.', outcome: 'The salesman sees those clients and their submitted orders at once.' }],
    },
    {
      id: 'admin-review',
      title: 'Review a flagged order',
      summary: 'Release it or keep it on hold',
      steps: [
        { path: '/sales-admin', action: 'Open an order, then release it or keep it on hold with a reason.', outcome: 'A released order goes to the picking queue. A held order stays here.' },
        { path: '/orders?status=RELEASED', action: 'Find the orders you released.', outcome: 'The warehouse can see them now.' },
      ],
    },
    {
      id: 'admin-notice',
      title: 'Record a rejection notice',
      summary: 'After Credit Control rejects a client',
      steps: [{ path: '/sales-admin?tab=notices', action: 'Choose "Record notice" beside an order and add a note if you need one.', outcome: 'The task closes and the salesman is told in the app. Nothing is sent to the client.' }],
    },
    {
      id: 'admin-paper',
      title: 'Enter a paper order',
      summary: 'On behalf of a salesman',
      steps: [{ path: '/orders/new', action: 'Choose the salesman, enter the form number, then complete the order.', outcome: "The order is recorded in the salesman's name." }],
    },
  ],
  CREDIT_CONTROL: [
    {
      id: 'credit-decision',
      title: 'Decide an application',
      summary: 'Approve or reject a new client',
      steps: [
        { path: '/credit', action: 'Open an application, read the details, then approve or reject it with a reason.', outcome: 'An approval goes to Sales Ledger for the client file. A rejection stops the order.' },
        { path: '/credit?tab=history', action: 'Check your decision in the history.', outcome: 'It shows your name, the reason and the time.' },
      ],
    },
  ],
  SALES_LEDGER: [
    {
      id: 'ledger-file',
      title: 'Complete a client file',
      summary: 'The last step before a first order is released',
      steps: [
        { path: '/client-files', action: 'Open a file, check the copied details, tick the confirmation and complete it.', outcome: 'The client becomes active and the order is released.' },
        { path: '/client-files?tab=all', action: 'Find the completed file.', outcome: 'It shows the new account number and who completed it.' },
      ],
    },
    {
      id: 'ledger-invoice',
      title: 'Produce an invoice',
      summary: 'For an order that has been dispatched',
      steps: [
        { path: '/invoices', action: 'Choose "Produce invoice" beside a dispatched order.', outcome: 'The invoice opens when it is ready.' },
        { path: '/invoices?tab=all', action: 'Open any invoice to read or print it.', outcome: 'Invoices are not sent to clients from here.' },
      ],
    },
  ],
  WAREHOUSE_TEAM: [
    {
      id: 'warehouse-pick',
      title: 'Pick an order',
      summary: 'Re-picks come first',
      steps: [
        { path: '/warehouse/pick', action: 'Open an order, enter what you picked and confirm.', outcome: 'The order waits for a supervisor to check it.' },
        { path: '/orders?status=PICKED', action: 'Find the order among those waiting for a check.', outcome: 'If the check fails, it returns to Picking with the reason.' },
      ],
    },
    {
      id: 'warehouse-dispatch',
      title: 'Dispatch an order',
      summary: 'Once a supervisor has passed it',
      steps: [{ path: '/warehouse/dispatch', action: 'Choose "Dispatch", check the address and confirm.', outcome: 'Sales Ledger can then produce the invoice.' }],
    },
  ],
  WAREHOUSE_SUPERVISOR: [
    {
      id: 'supervisor-stock',
      title: 'Record stock',
      summary: 'Deliveries and counts',
      steps: [{ path: '/products', action: 'Choose "Stock" beside a product and enter what arrived or what you counted.', outcome: 'Back orders that the stock covers are released.' }],
    },
    {
      id: 'supervisor-check',
      title: 'Check a pick',
      summary: 'Pass it or send it back',
      steps: [
        { path: '/warehouse/check', action: 'Open an order, count each product and enter what you find.', outcome: 'It passes only if every count matches. Otherwise, fail it and say what was wrong.' },
        { path: '/warehouse/check?tab=history', action: 'Review the check history.', outcome: 'Every attempt stays on record.' },
      ],
    },
  ],
  MANAGER: [
    {
      id: 'manager-review',
      title: 'Review the operation',
      summary: 'Volumes, delays and failed checks',
      steps: [
        { path: '/reports', action: 'Read the order volumes, waiting times and failed checks.', outcome: 'The figures come from the orders in the system.' },
        { path: '/orders?status=SUBMITTED', action: 'See which orders are waiting for a review.', outcome: 'Open one to see who has it and why.' },
        { path: '/invoices?tab=all', action: 'Look through the invoices.', outcome: 'You can read them. Sales Ledger produces them.' },
      ],
    },
  ],
  SYSTEM_ADMIN: [
    {
      id: 'system-users',
      title: 'Manage users',
      summary: 'Roles and access',
      steps: [
        { path: '/admin', action: 'Choose "Add user", or open "Actions" beside someone to edit, disable or delete them.', outcome: 'You cannot change your own account.' },
        { path: '/admin?tab=permissions', action: 'Choose "Manage permissions" beside someone, or tick several people to change them together.', outcome: "Each person starts with their role's permissions. Changes apply at once." },
        { path: '/admin?tab=audit', action: 'Find your change in the audit log.', outcome: 'It shows who changed what, and when.' },
      ],
    },
    {
      id: 'system-settings',
      title: 'Change workflow settings',
      summary: 'Account checks, alerts and currency',
      steps: [{ path: '/admin?tab=config', action: 'Change a setting.', outcome: 'It applies at once and is recorded in the audit log.' }],
    },
  ],
};
