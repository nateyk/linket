import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

describe('public course curriculum', () => {
  test('loads curriculum through the shared API client', () => {
    const page = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/digital-product-public-pages.tsx',
      ),
      'utf8',
    );

    expect(page).toContain(
      "import {apiClient} from '@common/http/query-client';",
    );
    expect(page).toMatch(
      /await apiClient\.get\(\s*`\/api\/v1\/public\/courses\/\$\{courseId\}\/curriculum`\s*,?\s*\)/,
    );
  });
});

describe('public order status polling', () => {
  test('polls order status through the shared API client', () => {
    const page = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/digital-product-public-pages.tsx',
      ),
      'utf8',
    );

    expect(page).toMatch(/await apiClient\.get\(\s*data\.status_endpoint\s*\)/);
  });
});

describe('public checkout', () => {
  test('starts checkout through the shared API client', () => {
    const page = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/digital-product-public-pages.tsx',
      ),
      'utf8',
    );

    expect(page).toMatch(/await apiClient\.post\(\s*data\.checkout_endpoint/);
    expect(page).toMatch(
      /`\/api\/v1\/digital-products\/\$\{data\.product\.id\}\/checkout`/,
    );
  });
});

const readPage = () =>
  fs.readFileSync(
    path.resolve(
      'resources/client/digital-products/public/digital-product-public-pages.tsx',
    ),
    'utf8',
  );

describe('buyer payment dialog', () => {
  test('recaps the order and names the off-site redirect', () => {
    const page = readPage();

    // The buyer sees the product and the formatted total before handing over PII.
    expect(page).toContain('product.cover?.url');
    expect(page).toContain(
      'formatPrice(product.price_cents, product.currency)',
    );
    // The submit action admits that payment happens on the provider's page.
    expect(page).toContain("'Pay now'");
    expect(page).toContain('Complete payment on the secure payment page.');
    expect(page).toContain('Checkout is temporarily unavailable.');
    // The dialog names the counterparty: store identity travels with the
    // product recap, and the provider is named (Chapa powers checkout).
    expect(page).toContain('Sold by :store');
    // Facts only: instant delivery with refunds at the creator's discretion
    // is the single refund stance this repo can state — no money-back
    // guarantee or refund window may be promised.
    expect(page).toContain(
      "Complete payment on the secure payment page. Receipt by email; refunds are at the creator's discretion.",
    );
    expect(page).not.toMatch(/money-back|guarantee|refund window/i);
  });

  test('uses a solid appearance surface, one action and optional telephone validation', () => {
    const page = readPage();
    const dialog = page.slice(page.indexOf('function BuyerDetailsDialog('), page.indexOf('function OrderSummary('));
    expect(dialog).toContain('bg-[var(--biolink-surface-solid)]');
    expect(dialog).toContain('dark:bg-transparent');
    expect(dialog).toContain('inputMode="tel"');
    expect(dialog).toContain('autoComplete="tel"');
    expect(dialog).toContain('digital-product-buyer-phone-error');
    expect(dialog).not.toContain('Continue to Chapa');
    expect(dialog).not.toContain('Used only to help with your order.');
    expect(dialog).not.toContain('<Dialog.Footer');
    expect(dialog).not.toContain('CheckCircle2Icon');
    expect(page).toContain('buyer_phone: normalizedPhone || undefined');
    expect(page).toContain('if (checkoutInFlight.current) return;');
  });

  test('keeps a visible, translated close control and the mid-submit guard', () => {
    const page = readPage();

    expect(page).toMatch(
      /<Dialog\.CloseButton[\s\S]{0,400}?disabled=\{submitting\}/,
    );
    expect(page).toContain("trans({message: 'Close dialog'})");
    expect(page).toMatch(
      /onOpenChange=\{nextOpen => \{\s*if \(!submitting \|\| nextOpen\) \{/,
    );
  });
});

describe('painted-panel colors and locale safety', () => {
  test('scopes alert colors to biolink tokens with css fallbacks', () => {
    const page = readPage();

    expect(page).toContain(
      'border-[var(--biolink-border,var(--color-border))]!',
    );
    expect(page).toContain(
      'text-[var(--biolink-muted-text,var(--color-muted-foreground))]!',
    );
    expect(page).toContain('text-[var(--biolink-accent,var(--color-primary))]');
    expect(page).toContain('message="Your course is ready. Access it in My Portal."');
    expect(page).toContain('message="Your payment is confirmed. Your downloads are ready below."');
    expect(page).toContain("message={isCourse ? 'Open My Portal' : 'View my purchases'}");
    expect(page).not.toContain('shadow-xs');
    expect(page).not.toContain('bg-primary/10');
    // Soft-pop for every surface card is one CSS var from Appearance Shadow.
    expect(page).toContain('resolveBiolinkPublicAppearanceStyle(appearance)');
    expect(page).toContain('biolinkSurfaceEdgeClassName');
    expect(page).toContain(
      '[box-shadow:var(--biolink-surface-shadow,none)]',
    );
    // The phone bar tracks the buy button, not the whole rail, so the
    // action returns as soon as the button scrolls away.
    expect(page).toContain('observer.observe(action)');
  });

  test('forwards appearance into reviews and branding lockup without duplicating the creator tab', () => {
    const page = readPage();

    expect(page).not.toContain('ProductCreatorCard');
    expect(page).not.toContain("value: 'creator'");
    expect(page).toMatch(
      /<ProductReviewsBlock[\s\S]*?appearance=\{data\.appearance\}/,
    );
    expect(page).toContain('function ProductBranding');
    expect(page).toContain('appearance?.hideBranding');
    expect(page).toContain('<ProductBranding appearance={appearance} />');
  });

  test('uses the shared locale-aware formatters', () => {
    const page = readPage();

    expect(page).toContain(
      "import {FormattedDate} from '@ui/i18n/formatted-date';",
    );
    expect(page).not.toContain('Intl.DateTimeFormat(undefined');
    expect(page).not.toContain('aria-label="Order summary"');
    // Duration units go through Trans instead of hardcoded English.
    expect(page).not.toContain('}h ${String(minutes)');
    expect(page).toContain('message=":minutes min"');
  });

  test('wraps the page tree in a reduced-motion config', () => {
    expect(readPage()).toContain('<MotionConfig reducedMotion="user">');
  });

  test('renders pdf and audio samples inside product tabs when present', () => {
    const page = readPage();

    expect(page).toMatch(
      /if\s*\(\s*audioSamples\.length\s*>\s*0\s*\|\|\s*pdfSample\s*\)\s*\{[\s\S]*?value:\s*'sample'/,
    );
    expect(page).toMatch(
      /<ProductSampleTracklist\s+appearance=\{data\.appearance\}\s*\/>/,
    );
    expect(page).toMatch(
      /<ProductSamplePdf[\s\S]*?sample=\{pdfSample!?\}[\s\S]*?appearance=\{data\.appearance\}/,
    );
    expect(page).not.toContain('{audioSamples.length > 0 && <ProductSampleTracklist />}');
  });
});
