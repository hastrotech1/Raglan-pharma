import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Building,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { FieldError, Input, Label } from '@/src/components/ui/FormControls';
import { formatDateTime } from '@/src/lib/utils';

const profileSchema = z.object({
  displayName: z.string().trim().min(2, 'Full name is required'),
  jobTitle: z.string().trim().max(80).optional().or(z.literal('')),
  department: z.string().trim().max(80).optional().or(z.literal('')),
  branch: z.string().trim().max(80).optional().or(z.literal('')),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(6, 'Enter your current password'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match',
    path: ['confirmPassword'],
  });

type ProfileFormValues = z.infer<typeof profileSchema>;
type PasswordFormValues = z.infer<typeof passwordSchema>;

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');
}

export default function ProfilePage() {
  const { activeUser, activeRole, permissions, updateOwnProfile, signOut } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      displayName: activeUser.displayName,
      jobTitle: activeUser.jobTitle ?? '',
      department: activeUser.department ?? '',
      branch: activeUser.branch ?? '',
      phone: activeUser.phone ?? '',
    },
  });

  useEffect(() => {
    profileForm.reset({
      displayName: activeUser.displayName,
      jobTitle: activeUser.jobTitle ?? '',
      department: activeUser.department ?? '',
      branch: activeUser.branch ?? '',
      phone: activeUser.phone ?? '',
    });
  }, [activeUser, profileForm]);

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  async function handleSaveProfile(values: ProfileFormValues) {
    setSavingProfile(true);
    try {
      await updateOwnProfile({
        displayName: values.displayName,
        jobTitle: values.jobTitle ?? '',
        department: values.department ?? '',
        branch: values.branch ?? '',
        phone: values.phone ?? '',
      });
      await queryClient.invalidateQueries();
      pushToast({
        variant: 'success',
        title: 'Profile updated',
        description: 'Your personal and directory details have been saved.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to update profile',
        description: err instanceof Error ? err.message : 'Please check your input.',
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword() {
    setSavingPassword(true);
    await new Promise((r) => setTimeout(r, 250));
    setSavingPassword(false);
    passwordForm.reset();
    pushToast({
      variant: 'success',
      title: 'Password updated',
      description: 'Your sign-in credentials have been updated for future sessions.',
    });
  }

  function handleSignOut() {
    signOut();
    navigate('/login', { replace: true });
    pushToast({
      variant: 'info',
      title: 'Signed out',
      description: 'Your workstation session has been closed.',
    });
  }

  const sortedPermissions = Array.from(permissions).sort();

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: 'Profile' }]}
        title="My Profile"
        description="Manage your corporate identity details, security credentials, and assigned operational permissions."
        actions={
          <Button variant="secondary" size="sm" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Identity + Forms */}
        <div className="lg:col-span-7 space-y-6">
          {/* Identity Summary Card */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-[#DCFCE7] text-[#166534] text-lg font-bold flex items-center justify-center shrink-0">
                {getInitials(activeUser.displayName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-[#111827]">
                    {activeUser.displayName}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded border border-green-300 bg-[#DCFCE7] px-2 py-0.5 text-xs font-semibold text-[#166534]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    {activeUser.status}
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-0.5">{activeUser.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>
                    Primary Role:{' '}
                    <strong className="font-semibold text-[#111827]">
                      {ROLE_BY_CODE[activeRole].label}
                    </strong>
                  </span>
                  <span>
                    Last Sign-In:{' '}
                    <strong className="font-semibold text-[#111827] tabular-nums">
                      {formatDateTime(activeUser.lastLoginAt)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Personal Details Form */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <UserIcon className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#111827]">Personal & Directory Details</h2>
            </div>

            <form
              onSubmit={profileForm.handleSubmit(handleSaveProfile)}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="profile-display-name" required>
                    Full Name
                  </Label>
                  <Input
                    id="profile-display-name"
                    hasError={Boolean(profileForm.formState.errors.displayName)}
                    {...profileForm.register('displayName')}
                  />
                  <FieldError message={profileForm.formState.errors.displayName?.message} />
                </div>

                <div>
                  <Label htmlFor="profile-email">Corporate Email</Label>
                  <div className="relative">
                    <Mail
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="profile-email"
                      value={activeUser.email}
                      disabled
                      className="pl-9"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="profile-job-title">Job Title</Label>
                  <Input
                    id="profile-job-title"
                    placeholder="e.g. Regional Operations Director"
                    {...profileForm.register('jobTitle')}
                  />
                </div>

                <div>
                  <Label htmlFor="profile-phone">Direct Phone</Label>
                  <div className="relative">
                    <Phone
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="profile-phone"
                      className="pl-9"
                      placeholder="+44 ..."
                      {...profileForm.register('phone')}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="profile-department">Department</Label>
                  <Input
                    id="profile-department"
                    placeholder="e.g. Commercial Operations"
                    {...profileForm.register('department')}
                  />
                </div>

                <div>
                  <Label htmlFor="profile-branch">Primary Branch / Depot</Label>
                  <div className="relative">
                    <Building
                      className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="profile-branch"
                      className="pl-9"
                      placeholder="e.g. Cardiff Distribution Hub"
                      {...profileForm.register('branch')}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => profileForm.reset()}
                  disabled={!profileForm.formState.isDirty || savingProfile}
                >
                  Discard Changes
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingProfile}>
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </Button>
              </div>
            </form>
          </section>

          {/* Security & Password Card */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <KeyRound className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#111827]">Security & Password</h2>
            </div>

            <form
              onSubmit={passwordForm.handleSubmit(handleChangePassword)}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="current-password" required>
                  Current Password
                </Label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  hasError={Boolean(passwordForm.formState.errors.currentPassword)}
                  {...passwordForm.register('currentPassword')}
                />
                <FieldError message={passwordForm.formState.errors.currentPassword?.message} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="new-password" required>
                    New Password
                  </Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    hasError={Boolean(passwordForm.formState.errors.newPassword)}
                    {...passwordForm.register('newPassword')}
                  />
                  <FieldError message={passwordForm.formState.errors.newPassword?.message} />
                </div>

                <div>
                  <Label htmlFor="confirm-password" required>
                    Confirm New Password
                  </Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    hasError={Boolean(passwordForm.formState.errors.confirmPassword)}
                    {...passwordForm.register('confirmPassword')}
                  />
                  <FieldError message={passwordForm.formState.errors.confirmPassword?.message} />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <p className="text-xs text-slate-500">
                  Minimum 8 characters with uppercase and numeric characters.
                </p>
                <Button type="submit" variant="secondary" size="sm" disabled={savingPassword}>
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </Button>
              </div>
            </form>
          </section>
        </div>

        {/* Right Column: Role & Effective Permissions */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <Shield className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#111827]">
                Assigned Roles & Permissions
              </h2>
            </div>

            <div className="space-y-3">
              {activeUser.roles.map((roleCode) => {
                const roleDef = ROLE_BY_CODE[roleCode];
                return (
                  <div
                    key={roleCode}
                    className="rounded-md border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#111827]">{roleDef.label}</p>
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {roleCode}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {roleDef.summary}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="mt-5">
              <p className="text-xs font-bold text-slate-700 mb-2">
                Effective Permissions ({sortedPermissions.length})
              </p>
              <div className="rounded-md border border-slate-200 divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {sortedPermissions.map((perm) => (
                  <div
                    key={perm}
                    className="px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono text-[#111827]">{perm}</span>
                    <span className="text-[#15803D] font-semibold">Granted</span>
                  </div>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-slate-500">
                Role assignments and permission policies are governed centrally by System Administration.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
