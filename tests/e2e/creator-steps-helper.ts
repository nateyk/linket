import {expect, type Page} from '@playwright/test';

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
