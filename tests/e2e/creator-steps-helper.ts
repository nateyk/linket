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
  await step.click();
  await expect(step).toHaveAttribute('aria-current', 'step');
}
