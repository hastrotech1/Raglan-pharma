import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { FormField } from '@/src/components/forms/FormField';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { Button } from '@/src/components/ui/Button';
import { Input, Select, Textarea } from '@/src/components/ui/FormControls';
import { quantitySchema } from '@/src/features/warehouse/quantities';
import { useAction } from '@/src/hooks/useAction';
import { adminService, warehouseService } from '@/src/services';
import type { SubmitCheckInput } from '@/src/services/contracts';
import type { OrderSummaryView, WarehousePick } from '@/src/types/domain';

export const checkSchema = z
  .object({
    lines: z.array(z.object({ orderItemId: z.string(), ordered: z.number(), counted: quantitySchema })),
    result: z.string().min(1, 'Choose pass or fail.'),
    reasonCode: z.string(),
    reasonText: z.string().trim(),
  })
  .superRefine((value, ctx) => {
    if (value.result === 'PASS' && value.lines.some((l) => Number(l.counted) !== l.ordered)) {
      ctx.addIssue({ code: 'custom', path: ['result'], message: 'A check can pass only when every count equals the quantity ordered.' });
    }
    if (value.result === 'FAIL' && !value.reasonCode) ctx.addIssue({ code: 'custom', path: ['reasonCode'], message: 'Choose a reason.' });
    if (value.result === 'FAIL' && !value.reasonText) {
      ctx.addIssue({ code: 'custom', path: ['reasonText'], message: 'Say what was wrong, so the picker can put it right.' });
    }
  });

export function CheckForm({ order, pick, onDone }: { order: OrderSummaryView; pick: WarehousePick; onDone: () => void }) {
  const { activeUser } = useSession();
  const reasons = useQuery({ queryKey: ['reason-codes'], queryFn: () => adminService.getReasonCodes() });
  const { register, control, handleSubmit, formState } = useForm({
    resolver: zodResolver(checkSchema),
    defaultValues: {
      lines: pick.lines.map((l) => ({ orderItemId: l.orderItemId, ordered: l.orderedQty, counted: '' })),
      result: '',
      reasonCode: '',
      reasonText: '',
    },
  });
  const { errors } = formState;
  const result = useWatch({ control, name: 'result' });
  const submit = useAction({
    run: (input: SubmitCheckInput) => warehouseService.submitCheck(activeUser.id, order.id, input),
    success: ({ check }) =>
      check.result === 'PASS'
        ? { title: `${order.reference} passed`, description: 'It is ready to dispatch.' }
        : { title: `${order.reference} sent back`, description: 'The warehouse team has a re-pick to do.' },
    failureTitle: 'Check not saved',
    onSuccess: onDone,
  });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) =>
        void handleSubmit((value) => {
          const failed = value.result === 'FAIL';
          submit.mutate({
            result: failed ? 'FAIL' : 'PASS',
            ...(failed && { reasonCode: value.reasonCode, reasonText: value.reasonText }),
            lines: value.lines.map((l) => ({ orderItemId: l.orderItemId, actualQty: Number(l.counted) })),
          });
        })(event)
      }
    >
      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
        {pick.lines.map((line, index) => (
          <li key={line.orderItemId} className="flex items-start justify-between gap-4 p-3.5">
            <div className="min-w-0 text-sm">
              <p className="font-bold">{line.productName}</p>
              <p className="font-mono text-xs text-slate-600">{line.productCode}</p>
              <p className="mt-1.5 flex flex-wrap gap-x-4">
                <span>
                  Ordered <strong className="text-base tabular-nums">{line.orderedQty}</strong>
                </span>
                <span className={line.quantityPicked === line.orderedQty ? undefined : 'text-danger'}>
                  Picked <strong className="text-base tabular-nums">{line.quantityPicked}</strong>
                </span>
              </p>
            </div>
            <FormField label="Counted" error={errors.lines?.[index]?.counted?.message} className="w-28 shrink-0">
              {(props) => (
                <Input
                  {...props}
                  aria-label={`Quantity counted, ${line.productName}`}
                  inputMode="numeric"
                  autoComplete="off"
                  className="h-12 text-center text-lg font-bold tabular-nums"
                  {...register(`lines.${index}.counted`)}
                />
              )}
            </FormField>
          </li>
        ))}
      </ul>
      <fieldset aria-describedby={errors.result ? 'result-error' : undefined}>
        <legend className="mb-1.5 text-sm font-semibold">Result (required)</legend>
        <div className="grid grid-cols-2 gap-3">
          {[
            { value: 'PASS', label: 'Pass' },
            { value: 'FAIL', label: 'Fail, re-pick' },
          ].map((option) => (
            <label
              key={option.value}
              className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-md border border-slate-300 px-3.5 text-sm font-bold has-checked:border-brand has-checked:bg-brand-soft/60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand"
            >
              <input type="radio" value={option.value} className="h-4 w-4 accent-brand" {...register('result')} />
              {option.label}
            </label>
          ))}
        </div>
        {errors.result && (
          <Notice tone="danger" alert className="mt-3">
            <span id="result-error">{errors.result.message}</span>
          </Notice>
        )}
      </fieldset>
      {result === 'FAIL' && (
        <>
          <FormField label="Reason" required error={errors.reasonCode?.message}>
            {(props) => (
              <Select {...props} {...register('reasonCode')}>
                <option value="">Choose a reason</option>
                {reasons.data
                  ?.filter((r) => r.category === 'CHECK_DISCREPANCY')
                  .map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
              </Select>
            )}
          </FormField>
          <FormField label="What was wrong" required error={errors.reasonText?.message}>
            {(props) => <Textarea {...props} {...register('reasonText')} />}
          </FormField>
          <div>
            <DecisionNote id="OD-11" />
            <DecisionNote id="OD-05" />
          </div>
        </>
      )}
      <Button type="submit" size="lg" className="w-full" variant={result === 'FAIL' ? 'destructive' : 'primary'} disabled={submit.isPending}>
        {submit.isPending ? 'Saving…' : result === 'FAIL' ? 'Fail and send back' : 'Save check'}
      </Button>
    </form>
  );
}
