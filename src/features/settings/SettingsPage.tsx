import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Database,
  LayoutList,
  RotateCcw,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Label, Select } from '@/src/components/ui/FormControls';
import type { UserPreferences } from '@/src/types/domain';

export default function SettingsPage() {
  const {
    activeRole,
    userPreferences,
    updateUserPreferences,
    resetUserPreferences,
    restoreDefaultDataset,
    hasPermission,
  } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);

  function handlePreferenceChange<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K],
    label: string,
  ) {
    updateUserPreferences({ [key]: value });
    pushToast({
      variant: 'success',
      title: 'Preference saved',
      description: `${label} updated.`,
    });
  }

  function handleResetPreferences() {
    resetUserPreferences();
    pushToast({
      variant: 'info',
      title: 'Workspace preferences reset',
      description: 'Display and notification settings restored to defaults.',
    });
  }

  function handleRestoreDataset() {
    restoreDefaultDataset();
    queryClient.invalidateQueries();
    setRestoreDialogOpen(false);
    pushToast({
      variant: 'success',
      title: 'Workspace dataset restored',
      description: 'All orders, credit records, warehouse picks, and invoices restored.',
    });
  }

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: 'Settings' }]}
        title="Workspace Settings"
        description="Configure your personal display preferences, table density, notification behaviour, and workspace defaults."
        actions={
          hasPermission('config:manage') || activeRole === 'SYSTEM_ADMIN' ? (
            <Link to="/admin">
              <Button variant="secondary" size="sm">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                System Administration
              </Button>
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Preferences Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Display & Tables */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <LayoutList className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#111827]">
                Display & Table Preferences
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <Label htmlFor="pref-table-density">Data Table Row Density</Label>
                <Select
                  id="pref-table-density"
                  value={userPreferences.tableDensity}
                  onChange={(e) =>
                    handlePreferenceChange(
                      'tableDensity',
                      e.target.value as UserPreferences['tableDensity'],
                      'Table row density',
                    )
                  }
                >
                  <option value="comfortable">Comfortable (Standard spacing)</option>
                  <option value="compact">Compact (High-density grid)</option>
                </Select>
                <p className="mt-1 text-xs text-slate-500">
                  Applied immediately across the Orders list and operational tables.
                </p>
              </div>

              <div>
                <Label htmlFor="pref-page-size">Default Orders Per Page</Label>
                <Select
                  id="pref-page-size"
                  value={String(userPreferences.defaultOrderPageSize)}
                  onChange={(e) =>
                    handlePreferenceChange(
                      'defaultOrderPageSize',
                      Number(e.target.value) as UserPreferences['defaultOrderPageSize'],
                      'Default orders page size',
                    )
                  }
                >
                  <option value="8">8 orders per page</option>
                  <option value="15">15 orders per page</option>
                  <option value="25">25 orders per page</option>
                </Select>
                <p className="mt-1 text-xs text-slate-500">
                  Sets the initial pagination size when opening the Orders register.
                </p>
              </div>

              <div>
                <Label htmlFor="pref-landing-route">Default Landing Page</Label>
                <Select
                  id="pref-landing-route"
                  value={userPreferences.defaultLandingRoute}
                  onChange={(e) =>
                    handlePreferenceChange(
                      'defaultLandingRoute',
                      e.target.value as UserPreferences['defaultLandingRoute'],
                      'Default landing page',
                    )
                  }
                >
                  <option value="/">Executive & Role Dashboard</option>
                  <option value="/orders">Orders Register</option>
                  <option value="/clients">Client Directory</option>
                  <option value="/notifications">Notifications Inbox</option>
                </Select>
                <p className="mt-1 text-xs text-slate-500">
                  Destination screen opened automatically after sign-in.
                </p>
              </div>

              <div>
                <Label htmlFor="pref-date-format">Date & Time Format</Label>
                <Select
                  id="pref-date-format"
                  value={userPreferences.dateFormat}
                  onChange={(e) =>
                    handlePreferenceChange(
                      'dateFormat',
                      e.target.value as UserPreferences['dateFormat'],
                      'Date format',
                    )
                  }
                >
                  <option value="UK_24H">UK Standard (14 Dec 2026, 09:15)</option>
                  <option value="ISO_DATE">ISO 8601 (2026-12-14 09:15)</option>
                </Select>
                <p className="mt-1 text-xs text-slate-500">
                  Controls timestamp rendering across activity logs and queues.
                </p>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  Confirm before submitting draft orders
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Prompt for review confirmation when transitioning an order from Draft to Submitted.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Confirm before submitting draft orders"
                checked={userPreferences.confirmBeforeSubmit}
                onChange={(e) =>
                  handlePreferenceChange(
                    'confirmBeforeSubmit',
                    e.target.checked,
                    'Submission confirmation',
                  )
                }
                className="h-4 w-4 rounded border-slate-300 text-[#15803D] focus:ring-[#15803D] cursor-pointer"
              />
            </div>
          </section>

          {/* Notification Delivery Preferences */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <Bell className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#111827]">Notification Preferences</h2>
            </div>

            <div className="divide-y divide-slate-100">
              {(
                [
                  {
                    key: 'orderStatus',
                    title: 'Order status transitions',
                    desc: 'Alert when orders move through credit, warehouse, or invoicing stages.',
                  },
                  {
                    key: 'creditDecisions',
                    title: 'Credit control decisions',
                    desc: 'Alert on new prospect approvals, rejections, and client file tasks.',
                  },
                  {
                    key: 'warehouseEscalations',
                    title: 'Warehouse check escalations',
                    desc: 'Alert when supervisor verification failures reach escalation thresholds.',
                  },
                  {
                    key: 'invoiceExceptions',
                    title: 'Invoicing exceptions',
                    desc: 'Alert immediately when an invoice generation or delivery failure occurs.',
                  },
                ] as const
              ).map((item) => (
                <label key={item.key} className="flex items-center justify-between gap-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">{item.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={userPreferences.inAppAlerts[item.key]}
                    onChange={(e) =>
                      handlePreferenceChange(
                        'inAppAlerts',
                        {
                          ...userPreferences.inAppAlerts,
                          [item.key]: e.target.checked,
                        },
                        item.title,
                      )
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
                  />
                </label>
              ))}

              <div className="pt-4 mt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <Label htmlFor="pref-email-digest" className="mb-0">
                    Email Digest Cadence
                  </Label>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Summary cadence for pending credit reviews, warehouse holds, and invoices.
                  </p>
                </div>
                <div className="w-full sm:w-52 shrink-0">
                  <Select
                    id="pref-email-digest"
                    value={userPreferences.emailDigest}
                    onChange={(e) =>
                      handlePreferenceChange(
                        'emailDigest',
                        e.target.value as UserPreferences['emailDigest'],
                        'Email digest cadence',
                      )
                    }
                  >
                    <option value="REALTIME">Real-time notifications</option>
                    <option value="DAILY">Daily morning digest</option>
                    <option value="OFF">Muted (In-app only)</option>
                  </Select>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Workspace Utilities */}
        <div className="lg:col-span-4 space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <Settings2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#111827]">Workspace Controls</h2>
            </div>

            <div className="space-y-4">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-bold text-[#111827]">Reset UI Preferences</p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Revert table density, page sizes, and notification toggles back to company defaults.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={handleResetPreferences}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Preferences
                </Button>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#111827]">Workspace Data Store</p>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Restore orders, clients, warehouse verifications, and ledger invoices to baseline records.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => setRestoreDialogOpen(true)}
                >
                  Restore Baseline Data
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>

      <Dialog open={restoreDialogOpen} onOpenChange={setRestoreDialogOpen}>
        <DialogContent
          title="Restore Baseline Dataset"
          description="Restore all orders, credit decisions, warehouse picks, and invoices to the baseline records."
        >
          <p className="text-sm text-slate-700 leading-relaxed">
            Any orders or operational updates created in your local browser storage will be cleared and replaced with the standard baseline records.
          </p>
          <div className="mt-6 flex items-center justify-end gap-3">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button variant="primary" onClick={handleRestoreDataset}>
              Restore Baseline Data
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
