import type { PermissionCode, RoleCode, UserRecord } from '@/src/types/domain';

/**
 * Proposed role-to-permission map (SAD section 7).
 *
 * The interface uses it to decide what to show, and the mock services use it to imitate the
 * refusals a real API would send. Neither is a security control: the future NestJS API must
 * enforce every permission itself.
 */
export const ROLE_PERMISSION_MATRIX: Record<RoleCode, readonly PermissionCode[]> = {
  SALESMAN: ['order:create', 'order:update:own', 'order:submit', 'order:read:own', 'order:amend', 'order:cancel', 'client:update'],
  SALES_ADMIN: [
    'order:create:on-behalf',
    'order:read:all',
    'account-review:read',
    'account-review:decide',
    'rejection-notice:issue',
    'order:amend',
    'order:cancel',
    'client:update',
    'client:assign',
    'audit:read',
  ],
  CREDIT_CONTROL: ['credit:read', 'credit:decide'],
  SALES_LEDGER: [
    'client-file:read',
    'client-file:complete',
    'invoice:read',
    'invoice:generate',
    'invoice-exception:manage',
    'client:update',
  ],
  WAREHOUSE_TEAM: [
    'order:read:released',
    'warehouse:picklist:read',
    'warehouse:pick',
    'warehouse:dispatch',
  ],
  WAREHOUSE_SUPERVISOR: ['order:read:released', 'warehouse:check:read', 'warehouse:check', 'stock:manage'],
  MANAGER: ['order:read:all', 'order:cancel', 'client:assign', 'invoice:read', 'alert:warehouse-escalation', 'report:read', 'audit:read'],
  SYSTEM_ADMIN: ['user:manage', 'user-role:assign', 'config:manage', 'reference:manage', 'product:manage', 'audit:read'],
};

export function permissionsForRoles(roles: readonly RoleCode[]): Set<PermissionCode> {
  return new Set(roles.flatMap((role) => ROLE_PERMISSION_MATRIX[role]));
}

type Holder = Pick<UserRecord, 'roles' | 'permissionChanges'>;

/** What a person can do: their role's permissions, with their own additions and removals. */
export function permissionsFor(user: Holder): Set<PermissionCode> {
  const permissions = permissionsForRoles(user.roles);
  user.permissionChanges?.added.forEach((p) => permissions.add(p));
  user.permissionChanges?.removed.forEach((p) => permissions.delete(p));
  return permissions;
}

/** A salesman sees only their own clients and orders, unless allowed to see every order. */
export const seesOwnRecordsOnly = (user: Holder) => user.roles.includes('SALESMAN') && !permissionsFor(user).has('order:read:all');

/** Warehouse staff see what they need to fulfil an order, not prices, credit or account records. */
export const seesWarehouseViewOnly = (user: Holder) =>
  user.roles.every((role) => role === 'WAREHOUSE_TEAM' || role === 'WAREHOUSE_SUPERVISOR') && !permissionsFor(user).has('order:read:all');

export const PERMISSION_GROUPS: Array<{ name: string; description: string; permissions: PermissionCode[] }> = [
  {
    name: 'Orders',
    description: 'Creating, changing and reading orders',
    permissions: ['order:create', 'order:update:own', 'order:submit', 'order:create:on-behalf', 'order:amend', 'order:cancel', 'order:read:own', 'order:read:all', 'order:read:released'],
  },
  {
    name: 'Review and credit',
    description: 'Flagged orders, credit decisions and client files',
    permissions: ['account-review:read', 'account-review:decide', 'rejection-notice:issue', 'credit:read', 'credit:decide', 'client-file:read', 'client-file:complete'],
  },
  {
    name: 'Warehouse',
    description: 'Picking, checking and dispatch',
    permissions: ['warehouse:picklist:read', 'warehouse:pick', 'warehouse:check:read', 'warehouse:check', 'warehouse:dispatch', 'alert:warehouse-escalation'],
  },
  {
    name: 'Clients, products and stock',
    description: 'Keeping shared records up to date',
    permissions: ['client:update', 'client:assign', 'product:manage', 'stock:manage'],
  },
  { name: 'Invoices and reports', description: 'Invoicing and performance figures', permissions: ['invoice:read', 'invoice:generate', 'invoice-exception:manage', 'report:read'] },
  {
    name: 'Administration',
    description: 'Users, settings and the audit log',
    permissions: ['user:manage', 'user-role:assign', 'config:manage', 'reference:manage', 'audit:read'],
  },
];
