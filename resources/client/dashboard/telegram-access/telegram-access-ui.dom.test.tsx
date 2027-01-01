/** @vitest-environment jsdom */
import {render, screen, fireEvent, waitFor, cleanup} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import {ProductTypePicker} from '../digital-products/product-type-picker';
import {productTypeCreateUrl} from '../digital-products/product-create-flow';
import {TelegramIdentityPanel} from './telegram-identity-panel';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@common/http/query-client', async () => {
  const {QueryClient} = await import('@tanstack/react-query');
  return {apiClient: api, queryClient: new QueryClient()};
});
beforeEach(() => {
  useBootstrapDataStore.setState({data: null} as never);
  useBootstrapDataStore.getState().mergeData({i18n: {active: 'en', locales: []}} as never);
  vi.clearAllMocks();
});
afterEach(cleanup);

test('native picker does not show disabled feature and selects a dedicated route when enabled', () => {
  const onChange = vi.fn();
  const view = render(<ProductTypePicker allowTelegramAccess value={null} onValueChange={onChange}/>);
  expect(screen.getAllByRole('radio')).toHaveLength(4);
  useBootstrapDataStore.getState().mergeData({telegram_access_enabled: true} as never);
  view.rerender(<ProductTypePicker allowTelegramAccess value={null} onValueChange={onChange}/>);
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  fireEvent.click(screen.getByRole('radio', {name: /telegram access/i}));
  expect(onChange).toHaveBeenCalledWith('telegram_access');
  expect(productTypeCreateUrl('telegram_access')).toBe('/dashboard/items/new/telegram_access');
});

test('identity flow waits for explicit confirmation and opens only the exact deep link', async () => {
  api.get.mockResolvedValue({data: {connected: false}});
  const link = 'https://t.me/SyntheticAccessBot?start=ta_' + 'a'.repeat(48);
  api.post.mockImplementation(async (url: string) => url.endsWith('/start')
    ? {data: {challenge_id: 'synthetic-challenge', connect_url: link, expires_at: '2027-01-01T20:00:00Z'}}
    : {data: {connected: true}});
  const connected = vi.fn();
  render(<TelegramIdentityPanel onConnected={connected}/>);
  fireEvent.click(await screen.findByRole('button', {name: 'Connect Telegram'}));
  const anchor = await screen.findByRole('link', {name: /open telegram/i});
  expect(anchor.getAttribute('href')).toBe(link);
  expect(connected).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('6-digit confirmation code'), {target: {value: '123456'}});
  fireEvent.click(screen.getByRole('button', {name: 'Confirm account'}));
  await waitFor(() => expect(connected).toHaveBeenCalledTimes(1));
  expect(api.post).toHaveBeenLastCalledWith('/api/v1/telegram-access/identity/confirm', {challenge_id: 'synthetic-challenge', code: '123456'});
  expect(screen.queryByRole('link', {name: /open telegram/i})).toBeNull();
});
