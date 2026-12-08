import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';
import {biolinkBackLinkClassName, biolinkSurfaceClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {
  biolinkAccordionTrigger,
  biolinkLineTabClassName,
  biolinkLineTabsScrollClassName,
  biolinkSurfaceCard,
} from './surface';

const read = (relative: string) =>
  fs.readFileSync(path.resolve(relative), 'utf8');

const tabs = read(
  'resources/client/digital-products/public/product-page/product-tabs.tsx',
);
const creator = read(
  'resources/client/digital-products/public/product-page/product-creator-card.tsx',
);
const pricing = read(
  'resources/client/digital-products/public/product-page/product-pricing-card.tsx',
);
const overview = read(
  'resources/client/digital-products/public/product-page/product-overview.tsx',
);
const summary = read(
  'resources/client/digital-products/public/product-page/product-summary.tsx',
);
const gallery = read(
  'resources/client/digital-products/public/product-page/product-gallery.tsx',
);
const page = read(
  'resources/client/digital-products/public/digital-product-public-pages.tsx',
);
const reviews = read(
  'resources/client/digital-products/public/product-reviews-block.tsx',
);

describe('product page surface chrome', () => {
  test('public product panels use the shared storefront finish, edge and shadow', () => {
    for (const utility of biolinkSurfaceClassName.split(' ')) {
      expect(biolinkSurfaceCard.split(' ')).toContain(utility);
    }
  });

  test('keeps the product gallery label and a plain course summary', () => {
    expect(summary).toContain('<Trans message="Course" />');
    expect(summary).not.toContain('chapters_count');
    expect(gallery).toContain('!product.is_course');
    expect(summary).not.toContain('biolinkSurfaceEdgeClassName');
    expect(gallery).toContain('biolinkSurfaceEdgeClassName');
    expect(gallery).toContain('bg-[var(--biolink-surface)]');
  });

  test('uses the storefront dialog finish and separates the recap total', () => {
    const dialog = page.slice(
      page.indexOf('function BuyerDetailsDialog('),
      page.indexOf('function OrderSummary('),
    );
    expect(dialog).toContain('biolinkDialogSurfaceClassName');
    expect(dialog).toContain('bg-[var(--biolink-dialog-inset)]');
    expect(dialog).toMatch(/<dl className="[^"]+border-t[^"]+">/);
  });
});

describe('product page tabs', () => {
  test('uses the shared storefront line tabs with a sticky, scrollable strip', () => {
    expect(tabs).toContain('variant="line"');
    expect(tabs).toContain('indicatorClass="hidden"');
    expect(biolinkLineTabClassName).toContain('data-active:after:opacity-100');
    expect(biolinkLineTabClassName).toContain('--biolink-interaction-accent');
    expect(tabs).toContain('biolinkLineTabsListClassName');
    expect(tabs).toContain('sticky top-0');
    expect(biolinkLineTabsScrollClassName).toContain('overflow-x-auto');
  });
});

describe('product page Appearance button + radius wiring', () => {
  test('Visit store, Buy rescue, and reviews Retry use buttonAppearance', () => {
    expect(creator).toContain('resolveBiolinkButtonAppearance');
    expect(creator).toContain('buttonAppearance.className');
    expect(creator).toContain('style={buttonAppearance.style}');
    expect(pricing).toContain(
      "className={cn('mt-3 w-fit', buttonAppearance.className)}",
    );
    expect(pricing).toContain('style={buttonAppearance.style}');
    expect(reviews).toContain('resolveBiolinkButtonAppearance');
    expect(reviews).toContain('className={buttonAppearance.className}');
    expect(reviews).not.toContain('color="danger"');
  });

  test('creator avatar and product controls follow Appearance roundness tokens', () => {
    expect(creator).toContain('className={biolinkAvatarClassName}');
    expect(overview).toContain('rounded-button');
    expect(overview).not.toContain('rounded-full');
    expect(page).toContain('text-[var(--biolink-positive)]');
  });

  test('product shell honors hideBranding with a footer lockup', () => {
    expect(page).toContain('function ProductBranding');
    expect(page).toContain('appearance?.hideBranding');
    expect(page).toContain('shouldUseLightBiolinkLogo');
    expect(page).toContain('<ProductBranding appearance={appearance} />');
  });
});

describe('storefront disclosure and return-control interaction', () => {
  test('overrides the shared accordion group hover underline at the same specificity', () => {
    expect(biolinkAccordionTrigger).toContain(
      'group-data-[variant=default]/accordion:hover:no-underline',
    );
    expect(page).toContain('text-inherit [overflow-wrap:anywhere]');
  });

  test('uses theme feedback for disclosures and the back link', () => {
    expect(biolinkAccordionTrigger).toContain('aria-expanded:bg-[color-mix');
    for (const classes of [biolinkAccordionTrigger, biolinkBackLinkClassName]) {
      const utilities = classes.split(' ');
      expect(utilities).not.toContain('hover:underline');
      expect(classes).toContain('--biolink-interaction-accent');
      expect(utilities).toContain('focus-visible:outline-[var(--biolink-focus)]');
    }
  });
});
