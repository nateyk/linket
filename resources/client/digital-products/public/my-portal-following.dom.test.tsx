/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {MyPortalFollowing} from './my-portal-following';

const get = vi.hoisted(() => vi.fn());
vi.mock('@common/http/query-client', () => ({apiClient: {get}}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message, values}: {message: string; values?: Record<string, unknown>}) =>
    <>{message.replace(/:(\w+)/g, (_, key) => String(values?.[key] ?? `:${key}`))}</>,
}));

const creator = {
  id: 8,
  back_half: 'nathanael',
  name: 'Nathanael Store',
  profile_config: {display_name: 'Nathanael', avatar_url: null},
  followers_count: 12,
  followed_at: '2026-12-28T12:00:00Z',
  user: {id: 7, name: 'Nathanael', image: null},
};

beforeEach(() => {
  get.mockImplementation(async (url: string) => ({
    data: {
      pagination: {
        data: /[?&]page=2(?:&|$)/.test(url) ? [] : [creator],
        current_page: /[?&]page=2(?:&|$)/.test(url) ? 2 : 1,
        last_page: 2,
        total: 1,
      },
    },
  }));
});

afterEach(() => vi.clearAllMocks());

test('renders followed storefronts and paginates through the server response', async () => {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MyPortalFollowing mode="auth" />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(
    (await screen.findByRole('link', {name: 'Nathanael'})).getAttribute('href'),
  ).toBe('/nathanael');
  expect(screen.getByText('12 followers')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', {name: /Next/}));
  await waitFor(() => expect(get).toHaveBeenCalledWith('me/following?page=2&per_page=20'));
  expect(await screen.findByText('You are not following anyone yet')).toBeTruthy();
});

test('gives guests a focused sign-in state', () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MyPortalFollowing mode="guest" />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(screen.getByText('Sign in to see your following')).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Login'}).getAttribute('href')).toBe('/login');
  expect(get).not.toHaveBeenCalled();
});

