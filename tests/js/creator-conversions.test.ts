// @vitest-environment jsdom
import {beforeEach, expect, test, vi} from 'vitest';
import {
  rememberProductSubmission, reconcileProductConversions, trackCreatorEventOnce,
  trackRegistrationStage,
} from '@common/analytics/creator-conversions';
import {apiClient} from '@common/http/query-client';

vi.mock('@common/http/query-client', () => ({apiClient: {post: vi.fn()}}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  window.linketCreatorAnalytics = {consent: () => true, track: vi.fn(() => true), pageView: vi.fn()};
});

test('registration and storefront events are emitted once', () => {
  trackRegistrationStage('started');
  trackRegistrationStage('started');
  trackRegistrationStage('completed');
  trackCreatorEventOnce('storefront_created', '42');
  trackCreatorEventOnce('storefront_created', '42');
  expect(window.linketCreatorAnalytics?.track).toHaveBeenCalledTimes(3);
});

test('pending products wait for the owned first published result and are deduplicated', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce({data: {statuses: {'12': 'pending'}}});
  rememberProductSubmission(12);
  await vi.waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
  await Promise.resolve();
  vi.mocked(apiClient.post).mockResolvedValueOnce({data: {statuses: {'12': 'first'}}});
  await reconcileProductConversions();
  expect(window.linketCreatorAnalytics?.track).toHaveBeenCalledWith('first_product_published');
  expect(localStorage.getItem('linket-pending-product-conversions')).toBe('[]');
  trackCreatorEventOnce('first_product_published', '12');
  expect(window.linketCreatorAnalytics?.track).toHaveBeenCalledTimes(1);
});

test('no consent means no stored submission or network request', async () => {
  window.linketCreatorAnalytics = {consent: () => false, track: vi.fn(() => false), pageView: vi.fn()};
  rememberProductSubmission(12);
  await reconcileProductConversions();
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
});
