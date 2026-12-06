/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import type {ReactNode} from 'react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {PublicDigitalProductPage, type DigitalProductPageData} from './digital-product-public-pages';

const {post} = vi.hoisted(() => ({post: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: {post}}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: {}, biolink: {}}),
}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => false}));
vi.mock('@app/short-links/renderers/biolink-renderer/biolink-background', () => ({
  Background: () => null,
}));
vi.mock('@app/digital-products/public/product-page/product-gallery', () => ({
  ProductGallery: () => null,
}));
vi.mock('@app/digital-products/public/product-page/product-sample-pdf', () => ({
  ProductSamplePdf: () => null,
}));
vi.mock('@app/digital-products/public/product-page/product-sample-player', () => ({
  ProductSamplePlayer: ({children}: {children: ReactNode}) => children,
  ProductSampleStage: () => null,
  ProductSampleTracklist: () => null,
}));
vi.mock('@app/digital-products/public/product-page/product-overview', () => ({
  ProductOverview: () => null,
}));
vi.mock('@app/digital-products/public/product-page/product-summary', () => ({
  ProductSummary: () => null,
}));
vi.mock('@app/digital-products/public/product-page/product-tabs', () => ({
  ProductTabs: () => null,
}));
vi.mock('./product-reviews-block', () => ({ProductReviewsBlock: () => null}));

beforeEach(() => {
  post.mockReset();
  useBootstrapDataStore.setState({data: null} as never);
  useBootstrapDataStore.getState().mergeData({
    i18n: {
      active: 'en',
      direction: 'ltr',
      locales: [{name: 'English', language: 'en', direction: 'ltr', lines: {}}],
    },
  } as never);
});

afterEach(cleanup);

async function openCheckout(mode: 'free' | 'chapa' | 'unavailable' = 'chapa') {
  const data: DigitalProductPageData = {
    biolink: {id: 1, name: 'Test store'},
    product: {
      id: 7,
      title: 'Test product',
      price_cents: mode === 'free' ? 0 : 10000,
      currency: 'ETB',
      can_buy: true,
      payment_mode: mode,
    },
    reviews_enabled: false,
  };
  render(<MemoryRouter><PublicDigitalProductPage data={data} /></MemoryRouter>);
  fireEvent.click(screen.getAllByRole('button', {
    name: mode === 'free' ? 'Get for free' : 'Buy now',
  })[0]);
  const dialog = await screen.findByRole('dialog');
  const name = dialog.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
  const email = dialog.querySelector<HTMLInputElement>('input[autocomplete="email"]')!;
  const phone = within(dialog).getByPlaceholderText('+251 9XX XXX XXX');
  await waitFor(() => expect(document.activeElement).toBe(name));
  fireEvent.change(name, {target: {value: 'Test Buyer'}});
  fireEvent.change(email, {target: {value: 'buyer@example.com'}});
  const form = dialog.querySelector('form')!;
  return {dialog, form, phone, name, email};
}

describe('public product checkout interactions', () => {
  it('rejects invalid phones, focuses the field and submits a normalized number on retry', async () => {
    const {dialog, form, phone} = await openCheckout();
    fireEvent.change(phone, {target: {value: '123'}});
    fireEvent.submit(form);
    expect(post).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Enter a valid phone number, including its country code.')).toBeTruthy();
    expect(phone.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(phone));

    post.mockRejectedValueOnce(new Error('Network unavailable'));
    fireEvent.change(phone, {target: {value: '0911 234 567'}});
    fireEvent.submit(form);
    expect(post).toHaveBeenCalledWith('/api/v1/digital-products/7/checkout', {
      buyer_name: 'Test Buyer',
      buyer_email: 'buyer@example.com',
      buyer_phone: '+251911234567',
    });
    expect(await within(dialog).findByText('Could not start checkout. Please try again.')).toBeTruthy();
    expect(within(dialog).queryByText('Enter a valid phone number, including its country code.')).toBeNull();
    expect((within(dialog).getByRole('button', {name: 'Pay now'}) as HTMLButtonElement).disabled).toBe(false);
  });

  it('blocks synchronous duplicate submissions and unlocks after an unsafe redirect response', async () => {
    const {dialog, form, phone} = await openCheckout();
    let resolve!: (value: {data: {checkout_url: string}}) => void;
    post.mockReturnValueOnce(new Promise(res => {resolve = res;}));
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1].buyer_phone).toBeUndefined();
    expect((phone as HTMLInputElement).disabled).toBe(true);
    expect((within(dialog).getByRole('button', {name: /Starting checkout\.\.\.$/}) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      resolve({data: {checkout_url: 'http://example.com/insecure'}});
    });
    expect(await within(dialog).findByText('Could not start checkout. Please try again.')).toBeTruthy();
    expect((phone as HTMLInputElement).disabled).toBe(false);

    post.mockResolvedValueOnce({data: {checkout_url: 'not a valid URL'}});
    fireEvent.submit(form);
    await within(dialog).findByText('Could not start checkout. Please try again.');
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('fulfills free orders without a provider redirect and shows portal recovery', async () => {
    const {form} = await openCheckout('free');
    post.mockResolvedValueOnce({data: {order_id: 'free-order-7'}});
    fireEvent.submit(form);
    expect(await screen.findByText('Your free order is ready')).toBeTruthy();
    expect(screen.getByRole('link', {name: 'Open My Portal'}).getAttribute('href')).toBe('/myportal');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('disables payment when checkout is unavailable', async () => {
    const {dialog, form} = await openCheckout('unavailable');
    expect(within(dialog).getByText('Checkout is temporarily unavailable.')).toBeTruthy();
    expect((within(dialog).getByRole('button', {name: 'Checkout unavailable'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(form);
    expect(post).not.toHaveBeenCalled();
  });
});
