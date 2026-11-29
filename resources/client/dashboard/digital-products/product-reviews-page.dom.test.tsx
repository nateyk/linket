/**
 * @vitest-environment jsdom
 */
import {apiClient} from '@common/http/query-client';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {Component} from './product-reviews-page';

vi.mock('@common/http/query-client', () => ({
  apiClient: {get: vi.fn()},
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

function mount() {
  const router = createMemoryRouter(
    [{path: '/dashboard/items/:productId/reviews', element: <Component />}],
    {initialEntries: ['/dashboard/items/96/reviews']},
  );
  return render(
    <DashboardLayoutContextProvider name="test">
      {() => <RouterProvider router={router} />}
    </DashboardLayoutContextProvider>,
  );
}

describe('Creator ProductReviewsPage', () => {
  test('renders compact truncated rows and opens full review details via icon button', async () => {
    const longReviewBody =
      'The transitions, color grading LUTs, and node presets dropped straight into Resolve 21 without any missing fonts or broken macros. Cut our client turnaround in half.';

    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 1,
            stars: 5,
            title: 'Huge time-saver for DaVinci Resolve workflows',
            review: longReviewBody,
            buyer_name: 'Selam A.',
            created_at: '2026-11-20T12:00:00Z',
            hidden_at: null,
            hidden_reason: null,
          },
          {
            id: 2,
            stars: 4,
            title: 'Needs clearer macOS notes',
            review: 'Good pack overall, waiting for an updated PDF guide.',
            buyer_name: null,
            created_at: '2026-11-18T12:00:00Z',
            hidden_at: '2026-11-19T12:00:00Z',
            hidden_reason: 'Flagged for moderation check',
          },
        ],
        links: {first: null, last: null, prev: null, next: null},
        meta: {total: 2, current_page: 1, last_page: 1, per_page: 15, from: 1, to: 2},
      },
    });

    mount();

    expect(
      await screen.findByText('Huge time-saver for DaVinci Resolve workflows'),
    ).toBeTruthy();
    expect(screen.getByText('2 reviews')).toBeTruthy();
    expect(screen.getByText('Visible')).toBeTruthy();
    expect(screen.getByText('Hidden')).toBeTruthy();
    expect(screen.getByText('Verified buyer')).toBeTruthy();
    expect(screen.getByRole('img', {name: '5 / 5'})).toBeTruthy();

    const viewButtons = screen.getAllByRole('button', {
      name: 'View review details',
    });
    expect(viewButtons).toHaveLength(2);

    fireEvent.click(viewButtons[0]);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Review details');
    expect(dialog.textContent).toContain(longReviewBody);
    expect(dialog.textContent).toContain('Selam A.');

    fireEvent.click(screen.getAllByRole('button', {name: 'Close'})[0]);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(viewButtons[1]);
    const hiddenDialog = await screen.findByRole('dialog');
    expect(hiddenDialog.textContent).toContain('Hidden from storefront');
    expect(hiddenDialog.textContent).toContain('Flagged for moderation check');
  });

  test('renders Empty component when product has no reviews', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        data: [],
        links: {first: null, last: null, prev: null, next: null},
        meta: {total: 0, current_page: 1, last_page: 1, per_page: 15, from: null, to: null},
      },
    });

    mount();

    expect(await screen.findByText('No reviews yet')).toBeTruthy();
  });

  test('renders destructive Alert on error and retries cleanly', async () => {
    vi.mocked(apiClient.get)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 5,
              stars: 5,
              title: 'Instant delivery',
              review: 'Worked right away.',
              buyer_name: 'Dawit',
              created_at: '2026-11-22T12:00:00Z',
              hidden_at: null,
              hidden_reason: null,
            },
          ],
          links: {first: null, last: null, prev: null, next: null},
          meta: {total: 1, current_page: 1, last_page: 1, per_page: 15, from: 1, to: 1},
        },
      });

    mount();

    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}));

    await waitFor(() => {
      expect(screen.getByText('Instant delivery')).toBeTruthy();
    });
  });
});
