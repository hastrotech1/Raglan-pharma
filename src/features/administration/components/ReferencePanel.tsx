import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { FormField } from '@/src/components/forms/FormField';
import { Section } from '@/src/components/layout/Section';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Input } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { adminService } from '@/src/services';
import type { ReasonCode, ReasonCodeCategory, ReasonOutcome } from '@/src/types/domain';

interface List {
  title: string;
  category: ReasonCodeCategory;
  outcome?: ReasonOutcome;
}

const LISTS: List[] = [
  { title: 'Credit approved', category: 'CREDIT_DECISION', outcome: 'APPROVED' },
  { title: 'Credit rejected', category: 'CREDIT_DECISION', outcome: 'REJECTED' },
  { title: 'Flagged order released', category: 'ACCOUNT_REVIEW', outcome: 'RELEASE' },
  { title: 'Flagged order kept on hold', category: 'ACCOUNT_REVIEW', outcome: 'HOLD' },
  { title: 'Supervisor check failed', category: 'CHECK_DISCREPANCY' },
  { title: 'Order cancelled', category: 'ORDER_CANCELLATION' },
];

const schema = z.object({ label: z.string().trim().min(1, 'Enter the reason.').max(80, 'Use 80 characters or fewer.') });

function ReasonDialog({ list, reason, onClose }: { list: List; reason?: ReasonCode; onClose: () => void }) {
  const { activeUser } = useSession();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { label: reason?.label ?? '' } });
  const save = useAction({
    run: ({ label }: z.infer<typeof schema>) =>
      adminService.saveReasonCode(activeUser.id, { id: reason?.id, category: list.category, outcome: list.outcome, label, active: reason?.active ?? true }),
    success: () => ({ title: reason ? 'Reason changed' : 'Reason added' }),
    failureTitle: 'Reason not saved',
    onSuccess: onClose,
  });
  return (
    <DialogContent title={reason ? 'Edit reason' : 'Add a reason'} description={`${list.title}.${reason ? ' Records that already use it show the new wording.' : ''}`}>
      <form noValidate className="space-y-4" onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)}>
        <FormField label="Reason" required error={formState.errors.label?.message}>
          {(field) => <Input {...field} autoComplete="off" {...register('label')} />}
        </FormField>
        <div className="flex justify-end gap-3">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button type="submit" disabled={save.isPending}>
            Save reason
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}

export function ReferencePanel() {
  const { activeUser } = useSession();
  const [open, setOpen] = useState<{ list: List; reason?: ReasonCode } | null>(null);
  const reasons = useQuery({ queryKey: ['all-reason-codes', activeUser.id], queryFn: () => adminService.getAllReasonCodes(activeUser.id) });
  const setActive = useAction({
    run: (reason: ReasonCode) => adminService.saveReasonCode(activeUser.id, { ...reason, active: !reason.active }),
    success: (reason) => ({ title: `"${reason.label}" ${reason.active ? 'is in use again' : 'retired'}` }),
    failureTitle: 'Reason not changed',
  });
  return (
    <>
      <p className="text-sm text-slate-600">The reasons people choose from. A retired reason stays on old records but cannot be chosen again.</p>
      <QueryView query={reasons}>
        {(all) => (
          <div className="grid gap-6 lg:grid-cols-2">
            {LISTS.map((list) => (
              <Section
                key={list.title}
                title={list.title}
                flush
                action={
                  <Button variant="secondary" size="sm" aria-label={`Add a reason: ${list.title}`} onClick={() => setOpen({ list })}>
                    Add
                  </Button>
                }
              >
                <ul className="divide-y divide-slate-200">
                  {all
                    .filter((r) => r.category === list.category && r.outcome === list.outcome)
                    .map((reason) => (
                      <li key={reason.id} className="flex items-center gap-2 px-4 py-2.5 sm:px-5">
                        <span className="min-w-0 flex-1 text-sm">
                          {reason.label}
                          {!reason.active && <span className="text-slate-600"> (retired)</span>}
                        </span>
                        <Button variant="ghost" size="sm" aria-label={`Edit ${reason.label}`} onClick={() => setOpen({ list, reason })}>
                          Edit
                        </Button>
                        <Button variant="ghost" size="sm" aria-label={`${reason.active ? 'Retire' : 'Use again'}: ${reason.label}`} disabled={setActive.isPending} onClick={() => setActive.mutate(reason)}>
                          {reason.active ? 'Retire' : 'Use again'}
                        </Button>
                      </li>
                    ))}
                </ul>
              </Section>
            ))}
          </div>
        )}
      </QueryView>
      <Dialog open={Boolean(open)} onOpenChange={(next) => !next && setOpen(null)}>
        {open && <ReasonDialog list={open.list} reason={open.reason} onClose={() => setOpen(null)} />}
      </Dialog>
    </>
  );
}
