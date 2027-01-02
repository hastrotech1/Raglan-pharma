import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '@/src/app/providers/AppProviders';
import { AppRoutes } from '@/src/app/router/AppRouter';

/** The whole app at one address, as one demo user. */
export function renderApp(path: string, userId?: string) {
  if (userId) sessionStorage.setItem('raglan-oms-demo-user', JSON.stringify(userId));
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
}
