/** @vitest-environment jsdom */
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach, describe, expect, test, vi} from 'vitest';
import {StorefrontCardSkeleton, StorefrontHydrationFallback, storefrontSkeletonCount} from './storefront-loading';

describe('storefront loading', () => {
  test('uses known counts and caps the initial placeholder batch', () => {
    expect(storefrontSkeletonCount(0)).toBe(0);
    expect(storefrontSkeletonCount(1)).toBe(1);
    expect(storefrontSkeletonCount(2)).toBe(2);
    expect(storefrontSkeletonCount(10)).toBe(3);
    expect(storefrontSkeletonCount(undefined)).toBe(2);
    expect(storefrontSkeletonCount(-1)).toBe(0);
  });

  test('reserves a landscape cover, title, price and action without fake links', () => {
    const markup = renderToStaticMarkup(<StorefrontCardSkeleton />);
    expect(markup.match(/data-slot="skeleton"/g)).toHaveLength(4);
    expect(markup).toContain('aspect-video');
    expect(markup).toContain('rounded-card-sm');
    expect(markup).toContain('animate-none');
    expect(markup).toContain('rounded-button');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('motion-safe:animate-pulse');
    expect(markup).not.toMatch(/<(button|a|img)\b/);
  });

  test('service cards reserve the additional starting-price label', () => {
    const markup = renderToStaticMarkup(<StorefrontCardSkeleton service />);
    expect(markup.match(/data-slot="skeleton"/g)).toHaveLength(5);
  });
});

const {bootstrap} = vi.hoisted(() => ({bootstrap: vi.fn()}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({getBootstrapData: bootstrap}));
vi.mock('@ui/progress/full-page-loader', () => ({
  FullPageLoader: () => <div data-slot="generic-loader" />,
}));

const store = {
  model_type: 'biolink',
  builder_mode: 'creator_profile',
  name: 'Test creator',
  native_messaging_enabled: true,
  public_item_count: 4,
  public_service_count: 2,
  profile_config: {
    profile_title: 'Designer',
    allow_customer_messages: true,
    contact_url: 'https://example.test/contact',
    bio: 'Design and education',
    skills: ['Design', 'Writing'],
  },
};

function renderFallback(data: unknown = store, extra: Record<string, unknown> = {}) {
  bootstrap.mockReturnValue({loaders: {linkeablePage: {data}, ...extra}});
  return renderToStaticMarkup(<StorefrontHydrationFallback />);
}

afterEach(() => {
  window.history.replaceState(null, '', '/');
  bootstrap.mockReset();
});

describe('bootstrapped storefront hydration', () => {
  test('reserves profile and capped product cards using actual bootstrap counts', () => {
    const html = renderFallback();
    expect(html).toContain('aria-label="Test creator"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aspect-[3/1]');
    const dom = new DOMParser().parseFromString(html, 'text/html');
    const skeletons = dom.querySelector('main')!.children;
    expect(skeletons[0].classList.contains('hidden')).toBe(false);
    expect(skeletons[1].classList.contains('hidden')).toBe(true);
    expect(html.match(/data-slot="storefront-card-skeleton"/g)).toHaveLength(3);
    expect(html).toContain('w-2/3');
    expect(html).toContain('rounded-badge');
    expect(html).not.toContain('generic-loader');
  });

  test('uses service cards for the requested services section', () => {
    window.history.replaceState(null, '', '/?section=services');
    const html = renderFallback();
    expect(html.match(/data-slot="storefront-card-skeleton"/g)).toHaveLength(2);
    expect(html).toContain('h-3 w-14');
    const children = new DOMParser().parseFromString(html, 'text/html').querySelector('main')!.children;
    expect(children[0].classList.contains('hidden')).toBe(true);
    expect(children[1].classList.contains('hidden')).toBe(false);
  });

  test('falls back to service catalog when there are no products', () => {
    const html = renderFallback({...store, public_item_count: 0});
    expect(html.match(/data-slot="storefront-card-skeleton"/g)).toHaveLength(2);
    expect(html).toContain('h-3 w-14');
  });

  test.each(['profile', 'about'])('does not invent a catalog for the %s section', section => {
    window.history.replaceState(null, '', '/?section=' + section);
    const html = renderFallback();
    expect(html).not.toContain('storefront-card-skeleton');
    expect(html).not.toContain('hidden @4xl:block');
    expect(html).toContain('aspect-[3/1]');
  });

  test('does not invent cards or optional profile content for an empty catalog', () => {
    const html = renderFallback({
      ...store,
      native_messaging_enabled: false,
      public_item_count: 0,
      public_service_count: 0,
      profile_config: {},
    });
    expect(html).not.toContain('storefront-card-skeleton');
    expect(html).not.toContain('rounded-badge');
    expect(html).not.toContain('h-11 w-full rounded-button');
  });

  test('only reserves the messaging action when the creator allows messages', () => {
    expect(renderFallback()).toContain('h-11 w-full rounded-button');
    expect(
      renderFallback({
        ...store,
        profile_config: {...store.profile_config, allow_customer_messages: false},
      }),
    ).not.toContain('h-11 w-full rounded-button');
  });

  test.each([
    [null, {}],
    [{...store, model_type: 'link'}, {}],
    [{...store, password: 'protected'}, {}],
    [{...store, builder_mode: 'legacy'}, {}],
    [store, {digitalProductPage: {}}],
    [store, {digitalProductOrderSuccessPage: {}}],
    [store, {servicePage: {}}],
  ])('retains the generic loader for non-profile or protected routes (%#)', (data, extra) => {
    expect(renderFallback(data, extra)).toContain('generic-loader');
  });
});
