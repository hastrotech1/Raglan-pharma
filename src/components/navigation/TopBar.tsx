import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu as MenuIcon, Search, User } from 'lucide-react';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { useUnsavedChanges } from '@/src/app/providers/UnsavedChanges';
import { useUnreadCount } from '@/src/components/navigation/Sidebar';
import { useToast } from '@/src/components/feedback/Toasts';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@/src/components/ui/Menu';
import { initials } from '@/src/lib/utils';
import { isShared } from '@/src/services';
import { errorMessage } from '@/src/services/errors';

function OrderSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  function search(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/orders?q=${encodeURIComponent(q)}` : '/orders');
  }
  return (
    <form role="search" onSubmit={search} className="relative hidden w-64 sm:block md:w-80">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Order, client or postcode"
        aria-label="Search orders"
        className="h-9 w-full rounded-md border border-slate-400 bg-white pr-3 pl-9 text-sm placeholder:text-slate-500"
      />
    </form>
  );
}

/** On built-in data, a shortcut past the login page. With a real sign-in, the role comes from the account. */
function RoleSelector() {
  const { activeUser, activeRole, usersQuery, switchUser } = useSession();
  const { confirmLeave } = useUnsavedChanges();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const users = (usersQuery.data ?? []).filter((u) => u.status === 'ACTIVE');

  async function change(userId: string) {
    if (!(await confirmLeave())) return;
    try {
      await switchUser(userId);
      navigate('/');
    } catch (error) {
      pushToast({ tone: 'danger', title: 'Could not switch role', description: errorMessage(error) });
    }
  }

  return (
    <Menu>
      <MenuTrigger
        className="flex h-11 cursor-pointer items-center gap-2.5 rounded-md border border-slate-300 bg-white px-2 text-left transition-colors hover:bg-slate-50"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-dark text-xs font-bold text-white" aria-hidden="true">
          {initials(activeUser.displayName)}
        </span>
        <span className="leading-tight">
          <span className="block text-xs text-slate-600">Role </span>
          <span className="block text-sm font-bold">{ROLE_BY_CODE[activeRole].shortLabel}</span>
          <span className="sr-only">, {activeUser.displayName}. {isShared ? 'Your account' : 'Change role'}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-slate-600" aria-hidden="true" />
      </MenuTrigger>
      <MenuContent>
        {isShared ? (
          <MenuLabel>Signed in as {activeUser.displayName}</MenuLabel>
        ) : (
          <>
            <MenuLabel>Switch to see another person's screens without signing out.</MenuLabel>
            <MenuRadioGroup value={activeUser.id} onValueChange={(id) => void change(id)}>
              {ROLE_DEFINITIONS.flatMap((role) =>
                users
                  .filter((user) => user.roles[0] === role.code)
                  .map((user) => (
                    <MenuRadioItem key={user.id} value={user.id}>
                      <span className="block font-semibold">{role.label}</span>
                      <span className="block text-xs text-slate-600">{user.displayName}</span>
                    </MenuRadioItem>
                  )),
              )}
            </MenuRadioGroup>
          </>
        )}
        <MenuSeparator />
        <MenuItem onSelect={() => navigate('/profile')}>
          <User className="h-4 w-4" aria-hidden="true" />
          View profile
        </MenuItem>
        <MenuItem onSelect={() => navigate('/sign-out')}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

export function TopBar({ onOpenNavigation }: { onOpenNavigation: () => void }) {
  const { activeRole } = useSession();
  const unread = useUnreadCount();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 no-print sm:px-6 lg:px-8">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenNavigation}
          aria-label="Open menu"
          className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md hover:bg-slate-100 lg:hidden"
        >
          <MenuIcon className="h-5 w-5" aria-hidden="true" />
        </button>
        {activeRole !== 'SYSTEM_ADMIN' && <OrderSearch />}
      </div>
      <div className="flex items-center gap-2">
        <Link
          to="/notifications"
          aria-label={`Notifications, ${unread} unread`}
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-slate-100"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 min-w-5 rounded-full bg-brand px-1 text-center text-xs leading-5 font-bold text-white tabular-nums" aria-hidden="true">
              {unread}
            </span>
          )}
        </Link>
        <RoleSelector />
      </div>
    </header>
  );
}
