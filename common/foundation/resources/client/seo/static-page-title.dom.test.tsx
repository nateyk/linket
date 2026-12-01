/**
 * @vitest-environment jsdom
 */
import {cleanup, render, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {StaticPageTitle} from './static-page-title';

const state = vi.hoisted(() => ({
  data: undefined as undefined | {
    static_public_meta_tags?: Partial<Record<'pricing' | 'contact', string>>;
  },
}));

vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  useBootstrapDataStore: (selector: (value: typeof state) => unknown) =>
    selector(state),
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: {site_name: 'Linket'}}),
}));
vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({trans: ({message}: {message: string}) => message}),
}));

const pricing = '<title>Pricing - Linket</title>\n<link rel="canonical" href="https://linket.test/pricing">\n<meta name="description" content="Compare creator plans">\n<meta property="og:url" content="https://linket.test/pricing">';
const contact = '<title>Contact us - Linket</title>\n<link rel="canonical" href="https://linket.test/contact">\n<meta name="description" content="Contact the team">\n<meta property="og:url" content="https://linket.test/contact">';

beforeEach(() => {
  state.data = {static_public_meta_tags: {pricing, contact}};
});
afterEach(() => {
  cleanup();
  document.head.querySelectorAll('[data-be-helmet], title').forEach(el => el.remove());
});

test('client navigation replaces canonical and social tags instead of retaining the previous page', async () => {
  const view = render(<StaticPageTitle page="pricing">Pricing</StaticPageTitle>);
  await waitFor(() => {
    expect(document.title).toBe('Pricing - Linket');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://linket.test/pricing');
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Compare creator plans');
  });

  view.rerender(<StaticPageTitle page="contact">Contact us</StaticPageTitle>);
  await waitFor(() => {
    expect(document.title).toBe('Contact us - Linket');
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://linket.test/contact');
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://linket.test/contact');
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Contact the team');
  });

  view.rerender(<StaticPageTitle>Account</StaticPageTitle>);
  await waitFor(() => {
    expect(document.title).toBe('Account - Linket');
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
  });
});

test.each([undefined, {}, {static_public_meta_tags: {}}])(
  'older or incomplete bootstrap data retains the title-only fallback',
  async data => {
    state.data = data;
    render(<StaticPageTitle page="contact">Contact us</StaticPageTitle>);
    await waitFor(() => {
      expect(document.title).toBe('Contact us - Linket');
      expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    });
  },
);
