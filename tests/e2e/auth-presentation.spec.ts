import {expect, test, type Page} from '@playwright/test';

async function instrumentCanvas(page: Page) {
  await page.addInitScript(() => {
    let contexts = 0;
    let draws = 0;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      type: string,
      ...args: unknown[]
    ) {
      if (type === 'webgl2') contexts++;
      return Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
    const drawArrays = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      draws++;
      return Reflect.apply(drawArrays, this, args);
    };
    Object.defineProperty(window, '__authCanvasCounts', {
      get: () => ({contexts, draws}),
    });
  });
  return () =>
    page.evaluate(
      () =>
        (
          window as typeof window & {
            __authCanvasCounts: {contexts: number; draws: number};
          }
        ).__authCanvasCounts,
    );
}

test('login artwork stays dormant on mobile, then settles and respects reduced motion on desktop', async ({
  page,
}) => {
  const counts = await instrumentCanvas(page);
  const artwork = page.locator('[data-slot="starfield"]');
  const copy = page.locator('[data-slot="auth-panel-copy"]');

  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/login');
  await expect(
    page.getByRole('heading', {name: 'Login to your account'}),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {name: 'Login', exact: true}),
  ).toBeVisible();
  await expect(artwork).toHaveAttribute('data-state', 'dormant');
  expect(await counts()).toEqual({contexts: 0, draws: 0});
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);

  await page.setViewportSize({width: 1440, height: 900});
  await expect(copy).toBeVisible();
  await expect(copy.locator(':scope > :first-child')).toHaveJSProperty(
    'tagName',
    'H2',
  );
  await expect(artwork).toHaveAttribute('data-state', /^(live|unsupported)$/);
  expect((await counts()).contexts).toBe(1);
  if ((await artwork.getAttribute('data-state')) === 'live') {
    await expect(artwork).toHaveAttribute('data-motion', 'idle', {
      timeout: 10000,
    });
    const settled = await counts();
    await page.waitForTimeout(250); // Verify an idle interval, not an arbitrary load delay.
    expect((await counts()).draws).toBe(settled.draws);
    const box = await artwork.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(
      box!.x + box!.width * 0.82,
      box!.y + box!.height * 0.2,
    );
    await expect(artwork).toHaveAttribute('data-motion', 'active');
    await expect
      .poll(async () => (await counts()).draws)
      .toBeGreaterThan(settled.draws);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await expect(artwork).toHaveAttribute('data-state', 'still');
    await expect(artwork).toHaveAttribute('data-motion', 'idle');
  }
  await expect(page.getByLabel('Email Address')).toBeVisible();
  await expect(page.getByLabel('Password', {exact: true})).toBeVisible();
});
