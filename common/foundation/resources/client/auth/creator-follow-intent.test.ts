/** @vitest-environment jsdom */
import {afterEach, expect, test, vi} from 'vitest';
import {
  clearCreatorFollowIntent,
  completeCreatorFollowIntent,
  saveCreatorFollowIntent,
} from './creator-follow-intent';

const post = vi.hoisted(() => vi.fn());

vi.mock('@common/http/query-client', () => ({
  apiClient: {post},
}));

afterEach(() => {
  clearCreatorFollowIntent();
  post.mockReset();
});

test('coalesces concurrent follow-intent completion into one request', async () => {
  let resolveRequest: (() => void) | undefined;
  post.mockImplementation(
    () =>
      new Promise(resolve => {
        resolveRequest = () => resolve({});
      }),
  );
  saveCreatorFollowIntent({storeId: 42, returnPath: '/creator'});

  const first = completeCreatorFollowIntent();
  const second = completeCreatorFollowIntent();
  expect(post).toHaveBeenCalledTimes(1);

  resolveRequest?.();
  await Promise.all([first, second]);

  expect(post).toHaveBeenCalledWith('creators/42/follow');
});
