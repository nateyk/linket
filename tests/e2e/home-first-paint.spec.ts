import {expect, test} from '@playwright/test';

test.use({userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36'});

for (const [width, theme] of [[320, 'dark'], [375, 'light'], [768, 'dark'], [1440, 'light'], [1440, 'dark']] as const) {
  test(`homepage is styled before React loads at ${width}px in ${theme} mode`, async ({page}) => {
    await page.setViewportSize({width, height: 900});
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.querySelector('[data-home-preview] [data-slot="public-header"]') && document.querySelector('#root [data-slot="public-header"]')) {
          document.documentElement.setAttribute('data-duplicate-home-header', 'true');
        }
      }).observe(document, {subtree: true, childList: true});
    });
    await page.context().addCookies([
      {name: 'be-color-scheme', value: theme, url: new URL('/', test.info().project.use.baseURL!).href},
    ]);
    let release!: () => void;
    const gate = new Promise<void>(resolve => (release = resolve));
    await page.route('**/*', async route => {
      if (route.request().resourceType() === 'script') await gate;
      await route.continue();
    });
    const preview = page.locator('[data-home-preview]');
    let initialGeometry: Awaited<ReturnType<typeof preview.boundingBox>> = null;
    try {
      await page.goto('/', {waitUntil: 'commit'});
      await expect(preview.locator('h1')).toBeVisible();
      const showcase = await preview.getAttribute('data-landing-design') === 'creator-showcase';
      if (showcase) {
        await expect(preview.locator('.creator-home-fallback')).toBeVisible();
        await expect(preview.locator('.creator-home-fallback h2').first()).toBeVisible();
        await expect(preview.locator('[data-slot="public-header"]')).toHaveCSS('position', 'sticky');
      } else {
        await expect(preview.locator('.home-preview-hero').first()).toBeVisible();
      }
      const header = preview.locator('[data-slot="public-header"]');
      await expect(header).toBeVisible();
      await expect(header.getByRole('link', {name: 'Linket', exact: true})).toBeVisible();
      const desktop = width >= 1024;
      if (desktop) {
        await expect(header.getByRole('navigation', {name: 'Main navigation'})).toBeVisible();
        await expect(header.getByRole('link', {name: 'Pricing', exact: true})).toBeVisible();
        await expect(header.getByRole('link', {name: 'Sign in', exact: true})).toBeVisible();
      } else {
        const menu = header.locator('summary[aria-label="Open navigation menu"]');
        await expect(menu).toBeVisible();
        await menu.click();
        await expect(header.getByRole('navigation', {name: 'Mobile navigation'}).getByRole('link', {name: 'Sign in'})).toBeVisible();
        await menu.click();
      }
      await expect(preview.getByRole('navigation', {name: 'Explore creator tools'})).toBeVisible();
      if (showcase) {
        await expect(preview.locator('.creator-showcase-journey')).toBeVisible();
        await expect(preview.locator('.creator-showcase-storefront-frame img').first()).toBeAttached();
        await expect(preview.locator('#pricing-section')).toBeVisible();
        await expect(preview.locator('.home-preview-faq summary').first()).toBeVisible();
      }
      initialGeometry = await header.boundingBox();
      await expect(header).toHaveCSS('position', 'sticky');
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    } finally {
      release();
    }
    await expect(preview).toHaveCount(0, {timeout: 30000});
    await expect(page.locator('#root h1').first()).toBeVisible();
    const header = page.locator('[data-slot="public-header"]');
    await expect(header).toHaveCSS('position', 'sticky');
    expect(Math.abs((await header.boundingBox())!.height - initialGeometry!.height)).toBeLessThanOrEqual(1);
    await expect(page.locator('[data-slot="public-header"]')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.locator('html')).not.toHaveAttribute('data-duplicate-home-header', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(() => window.scrollTo(0, Math.min(900, document.body.scrollHeight)));
    await expect.poll(async () => Math.round((await header.boundingBox())?.y ?? -100)).toBe(0);
  });
}

test('an early desktop Sign in click survives the React handoff', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  let release!: () => void;
  const gate = new Promise<void>(resolve => (release = resolve));
  await page.route('**/*', async route => {
    if (route.request().resourceType() === 'script') await gate;
    await route.continue();
  });
  const preview = page.locator('[data-home-preview]');
  try {
    await page.goto('/', {waitUntil: 'commit'});
    const link = preview.locator('header').getByRole('link', {name: 'Sign in'});
    await expect(link).toBeVisible();
    const box = (await link.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    release();
    // React is mounting off-document, but the native link is still present.
    await expect(page.locator('#root')).toHaveCount(0, {timeout: 12000});
    await expect(link).toBeVisible();
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.mouse.up();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
    await page.goBack({waitUntil: 'domcontentloaded'});
    await expect(page.locator('#root h1')).toBeVisible();
    await expect(page.locator('[data-home-preview]')).toHaveCount(0);
    await page.goForward({waitUntil: 'domcontentloaded'});
    await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
  } finally {
    release();
  }
});

