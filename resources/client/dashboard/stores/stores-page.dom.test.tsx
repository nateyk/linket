/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import type {Store} from '@app/gen/schemas/store';
import type {ReactNode} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {MemoryRouter} from 'react-router';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {BiolinkCard, Component} from './stores-page';

// Base UI's dropdown scroll area checks animations after opening or closing.
// jsdom does not implement the Web Animations API.
if (!Element.prototype.getAnimations) {
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  });
}

const clipboard = vi.hoisted(() => ({copy: vi.fn(() => true)}));
const notifications = vi.hoisted(() => ({success: vi.fn()}));

vi.mock('copy-to-clipboard', () => ({default: clipboard.copy}));
vi.mock('@shadcn/toast/toast', () => ({toast: notifications}));

// The tab title is covered by dashboard-section-header-consistency.test.ts;
// these DOM tests render the page without the settings provider.
vi.mock('@common/seo/static-page-title', () => ({
  StaticPageTitle: () => null,
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message, values}: {message: string; values?: Record<string, ReactNode>}) => (
    <span>
      {message
        .split(/(:\w+)/g)
        .map(part =>
          part.startsWith(':') ? (values?.[part.slice(1)] ?? part) : part,
        )}
    </span>
  ),
}));
vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({
    trans: ({message, values}: {message: string; values?: Record<string, string>}) =>
      message.replace(/:(\w+)/g, (_, key: string) => values?.[key] ?? ':' + key),
  }),
}));
vi.mock('@ui/i18n/formatted-number', () => ({
  FormattedNumber: ({value}: {value: number}) => <span>{value}</span>,
}));
vi.mock('@app/dashboard/use-datatable-route-type', () => ({
  useDatatableRouteType: () => ({routeType: 'dashboard'}),
}));
const list = vi.hoisted(() => vi.fn());
vi.mock('@app/dashboard/stores/stores-queries', () => ({
  listStoresOptions: () => ({queryKey: ['stores'], queryFn: list}),
  dashboardStoresListOptions: () => ({queryKey: ['stores'], queryFn: list}),
}));
vi.mock('@common/workspace/workspace-store', () => ({
  useWorkspaceStore: (select: (state: any) => unknown) => select({activeWorkspace: {id: 1}}),
}));
vi.mock('@shadcn/table/utils/use-table-query-state', () => ({
  useTableQueryState: () => ({searchParams: {}, setQueryState: vi.fn()}),
}));
vi.mock('@common/ui/dashboard/dashboard-layout', () => ({
  DashboardLayout: {
    MainSection: 'main',
    SectionHeader: 'header',
    SidebarToggle: () => null,
    SectionTitle: 'h1',
    SectionContent: 'section',
    SectionScrollContainer: 'div',
  },
}));
vi.mock('@app/dashboard/stores/store-editor/create-biolink-dialog', () => ({
  CreateBiolinkDialog: ({open, onOpenChange}: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
  }) => open ? (
    <div role="dialog" aria-label="Create storefront">
      <button type="button" onClick={() => onOpenChange?.(false)}>Cancel</button>
    </div>
  ) : null,
}));

const store = {
  id: 9,
  name: 'Nate Anon',
  short_url: 'https://linket.example/novalife',
  clicks_count: 4,
  unique_visitors_count: 2,
  profile_config: {},
} as Store;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  list.mockReset();
});

const emptyList = {data: [], links: {next: null, prev: null}, meta: {per_page: 15}};

function showStores(state?: {openStoreCreation: boolean}) {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{pathname: '/dashboard/stores', state}]}>
        <Component />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

