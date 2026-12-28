/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {CreatorFollowAction} from './creator-follow-action';
import {clearCreatorFollowIntent, readCreatorFollowIntent} from '@common/auth/creator-follow-intent';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}));
const authState = vi.hoisted(() => ({
  isLoggedIn: false,
  user: null as {id: number} | null,
}));
const navigate = vi.hoisted(() => vi.fn());
const following = vi.hoisted(() => ({value: false}));

vi.mock('@common/http/query-client', () => ({apiClient: api, queryClient: new QueryClient()}));
vi.mock('@common/auth/use-auth', () => ({auth: authState}));
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {...actual, useNavigate: () => navigate};
});
vi.mock('@ui/i18n/message', () => ({
  message: (value: string, options?: {values?: Record<string, string>}) =>
    Object.entries(options?.values ?? {}).reduce(
      (result, [key, replacement]) => result.replace(`:${key}`, replacement),
      value,
    ),
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => <>{message}</>,
}));
vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({trans: (value: string) => value}),
}));
vi.mock('@common/http/errors/show-http-error-toast', () => ({
  showHttpErrorToast: vi.fn(),
}));

function renderAction() {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CreatorFollowAction
          storeId={42}
          creatorName="Nathanael"
          followersCount={3}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  authState.isLoggedIn = false;
  authState.user = null;
  navigate.mockReset();
  api.get.mockResolvedValue({
    get data() {
      return {
        store_id: 42,
        following: following.value,
        followers_count: following.value ? 4 : 3,
      };
    },
  });
  api.post.mockResolvedValue({
    get data() {
      following.value = true;
      return {store_id: 42, following: true, followers_count: 4};
    },
  });
  api.delete.mockResolvedValue({
    get data() {
      following.value = false;
      return {store_id: 42, following: false, followers_count: 3};
    },
  });
  following.value = false;
  clearCreatorFollowIntent();
});

afterEach(() => {
  clearCreatorFollowIntent();
  vi.clearAllMocks();
});

describe('CreatorFollowAction', () => {
  test('keeps follower counts out of the follow button', () => {
    renderAction();

    const button = screen.getByRole('button', {name: 'Follow Nathanael'});

    expect(button.textContent).toContain('Follow');
    expect(button.textContent).not.toContain('3');
  });

  test('stores a same-origin intent and sends guests to login', () => {
    window.history.replaceState({}, '', '/nathanael?section=about#follow');
    renderAction();

    fireEvent.click(screen.getByRole('button', {name: 'Follow Nathanael'}));

    expect(navigate).toHaveBeenCalledWith('/login');
    expect(readCreatorFollowIntent()).toMatchObject({
      storeId: 42,
      returnPath: '/nathanael?section=about#follow',
    });
    expect(api.post).not.toHaveBeenCalled();
  });

  test('follows and then exposes the unfollow state for authenticated users', async () => {
    authState.isLoggedIn = true;
    renderAction();

    fireEvent.click(screen.getByRole('button', {name: 'Follow Nathanael'}));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('creators/42/follow'));
    expect(await screen.findByRole('button', {name: 'Unfollow Nathanael'})).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {name: 'Unfollow Nathanael'}));
    await waitFor(() =>
      expect(api.delete).toHaveBeenCalledWith('creators/42/follow'),
    );
    expect(await screen.findByRole('button', {name: 'Follow Nathanael'})).toBeTruthy();
  });
});


