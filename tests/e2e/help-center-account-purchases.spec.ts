import process from 'node:process';
import {expect, test} from '@playwright/test';
import {loadIsolatedHcFixture, type HcTestAccount} from './help-center-isolated-helpers';

test.describe('account purchases browser acceptance', () => {
  test.skip(process.env.LINKET_ISOLATED_E2E !== '1', 'Requires isolated disposable fixture');
  test('verified buyer returns to orders after ordinary login and navigates responsive account shell', async ({page}, testInfo) => {
    test.setTimeout(120_000);
    const {buyer} = loadIsolatedHcFixture<{database: string; buyer: HcTestAccount}>();
    const recoveryCalls: string[] = [];
    page.on('request', request => {
      if (request.url().includes('/api/v1/public/my-portal/')) recoveryCalls.push(request.url());
    });
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/account/purchases?section=orders');
    await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
    await page.getByRole('textbox', {name: 'Email Address'}).fill(buyer.email);
    await page.getByRole('textbox', {name: 'Password'}).fill(buyer.password);
    await page.getByRole('button', {name: 'Login'}).click();
    await expect(page).toHaveURL(/\/account\/purchases\?section=orders/, {timeout: 45_000});
    await expect(page.getByText('No orders yet')).toBeVisible({timeout: 30_000});
    await expect(page.getByRole('heading', {name: 'Orders', exact: true})).toBeVisible();
    const purchaseNavigation = page.getByRole('navigation', {name: 'Main navigation'});
    await expect(purchaseNavigation.getByRole('link')).toHaveCount(6);
    for (const name of ['Account settings', 'Following', 'Messages', 'Tickets']) {
      await expect(purchaseNavigation.getByRole('link', {name, exact: true})).toHaveCount(0);
    }
    await page.screenshot({path: testInfo.outputPath('purchases-desktop.png')});
    const darkToggle = page.getByRole('button', {name: 'Switch to dark mode'});
    if (await darkToggle.isVisible()) {
      await darkToggle.click();
    } else {
      await page.context().addCookies([{name: 'be-color-scheme', value: 'dark', url: new URL(page.url()).origin}]);
      await page.reload();
    }
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.getByText('No orders yet')).toBeVisible();
    await page.screenshot({path: testInfo.outputPath('purchases-desktop-dark.png')});
    await page.getByRole('banner').getByRole('button', {name: /e2e-hc-buyer/i}).click();
    await expect(page.getByRole('menuitem', {name: 'Purchases', exact: true})).toBeVisible();
    await expect(page.getByRole('menuitem', {name: 'Account settings', exact: true})).toBeVisible();
    await page.getByRole('menuitem', {name: 'Purchases', exact: true}).click();
    await expect(page).toHaveURL(/\/account\/purchases$/);
    await page.goto('/myportal?section=orders');
    await expect(page).toHaveURL(/\/account\/purchases\?section=orders/, {timeout: 30_000});
    await expect(page.getByText('No orders yet')).toBeVisible();
    for (const width of [390, 320]) {
      await page.setViewportSize({width, height: 844});
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({path: testInfo.outputPath('purchases-mobile-' + width + '.png')});
    }
    const mobileToggle = page.getByRole('button', {name: 'Expand sidebar'});
    if (await mobileToggle.isVisible()) await mobileToggle.click();
    const coursesLink = page.getByRole('link', {name: 'Courses', exact: true});
    await expect(coursesLink).toBeVisible();
    await coursesLink.click();
    await expect(page).toHaveURL(/\/account\/purchases\?section=courses/);
    await expect(page.getByRole('heading', {name: 'My courses', exact: true})).toBeVisible();
    expect(recoveryCalls).toEqual([]);
  });
});