it('opens the existing creation dialog for the checklist link and allows cancellation', async () => {
  list.mockResolvedValue(emptyList);
  showStores({openStoreCreation: true});

  expect(screen.getByRole('dialog', {name: 'Create storefront'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await screen.findByText('No storefront yet')).toBeTruthy();
  expect(screen.getByText('Create a storefront to start selling your products and services.')).toBeTruthy();
});

it('keeps the store header visible while loading and retries only the failed list', async () => {
  let fail: (reason: Error) => void = () => {};
  list.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  list.mockResolvedValueOnce({...emptyList, data: [store]});
  const client = showStores();
  await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('heading', {name: 'My Store'})).toBeTruthy();
  expect(screen.getByText('Loading storefronts')).toBeTruthy();
  expect(screen.queryByText('No storefront yet')).toBeNull();
  client.setQueryData(['unrelated'], {cached: true});
  await act(async () => fail(new Error('offline')));
  expect(await screen.findByText('There was an issue loading this page')).toBeTruthy();
  expect(screen.queryByText('No storefront yet')).toBeNull();
  fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
  expect(await screen.findByRole('button', {name: 'Edit Nate Anon'})).toBeTruthy();
  expect(list).toHaveBeenCalledTimes(2);
  expect(client.getQueryData(['unrelated'])).toEqual({cached: true});
});

it('keeps last successful storefronts visible when a background refresh fails', async () => {
  list.mockResolvedValueOnce({...emptyList, data: [store]});
  list.mockRejectedValueOnce(new Error('temporary outage'));
  list.mockResolvedValueOnce({...emptyList, data: [{...store, name: 'Updated store'}]});
  const client = showStores();
  expect(await screen.findByRole('button', {name: 'Edit Nate Anon'})).toBeTruthy();
  await act(async () => { await client.invalidateQueries({queryKey: ['stores']}); });
  expect(await screen.findByText('Unable to refresh storefronts')).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Edit Nate Anon'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
  expect(await screen.findByRole('button', {name: 'Edit Updated store'})).toBeTruthy();
  expect(screen.queryByText('Unable to refresh storefronts')).toBeNull();
});

describe('storefront profile card', () => {
  it('shows the default storefront icon when no avatar is uploaded', () => {
    const {container} = render(
      <BiolinkCard biolink={store} onClick={vi.fn()} onInsights={vi.fn()} />,
    );

    expect(screen.getByRole('listitem')).toBeTruthy();
    expect(container.querySelector('[data-slot="item-media"] img')).toBeNull();
    expect(container.querySelector('.lucide-layout-panel-top')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByRole('button', {name: '4 clicks'}).textContent).toBe('4');
    expect(screen.queryByText(/unique IPs/)).toBeNull();
  });


  it('keeps unique-IP statistics off the card even when unavailable', () => {
    render(
      <BiolinkCard
        biolink={{...store, unique_visitors_count: undefined}}
        onClick={vi.fn()}
        onInsights={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', {name: '4 clicks'}).textContent).toBe('4');
    expect(screen.queryByText(/unique IPs/)).toBeNull();
  });

  it('keeps the compact card in one row with a clickable URL and token border', () => {
    const {container} = render(
      <BiolinkCard biolink={store} onClick={vi.fn()} onInsights={vi.fn()} />,
    );

    const card = screen.getByRole('listitem');
    expect(card.className).toContain('border-border');
    expect(card.className).toContain('bg-card');
    expect(card.className).toContain('rounded-card');
    expect(card.className).toContain('flex-nowrap');
    expect(card.getAttribute('data-size')).toBe('xs');
    expect(card.className).toContain('motion-reduce:transition-none');
    expect(card.className).not.toContain('cursor-pointer');
    const cardHoverClasses = card.className
      .split(/\s+/)
      .filter(className => className.startsWith('hover:'));
    expect(cardHoverClasses).toEqual(['hover:shadow-sm']);

    const url = screen.getByRole('link', {name: 'linket.example/novalife'});
    expect(url.getAttribute('href')).toBe(store.short_url);
    expect(url.getAttribute('target')).toBe('_blank');
    expect(url.getAttribute('rel')).toContain('noopener');
    expect(url.className).toContain('truncate');
    expect(screen.queryByRole('button', {name: 'Copy link'})).toBeNull();

    const actions = container.querySelector('[data-slot="item-actions"]') as HTMLElement;
    expect(actions.className).toContain('shrink-0');
    expect(actions.className).not.toContain('basis-full');
    const count = screen.getByRole('button', {name: '4 clicks'});
    expect(actions.contains(count)).toBe(true);
    expect(count.className).toContain('rounded-full');
    expect(count.className).toContain('border-border');
    expect(count.textContent).toBe('4');
    const menu = screen.getByRole('button', {name: 'Storefront actions'});
    expect(actions.contains(menu)).toBe(true);
    expect(menu.className).toContain('size-10');
  });

  it('truncates a long URL without moving the actions below the card', () => {
    const longUrl = 'https://linket.example/' + 'very-long-segment-'.repeat(20);
    const {container} = render(
      <BiolinkCard
        biolink={{...store, short_url: longUrl}}
        onClick={vi.fn()}
        onInsights={vi.fn()}
      />,
    );
    const url = screen.getByRole('link');
    expect(url.getAttribute('href')).toBe(longUrl);
    expect(url.className).toContain('min-w-0');
    expect(url.className).toContain('truncate');
    expect(container.querySelector('[data-slot="item-content"]')?.className).toContain('min-w-0');
    expect(screen.getByRole('button', {name: 'Storefront actions'})).toBeTruthy();
  });

  it('shows zero clicks when the API omits the click count', () => {
    const insights = vi.fn();
    const edit = vi.fn();
    render(
      <BiolinkCard
        biolink={{...store, clicks_count: undefined}}
        onClick={edit}
        onInsights={insights}
      />,
    );

    const count = screen.getByRole('button', {name: '0 clicks'});
    expect(count.textContent).toBe('0');
    fireEvent.click(count);
    expect(insights).toHaveBeenCalledOnce();
    expect(edit).not.toHaveBeenCalled();
  });

  it('opens insights from the click count without opening the editor', () => {
    const edit = vi.fn();
    const insights = vi.fn();
    render(<BiolinkCard biolink={store} onClick={edit} onInsights={insights} />);
    fireEvent.click(screen.getByRole('button', {name: '4 clicks'}));
    expect(insights).toHaveBeenCalledOnce();
    expect(edit).not.toHaveBeenCalled();
  });

  it('shows the uploaded image, normalizes storage URLs, and restores the icon if loading fails', () => {
    const {container} = render(
      <BiolinkCard
        biolink={{
          ...store,
          profile_config: {avatar_url: '/storage/creator-avatar.webp'},
        }}
        onClick={vi.fn()}
        onInsights={vi.fn()}
      />,
    );

    const image = container.querySelector('[data-slot="item-media"] img') as HTMLImageElement;
    expect(image).toBeTruthy();
    expect(image.getAttribute('src')).toBe('/storage/creator-avatar.webp');
    expect(image.getAttribute('alt')).toBe('');
    expect(container.querySelector('.lucide-layout-panel-top')).toBeNull();

    fireEvent.error(image);
    expect(container.querySelector('[data-slot="item-media"] img')).toBeNull();
    expect(container.querySelector('.lucide-layout-panel-top')).toBeTruthy();
  });

  it('copies the public profile URL from the menu without navigating into the editor', async () => {
    const edit = vi.fn();
    render(
      <BiolinkCard biolink={store} onClick={edit} onInsights={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Storefront actions'}));
    fireEvent.click(await screen.findByRole('menuitem', {name: 'Copy link'}));

    expect(clipboard.copy).toHaveBeenCalledWith(store.short_url);
    expect(notifications.success).toHaveBeenCalledOnce();
    expect(edit).not.toHaveBeenCalled();

    // Reopen the menu before the clipboard success state expires.
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', {name: 'Storefront actions'}));
    expect(await screen.findByRole('menuitem', {name: 'Link copied'})).toBeTruthy();
    expect(edit).not.toHaveBeenCalled();
  });

  it('provides a keyboard-focusable edit button and keeps actions separate', () => {
    const edit = vi.fn();
    const {container} = render(
      <BiolinkCard biolink={store} onClick={edit} onInsights={vi.fn()} />,
    );

    const editButton = screen.getByRole('button', {name: 'Edit Nate Anon'});
    expect(editButton.getAttribute('type')).toBe('button');
    fireEvent.click(editButton);
    expect(edit).toHaveBeenCalledOnce();

    fireEvent.click(container.querySelector('[data-slot="item"]') as HTMLElement);
    expect(edit).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', {name: 'Storefront actions'})).toBeTruthy();
    expect(screen.getByRole('link', {name: 'linket.example/novalife'})).toBeTruthy();
  });
});
