import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { Section } from '@/src/components/layout/Section';
import { Button } from '@/src/components/ui/Button';
import { PasswordField } from '@/src/features/auth/PasswordField';
import { DIFFERENT, newPasswordFields, samePassword } from '@/src/features/auth/passwordSchema';
import { useAction } from '@/src/hooks/useAction';
import { sessionService } from '@/src/services';

const schema = z.object({ current: z.string().min(1, 'Enter your current password.'), ...newPasswordFields }).refine(samePassword, DIFFERENT);

export function ChangePassword() {
  const { activeUser } = useSession();
  const { register, handleSubmit, reset, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { current: '', password: '', confirm: '' } });
  const { errors } = formState;
  const save = useAction({
    run: (values: z.infer<typeof schema>) => sessionService.changePassword(activeUser.id, values.current, values.password),
    success: () => ({ title: 'Password changed' }),
    failureTitle: 'Password not changed',
    onSuccess: () => reset(),
  });
  return (
    <Section title="Change password" description="Do not reuse a password from another site." className="lg:col-span-2">
      <form noValidate className="max-w-md space-y-4" onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)}>
        <PasswordField label="Current password" error={errors.current?.message} input={register('current')} />
        <PasswordField label="New password" hint="At least 8 characters." error={errors.password?.message} input={register('password')} />
        <PasswordField label="Confirm password" error={errors.confirm?.message} input={register('confirm')} />
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Change password'}
        </Button>
      </form>
    </Section>
  );
}
