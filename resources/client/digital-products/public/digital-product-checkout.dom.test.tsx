/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import type {ReactNode} from 'react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  PublicDigitalProductOrderSuccessPage,
  PublicDigitalProductPage,
  type DigitalProductOrder,
  type DigitalProductPageData,
} from './digital-product-public-pages';

const {get, post} = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: {get, post}}));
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
  get.mockReset();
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

async function openCheckout(
  mode: 'free' | 'chapa' | 'unavailable' = 'chapa',
  isCourse = false,
) {
  const data: DigitalProductPageData = {
    biolink: {id: 1, name: 'Test store'},
    product: {
      id: 7,
      title: 'Test product',
      price_cents: mode === 'free' ? 0 : 10000,
      currency: 'ETB',
      can_buy: true,
      payment_mode: mode,
      is_course: isCourse,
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

  it.each([
    [false, 'orders'],
    [true, 'courses'],
  ])('confirms a completed free claim and opens the %s product in My Portal', async (isCourse, section) => {
    const {form} = await openCheckout('free', isCourse);
    post.mockResolvedValueOnce({data: {order_id: 'free-order-7', status: 'paid'}});
    fireEvent.submit(form);

    const confirmation = await screen.findByRole('dialog', {name: 'Free product claimed'});
    expect(within(confirmation).getByText('free-order-7')).toBeTruthy();
    expect(within(confirmation).queryByText(/payment method|receipt sent/i)).toBeNull();
    expect(within(confirmation).getByRole('link', {name: 'Open Purchases'}).getAttribute('href'))
      .toBe(`/account/purchases?section=${section}`);

    fireEvent.click(within(confirmation).getByRole('button', {name: 'Close dialog'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', {name: 'View confirmation'}));
    await screen.findByRole('dialog', {name: 'Free product claimed'});
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('keeps the buyer form open when a free claim is still pending', async () => {
    const {dialog, form} = await openCheckout('free');
    post.mockResolvedValueOnce({data: {order_id: 'free-order-7', status: 'pending_payment'}});
    fireEvent.submit(form);
    expect(await within(dialog).findByText('Could not start checkout. Please try again.')).toBeTruthy();
    expect(screen.queryByRole('dialog', {name: 'Free product claimed'})).toBeNull();
  });

  it('disables payment when checkout is unavailable', async () => {
    const {dialog, form} = await openCheckout('unavailable');
    expect(within(dialog).getByText('Checkout is temporarily unavailable.')).toBeTruthy();
    expect((within(dialog).getByRole('button', {name: 'Checkout unavailable'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(form);
    expect(post).not.toHaveBeenCalled();
  });
});

const statusEndpoint = '/api/v1/public/biolinks/1/digital-products/7/orders/order-7?tx_ref=payment-ref';
const cancelEndpoint = '/api/v1/storefront/orders/order-7/cancel';

function orderSuccessPage(order: Partial<DigitalProductOrder> = {}, isCourse = false) {
  render(<MemoryRouter><PublicDigitalProductOrderSuccessPage data={{
    biolink: {id: 1, name: 'Test store'},
    product: {
      id: 7,
      title: 'Test product',
      price_cents: 10000,
      currency: 'ETB',
      payment_mode: 'chapa',
      is_course: isCourse,
    },
    back_url: '/test-store',
    status_endpoint: statusEndpoint,
    retry_url: '/test-store/products/7?checkout=cancelled',
    order: {
      id: 'order-7',
      uuid: 'order-7',
      status: 'pending_payment',
      buyer_email: 'buyer@example.com',
      checkout_url: 'https://checkout.chapa.co/checkout/payment/payment-ref',
      cancel_endpoint: cancelEndpoint,
      ...order,
    },
  }} /></MemoryRouter>);
}

describe('product payment return', () => {
  it('accepts a slow paid result across a poll and repeated manual refreshes', async () => {
    vi.useFakeTimers();
    try {
      get.mockImplementationOnce(async () => {
        await new Promise(resolve => setTimeout(resolve, 6000));
        return {data: {order: {status: 'paid'}}};
      });
      orderSuccessPage();
      const refresh = screen.getByRole('button', {name: 'Refresh status'});
      fireEvent.click(refresh);
      fireEvent.click(refresh);
      await act(() => vi.advanceTimersByTimeAsync(6000));
      expect(screen.getByRole('heading', {name: 'Payment successful!'})).toBeTruthy();
      await act(() => vi.advanceTimersByTimeAsync(10000));
      expect(get).toHaveBeenCalledTimes(1);
      expect(post).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores a late status response after cancellation', async () => {
    let finish!: () => void;
    get.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve({data: {order: {status: 'pending_payment'}}});
    }));
    post.mockResolvedValueOnce({data: {data: {status: 'cancelled'}}});
    orderSuccessPage();
    fireEvent.click(screen.getByRole('button', {name: 'Refresh status'}));
    fireEvent.click(screen.getByRole('button', {name: 'Cancel checkout'}));
    await screen.findByRole('heading', {name: 'Checkout cancelled'});
    await act(async () => finish());
    expect(screen.getByRole('heading', {name: 'Checkout cancelled'})).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('resumes the existing hosted checkout and offers a fresh attempt after confirmed cancellation', async () => {
    orderSuccessPage();
    expect(screen.getByRole('heading', {name: 'Awaiting payment confirmation'})).toBeTruthy();
    expect(screen.getByRole('link', {name: 'Continue payment'}).getAttribute('href'))
      .toBe('https://checkout.chapa.co/checkout/payment/payment-ref');
    expect(screen.queryByRole('dialog', {name: 'Payment successful!'})).toBeNull();
    post.mockResolvedValueOnce({data: {data: {status: 'expired', checkout_url: null, cancel_endpoint: null}}});

    fireEvent.click(screen.getByRole('button', {name: 'Cancel checkout'}));

    expect(post).toHaveBeenCalledWith(cancelEndpoint, {tx_ref: 'payment-ref'});
    expect(await screen.findByRole('heading', {name: 'Checkout cancelled'})).toBeTruthy();
    expect(screen.queryByRole('link', {name: 'Continue payment'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Refresh status'})).toBeNull();
    expect(screen.getByRole('link', {name: 'Try checkout again'}).getAttribute('href'))
      .toBe('/test-store/products/7?checkout=cancelled');
  });

  it('keeps checkout pending until status refresh confirms payment and releases the download', async () => {
    orderSuccessPage();
    post.mockRejectedValueOnce(new Error('Cancellation pending'));
    get.mockRejectedValueOnce(new Error('Verification unavailable')).mockResolvedValueOnce({
      data: {data: {
        status: 'paid',
        payment_provider: 'chapa',
        gross_amount_cents: 13500,
        currency: 'ETB',
        downloads: [{id: 'download-7', name: 'guide.pdf', url: '/downloads/guide', remaining_downloads: 3}],
        checkout_url: null,
        cancel_endpoint: null,
      }},
    });

    fireEvent.click(screen.getByRole('button', {name: 'Cancel checkout'}));
    expect(await screen.findByText(/Could not confirm cancellation/)).toBeTruthy();
    expect(screen.queryByRole('link', {name: 'Try checkout again'})).toBeNull();

    fireEvent.click(screen.getByRole('button', {name: 'Refresh status'}));
    expect(await screen.findByText('We could not refresh your payment status.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Refresh status'}));

    expect(get).toHaveBeenCalledWith(statusEndpoint);
    const confirmation = await screen.findByRole('dialog', {name: 'Payment successful!'});
    expect(within(confirmation).getByText('Chapa')).toBeTruthy();
    expect(within(confirmation).getByText(/135/)).toBeTruthy();
    expect(within(confirmation).queryByText(/receipt sent/i)).toBeNull();
    expect(within(confirmation).getByRole('link', {name: 'Download guide.pdf'}).getAttribute('href'))
      .toBe('/downloads/guide');
  });

  it('opens the paid course confirmation with the sent receipt and course library link', async () => {
    orderSuccessPage({status: 'paid', receipt_sent_at: '2026-12-08T12:00:00Z'}, true);
    const confirmation = await screen.findByRole('dialog', {name: 'Payment successful!'});
    expect(within(confirmation).getByText(/receipt sent to buyer@example.com/i)).toBeTruthy();
    expect(within(confirmation).queryByText('Your files are being prepared')).toBeNull();
    expect(within(confirmation).getByRole('link', {name: 'Open Purchases'}).getAttribute('href'))
      .toBe('/account/purchases?section=courses');
  });

  it.each([
    ['failed_verification', 'Payment could not be completed', true],
    ['refunded', 'Payment refunded', false],
  ])('renders a terminal %s status with the appropriate action', (status, title, canRetry) => {
    orderSuccessPage({status});
    expect(screen.getByRole('heading', {name: title})).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Cancel checkout'})).toBeNull();
    expect(Boolean(screen.queryByRole('link', {name: 'Try checkout again'}))).toBe(canRetry);
  });
});
