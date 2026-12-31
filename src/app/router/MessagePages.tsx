import { useNavigate } from 'react-router-dom';
import type { NavItem } from '@/src/app/config/navigation';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Button, ButtonLink } from '@/src/components/ui/Button';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" description="This address does not match any page in the prototype." />
      <ButtonLink to="/">Go to the dashboard</ButtonLink>
    </>
  );
}

export function NoAccessPage({ item }: { item: NavItem }) {
  const { activeRole, switchRole } = useSession();
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title={`${item.label} is not part of this role`}
        description={`The ${ROLE_BY_CODE[activeRole].label} role would not have this page. Switch role to see it. In the real system the server, not this screen, must refuse the request.`}
      />
      <div className="flex flex-wrap gap-3">
        {item.roles.map((role) => (
          <Button key={role} variant="secondary" onClick={() => void switchRole(role)}>
            Switch to {ROLE_BY_CODE[role].label}
          </Button>
        ))}
        <Button variant="ghost" onClick={() => navigate('/')}>
          Go to the dashboard
        </Button>
      </div>
    </>
  );
}