test('mobile fallback menu opens and native Sign in works with scripts blocked', async ({page}) => {
  await page.setViewportSize({width: 375, height: 844});
  await page.route('**/*', route => route.request().resourceType() === 'script' ? route.abort() : route.continue());
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  const preview = page.locator('[data-home-preview]');
  await expect(preview.locator('h1')).toBeVisible();
  await preview.locator('summary[aria-label="Open navigation menu"]').click();
  const nav = preview.getByRole('navigation', {name: 'Mobile navigation'});
  await expect(nav.getByRole('link', {name: 'Pricing'})).toBeVisible();
  await nav.getByRole('link', {name: 'Sign in'}).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

test('no-JS homepage has functional navigation and complete configured content', async ({browser}, testInfo) => {
  const context = await browser.newContext({javaScriptEnabled: false, viewport: {width: 1440, height: 900}, baseURL: testInfo.project.use.baseURL});
  try {
    const page = await context.newPage();
    await page.goto('/');
    const preview = page.locator('[data-home-preview]');
    await expect(preview.locator('h1')).toBeVisible();
    await expect(preview.getByRole('navigation', {name: 'Main navigation'})).toBeVisible();
    await expect(preview.getByRole('navigation', {name: 'Explore creator tools'})).toBeVisible();
    await expect(page.locator('#root h1')).toHaveCount(0);
    await preview.locator('header').getByRole('link', {name: 'Sign in'}).click();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  } finally {
    await context.close();
  }
});

test('hydrated native signup route works with browser back navigation', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');
  const header = page.locator('#root [data-slot="public-header"]');
  await expect(header).toBeVisible();
  await header.getByRole('link', {name: 'Start free'}).click();
  await expect(page).toHaveURL(/\/register(?:\?|$)/);
  await expect(page.getByRole('heading', {name: 'Create a new account'})).toBeVisible();
  await page.goBack({waitUntil: 'domcontentloaded'});
  await expect(header).toBeVisible();
  await expect(page.locator('#root h1')).toBeVisible();
});

test('theme and journey selected during delayed boot remain after handoff', async ({page}) => {
  let beforeTop = 0;
  await page.setViewportSize({width: 1440, height: 900});
  await page.context().addCookies([
    {name: 'be-color-scheme', value: 'light', url: new URL('/', test.info().project.use.baseURL!).href},
  ]);
  let release!: () => void;
  const gate = new Promise<void>(resolve => (release = resolve));
  await page.route('**/*', async route => {
    if (route.request().resourceType() === 'script') await gate;
    await route.continue();
  });
  const preview = page.locator('[data-home-preview]');
  try {
    await page.goto('/', {waitUntil: 'commit'});
    await expect(preview.locator('h1')).toBeVisible();
    await preview.locator('header').getByRole('button', {name: 'Switch to dark mode'}).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    const second = preview.locator('.creator-showcase-journey').getByRole('tab').nth(1);
    await second.click();
    await expect(second).toHaveAttribute('aria-selected', 'true');
    beforeTop = (await preview.locator('.creator-showcase-journey').boundingBox())!.y;
  } finally {
    release();
  }
  await expect(preview).toHaveCount(0, {timeout: 30000});
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  const journey = page.locator('#root .creator-showcase-journey');
  await expect(journey.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => Math.abs((await journey.boundingBox())!.y - beforeTop)).toBeLessThanOrEqual(40);
});

test('native mobile navigation remains open until dismissed during app startup', async ({page}) => {
  await page.setViewportSize({width: 375, height: 844});
  let release!: () => void;
  const gate = new Promise<void>(resolve => (release = resolve));
  await page.route('**/*', async route => {
    if (route.request().resourceType() === 'script') await gate;
    await route.continue();
  });
  const preview = page.locator('[data-home-preview]');
  try {
    await page.goto('/', {waitUntil: 'commit'});
    const trigger = preview.locator('summary[aria-label="Open navigation menu"]');
    await expect(trigger).toBeVisible();
    await trigger.click();
    const nativeNav = preview.getByRole('navigation', {name: 'Mobile navigation'});
    await expect(nativeNav.getByRole('link', {name: 'Contact'})).toBeVisible();
    release();
    await expect(page.locator('#root')).toHaveCount(0, {timeout: 12000});
    await expect(nativeNav).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await trigger.click();
  } finally {
    release();
  }
  await expect(preview).toHaveCount(0, {timeout: 30000});
  await page.locator('#root [data-slot="public-header"]').getByRole('button', {name: 'Open navigation menu'}).click();
  await expect(page.getByRole('dialog').getByRole('navigation', {name: 'Mobile navigation'}).getByRole('link', {name: 'Pricing'})).toBeVisible();
  await page.getByRole('button', {name: 'Close menu'}).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
