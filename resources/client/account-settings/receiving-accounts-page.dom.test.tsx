/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {Component} from './receiving-accounts-page';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));
vi.mock('@ui/i18n/message', () => ({message: (message: string) => ({message})}));
vi.mock('@ui/i18n/use-trans', () => ({useTrans: () => ({trans: ({message}: {message: string}) => message})}));

// The tab title is covered by dashboard-section-header-consistency.test.ts;
// these DOM tests render the page without the settings provider.
vi.mock('@common/seo/static-page-title', () => ({
  StaticPageTitle: () => null,
}));
vi.mock('@app/account-settings/account-settings-page-layout', () => ({
  AccountSettingsPageLayout: ({
    children,
    title,
    headerRightContent,
  }: {
    children: React.ReactNode;
    title?: React.ReactNode;
    headerRightContent?: React.ReactNode;
  }) => (
    <main>
      <header>
        <h1>{title}</h1>
        {headerRightContent}
      </header>
      {children}
    </main>
  ),
}));
vi.mock('@shadcn/forms/input/input', () => ({
  Input: ({bindToHookForm: _ignored, ...props}: Record<string, unknown>) => <input {...props} />,
}));
vi.mock('@shadcn/forms/select/select', () => ({
  Select: {
    Root: ({
      children,
      onValueChange,
    }: {
      children: React.ReactNode;
      onValueChange: (value: string) => void;
    }) => (
      <select
        aria-label="Bank or Wallet"
        onChange={event => onValueChange(event.target.value)}
      >
        {children}
      </select>
    ),
    Trigger: () => null,
    Value: () => null,
    Content: ({children}: {children: React.ReactNode}) => children,
    Group: ({children}: {children: React.ReactNode}) => children,
    Item: ({value}: {value: string}) => (
      <option value={value}>{value}</option>
    ),
  },
}));
vi.mock('@shadcn/forms/checkbox/checkbox', () => ({
  Checkbox: ({
    checked,
    onCheckedChange,
    id,
    disabled,
  }: {
    checked?: boolean;
    onCheckedChange?: (checked: boolean) => void;
    id?: string;
    disabled?: boolean;
  }) => (
    <input
      type="checkbox"
      id={id}
      checked={checked}
      disabled={disabled}
      onChange={e => onCheckedChange?.(e.target.checked)}
    />
  ),
}));

// jsdom Web Animations API shim
if (!(Element.prototype as unknown as {getAnimations?: unknown}).getAnimations) {
  (Element.prototype as unknown as {getAnimations: () => []}).getAnimations = () => [];
}

api.get.mockImplementation((url: string) => {
  if (url === '/api/v1/items/payout-banks') {
    return Promise.resolve({data: {data: [
      {code: 'cbe'}, {code: 'telebirr'}, {code: 'mpesa'},
      {code: 'yaya'}, {code: 'cbebirr'},
    ]}});
  }
  return Promise.resolve({data: {data: []}});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('lists payout accounts with default badges and masked account numbers', async () => {
  const account1 = {
    id: 1,
    type: 'bank_transfer',
    bank_code: 'cbe',
    bank_name: 'Commercial Bank of Ethiopia (CBE)',
    account_holder: 'Abebe Bikila',
    account_number_last_four: '6789',
    masked_account_number: '•••• 6789',
    display_label: 'Commercial Bank of Ethiopia (•••• 6789)',
    is_active: true,
    is_default: true,
    status: 'active',
  };
  const account2 = {
    id: 2,
    type: 'telebirr',
    bank_code: 'telebirr',
    bank_name: 'Telebirr (Ethio Telecom)',
    account_holder: 'Abebe Bikila',
    account_number_last_four: '3344',
    masked_account_number: '•••• 3344',
    display_label: 'Telebirr (•••• 3344)',
    is_active: true,
    is_default: false,
    status: 'active',
  };

  api.get.mockImplementation((url: string) => url === '/api/v1/items/payout-banks'
    ? Promise.resolve({data: {data: [{code: 'cbe'}, {code: 'telebirr'}]}})
    : Promise.resolve({data: {data: [account1, account2]}}));

  render(<Component />);

  expect(await screen.findByText('Commercial Bank of Ethiopia (CBE)')).toBeTruthy();
  expect(screen.getByText('Telebirr (Ethio Telecom)')).toBeTruthy();
  expect(screen.getByText('•••• 6789')).toBeTruthy();
  expect(screen.getByText('•••• 3344')).toBeTruthy();
  expect(screen.getByText('Default')).toBeTruthy();
});

it('shows each approved account availability independently from its approval', async () => {
  const base = {
    type: 'bank_transfer', account_holder: 'Creator Example', is_active: true,
    status: 'active', approved_at: '2026-11-19T12:00:00Z', is_default: false,
    bank_enabled: true, withdrawal_method: {is_active: true},
  };
  api.get.mockImplementation((url: string) => url.endsWith('payout-banks')
    ? Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'mpesa'}]}})
    : Promise.resolve({data: {data: [
      {...base, id: 1, type: 'telebirr', bank_code: 'telebirr', bank_name: 'Telebirr'},
      {...base, id: 2, bank_code: 'dashen', bank_name: 'Dashen Bank'},
      {...base, id: 3, bank_code: 'cbe', bank_name: 'CBE', bank_enabled: false},
      {...base, id: 4, bank_code: 'cbebirr', bank_name: 'CBEBirr', withdrawal_method: {is_active: false}},
      {...base, id: 5, type: 'mpesa', bank_code: null, bank_name: 'M-Pesa'},
    ]}}));

  render(<Component />);
  expect(await screen.findByText('Temporarily unavailable')).toBeTruthy();
  expect(screen.getAllByText('Available')).toHaveLength(2);
  expect(screen.getAllByText('Disabled')).toHaveLength(2);
  expect(screen.getAllByText('Approved')).toHaveLength(5);
});

