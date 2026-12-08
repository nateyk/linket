import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';
import {biolinkBackLinkClassName, biolinkSurfaceClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {biolinkAccordionTrigger, biolinkSurfaceCard} from './surface';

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

  test('checkout uses a solid dialog surface and retains the recap edge', () => {
    const dialog = page.slice(
      page.indexOf('function BuyerDetailsDialog('),
      page.indexOf('function OrderSummary('),
    );
    expect(dialog).toContain('bg-[var(--biolink-surface-solid)]');
    expect(dialog).toMatch(
      /rounded-card-xs px-3 py-3',\s*biolinkSurfaceEdgeClassName/,
    );
  });
});

describe('product page tabs', () => {
  test('shares the Appearance tab track for every product type', () => {
    expect(tabs).toContain('resolveBiolinkSegmentedTabsAppearance');
    expect(tabs).toContain('style={segmented.style}');
    expect(tabs).toContain('appearance');
    expect(tabs).toContain('-mx-2');
    expect(tabs).toContain('indicatorClass={segmented.indicatorClassName}');
    expect(tabs).toContain('segmented.listClassName');
    expect(tabs).not.toContain('rounded-full');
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

  test('creator avatar and check wells follow Appearance roundness tokens', () => {
    expect(creator).toContain('resolveBiolinkContainerRadius');
    expect(creator).toContain('containerRadius.avatarClassName');
    expect(creator).toContain('after:rounded-[inherit]');
    expect(overview).toContain('rounded-button');
    expect(overview).not.toContain('rounded-full');
    expect(page).toContain('rounded-button bg-positive/10');
    expect(page).not.toContain('rounded-full bg-positive/10');
    expect(page).not.toContain('bg-primary/10');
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

  test.each([biolinkAccordionTrigger, biolinkBackLinkClassName])(
    'uses the resolved accent and visible keyboard focus without underlining',
    classes => {
      const utilities = classes.split(' ');
      expect(utilities).toContain('hover:no-underline');
      expect(utilities).toContain('focus-visible:no-underline');
      expect(utilities).not.toContain('hover:underline');
      expect(utilities).toContain('hover:text-[color:var(--biolink-accent)]');
      expect(utilities).toContain('focus-visible:outline-[var(--biolink-focus)]');
    },
  );
});
