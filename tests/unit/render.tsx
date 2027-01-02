import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AppProviders } from '@/src/app/providers/AppProviders';
import { AppRoutes } from '@/src/app/router/AppRouter';

/** The whole app at one address, as one user. */
export function renderApp(path: string, userId?: string) {
  if (userId) sessionStorage.setItem('raglan-oms-user', JSON.stringify(userId));
  const router = createMemoryRouter([{ path: '*', element: <AppRoutes /> }], { initialEntries: [path] });
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}
