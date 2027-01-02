import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, UserPlus } from 'lucide-react';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/src/components/ui/Menu';
import { UserDialog } from '@/src/features/administration/components/UserDialog';
import { UserFilters, useUserFilters } from '@/src/features/administration/components/UserFilters';
import { useAction } from '@/src/hooks/useAction';
import { formatDateTime } from '@/src/lib/utils';
import { hasInbox } from '@/src/app/config/access';
import { adminService, emailLinks } from '@/src/services';
import type { UserRecord } from '@/src/types/domain';

type Open = { kind: 'add' } | { kind: 'edit' | 'delete' | 'password'; user: UserRecord };

export function UsersPanel() {
  const navigate = useNavigate();
  const { activeUser, hasPermission } = useSession();
  const canAssign = hasPermission('user-role:assign');
  const filters = useUserFilters();
  const [open, setOpen] = useState<Open | null>(null);
  const users = useQuery({ queryKey: ['users', activeUser.id], queryFn: () => adminService.getUsers(activeUser.id) });
  const setStatus = useAction({
    run: (user: UserRecord) => adminService.updateUserStatus(activeUser.id, user.id, user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'),
    success: (user) => ({ title: `${user.displayName} is ${user.status === 'ACTIVE' ? 'active' : 'disabled'}` }),
    failureTitle: 'Status not changed',
  });
  const remove = useAction({
    run: (user: UserRecord) => adminService.deleteUser(activeUser.id, user.id),
    success: (_result, user) => ({ title: `${user.displayName} deleted` }),
    failureTitle: 'User not deleted',
    onSuccess: () => setOpen(null),
  });
  const issue = useAction({
    run: (user: UserRecord) => adminService.issueTemporaryPassword(activeUser.id, user.id),
    success: (_result, user) => ({ title: `${user.displayName} has a new password` }),
    failureTitle: 'Password not changed',
  });
  const sendLink = useAction({
    run: async (user: UserRecord) => emailLinks?.sendPasswordLink(user.email),
    success: (_result, user) => ({ title: `Link sent to ${user.email}`, description: 'It lasts an hour.' }),
    failureTitle: 'Email not sent',
  });
  const close = () => {
    setOpen(null);
    // Gone from the page once the dialog closes.
    issue.reset();
  };

  return (
    <Section
      title="Users"
      description="You cannot change your own account here."
      flush
      action={
        canAssign && (
          <Button onClick={() => setOpen({ kind: 'add' })}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add user
          </Button>
        )
      }
    >
      <UserFilters filters={filters} />
      <QueryView query={users}>
        {(all) => {
          const rows = all.filter(filters.matches);
          return rows.length === 0 ? (
            <EmptyState
              title="No users match"
              action={
                <Button variant="secondary" onClick={filters.clear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <DataTable
              caption="Users"
              rows={rows}
              rowKey={(u) => u.id}
              columns={[
                {
                  header: 'User',
                  rowHeader: true,
                  cell: (u) => (
                    <>
                      <span className="block">{u.displayName}</span>
                      <span className="block text-xs font-normal text-slate-600">{u.email}</span>
                    </>
                  ),
                },
                { header: 'Role', cell: (u) => u.roles.map((r) => ROLE_BY_CODE[r].label).join(', ') },
                { header: 'Location', hideBelow: 'lg', cell: (u) => u.branch || 'Not set' },
                { header: 'Status', cell: (u) => (u.status === 'ACTIVE' ? 'Active' : <strong className="text-danger">Disabled</strong>) },
                { header: 'Last signed in', hideBelow: 'lg', cell: (u) => formatDateTime(u.lastLoginAt) },
                {
                  header: 'Actions',
                  cell: (u) =>
                    u.id === activeUser.id ? (
                      <span className="text-xs text-slate-600">You</span>
                    ) : (
                      <Menu>
                        <MenuTrigger asChild>
                          <Button variant="secondary" size="sm" aria-label={`Actions for ${u.displayName}`}>
                            Actions
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </MenuTrigger>
                        <MenuContent className="w-56">
                          <MenuItem onSelect={() => setOpen({ kind: 'edit', user: u })}>Edit user</MenuItem>
                          {canAssign && <MenuItem onSelect={() => navigate(`/admin?tab=permissions&user=${u.id}`)}>Manage permissions</MenuItem>}
                          <MenuItem onSelect={() => setStatus.mutate(u)}>{u.status === 'ACTIVE' ? 'Disable account' : 'Enable account'}</MenuItem>
                          {emailLinks && hasInbox(u.email) && <MenuItem onSelect={() => sendLink.mutate(u)}>Email a password link</MenuItem>}
                          <MenuItem onSelect={() => setOpen({ kind: 'password', user: u })}>Give temporary password</MenuItem>
                          <MenuSeparator />
                          <MenuItem className="text-danger" onSelect={() => setOpen({ kind: 'delete', user: u })}>
                            Delete user
                          </MenuItem>
                        </MenuContent>
                      </Menu>
                    ),
                },
              ]}
            />
          );
        }}
      </QueryView>
      <Dialog open={Boolean(open)} onOpenChange={(next) => !next && close()}>
        {open?.kind === 'add' && <UserDialog onClose={() => setOpen(null)} />}
        {open?.kind === 'edit' && <UserDialog user={open.user} onClose={() => setOpen(null)} />}
        {open?.kind === 'password' && (
          <DialogContent title={`Temporary password for ${open.user.displayName}`} description="It replaces their current password. Hand it over in person, and ask them to change it from their profile.">
            {issue.data ? (
              <p aria-live="polite" className="rounded-md border border-slate-300 bg-slate-50 p-4 text-center font-mono text-xl tracking-wider">
                {issue.data.password}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="secondary" onClick={close}>
                {issue.data ? 'Done' : 'Cancel'}
              </Button>
              {!issue.data && (
                <Button disabled={issue.isPending} onClick={() => issue.mutate(open.user)}>
                  {issue.isPending ? 'Creating…' : 'Create password'}
                </Button>
              )}
            </div>
          </DialogContent>
        )}
        {open?.kind === 'delete' && (
          <DialogContent title={`Delete ${open.user.displayName}?`} description="This cannot be undone. Someone who appears on orders or other records can only be disabled.">
            <div className="flex justify-end gap-3">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(open.user)}>
                Delete user
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </Section>
  );
}
