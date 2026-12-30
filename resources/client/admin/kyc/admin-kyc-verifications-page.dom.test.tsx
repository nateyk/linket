/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {Component} from './admin-kyc-verifications-page';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn(), delete: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@common/http/errors/parsed-api-error', () => ({getApiErrorMessage: () => 'Request conflict'}));
vi.mock('@common/seo/static-page-title', () => ({StaticPageTitle: () => null}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));
vi.mock('@common/ui/dashboard/dashboard-layout', () => ({
  DashboardLayout: {
    MainSection: 'main', SectionHeader: 'header', SidebarToggle: 'span',
    SectionTitle: 'h1', SectionContent: 'section',
  },
}));
vi.mock('@shadcn/button/button', () => ({Button: 'button'}));
vi.mock('@shadcn/badge/badge', () => ({Badge: 'span'}));
vi.mock('@shadcn/card/card', () => ({Card: {Root: 'div'}}));
vi.mock('@shadcn/table/table', () => ({
  Table: {Root: 'table', Header: 'thead', Body: 'tbody', Row: 'tr', Head: 'th', Cell: 'td'},
}));
vi.mock('@shadcn/forms/input/input', () => ({Input: 'input'}));
vi.mock('@shadcn/forms/textarea/textarea', () => ({Textarea: 'textarea'}));
vi.mock('@shadcn/forms/field', () => ({Field: {Root: 'div', Label: 'label', Description: 'p'}}));
vi.mock('@shadcn/forms/select/select', () => ({
  Select: {
    Root: ({children, value, onValueChange}: any) => (
      <select value={value} onChange={e => onValueChange(e.target.value)}>{children}</select>
    ),
    Trigger: () => null, Value: () => null,
    Content: ({children}: {children: React.ReactNode}) => children,
    Item: 'option',
  },
}));
vi.mock('@shadcn/dropdown/dropdown', () => ({
  Dropdown: Object.assign(
    ({children}: {children: React.ReactNode}) => <div>{children}</div>,
    {Trigger: 'button', Content: 'div', Item: 'button', Separator: 'hr'},
  ),
}));
vi.mock('@shadcn/popover/popover', () => ({
  Popover: {Root: 'div', Trigger: 'span', Portal: 'div', Content: 'div'},
}));
vi.mock('@shadcn/dialog/dialog', () => ({
  Dialog: {
    Root: ({children}: {children: React.ReactNode}) => <div role="dialog">{children}</div>,
    Portal: 'div', Backdrop: 'div', Content: 'div', Header: 'header',
    Title: 'h2', Description: 'p', Body: 'div', Footer: 'footer',
  },
}));

const row = (id: number, name: string, status = 'pending') => ({
  id, status, document_number: 'SYNTHETIC-' + id, document_type: 'passport',
  user: {id, name, email: name + '@test.invalid'},
});
function response(rows: any[], page = 1, lastPage = 1, total = rows.length) {
  return {data: {data: rows, meta: {
    current_page: page, last_page: lastPage, total,
    counters: {pending: {total: 1}, approved: {total: 1}, rejected: {total: 0}},
  }}};
}
function deferred<T>() {
  let resolve!: (result: T) => void;
  const promise = new Promise<T>(done => resolve = done);
  return {promise, resolve};
}
function mount(path = '/admin/kyc-verifications') {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}, mutations: {retry: false}}});
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}><Component /></MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Admin KYC queue integrity', () => {
  it('ignores a delayed preceding search and includes an abort signal', async () => {
    const first = deferred<any>();
    api.get.mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(response([row(2, 'Filtered creator')]));
    mount();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByRole('textbox', {name: 'Search verification requests'}), {target: {value: 'Filtered'}});
    fireEvent.click(screen.getByRole('button', {name: 'Search'}));
    expect(await screen.findByText('Filtered creator')).toBeTruthy();
    expect(api.get.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => first.resolve(response([row(1, 'Stale creator')])));
    expect(screen.queryByText('Stale creator')).toBeNull();
  });

  it('requests a new page once and resets pagination when status changes', async () => {
    api.get.mockImplementation((url: string) => {
      const params = new URLSearchParams(url.split('?')[1]);
      if (params.get('status') === 'approved') return Promise.resolve(response([row(3, 'Approved creator', 'approved')]));
      if (params.get('page') === '2') return Promise.resolve(response([row(2, 'Page two')], 2, 2, 16));
      return Promise.resolve(response([row(1, 'Page one')], 1, 2, 16));
    });
    mount();
    expect(await screen.findByText('Page one')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Next'}));
    expect(await screen.findByText('Page two')).toBeTruthy();
    expect(api.get.mock.calls.filter(([url]) => url.includes('page=2'))).toHaveLength(1);
    fireEvent.change(screen.getAllByRole('combobox')[1], {target: {value: 'approved'}});
    expect(await screen.findByText('Approved creator')).toBeTruthy();
    expect(api.get.mock.calls.at(-1)?.[0]).toContain('status=approved');
    expect(api.get.mock.calls.at(-1)?.[0]).not.toContain('page=2');
    expect(screen.queryByRole('button', {name: 'Delete'})).toBeNull();
  });

  it('leaves actionable errors instead of false empty states and retries', async () => {
    api.get.mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(response([row(1, 'Recovered creator')]));
    mount();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('No verification requests found.')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
    expect(await screen.findByText('Recovered creator')).toBeTruthy();
  });

  it('shows a deletion conflict inside its dialog and retains the row', async () => {
    api.get.mockResolvedValue(response([row(1, 'Pending creator')]));
    api.delete.mockRejectedValue(new Error('conflict'));
    mount();
    expect(await screen.findByText('Pending creator')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Delete'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.querySelector('button:last-child')!);
    expect((await screen.findByRole('alert')).textContent).toBe('Request conflict');
    expect(screen.getByText('Pending creator')).toBeTruthy();
    expect(api.delete).toHaveBeenCalledWith('/api/v1/admin/kyc-verifications/1');
  });
  it('refreshes a successful decision and leaves approved evidence without a delete action', async () => {
    api.get.mockResolvedValueOnce(response([row(1, 'Pending creator')]))
      .mockResolvedValueOnce(response([row(1, 'Pending creator', 'approved')]));
    api.post.mockResolvedValue({});
    mount();
    expect(await screen.findByText('Pending creator')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: '1'}));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Approve'}));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/v1/admin/kyc-verifications/1/approve', undefined));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('button', {name: 'Delete'})).toBeNull());
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('clears the rejection reason when switching to another request', async () => {
    api.get.mockResolvedValue(response([row(1, 'First creator'), row(2, 'Second creator')]));
    api.post.mockRejectedValue(new Error('conflict'));
    mount();
    expect(await screen.findByText('First creator')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: '1'}));
    fireEvent.change(within(screen.getByRole('dialog')).getByRole('textbox'), {target: {value: 'First reason'}});
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Close'}));
    fireEvent.click(screen.getByRole('button', {name: '2'}));
    expect((within(screen.getByRole('dialog')).getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Reject'}));
    expect((await screen.findByRole('alert')).textContent).toBe('Request conflict');
    expect(api.post).toHaveBeenCalledWith('/api/v1/admin/kyc-verifications/2/reject', {reason: 'Documents did not pass verification.'});
  });
});
