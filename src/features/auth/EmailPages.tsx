import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useToast } from '@/src/components/feedback/Toasts';
import { Notice } from '@/src/components/feedback/Notice';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { PasswordField } from '@/src/features/auth/PasswordField';
import { Step } from '@/src/features/auth/PasswordPages';
import { DIFFERENT, newPasswordFields, samePassword } from '@/src/features/auth/passwordSchema';
import { emailLinks } from '@/src/services';
import type { EmailLinks, EmailedLink } from '@/src/services/contracts';

/** These pages exist only where email is sent. Elsewhere they lead back to the login page. */
function withEmail(Page: (props: { links: EmailLinks }) => React.ReactNode) {
  return function EmailPage() {
    return emailLinks ? <Page links={emailLinks} /> : <Navigate to="/login" replace />;
  };
}

const signUpSchema = z
  .object({ displayName: z.string().trim().min(1, 'Enter your name.'), email: z.email('Enter a valid email address.'), ...newPasswordFields })
  .refine(samePassword, DIFFERENT);

/** Whether it is open is an administrator's choice, in Preferences. The server checks it again, not only this page. */
export const AdminSignUpPage = withEmail(({ links }) => {
  const open = useQuery({ queryKey: ['admin-sign-up'], queryFn: () => links.isAdminSignUpOpen() });
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(signUpSchema), defaultValues: { displayName: '', email: '', password: '', confirm: '' } });
  const signUp = useMutation({ mutationFn: (values: z.infer<typeof signUpSchema>) => links.signUpAdmin(values) });

  if (signUp.isSuccess)
    return (
      <Step title="Check your email" intro={`We sent a link to ${signUp.variables.email}.`} error={null}>
        <Notice title="Open it within an hour">It confirms that the address is yours. Then sign in, and your administrator account is ready. If nothing arrives, look in your spam folder, or sign in to get a new link.</Notice>
      </Step>
    );
  if (open.isPending)
    return (
      <Step title="Create an administrator account" intro="One moment." error={null}>
        <Skeleton className="h-56" />
      </Step>
    );
  if (open.data === false)
    return (
      <Step title="Sign-up is closed" intro="An administrator has turned it off." error={null}>
        <Notice title="Need an account?">Ask a System Administrator to add you. You then get an email with a link to choose your password.</Notice>
      </Step>
    );
  return (
    <Step title="Create an administrator account" intro="For the people who add everyone else and set their roles." error={open.error ?? signUp.error}>
      <form noValidate className="space-y-4" onSubmit={(event) => void handleSubmit((values) => signUp.mutate(values))(event)}>
        <FormField label="Full name" error={formState.errors.displayName?.message}>
          {(control) => <Input {...control} autoComplete="name" {...register('displayName')} />}
        </FormField>
        <FormField label="Email" error={formState.errors.email?.message} hint="We send a link here to confirm it.">
          {(control) => <Input {...control} type="email" autoComplete="email" {...register('email')} />}
        </FormField>
        <PasswordField label="Password" hint="At least 8 characters." error={formState.errors.password?.message} input={register('password')} />
        <PasswordField label="Confirm password" error={formState.errors.confirm?.message} input={register('confirm')} />
        <Button type="submit" size="lg" className="w-full" disabled={signUp.isPending}>
          {signUp.isPending ? 'Creating…' : 'Create account'}
        </Button>
      </form>
    </Step>
  );
});

/** Takes the one-time secret out of the address, so that it does not stay in the history or get copied with the link. */
function useEmailedLink(): EmailedLink | null {
  const [params] = useSearchParams();
  const [link] = useState(() => {
    const userId = params.get('userId');
    const secret = params.get('secret');
    if (userId && secret) window.history.replaceState(window.history.state, '', window.location.pathname);
    return userId && secret ? { userId, secret } : null;
  });
  return link;
}

const brokenLink = (
  <Notice tone="danger" alert title="This link is not complete">
    Open it again from the email. If that does not help, ask for a new one with <Link to="/forgot-password" className="font-semibold underline">Forgot password</Link>.
  </Notice>
);

/** A button, not an automatic step: mail scanners open links, and would use this one up. */
export const ConfirmEmailPage = withEmail(({ links }) => {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const link = useEmailedLink();
  const confirm = useMutation({
    mutationFn: (emailed: EmailedLink) => links.confirmEmail(emailed),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Email confirmed', description: 'Sign in to open your account.' });
      navigate('/login', { replace: true });
    },
  });
  return (
    <Step title="Confirm your email" intro="One click, then sign in." error={confirm.error}>
      {link ? (
        <Button size="lg" className="w-full" disabled={confirm.isPending} onClick={() => confirm.mutate(link)}>
          {confirm.isPending ? 'Confirming…' : 'Confirm my email'}
        </Button>
      ) : (
        brokenLink
      )}
    </Step>
  );
});

const passwordSchema = z.object(newPasswordFields).refine(samePassword, DIFFERENT);

/** Where the link for new people, and for forgotten passwords, leads. Using it also confirms the email address. */
export const SetPasswordPage = withEmail(({ links }) => {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const link = useEmailedLink();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { password: '', confirm: '' } });
  const save = useMutation({
    mutationFn: ({ password }: { password: string }) => links.setPassword(link ?? { userId: '', secret: '' }, password),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Password saved', description: 'Your email is confirmed. Sign in with your new password.' });
      navigate('/login', { replace: true });
    },
  });
  return (
    <Step title="Choose your password" intro="This also confirms your email address." error={save.error}>
      {link ? (
        <form noValidate className="space-y-4" onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)}>
          <PasswordField label="New password" hint="At least 8 characters. Do not reuse one from another site." error={formState.errors.password?.message} input={register('password')} />
          <PasswordField label="Confirm password" error={formState.errors.confirm?.message} input={register('confirm')} />
          <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save password'}
          </Button>
        </form>
      ) : (
        brokenLink
      )}
    </Step>
  );
});
