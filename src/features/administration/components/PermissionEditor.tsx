import { useState } from 'react';
import { PERMISSION_GROUPS, permissionsFor, permissionsForRoles } from '@/src/app/config/permissions';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogContent } from '@/src/components/ui/Dialog';
import { Checkbox } from '@/src/components/ui/Checkbox';
import { PERMISSION_LABELS } from '@/src/features/administration/labels';
import { useAction } from '@/src/hooks/useAction';
import { cn, plural } from '@/src/lib/utils';
import { adminService } from '@/src/services';
import type { PermissionCode, UserRecord } from '@/src/types/domain';

/** Changes one person's permissions. Nothing is saved until "Save changes", and removals are confirmed. */
export function PermissionEditor({ user, onClose }: { user: UserRecord; onClose: () => void }) {
  const { activeUser } = useSession();
  const [original] = useState(() => permissionsFor(user));
  const [chosen, setChosen] = useState(original);
  const [asking, setAsking] = useState<'remove' | 'discard' | null>(null);
  const usual = permissionsForRoles(user.roles);
  const added = [...chosen].filter((p) => !original.has(p));
  const removed = [...original].filter((p) => !chosen.has(p));
  const changes = added.length + removed.length;

  const save = useAction({
    run: () => adminService.changePermissions(activeUser.id, [user.id], { add: added, remove: removed }),
    success: () => ({ title: `Permissions updated for ${user.displayName}` }),
    failureTitle: 'Permissions not updated',
    onSuccess: onClose,
  });

  function choose(permissions: PermissionCode[], on: boolean) {
    setAsking(null);
    setChosen((previous) => {
      const next = new Set(previous);
      for (const p of permissions) {
        if (on) next.add(p);
        else next.delete(p);
      }
      return next;
    });
  }

  const close = () => (changes > 0 && asking !== 'discard' ? setAsking('discard') : onClose());

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && close()}>
      <DialogContent mode="drawer" title={`Permissions for ${user.displayName}`} description={`${ROLE_BY_CODE[user.roles[0]].label}. "Role default" marks what the role gives.`}>
        <div className="space-y-5">
          {PERMISSION_GROUPS.map((group) => {
            const count = group.permissions.filter((p) => chosen.has(p)).length;
            const all = count === group.permissions.length;
            return (
              <fieldset key={group.name} className="rounded-lg border border-slate-200">
                <legend className="sr-only">{group.name}</legend>
                <label className="flex cursor-pointer items-center gap-3 border-b border-slate-200 bg-slate-50 px-3.5 py-3">
                  <Checkbox checked={all} partly={count > 0 && !all} onChange={() => choose(group.permissions, !all)} aria-label={`All ${group.name} permissions`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{group.name}</span>
                    <span className="block text-xs text-slate-600">{group.description}</span>
                  </span>
                  <span className="text-xs text-slate-600 tabular-nums">
                    {count} of {group.permissions.length}
                  </span>
                </label>
                <ul className="divide-y divide-slate-100">
                  {group.permissions.map((permission) => {
                    const isAdded = added.includes(permission);
                    const isRemoved = removed.includes(permission);
                    return (
                      <li key={permission}>
                        <label className={cn('flex min-h-11 cursor-pointer items-center gap-3 px-3.5 py-2 text-sm', isAdded && 'bg-brand-soft/60', isRemoved && 'bg-red-50')}>
                          <Checkbox checked={chosen.has(permission)} onChange={(e) => choose([permission], e.target.checked)} />
                          <span className="min-w-0 flex-1">{PERMISSION_LABELS[permission]}</span>
                          {usual.has(permission) && <span className="text-xs text-slate-600">Role default</span>}
                          {isAdded && <strong className="text-xs text-brand-dark">Adding</strong>}
                          {isRemoved && <strong className="text-xs text-danger">Removing</strong>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            );
          })}
        </div>
        <div className="sticky -bottom-5 -mx-5 mt-5 -mb-5 space-y-3 border-t border-slate-200 bg-white px-5 py-4 sm:-mx-6 sm:px-6">
          {asking ? (
            <>
              <Notice tone="warning" alert title={asking === 'remove' ? `Remove ${plural(removed.length, 'permission')}?` : 'Close without saving?'}>
                {asking === 'remove'
                  ? `${user.displayName} will lose: ${removed.map((p) => PERMISSION_LABELS[p].toLowerCase()).join(', ')}.`
                  : `${plural(changes, 'change')} will be lost.`}
              </Notice>
              <div className="flex justify-end gap-3">
                <Button variant="secondary" disabled={save.isPending} onClick={() => setAsking(null)}>
                  Keep editing
                </Button>
                {asking === 'remove' ? (
                  <Button variant="destructive" disabled={save.isPending} onClick={() => save.mutate(undefined)}>
                    Confirm removal
                  </Button>
                ) : (
                  <Button variant="destructive" onClick={onClose}>
                    Close without saving
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <p role="status" className="mr-auto text-sm text-slate-600">
                {changes === 0 ? 'No changes' : plural(changes, 'change')}
              </p>
              <Button variant="ghost" disabled={changes === 0 || save.isPending} onClick={() => setChosen(original)}>
                Undo changes
              </Button>
              <Button disabled={changes === 0 || save.isPending} onClick={() => (removed.length > 0 ? setAsking('remove') : save.mutate(undefined))}>
                {save.isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
