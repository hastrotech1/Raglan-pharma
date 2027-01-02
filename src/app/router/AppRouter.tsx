import { Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { navItemForPath } from '@/src/app/config/navigation';
import { AppShell } from '@/src/app/layouts/AppShell';
import { ScenarioProvider, useScenario } from '@/src/app/providers/ScenarioContext';
import { useDemoSession, useSession } from '@/src/app/providers/SessionContext';
import { ErrorBoundary } from '@/src/components/feedback/ErrorBoundary';
import { ErrorState } from '@/src/components/feedback/StateDisplays';
import { PageSkeleton } from '@/src/components/ui/Skeleton';
import { NoAccessPage, NotFoundPage } from '@/src/app/router/MessagePages';
import { lazyPage } from '@/src/app/router/lazyPage';

// Each page is its own download, fetched the first time someone opens it.
const LoginPage = lazyPage(() => import('@/src/features/auth/LoginPage'));
const DashboardPage = lazyPage(() => import('@/src/features/dashboard/DashboardPage'));
const OrdersListPage = lazyPage(() => import('@/src/features/orders/OrdersListPage'));
const OrderFormPage = lazyPage(() => import('@/src/features/orders/OrderFormPage'));
const OrderDetailPage = lazyPage(() => import('@/src/features/orders/OrderDetailPage'));
const ClientsPage = lazyPage(() => import('@/src/features/clients/ClientsPage'));
const ClientDetailPage = lazyPage(() => import('@/src/features/clients/ClientDetailPage'));
const ProductsPage = lazyPage(() => import('@/src/features/products/ProductsPage'));
const SalesAdminPage = lazyPage(() => import('@/src/features/sales-admin/SalesAdminPage'));
const CreditControlPage = lazyPage(() => import('@/src/features/credit-control/CreditControlPage'));
const ClientFilesPage = lazyPage(() => import('@/src/features/client-files/ClientFilesPage'));
const WarehousePickPage = lazyPage(() => import('@/src/features/warehouse/WarehousePickPage'));
const WarehouseCheckPage = lazyPage(() => import('@/src/features/warehouse/WarehouseCheckPage'));
const DispatchPage = lazyPage(() => import('@/src/features/dispatch/DispatchPage'));
const InvoicesPage = lazyPage(() => import('@/src/features/invoices/InvoicesPage'));
const NotificationsPage = lazyPage(() => import('@/src/features/notifications/NotificationsPage'));
const ReportsPage = lazyPage(() => import('@/src/features/reports/ReportsPage'));
const AdminPage = lazyPage(() => import('@/src/features/administration/AdminPage'));
const ProfilePage = lazyPage(() => import('@/src/features/profile/ProfilePage'));
const SettingsPage = lazyPage(() => import('@/src/features/settings/SettingsPage'));
const DemoGuidePage = lazyPage(() => import('@/src/features/demo-guide/DemoGuidePage'));

/** Sends visitors who are not signed in to the login page, then back to where they were going. */
function RequireDemoUser() {
  const { usersQuery, activeUser } = useDemoSession();
  const { pathname, search } = useLocation();
  if (usersQuery.isPending) return <PageSkeleton />;
  if (usersQuery.isError) return <ErrorState error={usersQuery.error} onRetry={() => void usersQuery.refetch()} />;
  if (!activeUser) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  return <AppShell />;
}

/** Explains a page that the current role would not have. A usability aid, not a security control. */
function RoleGuard() {
  const { activeRole } = useSession();
  const item = navItemForPath(useLocation().pathname);
  if (item && !item.roles.includes(activeRole)) return <NoAccessPage item={item} />;
  return <Outlet />;
}

/** A page of its own, so that the next person does not land where the last one left off. */
function SignOut() {
  const { activeUser, endSession } = useDemoSession();
  const { leave } = useScenario();
  useEffect(() => {
    leave();
    endSession();
  }, [endSession, leave]);
  return activeUser ? <PageSkeleton /> : <Navigate to="/login" replace />;
}

export function AppRoutes() {
  return (
    <ScenarioProvider>
      <ErrorBoundary>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/sign-out" element={<SignOut />} />
            <Route element={<RequireDemoUser />}>
              <Route element={<RoleGuard />}>
                <Route index element={<DashboardPage />} />
                <Route path="orders" element={<OrdersListPage />} />
                <Route path="orders/new" element={<OrderFormPage />} />
                <Route path="orders/:orderId" element={<OrderDetailPage />} />
                <Route path="orders/:orderId/edit" element={<OrderFormPage />} />
                <Route path="clients" element={<ClientsPage />} />
                <Route path="clients/:clientId" element={<ClientDetailPage />} />
                <Route path="products" element={<ProductsPage />} />
                <Route path="sales-admin" element={<SalesAdminPage />} />
                <Route path="credit" element={<CreditControlPage />} />
                <Route path="client-files" element={<ClientFilesPage />} />
                <Route path="warehouse/pick" element={<WarehousePickPage />} />
                <Route path="warehouse/check" element={<WarehouseCheckPage />} />
                <Route path="warehouse/dispatch" element={<DispatchPage />} />
                <Route path="invoices" element={<InvoicesPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="admin" element={<AdminPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="demo-guide" element={<DemoGuidePage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </ScenarioProvider>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
