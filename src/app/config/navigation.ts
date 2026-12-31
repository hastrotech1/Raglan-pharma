import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CheckSquare,
  ClipboardList,
  FileText,
  FolderCheck,
  LayoutDashboard,
  PackageCheck,
  Pill,
  PlusSquare,
  Scale,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Truck,
  User,
  type LucideIcon,
} from 'lucide-react';
import { matchPath } from 'react-router-dom';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import type { RoleCode } from '@/src/types/domain';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: readonly RoleCode[];
  group: 'Work' | 'Records' | 'More';
}

const EVERYONE = ROLE_DEFINITIONS.map((r) => r.code);

/** The menu and the route guard both read this list, so a hidden page is also a refused page. */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, roles: EVERYONE, group: 'Work' },
  { label: 'New order', path: '/orders/new', icon: PlusSquare, roles: ['SALESMAN', 'SALES_ADMIN'], group: 'Work' },
  { label: 'Review queue', path: '/sales-admin', icon: ShieldAlert, roles: ['SALES_ADMIN'], group: 'Work' },
  { label: 'Credit applications', path: '/credit', icon: Scale, roles: ['CREDIT_CONTROL'], group: 'Work' },
  { label: 'Client files', path: '/client-files', icon: FolderCheck, roles: ['SALES_LEDGER'], group: 'Work' },
  { label: 'Picking', path: '/warehouse/pick', icon: PackageCheck, roles: ['WAREHOUSE_TEAM'], group: 'Work' },
  { label: 'Dispatch', path: '/warehouse/dispatch', icon: Truck, roles: ['WAREHOUSE_TEAM'], group: 'Work' },
  { label: 'Supervisor checks', path: '/warehouse/check', icon: CheckSquare, roles: ['WAREHOUSE_SUPERVISOR'], group: 'Work' },
  { label: 'Invoices', path: '/invoices', icon: FileText, roles: ['SALES_LEDGER', 'MANAGER'], group: 'Work' },
  { label: 'Reports', path: '/reports', icon: BarChart3, roles: ['MANAGER'], group: 'Work' },
  { label: 'Administration', path: '/admin', icon: Settings, roles: ['SYSTEM_ADMIN'], group: 'Work' },
  { label: 'Orders', path: '/orders', icon: ClipboardList, roles: EVERYONE.filter((r) => r !== 'SYSTEM_ADMIN'), group: 'Records' },
  { label: 'Clients', path: '/clients', icon: Building2, roles: ['SALESMAN', 'SALES_ADMIN', 'CREDIT_CONTROL', 'SALES_LEDGER', 'MANAGER'], group: 'Records' },
  { label: 'Products', path: '/products', icon: Pill, roles: EVERYONE.filter((r) => r !== 'CREDIT_CONTROL'), group: 'Records' },
  { label: 'Notifications', path: '/notifications', icon: Bell, roles: EVERYONE, group: 'More' },
  { label: 'Profile', path: '/profile', icon: User, roles: EVERYONE, group: 'More' },
  { label: 'Preferences', path: '/settings', icon: SlidersHorizontal, roles: EVERYONE, group: 'More' },
  { label: 'Demo guide', path: '/demo-guide', icon: BookOpen, roles: EVERYONE, group: 'More' },
];

export const navForRole = (role: RoleCode) => NAV_ITEMS.filter((item) => item.roles.includes(role));

/** The menu item that governs a path, including detail pages such as /orders/123. */
export function navItemForPath(pathname: string): NavItem | undefined {
  if (matchPath('/orders/:id/edit', pathname)) return NAV_ITEMS.find((i) => i.path === '/orders/new');
  return NAV_ITEMS.filter((i) => matchPath({ path: i.path, end: i.path === '/' }, pathname)).sort((a, b) => b.path.length - a.path.length)[0];
}
