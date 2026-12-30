import {loadIsolatedHcFixture, loginToHc} from './help-center-isolated-helpers';
import {expect, test, type Page} from '@playwright/test';

type Fixture = {
  database: string;
  admin: {email: string; password: string};
  a11y_accounts: Record<'dialog' | 'navigation' | 'responsive', {email: string; password: string}>;
  published_article: {title: string; url: string};
  category: {name: string};
};

const fixture = () => loadIsolatedHcFixture<Fixture>();

async function expectNoHorizontalOverflow(page: Page, width: number) {
  await page.setViewportSize({width, height: 800});
  await expect.poll(() =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(1);
}

test.describe('Help Center accessibility acceptance (isolated browser)', () => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires an explicitly isolated, disposable Help Center database',
  );

  test('public landing retains both roots after hydration and opens a root-only article on first click', async ({page}) => {
    test.setTimeout(90_000);
    await page.setViewportSize({width: 1363, height: 936});
    const response = await page.goto('/hc');
    expect(response?.ok()).toBe(true);
    const html = await response!.text();
    expect(html).toContain('E2E Getting Started');
    expect(html).toContain('E2E Secondary Root Guide');
    await expect(page.locator('[data-help-discovery]')).toHaveCount(0);
    await expect(page.getByRole('heading', {name: 'E2E Getting Started'})).toBeVisible();
    await expect(page.getByRole('heading', {name: 'E2E Secondary Root', exact: true})).toBeVisible();
    const articleLink = page.getByRole('link', {name: 'E2E Secondary Root Guide'});
    await expect(articleLink).toBeVisible();
    await articleLink.click();
    await expect(page.getByRole('heading', {level: 1, name: 'E2E Secondary Root Guide'})).toBeVisible();
    await expect(page).toHaveURL(/\/hc\/articles\/\d+\/e2e-secondary-root-guide$/);
    const current = page.getByRole('navigation', {name: 'Help Center articles'})
      .getByRole('link', {name: 'E2E Secondary Root Guide'});
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(current).toHaveAttribute('href', /\/hc\/articles\/\d+\/e2e-secondary-root-guide$/);
  });

  test('public article heading and main are inside the first viewport on desktop and mobile', async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    const {published_article: article} = fixture();

    for (const width of [1440, 1363, 1024, 640, 390, 320]) {
      await page.setViewportSize({width, height: 900});
      await page.goto(article.url);
      const heading = page.getByRole('heading', {level: 1, name: article.title});
      await expect(page.getByRole('main')).toBeVisible();
      await expect(heading).toBeInViewport({ratio: 1});
      await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expectNoHorizontalOverflow(page, width);
    }

    await page.setViewportSize({width: 390, height: 844});
    await page.reload();
    const navToggle = page.getByRole('button', {name: 'Help Center navigation'});
    await expect(navToggle).toBeVisible();
    await navToggle.press('Enter');
    const nav = page.getByRole('navigation', {name: 'Help Center articles'});
    await expect(nav).toBeVisible();
    const current = nav.getByRole('link', {name: article.title});
    await expect(current).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', {name: 'Close Help Center navigation'}).press('Enter');
    await expect(nav).not.toBeVisible();
    await testInfo.attach('public-help-center-390px', {
      body: await page.screenshot({fullPage: true}),
      contentType: 'image/png',
    });
  });

  test('category dialog opens by keyboard, announces labels and restores focus', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await loginToHc(page, fixture().a11y_accounts.dialog);
    await page.goto('/admin/help/arrange');
    const trigger = page.getByRole('button', {name: 'New category'});
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox', {name: 'Name'})).toBeFocused();
    await expect(dialog.getByRole('textbox', {name: 'Description'})).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('admin tabs and category actions are keyboard reachable', async ({page}) => {
    test.setTimeout(90_000);
    await loginToHc(page, fixture().a11y_accounts.navigation);
    await page.goto('/admin/help/arrange');
    const structure = page.getByRole('tab', {name: 'Structure'});
    const articles = page.getByRole('tab', {name: 'All articles'});

    await expect(structure).toHaveAttribute('aria-selected', 'true');
    await structure.press('ArrowRight');
    await expect(articles).toBeFocused();
    await articles.press('Enter');
    await expect(page).toHaveURL(/\/admin\/help\/articles(?:\?|$)/);

    // Each destination renders a new tab list. Wait for the destination's
    // controls and selected tab, not just the address bar, before sending
    // keyboard input to the newly mounted page.
    await expect(page.getByRole('link', {name: 'Add article'})).toBeVisible();
    await expect(articles).toHaveAttribute('aria-selected', 'true');
    await articles.press('ArrowLeft');
    await expect(structure).toBeFocused();
    await structure.press('Enter');
    await expect(page).toHaveURL(/\/admin\/help\/arrange(?:\?|$)/);
    await expect(structure).toHaveAttribute('aria-selected', 'true');

    const category = page.getByRole('button', {name: fixture().category.name, exact: true});
    await expect(category).toBeVisible();
    await category.press('Enter');
    await expect(page).toHaveURL(/\/admin\/help\/arrange\/categories\/\d+/);
  });

  test('shared admin sidebar and editor remain usable at zoom-equivalent widths', async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    await loginToHc(page, fixture().a11y_accounts.responsive);
    await page.goto('/admin/help/arrange');
    for (const width of [320, 390, 640]) {
      await expectNoHorizontalOverflow(page, width);
    }
    await testInfo.attach('admin-help-center-390px', {
      body: await page.screenshot({fullPage: true}),
      contentType: 'image/png',
    });

    await page.goto('/admin/help/articles/new');
    await expect(page.getByRole('heading', {name: 'Title'})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Create', exact: true})).toBeVisible();
    await expectNoHorizontalOverflow(page, 390);
  });
});
