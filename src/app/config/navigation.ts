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
import { permissionsFor, permissionsForRoles } from '@/src/app/config/permissions';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import type { PermissionCode, RoleCode, UserRecord } from '@/src/types/domain';

interface Page {
  label: string;
  path: string;
  icon: LucideIcon;
  /** Any one of these opens the page. A page without them is open to everyone. */
  needs?: PermissionCode[];
  group: 'Work' | 'Records' | 'More';
}

export interface NavItem extends Page {
  /** The roles that open this page by default. One person's permissions can differ. */
  roles: readonly RoleCode[];
}

/** The menu and the route guard both read this list, so a hidden page is also a refused page. */
const PAGES: Page[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, group: 'Work' },
  { label: 'New order', path: '/orders/new', icon: PlusSquare, needs: ['order:create', 'order:create:on-behalf'], group: 'Work' },
  { label: 'Review queue', path: '/sales-admin', icon: ShieldAlert, needs: ['account-review:read'], group: 'Work' },
  { label: 'Credit applications', path: '/credit', icon: Scale, needs: ['credit:read'], group: 'Work' },
  { label: 'Client files', path: '/client-files', icon: FolderCheck, needs: ['client-file:read'], group: 'Work' },
  { label: 'Picking', path: '/warehouse/pick', icon: PackageCheck, needs: ['warehouse:picklist:read'], group: 'Work' },
  { label: 'Dispatch', path: '/warehouse/dispatch', icon: Truck, needs: ['warehouse:dispatch'], group: 'Work' },
  { label: 'Supervisor checks', path: '/warehouse/check', icon: CheckSquare, needs: ['warehouse:check:read'], group: 'Work' },
  { label: 'Invoices', path: '/invoices', icon: FileText, needs: ['invoice:read'], group: 'Work' },
  { label: 'Reports', path: '/reports', icon: BarChart3, needs: ['report:read'], group: 'Work' },
  { label: 'Administration', path: '/admin', icon: Settings, needs: ['user:manage'], group: 'Work' },
  {
    label: 'Orders',
    path: '/orders',
    icon: ClipboardList,
    needs: ['order:read:own', 'order:read:all', 'order:read:released', 'credit:read', 'client-file:read', 'invoice:read'],
    group: 'Records',
  },
  { label: 'Clients', path: '/clients', icon: Building2, needs: ['order:read:own', 'order:read:all', 'credit:read', 'client-file:read'], group: 'Records' },
  {
    label: 'Products',
    path: '/products',
    icon: Pill,
    needs: ['order:read:own', 'order:read:all', 'order:read:released', 'client-file:read', 'invoice:read', 'user:manage'],
    group: 'Records',
  },
  { label: 'Notifications', path: '/notifications', icon: Bell, group: 'More' },
  { label: 'Profile', path: '/profile', icon: User, group: 'More' },
  { label: 'Preferences', path: '/settings', icon: SlidersHorizontal, group: 'More' },
  { label: 'Guide', path: '/guide', icon: BookOpen, group: 'More' },
];

const opens = (page: Page, permissions: Set<PermissionCode>) => !page.needs || page.needs.some((p) => permissions.has(p));

export const NAV_ITEMS: NavItem[] = PAGES.map((page) => ({
  ...page,
  roles: ROLE_DEFINITIONS.map((r) => r.code).filter((role) => opens(page, permissionsForRoles([role]))),
}));

export const navForRole = (role: RoleCode) => NAV_ITEMS.filter((item) => item.roles.includes(role));
export const navForUser = (user: UserRecord) => NAV_ITEMS.filter((item) => opens(item, permissionsFor(user)));

/** Whether this person's own permissions open a path. A path that matches no page is not open. */
export function canOpen(user: UserRecord, path: string): boolean {
  const item = navItemForPath(path.split('?')[0]);
  return Boolean(item && opens(item, permissionsFor(user)));
}

/** The menu item that governs a path, including detail pages such as /orders/123. */
export function navItemForPath(pathname: string): NavItem | undefined {
  if (matchPath('/orders/:id/edit', pathname)) return NAV_ITEMS.find((i) => i.path === '/orders/new');
  return NAV_ITEMS.filter((i) => matchPath({ path: i.path, end: i.path === '/' }, pathname)).sort((a, b) => b.path.length - a.path.length)[0];
}
