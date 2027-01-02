import { Suspense, type ComponentType } from 'react';
import { Plus } from 'lucide-react';
import { ROLE_BY_CODE } from '@/src/app/config/roles';
import { lazyPage } from '@/src/app/router/lazyPage';
import { useSession } from '@/src/app/providers/SessionContext';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ButtonLink } from '@/src/components/ui/Button';
import { GuideMenu } from '@/src/features/dashboard/GuideMenu';
import { LoadingBlock } from '@/src/components/ui/Skeleton';
import type { RoleCode } from '@/src/types/domain';

/** Each role has its own dashboard, and only that one is downloaded. */
const DASHBOARDS: Record<RoleCode, ComponentType> = {
  SALESMAN: lazyPage(() => import('@/src/features/dashboard/roles/SalesmanDashboard')),
  SALES_ADMIN: lazyPage(() => import('@/src/features/dashboard/roles/SalesAdminDashboard')),
  CREDIT_CONTROL: lazyPage(() => import('@/src/features/dashboard/roles/CreditControlDashboard')),
  SALES_LEDGER: lazyPage(() => import('@/src/features/dashboard/roles/SalesLedgerDashboard')),
  WAREHOUSE_TEAM: lazyPage(() => import('@/src/features/dashboard/roles/WarehouseTeamDashboard')),
  WAREHOUSE_SUPERVISOR: lazyPage(() => import('@/src/features/dashboard/roles/WarehouseSupervisorDashboard')),
  MANAGER: lazyPage(() => import('@/src/features/dashboard/roles/ManagerDashboard')),
  SYSTEM_ADMIN: lazyPage(() => import('@/src/features/dashboard/roles/SystemAdminDashboard')),
};

export default function DashboardPage() {
  const { activeRole, activeUser, hasPermission } = useSession();
  const Dashboard = DASHBOARDS[activeRole];
  return (
    <>
      <PageHeader
        title={`${ROLE_BY_CODE[activeRole].label} dashboard`}
        description={`Showing ${activeUser.displayName}'s work.`}
        actions={
          <>
            <GuideMenu />
            {(hasPermission('order:create') || hasPermission('order:create:on-behalf')) && (
              <ButtonLink to="/orders/new" size="lg">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {activeRole !== 'SALESMAN' && hasPermission('order:create:on-behalf') ? 'Enter a paper order' : 'New order'}
              </ButtonLink>
            )}
          </>
        }
      />
      <Suspense fallback={<LoadingBlock className="h-96" label="Loading dashboard" />}>
        <Dashboard key={activeUser.id} />
      </Suspense>
    </>
  );
}
