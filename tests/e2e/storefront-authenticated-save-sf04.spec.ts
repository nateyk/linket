import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import Color from 'colorjs.io';
import {expect, test, type Page, type TestInfo} from '@playwright/test';

/**
 * SF-04: exercise an ACTUAL authenticated creator's Appearance Save control
 * against an independent, anonymous published storefront in disposable MySQL.
 * Unlike preview-protocol tests, this executes the real UI and mutation.
 * Does not certify human review, native browser zoom, screen readers or deploy.
 */
const local = process.env.LINKET_ISOLATED_E2E === '1' &&
  process.env.APP_ENV === 'testing' &&
  process.env.DB_DATABASE === 'belink_test' &&
  process.env.E2E_BASE_URL === 'http://127.0.0.1:8081';

type Fixture = {store_id: number; slug: string};
const themeRootSelector = '[style*="--biolink-text"]';

function fixture(): Fixture {
  const file = path.resolve('storage/app/e2e/sf04-save-parity.json');
  expect(fs.existsSync(file), 'SF-04 fixture must be seeded locally').toBe(true);
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as Fixture;
  expect(data.slug).toBe('sf04-save-parity');
  expect(Number.isInteger(data.store_id)).toBe(true);
  return data;
}

async function readTextColor(page: Page) {
  const root = page.locator(themeRootSelector).first();
  await expect(root).toBeVisible();
  let color = '';
  await expect.poll(async () => {
    color = await root.evaluate(element =>
      getComputedStyle(element).getPropertyValue('--biolink-text').trim(),
    );
    return color;
  }).not.toBe('');
  return color;
}

function channels(cssColor: string) {
  return new Color(cssColor).to('srgb').coords as number[];
}

function isSameColor(a: string, b: string) {
  if (!a || !b) return false;
  return Math.max(...channels(a).map((value, i) =>
    Math.abs(value - channels(b)[i]),
  )) < 0.02;
}

async function attach(page: Page, info: TestInfo, name: string) {
  const file = info.outputPath(`sf04-${name}.png`);
  await page.screenshot({path: file, fullPage: true});
  await info.attach(name, {path: file, contentType: 'image/png'});
}

test('SF-04 logged-in Appearance Save survives reload and updates published page, not unsaved drafts', async ({browser, page}, info) => {
  test.skip(!local, 'Requires isolated loopback + disposable belink_test DB');
  test.setTimeout(120_000);

  const data = fixture();
  const visitorContext = await browser.newContext({viewport: {width: 390, height: 844}, baseURL: process.env.E2E_BASE_URL});
  const visitor = await visitorContext.newPage();
  const target = '#334155';

  try {
    const original = await visitor.goto(`/${data.slug}?section=products`);
    expect(original?.ok()).toBe(true);
    const savedBefore = await readTextColor(visitor);
    // Wait for asynchronous product data, not merely the theme root:
    // the original pre-Save screenshot could capture loading skeletons.
    await expect(visitor.getByText('E2E Buyer Digital Guide', {exact: true}).first()).toBeVisible();
    await attach(visitor, info, 'published-before');

    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/login');
    await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
    await page.getByRole('textbox', {name: 'Email Address'})
      .fill('e2e-buyer-creator@example.test');
    await page.getByRole('textbox', {name: 'Password'})
      .fill('E2eBuyerCreator!23');
    await page.getByRole('button', {name: 'Login', exact: true}).click();
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});

    await page.goto(`/dashboard/stores/${data.store_id}/appearance`);
    await expect(page.getByText('Customize your public storefront, products, and services.')).toHaveCount(0);
    await expect(page.getByText('Finish, corners, and shadow.')).toBeVisible();
    await page.getByRole('button', {name: 'Text', exact: true}).click();

    const textColor = page.getByRole('textbox', {name: 'Color'});
    await expect(textColor).toBeVisible();
    const save = page.getByRole('button', {name: 'Save changes', exact: true});
    await expect(save).toBeDisabled();

    const preview = page.frameLocator('iframe[title="Live preview of the store page on an iPhone 14 Pro"]');
    await expect(preview.locator(themeRootSelector).first()).toBeVisible();

    await textColor.fill(target);
    await textColor.press('Tab');
    await expect(save).toBeEnabled();

    await expect.poll(async () => isSameColor(await preview.locator(themeRootSelector).first()
      .evaluate(element => getComputedStyle(element).getPropertyValue('--biolink-text').trim()), target)).toBe(true);
    // A draft in the builder must not leak into the public page before Save.
    await visitor.reload();
    expect(isSameColor(await readTextColor(visitor), savedBefore)).toBe(true);
    await attach(page, info, 'authenticated-draft-preview');

    await save.click();
    await expect(page.getByRole('status').filter({hasText: 'Changes saved'})).toBeVisible();
    await expect(save).toBeDisabled();
    await visitor.reload();
    await expect.poll(async () => isSameColor(await readTextColor(visitor), target)).toBe(true);
    await expect(visitor.getByText('E2E Buyer Digital Guide', {exact: true}).first()).toBeVisible();
    await attach(visitor, info, 'published-after-save');

    await page.reload();
    await expect(page.getByText('Customize your public storefront, products, and services.')).toHaveCount(0);
    await expect(page.getByText('Finish, corners, and shadow.')).toBeVisible();
    await page.getByRole('button', {name: 'Text', exact: true}).click();
    await expect(page.getByRole('textbox', {name: 'Color'})).toHaveValue(target);
    await expect(page.getByRole('button', {name: 'Save changes', exact: true})).toBeDisabled();
    await attach(page, info, 'authenticated-reloaded');
  } finally {
    await visitorContext.close();
  }
});

