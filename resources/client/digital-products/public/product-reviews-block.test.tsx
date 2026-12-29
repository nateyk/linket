import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

const readSource = () =>
  fs.readFileSync(
    path.resolve(
      'resources/client/digital-products/public/product-reviews-block.tsx',
    ),
    'utf8',
  );

describe('public product reviews', () => {
  test('loads reviews through the shared API client', () => {
    expect(readSource()).toMatch(
      /await apiClient\.get(?:<ReviewsResponse>)?\(\s*baseUrl\s*,?\s*\)/,
    );
  });

  test('renders the failure through Trans with a retry that re-runs the fetch', () => {
    const source = readSource();

    expect(source).toContain('<Trans message="Unable to load reviews." />');
    // The raw, untranslated string state is gone.
    expect(source).not.toMatch(/setError\(['"`]Unable to load reviews/);
    // Retry re-invokes the same callback the mount effect runs.
    expect(source).toMatch(/onClick=\{\(\) => void load\(\)\}/);
    // The failure names the problem in the destructive token, not muted text.
    expect(source).toContain('text-sm text-destructive');
    expect(source).toContain('border-destructive/30');
  });

  test('uses the shared locale-aware date formatter', () => {
    const source = readSource();

    expect(source).toContain(
      "import {FormattedDate} from '@ui/i18n/formatted-date';",
    );
    expect(source).not.toContain('Intl.DateTimeFormat(undefined');
    expect(source).not.toContain('function formatDate');
  });

  test('Reviews1 layout: Separator between items, not divide-y rings', () => {
    const source = readSource();

    expect(source).toContain("import {Separator} from '@shadcn/separator';");
    expect(source).toContain(
      '<Separator className="my-5 bg-[var(--biolink-border)]" />',
    );
    expect(source).not.toContain('divide-y');
    expect(source).not.toContain('ring-1');
  });

  test('maps API reviews onto a CustomerReview display shape', () => {
    const source = readSource();

    expect(source).toContain('export type CustomerReview');
    expect(source).toContain('function toCustomerReview');
    expect(source).toMatch(/rating:\s*review\.stars/);
    expect(source).toMatch(/content:\s*review\.review/);
    expect(source).toMatch(/author:\s*\{/);
    expect(source).toContain('<ReviewRow review={toCustomerReview(review)} />');
  });

  test('header shows average Rating, review count and theme-aware Progress bars', () => {
    const source = readSource();

    expect(source).toContain('<Trans message="Customer Reviews" />');
    expect(source).toContain('<Rating rating={average} size="sm" />');
    expect(source).toContain(
      'message="[one Based on :count review|other Based on :count reviews]"',
    );
    expect(source).toContain('<Progress.Track');
    expect(source).toContain('<Progress.Indicator');
    expect(source).toContain(
      'bg-[var(--biolink-warning,var(--color-warning))]',
    );
    expect(source).toContain(
      'bg-[color-mix(in_srgb,var(--biolink-text)_14%,transparent)]',
    );
    expect(source).toContain('@2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]');
    expect(source).toContain('Verified Purchase');
    expect(source).toContain('variant="positive"');
  });

  test('the Purchases link paints from the biolink accent, never bare text-primary', () => {
    const source = readSource();

    expect(source).toContain(
      'text-[var(--biolink-accent,var(--color-primary))]',
    );
    expect(source).not.toContain('text-primary');
    expect(source).toContain("to={accountPurchasesPath + '?section=orders'}");
    expect(source).not.toContain('My Portal');
    // The helper sentence sits at the 14px control size, not 12px metadata.
    expect(source).toContain(
      'text-center text-sm text-[var(--biolink-muted-text)]',
    );
  });

  test('Retry follows Appearance Buttons tokens instead of dashboard outline danger', () => {
    const source = readSource();

    expect(source).toContain('resolveBiolinkButtonAppearance(appearance)');
    expect(source).toContain('className={buttonAppearance.className}');
    expect(source).toContain('style={buttonAppearance.style}');
    expect(source).not.toContain('color="danger"');
    expect(source).not.toContain('variant="outline"');
  });
});
