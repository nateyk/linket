/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
import {PortalOrdersTable, type PortalOrdersTableOrder} from './portal-orders-table';
import {TelegramPurchaseAccessDialog} from './telegram-purchase-access-dialog';
import {ProductPricingCard} from './product-page/product-pricing-card';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@common/http/query-client', async () => {
  const {QueryClient} = await import('@tanstack/react-query');
  return {apiClient: api, queryClient: new QueryClient()};
});
vi.mock('@ui/i18n/formatted-date', () => ({FormattedDate: ({date}: {date: string}) => <>{date}</>}));
if (typeof Element.prototype.getAnimations !== 'function') Element.prototype.getAnimations = () => [];
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const order: PortalOrdersTableOrder = {id: 'synthetic-uuid', product_title: 'Creative community', product_type: 'telegram_access',
  currency: 'ETB', gross_amount_cents: 30000, status: 'completed', paid_at: '2027-01-01T10:00:00Z', review: null};

test('only the authenticated purchase surface exposes the paid access action', () => {
  const view = render(<MemoryRouter><PortalOrdersTable orders={[order]} onResend={vi.fn()}/></MemoryRouter>);
  expect(screen.queryByRole('button', {name: 'Manage Telegram access'})).toBeNull();
  view.rerender(<MemoryRouter><PortalOrdersTable allowTelegramAccess orders={[order, {...order, id: 'refunded', status: 'refunded'}]} onResend={vi.fn()}/></MemoryRouter>);
  expect(screen.getAllByRole('button', {name: 'Manage Telegram access'})).toHaveLength(1);
});

test('purchase dialog gets a private invitation only after explicit buyer action', async () => {
  api.get.mockResolvedValue({data: {active: true, status: 'join_available', duration_days: 30, starts_at: null, expires_at: null}});
  api.post.mockResolvedValue({data: {status: 'join_pending', join_url: 'https://t.me/+syntheticAccessInvite'}});
  render(<TelegramPurchaseAccessDialog orderId={order.id} title={order.product_title!} onClose={() => {}} />);
  await screen.findByText('Active purchase');
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name: 'Get private invitation'}));
  await waitFor(() => expect(screen.getByRole('link', {name: 'Open private invitation'}).getAttribute('href')).toBe('https://t.me/+syntheticAccessInvite'));
  expect(api.post).toHaveBeenCalledWith('/api/v1/telegram-access/purchases/synthetic-uuid/join');
});

test('private storefront pricing previews membership terms and never offers downloads', () => {
  const onBuy = vi.fn();
  render(<ProductPricingCard product={{id: 0, title: 'Private membership', price_cents: 30000, currency: 'ETB', type: 'telegram_access', payment_mode: 'chapa', telegram_duration_days: 30, files_count: 0}}
    checkoutCancelled={false} checkoutFailed={false} submitting={false} previewOnly onBuy={onBuy} />);
  expect(screen.getByText('30 days of private Telegram access')).toBeTruthy();
  expect(screen.queryByText(/file included|download links/i)).toBeNull();
  expect(screen.getByRole('button', {name: 'Buy now'}).hasAttribute('disabled')).toBe(true);
});

test('expired purchase cannot request an invite, even when previously joined', async () => {
  api.get.mockResolvedValue({data: {active: false, status: 'joined', duration_days: 30, starts_at: null, expires_at: '2027-01-01T10:00:00Z'}});
  render(<TelegramPurchaseAccessDialog orderId={order.id} title={order.product_title!} onClose={() => {}} />);
  await screen.findByText('Access not active');
  expect(screen.queryByRole('button', {name: 'Get private invitation'})).toBeNull();
  expect(screen.queryByRole('button', {name: 'Check membership'})).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
});

test('malformed access response can be retried but unsafe invite is never rendered', async () => {
  api.get.mockResolvedValueOnce({data: {active: 'true', status: 'join_available', duration_days: 30}})
    .mockResolvedValueOnce({data: {active: true, status: 'join_available', duration_days: 30, starts_at: null, expires_at: null}});
  api.post.mockResolvedValue({data: {status: 'join_pending', join_url: 'https://example.test/not-a-private-invite'}});
  render(<TelegramPurchaseAccessDialog orderId={order.id} title={order.product_title!} onClose={() => {}} />);
  await screen.findByText('Unable to load access for this purchase.');
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
  await screen.findByText('Active purchase');
  fireEvent.click(screen.getByRole('button', {name: 'Get private invitation'}));
  await screen.findByRole('alert');
  expect(screen.queryByRole('link', {name: 'Open private invitation'})).toBeNull();
});

test('join response indicating existing membership never invents an invitation', async () => {
  api.get.mockResolvedValue({data: {active: true, status: 'join_available', duration_days: 30, starts_at: null, expires_at: null}});
  api.post.mockResolvedValue({data: {status: 'joined', join_url: null}});
  render(<TelegramPurchaseAccessDialog orderId={order.id} title={order.product_title!} onClose={() => {}} />);
  fireEvent.click(await screen.findByRole('button', {name: 'Get private invitation'}));
  await screen.findByRole('button', {name: 'Check membership'});
  expect(screen.queryByRole('link', {name: 'Open private invitation'})).toBeNull();
});