/**
 * Genuine Amharic interface smoke test in the authenticated store builder.
 * This checks server-selected locale and rendered controls, not seller text.
 * No mutation or Save: the independent SF-04 test above covers persistence.
 */
test('SF-12 authenticated Appearance builder renders real Amharic controls', async ({page}, info) => {
  test.skip(!local, 'Requires isolated loopback + disposable belink_test DB');
  test.setTimeout(90_000);
  const data = fixture();

  await page.setViewportSize({width: 375, height: 812});
  await page.goto('/login');
  await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
  await page.getByRole('textbox', {name: 'Email Address'}).fill('e2e-buyer-creator@example.test');
  await page.getByRole('textbox', {name: 'Password'}).fill('E2eBuyerCreator!23');
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});

  await page.goto(`/dashboard/stores/${data.store_id}/appearance?lang=am`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'am');
  await expect(page.getByText('ገጽታ', {exact: true}).first()).toBeVisible();
  await expect(page.getByText('የሕዝብ መደብር ገጽዎን፣ ምርቶችዎን እና አገልግሎቶችዎን ያብጁ።')).toHaveCount(0);
  await expect(page.getByText('የገጽታ ዓይነት፣ የጠርዝ ቅርጽና ጥላ።')).toBeVisible();
  await expect(page.getByText('ዳራ', {exact: true}).first()).toBeVisible();
  await page.getByText('የመደብር ገጹን ፊደል ቅርጽና የጽሑፍ ቀለም ይምረጡ።').click();
  await expect(page.getByRole('textbox', {name: 'ቀለም'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'አስቀምጥ', exact: true})).toBeDisabled();

  await attach(page, info, 'amharic-authenticated-builder-mobile');
});

