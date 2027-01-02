import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { FormField } from '@/src/components/forms/FormField';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { Button } from '@/src/components/ui/Button';
import { DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Select, Textarea } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { adminService, orderService } from '@/src/services';
import type { OrderSummaryView } from '@/src/types/domain';

const schema = z.object({
  reasonCode: z.string().min(1, 'Choose a reason.'),
  reasonText: z.string().trim().min(1, 'Explain why.').max(500, 'Use 500 characters or fewer.'),
});

export function CancelOrderDialog({ order, onClose }: { order: OrderSummaryView; onClose: () => void }) {
  const { activeUser } = useSession();
  const reasons = useQuery({ queryKey: ['reason-codes'], queryFn: () => adminService.getReasonCodes() });
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { reasonCode: '', reasonText: '' } });
  const cancel = useAction({
    run: (values: z.infer<typeof schema>) => orderService.cancelOrder(activeUser.id, order.id, values),
    success: () => ({ title: `${order.reference} cancelled` }),
    failureTitle: 'Order not cancelled',
    onSuccess: onClose,
  });
  return (
    <DialogContent title={`Cancel ${order.reference}?`} description="This cannot be undone. Anyone working on the order is told in the app.">
      <form noValidate className="space-y-4" onSubmit={(event) => void handleSubmit((values) => cancel.mutate(values))(event)}>
        <FormField label="Reason" required error={formState.errors.reasonCode?.message}>
          {(field) => (
            <Select {...field} {...register('reasonCode')}>
              <option value="">Choose a reason</option>
              {reasons.data
                ?.filter((r) => r.category === 'ORDER_CANCELLATION')
                .map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
            </Select>
          )}
        </FormField>
        <FormField label="Explanation" required error={formState.errors.reasonText?.message}>
          {(field) => <Textarea {...field} {...register('reasonText')} />}
        </FormField>
        <DecisionNote id="OD-17" />
        <div className="flex justify-end gap-3">
          <DialogClose asChild>
            <Button variant="secondary">Keep order</Button>
          </DialogClose>
          <Button type="submit" variant="destructive" disabled={cancel.isPending}>
            Cancel order
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
