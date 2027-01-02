import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { FormField } from '@/src/components/forms/FormField';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { QueueRow } from '@/src/components/shared/QueueRow';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogContent } from '@/src/components/ui/Dialog';
import { Input } from '@/src/components/ui/FormControls';
import { quantitySchema, totalUnits } from '@/src/features/warehouse/quantities';
import { useAction } from '@/src/hooks/useAction';
import { useSelectedOrder } from '@/src/hooks/useSelectedOrder';
import { formatDateTime, plural } from '@/src/lib/utils';
import { warehouseService } from '@/src/services';
import type { PickLineInput } from '@/src/services/contracts';
import type { OrderSummaryView, WarehouseCheck } from '@/src/types/domain';

const schema = z.object({
  lines: z.array(
    z
      .object({ orderItemId: z.string(), ordered: z.number(), picked: quantitySchema })
      .refine((l) => Number(l.picked) <= l.ordered, { path: ['picked'], message: 'More than ordered.' }),
  ),
});

function PickForm({ order, failedCheck, onDone }: { order: OrderSummaryView; failedCheck: WarehouseCheck | null; onDone: () => void }) {
  const { activeUser } = useSession();
  const { register, control, handleSubmit, setValue, watch, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { lines: order.lines.map((l) => ({ orderItemId: l.id, ordered: l.quantity, picked: '' })) },
  });
  const [shortage, setShortage] = useState<'split' | 'keep'>('split');
  const { fields } = useFieldArray({ control, name: 'lines' });
  const short = watch('lines').some((l) => /^\d+$/.test(l.picked) && Number(l.picked) < l.ordered);
  const confirm = useAction({
    run: (lines: PickLineInput[]) => warehouseService.confirmPick(activeUser.id, order.id, lines, short && shortage === 'split'),
    success: ({ backOrderReference }) => ({
      title: `${order.reference} picked`,
      description: backOrderReference ? `The shortage is on back order ${backOrderReference}.` : 'It is waiting for a supervisor check.',
    }),
    failureTitle: 'Pick not confirmed',
    onSuccess: onDone,
  });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) =>
        void handleSubmit(({ lines }) => confirm.mutate(lines.map((l) => ({ orderItemId: l.orderItemId, quantityPicked: Number(l.picked) }))))(event)
      }
    >
      {failedCheck && (
        <Notice tone="danger" title="Why this came back">
          <p>{failedCheck.reasonText}</p>
          <p className="text-xs">
            {failedCheck.checkedByName}, {formatDateTime(failedCheck.checkedAt)}
          </p>
        </Notice>
      )}
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => order.lines.forEach((l, i) => setValue(`lines.${i}.picked`, String(l.quantity), { shouldValidate: true }))}>
          Everything picked in full
        </Button>
      </div>
      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
        {fields.map((field, index) => {
          const line = order.lines[index];
          return (
            <li key={field.id} className="flex items-start justify-between gap-4 p-3.5">
              <div className="min-w-0 text-sm">
                <p className="font-bold">{line.productNameSnapshot}</p>
                <p className="font-mono text-xs text-slate-600">{line.productCodeSnapshot}</p>
                <p className="mt-1.5">
                  Ordered <strong className="text-base tabular-nums">{line.quantity}</strong>
                </p>
              </div>
              <FormField label="Picked" error={formState.errors.lines?.[index]?.picked?.message} className="w-28 shrink-0">
                {(props) => (
                  <Input
                    {...props}
                    aria-label={`Quantity picked, ${line.productNameSnapshot}`}
                    inputMode="numeric"
                    autoComplete="off"
                    className="h-12 text-center text-lg font-bold tabular-nums"
                    {...register(`lines.${index}.picked`)}
                  />
                )}
              </FormField>
            </li>
          );
        })}
      </ul>
      {short && (
        <Notice tone="warning" title="Less than ordered">
          <fieldset className="mt-1 space-y-1">
            <legend>What should happen to the rest?</legend>
            {(
              [
                ['split', 'Send what was picked and put the rest on a back order'],
                ['keep', 'Keep the order whole. The check will fail and it comes back here'],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold">
                <input type="radio" name="shortage" className="h-4 w-4 shrink-0 accent-brand" checked={shortage === value} onChange={() => setShortage(value)} />
                {label}
              </label>
            ))}
          </fieldset>
          <DecisionNote id="OD-12" className="mt-1" />
        </Notice>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={confirm.isPending}>
        {confirm.isPending ? 'Confirming…' : 'Confirm pick'}
      </Button>
    </form>
  );
}

export default function WarehousePickPage() {
  const { activeUser } = useSession();
  const [selectedId, select] = useSelectedOrder();
  const queue = useQuery({ queryKey: ['pick-queue', activeUser.id], queryFn: () => warehouseService.getPickQueue(activeUser.id) });
  const selected = queue.data?.find((i) => i.order.id === selectedId);

  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Picking' }]} title="Picking" description="Released orders. Re-picks come first." />
      <Section title="Orders to pick" flush>
        <QueryView query={queue}>
          {(items) =>
            items.length === 0 ? (
              <EmptyState title="Nothing to pick" description="Orders appear here once they are released." />
            ) : (
              <ul className="divide-y divide-slate-200">
                {items.map(({ order, pickList, isRepick, latestCheck }) => (
                  <QueueRow
                    key={order.id}
                    order={order}
                    action={
                      (order.allowedActions.includes('pick') || order.allowedActions.includes('re-pick')) && (
                        <Button size="lg" className="w-full sm:w-auto" onClick={() => select(order.id)}>
                          {isRepick ? 'Re-pick' : 'Pick'}
                        </Button>
                      )
                    }
                  >
                    <p>
                      {plural(order.lines.length, 'product')}, {plural(totalUnits(order.lines), 'unit')}
                      {pickList && `, pick list ${pickList.reference}`}
                    </p>
                    {isRepick && (
                      <p className="text-danger">
                        <strong>Check failed.</strong> {latestCheck?.reasonText}
                      </p>
                    )}
                  </QueueRow>
                ))}
              </ul>
            )
          }
        </QueryView>
        <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
          <DecisionNote id="OD-11" />
          <DecisionNote id="OD-16" />
        </div>
      </Section>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
        {selected && (
          <DialogContent mode="drawer" title={`${selected.isRepick ? 'Re-pick' : 'Pick'} ${selected.order.reference}`} description={selected.order.clientName}>
            <PickForm order={selected.order} failedCheck={selected.isRepick ? selected.latestCheck : null} onDone={() => select(null)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