/** Real browser layout check; read-only against the existing isolated fixture. */
test('mobile preview drawer fits the entire device and restores focus', async ({page}, info) => {
  test.skip(!local, 'Requires isolated loopback + disposable belink_test DB');
  test.setTimeout(90_000);
  const data = fixture();
  await page.setViewportSize({width: 375, height: 812});
  await page.goto('/login');
  await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
  await page.getByRole('textbox', {name: 'Email Address'}).fill('e2e-buyer-creator@example.test');
  await page.getByRole('textbox', {name: 'Password'}).fill('E2eBuyerCreator!23');
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});
  const previewRequests: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (
      request.resourceType() === 'document' &&
      url.pathname === `/${data.slug}` &&
      url.searchParams.get('preview') === '1'
    ) {
      previewRequests.push(request.url());
    }
  });
  await page.goto(`/dashboard/stores/${data.store_id}/appearance`);
  const previewFrame = page.locator('iframe[title="Live preview of the store page on an iPhone 14 Pro"]');
  await expect(page.getByText('Finish, corners, and shadow.')).toBeVisible();
  await expect(previewFrame).toHaveCount(0);
  expect(previewRequests).toHaveLength(0);
  const header = page.locator('[data-slot="section-header"]');
  const opener = header.getByRole('button', {name: 'Preview', exact: true});
  const withdrawals = page.getByRole('navigation', {name: 'Mobile navigation'})
    .getByRole('link', {name: 'Withdrawals'});
  for (const [width, height] of [[320, 568], [360, 800], [375, 812], [430, 932], [768, 500]]) {
    await page.setViewportSize({width, height});
    await expect(withdrawals).toBeVisible();
    await expect(withdrawals.getByText('Withdraw', {exact: true})).toHaveCSS('white-space', 'nowrap');
    await expect(header.getByRole('button', {name: /^(Save|Save changes)$/})).toBeInViewport();
    await opener.click();
    const dialog = page.getByRole('dialog', {name: 'Live preview'});
    await expect(dialog).toBeVisible();
    await expect(previewFrame).toHaveCount(1);
    await expect.poll(() => previewRequests.length).toBe(1);
    const controls = dialog.locator('[data-phone-preview-controls]');
    await expect(controls).toBeAttached();
    const frame = controls.locator('..');
    await expect.poll(async () => {
      const box = await frame.boundingBox();
      const content = await dialog.boundingBox();
      if (!box || !content || box.width <= 0 || box.height <= 0 || content.height > height * 0.8) return false;
      return box.x >= content.x - 1 && box.x + box.width <= content.x + content.width + 1 &&
        box.y >= content.y - 1 && box.y + box.height <= Math.min(height, content.y + content.height) + 1;
    }).toBe(true);
    const close = dialog.getByRole('button', {name: 'Close preview'});
    // Wait for the drawer to settle; Chromium's transformed coordinates
    // can differ by a few millionths of a CSS pixel (e.g. 43.999992).
    // Keep the 44px target, normalizing only floating-point noise.
    await expect.poll(async () => {
      const target = await close.boundingBox();
      return target
        ? Math.round(Math.min(target.width, target.height) * 10_000) / 10_000
        : 0;
    }).toBeGreaterThanOrEqual(44);
    await attach(page, info, `mobile-preview-${width}x${height}`);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  }
  expect(previewRequests).toHaveLength(1);
  // Above lg, the retained mobile drawer is removed and the now-visible
  // desktop preview is the sole iframe.
  await page.setViewportSize({width: 1440, height: 900});
  await expect(previewFrame).toHaveCount(1);
  await expect(previewFrame).toBeVisible();
  await expect.poll(() => previewRequests.length).toBe(2);
});

/** The visible camera badge stays on the avatar edge; the touch target stays 44px. */
test('profile photo edit badge sits on the avatar edge at mobile and desktop widths', async ({page}, info) => {
  test.skip(!local, 'Requires isolated loopback + disposable belink_test DB');
  test.setTimeout(90_000);
  const data = fixture();
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/login');
  await page.getByRole('textbox', {name: 'Email Address'}).fill('e2e-buyer-creator@example.test');
  await page.getByRole('textbox', {name: 'Password'}).fill('E2eBuyerCreator!23');
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});
  await page.goto(`/dashboard/stores/${data.store_id}`);
  await page.getByRole('button', {name: 'Profile', exact: true}).click();
  const avatar = page.locator('[data-field-name="avatar_url"]');
  const photo = avatar.locator('img');
  const menu = avatar.getByRole('button', {name: 'Profile photo'});
  const icon = menu.locator('.lucide-camera');
  const badge = icon.locator('..');
  const coverMenu = page.locator('[data-field-name="cover_url"]')
    .getByRole('button', {name: 'Cover image'});
  await expect(coverMenu.locator('.lucide-camera')).toHaveCount(0);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({width, height: 900});
    await expect(photo).toBeVisible();
    await expect(icon).toBeVisible();
    await expect.poll(async () => {
      const [image, target, visible] = await Promise.all([
        photo.boundingBox(), menu.boundingBox(), badge.boundingBox(),
      ]);
      if (!image || !target || !visible) return false;
      const x = (visible.x + visible.width / 2 - image.x) / image.width;
      const y = (visible.y + visible.height / 2 - image.y) / image.height;
      return target.width >= 43.99 && target.height >= 43.99
        && visible.width <= image.width * 0.4
        && x >= 0.78 && x <= 1 && y >= 0.78 && y <= 1;
    }).toBe(true);
    await menu.click();
    await expect(page.getByRole('menuitem', {name: 'Replace'})).toBeVisible();
    await expect(page.getByRole('menuitem', {name: 'Remove'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem', {name: 'Replace'})).toHaveCount(0);
    await expect(menu).toBeFocused();
    await attach(page, info, `profile-avatar-${width}`);
  }
});


