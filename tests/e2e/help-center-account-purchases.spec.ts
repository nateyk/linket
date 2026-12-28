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
    await page.screenshot({path: testInfo.outputPath('purchases-desktop.png')});
    await page.getByRole('button', {name: /E2E HC Buyer/i}).click();
    await expect(page.getByRole('menuitem', {name: 'Purchases', exact: true})).toBeVisible();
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
    expect(recoveryCalls).toEqual([]);
  });
});
