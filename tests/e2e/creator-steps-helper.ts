import {expect, type Locator, type Page} from '@playwright/test';

/** Navigate using the control visible at the current viewport size. */
export async function selectCreatorStep(
  page: Page,
  label: string,
  index: number,
): Promise<void> {
  const picker = page.getByRole('combobox', {name: 'Jump to step'});
  if (await picker.isVisible()) {
    await picker.click();
    await page.getByRole('option', {name: label, exact: true}).click();
    await expect(picker).toContainText(label);
    return;
  }

  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const step = page.getByRole('button', {
    name: new RegExp(`^${escapedLabel}, step ${index} of \\d+$`),
  });
  if (await step.isVisible()) {
    await step.click();
    await expect(step).toHaveAttribute('aria-current', 'step');
    return;
  }

  const sectionName = {
    Details: /^(Product details|Book information|Audio information|Course settings)$/,
    'Files & sample': /^(Files buyers receive|Book files|Full audio files|Product files)$/,
    Price: /^Price$/,
    Storefront: /^Storefront placement \(optional\)$/,
  }[label];

  if (!sectionName) {
    throw new Error(`Unknown creator section: ${label}`);
  }

  const sectionHeading = page.getByRole('heading', {name: sectionName});
  await expect(sectionHeading).toBeVisible();
  await sectionHeading.scrollIntoViewIfNeeded();
}

export async function openProductPreview(page: Page): Promise<Locator> {
  const actions = page.getByRole('button', {name: 'Product actions'});
  const usesCourseSetupPage = new URL(page.url()).pathname.endsWith('/new/course');
  const usesMobileProductActions =
    !usesCourseSetupPage &&
    (await page.evaluate(() => window.matchMedia('(max-width: 1023px)').matches));
  if (usesMobileProductActions) {
    await expect(actions).toBeVisible();
    await actions.click();
    await page.getByRole('menuitem', {name: 'Preview', exact: true}).click();
    return actions;
  }

  const preview = page.getByRole('button', {name: 'Preview', exact: true});
  await preview.click();
  return preview;
}
