import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { EMAIL_DOMAIN, hasInbox, LOCATIONS } from '@/src/app/config/access';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Input, Select } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { adminService, emailLinks } from '@/src/services';
import { errorMessage } from '@/src/services/errors';
import type { RoleCode, UserRecord } from '@/src/types/domain';

const ROLE_CODES = ROLE_DEFINITIONS.map((r) => r.code) as [RoleCode, ...RoleCode[]];

const schema = z.object({
  displayName: z.string().trim().min(1, 'Enter a name.'),
  email: z
    .email('Enter a valid email address.')
    .refine((v) => emailLinks !== null || v.toLowerCase().endsWith(EMAIL_DOMAIN), `Use a company address ending in ${EMAIL_DOMAIN}.`),
  phone: z.string().trim().min(1, 'Enter a phone number.'),
  role: z.enum(ROLE_CODES, { error: 'Choose a role.' }),
  branch: z.string().min(1, 'Choose a location.'),
  jobTitle: z.string(),
  department: z.string(),
});

/** How someone just added gets in. The user is saved by now, so a failed email is not a failed save. */
async function invite(email: string): Promise<string> {
  if (!emailLinks) return 'They can sign in now with the shared password.';
  if (!hasInbox(email)) return 'This address has no inbox. Give them a temporary password.';
  return emailLinks.sendPasswordLink(email).then(
    () => `We emailed ${email} a link to confirm it and choose a password. It lasts an hour.`,
    (error: unknown) => `The email was not sent: ${errorMessage(error)} You can send it again from Actions.`,
  );
}

/** Adds a user, or edits one when `user` is given. */
export function UserDialog({ user, onClose }: { user?: UserRecord; onClose: () => void }) {
  const { activeUser, hasPermission } = useSession();
  const { register, control, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: user?.displayName ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      role: user?.roles[0] ?? ('' as RoleCode),
      branch: user?.branch ?? '',
      jobTitle: user?.jobTitle ?? '',
      department: user?.department ?? '',
    },
  });
  const { errors } = formState;
  const role = useWatch({ control, name: 'role' });
  const save = useAction({
    run: async (values: z.infer<typeof schema>) => {
      if (user) return { title: `${(await adminService.updateUser(activeUser.id, user.id, values)).displayName} updated` };
      const added = await adminService.createUser(activeUser.id, values);
      return { title: `${added.displayName} added`, description: await invite(added.email) };
    },
    success: (done) => done,
    failureTitle: user ? 'User not updated' : 'User not added',
    onSuccess: onClose,
  });
  const locations = user?.branch && !LOCATIONS.some((l) => l === user.branch) ? [user.branch, ...LOCATIONS] : LOCATIONS;

  return (
    <DialogContent title={user ? `Edit ${user.displayName}` : 'Add a user'} description={user ? undefined : `They start with their role's permissions.${emailLinks ? ' We email them a link to confirm their address and choose a password.' : ''}`}>
      <form noValidate onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)} className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" required error={errors.displayName?.message} className="sm:col-span-2">
          {(field) => <Input {...field} autoComplete="off" {...register('displayName')} />}
        </FormField>
        <FormField label="Email" required error={errors.email?.message}>
          {(field) => <Input {...field} type="email" autoComplete="off" placeholder={emailLinks ? undefined : `name${EMAIL_DOMAIN}`} {...register('email')} />}
        </FormField>
        <FormField label="Phone" required error={errors.phone?.message}>
          {(field) => <Input {...field} type="tel" autoComplete="off" {...register('phone')} />}
        </FormField>
        <FormField label="Role" required error={errors.role?.message} hint={ROLE_BY_CODE[role]?.summary} className="sm:col-span-2">
          {(field) => (
            <Select {...field} disabled={!hasPermission('user-role:assign')} {...register('role')}>
              <option value="">Choose a role</option>
              {ROLE_DEFINITIONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {user?.permissionChanges && role !== user.roles[0] && (
          <Notice tone="warning" className="sm:col-span-2" title="Their own permission changes will be dropped">
            A new role starts from that role's permissions.
          </Notice>
        )}
        <FormField label="Location" required error={errors.branch?.message} className="sm:col-span-2">
          {(field) => (
            <Select {...field} {...register('branch')}>
              <option value="">Choose a location</option>
              {locations.map((location) => (
                <option key={location}>{location}</option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label="Job title">{(field) => <Input {...field} autoComplete="off" {...register('jobTitle')} />}</FormField>
        <FormField label="Department">{(field) => <Input {...field} autoComplete="off" {...register('department')} />}</FormField>
        <div className="flex justify-end gap-3 sm:col-span-2">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : user ? 'Save changes' : 'Add user'}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
