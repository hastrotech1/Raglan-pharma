import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Mail } from 'lucide-react';
import { z } from 'zod';
import { Notice } from '@/src/components/feedback/Notice';
import { useToast } from '@/src/components/feedback/Toasts';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/FormControls';
import { AuthLayout } from '@/src/features/auth/AuthLayout';
import { PasswordField } from '@/src/features/auth/PasswordField';
import { DIFFERENT, newPasswordFields, samePassword } from '@/src/features/auth/passwordSchema';
import { emailLinks, sessionService } from '@/src/services';
import { errorMessage } from '@/src/services/errors';

export function Step({ title, intro, error, children }: { title: string; intro: string; error: unknown; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Raglan OMS`;
  }, [title]);
  return (
    <AuthLayout title={title} intro={intro}>
      {Boolean(error) && (
        <Notice tone="danger" alert>
          {errorMessage(error)}
        </Notice>
      )}
      {children}
      <p className="text-sm">
        <Link to="/login" className="inline-block py-1 font-semibold text-brand underline underline-offset-2">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

const emailSchema = z.object({ email: z.email('Enter a valid email address.') });

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: '' } });
  const send = useMutation({
    mutationFn: ({ email }: { email: string }) => sessionService.requestPasswordReset(email),
    onSuccess: ({ code, minutes }, { email }) => navigate('/verify-code', { state: { email, code, minutes } }),
  });
  const sendLink = useMutation({ mutationFn: async ({ email }: { email: string }) => emailLinks?.sendPasswordLink(email) });
  const active = emailLinks ? sendLink : send;
  if (sendLink.isSuccess)
    return (
      <Step title="Check your email" intro={`If ${sendLink.variables.email} has an account, a link is on its way.`} error={null}>
        <Notice title="Open it within an hour">It lets you choose a new password. If nothing arrives, look in your spam folder, or ask a System Administrator for a temporary password.</Notice>
      </Step>
    );
  return (
    <Step title="Forgot your password?" intro={`Enter your email address to get a ${emailLinks ? 'link' : 'code'}.`} error={active.error}>
      <form noValidate className="space-y-4" onSubmit={(event) => void handleSubmit((values) => active.mutate(values))(event)}>
        <FormField label="Email" error={formState.errors.email?.message}>
          {(control) => (
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <Input {...control} type="email" autoComplete="off" className="pl-9" placeholder="name@raglan.example" {...register('email')} />
            </div>
          )}
        </FormField>
        <Button type="submit" size="lg" className="w-full" disabled={active.isPending}>
          {emailLinks ? (active.isPending ? 'Sending…' : 'Email me a link') : active.isPending ? 'Getting a code…' : 'Get a code'}
        </Button>
      </form>
    </Step>
  );
}

const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits.') });
const sentSchema = z.object({ email: z.string(), code: z.string(), minutes: z.number() });

export function VerifyCodePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const sent = sentSchema.safeParse(location.state).data;
  const { register, handleSubmit, reset, formState } = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } });
  const verify = useMutation({
    mutationFn: ({ code }: { code: string }) => sessionService.verifyResetCode(sent?.email ?? '', code),
    onSuccess: ({ token }) => navigate('/reset-password', { replace: true, state: { token } }),
  });
  const again = useMutation({
    mutationFn: (email: string) => sessionService.requestPasswordReset(email),
    onSuccess: ({ code, minutes }, email) => {
      verify.reset();
      reset();
      navigate('/verify-code', { replace: true, state: { email, code, minutes } });
    },
  });
  if (!sent) return <Navigate to="/forgot-password" replace />;
  return (
    <Step title="Enter your code" intro={`For ${sent.email}. It lasts ${sent.minutes} minutes.`} error={verify.error ?? again.error}>
      <Notice title="Your code is shown here for now">
        <strong className="font-mono text-base tracking-widest">{sent.code}</strong>
        <p className="mt-1 text-xs">Email is not connected yet. Once it is, the code goes to your inbox instead.</p>
      </Notice>
      <form noValidate className="space-y-4" onSubmit={(event) => void handleSubmit((values) => verify.mutate(values))(event)}>
        <FormField label="Code" error={formState.errors.code?.message}>
          {(control) => <Input {...control} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="font-mono text-lg tracking-widest sm:text-lg" {...register('code')} />}
        </FormField>
        <Button type="submit" size="lg" className="w-full" disabled={verify.isPending}>
          {verify.isPending ? 'Checking…' : 'Verify code'}
        </Button>
        <Button variant="ghost" size="lg" className="w-full" disabled={again.isPending} onClick={() => again.mutate(sent.email)}>
          Get a new code
        </Button>
      </form>
    </Step>
  );
}

const passwordSchema = z.object(newPasswordFields).refine(samePassword, DIFFERENT);
const tokenSchema = z.object({ token: z.string() });

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const verified = tokenSchema.safeParse(useLocation().state).data;
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { password: '', confirm: '' } });
  const save = useMutation({
    mutationFn: ({ password }: { password: string }) => sessionService.resetPassword(verified?.token ?? '', password),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Password changed', description: 'Sign in with your new password.' });
      navigate('/login', { replace: true });
    },
  });
  if (!verified) return <Navigate to="/forgot-password" replace />;
  return (
    <Step title="Choose a new password" intro="Do not reuse a password from another site." error={save.error}>
      <form noValidate className="space-y-4" onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)}>
        <PasswordField label="New password" hint="At least 8 characters." error={formState.errors.password?.message} input={register('password')} />
        <PasswordField label="Confirm password" error={formState.errors.confirm?.message} input={register('confirm')} />
        <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
    </Step>
  );
}
