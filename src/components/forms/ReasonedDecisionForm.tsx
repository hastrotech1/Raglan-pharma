import type { ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { DialogClose } from '@/src/components/ui/Dialog';
import { Select, Textarea } from '@/src/components/ui/FormControls';
import { cn } from '@/src/lib/utils';
import { adminService } from '@/src/services';
import type { ReasonCodeCategory, ReasonOutcome } from '@/src/types/domain';

export interface DecisionOption<T extends ReasonOutcome> {
  value: T;
  label: string;
  effect: string;
  submitLabel: string;
  tone: 'primary' | 'destructive';
}

const schema = z.object({
  decision: z.string().min(1, 'Choose a decision.'),
  reasonCode: z.string().min(1, 'Choose a reason.'),
  reasonText: z.string().trim().min(1, 'Explain the decision.').max(500, 'Use 500 characters or fewer.'),
});

/** A person's decision with a reason. Nothing is preselected, so nobody approves by habit. */
export function ReasonedDecisionForm<T extends ReasonOutcome>({
  category,
  options,
  busy,
  note,
  onSubmit,
}: {
  category: ReasonCodeCategory;
  options: Array<DecisionOption<T>>;
  busy: boolean;
  note?: ReactNode;
  onSubmit: (input: { decision: T; reasonCode: string; reasonText: string }) => void;
}) {
  const reasons = useQuery({ queryKey: ['reason-codes'], queryFn: () => adminService.getReasonCodes() });
  const { register, control, handleSubmit, setValue, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { decision: '', reasonCode: '', reasonText: '' },
  });
  const { errors } = formState;
  const chosen = useWatch({ control, name: 'decision' });
  const option = options.find((o) => o.value === chosen);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) =>
        void handleSubmit((values) => {
          if (option) onSubmit({ ...values, decision: option.value });
        })(event)
      }
    >
      <fieldset aria-describedby={errors.decision ? 'decision-error' : undefined}>
        <legend className="mb-1.5 text-sm font-semibold">Decision (required)</legend>
        <div className="space-y-2">
          {options.map((o) => (
            <label
              key={o.value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-md border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand',
                chosen === o.value ? 'border-brand bg-brand-soft/60' : 'border-slate-300',
              )}
            >
              <input type="radio" value={o.value} className="mt-1 accent-brand" {...register('decision', { onChange: () => setValue('reasonCode', '') })} />
              <span>
                <span className="block text-sm font-bold">{o.label}</span>
                <span className="block text-sm text-slate-600">{o.effect}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.decision && (
          <p id="decision-error" className="mt-1.5 text-xs font-semibold text-danger">
            {errors.decision.message}
          </p>
        )}
      </fieldset>
      <FormField label="Reason" required error={errors.reasonCode?.message} hint="Reasons are subject to Raglan approval.">
        {(field) => (
          <Select {...field} {...register('reasonCode')}>
            <option value="">{option ? 'Choose a reason' : 'Choose a decision first'}</option>
            {reasons.data
              ?.filter((r) => r.category === category && r.outcome === option?.value)
              .map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
          </Select>
        )}
      </FormField>
      <FormField label="Explanation" required error={errors.reasonText?.message}>
        {(field) => <Textarea {...field} {...register('reasonText')} />}
      </FormField>
      {note}
      <div className="flex justify-end gap-3 pt-1">
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant={option?.tone ?? 'primary'} disabled={busy}>
          {busy ? 'Saving…' : (option?.submitLabel ?? 'Record decision')}
        </Button>
      </div>
    </form>
  );
}
