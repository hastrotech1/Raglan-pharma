import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Input } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { clientService } from '@/src/services';
import type { Client } from '@/src/types/domain';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter the pharmacy name.'),
  contactName: z.string().trim().min(1, 'Enter a contact name.'),
  phone: z.string().trim().min(1, 'Enter a phone number.'),
  email: z.email('Enter an email address like name@pharmacy.example.'),
  externalIdentifier: z.string(),
  line1: z.string().trim().min(1, 'Enter the first line of the address.'),
  line2: z.string().trim(),
  city: z.string().trim(),
  postcode: z.string().trim().min(1, 'Enter the postcode.'),
});

export function EditClientDialog({ client, onClose }: { client: Client; onClose: () => void }) {
  const { activeUser } = useSession();
  const address = client.addresses.find((a) => a.isDefault) ?? client.addresses[0];
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: client.name,
      contactName: client.contactName,
      phone: client.phone,
      email: client.email,
      externalIdentifier: client.externalIdentifier ?? '',
      line1: address?.line1 ?? '',
      line2: address?.line2 ?? '',
      city: address?.city ?? '',
      postcode: address?.postcode ?? '',
    },
  });
  const { errors } = formState;
  const save = useAction({
    run: ({ line1, line2, city, postcode, ...details }: z.infer<typeof schema>) =>
      clientService.updateClient(activeUser.id, client.id, { ...details, address: { line1, line2: line2 || undefined, city, postcode, country: address?.country ?? 'GB' } }),
    success: (saved) => ({ title: `${saved.name} updated`, description: 'Orders already placed keep the address they were given.' }),
    failureTitle: 'Client not updated',
    onSuccess: onClose,
  });
  return (
    <DialogContent title={`Edit ${client.name}`}>
      <form noValidate onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)} className="grid gap-4 sm:grid-cols-2">
        <FormField label="Pharmacy name" required error={errors.name?.message} className="sm:col-span-2">
          {(field) => <Input {...field} autoComplete="off" {...register('name')} />}
        </FormField>
        <FormField label="Contact name" required error={errors.contactName?.message}>
          {(field) => <Input {...field} autoComplete="off" {...register('contactName')} />}
        </FormField>
        <FormField label="Phone" required error={errors.phone?.message}>
          {(field) => <Input {...field} type="tel" autoComplete="off" {...register('phone')} />}
        </FormField>
        <FormField label="Email" required error={errors.email?.message}>
          {(field) => <Input {...field} type="email" autoComplete="off" {...register('email')} />}
        </FormField>
        <FormField label="Identifying reference" hint="Undecided (OD-14).">
          {(field) => <Input {...field} autoComplete="off" {...register('externalIdentifier')} />}
        </FormField>
        <FormField label="Address line 1" required error={errors.line1?.message} className="sm:col-span-2">
          {(field) => <Input {...field} autoComplete="off" {...register('line1')} />}
        </FormField>
        <FormField label="Address line 2" className="sm:col-span-2">
          {(field) => <Input {...field} autoComplete="off" {...register('line2')} />}
        </FormField>
        <FormField label="Town or city">{(field) => <Input {...field} autoComplete="off" {...register('city')} />}</FormField>
        <FormField label="Postcode" required error={errors.postcode?.message}>
          {(field) => <Input {...field} autoComplete="off" {...register('postcode')} />}
        </FormField>
        <div className="flex justify-end gap-3 sm:col-span-2">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
