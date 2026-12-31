import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { m } from 'motion/react';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { navForRole, type NavItem } from '@/src/app/config/navigation';
import { useSession } from '@/src/app/providers/SessionContext';
import { useFocusReturn } from '@/src/hooks/useFocusReturn';
import { cn } from '@/src/lib/utils';
import { readStored, writeStored } from '@/src/lib/storage';
import { notificationService } from '@/src/services';

const COLLAPSED_KEY = 'raglan-oms-demo-sidebar-collapsed';
const GROUPS: NavItem['group'][] = ['Work', 'Records', 'More'];

export function useUnreadCount(): number {
  const { activeUser } = useSession();
  const { data } = useQuery({
    queryKey: ['notifications', activeUser.id],
    queryFn: () => notificationService.getNotifications(activeUser.id),
  });
  return data?.filter((n) => !n.readAt).length ?? 0;
}

function NavLinks({ collapsed = false }: { collapsed?: boolean }) {
  const { activeRole } = useSession();
  const unread = useUnreadCount();
  const items = navForRole(activeRole);

  return (
    <nav aria-label="Main" className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-4">
      {GROUPS.map((group) => (
        <div key={group} className="mb-5">
          <p className={cn('mb-1.5 px-3 text-xs font-semibold text-emerald-100', collapsed && 'sr-only')}>{group}</p>
          <ul className="space-y-0.5">
            {items
              .filter((item) => item.group === group)
              .map(({ label, path, icon: Icon }) => (
                <li key={path}>
                  <NavLink
                    to={path}
                    end={path === '/' || path === '/orders'}
                    title={collapsed ? label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold whitespace-nowrap transition-colors',
                        isActive ? 'bg-white text-brand-dark' : 'text-emerald-50 hover:bg-white/15 hover:text-white',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
                    {path === '/notifications' && unread > 0 && (
                      <span className={cn('text-xs tabular-nums', collapsed ? 'absolute top-1 right-1.5' : 'ml-auto')}>
                        {unread}
                        <span className="sr-only"> unread</span>
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function DesktopSidebar() {
  const [collapsed, setCollapsed] = useState(() => readStored(COLLAPSED_KEY, false));
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

  function toggle() {
    setCollapsed(!collapsed);
    writeStored(COLLAPSED_KEY, !collapsed);
  }

  return (
    <m.aside
      initial={false}
      animate={{ width: collapsed ? 68 : 248 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="on-brand hidden shrink-0 bg-brand-dark text-white no-print lg:block"
    >
      <div className="sticky top-0 flex h-screen flex-col">
        <div className="flex h-[88px] items-center border-b border-white/15 px-5">
          {collapsed ? (
            <p className="text-lg font-bold" aria-label="Raglan Pharmaceuticals">
              R
            </p>
          ) : (
            <div className="whitespace-nowrap">
              <p className="font-bold">Raglan Pharmaceuticals</p>
              <p className="text-xs text-emerald-100">Order management prototype</p>
            </div>
          )}
        </div>
        <NavLinks collapsed={collapsed} />
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          className="mx-3 mb-3 flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm font-semibold whitespace-nowrap text-emerald-50 hover:bg-white/15"
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className={collapsed ? 'sr-only' : undefined}>{collapsed ? 'Expand menu' : 'Collapse menu'}</span>
        </button>
      </div>
    </m.aside>
  );
}

/** Below 1024px the same menu opens as a dialog, which keeps focus inside it until it closes. */
export function MobileSidebar({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const focusReturn = useFocusReturn();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-900/45 data-[state=closed]:animate-overlay-out data-[state=open]:animate-overlay-in lg:hidden" />
        <DialogPrimitive.Content
          {...focusReturn}
          aria-describedby={undefined}
          className="on-brand fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-brand-dark text-white data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in lg:hidden"
        >
          <div className="flex items-center justify-between border-b border-white/15 py-3 pr-2 pl-5">
            <DialogPrimitive.Title className="font-bold">Raglan Pharmaceuticals</DialogPrimitive.Title>
            <DialogPrimitive.Close aria-label="Close menu" className="inline-flex h-11 w-11 items-center justify-center rounded-md hover:bg-white/15">
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          {/* A link to the current page changes no route, so the menu also closes on any link. */}
          <div className="flex min-h-0 flex-1 flex-col" onClick={(e) => (e.target as Element).closest('a') && onOpenChange(false)}>
            <NavLinks />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
