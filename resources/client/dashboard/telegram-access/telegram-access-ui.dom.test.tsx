/** @vitest-environment jsdom */
import {render, screen, fireEvent, waitFor, cleanup} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import {ProductTypePicker} from '../digital-products/product-type-picker';
import {productTypeCreateUrl} from '../digital-products/product-create-flow';
import {TelegramIdentityPanel} from './telegram-identity-panel';
import {TelegramChatSetup} from './telegram-chat-setup';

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

test('identity lookup recovers from failure without claiming a connection', async () => {
  api.get.mockRejectedValueOnce(new Error('temporary')).mockResolvedValueOnce({data: {connected: false}});
  const connected = vi.fn();
  render(<TelegramIdentityPanel onConnected={connected}/>);
  expect((await screen.findByRole('alert')).textContent).toContain('Could not load Telegram connection.');
  fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
  await screen.findByRole('button', {name: 'Connect Telegram'});
  expect(connected).not.toHaveBeenCalled();
});

test('identity rejects untrusted link and malformed confirmation without unlocking', async () => {
  api.get.mockResolvedValue({data: {connected: false}});
  const link = 'https://t.me/SyntheticAccessBot?start=ta_' + 'a'.repeat(48);
  api.post.mockResolvedValueOnce({data: {connect_url: link + '&other=1'}})
    .mockResolvedValueOnce({data: {challenge_id: 'test-challenge', connect_url: link, expires_at: '2027-01-01T20:00:00Z'}})
    .mockResolvedValueOnce({data: {connected: false}});
  const connected = vi.fn();
  render(<TelegramIdentityPanel onConnected={connected}/>);
  fireEvent.click(await screen.findByRole('button', {name: 'Connect Telegram'}));
  await screen.findByRole('alert');
  expect(screen.queryByRole('link')).toBeNull();
  fireEvent.click(screen.getByRole('button', {name: 'Connect Telegram'}));
  await screen.findByRole('link');
  fireEvent.change(screen.getByLabelText('6-digit confirmation code'), {target: {value: '123456'}});
  fireEvent.click(screen.getByRole('button', {name: 'Confirm account'}));
  await screen.findByRole('alert');
  expect(connected).not.toHaveBeenCalled();
  expect(screen.getByRole('link')).toBeTruthy();
});

test('creator chat registration recovers its list, rejects invalid numeric input, and selects verified chat', async () => {
  const connectedChat = {id: 19, chat_type: 'supergroup', verified_at: '2027-01-01T20:00:00Z', disconnected_at: null};
  api.get.mockResolvedValueOnce({data: {connected: true}})
    .mockRejectedValueOnce(new Error('temporary'))
    .mockResolvedValueOnce({data: {chats: []}})
    .mockResolvedValueOnce({data: {chats: [connectedChat]}});
  api.post.mockResolvedValue({data: {id: 19}});
  const selected = vi.fn();
  render(<TelegramChatSetup selected={null} onSelect={selected} locked={false}/>);
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
  const combo = await screen.findByRole('combobox', {name: 'Private group or channel'});
  await waitFor(() => expect(combo.hasAttribute('disabled')).toBe(false));
  const field = screen.getByLabelText('Telegram chat ID');
  const verify = screen.getByRole('button', {name: 'Verify and connect chat'});
  fireEvent.change(field, {target: {value: '1234'}});
  expect(verify.hasAttribute('disabled')).toBe(true);
  fireEvent.change(field, {target: {value: '-1009876543210'}});
  fireEvent.click(verify);
  await waitFor(() => expect(selected).toHaveBeenCalledWith(19));
  expect(api.post).toHaveBeenCalledWith('/api/v1/telegram-access/chats/connect', {telegram_chat_id: '-1009876543210'});
  await screen.findByRole('option', {name: 'Group #19'});
});

test('saved offer chat remains immutable, and disconnected choices are disabled', async () => {
  api.get.mockResolvedValueOnce({data: {connected: true}}).mockResolvedValueOnce({data: {chats: [
    {id: 19, chat_type: 'channel', verified_at: '2027-01-01T20:00:00Z', disconnected_at: null},
    {id: 20, chat_type: 'channel', verified_at: '2027-01-01T20:00:00Z', disconnected_at: '2027-01-01T21:00:00Z'}
  ]}});
  const selected = vi.fn();
  render(<TelegramChatSetup selected={19} onSelect={selected} locked/>);
  const unavailable = await screen.findByRole('option', {name: 'Channel #20 (disconnected)'});
  expect(unavailable.hasAttribute('disabled')).toBe(true);
  expect(screen.getByRole('combobox').hasAttribute('disabled')).toBe(true);
  expect(selected).not.toHaveBeenCalled();
});
