/** @vitest-environment jsdom */
import {renderHook} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';
import {clearPurchaseReturn, rememberPurchaseReturn} from '@app/digital-products/public/account-purchases-paths';
import {useHandleLoginSuccess} from './use-login';

const mocks = vi.hoisted(() => ({navigate: vi.fn(), completeFollow: vi.fn(), setBootstrapData: vi.fn()}));
vi.mock('@common/auth/auth-queries', () => ({loginOptions: vi.fn()}));
vi.mock('@common/ui/navigation/use-navigate', () => ({useNavigate: () => mocks.navigate}));
vi.mock('../use-auth', () => ({useAuth: () => ({getRedirectUri: () => '/dashboard'})}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: () => ({settings: {base_url: 'https://link.et'}}),
  setBootstrapData: mocks.setBootstrapData,
}));
vi.mock('../creator-follow-intent', () => ({
  readCreatorFollowIntent: () => null,
  completeCreatorFollowIntent: mocks.completeFollow,
}));

afterEach(() => {
  clearPurchaseReturn();
  window.history.replaceState({}, '', '/');
  vi.clearAllMocks();
});

test('preserves purchase destination when account navigation clears storage during login bootstrap', async () => {
  rememberPurchaseReturn('/account/purchases?section=orders');
  mocks.setBootstrapData.mockImplementation(() => clearPurchaseReturn());
  mocks.completeFollow.mockResolvedValue(undefined);
  const {result} = renderHook(() => useHandleLoginSuccess());
  await result.current({bootstrapData: '{}', url: {intended: '/dashboard'}} as never);
  expect(mocks.navigate).toHaveBeenCalledWith('/account/purchases?section=orders', {replace: true});
});

test('retrieves safe return from login query even without stored intent', async () => {
  window.history.replaceState({}, '', '/login?return_to=%2Faccount%2Fpurchases%3Fsection%3Dorders');
  mocks.completeFollow.mockResolvedValue(undefined);
  const {result} = renderHook(() => useHandleLoginSuccess());
  await result.current({bootstrapData: '{}', url: {intended: '/dashboard'}} as never);
  expect(mocks.navigate).toHaveBeenCalledWith('/account/purchases?section=orders', {replace: true});
});
