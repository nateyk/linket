import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';
import {biolinkBackLinkClassName, biolinkSurfaceClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {
  biolinkAccordionTrigger,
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

  test('moves product type labels to the summary and leaves the cover unobstructed', () => {
    expect(summary).toContain('<ProductTypeLabel type={type} />');
    expect(summary).not.toContain('files_count');
    expect(summary).not.toContain('chapters_count');
    expect(summary).toContain('biolinkSurfaceEdgeClassName');
    expect(gallery).not.toContain('ProductTypeLabel');
    expect(gallery).not.toContain('biolinkSurfaceEdgeClassName');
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
  test('uses creator button settings in a sticky, scrollable strip', () => {
    expect(tabs).toContain('resolveBiolinkSegmentedTabsAppearance');
    expect(tabs).toContain('indicatorClass={segmented.indicatorClassName}');
    expect(tabs).toContain('className={segmented.tabClassName}');
    expect(tabs).toContain('sticky top-0');
    expect(tabs).toContain('overflow-x-auto');
    expect(summary).not.toContain('productDeck');
    expect(page).toContain('bottom-[max(0.75rem,env(safe-area-inset-bottom))]');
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
    expect(page).toContain('<ProductBranding appearance={appearance} previewOnly={previewOnly} />');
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
