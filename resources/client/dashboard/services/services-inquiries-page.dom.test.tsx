/**
 * @vitest-environment jsdom
 */
import {apiClient} from '@common/http/query-client';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {Component} from './services-inquiries-page';

vi.mock('@common/http/query-client', () => ({
  apiClient: {
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    branding: {site_name: 'Linket'},
    dates: {format: 'medium', default_timezone: 'UTC'},
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

function mount(search = '') {
  const router = createMemoryRouter(
    [{path: '/dashboard/services/inquiries', element: <Component />}],
    {initialEntries: ['/dashboard/services/inquiries' + search]},
  );
  return render(
    <DashboardLayoutContextProvider name="test">
      {() => <RouterProvider router={router} />}
    </DashboardLayoutContextProvider>,
  );
}

describe('ServicesInquiriesPage DOM', () => {
  test('opens an authorized inquiry from a notification link', async () => {
    vi.mocked(apiClient.get).mockImplementation(url =>
      Promise.resolve({
        data: {
          data: url === '/api/v1/services/inquiries/11'
            ? {id: 11, name: 'Buyer', email: 'buyer@example.test', message: 'Inquiry from a notification', status: 'new', created_at: '2026-11-27T10:44:20Z'}
            : [],
        },
      }),
    );
    mount('?inquiry=11');

    expect(await screen.findByRole('dialog', {name: 'Client inquiry'})).toBeTruthy();
    expect(await screen.findByText('Inquiry from a notification')).toBeTruthy();
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/services/inquiries/11');
  });

  test('renders compact horizontal toolbar, table rows, and detail dialog via icon button', async () => {
    vi.mocked(apiClient.get).mockImplementation(url => {
      if (url.startsWith('/api/v1/services?')) {
        return Promise.resolve({
          data: {data: [{id: 2, title: 'Custom Brand Storefront'}]},
        });
      }
      if (url === '/api/v1/services/inquiries/11') {
        return Promise.resolve({
          data: {
            data: {
              id: 11,
              name: 'Nathanael Yitbarek',
              email: 'natenaelny@gmail.com',
              message: 'I need a full brand storefront and custom logo design.',
              status: 'new',
              read_at: '2026-11-27T10:44:20Z',
              created_at: '2026-11-27T10:44:20Z',
              service: {id: 2, title: 'Custom Brand Storefront', slug: 'brand'},
              package: {id: 1, name: 'Basic'},
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          data: [
            {
              id: 11,
              name: 'Nathanael Yitbarek',
              email: 'natenaelny@gmail.com',
              message: 'I need a full brand storefront and custom logo design.',
              status: 'new',
              read_at: null,
              created_at: '2026-11-27T10:44:20Z',
              service: {id: 2, title: 'Custom Brand Storefront', slug: 'brand'},
              package: {id: 1, name: 'Basic'},
            },
          ],
          meta: {current_page: 1, last_page: 1, total: 1},
        },
      });
    });

    mount();

    expect(await screen.findByText('Nathanael Yitbarek')).toBeTruthy();
    expect(screen.getByText('1 inquiries')).toBeTruthy();
    expect(screen.getByRole('group', {name: 'Filter by status'})).toBeTruthy();
    expect(screen.getByRole('img', {name: 'Unread inquiry'})).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {name: 'View inquiry details'}));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Custom Brand Storefront');
    expect(dialog.textContent).toContain('Basic package');
    expect(dialog.textContent).toContain('Client');
    expect(dialog.textContent).toContain('Message');
    expect(
      dialog.querySelector('a[href="mailto:natenaelny@gmail.com"]')?.textContent,
    ).toContain('natenaelny@gmail.com');
    expect(
      screen.getByRole('button', {name: 'Reply by email'}).getAttribute('href'),
    ).toBe('mailto:natenaelny@gmail.com');
    expect(dialog.textContent).toContain(
      'I need a full brand storefront and custom logo design.',
    );

    fireEvent.click(screen.getByRole('button', {name: 'Close'}));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  test('renders filtered status ToggleGroup interaction cleanly', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        data: [],
        meta: {current_page: 1, last_page: 1, total: 0},
      },
    });

    mount();

    expect(await screen.findByText('No inquiries yet')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {name: 'Won'}));
    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/v1/services/inquiries?per_page=30&page=1&status=won',
      );
    });
    expect(await screen.findByText('No matching inquiries')).toBeTruthy();
  });
});
