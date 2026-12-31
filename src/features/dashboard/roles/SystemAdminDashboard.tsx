import { useQuery } from '@tanstack/react-query';
import { ROLE_BY_CODE, ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { HorizontalBarChart } from '@/src/components/charts/MetricsCharts';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { StatStrip } from '@/src/components/shared/StatStrip';
import { WorkItem, WorkList } from '@/src/components/shared/WorkList';
import { ButtonLink } from '@/src/components/ui/Button';
import { eventLabel } from '@/src/features/administration/labels';
import { formatDateTime } from '@/src/lib/utils';
import { adminService } from '@/src/services';

export default function SystemAdminDashboard() {
  const { activeUser } = useSession();
  const users = useQuery({ queryKey: ['users', activeUser.id], queryFn: () => adminService.getUsers(activeUser.id) });
  const audit = useQuery({ queryKey: ['audit', activeUser.id], queryFn: () => adminService.getAuditLogs(activeUser.id) });
  const active = users.data?.filter((u) => u.status === 'ACTIVE').length;

  return (
    <div className="space-y-6">
      <StatStrip
        label="Administration numbers"
        stats={[
          { label: 'Active demo users', value: active ?? '…', to: '/admin' },
          { label: 'Disabled', value: users.data && active !== undefined ? users.data.length - active : '…', to: '/admin' },
          { label: 'Roles', value: ROLE_DEFINITIONS.length, to: '/admin?tab=permissions' },
          { label: 'Audit events', value: audit.data?.length ?? '…', to: '/admin?tab=audit' },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Recent audit events" flush action={<ButtonLink to="/admin?tab=audit" variant="ghost" size="sm">Audit log</ButtonLink>}>
          <QueryView query={audit}>
            {(entries) => (
              <WorkList>
                {entries.slice(0, 7).map((entry) => (
                  <WorkItem key={entry.id} to="/admin?tab=audit" title={eventLabel(entry.eventType)} detail={`${entry.actorDisplayName}, ${formatDateTime(entry.occurredAt)}`} />
                ))}
              </WorkList>
            )}
          </QueryView>
        </Section>
        <Section title="Users by role">
          <QueryView query={users}>
            {(all) => (
              <HorizontalBarChart
                data={ROLE_DEFINITIONS.map(({ code }) => ({ label: ROLE_BY_CODE[code].label, value: all.filter((u) => u.roles.includes(code)).length }))}
              />
            )}
          </QueryView>
        </Section>
      </div>
    </div>
  );
}
