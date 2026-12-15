import type { RoleCode } from '@/src/types/domain';

export interface RoleDefinition {
  code: RoleCode;
  label: string;
  shortLabel: string;
  defaultUserId: string;
  summary: string;
  keyFocus: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    code: 'SALESMAN',
    label: 'Salesman',
    shortLabel: 'Salesman',
    defaultUserId: 'u-sales-1',
    summary: 'Field order capture, allocated pharmacy lookup, new prospect submission, and order progress.',
    keyFocus: 'Allocated clients, drafts & order capture',
  },
  {
    code: 'SALES_ADMIN',
    label: 'Sales Administration',
    shortLabel: 'Sales Admin',
    defaultUserId: 'u-admin-1',
    summary: 'Account-hold reviews, order exceptions, standard rejection notices, and manual outage re-entry.',
    keyFocus: 'Account reviews & rejection notices',
  },
  {
    code: 'CREDIT_CONTROL',
    label: 'Credit Control Clerk',
    shortLabel: 'Credit Control',
    defaultUserId: 'u-credit-1',
    summary: 'Review prospective pharmacy applications and record approval or rejection underwriting decisions.',
    keyFocus: 'Pending credit applications & decisions',
  },
  {
    code: 'SALES_LEDGER',
    label: 'Sales Ledger Clerk',
    shortLabel: 'Sales Ledger',
    defaultUserId: 'u-ledger-1',
    summary: 'Complete approved new client files to unlock release, and manage invoicing & exceptions.',
    keyFocus: 'Client-file completion & invoicing queue',
  },
  {
    code: 'WAREHOUSE_TEAM',
    label: 'Warehouse Team Member',
    shortLabel: 'Warehouse',
    defaultUserId: 'u-wh-1',
    summary: 'Pick released orders, execute re-picks, and dispatch orders that passed supervisor checks.',
    keyFocus: 'Pick lists, re-picks & dispatch',
  },
  {
    code: 'WAREHOUSE_SUPERVISOR',
    label: 'Warehouse Supervisor',
    shortLabel: 'Supervisor',
    defaultUserId: 'u-sup-1',
    summary: 'Verify picked quantities independently under segregation controls, pass or fail checks, and raise re-pick tasks.',
    keyFocus: 'Independent verification & check history',
  },
  {
    code: 'MANAGER',
    label: 'Manager',
    shortLabel: 'Manager',
    defaultUserId: 'u-mgr-1',
    summary: 'Operational overview, workflow bottlenecks, warehouse escalation alerts, and cycle-time reports.',
    keyFocus: 'KPIs, bottlenecks & escalations',
  },
  {
    code: 'SYSTEM_ADMIN',
    label: 'System Administrator',
    shortLabel: 'System Admin',
    defaultUserId: 'u-sys-1',
    summary: 'User accounts, role assignments, workflow configuration flags, and immutable audit viewer.',
    keyFocus: 'Users, config flags & audit log',
  },
];

export const ROLE_BY_CODE: Record<RoleCode, RoleDefinition> = ROLE_DEFINITIONS.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<RoleCode, RoleDefinition>,
);
