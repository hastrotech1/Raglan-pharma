import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { FormField } from '@/src/components/forms/FormField';
import { Section } from '@/src/components/layout/Section';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Select } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { formatDateTime } from '@/src/lib/utils';
import { adminService } from '@/src/services';
import type { RoleCode, UserRecord } from '@/src/types/domain';

function RoleDialog({ user, onClose }: { user: UserRecord; onClose: () => void }) {
  const { activeUser } = useSession();
  const [role, setRole] = useState<RoleCode>(user.roles[0]);
  const assign = useAction({
    run: () => adminService.assignUserRoles(activeUser.id, user.id, [role]),
    success: () => ({ title: `${user.displayName} is now ${ROLE_BY_CODE[role].label}` }),
    failureTitle: 'Role not changed',
    onSuccess: onClose,
  });
  return (
    <DialogContent title={`Role for ${user.displayName}`} description="Changes this demo user in this browser only.">
      <div className="space-y-5">
        <FormField label="Role" hint={ROLE_BY_CODE[role].summary}>
          {(control) => (
            <Select {...control} value={role} onChange={(e) => setRole(ROLE_DEFINITIONS.find((r) => r.code === e.target.value)?.code ?? role)}>
              {ROLE_DEFINITIONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <div className="flex justify-end gap-3">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button disabled={assign.isPending || role === user.roles[0]} onClick={() => assign.mutate(undefined)}>
            Save role
          </Button>
        </div>
      </div>
    </DialogContent>
  );
}

export function UsersPanel() {
  const { activeUser } = useSession();
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const users = useQuery({ queryKey: ['users', activeUser.id], queryFn: () => adminService.getUsers(activeUser.id) });
  const setStatus = useAction({
    run: (user: UserRecord) => adminService.updateUserStatus(activeUser.id, user.id, user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'),
    success: (user) => ({ title: `${user.displayName} is ${user.status === 'ACTIVE' ? 'active' : 'disabled'}` }),
    failureTitle: 'Status not changed',
  });

  return (
    <Section title="Demo users" description="You cannot change your own role or status." flush>
      <QueryView query={users}>
        {(rows) => (
          <DataTable
            caption="Demo users"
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
              { header: 'Status', cell: (u) => (u.status === 'ACTIVE' ? 'Active' : <strong className="text-danger">Disabled</strong>) },
              { header: 'Last opened', hideBelow: 'lg', cell: (u) => formatDateTime(u.lastLoginAt) },
              {
                header: 'Actions',
                cell: (u) =>
                  u.id !== activeUser.id && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" aria-label={`Change role for ${u.displayName}`} onClick={() => setEditing(u)}>
                        Change role
                      </Button>
                      <Button
                        variant={u.status === 'ACTIVE' ? 'outlineDanger' : 'secondary'}
                        size="sm"
                        disabled={setStatus.isPending}
                        aria-label={`${u.status === 'ACTIVE' ? 'Disable' : 'Enable'} ${u.displayName}`}
                        onClick={() => setStatus.mutate(u)}
                      >
                        {u.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                      </Button>
                    </div>
                  ),
              },
            ]}
          />
        )}
      </QueryView>
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && <RoleDialog user={editing} onClose={() => setEditing(null)} />}
      </Dialog>
    </Section>
  );
}
