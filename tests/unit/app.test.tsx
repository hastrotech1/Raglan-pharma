import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { SHARED_PASSWORD } from '@/src/app/config/access';
import { navForRole } from '@/src/app/config/navigation';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { setSimulatedOutage } from '@/src/mock/store/network';
import { adminService, orderService, sessionService } from '@/src/services';
import { renderApp } from './render';

const LONG = { timeout: 5000 };
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name }, LONG);

describe('roles', () => {
  it.each(ROLE_DEFINITIONS.map((r) => [r.label, r] as const))('%s gets their own dashboard and menu', async (_label, role) => {
    renderApp('/', role.defaultUserId);
    await heading(/dashboard/i);
    const menu = await screen.findByRole('navigation', { name: /main/i });
    const links = within(menu).getAllByRole('link').map((l) => l.getAttribute('href'));
    expect(links).toEqual(navForRole(role.code).map((i) => i.path));
  });

  it('refuses a page outside the role', async () => {
    renderApp('/credit', 'u-sales-1');
    await screen.findByRole('heading', { level: 1 }, LONG);
    expect(screen.queryByRole('heading', { name: 'Credit applications' })).not.toBeInTheDocument();
  });

});

describe('login', () => {
  const email = () => screen.getByRole('textbox', { name: 'Email' });

  it('comes first, and then opens the page that was asked for', async () => {
    const user = userEvent.setup();
    renderApp('/orders');
    await heading('Sign in to Raglan OMS');
    await user.type(email(), 'Alice.Bennett@raglan.example');
    await user.type(screen.getByLabelText('Password'), SHARED_PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    await heading('Orders');
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SHARED_PASSWORD);
  });

  it('refuses a wrong password, an unknown email and a disabled account', async () => {
    await adminService.updateUserStatus('u-sys-1', 'u-wh-1', 'DISABLED');
    await expect(sessionService.signIn('alice.bennett@raglan.example', 'wrong')).rejects.toThrow('do not match');
    await expect(sessionService.signIn('someone@raglan.example', SHARED_PASSWORD)).rejects.toThrow('do not match');
    await expect(sessionService.signIn('tomoko.sato@raglan.example', SHARED_PASSWORD)).rejects.toThrow('disabled');
  });

  it('explains what is missing and what was wrong', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    await heading('Sign in to Raglan OMS');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    await waitFor(() => expect(email()).toHaveAccessibleDescription('Enter a valid corporate email address.'));
    await user.type(email(), 'alice.bennett@raglan.example');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match an account');
  });

  it('returns after signing out, and forgets the last page', async () => {
    const user = userEvent.setup();
    renderApp('/clients', 'u-sales-1');
    await heading('My clients');
    await user.click(screen.getByRole('button', { name: /^Role .*Change role$/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    await heading('Sign in to Raglan OMS');
    await user.click(screen.getByRole('button', { name: /Browse directory/ }));
    await user.click(await screen.findByRole('button', { name: /Manager$/ }));
    await heading(/dashboard/i);
  }, 20_000);
});

describe('forms', () => {
  it('explains what an empty order lacks, and ties each message to its field', async () => {
    const user = userEvent.setup();
    renderApp('/orders/new', 'u-sales-1');
    await heading('New order');
    await user.click(await screen.findByRole('button', { name: 'Review order' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('needs a few more details');
    expect(screen.getByRole('combobox', { name: /^Client/ })).toHaveAccessibleDescription('Choose a client.');
    expect(screen.getByRole('combobox', { name: /^Client/ })).toBeInvalid();
    expect(screen.getByRole('searchbox', { name: 'Find a product' })).toHaveAccessibleDescription('Add at least one product.');
  });

  it('will not record a credit decision that has no choice or reason', async () => {
    const user = userEvent.setup();
    renderApp('/credit?order=ord-125', 'u-credit-1');
    const dialog = await screen.findByRole('dialog', {}, LONG);
    await user.click(within(dialog).getByRole('button', { name: 'Record decision' }));
    expect(await within(dialog).findByText('Choose a decision.')).toBeVisible();
    expect(within(dialog).getByText('Explain the decision.')).toBeVisible();
    expect((await orderService.getOrderById('u-mgr-1', 'ord-125'))?.creditAssessment).toBeNull();
  });

  it('will not pass a check when the count differs', async () => {
    const user = userEvent.setup();
    renderApp('/warehouse/check?order=ord-122', 'u-sup-1');
    const dialog = await screen.findByRole('dialog', {}, LONG);
    for (const box of within(dialog).getAllByRole('textbox')) await user.type(box, '1');
    await user.click(within(dialog).getByRole('radio', { name: 'Pass' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save check' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('only when every count equals');
  });
});

describe('states', () => {
  it('shows an error with a way to retry, then recovers', async () => {
    const user = userEvent.setup();
    renderApp('/products', 'u-mgr-1');
    await heading('Products');
    await screen.findByRole('table', {}, LONG);
    setSimulatedOutage(true);
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'amox');
    const alert = await screen.findByRole('alert', {}, LONG);
    expect(alert).toHaveTextContent(/did not respond/i);
    setSimulatedOutage(false);
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('Amoxicillin 500mg Capsules', {}, LONG)).toBeVisible();
  });

  it('says so when nothing matches a search', async () => {
    const user = userEvent.setup();
    renderApp('/clients', 'u-mgr-1');
    await heading('Clients');
    await user.type(await screen.findByRole('searchbox', { name: 'Search' }), 'zzzzz');
    expect(await screen.findByText('No clients match', {}, LONG)).toBeVisible();
  });

  it('explains an order the role cannot see', async () => {
    renderApp('/orders/ord-125', 'u-wh-1');
    await heading('Order not available');
  });
});

it.each([
  ['/', 'u-mgr-1'],
  ['/orders', 'u-sales-1'],
  ['/orders/new', 'u-sales-1'],
  ['/orders/ord-121', 'u-mgr-1'],
  ['/admin', 'u-sys-1'],
])('%s has no axe violations', async (path, userId) => {
  const { container } = renderApp(path, userId);
  await screen.findByRole('heading', { level: 1 }, LONG);
  await waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull(), LONG);
  expect(await axe(container)).toHaveNoViolations();
});
