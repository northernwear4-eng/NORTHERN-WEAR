import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest';
import { render as rtlRender, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { RequireRole } from '@/components/auth/Guards';
import { useAuthRedirect } from '@/pages/auth/useAuthRedirect';
import { dashboardFor, MEMBER_ROLES, TEAM_ROLES } from '@/lib/dashboards';
import { authApi } from '@/lib/endpoints';
import { useAuthStore } from '@/stores/authStore';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }) }));

const render = (ui) => rtlRender(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const person = (roles, id = 'u1') => ({ id, name: 'Test Person', email: 't@example.com', roles });
const signIn = (user) => useAuthStore.setState({ user, accessToken: 'token', status: 'authenticated' });

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname}</p>;
}

/** A miniature of the real route table: the admin console and the account, each with a role-limited section. */
function App({ path }) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin" element={<RequireRole roles={TEAM_ROLES} />}>
          <Route index element={<p>Admin console</p>} />
          <Route element={<RequireRole roles={['admin']} />}>
            <Route path="settings" element={<p>Site settings</p>} />
          </Route>
        </Route>
        <Route path="/account" element={<Outlet />}>
          <Route path="settings" element={<p>My settings</p>} />
          <Route element={<RequireRole roles={MEMBER_ROLES} />}>
            <Route index element={<p>My account</p>} />
          </Route>
          <Route element={<RequireRole roles={['applicant']} />}>
            <Route path="applications" element={<p>My applications</p>} />
          </Route>
        </Route>
      </Routes>
      <Where />
    </MemoryRouter>
  );
}

beforeEach(() => useAuthStore.setState({ user: null, accessToken: null, status: 'guest' }));
afterEach(() => vi.restoreAllMocks());

describe('dashboardFor', () => {
  test('the team go to the admin console, everyone else to their account', () => {
    expect(dashboardFor(person(['admin', 'staff', 'customer']))).toBe('/admin');
    expect(dashboardFor(person(['tutor', 'staff']))).toBe('/admin');
    expect(dashboardFor(person(['customer', 'student']))).toBe('/account');
    expect(dashboardFor(person(['customer']))).toBe('/account');
  });
});

describe('each person sees only their own dashboard', () => {
  test('a customer opening the admin console is taken to their account', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ user: person(['customer']) });
    signIn(person(['customer']));
    render(<App path="/admin" />);
    expect(await screen.findByText('My account')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/account');
  });

  test('a tutor opening an admin-only page lands on the console home', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ user: person(['tutor', 'staff']) });
    signIn(person(['tutor', 'staff']));
    render(<App path="/admin/settings" />);
    expect(await screen.findByText('Admin console')).toBeInTheDocument();
  });

  test('a staff-only account opening the customer account goes to the console, but keeps its own settings', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue({ user: person(['staff']) });
    signIn(person(['staff']));
    const { unmount } = render(<App path="/account" />);
    expect(await screen.findByText('Admin console')).toBeInTheDocument();
    unmount();
    render(<App path="/account/settings" />);
    expect(screen.getByText('My settings')).toBeInTheDocument();
  });

  test('a role granted on the server a moment ago is picked up instead of bouncing the person', async () => {
    // Just applied for a job: the server made them an applicant, the browser doesn't know yet.
    const me = vi.spyOn(authApi, 'me').mockResolvedValue({ user: person(['customer', 'applicant']) });
    signIn(person(['customer']));
    render(<App path="/account/applications" />);
    expect(await screen.findByText('My applications')).toBeInTheDocument();
    expect(me).toHaveBeenCalledTimes(1);
  });
});

function LoginStandIn() {
  useAuthRedirect();
  return <p>Sign in</p>;
}

describe('after signing in', () => {
  const renderLogin = (state) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
        <Routes>
          <Route path="/login" element={<LoginStandIn />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );

  test('the team go straight to the admin console', async () => {
    signIn(person(['admin', 'staff', 'customer']));
    renderLogin();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/admin'));
  });

  test('customers go straight to their account', async () => {
    signIn(person(['customer']));
    renderLogin();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/account'));
  });

  test('a private link they followed is kept, if it is theirs to see', async () => {
    signIn(person(['customer']));
    renderLogin({ from: { pathname: '/account/orders/abc' } });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/account/orders/abc'));
  });

  test('a link into someone else’s dashboard is ignored', async () => {
    signIn(person(['customer']));
    renderLogin({ from: { pathname: '/admin/orders' } });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/account$/));
  });
});