it('distinguishes default Telebirr from an administrator-approved account', async () => {
  const base = {
    type: 'telebirr',
    bank_code: 'telebirr',
    bank_name: 'Telebirr (Ethio Telecom)',
    account_holder: 'Creator Example',
    account_number_last_four: '3344',
    masked_account_number: '•••• 3344',
    is_active: true,
    status: 'active',
  };
  api.get.mockImplementation((url: string) =>
    url === '/api/v1/items/payout-banks'
      ? Promise.resolve({data: {data: [{code: 'telebirr'}]}})
      : Promise.resolve({data: {data: [
        {...base, id: 1, is_default: true, approved_at: null},
        {...base, id: 2, is_default: false, approved_at: '2026-11-19T12:00:00Z'},
      ]}}),
  );

  render(<Component />);
  expect(await screen.findByText('Default')).toBeTruthy();
  expect(screen.getByText('Admin approval required')).toBeTruthy();
  expect(screen.getByText('Approved')).toBeTruthy();
});

it('shows only admin-enabled Chapa v1 banks and wallets in seller dropdown', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/items/payout-banks') {
      return Promise.resolve({data: {data: [
        {code: 'cbe', is_active: true},
        {code: 'telebirr', is_active: true},
        {code: 'mpesa', is_active: false},
        {code: 'yaya', is_active: false},
        {code: 'cbebirr', is_active: false},
        {code: 'paypal', is_active: true},
        {code: 'other', is_active: true},
      ]}});
    }
    if (url === '/api/v1/items/payout-methods') {
      return Promise.resolve({data: {data: []}});
    }
    return Promise.reject(new Error('Unexpected API route: ' + url));
  });

  render(<Component />);
  expect(await screen.findByText('No payout accounts yet')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Add payout account'}));

  const options = Array.from(
    (screen.getByLabelText('Bank or Wallet') as HTMLSelectElement).options,
  ).map(option => option.value);

  expect(options).toContain('telebirr');
  expect(options).toContain('cbe');
  expect(options).not.toContain('awash');
  expect(options).not.toContain('boa');
  expect(options).not.toContain('dashen');
  expect(options).not.toContain('mpesa');
  expect(options).not.toContain('yaya');
  expect(options).not.toContain('cbebirr');
  expect(options).not.toContain('paypal');
  expect(options).not.toContain('other');
  expect(api.get).toHaveBeenCalledWith('/api/v1/items/payout-banks');
  expect(api.get).toHaveBeenCalledWith('/api/v1/items/payout-methods');
});

