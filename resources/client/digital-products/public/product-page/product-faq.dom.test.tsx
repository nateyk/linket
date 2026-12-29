/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it} from 'vitest';

afterEach(cleanup);
import type {PublicDigitalProduct} from '../digital-product-public-pages';
import {ProductFaq} from './product-faq';

const product: PublicDigitalProduct = {
  id: 8,
  title: 'Creator guide',
  currency: 'ETB',
  price_cents: 0,
  payment_mode: 'free',
};

describe('SF-09 FAQ follows the actual product payment mode', () => {
  it('explains free checkout without claiming payment confirmation or a refund', () => {
    render(<ProductFaq product={product} />);
    expect(
      screen.getByText(/Complete the free checkout, then use your checkout email/i),
    ).toBeTruthy();
    expect(screen.queryByText('What is the refund policy?')).toBeNull();
    expect(screen.queryByText(/payment is confirmed/i)).toBeNull();
  });

  it('retains receipt, access and refund information for paid products', async () => {
    const user = userEvent.setup();
    render(
      <ProductFaq
        product={{...product, price_cents: 24000, payment_mode: 'chapa'}}
      />,
    );
    expect(screen.getByText('What is the refund policy?')).toBeTruthy();
    expect(screen.getByText(/payment is confirmed/i)).toBeTruthy();
    const access = screen.getByRole('button', {name: 'How do I access my purchase later?'});
    expect(access.getAttribute('aria-expanded')).toBe('false');
    await user.click(access);
    expect(access.getAttribute('aria-expanded')).toBe('true');
    const purchases = await screen.findByRole('link', {name: 'Purchases'});
    expect(purchases.getAttribute('href')).toBe('/account/purchases?section=orders');
    expect(screen.getByRole('link', {name: 'purchase recovery'}).getAttribute('href')).toBe('/myportal?recovery=1');
    const refund = screen.getByRole('button', {name: 'What is the refund policy?'});
    await user.click(refund);
    expect(await screen.findByText(/refunds are at the creator.s discretion/i)).toBeTruthy();
  });
});

describe('appearance-aware product FAQ disclosures', () => {
  it('opens the first answer, then supports keyboard expansion of the course question', async () => {
    const user = userEvent.setup();
    render(<ProductFaq product={{...product, is_course: true}} />);
    const first = screen.getByRole('button', {name: 'How do I receive my purchase?'});
    const course = screen.getByRole('button', {name: 'How do I start my course?'});
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(course.getAttribute('aria-expanded')).toBe('false');
    expect(course.className).toContain('aria-expanded:bg-[color-mix');
    expect(course.className).toContain('--biolink-focus');
    expect(course.closest('[data-slot="accordion-item"]')?.className).toContain('rounded-card-sm');
    course.focus();
    await user.keyboard('{Enter}');
    expect(course.getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByText(/Course access is added to the account/i)).toBeTruthy();
    expect(first.getAttribute('aria-expanded')).toBe('false');
  });
});
