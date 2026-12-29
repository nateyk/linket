/** @vitest-environment jsdom */

import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';
import type {PortalOrder} from './portal-order-types';
import {PortalReviewDialog} from './portal-review-dialog';

const {post, csrfHeaders} = vi.hoisted(() => ({
  post: vi.fn(),
  csrfHeaders: vi.fn(),
}));

vi.mock('@common/http/query-client', () => ({apiClient: {post}}));
vi.mock('./portal-pack-actions', () => ({
  portalCsrfHeaders: csrfHeaders,
}));
vi.mock('@ui/toast/toast', () => ({toast: vi.fn()}));

const order: PortalOrder = {
  id: 'purchase-1',
  product_title: 'QuickDoc guide',
  currency: 'ETB',
  gross_amount_cents: 46000,
  paid_at: '2026-12-07T00:00:00Z',
  receipt_sent_at: null,
  review: null,
  downloads: [],
};

afterEach(() => {
  vi.resetAllMocks();
});

test('renders five visible star icons and submits a rating without text', async () => {
  csrfHeaders.mockResolvedValue({Accept: 'application/json'});
  const saved = {stars: 5, title: null, review: null};
  post.mockResolvedValue({data: {review: saved}});
  const onSaved = vi.fn();
  const onClose = vi.fn();
  render(
    <PortalReviewDialog order={order} onSaved={onSaved} onClose={onClose} />,
  );

  const group = screen.getByRole('radiogroup', {name: 'Star rating'});
  expect(group.getAttribute('data-slot')).toBe('rating-input');
  expect(
    document.getElementById(group.getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('Select a rating');
  const stars = within(group).getAllByRole('radio');
  expect(stars).toHaveLength(5);
  for (const star of stars) {
    expect(star.querySelector('svg')).toBeTruthy();
  }

  const submit = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Submit review',
  });
  expect(submit.disabled).toBe(true);
  fireEvent.click(stars[4]);
  expect(stars[4].getAttribute('aria-checked')).toBe('true');
  expect(screen.getByText('Glad you enjoyed it!')).toBeTruthy();
  expect(
    document.getElementById(group.getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('Glad you enjoyed it!');
  expect(submit.disabled).toBe(false);

  await act(async () => {
    fireEvent.click(submit);
    fireEvent.submit(submit.form!);
  });
  expect(post).toHaveBeenCalledExactlyOnceWith(
    '/api/v1/public/my-portal/purchases/purchase-1/review',
    saved,
    {headers: {Accept: 'application/json'}},
  );
  expect(onSaved).toHaveBeenCalledWith(saved);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('prefills existing reviews and keeps edits after a failed save', async () => {
  csrfHeaders.mockResolvedValue({});
  post.mockRejectedValueOnce(new Error('Network error'));
  const onSaved = vi.fn();
  const onClose = vi.fn();
  render(
    <PortalReviewDialog
      order={{
        ...order,
        review: {stars: 3, title: 'Good guide', review: 'Useful'},
      }}
      onSaved={onSaved}
      onClose={onClose}
    />,
  );
  const group = screen.getByRole('radiogroup');
  expect(
    within(group).getAllByRole('radio')[2].getAttribute('aria-checked'),
  ).toBe('true');
  const title = screen.getByRole<HTMLInputElement>('textbox', {
    name: 'Headline (optional)',
  });
  expect(title.value).toBe('Good guide');
  const review = screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: 'Your review (optional)',
  });
  expect(review.value).toBe('Useful');

  fireEvent.change(review, {target: {value: ''}});
  const submit = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Save changes',
  });
  fireEvent.click(submit);
  await screen.findByRole('alert');
  expect(review.value).toBe('');
  expect(submit.disabled).toBe(false);
  expect(onClose).not.toHaveBeenCalled();

  const saved = {stars: 3, title: 'Good guide', review: null};
  post.mockResolvedValueOnce({data: {review: saved}});
  await act(async () => fireEvent.click(submit));
  expect(onSaved).toHaveBeenCalledWith(saved);
});

test('submits a signed-in account purchase review through the native Purchases route', async () => {
  csrfHeaders.mockResolvedValue({});
  const saved = {stars: 4, title: 'Clear guide', review: 'Useful'};
  post.mockResolvedValue({data: {review: saved}});
  const onSaved = vi.fn();
  render(
    <PortalReviewDialog
      account
      order={order}
      onSaved={onSaved}
      onClose={vi.fn()}
    />,
  );

  fireEvent.click(screen.getByRole('radio', {name: '4 stars'}));
  fireEvent.change(screen.getByRole('textbox', {name: 'Headline (optional)'}), {
    target: {value: ' Clear guide '},
  });
  fireEvent.change(
    screen.getByRole('textbox', {name: 'Your review (optional)'}),
    {
      target: {value: ' Useful '},
    },
  );
  await act(async () =>
    fireEvent.click(screen.getByRole('button', {name: 'Submit review'})),
  );
  expect(post).toHaveBeenCalledExactlyOnceWith(
    '/api/v1/account/purchases/purchase-1/review',
    saved,
    {headers: {}},
  );
  expect(onSaved).toHaveBeenCalledWith(saved);
});
