import type { PermissionCode, RoleCode } from '@/src/types/domain';

export interface NavItemConfig {
  id: string;
  label: string;
  path: string;
  iconName:
    | 'LayoutDashboard'
    | 'ClipboardList'
    | 'PlusSquare'
    | 'Building2'
    | 'ShieldAlert'
    | 'Scale'
    | 'FolderCheck'
    | 'PackageCheck'
    | 'CheckSquare'
    | 'Truck'
    | 'FileText'
    | 'BarChart3'
    | 'Settings'
    | 'SlidersHorizontal'
    | 'User'
    | 'Bell';
  allowedRoles: RoleCode[];
  requiredPermission?: PermissionCode;
  section: 'primary' | 'operations' | 'governance';
}

const ALL_ROLES: RoleCode[] = [
  'SALESMAN',
  'SALES_ADMIN',
  'CREDIT_CONTROL',
  'SALES_LEDGER',
  'WAREHOUSE_TEAM',
  'WAREHOUSE_SUPERVISOR',
  'MANAGER',
  'SYSTEM_ADMIN',
];

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/',
    iconName: 'LayoutDashboard',
    allowedRoles: ALL_ROLES,
    section: 'primary',
  },
  {
    id: 'new-order',
    label: 'New Order',
    path: '/orders/new',
    iconName: 'PlusSquare',
    allowedRoles: ['SALESMAN', 'SALES_ADMIN'],
    section: 'primary',
  },
  {
    id: 'orders',
    label: 'Orders',
    path: '/orders',
    iconName: 'ClipboardList',
    allowedRoles: [
      'SALESMAN',
      'SALES_ADMIN',
      'CREDIT_CONTROL',
      'SALES_LEDGER',
      'WAREHOUSE_TEAM',
      'WAREHOUSE_SUPERVISOR',
      'MANAGER',
    ],
    section: 'primary',
  },
  {
    id: 'clients',
    label: 'Clients',
    path: '/clients',
    iconName: 'Building2',
    allowedRoles: ['SALESMAN', 'SALES_ADMIN', 'CREDIT_CONTROL', 'SALES_LEDGER', 'MANAGER'],
    section: 'primary',
  },
  {
    id: 'sales-admin',
    label: 'Sales Admin Queue',
    path: '/sales-admin',
    iconName: 'ShieldAlert',
    allowedRoles: ['SALES_ADMIN'],
    section: 'operations',
  },
  {
    id: 'credit',
    label: 'Credit Control',
    path: '/credit',
    iconName: 'Scale',
    allowedRoles: ['CREDIT_CONTROL'],
    section: 'operations',
  },
  {
    id: 'client-files',
    label: 'Client Files',
    path: '/client-files',
    iconName: 'FolderCheck',
    allowedRoles: ['SALES_LEDGER'],
    section: 'operations',
  },
  {
    id: 'warehouse-pick',
    label: 'Picking & Re-Pick',
    path: '/warehouse/pick',
    iconName: 'PackageCheck',
    allowedRoles: ['WAREHOUSE_TEAM'],
    section: 'operations',
  },
  {
    id: 'warehouse-check',
    label: 'Supervisor Checks',
    path: '/warehouse/check',
    iconName: 'CheckSquare',
    allowedRoles: ['WAREHOUSE_SUPERVISOR'],
    section: 'operations',
  },
  {
    id: 'warehouse-dispatch',
    label: 'Dispatch Queue',
    path: '/warehouse/dispatch',
    iconName: 'Truck',
    allowedRoles: ['WAREHOUSE_TEAM'],
    section: 'operations',
  },
  {
    id: 'invoices',
    label: 'Invoices',
    path: '/invoices',
    iconName: 'FileText',
    allowedRoles: ['SALES_LEDGER', 'MANAGER'],
    section: 'operations',
  },
  {
    id: 'reports',
    label: 'Operations Reports',
    path: '/reports',
    iconName: 'BarChart3',
    allowedRoles: ['MANAGER'],
    section: 'governance',
  },
  {
    id: 'admin',
    label: 'Administration',
    path: '/admin',
    iconName: 'Settings',
    allowedRoles: ['SYSTEM_ADMIN'],
    section: 'governance',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    path: '/notifications',
    iconName: 'Bell',
    allowedRoles: ALL_ROLES,
    section: 'governance',
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/settings',
    iconName: 'SlidersHorizontal',
    allowedRoles: ALL_ROLES,
    section: 'governance',
  },
  {
    id: 'profile',
    label: 'My Profile',
    path: '/profile',
    iconName: 'User',
    allowedRoles: ALL_ROLES,
    section: 'governance',
  },
];