test('store settings fits mobile screens and displays the actual default domain', async ({page}, info) => {
  test.skip(!local, 'Requires isolated loopback + disposable belink_test DB');
  test.setTimeout(90_000);
  const data = fixture();
  await page.setViewportSize({width: 375, height: 812});
  await page.goto('/login');
  await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
  await page.getByRole('textbox', {name: 'Email Address'}).fill('e2e-buyer-creator@example.test');
  await page.getByRole('textbox', {name: 'Password'}).fill('E2eBuyerCreator!23');
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});
  await page.goto(`/dashboard/stores/${data.store_id}?lang=en`);
  await page.getByRole('button', {name: 'More actions', exact: true}).click();
  await page.getByRole('menuitem', {name: 'Settings', exact: true}).click();
  const dialog = page.getByRole('dialog', {name: 'Store settings'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('127.0.0.1:8081', {exact: true})).toBeVisible();
  await expect(dialog.getByText('All my domains (including default)', {exact: true})).toHaveCount(0);
  for (const width of [320, 375, 430]) {
    await page.setViewportSize({width, height: 812});
    await expect.poll(() => dialog.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const body = element.querySelector('[data-slot="dialog-body"]')!;
      return bounds.left >= 0 && bounds.right <= innerWidth + 1 && body.scrollWidth <= body.clientWidth + 1;
    })).toBe(true);
    const input = dialog.locator('input[placeholder="Storefront URL slug"]');
    await expect(input).toBeVisible();
    await expect(input).toHaveValue(data.slug);
    if (await input.isEnabled()) {
      await expect(dialog.getByText('Your old public URL redirects for 30 days, then becomes available to another creator.')).toBeVisible();
    }
    for (const name of ['Tracking', 'Retargeting', 'Password', 'Schedule', 'Update']) {
      const control = dialog.getByRole('button', {name, exact: true});
      await expect(control).toBeVisible();
      const bounds = await control.boundingBox();
      expect(bounds?.x).toBeGreaterThanOrEqual(0);
      expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width + 1);
    }
    await attach(page, info, `store-settings-${width}px`);
  }
});


