import { useNavigate } from 'react-router-dom';
import type { NavItem } from '@/src/app/config/navigation';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { useSession } from '@/src/app/providers/SessionContext';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Button, ButtonLink } from '@/src/components/ui/Button';
import { isShared } from '@/src/services';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" description="This address does not match any page." />
      <ButtonLink to="/">Go to the dashboard</ButtonLink>
    </>
  );
}

export function NoAccessPage({ item }: { item: NavItem }) {
  const { activeRole, switchRole } = useSession();
  const navigate = useNavigate();
  // The role usually has this page, so this person's own permission was removed.
  if (item.roles.includes(activeRole)) {
    return (
      <>
        <PageHeader title={`You do not have access to ${item.label}`} description="A System Administrator has changed this account's permissions. Ask them if you need this page." />
        <ButtonLink to="/">Go to the dashboard</ButtonLink>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title={`${item.label} is not part of this role`}
        description={
          isShared
            ? `The ${ROLE_BY_CODE[activeRole].label} role does not have this page. To see it, sign in with an account that does.`
            : `The ${ROLE_BY_CODE[activeRole].label} role would not have this page. Switch role to see it. In the real system the server, not this screen, must refuse the request.`
        }
      />
      <div className="flex flex-wrap gap-3">
        {!isShared && item.roles.map((role) => (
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
