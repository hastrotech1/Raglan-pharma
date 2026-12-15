import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/FormControls';

const loginSchema = z.object({
  email: z.string().email('Enter a valid corporate email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const {
    isAuthenticated,
    availableUsers,
    userPreferences,
    signInWithUserId,
    signInWithEmail,
  } = useSession();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const returnTo =
    (location.state as { from?: string } | null)?.from || userPreferences.defaultLandingRoute || '/';

  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDirectory, setShowDirectory] = useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  useEffect(() => {
    if (isAuthenticated) {
      navigate(returnTo, { replace: true });
    }
  }, [isAuthenticated, navigate, returnTo]);

  async function handleDirectorySignIn(userId: string) {
    setAuthError(null);
    setIsSubmitting(true);
    try {
      const user = await signInWithUserId(userId);
      pushToast({
        variant: 'success',
        title: `Welcome back, ${user.displayName}`,
        description: `Signed in to ${ROLE_BY_CODE[user.roles[0]].label}.`,
      });
      navigate(returnTo, { replace: true });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleFormSubmit(values: LoginFormValues) {
    setAuthError(null);
    setIsSubmitting(true);
    try {
      const user = await signInWithEmail(values.email, values.password);
      pushToast({
        variant: 'success',
        title: `Welcome back, ${user.displayName}`,
        description: `Signed in to ${ROLE_BY_CODE[user.roles[0]].label}.`,
      });
      navigate(returnTo, { replace: true });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate credentials.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const activeUsers = availableUsers.filter((u) => u.status === 'ACTIVE');

  return (
    <div className="min-h-screen bg-white text-[#111827] grid grid-cols-1 lg:grid-cols-2">
      {/* Left Half (Desktop) & Full Column (Mobile) */}
      <div className="flex flex-col justify-between min-h-screen bg-white">
        {/* Mobile Header: Logo + Raglan Pharmaceuticals + Order Management System */}
        <div className="lg:hidden px-6 pt-8 pb-4 flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-lg bg-[#15803D] flex items-center justify-center shadow-sm">
            <Building2 className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <p className="mt-3 text-lg font-bold tracking-tight text-[#111827]">
            Raglan Pharmaceuticals
          </p>
          <p className="mt-1 text-xs font-semibold text-[#15803D]">
            Order Management System
          </p>
        </div>

        {/* Centered Login Form */}
        <div className="flex-1 flex flex-col justify-center px-6 py-6 sm:px-10 lg:px-16">
          <div className="w-full max-w-md mx-auto">
            {/* Desktop Logo */}
            <div className="hidden lg:flex items-center gap-3 mb-6">
              <div className="h-11 w-11 rounded-lg bg-[#15803D] flex items-center justify-center shadow-sm shrink-0">
                <Building2 className="h-6 w-6 text-white" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-tight text-[#111827]">
                  Raglan Pharmaceuticals
                </p>
                <p className="text-xs font-semibold text-[#15803D]">
                  Order Management System
                </p>
              </div>
            </div>

            <h1 className="text-2xl font-bold text-[#111827] tracking-tight">
              Sign in to Raglan OMS
            </h1>
            <p className="text-sm text-slate-600 mt-1.5">
              Enter your corporate credentials to access your role workspace.
            </p>

            <div className="mt-6 space-y-5">
              {authError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                >
                  {authError}
                </div>
              )}

              <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-[#111827] mb-1.5"
                  >
                    Corporate Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      className="pl-9"
                      placeholder="daniel.haastrup@south.cil.support"
                      {...form.register('email')}
                    />
                  </div>
                  {form.formState.errors.email && (
                    <p className="mt-1 text-xs text-[#B91C1C]">
                      {form.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[#111827] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      className="pl-9 pr-10"
                      placeholder="Enter your password"
                      {...form.register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {form.formState.errors.password && (
                    <p className="mt-1 text-xs text-[#B91C1C]">
                      {form.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Authenticating...' : 'Sign In'}
                </Button>
              </form>

              {/* Corporate Staff Directory Selector */}
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowDirectory((prev) => !prev)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-[#111827] py-1"
                >
                  <span>Sign in with a directory account</span>
                  <span className="text-[#15803D]">{showDirectory ? 'Hide' : 'Browse directory'}</span>
                </button>

                {showDirectory && (
                  <div className="mt-3 max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
                    {activeUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleDirectorySignIn(u.id)}
                        className="w-full px-3 py-2.5 text-left hover:bg-[#F0FDF4] flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#111827] truncate">
                            {u.displayName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#166534] shrink-0">
                          {ROLE_BY_CODE[u.roles[0]].shortLabel}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Bottom Green Rectangle */}
        <div className="lg:hidden w-full pt-6">
          <div className="w-full rounded-t-[15px] bg-[#15803D] px-6 py-6 text-center text-white">
            <p className="text-xs font-medium leading-relaxed text-white">
              Raglan Pharmaceuticals Ltd · UK Wholesale Distribution
            </p>
          </div>
        </div>
      </div>

      {/* Right Half (Desktop Only): Green panel with exact specified brand & operational text */}
      <div className="hidden lg:flex flex-col justify-between bg-[#15803D] text-white p-12 xl:p-16">
        <div>
          <p className="text-2xl font-bold tracking-tight leading-tight">
            Raglan
            <br />
            Pharmaceuticals
          </p>
          <p className="mt-1.5 text-sm font-semibold text-emerald-100">
            Order Management System
          </p>
        </div>

        <div className="max-w-lg">
          <h2 className="text-3xl font-bold tracking-tight leading-snug text-white">
            Wholesale Pharmaceutical Order Operations
          </h2>
          <p className="mt-4 text-base text-emerald-50 leading-relaxed">
            Centralised portal for field order capture, credit underwriting, warehouse verification, dispatch release, and sales ledger invoicing.
          </p>
        </div>

        <p className="text-xs font-medium text-emerald-100">
          Raglan Pharmaceuticals Ltd · UK Wholesale Distribution
        </p>
      </div>
    </div>
  );
}
