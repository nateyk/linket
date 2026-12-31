/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {ShortUrlField, type StoreSlugEditPolicy} from '@app/dashboard/links/forms/short-url-field';
import {HookForm} from '@shadcn/forms/form/hook-form';
import type {ReactNode} from 'react';
import {useForm} from 'react-hook-form';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CreateBiolinkDialog, defaultStorefrontSlug} from './create-biolink-dialog';

const mocks = vi.hoisted(() => ({
  locked: false,
  backHalfMax: 50,
  selectedStoreId: null as number | null,
  nanoid: vi.fn((size: number) => 'r'.repeat(size)),
  formQueryError: vi.fn(),
  toastError: vi.fn(),
  user: {name: 'Test User', email: 'test@example.com'} as
    | {name: string | null; email: string}
    | null,
  mutate: vi.fn(),
  select: vi.fn(),
  navigate: vi.fn(),
  toast: vi.fn(),
  routeType: 'dashboard',
}));
vi.mock('nanoid', () => ({nanoid: mocks.nanoid}));
vi.mock('@app/dashboard/upgrade/use-feature-status', () => ({
  useLinkFeatureStatus: () => ({disabled: mocks.locked}),
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    links: {back_half_min: 3, back_half_max: mocks.backHalfMax},
    custom_domains: {allow_all_option: false},
  }),
}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  useBootstrapDataStore: (
    selector: (state: {
      data?: {user?: {name: string | null; email: string} | null};
    }) => unknown,
  ) => selector({data: {user: mocks.user}}),
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => <>{message}</>,
}));
vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({trans: ({message}: {message: string}) => message}),
}));
vi.mock('@app/dashboard/links/forms/link-domain-select', () => ({
  LinkDomainSelect: ({label, disabled, name}: {label: ReactNode; disabled?: boolean; name: string}) => (
    <div><span>{label}</span><button type="button" name={name} disabled={disabled}>Default domain</button></div>
  ),
}));
vi.mock('@common/billing/upgrade/no-permission-button', () => ({
  NoFeaturePermissionPopover: {
    Root: ({message, children}: {message: ReactNode; children: ReactNode}) => <><span>{message}</span>{children}</>,
    ButtonTrigger: () => <button type="button">Upgrade</button>,
  },
}));
vi.mock('@app/dashboard/stores/stores-queries', () => ({createStoreOptions: () => ({})}));
vi.mock('@app/dashboard/stores/use-selected-store-id', () => ({
  useSelectedStoreId: () => [mocks.selectedStoreId, mocks.select],
}));
vi.mock('@app/dashboard/use-datatable-route-type', () => ({
  useDatatableRouteType: () => ({routeType: mocks.routeType}),
}));
vi.mock('@common/ui/navigation/use-navigate', () => ({useNavigate: () => mocks.navigate}));
vi.mock('@common/http/errors/on-form-query-error', () => ({onFormQueryError: mocks.formQueryError}));
vi.mock('@tanstack/react-query', () => ({
  useMutation: () => ({mutate: mocks.mutate, isPending: false}),
}));
vi.mock('@shadcn/toast/toast', () => ({toast: {success: mocks.toast, error: mocks.toastError}}));

beforeEach(() => {
  mocks.locked = false;
  mocks.backHalfMax = 50;
  mocks.selectedStoreId = null;
  mocks.nanoid.mockImplementation((size: number) => 'r'.repeat(size));
  mocks.user = {name: 'Test User', email: 'test@example.com'};
  mocks.routeType = 'dashboard';
  vi.clearAllMocks();
});
afterEach(cleanup);

function UrlForm({storefront, disabled, slugPolicy}: {storefront?: boolean; disabled?: boolean; slugPolicy?: StoreSlugEditPolicy}) {
  const form = useForm({defaultValues: {back_half: 'sample', domain_id: 0}});
  return (
    <HookForm.Root form={form} onSubmit={() => undefined}>
      <ShortUrlField domainName="domain_id" backHalfName="back_half" storefront={storefront} disabled={disabled} storeSettings={!!slugPolicy} slugPolicy={slugPolicy} />
    </HookForm.Root>
  );
}