test('storefront Content starts independently of the About rich editor', async ({page}) => {
  test.skip(!local, 'Requires isolated loopback + disposable belink_test DB');
  test.setTimeout(120_000);
  const data = fixture();
  const {gzipSync} = await import('node:zlib');
  const manifest: Record<string, {file: string; imports?: string[]}> =
    JSON.parse(fs.readFileSync('public/build/manifest.json', 'utf8'));
  const prefix = 'resources/client/';
  const aboutEntry = manifest[prefix + 'dashboard/stores/store-editor/creator-about-editor.tsx'];
  expect(aboutEntry, 'Actual deferred About editor build entry').toBeTruthy();
  const files = new Set<string>();
  const visited = new Set<string>();
  function visit(key: string) {
    if (visited.has(key)) return;
    visited.add(key);
    const entry = manifest[key];
    if (!entry) throw new Error('Missing manifest asset: ' + key);
    if (entry.file.endsWith('.js')) files.add(entry.file);
    for (const child of entry.imports ?? []) visit(child);
  }
  for (const entry of ['main.tsx', 'creator-dashboard-app.tsx',
    'dashboard/layout/app-dasbboard-layout.tsx',
    'dashboard/stores/store-editor/store-editor-page.tsx']) visit(prefix + entry);
  expect(files.has(aboutEntry.file)).toBe(false);
  const gzipBytes = [...files].reduce((sum, file) =>
    sum + gzipSync(fs.readFileSync('public/build/' + file)).length, 0);
  console.log('STOREFRONT_EDITOR_BUILD', JSON.stringify({chunks: files.size, gzipBytes}));

  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/login');
  await page.getByRole('textbox', {name: 'Email Address'}).fill('e2e-buyer-creator@example.test');
  await page.getByRole('textbox', {name: 'Password'}).fill('E2eBuyerCreator!23');
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 120, downloadThroughput: 240 * 1024,
    uploadThroughput: 90 * 1024,
  });
  const richAsset = '**/build/' + aboutEntry.file;
  let requested = false;
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(richAsset, async route => {
    requested = true;
    await held;
    await route.continue();
  });
  try {
    await page.goto(`/dashboard/stores/${data.store_id}`, {waitUntil: 'commit'});
    const profile = page.getByRole('button', {name: 'Profile', exact: true});
    await expect(profile).toBeVisible({timeout: 30000});
    const metrics = await page.evaluate(() => {
      const scripts = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .filter(resource => /\/build\/assets\/[^?]+\.js(?:\?|$)/.test(resource.name));
      return {readyMs: Math.round(performance.now()), jsRequests: scripts.length,
        jsEncodedBodyBytes: scripts.reduce((sum, script) => sum + script.encodedBodySize, 0)};
    });
    console.log('STOREFRONT_EDITOR_BROWSER', JSON.stringify({width:390, latencyMs:120, downloadKiBps:240, ...metrics}));
    expect(requested).toBe(false);
    await profile.click();
    const bio = page.getByLabel('Short bio');
    await expect(bio).toBeEditable();
    await bio.fill('Unsaved performance QA bio');

    await page.getByRole('tab', {name: 'About'}).click();
    await expect(page.getByText('Loading About editor…')).toBeVisible();
    await expect.poll(() => requested).toBe(true);
    await expect(page.getByRole('toolbar', {name: 'Text formatting'})).toHaveCount(0);
    release();
    await expect(page.getByRole('toolbar', {name: 'Text formatting'})).toBeVisible({timeout: 30000});
    await expect(page.locator('.ProseMirror')).toBeEditable();
    await page.getByRole('tab', {name: 'Content'}).click();
    if (!(await bio.isVisible())) await profile.click();
    await expect(bio).toHaveValue('Unsaved performance QA bio');
    await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
    console.log('STOREFRONT_ABOUT_ISOLATION', JSON.stringify({profileReady:true, delayedAbout:true, draftPreserved:true}));
  } finally {
    release();
    await page.unroute(richAsset);
    await cdp.detach();
  }
});


test('About editor chunk failure stays local and leaves Content editable', async ({page}) => {
  test.skip(!local, 'Requires isolated loopback + disposable belink_test DB');
  test.setTimeout(90000);
  const data = fixture();
  const assets = JSON.parse(fs.readFileSync('public/build/manifest.json', 'utf8'));
  const about = assets['resources/client/dashboard/stores/store-editor/creator-about-editor.tsx'].file;
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/login');
  await page.getByRole('textbox', {name: 'Email Address'}).fill('e2e-buyer-creator@example.test');
  await page.getByRole('textbox', {name: 'Password'}).fill('E2eBuyerCreator!23');
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});
  await page.route('**/build/' + about, route => route.abort());
  await page.goto(`/dashboard/stores/${data.store_id}/about`);
  await expect(page.getByRole('alert').filter({hasText: 'Could not load the About editor'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Retry About editor'})).toBeVisible();
  await page.getByRole('tab', {name: 'Content'}).click();
  const bio = page.getByLabel('Short bio');
  if (!(await bio.isVisible())) await page.getByRole('button', {name: 'Profile', exact: true}).click();
  await expect(bio).toBeEditable();
  await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
  console.log('STOREFRONT_ABOUT_FAILURE', JSON.stringify({localFailure:true, contentEditable:true}));
});
