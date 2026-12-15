import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/src/app/layouts/AppShell';
import { useSession } from '@/src/app/providers/SessionContext';
import { PageSkeleton } from '@/src/components/ui/Skeleton';

// Every major application page is lazy-loaded into separate chunks
const LoginPage = lazy(() => import('@/src/features/auth/LoginPage'));
const DashboardPage = lazy(() => import('@/src/features/dashboard/DashboardPage'));
const OrdersListPage = lazy(() => import('@/src/features/orders/OrdersListPage'));
const OrderFormPage = lazy(() => import('@/src/features/orders/OrderFormPage'));
const OrderDetailPage = lazy(() => import('@/src/features/orders/OrderDetailPage'));
const ClientsPage = lazy(() => import('@/src/features/clients/ClientsPage'));
const SalesAdminPage = lazy(() => import('@/src/features/sales-admin/SalesAdminPage'));
const CreditControlPage = lazy(() => import('@/src/features/credit-control/CreditControlPage'));
const ClientFilesPage = lazy(() => import('@/src/features/client-files/ClientFilesPage'));
const WarehousePickPage = lazy(() => import('@/src/features/warehouse/WarehousePickPage'));
const WarehouseCheckPage = lazy(() => import('@/src/features/warehouse/WarehouseCheckPage'));
const WarehouseDispatchPage = lazy(() => import('@/src/features/warehouse/WarehouseDispatchPage'));
const InvoicesPage = lazy(() => import('@/src/features/invoices/InvoicesPage'));
const NotificationsPage = lazy(() => import('@/src/features/notifications/NotificationsPage'));
const ReportsPage = lazy(() => import('@/src/features/reports/ReportsPage'));
const AdminPage = lazy(() => import('@/src/features/administration/AdminPage'));
const ProfilePage = lazy(() => import('@/src/features/profile/ProfilePage'));
const SettingsPage = lazy(() => import('@/src/features/settings/SettingsPage'));

function ProtectedWorkspace({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useSession();
  const location = useLocation();

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return <AppShell>{children}</AppShell>;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/*"
            element={
              <ProtectedWorkspace>
                <Suspense fallback={<PageSkeleton />}>
                  <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/orders" element={<OrdersListPage />} />
                    <Route path="/orders/new" element={<OrderFormPage />} />
                    <Route path="/orders/:orderId" element={<OrderDetailPage />} />
                    <Route path="/orders/:orderId/edit" element={<OrderFormPage />} />
                    <Route path="/clients" element={<ClientsPage />} />
                    <Route path="/sales-admin" element={<SalesAdminPage />} />
                    <Route path="/credit" element={<CreditControlPage />} />
                    <Route path="/client-files" element={<ClientFilesPage />} />
                    <Route path="/warehouse/pick" element={<WarehousePickPage />} />
                    <Route path="/warehouse/check" element={<WarehouseCheckPage />} />
                    <Route path="/warehouse/dispatch" element={<WarehouseDispatchPage />} />
                    <Route path="/invoices" element={<InvoicesPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/reports" element={<ReportsPage />} />
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </ProtectedWorkspace>
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
