import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Input, Select } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { plural } from '@/src/lib/utils';
import { clientService } from '@/src/services';
import type { ProductView } from '@/src/types/domain';

const productSchema = z.object({
  name: z.string().trim().min(1, 'Enter the product name.'),
  code: z.string().trim().min(1, 'Enter a product code.'),
  packSize: z.string().trim().min(1, 'Enter the pack size.'),
  unitOfMeasure: z.string().trim().min(1, 'Enter the unit.'),
  listPrice: z.string().trim().regex(/^(\d+(\.\d{1,2})?)?$/, 'Enter a price such as 4.25, or leave it empty.'),
  active: z.string(),
});

/** Adds a product, or edits one when `product` is given. */
export function ProductDialog({ product, onClose }: { product?: ProductView; onClose: () => void }) {
  const { activeUser } = useSession();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name ?? '',
      code: product?.code ?? '',
      packSize: product?.packSize ?? '',
      unitOfMeasure: product?.unitOfMeasure ?? 'Pack',
      listPrice: product?.listPrice ?? '',
      active: product?.active === false ? 'no' : 'yes',
    },
  });
  const { errors } = formState;
  const save = useAction({
    run: (values: z.infer<typeof productSchema>) =>
      clientService.saveProduct(activeUser.id, { ...values, id: product?.id, listPrice: values.listPrice || null, active: values.active === 'yes' }),
    success: (saved) => ({ title: `${saved.name} ${product ? 'updated' : 'added'}`, description: product ? 'Orders already placed keep their price.' : 'It has no stock until some is recorded.' }),
    failureTitle: product ? 'Product not updated' : 'Product not added',
    onSuccess: onClose,
  });
  return (
    <DialogContent title={product ? `Edit ${product.name}` : 'Add a product'}>
      <form noValidate onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)} className="grid gap-4 sm:grid-cols-2">
        <FormField label="Name" required error={errors.name?.message} className="sm:col-span-2">
          {(field) => <Input {...field} autoComplete="off" {...register('name')} />}
        </FormField>
        <FormField label="Code" required error={errors.code?.message}>
          {(field) => <Input {...field} autoComplete="off" className="font-mono uppercase" {...register('code')} />}
        </FormField>
        <FormField label="Price (£)" error={errors.listPrice?.message} hint="Not final (OD-09).">
          {(field) => <Input {...field} inputMode="decimal" autoComplete="off" {...register('listPrice')} />}
        </FormField>
        <FormField label="Pack size" required error={errors.packSize?.message}>
          {(field) => <Input {...field} autoComplete="off" placeholder="28 Tablets" {...register('packSize')} />}
        </FormField>
        <FormField label="Unit" required error={errors.unitOfMeasure?.message}>
          {(field) => <Input {...field} autoComplete="off" {...register('unitOfMeasure')} />}
        </FormField>
        <FormField label="Can be ordered" className="sm:col-span-2">
          {(field) => (
            <Select {...field} {...register('active')}>
              <option value="yes">Yes</option>
              <option value="no">No, hide it from new orders</option>
            </Select>
          )}
        </FormField>
        <div className="flex justify-end gap-3 sm:col-span-2">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : product ? 'Save changes' : 'Add product'}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}

const stockSchema = z
  .object({ kind: z.enum(['RECEIVE', 'COUNT']), quantity: z.string().trim().regex(/^\d{1,6}$/, 'Enter a whole number.'), note: z.string().trim() })
  .superRefine((value, ctx) => {
    if (value.kind === 'RECEIVE' && Number(value.quantity) === 0) ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'Enter 1 or more.' });
    if (value.kind === 'COUNT' && !value.note) ctx.addIssue({ code: 'custom', path: ['note'], message: 'Say why the count is different.' });
  });

export function StockDialog({ product, onClose }: { product: ProductView; onClose: () => void }) {
  const { activeUser } = useSession();
  const { register, control, handleSubmit, formState } = useForm({ resolver: zodResolver(stockSchema), defaultValues: { kind: 'RECEIVE' as const, quantity: '', note: '' } });
  const { errors } = formState;
  const kind = useWatch({ control, name: 'kind' }) as 'RECEIVE' | 'COUNT';
  const save = useAction({
    run: (values: z.infer<typeof stockSchema>) => clientService.adjustStock(activeUser.id, product.id, { ...values, quantity: Number(values.quantity) }),
    success: ({ product: saved, releasedReferences }) => ({
      title: `${saved.name}: ${plural(saved.stockOnHand, 'unit')} in the warehouse`,
      description: releasedReferences.length > 0 ? `Back orders released: ${releasedReferences.join(', ')}.` : undefined,
    }),
    failureTitle: 'Stock not recorded',
    onSuccess: onClose,
  });
  return (
    <DialogContent title={`Stock of ${product.name}`} description={`${product.stockOnHand} in the warehouse, ${product.reserved} on open orders, ${product.available} free.`}>
      <form noValidate onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)} className="space-y-4">
        <FormField label="What happened">
          {(field) => (
            <Select {...field} {...register('kind')}>
              <option value="RECEIVE">Stock arrived</option>
              <option value="COUNT">Correct the count</option>
            </Select>
          )}
        </FormField>
        <FormField label={kind === 'COUNT' ? 'Units counted' : 'Units received'} required error={errors.quantity?.message}>
          {(field) => <Input {...field} inputMode="numeric" autoComplete="off" {...register('quantity')} />}
        </FormField>
        <FormField label="Note" required={kind === 'COUNT'} error={errors.note?.message}>
          {(field) => <Input {...field} autoComplete="off" {...register('note')} />}
        </FormField>
        <div className="flex justify-end gap-3">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Record stock'}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
