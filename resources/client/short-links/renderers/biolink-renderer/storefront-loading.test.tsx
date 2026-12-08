import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, test} from 'vitest';
import {StorefrontCardSkeleton, storefrontSkeletonCount} from './storefront-loading';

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
