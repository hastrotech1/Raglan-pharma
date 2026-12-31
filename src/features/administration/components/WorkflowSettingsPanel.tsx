import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { Select } from '@/src/components/ui/FormControls';
import { useAction } from '@/src/hooks/useAction';
import { adminService } from '@/src/services';
import type { SystemConfigSettings } from '@/src/types/domain';

type Change = { [K in keyof SystemConfigSettings]: { key: K; value: SystemConfigSettings[K] } }[keyof SystemConfigSettings];

function Setting({ id, title, children, note }: { id: string; title: string; children: ReactNode; note: ReactNode }) {
  return (
    <div className="grid gap-3 px-4 py-4 sm:grid-cols-[1fr_14rem] sm:items-start sm:px-5">
      <div>
        <label htmlFor={id} className="text-sm font-bold">
          {title}
        </label>
        <div className="mt-0.5">{note}</div>
      </div>
      {children}
    </div>
  );
}

export function WorkflowSettingsPanel() {
  const { activeUser } = useSession();
  const config = useQuery({ queryKey: ['config'], queryFn: () => adminService.getConfig() });
  const update = useAction({
    run: ({ key, value }: Change) => adminService.updateConfig(activeUser.id, key, value),
    success: () => ({ title: 'Demo setting changed' }),
    failureTitle: 'Setting not changed',
  });

  return (
    <Section title="Demo settings" description="Each stands in for a decision Raglan has not made. Change one to see the effect." flush>
      <QueryView query={config}>
        {(data) => (
          <div className="divide-y divide-slate-200">
            <Setting id="account-check" title="Check existing accounts" note={<DecisionNote id="OD-04">When on, orders for flagged demo clients stop for review.</DecisionNote>}>
              <Select
                id="account-check"
                value={data['workflow.accountCheck.enabled'] ? 'on' : 'off'}
                disabled={update.isPending}
                onChange={(e) => update.mutate({ key: 'workflow.accountCheck.enabled', value: e.target.value === 'on' })}
              >
                <option value="on">On</option>
                <option value="off">Off</option>
              </Select>
            </Setting>
            <Setting id="separation" title="Picker cannot check their own pick" note={<DecisionNote id="OD-18">The mock service refuses the check when this is on.</DecisionNote>}>
              <Select
                id="separation"
                value={data['warehouse.segregationPickCheck'] ? 'on' : 'off'}
                disabled={update.isPending}
                onChange={(e) => update.mutate({ key: 'warehouse.segregationPickCheck', value: e.target.value === 'on' })}
              >
                <option value="on">On</option>
                <option value="off">Off</option>
              </Select>
            </Setting>
            <Setting id="threshold" title="Failed checks before a manager is alerted" note={<DecisionNote id="OD-05">Not set by default. Any number here is only for the demonstration.</DecisionNote>}>
              <Select
                id="threshold"
                value={data['warehouse.failedCheckAlertThreshold'] ?? ''}
                disabled={update.isPending}
                onChange={(e) => update.mutate({ key: 'warehouse.failedCheckAlertThreshold', value: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Not set</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} (example)
                  </option>
                ))}
              </Select>
            </Setting>
            <Setting id="currency" title="Invoice currency" note={<DecisionNote id="OD-09">Without one, invoices are not produced.</DecisionNote>}>
              <Select
                id="currency"
                value={data['pricing.currency'] ?? ''}
                disabled={update.isPending}
                onChange={(e) => update.mutate({ key: 'pricing.currency', value: e.target.value || null })}
              >
                <option value="">Not set</option>
                <option value="GBP">GBP (example)</option>
              </Select>
            </Setting>
          </div>
        )}
      </QueryView>
    </Section>
  );
}
