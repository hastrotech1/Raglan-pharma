import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PERMISSION_GROUPS, permissionsFor, ROLE_PERMISSION_MATRIX } from '@/src/app/config/permissions';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Label, Select } from '@/src/components/ui/FormControls';
import { Checkbox } from '@/src/components/ui/Checkbox';
import { PermissionEditor } from '@/src/features/administration/components/PermissionEditor';
import { UserFilters, useUserFilters } from '@/src/features/administration/components/UserFilters';
import { PERMISSION_LABELS } from '@/src/features/administration/labels';
import { useAction } from '@/src/hooks/useAction';
import { plural } from '@/src/lib/utils';
import { adminService } from '@/src/services';
import type { PermissionCode } from '@/src/types/domain';

const ALL = PERMISSION_GROUPS.flatMap((g) => g.permissions);
const asPermission = (value: string) => ALL.find((p) => p === value);

function PermissionOptions() {
  return PERMISSION_GROUPS.map((group) => (
    <optgroup key={group.name} label={group.name}>
      {group.permissions.map((p) => (
        <option key={p} value={p}>
          {PERMISSION_LABELS[p]}
        </option>
      ))}
    </optgroup>
  ));
}

/** Gives one permission to everyone ticked, or takes it away. */
function BulkBar({ userIds, onDone }: { userIds: string[]; onDone: () => void }) {
  const { activeUser } = useSession();
  const [permission, setPermission] = useState<PermissionCode | undefined>();
  const [confirming, setConfirming] = useState(false);
  const people = plural(userIds.length, 'user');
  const change = useAction({
    run: ({ code, on }: { code: PermissionCode; on: boolean }) => adminService.changePermissions(activeUser.id, userIds, on ? { add: [code] } : { remove: [code] }),
    success: (_users, { code, on }) => ({ title: `"${PERMISSION_LABELS[code]}" ${on ? 'added to' : 'removed from'} ${people}` }),
    failureTitle: 'Permissions not updated',
    onSuccess: () => {
      setConfirming(false);
      onDone();
    },
  });
  return (
    <div role="region" aria-label="Change selected users" className="flex flex-wrap items-end gap-3 border-b border-green-300 bg-brand-soft/60 px-4 py-3 sm:px-5">
      <p role="status" className="mr-auto self-center text-sm font-bold text-brand-deep">
        {people} selected
      </p>
      <div className="w-full sm:w-64">
        <Label htmlFor="bulk-permission">Permission</Label>
        <Select id="bulk-permission" value={permission ?? ''} onChange={(e) => setPermission(asPermission(e.target.value))}>
          <option value="">Choose a permission</option>
          <PermissionOptions />
        </Select>
      </div>
      <Button size="lg" disabled={!permission || change.isPending} onClick={() => permission && change.mutate({ code: permission, on: true })}>
        Add
      </Button>
      <Button size="lg" variant="outlineDanger" disabled={!permission || change.isPending} onClick={() => setConfirming(true)}>
        Remove
      </Button>
      <Button size="lg" variant="ghost" onClick={onDone}>
        Clear selection
      </Button>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        {permission && (
          <DialogContent title={`Remove "${PERMISSION_LABELS[permission]}"?`} description={`${people} will lose this permission at once.`}>
            <div className="flex justify-end gap-3">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button variant="destructive" disabled={change.isPending} onClick={() => change.mutate({ code: permission, on: false })}>
                Confirm removal
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

export function PermissionsPanel() {
  const { activeUser } = useSession();
  // The person being edited is in the address, so the user list can link straight to them.
  const [params, setParams] = useSearchParams();
  const filters = useUserFilters();
  const [holding, setHolding] = useState<PermissionCode | undefined>();
  const [ticked, setTicked] = useState<string[]>([]);
  const users = useQuery({ queryKey: ['users', activeUser.id], queryFn: () => adminService.getUsers(activeUser.id) });
  const editing = users.data?.find((u) => u.id === params.get('user') && u.id !== activeUser.id);
  const edit = (id: string | null) => setParams(id ? { tab: 'permissions', user: id } : { tab: 'permissions' });

  return (
    <>
      <Notice>
        Changes apply at once, across menus, pages and actions. This version has no server, so it is not a security control: the real API must check every permission itself.
      </Notice>
      <Section title="Users and permissions" description="Each person starts with their role's permissions. You cannot change your own." flush>
        <UserFilters filters={filters}>
          <div>
            <Label htmlFor="holds-permission">Has permission</Label>
            <Select id="holds-permission" value={holding ?? ''} onChange={(e) => setHolding(asPermission(e.target.value))}>
              <option value="">Any</option>
              <PermissionOptions />
            </Select>
          </div>
        </UserFilters>
        <QueryView query={users}>
          {(all) => {
            const rows = all.filter((u) => filters.matches(u) && (!holding || permissionsFor(u).has(holding)));
            const selectable = rows.filter((u) => u.id !== activeUser.id).map((u) => u.id);
            // Only people on screen are ever changed, so a filter cannot hide who is affected.
            const selected = ticked.filter((id) => selectable.includes(id));
            const allTicked = selectable.length > 0 && selected.length === selectable.length;
            if (rows.length === 0) {
              return (
                <EmptyState
                  title="No users match"
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        filters.clear();
                        setHolding(undefined);
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              );
            }
            return (
              <>
                <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 px-4 py-2 text-sm font-semibold sm:px-5">
                  <Checkbox checked={allTicked} partly={selected.length > 0 && !allTicked} onChange={() => setTicked(allTicked ? [] : selectable)} />
                  Select all shown
                </label>
                {selected.length > 0 && <BulkBar userIds={selected} onDone={() => setTicked([])} />}
                <DataTable
                  caption="Users and permissions"
                  rows={rows}
                  rowKey={(u) => u.id}
                  columns={[
                    {
                      header: 'Select',
                      cell: (u) =>
                        u.id !== activeUser.id && (
                          <Checkbox
                            aria-label={`Select ${u.displayName}`}
                            checked={selected.includes(u.id)}
                            onChange={(e) => setTicked(e.target.checked ? [...selected, u.id] : selected.filter((id) => id !== u.id))}
                          />
                        ),
                    },
                    {
                      header: 'User',
                      rowHeader: true,
                      cell: (u) => (
                        <>
                          <span className="block">{u.displayName}</span>
                          <span className="block text-xs font-normal text-slate-600">{ROLE_BY_CODE[u.roles[0]].label}</span>
                        </>
                      ),
                    },
                    {
                      header: 'Permissions',
                      cell: (u) => (
                        <>
                          <span className="block tabular-nums">{permissionsFor(u).size}</span>
                          {u.permissionChanges && (
                            <span className="block text-xs text-warning">
                              {[
                                u.permissionChanges.added.length > 0 && `${u.permissionChanges.added.length} added`,
                                u.permissionChanges.removed.length > 0 && `${u.permissionChanges.removed.length} removed`,
                              ]
                                .filter(Boolean)
                                .join(', ')}
                            </span>
                          )}
                        </>
                      ),
                    },
                    { header: 'Status', hideBelow: 'sm', cell: (u) => (u.status === 'ACTIVE' ? 'Active' : <strong className="text-danger">Disabled</strong>) },
                    {
                      header: 'Actions',
                      cell: (u) =>
                        u.id === activeUser.id ? (
                          <span className="text-xs text-slate-600">You</span>
                        ) : (
                          <Button variant="secondary" size="sm" aria-label={`Manage permissions for ${u.displayName}`} onClick={() => edit(u.id)}>
                            Manage permissions
                          </Button>
                        ),
                    },
                  ]}
                />
              </>
            );
          }}
        </QueryView>
      </Section>
      {editing && <PermissionEditor key={editing.id} user={editing} onClose={() => edit(null)} />}
      <Section title="What each role starts with" description="Proposed by the architecture document. Subject to Raglan approval.">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {ROLE_DEFINITIONS.map((role) => (
            <div key={role.code}>
              <h3 className="text-sm font-bold">{role.label}</h3>
              <ul className="mt-1.5 space-y-1 text-sm text-slate-700">
                {ROLE_PERMISSION_MATRIX[role.code].map((permission) => (
                  <li key={permission}>{PERMISSION_LABELS[permission]}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
