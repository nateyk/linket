import {Buffer} from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {expect, test, type Page, type TestInfo} from '@playwright/test';
import {observeColdPublicBuyer} from './fixtures/cold-public-buyer';

/**
 * SF-12 read-only public storefront acceptance on a disposable test instance.
 *
 * Example:
 * LINKET_ISOLATED_E2E=1 APP_ENV=testing DB_DATABASE=belink_test \
 * E2E_NO_SERVER=1 E2E_BASE_URL=http://127.0.0.1:8081 \
 * npx playwright test tests/e2e/storefront-public-responsive-a11y.spec.ts
 *
 * A seeded buyer fixture is required. These tests never create a purchase,
 * mutate a store or submit an inquiry. They are not native 200% browser zoom
 * tests; a separate human toolbar-zoom and screen-reader review is required.
 */
const baseUrl = process.env.E2E_BASE_URL ?? '';
const isolated =
  process.env.LINKET_ISOLATED_E2E === '1' &&
  process.env.APP_ENV === 'testing' &&
  (process.env.DB_DATABASE ?? '').toLowerCase().includes('test') &&
  /^https?:\/\/(127\.0\.0\.1|localhost|linket\.ddev\.site)(:\d+)?\/?$/.test(baseUrl);

type PublicFixture = {
  database: string;
  store_slug: string;
  product_url: string;
  product_title: string;
};

function loadFixture(): PublicFixture {
  const file = path.resolve('storage/app/e2e/buyer-fixture.json');
  expect(fs.existsSync(file), 'Seed buyer E2E data before running SF-12').toBe(true);
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as PublicFixture;
  expect(data.database.toLowerCase()).toContain('test');
  expect(data.store_slug).toBeTruthy();
  expect(data.product_title).toBeTruthy();
  expect(new URL(data.product_url, baseUrl).origin).toBe(new URL(baseUrl).origin);
  return data;
}

const widths = [
  {width: 320, height: 900, name: 'reflow 320'},
  {width: 360, height: 800, name: 'mobile 360'},
  {width: 375, height: 812, name: 'mobile 375'},
  {width: 430, height: 932, name: 'mobile 430'},
  {width: 768, height: 1024, name: 'tablet 768'},
  {width: 1024, height: 768, name: 'tablet 1024'},
  {width: 1440, height: 900, name: 'desktop 1440'},
] as const;

async function captureAndCheckReflow(
  page: Page,
  info: TestInfo,
  label: string,
) {
  const overflow = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
  if (overflow > 1) {
    const offenders = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll<HTMLElement>('body *')]
        .map(element => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            right: Math.round(rect.right),
            className: typeof element.className === 'string'
              ? element.className.slice(0, 100) : '',
          };
        })
        .filter(x => x.right > width + 1)
        .slice(0, 12);
    });
    console.log('SF12_OVERFLOW', JSON.stringify({label, overflow, offenders}));
  }
  const file = info.outputPath(`sf12-${label}.png`);
  await page.screenshot({path: file, fullPage: true});
  await info.attach(label, {path: file, contentType: 'image/png'});
  expect(overflow, `${label}: horizontal overflow in published UI`).toBeLessThanOrEqual(1);
}

async function checkMobileCatalogHeader(page: Page) {
  const header = page.getByTestId('mobile-catalog-heading').filter({visible: true});
  const share = header.getByRole('button', {name: 'Share'});
  await expect(share).toBeVisible();
  const metrics = await share.evaluate(button => {
    const row = button.parentElement!;
    const avatar = row.querySelector('[data-slot="avatar"]')!;
    const name = row.querySelector<HTMLElement>('p[title]')!;
    const actionBounds = button.getBoundingClientRect();
    const nameBounds = name.getBoundingClientRect();
    const avatarBounds = avatar.getBoundingClientRect();
    return {
      width: actionBounds.width,
      height: actionBounds.height,
      avatarRight: avatarBounds.right,
      nameLeft: nameBounds.left,
      nameRight: nameBounds.right,
      shareLeft: actionBounds.left,
      shareRight: actionBounds.right,
      viewportWidth: document.documentElement.clientWidth,
      textColor: getComputedStyle(row).color,
      shareColor: getComputedStyle(button).color,
      shadow: getComputedStyle(button).boxShadow,
    };
  });
  expect(metrics.width).toBeGreaterThanOrEqual(44);
  expect(metrics.height).toBeGreaterThanOrEqual(44);
  expect(metrics.avatarRight).toBeLessThanOrEqual(metrics.nameLeft + 1);
  expect(metrics.nameRight).toBeLessThanOrEqual(metrics.shareLeft + 1);
  expect(metrics.shareRight).toBeLessThanOrEqual(metrics.viewportWidth);
  expect(metrics.shareColor).toBe(metrics.textColor);
  expect(metrics.shadow).toBe('none');
}

