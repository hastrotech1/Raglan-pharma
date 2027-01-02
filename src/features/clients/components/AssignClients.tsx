import { useState } from 'react';
import { useSession } from '@/src/app/providers/SessionContext';
import { Button } from '@/src/components/ui/Button';
import { Label, Select } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { plural } from '@/src/lib/utils';
import { clientService } from '@/src/services';

/** Moves clients to one salesman. Used for several at once, and for one on its own page. */
export function AssignClients({ clientIds, currentId, onDone }: { clientIds: string[]; currentId?: string | null; onDone: () => void }) {
  const { activeUser, usersQuery } = useSession();
  const salesmen = (usersQuery.data ?? []).filter((u) => u.status === 'ACTIVE' && u.roles.includes('SALESMAN') && u.id !== currentId);
  const [salesmanId, setSalesmanId] = useState('');
  const assign = useAction({
    run: () => clientService.assignClients(activeUser.id, clientIds, salesmanId),
    success: (clients) => ({
      title: `${plural(clients.length, 'client')} assigned to ${salesmen.find((u) => u.id === salesmanId)?.displayName}`,
      description: 'They can now see these clients and their submitted orders.',
    }),
    failureTitle: 'Clients not assigned',
    onSuccess: onDone,
  });
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-full sm:w-64">
        <Label htmlFor="assign-salesman">Assign to</Label>
        <Select id="assign-salesman" value={salesmanId} onChange={(e) => setSalesmanId(e.target.value)}>
          <option value="">Choose a salesman</option>
          {salesmen.map((u) => (
            <option key={u.id} value={u.id}>
              {u.displayName}
            </option>
          ))}
        </Select>
      </div>
      <Button size="lg" disabled={!salesmanId || assign.isPending} onClick={() => assign.mutate(undefined)}>
        Assign
      </Button>
      <Button size="lg" variant="ghost" onClick={onDone}>
        Cancel
      </Button>
    </div>
  );
}
