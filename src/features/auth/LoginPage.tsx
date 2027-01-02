import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Mail } from 'lucide-react';
import { z } from 'zod';
import { canOpen } from '@/src/app/config/navigation';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useOptionalSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { useToast } from '@/src/components/feedback/Toasts';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/FormControls';
import { PageSkeleton } from '@/src/components/ui/Skeleton';
import { AuthLayout } from '@/src/features/auth/AuthLayout';
import { PasswordField } from '@/src/features/auth/PasswordField';
import { emailLinks, isShared, startingAccounts } from '@/src/services';
import { errorMessage } from '@/src/services/errors';
import type { UserRecord } from '@/src/types/domain';

const schema = z.object({
  email: z.email('Enter a valid corporate email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

/** A section that stays closed until someone asks for it. */
function Disclosure({ label, show, children }: { label: string; show: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-slate-200 pt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-xs font-semibold text-slate-600 hover:text-ink"
      >
        <span>{label}</span>
        <span className="text-brand">{open ? 'Hide' : show}</span>
      </button>
      {open && <div className="mt-1">{children}</div>}
    </div>
  );
}

function DirectoryList({ users, disabled, onChoose }: { users: UserRecord[]; disabled: boolean; onChoose: (user: UserRecord) => void }) {
  return (
    <ul aria-label="Directory accounts" className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
      {ROLE_DEFINITIONS.flatMap((role) => users.filter((u) => u.status === 'ACTIVE' && u.roles[0] === role.code)).map((user) => (
        <li key={user.id}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChoose(user)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-brand-soft/50 focus-visible:-outline-offset-2"
          >
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">{user.displayName} </span>
              <span className="block truncate text-xs text-slate-600">{user.email} </span>
            </span>
            <span className="shrink-0 text-xs font-semibold text-brand-dark">{ROLE_BY_CODE[user.roles[0]].shortLabel}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * With Appwrite this is a real sign-in, and the directory only fills in an email. On built-in data it
 * is simulated: the directory signs in by itself, no password is kept and no token is issued.
 */
export default function LoginPage() {
  const from: unknown = useLocation().state?.from;
  const { activeUser, usersQuery, signIn, switchUser, preferences } = useOptionalSession();
  const { pushToast } = useToast();
  const { register, handleSubmit, formState, setValue, setFocus } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const welcome = (user: UserRecord) =>
    pushToast({ tone: 'success', title: `Welcome back, ${user.displayName}`, description: `Signed in as ${ROLE_BY_CODE[user.roles[0]].label}.` });
  const withPassword = useMutation({
    mutationFn: async (values: z.infer<typeof schema>) => welcome(await signIn(values.email, values.password)),
  });
  const withAccount = useMutation({ mutationFn: async (userId: string) => welcome(await switchUser(userId)) });
  const signUpOpen = useQuery({ queryKey: ['admin-sign-up'], queryFn: async () => (await emailLinks?.isAdminSignUpOpen()) ?? false });
  const busy = withPassword.isPending || withAccount.isPending;
  const error = withPassword.error ?? withAccount.error;

  useEffect(() => {
    document.title = 'Sign in | Raglan OMS';
  }, []);

  if (activeUser) {
    const target = typeof from === 'string' && from !== '/' ? from : preferences.defaultLandingRoute;
    return <Navigate to={canOpen(activeUser, target) ? target : '/'} replace />;
  }
  // Someone who is still signed in goes straight to their dashboard, so no form may show and then vanish.
  if (isShared && usersQuery.isPending) return <PageSkeleton />;

  return (
    <AuthLayout title="Sign in to Raglan OMS" intro="Enter your corporate credentials to access your role workspace.">
      {error && (
        <Notice tone="danger" alert>
          {errorMessage(error)}
        </Notice>
      )}

      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) =>
          void handleSubmit((values) => {
            withAccount.reset();
            withPassword.mutate(values);
          })(event)
        }
      >
        <FormField label="Email" error={formState.errors.email?.message}>
          {(control) => (
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <Input {...control} type="email" autoComplete="off" className="pl-9" placeholder="name@raglan.example" {...register('email')} />
            </div>
          )}
        </FormField>
        <PasswordField label="Password" error={formState.errors.password?.message} input={{ placeholder: 'Enter your password', ...register('password') }} />
        <p className="text-right text-sm">
          <Link to="/forgot-password" className="inline-block py-1 font-semibold text-brand underline underline-offset-2">
            Forgot password?
          </Link>
        </p>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {withPassword.isPending ? 'Authenticating…' : 'Sign In'}
        </Button>
      </form>

      {signUpOpen.data && (
        <p className="text-sm">
          Setting up your team?{' '}
          <Link to="/admin-sign-up" className="inline-block py-1 font-semibold text-brand underline underline-offset-2">
            Create an administrator account
          </Link>
        </p>
      )}

      <div className="space-y-2">
        <Disclosure label={isShared ? 'Choose an account, then type the password' : 'Sign in with a directory account'} show="Browse directory">
          {isShared ? (
            <DirectoryList
              users={startingAccounts}
              disabled={busy}
              onChoose={(user) => {
                setValue('email', user.email, { shouldValidate: true });
                setFocus('password');
              }}
            />
          ) : (
            <QueryView query={usersQuery} skeletonClassName="h-56">
              {(users) => (
                <DirectoryList
                  users={users}
                  disabled={busy}
                  onChoose={(user) => {
                    withPassword.reset();
                    withAccount.mutate(user.id);
                  }}
                />
              )}
            </QueryView>
          )}
        </Disclosure>
      </div>
    </AuthLayout>
  );
}
