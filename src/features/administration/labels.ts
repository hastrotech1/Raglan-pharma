import type { PermissionCode } from '@/src/types/domain';

/** CREDIT_REJECTED becomes "Credit rejected". */
export function eventLabel(code: string): string {
  const words = code.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const PERMISSION_LABELS: Record<PermissionCode, string> = {
  'order:create': 'Create orders',
  'order:update:own': 'Edit own drafts',
  'order:submit': 'Submit own orders',
  'order:create:on-behalf': 'Enter orders for a salesman',
  'order:read:own': 'See own orders',
  'order:read:all': 'See all orders',
  'order:read:released': 'See orders after release',
  'order:amend': 'Change submitted orders',
  'order:cancel': 'Cancel orders',
  'client:update': 'Correct client details',
  'client:assign': 'Assign clients to salesmen',
  'product:manage': 'Add and edit products',
  'stock:manage': 'Record stock',
  'credit:read': 'See credit applications',
  'credit:decide': 'Record credit decisions',
  'account-review:read': 'See account reviews',
  'account-review:decide': 'Hold or release flagged orders',
  'rejection-notice:issue': 'Record rejection notices',
  'client-file:read': 'See client files',
  'client-file:complete': 'Complete client files',
  'warehouse:picklist:read': 'See pick lists',
  'warehouse:pick': 'Pick orders',
  'warehouse:check:read': 'See supervisor checks',
  'warehouse:check': 'Pass or fail checks',
  'warehouse:dispatch': 'Dispatch checked orders',
  'invoice:read': 'See invoices',
  'invoice:generate': 'Produce invoices',
  'invoice-exception:manage': 'Handle invoice problems',
  'alert:warehouse-escalation': 'Receive warehouse alerts',
  'report:read': 'See reports',
  'user:manage': 'Manage users',
  'user-role:assign': 'Assign roles',
  'config:manage': 'Change settings',
  'reference:manage': 'Manage reference lists',
  'audit:read': 'Read the audit log',
};

/** "+invoice:read, -credit:decide" becomes "Added: See invoices. Removed: Record credit decisions." */
export function permissionChangeText(change: string | null): string {
  const names = (sign: string) =>
    (change ?? '')
      .split(', ')
      .filter((part) => part.startsWith(sign))
      .map((part) => PERMISSION_LABELS[part.slice(1) as PermissionCode])
      .join(', ');
  return [names('+') && `Added: ${names('+')}.`, names('-') && `Removed: ${names('-')}.`].filter(Boolean).join(' ');
}
