import { Suspense, useEffect, useState } from "react";
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  Routes,
  useLocation,
} from "react-router-dom";
import { canOpen, navItemForPath } from "@/src/app/config/navigation";
import { AppShell } from "@/src/app/layouts/AppShell";
import {
  GuideProvider,
  useGuide,
} from "@/src/app/providers/GuideContext";
import { useOptionalSession, useSession } from "@/src/app/providers/SessionContext";
import { UnsavedChangesProvider } from "@/src/app/providers/UnsavedChanges";
import { ErrorBoundary } from "@/src/components/feedback/ErrorBoundary";
import { ErrorState } from "@/src/components/feedback/StateDisplays";
import { PageSkeleton } from "@/src/components/ui/Skeleton";
import { NoAccessPage, NotFoundPage } from "@/src/app/router/MessagePages";
import { lazyPage } from "@/src/app/router/lazyPage";

// Each page is its own download, fetched the first time someone opens it.
const LoginPage = lazyPage(() => import("@/src/features/auth/LoginPage"));
const passwordPages = () => import("@/src/features/auth/PasswordPages");
const ForgotPasswordPage = lazyPage(() =>
  passwordPages().then((m) => ({ default: m.ForgotPasswordPage })),
);
const VerifyCodePage = lazyPage(() =>
  passwordPages().then((m) => ({ default: m.VerifyCodePage })),
);
const ResetPasswordPage = lazyPage(() =>
  passwordPages().then((m) => ({ default: m.ResetPasswordPage })),
);
const emailPages = () => import("@/src/features/auth/EmailPages");
const AdminSignUpPage = lazyPage(() =>
  emailPages().then((m) => ({ default: m.AdminSignUpPage })),
);
const ConfirmEmailPage = lazyPage(() =>
  emailPages().then((m) => ({ default: m.ConfirmEmailPage })),
);
const SetPasswordPage = lazyPage(() =>
  emailPages().then((m) => ({ default: m.SetPasswordPage })),
);
const DashboardPage = lazyPage(
  () => import("@/src/features/dashboard/DashboardPage"),
);
const OrdersListPage = lazyPage(
  () => import("@/src/features/orders/OrdersListPage"),
);
const OrderFormPage = lazyPage(
  () => import("@/src/features/orders/OrderFormPage"),
);
const OrderDetailPage = lazyPage(
  () => import("@/src/features/orders/OrderDetailPage"),
);
const ClientsPage = lazyPage(
  () => import("@/src/features/clients/ClientsPage"),
);
const ClientDetailPage = lazyPage(
  () => import("@/src/features/clients/ClientDetailPage"),
);
const ProductsPage = lazyPage(
  () => import("@/src/features/products/ProductsPage"),
);
const SalesAdminPage = lazyPage(
  () => import("@/src/features/sales-admin/SalesAdminPage"),
);
const CreditControlPage = lazyPage(
  () => import("@/src/features/credit-control/CreditControlPage"),
);
const ClientFilesPage = lazyPage(
  () => import("@/src/features/client-files/ClientFilesPage"),
);
const WarehousePickPage = lazyPage(
  () => import("@/src/features/warehouse/WarehousePickPage"),
);
const WarehouseCheckPage = lazyPage(
  () => import("@/src/features/warehouse/WarehouseCheckPage"),
);
const DispatchPage = lazyPage(
  () => import("@/src/features/dispatch/DispatchPage"),
);
const InvoicesPage = lazyPage(
  () => import("@/src/features/invoices/InvoicesPage"),
);
const NotificationsPage = lazyPage(
  () => import("@/src/features/notifications/NotificationsPage"),
);
const ReportsPage = lazyPage(
  () => import("@/src/features/reports/ReportsPage"),
);
const AdminPage = lazyPage(
  () => import("@/src/features/administration/AdminPage"),
);
const ProfilePage = lazyPage(
  () => import("@/src/features/profile/ProfilePage"),
);
const SettingsPage = lazyPage(
  () => import("@/src/features/settings/SettingsPage"),
);
const GuidePage = lazyPage(
  () => import("@/src/features/guide/GuidePage"),
);

/** Sends visitors who are not signed in to the login page, then back to where they were going. */
function RequireUser() {
  const { usersQuery, activeUser } = useOptionalSession();
  const { pathname, search } = useLocation();
  if (usersQuery.isPending) return <PageSkeleton />;
  if (usersQuery.isError)
    return (
      <ErrorState
        error={usersQuery.error}
        onRetry={() => void usersQuery.refetch()}
      />
    );
  if (!activeUser)
    return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  return <AppShell />;
}

/** Explains a page that the current user's permissions do not open. A usability aid, not a security control. */
function RoleGuard() {
  const { activeUser } = useSession();
  const { pathname } = useLocation();
  const item = navItemForPath(pathname);
  if (item && !canOpen(activeUser, pathname))
    return <NoAccessPage item={item} />;
  return <Outlet />;
}

/** A page of its own, so that the next person does not land where the last one left off. */
function SignOut() {
  const { activeUser, endSession } = useOptionalSession();
  const { leave } = useGuide();
  useEffect(() => {
    leave();
    void endSession();
  }, [endSession, leave]);
  return activeUser ? <PageSkeleton /> : <Navigate to="/login" replace />;
}

export function AppRoutes() {
  return (
    <UnsavedChangesProvider>
    <GuideProvider>
      <ErrorBoundary>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/sign-out" element={<SignOut />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/verify-code" element={<VerifyCodePage />} />
            <Route path="/admin-sign-up" element={<AdminSignUpPage />} />
            <Route path="/confirm-email" element={<ConfirmEmailPage />} />
            <Route path="/set-password" element={<SetPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route element={<RequireUser />}>
              <Route element={<RoleGuard />}>
                <Route index element={<DashboardPage />} />
                <Route path="orders" element={<OrdersListPage />} />
                <Route path="orders/new" element={<OrderFormPage />} />
                <Route path="orders/:orderId" element={<OrderDetailPage />} />
                <Route
                  path="orders/:orderId/edit"
                  element={<OrderFormPage />}
                />
                <Route path="orders/:orderId/change" element={<OrderFormPage />} />
                <Route path="clients" element={<ClientsPage />} />
                <Route
                  path="clients/:clientId"
                  element={<ClientDetailPage />}
                />
                <Route path="products" element={<ProductsPage />} />
                <Route path="sales-admin" element={<SalesAdminPage />} />
                <Route path="credit" element={<CreditControlPage />} />
                <Route path="client-files" element={<ClientFilesPage />} />
                <Route path="warehouse/pick" element={<WarehousePickPage />} />
                <Route
                  path="warehouse/check"
                  element={<WarehouseCheckPage />}
                />
                <Route path="warehouse/dispatch" element={<DispatchPage />} />
                <Route path="invoices" element={<InvoicesPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="admin" element={<AdminPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="guide" element={<GuidePage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </GuideProvider>
    </UnsavedChangesProvider>
  );
}

export function AppRouter() {
  // Blocking a move away from an unsaved form needs this kind of router.
  const [router] = useState(() =>
    createBrowserRouter([{ path: "*", element: <AppRoutes /> }]),
  );
  return (
    <RouterProvider router={router} />
  );
}
