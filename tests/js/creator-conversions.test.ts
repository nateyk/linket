// @vitest-environment jsdom
import {beforeEach, expect, test, vi} from 'vitest';
import {trackCreatorEventOnce, trackRegistrationStage} from '@common/analytics/creator-conversions';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.linketCreatorAnalytics = {consent: () => true, track: vi.fn(() => true), pageView: vi.fn()};
});

test('registration and storefront events are emitted once', () => {
  trackRegistrationStage('started');
  trackRegistrationStage('started');
  trackRegistrationStage('completed');
  trackRegistrationStage('completed');
  trackCreatorEventOnce('storefront_created', '42');
  trackCreatorEventOnce('storefront_created', '42');
  expect(window.linketCreatorAnalytics?.track).toHaveBeenCalledTimes(4);
  expect(window.linketCreatorAnalytics?.track).toHaveBeenCalledWith('storefront_created');
});

test('denied consent never stores or emits conversion markers', () => {
  window.linketCreatorAnalytics = {consent: () => false, track: vi.fn(() => false), pageView: vi.fn()};
  trackRegistrationStage('started');
  trackCreatorEventOnce('storefront_created', '42');
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
});
