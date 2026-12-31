import type { RoleCode } from '@/src/types/domain';

export interface RoleDefinition {
  code: RoleCode;
  label: string;
  shortLabel: string;
  /** The demo user this role starts with. */
  defaultUserId: string;
  /** What this person does here. Shown on the role cards. */
  summary: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  { code: 'SALESMAN', label: 'Salesman', shortLabel: 'Salesman', defaultUserId: 'u-sales-1', summary: 'Captures orders for existing and new clients, and follows their progress.' },
  { code: 'SALES_ADMIN', label: 'Sales Administration', shortLabel: 'Sales Admin', defaultUserId: 'u-admin-1', summary: 'Reviews flagged orders, holds or releases them, and records rejection notices.' },
  { code: 'CREDIT_CONTROL', label: 'Credit Control Clerk', shortLabel: 'Credit Control', defaultUserId: 'u-credit-1', summary: 'Looks at new-client applications and records a simulated decision.' },
  { code: 'SALES_LEDGER', label: 'Sales Ledger Clerk', shortLabel: 'Sales Ledger', defaultUserId: 'u-ledger-1', summary: 'Completes new client files and handles invoices.' },
  { code: 'WAREHOUSE_TEAM', label: 'Warehouse Team Member', shortLabel: 'Warehouse', defaultUserId: 'u-wh-1', summary: 'Picks and re-picks released orders, then dispatches checked ones.' },
  { code: 'WAREHOUSE_SUPERVISOR', label: 'Warehouse Supervisor', shortLabel: 'Supervisor', defaultUserId: 'u-sup-1', summary: 'Counts each pick against the order, and passes it or sends it back.' },
  { code: 'MANAGER', label: 'Manager', shortLabel: 'Manager', defaultUserId: 'u-mgr-1', summary: 'Watches order volumes, bottlenecks and outstanding tasks.' },
  { code: 'SYSTEM_ADMIN', label: 'System Administrator', shortLabel: 'System Admin', defaultUserId: 'u-sys-1', summary: 'Manages demo users, roles and settings, and reads the audit log.' },
];

export const ROLE_BY_CODE = Object.fromEntries(ROLE_DEFINITIONS.map((r) => [r.code, r])) as Record<RoleCode, RoleDefinition>;
