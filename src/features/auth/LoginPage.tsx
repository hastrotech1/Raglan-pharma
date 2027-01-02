import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Building2, ChevronDown, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { z } from 'zod';
import { DEMO_PASSWORD } from '@/src/app/config/demo-access';
import { navItemForPath } from '@/src/app/config/navigation';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useScenario } from '@/src/app/providers/ScenarioContext';
import { useDemoSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { FormField } from '@/src/components/forms/FormField';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/FormControls';
import { SCENARIOS, type Scenario } from '@/src/mock/scenarios';
import { errorMessage } from '@/src/services/errors';

const schema = z.object({
  email: z.email('Enter an email address.'),
  password: z.string().min(1, 'Enter the password.'),
});

function Brand({ className }: { className?: string }) {
  return (
    <div className={className}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand">
        <Building2 className="h-6 w-6 text-white" aria-hidden="true" />
      </span>
      <div>
        <p className="font-bold">Raglan Pharmaceuticals</p>
        <p className="text-sm font-semibold text-brand">Order Management System</p>
      </div>
    </div>
  );
}

const SUMMARY = 'flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-bold [&::-webkit-details-marker]:hidden';

/**
 * Simulated sign-in. It accepts demo accounts only, keeps no password and issues no token. The
 * real page will keep this layout and call the API's session endpoints instead.
 */
export default function LoginPage() {
  const from: unknown = useLocation().state?.from;
  const { activeUser, usersQuery, signIn, switchUser, preferences } = useDemoSession();
  const { start } = useScenario();
  const [showPassword, setShowPassword] = useState(false);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const withPassword = useMutation({ mutationFn: (values: z.infer<typeof schema>) => signIn(values.email, values.password) });
  const withAccount = useMutation({ mutationFn: (userId: string) => switchUser(userId) });
  const withScenario = useMutation({ mutationFn: (scenario: Scenario) => start(scenario) });
  const busy = withPassword.isPending || withAccount.isPending || withScenario.isPending;
  const error = withPassword.error ?? withAccount.error ?? withScenario.error;

  useEffect(() => {
    document.title = 'Sign in | Raglan OMS demo';
  }, []);

  // A scenario chooses its own first page, so it must not be overtaken by this redirect.
  if (activeUser && withScenario.isIdle) {
    const target = typeof from === 'string' && from !== '/' ? from : preferences.defaultLandingRoute;
    const allowed = navItemForPath(target.split('?')[0])?.roles.includes(activeUser.roles[0]);
    return <Navigate to={allowed ? target : '/'} replace />;
  }

  return (
    <div className="grid min-h-screen bg-white text-ink lg:grid-cols-2">
      <main className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <Brand className="mb-7 flex items-center gap-3" />
          <h1 className="text-2xl font-bold">Sign in to Raglan OMS</h1>
          <Notice className="mt-4" title="Simulated sign-in">
            Use a demo account below with the password <strong className="font-mono">{DEMO_PASSWORD}</strong>. Never enter a real password.
          </Notice>

          {error && (
            <Notice tone="danger" alert className="mt-4" title="Not signed in">
              {errorMessage(error)}
            </Notice>
          )}

          <form
            noValidate
            className="mt-5 space-y-4"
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
                  <Input {...control} type="email" autoComplete="off" className="pl-9" placeholder="name@raglan-demo.example" {...register('email')} />
                </div>
              )}
            </FormField>
            <FormField label="Password" error={formState.errors.password?.message}>
              {(control) => (
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                  <Input {...control} type={showPassword ? 'text' : 'password'} autoComplete="off" className="pr-12 pl-9" {...register('password')} />
                  <button
                    type="button"
                    onClick={() => setShowPassword((shown) => !shown)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-0 right-0 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-slate-600 hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              )}
            </FormField>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {withPassword.isPending ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <details open className="group mt-6 border-t border-slate-200 pt-2">
            <summary className={SUMMARY}>
              Demo accounts
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="mb-2 text-sm text-slate-600">Choose one to sign in straight away.</p>
            <QueryView query={usersQuery} skeletonClassName="h-64">
              {(users) => (
                <ul aria-label="Demo accounts" className="max-h-72 divide-y divide-slate-200 overflow-y-auto rounded-md border border-slate-300">
                  {ROLE_DEFINITIONS.flatMap((role) => users.filter((u) => u.status === 'ACTIVE' && u.roles[0] === role.code)).map((user) => (
                    <li key={user.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          withPassword.reset();
                          withAccount.mutate(user.id);
                        }}
                        className="w-full cursor-pointer px-3.5 py-2.5 text-left transition-colors hover:bg-brand-soft/50 focus-visible:-outline-offset-2"
                      >
                        <span className="block text-sm font-bold">{ROLE_BY_CODE[user.roles[0]].label}</span>
                        <span className="block text-xs break-words text-slate-600">
                          {user.displayName}, {user.email}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </QueryView>
          </details>

          <details className="group mt-4 border-t border-slate-200 pt-2">
            <summary className={SUMMARY}>
              Guided scenarios
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="mb-2 text-sm text-slate-600">Each one resets the demo data, signs you in and says what to do at every step.</p>
            <ul className="divide-y divide-slate-200 rounded-md border border-slate-300">
              {SCENARIOS.map((scenario) => (
                <li key={scenario.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{scenario.title}</p>
                    <p className="text-xs text-slate-600">{scenario.summary}</p>
                  </div>
                  <Button variant="secondary" disabled={busy} onClick={() => withScenario.mutate(scenario)} aria-label={`Start scenario: ${scenario.title}`}>
                    Start
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </main>

      <aside aria-label="About this system" className="on-brand hidden flex-col justify-between bg-brand-dark p-12 text-white lg:sticky lg:top-0 lg:flex lg:h-screen xl:p-16">
        <p className="text-2xl leading-tight font-bold">
          Raglan
          <br />
          Pharmaceuticals
        </p>
        <div className="max-w-lg">
          <p className="text-3xl leading-snug font-bold">Every wholesale order, from the salesman to the invoice.</p>
          <p className="mt-4 text-emerald-50">
            One place to capture orders, decide credit, pick and check stock, dispatch and invoice.
          </p>
        </div>
        <p className="text-sm text-emerald-100">Prototype. All records are mock data.</p>
      </aside>
    </div>
  );
}
