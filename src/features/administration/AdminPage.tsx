import { useSession } from '@/src/app/providers/SessionContext';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/src/components/ui/Tabs';
import { AuditPanel } from '@/src/features/administration/components/AuditPanel';
import { PermissionsPanel } from '@/src/features/administration/components/PermissionsPanel';
import { ReferencePanel } from '@/src/features/administration/components/ReferencePanel';
import { UsersPanel } from '@/src/features/administration/components/UsersPanel';
import { WorkflowSettingsPanel } from '@/src/features/administration/components/WorkflowSettingsPanel';
import { useTab } from '@/src/hooks/useTab';

export default function AdminPage() {
  const { hasPermission } = useSession();
  const canAssign = hasPermission('user-role:assign');
  const canConfigure = hasPermission('config:manage');
  const canReference = hasPermission('reference:manage');
  const canAudit = hasPermission('audit:read');
  const tab = useTab(['users', ...(canAssign ? ['permissions'] : []), ...(canConfigure ? ['config'] : []), ...(canReference ? ['reference'] : []), ...(canAudit ? ['audit'] : [])]);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Administration' }]} title="Administration" description="Users, permissions, workflow settings and the audit log." />
      <Tabs {...tab}>
        <TabsList aria-label="Administration">
          <TabsTrigger value="users">Users</TabsTrigger>
          {canAssign && <TabsTrigger value="permissions">Permissions</TabsTrigger>}
          {canConfigure && <TabsTrigger value="config">Settings</TabsTrigger>}
          {canReference && <TabsTrigger value="reference">Reference lists</TabsTrigger>}
          {canAudit && <TabsTrigger value="audit">Audit log</TabsTrigger>}
        </TabsList>
        <TabsPanel value="users">
          <UsersPanel />
        </TabsPanel>
        <TabsPanel value="permissions">
          <PermissionsPanel />
        </TabsPanel>
        <TabsPanel value="config">
          <WorkflowSettingsPanel />
        </TabsPanel>
        <TabsPanel value="reference">
          <ReferencePanel />
        </TabsPanel>
        <TabsPanel value="audit">
          <AuditPanel />
        </TabsPanel>
      </Tabs>
    </>
  );
}
