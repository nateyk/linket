/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {ShortUrlField} from '@app/dashboard/links/forms/short-url-field';
import {HookForm} from '@shadcn/forms/form/hook-form';
import type {ReactNode} from 'react';
import {useForm} from 'react-hook-form';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CreateBiolinkDialog} from './create-biolink-dialog';

const mocks = vi.hoisted(() => ({
  locked: false,
  backHalfMax: 50,
  user: {name: 'Test User', email: 'test@example.com'} as
    | {name: string | null; email: string}
    | null,
  mutate: vi.fn(),
  select: vi.fn(),
  navigate: vi.fn(),
  toast: vi.fn(),
  routeType: 'dashboard',
}));
vi.mock('@app/dashboard/upgrade/use-feature-status', () => ({
  useLinkFeatureStatus: () => ({disabled: mocks.locked}),
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({links: {back_half_min: 3, back_half_max: mocks.backHalfMax}, custom_domains: {allow_all_option: false}}),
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
  useSelectedStoreId: () => [null, mocks.select],
}));
vi.mock('@app/dashboard/use-datatable-route-type', () => ({
  useDatatableRouteType: () => ({routeType: mocks.routeType}),
}));
vi.mock('@common/ui/navigation/use-navigate', () => ({useNavigate: () => mocks.navigate}));
vi.mock('@common/http/errors/on-form-query-error', () => ({onFormQueryError: vi.fn()}));
vi.mock('@tanstack/react-query', () => ({
  useMutation: () => ({mutate: mocks.mutate, isPending: false}),
}));
vi.mock('@shadcn/toast/toast', () => ({toast: {success: mocks.toast}}));

beforeEach(() => {
  mocks.locked = false;
  mocks.backHalfMax = 50;
  mocks.user = {name: 'Test User', email: 'test@example.com'};
  mocks.routeType = 'dashboard';
  vi.clearAllMocks();
});
afterEach(cleanup);

function UrlForm({storefront, disabled}: {storefront?: boolean; disabled?: boolean}) {
  const form = useForm({defaultValues: {back_half: 'sample', domain_id: 0}});
  return (
    <HookForm.Root form={form} onSubmit={() => undefined}>
      <ShortUrlField domainName="domain_id" backHalfName="back_half" storefront={storefront} disabled={disabled} />
    </HookForm.Root>
  );
}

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
