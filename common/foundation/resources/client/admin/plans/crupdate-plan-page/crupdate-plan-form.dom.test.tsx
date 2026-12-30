/**
 * @vitest-environment jsdom
 */
import {HookForm} from '@shadcn/forms/form/hook-form';
import {render, screen, within} from '@testing-library/react';
import {useForm} from 'react-hook-form';
import {expect, test} from 'vitest';
import {CrupdatePlanForm, CrupdatePlanFormValues} from './crupdate-plan-form';

function FormHarness({free = false, canonicalPro = false}: {free?: boolean; canonicalPro?: boolean}) {
  const form = useForm<CrupdatePlanFormValues>({
    defaultValues: {
      name: '',
      free,
      active: true,
      recommended: false,
      hidden: false,
      is_default: false,
      position: 0,
      trial_period_days: 0,
      feature_list: [],
      storefront_benefits: {
        max_products: 10,
        max_free_products: 5,
        max_paid_products: 5,
        max_courses: 2,
        course_creation_enabled: true,
        max_upload_bytes: 1073741824,
        max_private_storage_bytes: 1073741824,
        max_storefronts: 1,
        max_workspaces: 1,
      },
      prices: [],
    },
  });

  return (
    <HookForm.Root form={form} onSubmit={() => {}}>
      <CrupdatePlanForm canonicalPro={canonicalPro} />
    </HookForm.Root>
  );
}

test('plan editor keeps product limits without the retired verified-sales allowance', () => {
  render(<FormHarness />);

  expect(screen.queryByText('Lifetime Free verified sales')).toBeNull();
  expect(screen.getByText('Published digital items')).toBeTruthy();
  expect(screen.getByText('Free products')).toBeTruthy();
  expect(screen.getByText('Paid products')).toBeTruthy();
  expect(screen.getByText('Published courses')).toBeTruthy();
  expect(screen.getByText('Course creation')).toBeTruthy();
  expect(screen.getByText('Combined private storage')).toBeTruthy();
});


test.each([
  {free: true, canonicalPro: false, disabled: true},
  {free: false, canonicalPro: true, disabled: false},
])('canonical plan storefront cap is finite (free=$free)', ({free, canonicalPro, disabled}) => {
  render(<FormHarness free={free} canonicalPro={canonicalPro} />);
  const storefrontField = screen.getByText('Storefronts', {exact: true})
    .closest('[data-slot=field]') as HTMLElement;
  expect(within(storefrontField).queryByText('Unlimited')).toBeNull();
  const input = within(storefrontField).getByRole('spinbutton') as HTMLInputElement;
  expect(input.value).toBe('1');
  expect(input.disabled).toBe(disabled);
});

test('custom paid plans can still select unlimited storefronts', () => {
  render(<FormHarness />);
  const storefrontField = screen.getByText('Storefronts', {exact: true})
    .closest('[data-slot=field]') as HTMLElement;
  expect(within(storefrontField).getByRole('switch')).toBeTruthy();
  expect(within(storefrontField).getByText('Unlimited')).toBeTruthy();
});
