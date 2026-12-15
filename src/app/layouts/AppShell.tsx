import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  FileText,
  FolderCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  PlusSquare,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import { NAV_ITEMS, type NavItemConfig } from '@/src/app/config/navigation';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { notificationService } from '@/src/services';
import { cn } from '@/src/lib/utils';

const ICON_MAP: Record<NavItemConfig['iconName'], React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  ClipboardList,
  PlusSquare,
  Building2,
  ShieldAlert,
  Scale,
  FolderCheck,
  PackageCheck,
  CheckSquare,
  Truck,
  FileText,
  BarChart3,
  Settings,
  SlidersHorizontal,
  User,
  Bell,
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeRole, activeUser, availableUsers, switchAccount, signOut } = useSession();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [switchSubmenuOpen, setSwitchSubmenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', activeUser.id],
    queryFn: () => notificationService.getNotifications(activeUser.id),
  });
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const visibleNav = NAV_ITEMS.filter((item) => item.allowedRoles.includes(activeRole));
  const primaryItems = visibleNav.filter((i) => i.section === 'primary');
  const operationItems = visibleNav.filter((i) => i.section === 'operations');
  const governanceItems = visibleNav.filter((i) => i.section === 'governance');

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
        setSwitchSubmenuOpen(false);
      }
    }
    if (accountMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [accountMenuOpen]);

  function handleSwitchAccount(userId: string) {
    const target = availableUsers.find((u) => u.id === userId);
    if (!target) return;
    switchAccount(userId);
    setAccountMenuOpen(false);
    setSwitchSubmenuOpen(false);
    setMobileNavOpen(false);
    pushToast({
      variant: 'info',
      title: `Signed in as ${target.displayName}`,
      description: `${ROLE_BY_CODE[target.roles[0]].label} workspace active.`,
    });
    if (location.pathname !== '/') {
      navigate('/');
    }
  }

  function handleSignOut() {
    setAccountMenuOpen(false);
    setMobileNavOpen(false);
    signOut();
    navigate('/login', { replace: true });
    pushToast({
      variant: 'info',
      title: 'Signed out',
      description: 'You have been signed out of Raglan OMS.',
    });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/orders?q=${encodeURIComponent(q)}` : '/orders');
    setMobileNavOpen(false);
  }

  const renderNavSection = (title: string, items: NavItemConfig[]) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-5">
        <p className="px-3 mb-1.5 text-[11px] font-bold tracking-wide text-emerald-200/90">
          {title}
        </p>
        <ul className="space-y-0.5">
          {items.map((item) => {
            const Icon = ICON_MAP[item.iconName];
            return (
              <li key={item.id}>
                <NavLink
                  to={item.path}
                  end={item.path === '/' || item.path === '/orders'}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between gap-2.5 rounded-md px-3 min-h-[42px] text-sm font-semibold transition-colors whitespace-nowrap',
                      isActive
                        ? 'bg-white text-[#166534] shadow-sm'
                        : 'text-emerald-50 hover:bg-white/15 hover:text-white',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'notifications' && unreadCount > 0 && (
                        <span
                          className={cn(
                            'text-xs font-mono font-bold tabular-nums',
                            isActive ? 'text-[#166534]' : 'text-emerald-100',
                          )}
                        >
                          {unreadCount}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#166534] text-white border-r border-[#14532D]">
      <div className="px-4 py-4 border-b border-white/15">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-base font-bold tracking-tight text-white whitespace-nowrap">
              Raglan Pharmaceuticals
            </p>
            <p className="text-xs text-emerald-100 mt-0.5">
              Order Management System
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md text-white hover:bg-white/15"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
        {renderNavSection('Workspace', primaryItems)}
        {renderNavSection('Department Queues', operationItems)}
        {renderNavSection('Account & Governance', governanceItems)}
      </nav>

      <div className="border-t border-white/15 p-3.5 bg-[#14532D]/70">
        <NavLink
          to="/profile"
          onClick={() => setMobileNavOpen(false)}
          className="flex items-center gap-2.5 rounded-md p-1.5 hover:bg-white/10 transition-colors"
        >
          <div className="h-9 w-9 rounded-full bg-white text-[#166534] text-xs font-bold flex items-center justify-center shrink-0">
            {getInitials(activeUser.displayName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {activeUser.displayName}
            </p>
            <p className="text-[11px] text-emerald-100 truncate">
              {ROLE_BY_CODE[activeRole].label}
            </p>
          </div>
        </NavLink>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#111827]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#15803D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <aside className="hidden lg:block w-64 shrink-0 no-print">
        <div className="sticky top-0 h-screen">{sidebarBody}</div>
      </aside>

      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden no-print">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-slate-900/45"
            />
            <motion.aside
              initial={{ x: -272 }}
              animate={{ x: 0 }}
              exit={{ x: -272 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-y-0 left-0 w-72 max-w-[85vw] z-50"
            >
              {sidebarBody}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#15803D] text-white border-b border-[#14532D] no-print">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 h-14">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-md text-white hover:bg-white/15"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              {activeRole !== 'SYSTEM_ADMIN' && (
                <form
                  onSubmit={handleSearchSubmit}
                  className="hidden sm:flex items-center relative w-64 md:w-80"
                >
                  <Search
                    className="h-4 w-4 text-slate-500 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search RGL order ref, client, postcode..."
                    aria-label="Search orders"
                    className="w-full h-9 rounded-md border border-[#14532D]/40 bg-white pl-9 pr-3 text-xs text-[#111827] placeholder:text-slate-500 focus:ring-2 focus:ring-white/60 focus:outline-none"
                  />
                </form>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <NavLink
                to="/notifications"
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative min-h-[40px] min-w-[40px] px-2 inline-flex items-center justify-center rounded-md text-white hover:bg-white/15 transition-colors"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="ml-1.5 text-xs font-mono font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </NavLink>

              {/* Account Dropdown Menu */}
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((prev) => !prev);
                    setSwitchSubmenuOpen(false);
                  }}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2.5 rounded-md border border-white/25 bg-[#166534] px-2.5 py-1.5 text-white hover:bg-[#14532D] transition-colors cursor-pointer"
                >
                  <span className="h-7 w-7 rounded-full bg-white text-[#166534] text-xs font-bold flex items-center justify-center shrink-0">
                    {getInitials(activeUser.displayName)}
                  </span>
                  <span className="hidden sm:flex flex-col items-start text-left">
                    <span className="text-xs font-semibold text-white leading-tight">
                      {activeUser.displayName}
                    </span>
                    <span className="text-[11px] text-emerald-100 leading-tight">
                      {ROLE_BY_CODE[activeRole].shortLabel}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-emerald-100" aria-hidden="true" />
                </button>

                <AnimatePresence>
                  {accountMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.14 }}
                      role="menu"
                      className="absolute right-0 mt-2 w-72 rounded-lg border border-slate-200 bg-white shadow-lg z-50 overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                        <p className="text-xs font-bold text-[#111827] truncate">
                          {activeUser.displayName}
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {activeUser.email}
                        </p>
                        <p className="text-[11px] font-semibold text-[#15803D] mt-0.5">
                          {ROLE_BY_CODE[activeRole].label}
                        </p>
                      </div>

                      <div className="p-1.5">
                        <NavLink
                          to="/profile"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-[#111827]"
                        >
                          <User className="h-4 w-4 text-slate-500" aria-hidden="true" />
                          My Profile
                        </NavLink>
                        <NavLink
                          to="/settings"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-[#111827]"
                        >
                          <SlidersHorizontal className="h-4 w-4 text-slate-500" aria-hidden="true" />
                          Workspace Settings
                        </NavLink>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setSwitchSubmenuOpen((prev) => !prev)}
                          className="w-full flex items-center justify-between gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-[#111827]"
                        >
                          <span className="flex items-center gap-2.5">
                            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
                            Switch Account
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-3.5 w-3.5 text-slate-400 transition-transform',
                              switchSubmenuOpen && 'rotate-180',
                            )}
                            aria-hidden="true"
                          />
                        </button>

                        {switchSubmenuOpen && (
                          <div className="mt-1 mb-1 mx-1 max-h-52 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 divide-y divide-slate-100">
                            {ROLE_DEFINITIONS.map((roleDef) => {
                              const roleUsers = availableUsers.filter(
                                (u) => u.roles.includes(roleDef.code) && u.status === 'ACTIVE',
                              );
                              return roleUsers.map((u) => {
                                const isCurrent = u.id === activeUser.id;
                                return (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => handleSwitchAccount(u.id)}
                                    className="w-full px-2.5 py-2 text-left hover:bg-white flex items-center justify-between gap-2 transition-colors"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-[11px] font-semibold text-[#111827] truncate">
                                        {u.displayName}
                                      </p>
                                      <p className="text-[10px] text-slate-500 truncate">
                                        {roleDef.label}
                                      </p>
                                    </div>
                                    {isCurrent && (
                                      <Check
                                        className="h-3.5 w-3.5 text-[#15803D] shrink-0"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                );
                              });
                            })}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-slate-100 p-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleSignOut}
                          className="w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-red-50 transition-colors"
                        >
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          Sign Out
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
