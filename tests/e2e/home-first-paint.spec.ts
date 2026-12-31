import {expect, test} from '@playwright/test';

test.use({userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36'});

for (const [width, theme] of [[320, 'dark'], [375, 'light'], [768, 'dark'], [1440, 'light'], [1440, 'dark']] as const) {
  test(`homepage is styled before React loads at ${width}px in ${theme} mode`, async ({page}) => {
    await page.setViewportSize({width, height: 900});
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
        await expect(preview.locator('main > div').first()).toHaveCSS('display', 'grid');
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
    await page.mouse.up();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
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
