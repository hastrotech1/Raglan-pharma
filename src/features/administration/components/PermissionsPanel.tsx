import { useQuery } from '@tanstack/react-query';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { Notice } from '@/src/components/feedback/Notice';
import { QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { PERMISSION_LABELS } from '@/src/features/administration/labels';
import { adminService } from '@/src/services';

export function PermissionsPanel() {
  const matrix = useQuery({ queryKey: ['permission-matrix'], queryFn: () => adminService.getRolePermissionsMatrix() });
  return (
    <>
      <Notice tone="warning" title="This screen protects nothing">
        The prototype only hides or refuses actions to show what each role would see. The real API must check every permission itself.
      </Notice>
      <Section title="Proposed permissions" description="Read only">
        <QueryView query={matrix}>
          {(data) => (
            <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
              {ROLE_DEFINITIONS.map((role) => (
                <div key={role.code}>
                  <h3 className="text-sm font-bold">{role.label}</h3>
                  <ul className="mt-1.5 space-y-1 text-sm text-slate-700">
                    {data[role.code].map((permission) => (
                      <li key={permission}>{PERMISSION_LABELS[permission]}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </QueryView>
      </Section>
    </>
  );
}
