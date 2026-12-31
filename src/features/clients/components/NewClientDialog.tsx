import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { FormField } from '@/src/components/forms/FormField';
import { Button, ButtonLink } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Input } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { clientService } from '@/src/services';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter the pharmacy name.'),
  contactName: z.string().trim().min(1, 'Enter a contact name.'),
  phone: z.string().trim().min(1, 'Enter a phone number.'),
  email: z.email('Enter an email address like name@pharmacy.example.'),
  externalIdentifier: z.string(),
  line1: z.string().trim().min(1, 'Enter the first line of the address.'),
  city: z.string().trim(),
  postcode: z.string().trim().min(1, 'Enter the postcode.'),
});
type Values = z.infer<typeof schema>;

export function NewClientDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { activeUser } = useSession();
  const { register, handleSubmit, reset, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', contactName: '', phone: '', email: '', externalIdentifier: '', line1: '', city: '', postcode: '' },
  });
  const { errors } = formState;
  const create = useAction({
    run: ({ line1, city, postcode, ...client }: Values) =>
      clientService.createProspectClient(activeUser.id, { ...client, address: { line1, city, postcode: postcode.toUpperCase(), country: 'GB' } }),
    success: ({ client }) => ({ title: `${client.name} added as a prospect` }),
    failureTitle: 'Client not added',
  });

  function change(next: boolean) {
    onOpenChange(next);
    if (!next) {
      reset();
      create.reset();
    }
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent title="Add a new client" description="The client starts as a prospect. Use made-up details.">
        {create.data ? (
          <div className="space-y-5">
            {create.data.possibleDuplicates.length > 0 ? (
              <Notice tone="warning" title="This may already be a client">
                {create.data.possibleDuplicates.map((c) => c.name).join(', ')}. Nothing was merged. How to match clients is undecided (OD-14).
              </Notice>
            ) : (
              <Notice tone="success" title="Client added">
                Their first order goes to Credit Control.
              </Notice>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => change(false)}>
                Close
              </Button>
              <ButtonLink to={`/orders/new?clientId=${create.data.client.id}`}>New order for this client</ButtonLink>
            </div>
          </div>
        ) : (
          <form noValidate onSubmit={(event) => void handleSubmit((values) => create.mutate(values))(event)} className="grid gap-4 sm:grid-cols-2">
            <FormField label="Pharmacy name" required error={errors.name?.message} className="sm:col-span-2">
              {(control) => <Input {...control} autoComplete="off" {...register('name')} />}
            </FormField>
            <FormField label="Contact name" required error={errors.contactName?.message}>
              {(control) => <Input {...control} autoComplete="off" {...register('contactName')} />}
            </FormField>
            <FormField label="Phone" required error={errors.phone?.message}>
              {(control) => <Input {...control} type="tel" autoComplete="off" {...register('phone')} />}
            </FormField>
            <FormField label="Email" required error={errors.email?.message}>
              {(control) => <Input {...control} type="email" autoComplete="off" {...register('email')} />}
            </FormField>
            <FormField label="Identifying reference" hint="Undecided (OD-14).">
              {(control) => <Input {...control} autoComplete="off" {...register('externalIdentifier')} />}
            </FormField>
            <FormField label="Address line 1" required error={errors.line1?.message} className="sm:col-span-2">
              {(control) => <Input {...control} autoComplete="off" {...register('line1')} />}
            </FormField>
            <FormField label="Town or city">{(control) => <Input {...control} autoComplete="off" {...register('city')} />}</FormField>
            <FormField label="Postcode" required error={errors.postcode?.message}>
              {(control) => <Input {...control} autoComplete="off" {...register('postcode')} />}
            </FormField>
            <div className="flex justify-end gap-3 sm:col-span-2">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? 'Adding…' : 'Add client'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