it('shows every active bank returned by Chapa while excluding inactive banks', async () => {
  api.get.mockImplementation((url: string) =>
    url === '/api/v1/items/payout-banks'
      ? Promise.resolve({data: {data: [
          {code: 'awash', name: 'Awash Bank', type: 'bank_transfer'},
          {code: 'boa', name: 'Bank of Abyssinia', type: 'bank_transfer'},
          {code: 'dashen', name: 'Dashen Bank', type: 'bank_transfer'},
          {code: 'hibret', name: 'Hibret Bank', type: 'bank_transfer'},
          {code: 'nib', name: 'Nib International Bank', type: 'bank_transfer'},
          {code: 'zemen', name: 'Zemen Bank', type: 'bank_transfer'},
          {code: 'yaya', is_active: false},
        ]}})
      : Promise.resolve({data: {data: []}}),
  );
  render(<Component />);
  expect(await screen.findByText('No payout accounts yet')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Add payout account'}));
  const options = Array.from((screen.getByLabelText('Bank or Wallet') as HTMLSelectElement).options).map(o => o.value);
  expect(options).toEqual(['awash', 'boa', 'dashen', 'hibret', 'nib', 'zemen']);
  expect(options).not.toContain('yaya');
});

it('keeps account creation disabled if no providers are enabled', async () => {
  api.get.mockImplementation((url: string) =>
    url === '/api/v1/items/payout-banks'
      ? Promise.resolve({data: {data: []}})
      : Promise.resolve({data: {data: []}}),
  );

  render(<Component />);

  expect(await screen.findByText(
    'No Chapa payout destinations are currently available. Please try again later.',
  )).toBeTruthy();
  expect((screen.getByRole('button', {name: 'Add payout account'}) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole('button', {name: 'Add your first payout account'})).toBeNull();
});

it('shows retry instead of a blank picker when provider loading fails', async () => {
  api.get.mockImplementation((url: string) =>
    url === '/api/v1/items/payout-banks'
      ? Promise.reject(new Error('Network unavailable'))
      : Promise.resolve({data: {data: []}}),
  );

  render(<Component />);

  expect((await screen.findByRole('alert')).textContent).toContain(
    'Chapa payout destinations could not be verified.',
  );
  expect(screen.getByRole('button', {name: 'Retry loading payout accounts'})).toBeTruthy();
  expect((screen.getByRole('button', {name: 'Add payout account'}) as HTMLButtonElement).disabled).toBe(true);
  expect(api.get).not.toHaveBeenCalledWith('/api/v1/storefront/payment-methods');
});

it('opens modal and creates a new payout destination via POST /api/v1/items/payout-methods', async () => {
  api.get.mockImplementation((url: string) => url === '/api/v1/items/payout-banks'
    ? Promise.resolve({data: {data: [{code: 'cbe'}, {code: 'telebirr'}]}})
    : Promise.resolve({data: {data: []}}));
  api.post.mockResolvedValue({data: {data: {id: 10}}});

  render(<Component />);

  expect(await screen.findByText('No payout accounts yet')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Add payout account'}));

  fireEvent.change(screen.getByLabelText('Bank or Wallet'), {target: {value: 'cbe'}});
  fireEvent.change(screen.getByLabelText('Account or wallet number'), {target: {value: '1000123456789'}});
  fireEvent.change(screen.getByLabelText('Account holder name'), {target: {value: 'Abebe Bikila'}});

  fireEvent.click(screen.getByRole('button', {name: 'Save payout account'}));

  await waitFor(() => {
    expect(api.post).toHaveBeenCalledWith('/api/v1/items/payout-methods', {
      type: 'bank_transfer',
      bank_code: 'cbe',
      bank_name: 'Commercial Bank of Ethiopia (CBE)',
      account_holder: 'Abebe Bikila',
      destination: '1000123456789',
      is_default: true,
    });
  });
});

it('edits an existing payout destination via PUT /api/v1/items/payout-methods/:id', async () => {
  const account = {
    id: 5,
    type: 'telebirr',
    bank_code: 'telebirr',
    bank_name: 'Telebirr (Ethio Telecom)',
    account_holder: 'Old Holder Name',
    account_number_last_four: '3344',
    masked_account_number: '•••• 3344',
    is_active: true,
    is_default: false,
    status: 'active',
  };

  api.get.mockImplementation((url: string) => url === '/api/v1/items/payout-banks'
    ? Promise.resolve({data: {data: [{code: 'cbe'}, {code: 'telebirr'}]}})
    : Promise.resolve({data: {data: [account]}}));
  api.put.mockResolvedValue({data: {data: {...account, account_holder: 'Updated Holder'}}});

  render(<Component />);

  expect(await screen.findByText('Old Holder Name')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', {name: 'Account actions'}));
  fireEvent.click(await screen.findByRole('menuitem', {name: 'Edit account'}));

  fireEvent.change(screen.getByLabelText('Account or wallet number'), {target: {value: '0911223344'}});
  fireEvent.change(screen.getByLabelText('Account holder name'), {target: {value: 'Updated Holder'}});

  fireEvent.click(screen.getByRole('button', {name: 'Save payout account'}));

  await waitFor(() => {
    expect(api.put).toHaveBeenCalledWith('/api/v1/items/payout-methods/5', {
      type: 'telebirr',
      bank_code: 'telebirr',
      bank_name: 'telebirr',
      account_holder: 'Updated Holder',
      destination: '0911223344',
      is_default: false,
    });
  });
});

it('sets a destination as default via POST /api/v1/items/payout-methods/:id/default', async () => {
  const account = {
    id: 8,
    type: 'bank_transfer',
    bank_code: 'cbe',
    bank_name: 'Commercial Bank of Ethiopia (CBE)',
    account_holder: 'Abebe Bikila',
    account_number_last_four: '8899',
    masked_account_number: '•••• 8899',
    is_active: true,
    is_default: false,
    status: 'active',
  };

  api.get.mockImplementation((url: string) => url === '/api/v1/items/payout-banks'
    ? Promise.resolve({data: {data: [{code: 'cbe'}, {code: 'telebirr'}]}})
    : Promise.resolve({data: {data: [account]}}));
  api.post.mockResolvedValue({data: {}});

  render(<Component />);

  expect(await screen.findByText('Commercial Bank of Ethiopia (CBE)')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', {name: 'Account actions'}));
  fireEvent.click(await screen.findByRole('menuitem', {name: 'Set as default'}));

  await waitFor(() => {
    expect(api.post).toHaveBeenCalledWith('/api/v1/items/payout-methods/8/default');
  });
});

it('removes a payout destination via DELETE /api/v1/items/payout-methods/:id', async () => {
  const account = {
    id: 9,
    type: 'bank_transfer',
    bank_code: 'dashen',
    bank_name: 'Dashen Bank',
    account_holder: 'Abebe Bikila',
    account_number_last_four: '9900',
    masked_account_number: '•••• 9900',
    is_active: true,
    is_default: false,
    status: 'active',
  };

  api.get.mockImplementation((url: string) => url === '/api/v1/items/payout-banks'
    ? Promise.resolve({data: {data: [{code: 'cbe'}, {code: 'telebirr'}]}})
    : Promise.resolve({data: {data: [account]}}));
  api.delete.mockResolvedValue({data: {}});

  render(<Component />);

  expect(await screen.findByText('Dashen Bank')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', {name: 'Account actions'}));
  fireEvent.click(await screen.findByRole('menuitem', {name: 'Remove account'}));

  await waitFor(() => {
    expect(api.delete).toHaveBeenCalledWith('/api/v1/items/payout-methods/9');
  });
});

it('displays info popover explaining Linket withdrawal payouts', async () => {
  api.get.mockImplementation((url: string) => url === '/api/v1/items/payout-banks'
    ? Promise.resolve({data: {data: [{code: 'cbe'}, {code: 'telebirr'}]}})
    : Promise.resolve({data: {data: []}}));

  render(<Component />);

  expect(
    screen.queryByText('Bank and mobile money accounts used to receive your Linket withdrawal payouts.'),
  ).toBeNull();

  fireEvent.click(
    await screen.findByRole('button', {name: 'About payout accounts'}),
  );

  expect(
    await screen.findByText('Bank and mobile money accounts used to receive your Linket withdrawal payouts.'),
  ).toBeTruthy();
});

it('shows a card skeleton during initial loading without a false empty state', async () => {
  let resolve!: (value: {data: {data: unknown[]}}) => void;
  const pending = new Promise<{data: {data: unknown[]}}>(done => {
    resolve = done;
  });
  api.get.mockReturnValue(pending);

  const {container} = render(<Component />);

  expect(screen.getByRole('status').textContent).toContain('Loading payout accounts');
  expect(container.querySelector('[data-slot="skeleton"]')).toBeTruthy();
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
  expect(screen.queryByText('No payout accounts yet')).toBeNull();
  expect((screen.getByRole('button', {name: 'Add payout account'}) as HTMLButtonElement).disabled).toBe(true);

  resolve({data: {data: []}});
  expect(await screen.findByText('No payout accounts yet')).toBeTruthy();
  expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  expect(screen.queryByText('Loading payout accounts')).toBeNull();
});

it('keeps the existing card visible while an account action refreshes the list', async () => {
  const account = {
    id: 12,
    type: 'telebirr',
    bank_code: 'telebirr',
    bank_name: 'telebirr',
    account_holder: 'Creator Example',
    masked_account_number: '•••• 1234',
    is_active: true,
    is_default: false,
    status: 'active',
    approved_at: '2026-11-19T12:00:00Z',
  };
  const banks = {data: {data: [{code: 'telebirr'}]}};
  let resolve!: (value: {data: {data: unknown[]}}) => void;
  const pending = new Promise<{data: {data: unknown[]}}>(done => {
    resolve = done;
  });
  api.get.mockImplementation((url: string) => url.endsWith('payout-banks')
    ? Promise.resolve(banks)
    : Promise.resolve({data: {data: [account]}}));
  api.post.mockResolvedValue({data: {}});

  const {container} = render(<Component />);
  expect(await screen.findByText('Creator Example')).toBeTruthy();
  api.get.mockImplementation((url: string) => url.endsWith('payout-banks')
    ? Promise.resolve(banks)
    : pending);

  fireEvent.click(screen.getByRole('button', {name: 'Account actions'}));
  fireEvent.click(await screen.findByRole('menuitem', {name: 'Set as default'}));

  await screen.findByText('Loading payout accounts');
  expect(screen.getByText('Creator Example')).toBeTruthy();
  expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  expect((screen.getByRole('button', {name: 'Account actions'}) as HTMLButtonElement).disabled).toBe(true);

  resolve({data: {data: [{...account, is_default: true}]}});
  expect(await screen.findByText('Default')).toBeTruthy();
  expect(screen.queryByText('Loading payout accounts')).toBeNull();
});

it('keeps a rejected account status visible and exposes its reason on demand', async () => {
  api.get.mockImplementation((url: string) => url.endsWith('payout-banks')
    ? Promise.resolve({data: {data: [{code: 'telebirr'}]}})
    : Promise.resolve({data: {data: [{
        id: 13,
        type: 'telebirr',
        bank_code: 'telebirr',
        account_holder: 'Creator Example',
        masked_account_number: '•••• 1234',
        is_active: false,
        is_default: false,
        status: 'rejected',
        creator_rejection_reason: 'Account holder name does not match.',
      }]}}));

  render(<Component />);

  expect(await screen.findByText('Needs review')).toBeTruthy();
  expect(screen.queryByText('Account holder name does not match.')).toBeNull();
  fireEvent.click(screen.getByRole('button', {name: 'View rejection reason'}));
  expect(await screen.findByText('Account holder name does not match.')).toBeTruthy();
});

it('provides an actionable empty state when payout providers are available', async () => {
  api.get.mockImplementation((url: string) => url.endsWith('payout-banks')
    ? Promise.resolve({data: {data: [{code: 'telebirr'}]}})
    : Promise.resolve({data: {data: []}}));

  render(<Component />);

  fireEvent.click(await screen.findByRole('button', {name: 'Add your first payout account'}));
  expect(await screen.findByRole('dialog')).toBeTruthy();
  expect(screen.getByLabelText('Bank or Wallet')).toBeTruthy();
});

it('explains unavailable providers in edit mode and blocks saving until a valid provider is selected', async () => {
  const account = {
    id: 14,
    type: 'telebirr',
    bank_code: 'telebirr',
    account_holder: 'Creator Example',
    masked_account_number: '•••• 1234',
    is_active: true,
    is_default: true,
    status: 'active',
  };
  api.get.mockImplementation((url: string) => url.endsWith('payout-banks')
    ? Promise.resolve({data: {data: [{code: 'cbe'}]}})
    : Promise.resolve({data: {data: [account]}}));

  render(<Component />);

  await screen.findByText('Creator Example');
  fireEvent.click(screen.getByRole('button', {name: 'Account actions'}));
  fireEvent.click(await screen.findByRole('menuitem', {name: 'Edit account'}));
  expect(await screen.findByText('This payout provider is currently unavailable. Select an available bank or wallet to continue.')).toBeTruthy();
  expect(screen.getByText('For your security, enter the full account or wallet number again.')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Account or wallet number'), {target: {value: '0911223344'}});
  const save = screen.getByRole('button', {name: 'Save payout account'}) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(save);
  expect(api.put).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Bank or Wallet'), {target: {value: 'cbe'}});
  fireEvent.change(screen.getByLabelText('Account or wallet number'), {target: {value: '1000123456789'}});
  expect(save.disabled).toBe(false);
});

it('shows pending and unsupported account states without suggesting approval', async () => {
  const base = {
    account_holder: 'Creator Example',
    is_active: true,
    is_default: false,
    status: 'pending_verification',
    account_number_last_four: '1234',
  };
  api.get.mockImplementation((url: string) => url.endsWith('payout-banks')
    ? Promise.resolve({data: {data: [{code: 'telebirr'}]}})
    : Promise.resolve({data: {data: [
        {...base, id: 15, type: 'telebirr', bank_code: 'telebirr'},
        {...base, id: 16, type: 'legacy', bank_code: 'legacy', bank_name: 'Legacy provider'},
      ]}}));

  render(<Component />);
  expect(await screen.findByText('Awaiting approval')).toBeTruthy();
  expect(screen.getByText('Unsupported for payouts')).toBeTruthy();
  expect(screen.queryByText('Approved')).toBeNull();
});

it('keeps saved masked accounts visible during a provider failure and restores actions after retry', async () => {
  const account = {
    id: 21, type: 'telebirr', bank_code: 'telebirr',
    account_holder: 'Example Creator', masked_account_number: '•••• 1234',
    is_active: true, is_default: true, status: 'active',
    approved_at: '2026-11-19T12:00:00Z',
  };
  const accounts = {data: {data: [account]}};
  api.get.mockImplementation((url: string) =>
    url.endsWith('payout-banks')
      ? Promise.reject(new Error('Provider unavailable'))
      : Promise.resolve(accounts));

  render(<Component />);
  expect(await screen.findByText('Example Creator')).toBeTruthy();
  expect(await screen.findByText('Payout destinations temporarily unavailable')).toBeTruthy();
  expect(screen.getByText('•••• 1234')).toBeTruthy();
  expect((screen.getByRole('button', {name: 'Add payout account'}) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', {name: 'Account actions'}) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByText('No payout accounts yet')).toBeNull();

  api.get.mockImplementation((url: string) =>
    url.endsWith('payout-banks')
      ? Promise.resolve({data: {data: [{code: 'telebirr'}]}})
      : Promise.resolve(accounts));
  fireEvent.click(screen.getByRole('button', {name: 'Retry loading payout accounts'}));
  await waitFor(() => expect((screen.getByRole('button', {name: 'Add payout account'}) as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryByText('Payout destinations temporarily unavailable')).toBeNull();
  expect(screen.getByText('Example Creator')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
  expect(api.put).not.toHaveBeenCalled();
  expect(api.delete).not.toHaveBeenCalled();
});

it('does not show a false empty state or permit additions when saved accounts fail', async () => {
  api.get.mockImplementation((url: string) =>
    url.endsWith('payout-banks')
      ? Promise.resolve({data: {data: [{code: 'telebirr'}]}})
      : Promise.reject(new Error('Accounts unavailable')));
  render(<Component />);
  expect(await screen.findByText('Unable to load payout accounts')).toBeTruthy();
  expect(screen.queryByText('No payout accounts yet')).toBeNull();
  expect((screen.getByRole('button', {name: 'Add payout account'}) as HTMLButtonElement).disabled).toBe(true);
});