describe('defaultStorefrontSlug', () => {
  it('uses the email fallback when the creator name is shorter than the minimum', () => {
    expect(
      defaultStorefrontSlug(
        {name: 'Jo', email: 'freecreator@example.test'},
        null,
        5,
        10,
      ),
    ).toBe('freecreato');
  });

  it('uses an email when the creator has no name', () => {
    expect(
      defaultStorefrontSlug(
        {name: null, email: 'creator@example.test'},
        null,
        5,
        10,
      ),
    ).toBe('creator');
  });

  it('normalizes accented names and strips leading and trailing separators', () => {
    expect(
      defaultStorefrontSlug(
        {name: 'Élodie', email: 'e@example.test'},
        null,
        5,
        10,
      ),
    ).toBe('elodie');
    expect(
      defaultStorefrontSlug(
        {name: '---Mela Market---', email: 'm@example.test'},
        null,
        3,
        10,
      ),
    ).toBe('mela-marke');
  });

  it('trims a trailing separator introduced by the configured maximum', () => {
    expect(defaultStorefrontSlug({name: 'mela-market', email: 'm@example.test'}, null, 4, 5)).toBe('mela');
  });

  it('respects a configured minimum and maximum', () => {
    const slug = defaultStorefrontSlug(
      {name: 'Jane', email: 'longcreator@example.test'},
      null,
      8,
      8,
    );
    expect(slug).toBe('longcrea');
    expect(slug).toHaveLength(8);
  });

  it('uses a bounded random fallback when the user or normalized name is missing', () => {
    mocks.nanoid.mockReturnValueOnce('rnd_m1');
    expect(defaultStorefrontSlug(null, null, 5, 10)).toBe('rnd-m1');
    expect(mocks.nanoid).toHaveBeenLastCalledWith(6);

    mocks.nanoid.mockReturnValueOnce('amhrc1');
    expect(
      defaultStorefrontSlug(
        {name: 'አማርኛ', email: ''},
        null,
        5,
        10,
      ),
    ).toBe('amhrc1');
    expect(mocks.nanoid).toHaveBeenLastCalledWith(6);
  });

  it('keeps random fallback length within configured minimum and maximum', () => {
    expect(defaultStorefrontSlug(null, null, 8, 12)).toBe('r'.repeat(8));
    expect(mocks.nanoid).toHaveBeenLastCalledWith(8);

    expect(defaultStorefrontSlug(null, null, 3, 4)).toBe('rrrr');
    expect(mocks.nanoid).toHaveBeenLastCalledWith(4);

    expect(defaultStorefrontSlug(null, null, 9, 5)).toBe('rrrrr');
    expect(mocks.nanoid).toHaveBeenLastCalledWith(5);
  });

  it('uses a random URL for an existing selected storefront', () => {
    expect(
      defaultStorefrontSlug(
        {name: 'Friendly Creator', email: 'friendly@example.test'},
        42,
        5,
        10,
      ),
    ).toBe('rrrrrr');
    expect(mocks.nanoid).toHaveBeenLastCalledWith(6);
  });

  it('can regenerate a random URL after a locked slug is rejected', () => {
    expect(
      defaultStorefrontSlug(
        {name: 'chatgpt-tester', email: 'chatgpt-tester@example.test'},
        null,
        5,
        10,
        true,
      ),
    ).toBe('rrrrrr');
    expect(mocks.nanoid).toHaveBeenLastCalledWith(6);
  });
});

