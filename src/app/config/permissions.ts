import type { PermissionCode, RoleCode } from '@/src/types/domain';

/**
 * Proposed role-to-permission map (SAD section 7).
 *
 * The interface uses it to decide what to show, and the mock services use it to imitate the
 * refusals a real API would send. Neither is a security control: the future NestJS API must
 * enforce every permission itself.
 */
export const ROLE_PERMISSION_MATRIX: Record<RoleCode, readonly PermissionCode[]> = {
  SALESMAN: ['order:create', 'order:update:own', 'order:submit', 'order:read:own'],
  SALES_ADMIN: [
    'order:create:on-behalf',
    'order:read:all',
    'account-review:read',
    'account-review:decide',
    'rejection-notice:issue',
    'audit:read',
  ],
  CREDIT_CONTROL: ['credit:read', 'credit:decide'],
  SALES_LEDGER: [
    'client-file:read',
    'client-file:complete',
    'invoice:read',
    'invoice:generate',
    'invoice-exception:manage',
  ],
  WAREHOUSE_TEAM: [
    'order:read:released',
    'warehouse:picklist:read',
    'warehouse:pick',
    'warehouse:dispatch',
  ],
  WAREHOUSE_SUPERVISOR: ['order:read:released', 'warehouse:check:read', 'warehouse:check'],
  MANAGER: ['order:read:all', 'invoice:read', 'alert:warehouse-escalation', 'report:read', 'audit:read'],
  SYSTEM_ADMIN: ['user:manage', 'user-role:assign', 'config:manage', 'reference:manage', 'audit:read'],
};

export function permissionsForRoles(roles: readonly RoleCode[]): Set<PermissionCode> {
  return new Set(roles.flatMap((role) => ROLE_PERMISSION_MATRIX[role]));
}
