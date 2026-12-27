import {expect, test} from '@playwright/test';

test.use({userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36'});

for (const [width, theme] of [[390, 'light'], [1440, 'dark']] as const) {
  test(`homepage is styled before React loads at ${width}px`, async ({page}) => {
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
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
      expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    } finally {
      release();
    }
    await expect(preview).toHaveCount(0, {timeout: 30000});
    await expect(page.locator('#root h1').first()).toBeVisible();
    const header = page.locator('[data-slot="public-header"]');
    await expect(header).toHaveCSS('position', 'sticky');
    await page.evaluate(() => window.scrollTo(0, Math.min(900, document.body.scrollHeight)));
    await expect.poll(async () => Math.round((await header.boundingBox())?.y ?? -100)).toBe(0);
  });
}