test.describe('SF-12 parallel public buyer startup', () => {
  test.skip(!isolated, 'Requires loopback / DDEV server and disposable test DB');
  test.use({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    reducedMotion: 'reduce',
  });
  test.setTimeout(90_000);

  for (const kind of ['storefront', 'product', 'service'] as const) {
    test(`cold ${kind} starts its exact renderer before the buyer shell finishes`, async ({page}) => {
      test.skip(kind === 'service' && !process.env.LINKET_E2E_PUBLIC_SERVICE_URL, 'Requires the isolated service fixture');
      const fixture = loadFixture();
      const route = kind === 'storefront'
        ? `/${fixture.store_slug}`
        : kind === 'product' ? fixture.product_url : process.env.LINKET_E2E_PUBLIC_SERVICE_URL!;
      expect(new URL(route, baseUrl).origin).toBe(new URL(baseUrl).origin);
      await page.setViewportSize({width: 390, height: 844});
      const entryMatcher = new RegExp(`/build/assets/public-${kind}-entry-page-[^/]+\\.jsimport {Buffer} from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {expect, test, type Page, type TestInfo} from '@playwright/test';
import {observeColdPublicBuyer} from './fixtures/cold-public-buyer';

/**
 * SF-12 read-only public storefront acceptance on a disposable test instance.
 *
 * Example:
 * LINKET_ISOLATED_E2E=1 APP_ENV=testing DB_DATABASE=belink_test \
 * E2E_NO_SERVER=1 E2E_BASE_URL=http://127.0.0.1:8081 \
 * npx playwright test tests/e2e/storefront-public-responsive-a11y.spec.ts
 *
 * A seeded buyer fixture is required. These tests never create a purchase,
 * mutate a store or submit an inquiry. They are not native 200% browser zoom
 * tests; a separate human toolbar-zoom and screen-reader review is required.
 */
const baseUrl = process.env.E2E_BASE_URL ?? '';
const isolated =
  process.env.LINKET_ISOLATED_E2E === '1' &&
  process.env.APP_ENV === 'testing' &&
  (process.env.DB_DATABASE ?? '').toLowerCase().includes('test') &&
  /^https?:\/\/(127\.0\.0\.1|localhost|linket\.ddev\.site)(:\d+)?\/?$/.test(baseUrl);

type PublicFixture = {
  database: string;
  store_slug: string;
  product_url: string;
  product_title: string;
};

function loadFixture(): PublicFixture {
  const file = path.resolve('storage/app/e2e/buyer-fixture.json');
  expect(fs.existsSync(file), 'Seed buyer E2E data before running SF-12').toBe(true);
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as PublicFixture;
  expect(data.database.toLowerCase()).toContain('test');
  expect(data.store_slug).toBeTruthy();
  expect(data.product_title).toBeTruthy();
  expect(new URL(data.product_url, baseUrl).origin).toBe(new URL(baseUrl).origin);
  return data;
}

const widths = [
  {width: 320, height: 900, name: 'reflow 320'},
  {width: 360, height: 800, name: 'mobile 360'},
  {width: 375, height: 812, name: 'mobile 375'},
  {width: 430, height: 932, name: 'mobile 430'},
  {width: 768, height: 1024, name: 'tablet 768'},
  {width: 1024, height: 768, name: 'tablet 1024'},
  {width: 1440, height: 900, name: 'desktop 1440'},
] as const;

async function captureAndCheckReflow(
  page: Page,
  info: TestInfo,
  label: string,
) {
  const overflow = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
  if (overflow > 1) {
    const offenders = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll<HTMLElement>('body *')]
        .map(element => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            right: Math.round(rect.right),
            className: typeof element.className === 'string'
              ? element.className.slice(0, 100) : '',
          };
        })
        .filter(x => x.right > width + 1)
        .slice(0, 12);
    });
    console.log('SF12_OVERFLOW', JSON.stringify({label, overflow, offenders}));
  }
  const file = info.outputPath(`sf12-${label}.png`);
  await page.screenshot({path: file, fullPage: true});
  await info.attach(label, {path: file, contentType: 'image/png'});
  expect(overflow, `${label}: horizontal overflow in published UI`).toBeLessThanOrEqual(1);
}

async function checkMobileCatalogHeader(page: Page) {
  const header = page.getByTestId('mobile-catalog-heading').filter({visible: true});
  const share = header.getByRole('button', {name: 'Share'});
  await expect(share).toBeVisible();
  const metrics = await share.evaluate(button => {
    const row = button.parentElement!;
    const avatar = row.querySelector('[data-slot="avatar"]')!;
    const name = row.querySelector<HTMLElement>('p[title]')!;
    const actionBounds = button.getBoundingClientRect();
    const nameBounds = name.getBoundingClientRect();
    const avatarBounds = avatar.getBoundingClientRect();
    return {
      width: actionBounds.width,
      height: actionBounds.height,
      avatarRight: avatarBounds.right,
      nameLeft: nameBounds.left,
      nameRight: nameBounds.right,
      shareLeft: actionBounds.left,
      shareRight: actionBounds.right,
      viewportWidth: document.documentElement.clientWidth,
      textColor: getComputedStyle(row).color,
      shareColor: getComputedStyle(button).color,
      shadow: getComputedStyle(button).boxShadow,
    };
  });
  expect(metrics.width).toBeGreaterThanOrEqual(44);
  expect(metrics.height).toBeGreaterThanOrEqual(44);
  expect(metrics.avatarRight).toBeLessThanOrEqual(metrics.nameLeft + 1);
  expect(metrics.nameRight).toBeLessThanOrEqual(metrics.shareLeft + 1);
  expect(metrics.shareRight).toBeLessThanOrEqual(metrics.viewportWidth);
  expect(metrics.shareColor).toBe(metrics.textColor);
  expect(metrics.shadow).toBe('none');
}

);
      const shellMatcher = /\/build\/assets\/public-buyer-app-[^/]+\.js$/;
      const otherKinds = ['storefront', 'product', 'service'].filter(item => item !== kind);
      const unrelated = new RegExp(`/build/assets/(?:full-application|app-router|linkeable-renderer|${otherKinds.map(item => `public-${item}-entry-page`).join('|')})-[^/]+\\.jsimport {Buffer} from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {expect, test, type Page, type TestInfo} from '@playwright/test';
import {observeColdPublicBuyer} from './fixtures/cold-public-buyer';

/**
 * SF-12 read-only public storefront acceptance on a disposable test instance.
 *
 * Example:
 * LINKET_ISOLATED_E2E=1 APP_ENV=testing DB_DATABASE=belink_test \
 * E2E_NO_SERVER=1 E2E_BASE_URL=http://127.0.0.1:8081 \
 * npx playwright test tests/e2e/storefront-public-responsive-a11y.spec.ts
 *
 * A seeded buyer fixture is required. These tests never create a purchase,
 * mutate a store or submit an inquiry. They are not native 200% browser zoom
 * tests; a separate human toolbar-zoom and screen-reader review is required.
 */
const baseUrl = process.env.E2E_BASE_URL ?? '';
const isolated =
  process.env.LINKET_ISOLATED_E2E === '1' &&
  process.env.APP_ENV === 'testing' &&
  (process.env.DB_DATABASE ?? '').toLowerCase().includes('test') &&
  /^https?:\/\/(127\.0\.0\.1|localhost|linket\.ddev\.site)(:\d+)?\/?$/.test(baseUrl);

type PublicFixture = {
  database: string;
  store_slug: string;
  product_url: string;
  product_title: string;
};

function loadFixture(): PublicFixture {
  const file = path.resolve('storage/app/e2e/buyer-fixture.json');
  expect(fs.existsSync(file), 'Seed buyer E2E data before running SF-12').toBe(true);
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as PublicFixture;
  expect(data.database.toLowerCase()).toContain('test');
  expect(data.store_slug).toBeTruthy();
  expect(data.product_title).toBeTruthy();
  expect(new URL(data.product_url, baseUrl).origin).toBe(new URL(baseUrl).origin);
  return data;
}

const widths = [
  {width: 320, height: 900, name: 'reflow 320'},
  {width: 360, height: 800, name: 'mobile 360'},
  {width: 375, height: 812, name: 'mobile 375'},
  {width: 430, height: 932, name: 'mobile 430'},
  {width: 768, height: 1024, name: 'tablet 768'},
  {width: 1024, height: 768, name: 'tablet 1024'},
  {width: 1440, height: 900, name: 'desktop 1440'},
] as const;

async function captureAndCheckReflow(
  page: Page,
  info: TestInfo,
  label: string,
) {
  const overflow = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
  if (overflow > 1) {
    const offenders = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll<HTMLElement>('body *')]
        .map(element => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            right: Math.round(rect.right),
            className: typeof element.className === 'string'
              ? element.className.slice(0, 100) : '',
          };
        })
        .filter(x => x.right > width + 1)
        .slice(0, 12);
    });
    console.log('SF12_OVERFLOW', JSON.stringify({label, overflow, offenders}));
  }
  const file = info.outputPath(`sf12-${label}.png`);
  await page.screenshot({path: file, fullPage: true});
  await info.attach(label, {path: file, contentType: 'image/png'});
  expect(overflow, `${label}: horizontal overflow in published UI`).toBeLessThanOrEqual(1);
}

async function checkMobileCatalogHeader(page: Page) {
  const header = page.getByTestId('mobile-catalog-heading').filter({visible: true});
  const share = header.getByRole('button', {name: 'Share'});
  await expect(share).toBeVisible();
  const metrics = await share.evaluate(button => {
    const row = button.parentElement!;
    const avatar = row.querySelector('[data-slot="avatar"]')!;
    const name = row.querySelector<HTMLElement>('p[title]')!;
    const actionBounds = button.getBoundingClientRect();
    const nameBounds = name.getBoundingClientRect();
    const avatarBounds = avatar.getBoundingClientRect();
    return {
      width: actionBounds.width,
      height: actionBounds.height,
      avatarRight: avatarBounds.right,
      nameLeft: nameBounds.left,
      nameRight: nameBounds.right,
      shareLeft: actionBounds.left,
      shareRight: actionBounds.right,
      viewportWidth: document.documentElement.clientWidth,
      textColor: getComputedStyle(row).color,
      shareColor: getComputedStyle(button).color,
      shadow: getComputedStyle(button).boxShadow,
    };
  });
  expect(metrics.width).toBeGreaterThanOrEqual(44);
  expect(metrics.height).toBeGreaterThanOrEqual(44);
  expect(metrics.avatarRight).toBeLessThanOrEqual(metrics.nameLeft + 1);
  expect(metrics.nameRight).toBeLessThanOrEqual(metrics.shareLeft + 1);
  expect(metrics.shareRight).toBeLessThanOrEqual(metrics.viewportWidth);
  expect(metrics.shareColor).toBe(metrics.textColor);
  expect(metrics.shadow).toBe('none');
}

);
      const observation = await observeColdPublicBuyer(page, unrelated);
      let releaseShell!: () => void;
      const shellGate = new Promise<void>(resolve => { releaseShell = resolve; });
      let shellBlocked = false;
      await page.route(shellMatcher, async intercepted => {
        shellBlocked = true;
        await shellGate;
        await intercepted.continue();
      });
      try {
        const requestedRenderer = page.waitForRequest(entryMatcher, {timeout: 15000});
        const started = Date.now();
        await page.goto(route, {waitUntil: 'commit'});
        await requestedRenderer;
        await expect.poll(() => shellBlocked, {timeout: 15000}).toBe(true);
        console.log('PUBLIC_BUYER_PARALLEL_ENTRY', JSON.stringify({kind, rendererRequestedMs: Date.now() - started}));
        releaseShell();
        if (kind === 'product') {
          await expect(page.getByRole('heading', {level: 1, name: fixture.product_title})).toBeVisible({timeout: 30000});
        } else if (kind === 'service') {
          await expect(page.getByRole('heading', {level: 1, name: /Brand Identity Service/})).toBeVisible({timeout: 30000});
        } else {
          await expect(page.getByRole('heading', {level: 1})).toBeVisible({timeout: 30000});
          await expect(page.getByRole('button', {name: 'Profile', exact: true})).toHaveAttribute('aria-pressed', 'true');
        }
        observation.assertNoUnrelatedRequests();
      } finally {
        releaseShell();
        await page.unroute(shellMatcher);
        await observation.dispose();
      }
    });
  }
});

