/** @vitest-environment jsdom */
import {render, screen} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {beforeEach, describe, expect, it} from 'vitest';

const lines = JSON.parse(
  readFileSync(resolve('resources/amharic-translations.json'), 'utf8'),
) as Record<string, string>;

function InlineTranslation() {
  const {trans} = useTrans();
  return <span>{trans({message: 'From :price', values: {price: '100 ETB'}})}</span>;
}

describe('SF-12 Amharic locale uses the actual React translation path', () => {
  beforeEach(() => {
    useBootstrapDataStore.setState({data: null} as never);
    useBootstrapDataStore.getState().mergeData({
      i18n: {
        active: 'am',
        direction: 'ltr',
        locales: [
          {name: 'አማርኛ', language: 'am', direction: 'ltr', lines},
        ],
      },
    } as never);
  });

  it('renders translated public, checkout, service and builder controls', () => {
    render(
      <>
        <span><Trans message="Products" /></span>
        <span><Trans message="Get for free" /></span>
        <span><Trans message="Request a quote" /></span>
        <span><Trans message="Appearance" /></span>
        <span><Trans message="Save changes" /></span>
        <span><Trans message="Create a service" /></span>
        <span><Trans message="Customer messages" /></span>
        <span><Trans message="Finish, corners, and shadow." /></span>
        <span><Trans message="Step :current of :total" values={{current: 2, total: 4}} /></span>
        <InlineTranslation />
      </>,
    );

    for (const translation of [
      'ምርቶች',
      'በነፃ ያግኙ',
      'የዋጋ ጥያቄ ያቅርቡ',
      'ገጽታ',
      'ለውጦችን አስቀምጥ',
      'አገልግሎት ፍጠር',
      'የደንበኞች መልዕክቶች',
      'የገጽታ ዓይነት፣ የጠርዝ ቅርጽና ጥላ።',
      'ደረጃ 2 ከ 4',
      'ከ 100 ETB ጀምሮ',
    ]) {
      expect(screen.getByText(translation)).toBeTruthy();
    }
  });

  it('covers all static user-facing messages in ten core journeys', () => {
    // This checks core storefront/product/service/builder UI chrome only.
    // Seller-authored content and unrelated admin screens are not localized here.
    const core = [
      'resources/client/dashboard/stores/store-editor/appearance/biolink-appearance-tab.tsx',
      'resources/client/dashboard/stores/store-editor/creator-profile-editor.tsx',
      'resources/client/dashboard/stores/store-editor/store-editor-page.tsx',
      'resources/client/dashboard/stores/store-editor/live-preview.tsx',
      'resources/client/digital-products/public/digital-product-public-pages.tsx',
      'resources/client/digital-products/public/product-page/product-pricing-card.tsx',
      'resources/client/services/public/public-service-page.tsx',
      'resources/client/services/public/service-package-panel.tsx',
      'resources/client/services/public/service-inquiry-dialog.tsx',
      'resources/client/dashboard/services/service-form-page.tsx',
      'resources/client/dashboard/preview/storefront-preview.tsx',
      'resources/client/dashboard/courses/course-preview-page.tsx',
      'resources/client/dashboard/digital-products/product-preview-dialog.tsx',
    ];

    expect(Object.keys(lines).length).toBeGreaterThanOrEqual(319);
    for (const filename of core) {
      const source = readFileSync(resolve(filename), 'utf8');
      const messages = [
        ...source.matchAll(/\bmessage\s*=\s*['"]([^'"]+)['"]/g),
        ...source.matchAll(/\bmessage\s*:\s*['"]([^'"]+)['"]/g),
        ...source.matchAll(/\bmessage\s*\(\s*['"]([^'"]+)['"]/g),
      ].map(match => match[1]);
      // A pure :title-like placeholder is user content, not UI text.
      const missing = [...new Set(messages)].filter(key =>
        !/^:[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) &&
        (!lines[key] || lines[key] === key),
      );
      expect(missing, 'Untranslated UI keys in ' + filename).toEqual([]);
    }
  });

  it('renders localized checkout action and validation messages', () => {
    const messages = [
      "Enter your contact details to complete checkout.",
      "Enter a valid phone number, including its country code.",
      "Could not start checkout. Please try again.",
      "Complete payment on the secure payment page. Receipt by email; refunds are decided by the creator.",
      "Pay now",
      "Starting checkout...",
      "Continue for free",
      "Checkout unavailable"
    ];
    render(<>{messages.map(message => <span key={message}><Trans message={message} /></span>)}</>);
    for (const message of messages) {
      expect(lines[message]).toBeTruthy();
      expect(lines[message]).not.toBe(message);
      expect(screen.getByText(lines[message])).toBeTruthy();
    }
  });

  it('preserves each named interpolation placeholder', () => {
    for (const [source, translation] of Object.entries(lines)) {
      const parameters = (value: string) =>
        [...value.matchAll(/:[a-zA-Z_][a-zA-Z0-9_]*/g)]
          .map(match => match[0]).sort();
      expect(parameters(translation), source).toEqual(parameters(source));
    }
  });

  it('covers messages used by the actual storefront, product, service and builder components', () => {
    const cases: Record<string, string[]> = {
      'resources/client/short-links/renderers/biolink-renderer/creator-profile-layout.tsx': ['Products', 'Services'],
      'resources/client/digital-products/public/digital-product-public-pages.tsx': ['Overview', 'Get for free'],
      'resources/client/services/public/public-service-page.tsx': ['Back to services', 'Request a quote'],
      'resources/client/dashboard/stores/store-editor/store-editor-page.tsx': ['Appearance', 'Save changes'],
      'resources/client/dashboard/services/service-form-page.tsx': ['Create a service', 'Publish service'],
    };

    for (const [path, keys] of Object.entries(cases)) {
      const source = readFileSync(resolve(path), 'utf8');
      for (const key of keys) {
        expect(source).toContain(`message="${key}"`);
        expect(lines[key], `Missing Amharic UI translation for ${path}: ${key}`).toBeTruthy();
      }
    }
  });
});