describe('storefront URL field', () => {
  it('renders the responsive storefront variant and retains the editable slug validation', () => {
    const {container} = render(<UrlForm storefront />);
    const slug = screen.getByPlaceholderText('Storefront URL slug') as HTMLInputElement;
    expect(slug.value).toBe('sample');
    expect(slug.disabled).toBe(false);
    expect(slug.minLength).toBe(3);
    expect(slug.maxLength).toBe(50);
    expect(slug.getAttribute('pattern')).toBe('[A-Za-z0-9\\-]+');
    expect(container.querySelector('.sm\\:flex-row')).toBeTruthy();
    expect(screen.getByText('/').getAttribute('aria-hidden')).toBe('true');
    fireEvent.change(slug, {target: {value: 'my-store'}});
    expect(slug.value).toBe('my-store');
  });

  it('unlocks Free storefront edits without unlocking the domain selector', () => {
    mocks.locked = true;
    render(<UrlForm storefront slugPolicy={{allowed: true, free: true, min_length: 5, next_change_at: null}} />);
    const slug = screen.getByPlaceholderText('Storefront URL slug') as HTMLInputElement;
    expect(slug.disabled).toBe(false);
    expect(slug.minLength).toBe(5);
    expect(slug.required).toBe(true);
    expect(screen.queryByRole('button', {name: 'Upgrade'})).toBeNull();
    expect(screen.getByText('Free plans can change their URL once every 30 days.')).toBeTruthy();
    expect(screen.getByText('Your old public URL redirects for 30 days, then becomes available to another creator.')).toBeTruthy();
    expect((screen.getByRole('button', {name: 'Default domain'}) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the server cooldown instead of an upgrade gate', () => {
    mocks.locked = true;
    render(<UrlForm storefront slugPolicy={{allowed: false, free: true, min_length: 5, next_change_at: '2027-01-30T12:00:00Z'}} />);
    expect((screen.getByPlaceholderText('Storefront URL slug') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('You can change your URL again on :date.')).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Upgrade'})).toBeNull();
  });

  it('keeps the legacy link label and respects explicit disabling', () => {
    render(<UrlForm disabled />);
    const slug = screen.getByPlaceholderText('Back-half (Optional)') as HTMLInputElement;
    expect(screen.getByText('Back-half (optional)')).toBeTruthy();
    expect(slug.disabled).toBe(true);
    expect((screen.getByRole('button', {name: 'Default domain'}) as HTMLButtonElement).disabled).toBe(true);
  });

  it.each([true, false])('preserves plan restrictions for storefront=%s', storefront => {
    mocks.locked = true;
    render(<UrlForm storefront={storefront} />);
    const slug = screen.getByPlaceholderText(storefront ? 'Storefront URL slug' : 'Back-half (Optional)') as HTMLInputElement;
    expect(slug.disabled).toBe(true);
    expect((screen.getByRole('button', {name: 'Default domain'}) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(storefront ? 'Your current plan does not include URL customization.' : 'Your current plan does not include back-half editing.')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Upgrade'})).toBeTruthy();
  });
});

describe('create storefront', () => {
  it('regenerates a locked Free URL after a server validation rejection so the creator can retry', async () => {
    mocks.locked = true;
    mocks.backHalfMax = 10;
    mocks.user = {name: 'chatgpt-tester', email: 'chatgpt-tester@example.com'};
    let latestOnError: ((error: unknown) => void) | undefined;
    let submittedSlug = '';

    mocks.mutate.mockImplementation((values, callbacks) => {
      submittedSlug = values.back_half;
      latestOnError = callbacks.onError;
    });

    render(<CreateBiolinkDialog open />);
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByRole('textbox', {name: 'Storefront name'});
    const slug = within(dialog).getByPlaceholderText('Storefront URL slug') as HTMLInputElement;
    fireEvent.change(name, {target: {value: 'QA collision recovery'}});
    fireEvent.submit(name.closest('form')!);

    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledOnce());
    expect(submittedSlug).toBe('chatgpt-te');
    latestOnError?.({
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          message: 'The given data was invalid.',
          errors: {back_half: ['The back half has already been taken.']},
        },
      },
    });

    await waitFor(() => expect(slug.value).toBe('rrrrrr'));
    expect(slug.disabled).toBe(true);
    expect(mocks.toastError).toHaveBeenCalledOnce();
    expect(mocks.formQueryError).not.toHaveBeenCalled();
    expect(mocks.mutate).toHaveBeenCalledOnce();

    fireEvent.submit(name.closest('form')!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(2));
    expect(submittedSlug).toBe('rrrrrr');
  });

  it('keeps editable Pro URL errors on the form', async () => {
    mocks.locked = false;
    let latestOnError: ((error: unknown) => void) | undefined;
    mocks.mutate.mockImplementation((_values, callbacks) => {
      latestOnError = callbacks.onError;
    });

    render(<CreateBiolinkDialog open />);
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByRole('textbox', {name: 'Storefront name'});
    fireEvent.change(name, {target: {value: 'QA Pro URL'}});
    fireEvent.submit(name.closest('form')!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledOnce());

    const error = {
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          message: 'The given data was invalid.',
          errors: {back_half: ['The back half has already been taken.']},
        },
      },
    };
    latestOnError?.(error);

    expect(mocks.formQueryError).toHaveBeenCalledWith(
      error,
      expect.anything(),
    );
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('keeps the locked Free creator default within the configured slug limit', async () => {
    mocks.locked = true;
    mocks.backHalfMax = 10;
    mocks.user = {name: 'chatgpt-tester', email: 'chatgpt-tester@example.com'};

    render(<CreateBiolinkDialog open />);
    const slug = await screen.findByPlaceholderText('Storefront URL slug') as HTMLInputElement;

    expect(slug.value).toBe('chatgpt-te');
    expect(slug.value.length).toBeLessThanOrEqual(10);
    expect(slug.maxLength).toBe(10);
    expect(slug.disabled).toBe(true);
  });

  it.each(['dashboard', 'admin'])('submits existing API fields and navigates after success in %s', async routeType => {
    mocks.routeType = routeType;
    const onOpenChange = vi.fn();
    mocks.mutate.mockImplementation((_values, callbacks) => callbacks.onSuccess({data: {id: 19}}));
    render(<CreateBiolinkDialog open onOpenChange={onOpenChange} />);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', {name: 'Create storefront'})).toBeTruthy();
    const name = within(dialog).getByRole('textbox', {name: 'Storefront name'});
    const slug = within(dialog).getByPlaceholderText('Storefront URL slug');
    fireEvent.change(name, {target: {value: 'My storefront'}});
    fireEvent.change(slug, {target: {value: 'my-store'}});
    fireEvent.submit(name.closest('form')!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith(
      {name: 'My storefront', back_half: 'my-store', domain_id: 0},
      expect.objectContaining({onSuccess: expect.any(Function), onError: expect.any(Function)}),
    ));
    expect(mocks.navigate).toHaveBeenCalledWith('/' + routeType + '/stores/19');
    expect(mocks.toast).toHaveBeenCalledOnce();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    if (routeType === 'dashboard') {
      expect(mocks.select).toHaveBeenCalledWith(19);
    } else {
      expect(mocks.select).not.toHaveBeenCalled();
    }
  });
});
