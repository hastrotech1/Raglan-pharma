import { PageHeader } from '@/src/components/layout/PageHeader';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/src/components/ui/Tabs';
import { AuditPanel } from '@/src/features/administration/components/AuditPanel';
import { PermissionsPanel } from '@/src/features/administration/components/PermissionsPanel';
import { UsersPanel } from '@/src/features/administration/components/UsersPanel';
import { WorkflowSettingsPanel } from '@/src/features/administration/components/WorkflowSettingsPanel';
import { useTab } from '@/src/hooks/useTab';

export default function AdminPage() {
  const tab = useTab(['users', 'permissions', 'config', 'audit']);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Administration' }]} title="Administration" description="Simulated. Changes affect only the demo in this browser." />
      <Tabs {...tab}>
        <TabsList aria-label="Administration">
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="permissions">Permissions</TabsTrigger>
          <TabsTrigger value="config">Demo settings</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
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
        <TabsPanel value="audit">
          <AuditPanel />
        </TabsPanel>
      </Tabs>
    </>
  );
}