test.describe('SF-12 published storefront and product responsive evidence', () => {
  test.skip(!isolated, 'Requires loopback / DDEV server and disposable test DB');
  test.use({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    reducedMotion: 'reduce',
  });
  test.setTimeout(90_000);

  for (const size of widths) {
    test(`${size.name}: store and product remain readable without horizontal overflow`, async ({page}, info) => {
      const fixture = loadFixture();
      await page.setViewportSize({width: size.width, height: size.height});

      const storeResponse = await page.goto(`/${fixture.store_slug}`);
      expect(storeResponse?.ok()).toBe(true);
      // Public mobile links now open Profile. Continue into Products to
      // preserve the catalog and product-detail visual acceptance coverage.
      if (size.width < 896) {
        const profile = page.getByRole('button', {name:'Profile', exact:true});
        await expect(profile).toHaveAttribute('aria-pressed', 'true');
        await page.getByRole('button', {name:'Products', exact:true}).click();
      }
      await expect(
        page.getByRole('heading', {level: 3, name: fixture.product_title})
          .filter({visible: true}).first(),
      ).toBeVisible({timeout: 30000});
      if (size.width <= 430) await checkMobileCatalogHeader(page);
      await captureAndCheckReflow(page, info, `store-${size.width}`);

      const productResponse = await page.goto(fixture.product_url);
      expect(productResponse?.ok()).toBe(true);
      const title = page.getByRole('heading', {name: fixture.product_title, level: 1});
      await expect(title).toBeVisible({timeout: 30000});
      const titleWrap = await title.evaluate(element => getComputedStyle(element).overflowWrap);
      expect(titleWrap, 'Product title must support long text reflow').toMatch(/^(anywhere|break-word)$/);
      const typeBadge = page.locator('[data-slot="product-type-badge"]');
      await expect(typeBadge).toBeVisible();
      const gallery = page.locator('[data-slot="product-gallery"]');
      if (await gallery.count()) {
        const coverBounds = await gallery.boundingBox();
        const badgeBounds = await typeBadge.boundingBox();
        expect(coverBounds).toBeTruthy();
        expect(badgeBounds).toBeTruthy();
        expect(badgeBounds!.y, 'Product type must never obscure the cover').toBeGreaterThanOrEqual(
          coverBounds!.y + coverBounds!.height - 1,
        );
      }
      await captureAndCheckReflow(page, info, `product-${size.width}`);
    });
  }

  for (const variant of ['light', 'dark'] as const) {
    test(`320px ${variant} storefront: mobile creator identity and share stay in bounds with a long name`, async ({page}) => {
      test.skip(!process.env.LINKET_E2E_PUBLIC_SERVICE_URL, 'Requires the saved SF-12 Appearance seed');
      await page.setViewportSize({width: 320, height: 900});
      expect((await page.goto(`/sf12-appearance-${variant}`))?.ok()).toBe(true);
      await page.getByRole('button', {name:'Products', exact:true}).click();
      await checkMobileCatalogHeader(page);

      // Stress the live rendered row using a temporary synthetic label only.
      // This does not change the saved creator profile or issue a request.
      const header = page.getByTestId('mobile-catalog-heading').filter({visible: true});
      const name = header.locator('p[title]');
      const nameLayout = await name.evaluate(element => {
        const original = element.textContent;
        try {
          element.textContent = 'LongCreatorIdentityWithoutSpaces'.repeat(5);
          const css = getComputedStyle(element);
          const share = element.parentElement!.nextElementSibling!;
          return {
            clipped: element.scrollWidth > element.clientWidth,
            ellipsis: css.textOverflow,
            nameRight: element.getBoundingClientRect().right,
            shareLeft: share.getBoundingClientRect().left,
            viewportOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        } finally {
          element.textContent = original;
        }
      });
      expect(nameLayout.clipped).toBe(true);
      expect(nameLayout.ellipsis).toBe('ellipsis');
      expect(nameLayout.nameRight).toBeLessThanOrEqual(nameLayout.shareLeft + 1);
      expect(nameLayout.viewportOverflow).toBeLessThanOrEqual(1);
      const share = header.getByRole('button', {name: 'Share'});
      await share.focus();
      await expect(share).toBeFocused();
    });
  }


  test('mobile profile opens independently of slow catalog and reuses one product response across rapid tab switches', async ({page}) => {
    const fixture = loadFixture();
    await page.setViewportSize({width:390,height:844});
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', {cacheDisabled:true});
    await cdp.send('Network.emulateNetworkConditions', {
      offline:false, latency:120, downloadThroughput:240*1024, uploadThroughput:90*1024,
    });
    let requests = 0;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/v1/public/stores/*/digital-products', async route => {
      requests++;
      await hold;
      await route.continue();
    });
    const profile = page.getByRole('button',{name:'Profile',exact:true});
    const products = page.getByRole('button',{name:'Products',exact:true});
    const product = page.getByRole('heading',{name:fixture.product_title,level:3});
    try {
      await page.goto(`/${fixture.store_slug}`, {waitUntil:'commit'});
      await expect(profile).toHaveAttribute('aria-pressed','true',{timeout:30000});
      await expect(page.getByRole('heading',{level:1})).toBeVisible();
      await expect(page.getByTestId('creator-desktop-layout').locator(':scope > *')).toHaveCount(0);
      await expect(product).toHaveCount(0);
      const profileReadyMs = await page.evaluate(() => Math.round(performance.now()));
      await products.click();
      await expect(products).toHaveAttribute('aria-pressed','true');
      await expect.poll(() => requests).toBe(1);
      await expect(page.locator('[data-slot="storefront-card-skeleton"]').first()).toBeVisible();
      const switchStart = await page.evaluate(() => performance.now());
      release();
      await expect(product).toBeVisible({timeout:30000});
      const productReadyMs = await page.evaluate(start => Math.round(performance.now()-start), switchStart);
      await profile.click();
      await expect(profile).toHaveAttribute('aria-pressed','true');
      const repeatStart = await page.evaluate(() => performance.now());
      await products.click();
      await expect(product).toBeVisible();
      const repeatMs = await page.evaluate(start => Math.round(performance.now()-start), repeatStart);
      expect(requests).toBe(1);
      console.log('PUBLIC_STOREFRONT_PROFILE_FIRST', JSON.stringify({width:390,latencyMs:120,downloadKiBps:240,profileReadyMs,productReadyMs,repeatMs,requests}));
    } finally {
      release();
      await cdp.detach();
    }
  });

  test('explicit product deep link still opens catalog and resizing mounts only the visible layout', async ({page}) => {
    const fixture = loadFixture();
    await page.setViewportSize({width:390,height:844});
    await page.goto(`/${fixture.store_slug}?section=products`);
    await expect(page.getByRole('button',{name:'Products',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByRole('heading',{name:fixture.product_title,level:3})).toBeVisible();
    await page.setViewportSize({width:1440,height:900});
    await expect(page.getByRole('heading',{name:fixture.product_title,level:3})).toBeVisible();
    await expect(page.getByTestId('mobile-catalog-heading')).toHaveCount(0);
    await expect(page.getByRole('heading',{level:1})).toBeVisible();
  });

  test('keyboard focus reaches the published product action without submitting checkout', async ({page}) => {
    const fixture = loadFixture();
    await page.setViewportSize({width: 360, height: 800});
    await page.goto(fixture.product_url);
    await expect(page.getByRole('heading', {name: fixture.product_title, level: 1})).toBeVisible();

    const action = page.getByRole('button', {name: /Buy now|Get for free|Temporarily unavailable/i}).first();
    await expect(action).toBeVisible();
    if (await action.isEnabled()) {
      await action.focus();
      await expect(action).toBeFocused();
    }
  });
});

/**
 * A published service page is optional until an isolated service fixture is
 * seeded. Keep this read-only and independent of service inquiry submission.
 */
test.describe('SF-12 optional public service page evidence', () => {
  const serviceUrl = process.env.LINKET_E2E_PUBLIC_SERVICE_URL;
  test.skip(!isolated || !serviceUrl, 'Requires isolated public service fixture URL');
  test.use({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    reducedMotion: 'reduce',
  });

  test('real Amharic UI renders on the published storefront, product and service routes', async ({page}, info) => {
    const fixture = loadFixture();
    await page.setViewportSize({width: 375, height: 812});

    const storefront = new URL(`/${fixture.store_slug}`, baseUrl);
    storefront.searchParams.set('lang', 'am');
    expect((await page.goto(storefront.toString()))?.ok()).toBe(true);
    await expect(page.locator('html')).toHaveAttribute('lang', 'am');
    const productsTab = page.getByRole('button', {name: 'ምርቶች', exact: true});
    await expect(productsTab).toBeVisible();
    await expect(productsTab).toHaveAttribute('aria-pressed', 'false');
    await productsTab.click();
    await expect(productsTab).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('ምርቶች', {exact: true}).filter({visible: true}).first()).toBeVisible();
    const storeScreenshot = info.outputPath('sf12-amharic-published-store.png');
    await page.screenshot({path: storeScreenshot, fullPage: true});
    await info.attach('amharic-published-store', {path: storeScreenshot, contentType: 'image/png'});

    const product = new URL(fixture.product_url, baseUrl);
    product.searchParams.set('lang', 'am');
    expect((await page.goto(product.toString()))?.ok()).toBe(true);
    await expect(page.locator('html')).toHaveAttribute('lang', 'am');
    await expect(page.getByRole('tab', {name: 'አጠቃላይ እይታ'})).toBeVisible();
    await expect(page.getByRole('tablist', {name: 'የምርቱ መረጃ'})).toBeVisible();
    const productScreenshot = info.outputPath('sf12-amharic-published-product.png');
    await page.screenshot({path: productScreenshot, fullPage: true});
    await info.attach('amharic-published-product', {path: productScreenshot, contentType: 'image/png'});

    const service = new URL(serviceUrl!, baseUrl);
    expect(service.origin).toBe(new URL(baseUrl).origin);
    service.searchParams.set('lang', 'am');
    expect((await page.goto(service.toString()))?.ok()).toBe(true);
    await expect(page.locator('html')).toHaveAttribute('lang', 'am');
    await expect(page.getByRole('link', {name: 'ወደ አገልግሎቶች ተመለስ'})).toBeVisible();
    await expect(page.getByRole('tablist', {name: 'ጥቅሎች'})).toBeVisible();
    await expect(page.getByRole('button', {name: 'ይህን ጥቅል ይጠይቁ'})).toBeVisible();

    // No checkout, mutation or inquiry submission. Content can remain the
    // creator's own English text; the test asserts translated UI chrome.
    const serviceScreenshot = info.outputPath('sf12-amharic-published-service.png');
    await page.screenshot({path: serviceScreenshot, fullPage: true});
    await info.attach('amharic-published-service', {path: serviceScreenshot, contentType: 'image/png'});
  });

  test('cold mobile storefront and published service render without unrelated route chunks', async ({page}) => {
    const fixture = loadFixture();
    await page.setViewportSize({width: 390, height: 844});
    const storeLoad = await observeColdPublicBuyer(page, /\/build\/assets\/(?:full-application|app-router|linkeable-renderer|public-product-entry-page|public-service-entry-page)-[^/]+\.js$/);
    try {
      await page.goto(`/${fixture.store_slug}`, {waitUntil: 'commit'});
      await expect(page.getByRole('button', {name:'Profile', exact:true})).toHaveAttribute('aria-pressed','true', {timeout: 15000});
      await page.getByRole('button', {name:'Products', exact:true}).click();
      await expect(page.getByRole('heading', {name: fixture.product_title}).filter({visible: true}).first()).toBeVisible({timeout: 15000});
      storeLoad.assertNoUnrelatedRequests();
    } finally {
      await storeLoad.dispose();
    }
    const serviceRoute = new URL(serviceUrl!, baseUrl);
    expect(serviceRoute.origin).toBe(new URL(baseUrl).origin);
    expect(serviceRoute.pathname).toContain('/services/');
    const serviceLoad = await observeColdPublicBuyer(page, /\/build\/assets\/(?:full-application|app-router|linkeable-renderer|public-storefront-entry-page|public-product-entry-page)-[^/]+\.js$/);
    try {
      await page.goto(serviceRoute.href, {waitUntil: 'commit'});
      await expect(page.getByRole('heading', {name: /Brand Identity Service/, level: 1})).toBeVisible({timeout: 15000});
      await expect(page.getByRole('button', {name: /Request a quote|Request this package/i}).filter({visible: true}).first()).toBeVisible();
      serviceLoad.assertNoUnrelatedRequests();
    } finally {
      await serviceLoad.dispose();
    }
  });

  for (const size of widths) {
    test(`${size.name}: service details and packages reflow without clipping`, async ({page}, info) => {
      const route = new URL(serviceUrl!, baseUrl);
      expect(route.origin).toBe(new URL(baseUrl).origin);
      await page.setViewportSize({width: size.width, height: size.height});
      const response = await page.goto(route.toString());
      expect(response?.ok()).toBe(true);
      await expect(page.getByRole('heading', {level: 1})).toBeVisible();
      const packageTabs = page.getByRole('tablist', {name: 'Packages'});
      if (await packageTabs.count()) {
        await expect(packageTabs.getByRole('tab').first()).toBeVisible();

        // Page-wide overflow can pass while long labels spill over into
        // adjacent tiers. Measure each rendered text fragment inside its tab.
        const labelsOutsideTabs = await packageTabs.getByRole('tab').evaluateAll(tabs =>
          tabs.map(tab => {
            const bounds = tab.getBoundingClientRect();
            const text = document.createRange();
            text.selectNodeContents(tab);
            return Array.from(text.getClientRects()).some(
              fragment => fragment.left < bounds.left - 1 || fragment.right > bounds.right + 1,
            );
          }),
        );
        expect(labelsOutsideTabs, 'Tier labels must not bleed into adjacent tabs').not.toContain(true);
      }
      await captureAndCheckReflow(page, info, `service-${size.width}`);
    });
  }
  test('mobile package tabs and quote dialog work by keyboard without sending an inquiry', async ({page}) => {
    const route = new URL(serviceUrl!, baseUrl);
    expect(route.origin).toBe(new URL(baseUrl).origin);
    await page.setViewportSize({width: 375, height: 812});
    await page.goto(route.toString());

    const list = page.getByRole('tablist', {name: 'Packages'});
    const tabs = list.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    const secondTab = tabs.nth(1);
    const restingBackground = await secondTab.evaluate(tab => getComputedStyle(tab).backgroundColor);
    await secondTab.hover();
    await expect.poll(() => secondTab.evaluate(tab => getComputedStyle(tab).backgroundColor)).not.toBe(restingBackground);
    await tabs.nth(0).focus();
    await expect(tabs.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    // Base UI tabs support manual activation: arrow keys move focus, then
    // Enter or Space selects the focused package and announces aria-selected.
    await page.keyboard.press('Enter');
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => secondTab.evaluate(tab => getComputedStyle(tab, '::after').opacity)).toBe('1');

    // Opening and dismissing a quote is safe; submitting an inquiry is not.
    const request = page.getByRole('button', {name: 'Request this package'});
    await expect(request).toBeVisible();
    await request.press('Enter');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Standard');
    await expect(dialog.getByRole('textbox', {name: 'Name'})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });


  test('inquiry errors are announced and linked to each invalid field without posting', async ({page}) => {
    const route = new URL(serviceUrl!, baseUrl);
    expect(route.origin).toBe(new URL(baseUrl).origin);
    await page.setViewportSize({width: 375, height: 812});
    await page.goto(route.toString());

    const trigger = page.getByRole('button', {name: 'Request this package'});
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', {name: 'Send inquiry'}).click();

    for (const label of ['Name', 'Email', 'Message']) {
      const field = dialog.getByRole('textbox', {name: label});
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      const describedBy = await field.getAttribute('aria-describedby');
      expect(describedBy, `${label} must reference an error description`).toBeTruthy();
      const error = dialog.locator(`[id="${describedBy}"]`);
      await expect(error).toBeVisible();
      await expect(error).toHaveAttribute('role', 'alert');
      await expect(error).not.toBeEmpty();
    }

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test('published seller email contact is an accessible, focusable 44px target', async ({page}) => {
    const route = new URL(serviceUrl!, baseUrl);
    expect(route.origin).toBe(new URL(baseUrl).origin);
    await page.setViewportSize({width: 375, height: 812});
    await page.goto(route.toString());

    const contact = page.getByRole('link', {name: 'Email creator'});
    await expect(contact).toBeVisible();
    await expect(contact).toHaveAttribute('href', 'mailto:qa-creator@example.test');
    await expect(contact).not.toHaveAttribute('target', '_blank');
    await contact.focus();
    await expect(contact).toBeFocused();
    const bounds = await contact.boundingBox();
    expect(bounds, 'Seller contact link must have a rendered target').not.toBeNull();
    expect(bounds!.height, 'Seller contact touch target height').toBeGreaterThanOrEqual(44);
    expect(bounds!.width, 'Seller contact touch target width').toBeGreaterThanOrEqual(44);
  });

  test('attach system light/dark preference snapshots and theme tokens for human contrast review', async ({page}, info) => {
    const route = new URL(serviceUrl!, baseUrl);
    expect(route.origin).toBe(new URL(baseUrl).origin);
    await page.setViewportSize({width: 375, height: 812});

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({colorScheme, reducedMotion: 'reduce'});
      await page.goto(route.toString());
      await expect(page.getByRole('heading', {level: 1})).toBeVisible();
      const file = info.outputPath(`sf12-system-${colorScheme}-service-375.png`);
      await page.screenshot({path: file, fullPage: true});
      await info.attach(`system-${colorScheme}-service`, {
        path: file,
        contentType: 'image/png',
      });

      // Diagnostics only: a system color-scheme preference does not override
      // a creator's stored Appearance and is NOT a WCAG contrast certification.
      const colors = await page.evaluate(() => {
        const painted =
          document.querySelector<HTMLElement>('[style*="--biolink-text"]') ??
          document.documentElement;
        const css = getComputedStyle(painted);
        return {
          declaredColorScheme: matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light',
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          text: css.getPropertyValue('--biolink-text').trim(),
          mutedText: css.getPropertyValue('--biolink-muted-text').trim(),
          surface: css.getPropertyValue('--biolink-surface').trim(),
          surfaceStrong: css.getPropertyValue('--biolink-surface-strong').trim(),
          border: css.getPropertyValue('--biolink-border').trim(),
        };
      });
      await info.attach(`system-${colorScheme}-tokens`, {
        body: Buffer.from(JSON.stringify(colors, null, 2)),
        contentType: 'application/json',
      });
      expect(colors.declaredColorScheme).toBe(colorScheme);
      expect(colors.reducedMotion).toBe(true);
    }
  });

});
