import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { FormField } from '@/src/components/forms/FormField';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Facts, Section } from '@/src/components/layout/Section';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { formatDateTime } from '@/src/lib/utils';
import { adminService } from '@/src/services';

const schema = z.object({
  displayName: z.string().trim().min(2, 'Enter a name.').max(80, 'Use 80 characters or fewer.'),
  jobTitle: z.string().trim(),
  branch: z.string().trim(),
  phone: z.string().trim(),
});

export default function ProfilePage() {
  const { activeUser, activeRole } = useSession();
  const { register, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(schema),
    values: { displayName: activeUser.displayName, jobTitle: activeUser.jobTitle ?? '', branch: activeUser.branch ?? '', phone: activeUser.phone ?? '' },
  });
  const save = useAction({
    run: (values: z.infer<typeof schema>) => adminService.updateOwnProfile(activeUser.id, values),
    success: () => ({ title: 'Profile saved' }),
    failureTitle: 'Profile not saved',
  });

  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Profile' }]} title={activeUser.displayName} description={ROLE_BY_CODE[activeRole].label} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Details" className="lg:col-span-2">
          <form noValidate onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)} className="grid gap-4 sm:grid-cols-2">
            <FormField label="Name" required error={formState.errors.displayName?.message}>
              {(control) => <Input {...control} autoComplete="off" {...register('displayName')} />}
            </FormField>
            <FormField label="Job title">{(control) => <Input {...control} autoComplete="off" {...register('jobTitle')} />}</FormField>
            <FormField label="Branch">{(control) => <Input {...control} autoComplete="off" {...register('branch')} />}</FormField>
            <FormField label="Phone">{(control) => <Input {...control} type="tel" autoComplete="off" {...register('phone')} />}</FormField>
            <div className="flex justify-end gap-3 sm:col-span-2">
              <Button variant="secondary" disabled={!formState.isDirty} onClick={() => reset()}>
                Undo changes
              </Button>
              <Button type="submit" disabled={!formState.isDirty || save.isPending}>
                Save
              </Button>
            </div>
          </form>
        </Section>
        <Section title="Demo account" className="self-start">
          <Facts
            items={[
              ['Email', activeUser.email],
              ['Role', ROLE_BY_CODE[activeRole].label],
              ['Last opened', formatDateTime(activeUser.lastLoginAt)],
            ]}
          />
          <Notice className="mt-4">Passwords cannot be changed here. Every demo account shares one.</Notice>
        </Section>
      </div>
    </>
  );
}
