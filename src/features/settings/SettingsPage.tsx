import { useState } from 'react';
import { DEFAULT_PREFERENCES, useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/components/feedback/Toasts';
import { FormField } from '@/src/components/forms/FormField';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { Select } from '@/src/components/ui/FormControls';
import type { UserPreferences } from '@/src/types/domain';

const PAGE_SIZES: Array<UserPreferences['defaultOrderPageSize']> = [8, 15, 25];
const LANDING_PAGES: Array<{ value: UserPreferences['defaultLandingRoute']; label: string }> = [
  { value: '/', label: 'Dashboard' },
  { value: '/orders', label: 'Orders' },
  { value: '/clients', label: 'Clients' },
  { value: '/notifications', label: 'Notifications' },
];

export default function SettingsPage() {
  const { preferences, updatePreferences, resetDemoData } = useSession();
  const { pushToast } = useToast();
  const [confirmReset, setConfirmReset] = useState(false);

  async function reset() {
    await resetDemoData();
    setConfirmReset(false);
    pushToast({ tone: 'success', title: 'Demo data reset' });
  }

  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Preferences' }]} title="Preferences" description="Saved in this browser as you change them." />
      <div className="max-w-3xl space-y-6">
        <Section
          title="Display"
          action={
            <Button variant="ghost" size="sm" onClick={() => updatePreferences(DEFAULT_PREFERENCES)}>
              Restore defaults
            </Button>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Table rows">
              {(control) => (
                <Select {...control} value={preferences.tableDensity} onChange={(e) => updatePreferences({ tableDensity: e.target.value === 'compact' ? 'compact' : 'comfortable' })}>
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact</option>
                </Select>
              )}
            </FormField>
            <FormField label="Orders on each page">
              {(control) => (
                <Select
                  {...control}
                  value={preferences.defaultOrderPageSize}
                  onChange={(e) => updatePreferences({ defaultOrderPageSize: PAGE_SIZES.find((s) => String(s) === e.target.value) })}
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label="First page after choosing a role" hint="Roles without that page start on their dashboard.">
              {(control) => (
                <Select
                  {...control}
                  value={preferences.defaultLandingRoute}
                  onChange={(e) => updatePreferences({ defaultLandingRoute: LANDING_PAGES.find((p) => p.value === e.target.value)?.value })}
                >
                  {LANDING_PAGES.map((page) => (
                    <option key={page.value} value={page.value}>
                      {page.label}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          </div>
          <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 accent-brand"
              checked={preferences.confirmBeforeSubmit}
              onChange={(e) => updatePreferences({ confirmBeforeSubmit: e.target.checked })}
            />
            <span>
              <span className="block font-semibold">Review an order before submitting it</span>
              <span className="block text-slate-600">Shows the whole order once more. A submitted order cannot be edited (OD-17).</span>
            </span>
          </label>
        </Section>
        <Section title="Demo data" description="Put every order, client and user back to the start.">
          <Button variant="outlineDanger" onClick={() => setConfirmReset(true)}>
            Reset demo data
          </Button>
        </Section>
      </div>
      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent title="Reset demo data?" description="Everything done in this browser is lost.">
          <div className="flex justify-end gap-3">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={() => void reset()}>
              Reset
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
