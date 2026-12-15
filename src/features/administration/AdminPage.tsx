import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, Shield, Sliders, FileSearch } from 'lucide-react';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { adminService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { Select } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';
import type { RoleCode, SystemConfigSettings } from '@/src/types/domain';

type AdminTab = 'users' | 'permissions' | 'config' | 'audit';

export default function AdminPage() {
  const { activeUser, refreshUsers } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AdminTab>('users');

  const usersQ = useQuery({ queryKey: ['admin-users'], queryFn: () => adminService.getUsers() });
  const matrixQ = useQuery({ queryKey: ['admin-matrix'], queryFn: () => adminService.getRolePermissionsMatrix() });
  const configQ = useQuery({ queryKey: ['admin-config'], queryFn: () => adminService.getConfig() });
  const auditQ = useQuery({ queryKey: ['admin-audit'], queryFn: () => adminService.getAuditLogs() });

  const statusMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: 'ACTIVE' | 'DISABLED' }) =>
      adminService.updateUserStatus(activeUser.id, userId, status),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
      refreshUsers();
      pushToast({ variant: 'info', title: `${user.displayName} set to ${user.status}` });
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: RoleCode }) =>
      adminService.assignUserRoles(activeUser.id, userId, [role]),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
      refreshUsers();
      pushToast({ variant: 'success', title: `Updated role for ${user.displayName}` });
    },
  });

  type ConfigUpdateInput = {
    [K in keyof SystemConfigSettings]: { key: K; value: SystemConfigSettings[K] };
  }[keyof SystemConfigSettings];

  const configMutation = useMutation({
    mutationFn: ({ key, value }: ConfigUpdateInput) =>
      adminService.updateConfig(activeUser.id, key, value),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-config'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit'] });
      pushToast({ variant: 'success', title: 'System configuration updated' });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Administration' }]}
        title="System Administration"
        description="Manage user accounts, role assignments, workflow controls, and inspect the append-only audit log."
      />

      {/* Segmented Tab Bar */}
      <div role="tablist" aria-label="Administration sections" className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 border border-slate-200">
        {[
          { id: 'users', label: 'Users & Roles', icon: Users },
          { id: 'permissions', label: 'Permission Matrix (Read-Only)', icon: Shield },
          { id: 'config', label: 'Workflow Settings', icon: Sliders },
          { id: 'audit', label: 'Audit Log Viewer', icon: FileSearch },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id as AdminTab)}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors min-h-[38px] ${
              tab === id ? 'bg-white text-[#111827] shadow-sm' : 'text-slate-600 hover:text-[#111827]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Users & Role Assignment */}
      {tab === 'users' && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          {usersQ.isLoading ? (
            <div className="p-5"><Skeleton className="h-64 w-full" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Assigned Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Activity</th>
                    <th className="px-4 py-3 text-right">Account Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(usersQ.data ?? []).map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#111827]">{u.displayName}</p>
                        <p className="text-xs font-mono text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 w-56">
                        <Select
                          aria-label={`Role for ${u.displayName}`}
                          value={u.roles[0]}
                          disabled={u.id === activeUser.id}
                          onChange={(e) => roleMutation.mutate({ userId: u.id, role: e.target.value as RoleCode })}
                        >
                          {ROLE_DEFINITIONS.map((r) => (
                            <option key={r.code} value={r.code}>
                              {r.label}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${
                            u.status === 'ACTIVE'
                              ? 'bg-[#DCFCE7] text-[#166534] border-green-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                        {formatDateTime(u.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={u.id === activeUser.id}
                          onClick={() =>
                            statusMutation.mutate({
                              userId: u.id,
                              status: u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE',
                            })
                          }
                        >
                          {u.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Read-Only Permission Matrix */}
      {tab === 'permissions' && matrixQ.data && (
        <section className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200">
          <div className="px-5 py-3.5 bg-slate-50 text-xs text-slate-600">
            Read-only role-to-permission matrix. Administrators assign roles to users to maintain segregation-of-duties controls.
          </div>
          {ROLE_DEFINITIONS.map((r) => (
            <div key={r.code} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="sm:w-56 shrink-0">
                <p className="text-sm font-bold text-[#111827]">{r.label}</p>
                <p className="text-xs text-slate-500">{r.code}</p>
              </div>
              <div className="flex-1 text-xs font-mono text-slate-700">
                {(matrixQ.data[r.code] ?? []).join(' · ')}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Tab 3: Workflow Settings */}
      {tab === 'config' && configQ.data && (
        <section className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200">
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#111827]">Existing-Client Account Check</p>
              <p className="text-xs text-slate-600 mt-0.5">
                When enabled, orders for ON_HOLD existing clients pause in SUBMITTED for Sales Administration review.
              </p>
            </div>
            <Button
              variant={configQ.data['workflow.accountCheck.enabled'] ? 'primary' : 'secondary'}
              size="sm"
              onClick={() =>
                configMutation.mutate({
                  key: 'workflow.accountCheck.enabled',
                  value: !configQ.data['workflow.accountCheck.enabled'],
                })
              }
            >
              {configQ.data['workflow.accountCheck.enabled'] ? 'Enabled' : 'Disabled'}
            </Button>
          </div>

          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#111827]">Picker / Checker Segregation</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Prevents the same user from both picking and supervising-checking the same pick.
              </p>
            </div>
            <Button
              variant={configQ.data['warehouse.segregationPickCheck'] ? 'primary' : 'secondary'}
              size="sm"
              onClick={() =>
                configMutation.mutate({
                  key: 'warehouse.segregationPickCheck',
                  value: !configQ.data['warehouse.segregationPickCheck'],
                })
              }
            >
              {configQ.data['warehouse.segregationPickCheck'] ? 'Enforced' : 'Relaxed'}
            </Button>
          </div>

          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#111827]">Failed-Check Escalation Threshold</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Number of failed supervisor checks on an order that triggers a Manager escalation alert.
              </p>
            </div>
            <div className="w-48">
              <Select
                aria-label="Failed check escalation threshold"
                value={configQ.data['warehouse.failedCheckAlertThreshold'] ?? 'null'}
                onChange={(e) =>
                  configMutation.mutate({
                    key: 'warehouse.failedCheckAlertThreshold',
                    value: e.target.value === 'null' ? null : Number(e.target.value),
                  })
                }
              >
                <option value="null">Unconfigured (No alert)</option>
                <option value="1">1 Failed Check</option>
                <option value="2">2 Failed Checks (Default)</option>
                <option value="3">3 Failed Checks</option>
              </Select>
            </div>
          </div>

          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#111827]">Default Invoice Currency</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Controls the billing currency applied when generating customer invoices; unconfigured pauses invoicing.
              </p>
            </div>
            <div className="w-48">
              <Select
                aria-label="Pricing currency"
                value={configQ.data['pricing.currency'] ?? 'null'}
                onChange={(e) =>
                  configMutation.mutate({
                    key: 'pricing.currency',
                    value: e.target.value === 'null' ? null : e.target.value,
                  })
                }
              >
                <option value="GBP">GBP (£)</option>
                <option value="EUR">EUR (€)</option>
                <option value="null">Unconfigured (Hold Invoicing)</option>
              </Select>
            </div>
          </div>
        </section>
      )}

      {/* Tab 4: Audit Log Viewer */}
      {tab === 'audit' && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Transition</th>
                  <th className="px-4 py-3">Occurred At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(auditQ.data ?? []).map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">#{entry.id}</td>
                    <td className="px-4 py-2.5 font-mono font-bold text-[#111827]">{entry.eventType}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">
                      {entry.entityType} · {entry.entityId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {entry.actorDisplayName} ({entry.actorType})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">
                      {entry.previousState ?? '—'} → {entry.newState ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">
                      {formatDateTime(entry.occurredAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
