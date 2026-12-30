/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter, Routes, Route, Link} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {Component} from './admin-creator-detail-page';

const api = vi.hoisted(() => ({get: vi.fn(), unban: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@common/http/errors/parsed-api-error', () => ({
  getApiErrorMessage: () => 'Request failed',
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => message,
}));
vi.mock('@common/seo/static-page-title', () => ({
  StaticPageTitle: ({children}: {children: React.ReactNode}) => children,
}));
vi.mock('@common/ui/dashboard/dashboard-layout', () => ({
  DashboardLayout: {
    MainSection: 'main',
    SectionHeader: 'header',
    SidebarToggle: 'span',
    SectionTitle: 'h1',
    SectionContent: 'section',
  },
}));
vi.mock('@shadcn/card/card', () => ({
  Card: Object.assign(
    ({children}: {children: React.ReactNode}) => <div>{children}</div>,
    {
      Root: 'div',
      Header: 'div',
      Title: 'h2',
      Description: 'p',
      Content: 'div',
      Action: 'div',
    },
  ),
}));
vi.mock('@shadcn/button/button', () => ({Button: 'button'}));
vi.mock('@shadcn/badge/badge', () => ({Badge: 'span'}));
vi.mock('@shadcn/alert/alert', () => ({
  Alert: {Root: 'div', Title: 'h3', Description: 'p'},
}));
vi.mock('@shadcn/empty/empty', () => ({
  Empty: {
    Root: 'div',
    Header: 'div',
    Media: 'div',
    Title: 'h3',
    Description: 'p',
    Content: 'div',
  },
}));
vi.mock('@shadcn/forms/input/input', () => ({
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input {...props} />
  ),
}));
vi.mock('@shadcn/forms/select/select', () => ({
  Select: {
    Root: 'div',
    Trigger: 'button',
    Value: 'span',
    Content: 'div',
    Item: 'option',
  },
}));
vi.mock('@shadcn/skeleton/skeleton', () => ({Skeleton: 'div'}));
vi.mock('@shadcn/table/table', () => ({
  Table: {
    Root: 'table',
    Header: 'thead',
    Body: 'tbody',
    Row: 'tr',
    Head: 'th',
    Cell: 'td',
  },
}));
vi.mock('@shadcn/dropdown/dropdown', () => ({
  Dropdown: {
    Root: ({children}: {children: React.ReactNode}) => <div>{children}</div>,
    Trigger: ({children}: {children: React.ReactNode}) => children,
    Content: ({children}: {children: React.ReactNode}) => children,
    Item: 'button',
    LinkItem: 'a',
  },
}));
vi.mock('@shadcn/tooltip/tooltip', () => ({
  Tooltip: {
    Provider: ({children}: {children: React.ReactNode}) => children,
    Root: ({children}: {children: React.ReactNode}) => children,
    Trigger: ({children}: {children: React.ReactNode}) => children,
    Content: ({children}: {children: React.ReactNode}) => children,
  },
}));

vi.mock('nuqs', () => ({
  parseAsString: {withDefault: () => ({})},
  useQueryState: () => ['overview', vi.fn()],
}));
vi.mock('@common/admin/users/ban-users-dialog', () => ({
  BanUsersDialog: ({open, userIds}: {open: boolean; userIds: number[]}) =>
    open ? <div role="dialog">Suspend {userIds[0]}</div> : null,
}));
vi.mock('@common/admin/users/users-queries', () => ({
  unbanUsersOptions: {mutationFn: api.unban},
}));
vi.mock('@shadcn/toast/toast', () => ({
  toast: {success: vi.fn(), error: vi.fn()},
}));
vi.mock('@shadcn/spinner/spinner', () => ({Spinner: 'span'}));
vi.mock('@shadcn/tabs/tabs', () => ({
  Tabs: {
    Root: 'div',
    List: 'div',
    Tab: 'button',
    Panel: ({value, children}: {value: string; children: React.ReactNode}) =>
      value === 'overview' ? children : null,
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function response(id: number, suspended = false) {
  return {
    data: {
      data: {
        profile: {
          id,
          name: 'Creator ' + id,
          email: id + '@example.test',
          is_suspended: suspended,
        },
        plan: {name: 'Free', is_pro: false, free: true},
        paid_orders_count: 0,
        stores: [],
        products: [],
        receiving_accounts: [],
        sales: [],
        disputes: [],
        support_conversations_count: 0,
        subscription_payments: [],
        audit: [],
        links: {
          edit_user: '/admin/users/' + id,
          receiving_accounts: '/admin/accounts',
        },
      },
    },
  };
}
function renderPage(id = '1') {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin/creators/' + id]}>
        <Link to="/admin/creators/2">Open second creator</Link>
        <Routes>
          <Route path="/admin/creators/:userId" element={<Component />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
describe('creator account identity', () => {
  it('clears account actions and dialog when next account fails and can retry', async () => {
    api.get
      .mockResolvedValueOnce(response(1))
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce(response(2));
    renderPage();
    await screen.findByRole('heading', {name: /Creator 1/});
    fireEvent.click(screen.getByText('Suspend account'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByText('Open second creator'));
    await screen.findByText('Unable to load creator');
    expect(screen.queryByText('Creator 1')).toBeNull();
    expect(screen.queryByText('Suspend account')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('Retry'));
    await screen.findByRole('heading', {name: /Creator 2/});
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('rejects account responses whose identity does not match the URL', async () => {
    api.get.mockResolvedValue(response(2));
    renderPage();
    await screen.findByText('Unable to load creator');
    expect(screen.queryByText('Creator 2')).toBeNull();
    expect(screen.queryByText('Suspend account')).toBeNull();
  });
  it('ignores a delayed first account response after navigating', async () => {
    let resolveFirst: (result: unknown) => void = () => {};
    api.get.mockImplementation((url: string) =>
      url.endsWith('/1')
        ? new Promise(resolve => {
            resolveFirst = resolve;
          })
        : Promise.resolve(response(2)),
    );
    renderPage();
    fireEvent.click(screen.getByText('Open second creator'));
    await screen.findByRole('heading', {name: /Creator 2/});
    await act(async () => {
      resolveFirst(response(1));
    });
    expect(screen.queryByText('Creator 1')).toBeNull();
    expect(screen.getByRole('heading', {name: /Creator 2/})).toBeTruthy();
  });

  it('never requests an invalid creator id', async () => {
    renderPage('invalid');
    expect(await screen.findByText('Unable to load creator')).toBeTruthy();
    expect(screen.queryByText('Retry')).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('refreshes the exact account after synthetic reactivation', async () => {
    api.get
      .mockResolvedValueOnce(response(1, true))
      .mockResolvedValueOnce(response(1));
    api.unban.mockResolvedValueOnce({});
    renderPage();
    await screen.findByRole('heading', {name: /Creator 1/});
    fireEvent.click(screen.getByText('Reactivate account'));
    await screen.findByText('Suspend account');
    expect(api.unban.mock.calls[0]?.[0]).toEqual([1]);
    expect(api.get.mock.calls.every(([url]) => url.endsWith('/1'))).toBe(true);
  });
});
