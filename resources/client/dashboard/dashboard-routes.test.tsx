import {
  dashboardRoutes,
  normalizeHomepageValue,
  sharedDashboardRoutes,
} from '@app/dashboard/dashboard-routes';
import {getBootstrapData, mergeBootstrapData, setBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import fs from 'node:fs';
import {afterEach, describe, test, expect, vi} from 'vitest';
import {createMemoryRouter, matchRoutes} from 'react-router';
import {creatorDashboardEntryRoutes} from './creator-dashboard-entry-routes';
import {apiClient, queryClient} from '@common/http/query-client';
import {dashboardSalesOptions, defaultDashboardDateRange} from '@app/dashboard/dashboard-sales-queries';
import {useWorkspaceStore} from '@common/workspace/workspace-store';
import {dashboardStoresListOptions} from '@app/dashboard/stores/stores-queries';

describe('storefront-first IA hardening — creator hides legacy link tools (Task 9)', () => {
  const legacyPaths = [
    'links',
    'links/:linkId',
    'qr-codes',
    'qr-codes/:qrCodeId',
    'folders',
    'folders/:folderId',
    'folders/:folderId/links/:linkId',
    'folders/:folderId/links/:linkId/edit',
    'custom-domains',
    'custom-domains/:domainId',
    'link-overlays',
    'link-overlays/new',
    'link-overlays/:overlayId',
    'link-pages',
    'link-pages/new',
    'link-pages/:pageId',
  ];

  test('creator dashboard does not expose admin link tools', () => {
    const dashboardPaths = sharedDashboardRoutes('dashboard').map(
      (r: any) => r.path,
    );
    for (const p of legacyPaths) {
      expect(dashboardPaths, `dashboard must not expose "${p}"`).not.toContain(
        p,
      );
    }
  });

  test('creator dashboard keeps storefront + pixels (and legacy biolink redirect)', () => {
    const paths = sharedDashboardRoutes('dashboard').map((r: any) => r.path);
    expect(paths).toContain('stores/:storeId');
    expect(paths).toContain('biolinks/:biolinkId');
    expect(paths).toContain('pixels');
  });

  test('admin retains legacy link tools', () => {
    const adminPaths = sharedDashboardRoutes('admin').map((r: any) => r.path);
    for (const p of legacyPaths) {
      expect(adminPaths, `admin must retain "${p}"`).toContain(p);
    }
    expect(adminPaths).toContain('pixels');
    expect(adminPaths).toContain('stores/:storeId');
    expect(adminPaths).toContain('biolinks/:biolinkId');
  });

  test('dashboard top-level nav is storefront-first (menus already correct)', async () => {
    // validates the dashboardRoutes children include stores + biolinks redirect, not legacy top-level links
    const children = dashboardRoutes[0].children!.map((c: any) => c.path);
    expect(children).toContain('stores');
    expect(children).toContain('biolinks');
    expect(children).not.toContain('links');
    expect(children).not.toContain('folders');
  });
});

describe('dashboard routes aliases', () => {
  test('canonical stores and legacy biolinks redirect', () => {
    const strs = dashboardRoutes[0].children!.map((c: any) => c.path);
    expect(strs).toContain('stores');
    // legacy should still exist as redirect
    expect(strs).toContain('biolinks');
  });

  test('orders is canonical and legacy sales routes redirect with filters', async () => {
    const children = dashboardRoutes[0].children!;
    expect(children.map(c => c.path)).toContain('orders');

    for (const path of ['sales-payouts', 'sales-payments']) {
      const route = children.find(c => c.path === path) as any;
      expect(route).toBeTruthy();
      expect(route.lazy).toBeUndefined();

      const redirected = await route.loader({
        request: {
          url: `http://localhost/dashboard/${path}?status=manual_review&page=2`,
        },
      });
      expect(redirected.headers.get('Location')).toBe(
        '/dashboard/orders?status=manual_review&page=2',
      );
    }
  });

  test('sharedDashboardRoutes includes canonical stores/:storeId and legacy biolinks/:biolinkId', () => {
    const shared = sharedDashboardRoutes('dashboard').map((r: any) => r.path);
    expect(shared).toContain('stores/:storeId');
    expect(shared).toContain('biolinks/:biolinkId');
  });

  test('sharedDashboardRoutes admin also aliases', () => {
    const sharedAdmin = sharedDashboardRoutes('admin').map((r: any) => r.path);
    expect(sharedAdmin).toContain('stores/:storeId');
    expect(sharedAdmin).toContain('biolinks/:biolinkId');
  });

  test('stores prefetch does not block navigation, and uses the mounted page cache key', () => {
    const prefetch = vi.spyOn(queryClient, 'prefetchQuery').mockReturnValue(new Promise(() => {}));
    try {
      const route = dashboardRoutes[0].children!.find(c => c.path === 'stores')!;
      const result = (route.loader as (args: {request: Request}) => unknown)({request: new Request('http://localhost/dashboard/stores?page=2')});
      expect(result).toBeNull();
      expect(prefetch).toHaveBeenCalledTimes(1);
      expect(prefetch.mock.calls[0]![0].queryKey).toEqual(dashboardStoresListOptions({page: '2'}).queryKey);
    } finally {
      prefetch.mockRestore();
    }
  });

  test('dashboard list cache is isolated by workspace', () => {
    const original = useWorkspaceStore.getState().activeWorkspace;
    try {
      useWorkspaceStore.setState({activeWorkspace: {id: 1} as any});
      const first = dashboardStoresListOptions().queryKey;
      expect(first[1]).toEqual(expect.objectContaining({workspace_id: '1'}));
      useWorkspaceStore.setState({activeWorkspace: {id: 2} as any});
      expect(dashboardStoresListOptions().queryKey).not.toEqual(first);
      expect(dashboardStoresListOptions({workspace_id: 'all'}).queryKey[1]).toEqual(expect.objectContaining({workspace_id: '2'}));
    } finally {
      useWorkspaceStore.setState({activeWorkspace: original});
    }
  });

  test('dashboard stores loader uses storesBaseKey', async () => {
    const {storesBaseKey, biolinksBaseKey} =
      await import('@app/dashboard/stores/stores-queries');
    expect(storesBaseKey).toEqual(['stores']);
    expect(biolinksBaseKey).toEqual(['stores']);
    expect(biolinksBaseKey).toEqual(storesBaseKey);
  });
});

describe('course product creation', () => {
  test('uses a dedicated course creation route', () => {
    const paths = dashboardRoutes[0].children!.map(route => route.path);

    expect(paths).toContain('items/new/course');
  });

  test('uses a dedicated course analytics route', () => {
    const paths = dashboardRoutes[0].children!.map(route => route.path);

    expect(paths).toContain('items/:productId/course/analytics');
  });

  test('loads course analytics only through the dashboard route tree', () => {
    const appRouterSource = fs.readFileSync(
      'resources/client/app-router.tsx',
      'utf8',
    );

    expect(appRouterSource).not.toContain('CourseAnalyticsPage');
    expect(appRouterSource).not.toContain(
      "path: 'dashboard/items/:productId/course/analytics'",
    );
  });

  test('course redirect forwards wizard params', async () => {
    const details = dashboardRoutes[0].children!.find(
      (r: any) => r.path === 'items/new/details',
    ) as any;
    const redirected = await details.loader({
      request: {
        url: 'http://localhost/dashboard/items/new/details?type=course&price_cents=1999&billing=paid',
      },
    });
    expect(redirected.headers.get('Location')).toBe(
      '/dashboard/items/new/course?price_cents=1999&billing=paid',
    );
    const passthrough = await details.loader({
      request: {
        url: 'http://localhost/dashboard/items/new/details?type=ebook',
      },
    });
    expect(passthrough.headers.get('Location')).toBe(
      '/dashboard/items/new/ebook',
    );
  });

  test('legacy invalid product types return to the one-step selector', async () => {
    const details = dashboardRoutes[0].children!.find(
      (r: any) => r.path === 'items/new/details',
    ) as any;
    const response = await details.loader({
      request: {url: 'http://localhost/dashboard/items/new/details?type=invalid'},
    });
    expect(response.headers.get('Location')).toBe('/dashboard/items/new');
  });

  test('typed create route exists and rejects unsupported type', async () => {
    const route = dashboardRoutes[0].children!.find(
      (r: any) => r.path === 'items/new/:creationType',
    ) as any;
    expect(route).toBeDefined();
    const invalid = await route.loader({params: {creationType: 'unknown'}});
    expect(invalid.headers.get('Location')).toBe('/dashboard/items/new');
    const valid = await route.loader({params: {creationType: 'audio'}});
    expect(valid).toBeNull();
  });
});

describe('buyer course routes', () => {
  test('does not expose learner pages in the seller dashboard', () => {
    const paths = dashboardRoutes[0].children!.map(route => route.path);

    expect(paths).not.toContain('my-courses');
    expect(paths).not.toContain('learn/:courseId');
    expect(paths).not.toContain('learn/:courseId/lessons/:lessonId');
  });
});

describe('dashboard homepage setting', () => {
  const indexRoute = () =>
    dashboardRoutes[0].children!.find((r: any) => r.index) as any;

  afterEach(() => {
    mergeBootstrapData({settings: undefined} as any);
  });

  test('normalizeHomepageValue maps the legacy value to items', () => {
    expect(normalizeHomepageValue('digital-products')).toBe('items');
    expect(normalizeHomepageValue('items')).toBe('items');
    expect(normalizeHomepageValue('stores')).toBe('stores');
    expect(normalizeHomepageValue('sales-payouts')).toBe('orders');
    expect(normalizeHomepageValue('orders')).toBe('orders');
    expect(normalizeHomepageValue(undefined)).toBe('');
  });

  test('overview starts the exact shared sales query without waiting for the API', async () => {
    const originalBootstrap = getBootstrapData();
    const originalWorkspace = useWorkspaceStore.getState().activeWorkspace;
    const prefetch = vi.spyOn(queryClient, 'prefetchQuery').mockReturnValue(new Promise(() => {}));
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({data: {}});
    try {
      mergeBootstrapData({user: {id: 99}, settings: {dashboard: {homepage: undefined}}} as any);
      useWorkspaceStore.setState({activeWorkspace: {id: 7} as any});
      expect(indexRoute().loader()).toBeNull();
      expect(prefetch).toHaveBeenCalledTimes(1);
      const options = dashboardSalesOptions(7, defaultDashboardDateRange());
      expect(prefetch.mock.calls[0]![0].queryKey).toEqual(options.queryKey);

      // A later retry must remain attached to the original query's workspace.
      useWorkspaceStore.setState({activeWorkspace: {id: 8} as any});
      expect(dashboardSalesOptions(8, defaultDashboardDateRange()).queryKey).not.toEqual(options.queryKey);
      const signal = new AbortController().signal;
      await (options.queryFn as (context: {signal: AbortSignal}) => Promise<unknown>)({signal});
      expect(get).toHaveBeenCalledWith('/api/v1/storefront/direct-orders', expect.objectContaining({
        params: expect.objectContaining({workspace_id: 7, gateway: 'chapa', per_page: 5}),
        signal,
      }));

      mergeBootstrapData({settings: {dashboard: {homepage: 'items'}}} as any);
      expect(indexRoute().loader().headers.get('Location')).toBe('/dashboard/items');
      expect(prefetch).toHaveBeenCalledTimes(1);

      mergeBootstrapData({user: null, settings: {dashboard: {homepage: undefined}}} as any);
      expect(indexRoute().loader()).toBeNull();
      expect(prefetch).toHaveBeenCalledTimes(1);
    } finally {
      prefetch.mockRestore();
      get.mockRestore();
      useWorkspaceStore.setState({activeWorkspace: originalWorkspace});
      setBootstrapData(originalBootstrap);
    }
  });

  test('react router runs the Overview prefetch before its lazy module resolves', async () => {
    const originalBootstrap = getBootstrapData();
    const originalWorkspaces = useWorkspaceStore.getState();
    const prefetch = vi.spyOn(queryClient, 'prefetchQuery').mockReturnValue(new Promise(() => {}));
    let release: () => void = () => {};
    const loadingPage = new Promise<void>(resolve => {release = resolve;});
    const lazy = vi.fn(async () => {
      await loadingPage;
      return {Component: () => null};
    });
    const workspace = {id: 7} as any;
    mergeBootstrapData({user: {id: 99}, settings: {dashboard: {homepage: undefined}}} as any);
    useWorkspaceStore.setState({workspaces: [workspace], activeWorkspace: workspace});
    // Real React Router + production middleware and loader. Only the lazy
    // page factory is controlled so we can prove the waterfall is gone.
    const router = createMemoryRouter([{
      path: '/dashboard',
      middleware: dashboardRoutes[0].middleware,
      children: [{index: true, loader: indexRoute().loader, lazy}],
    }], {initialEntries: ['/dashboard']});
    try {
      await vi.waitFor(() => {
        expect(lazy).toHaveBeenCalledTimes(1);
        expect(prefetch).toHaveBeenCalledTimes(1);
      });
      expect(router.state.initialized).toBe(false);
      release();
      await vi.waitFor(() => expect(router.state.initialized).toBe(true));
      expect(router.state.errors).toBeNull();
    } finally {
      release();
      router.dispose();
      prefetch.mockRestore();
      useWorkspaceStore.setState({
        workspaces: originalWorkspaces.workspaces,
        activeWorkspace: originalWorkspaces.activeWorkspace,
      });
      setBootstrapData(originalBootstrap);
    }
  });

  test('index loader redirects the old sales homepage to orders', async () => {
    mergeBootstrapData({settings: {dashboard: {homepage: 'sales-payouts'}}} as any);
    const redirected = await indexRoute().loader();
    expect(redirected.headers.get('Location')).toBe('/dashboard/orders');
  });

  test('index loader redirects a legacy stored homepage to items', async () => {
    mergeBootstrapData({settings: {dashboard: {homepage: 'digital-products'}}} as any);
    const redirected = await indexRoute().loader();
    expect(redirected.headers.get('Location')).toBe('/dashboard/items');
  });

  test('index loader redirects the renamed homepage to items', async () => {
    mergeBootstrapData({settings: {dashboard: {homepage: 'items'}}} as any);
    const redirected = await indexRoute().loader();
    expect(redirected.headers.get('Location')).toBe('/dashboard/items');
  });
});


describe('standalone private course preview authorization and workspace context', () => {
  test('route shares creator auth and resolves an active workspace before loading', async () => {
    const route = dashboardRoutes.find(r => r.path === 'dashboard/items/:productId/course/preview')!;
    expect(route.middleware).toBe(dashboardRoutes[0].middleware);
    const [requireCreator, initWorkspace] = route.middleware as unknown as [() => void, () => Promise<void>];
    const originalBootstrap = getBootstrapData();
    const originalWorkspaces = useWorkspaceStore.getState().workspaces;
    const ensure = vi.spyOn(queryClient, 'ensureQueryData').mockResolvedValue({data: [{id: 7}]});
    const init = vi.spyOn(useWorkspaceStore.getState(), 'init').mockImplementation(() => {});
    try {
      mergeBootstrapData({user: null} as never);
      try {
        requireCreator();
        throw new Error('Expected authentication redirect');
      } catch (response) {
        expect(response).toBeInstanceOf(Response);
        expect((response as Response).headers.get('Location')).toBe('/login');
      }
      mergeBootstrapData({user: {id: 99}} as never);
      expect(requireCreator()).toBeUndefined();
      useWorkspaceStore.setState({workspaces: []});
      await initWorkspace();
      expect(ensure).toHaveBeenCalledTimes(1);
      expect(init).toHaveBeenCalledWith([{id: 7}]);
      useWorkspaceStore.setState({workspaces: [{id: 7}] as never});
      await initWorkspace();
      expect(ensure).toHaveBeenCalledTimes(1);
    } finally {
      ensure.mockRestore();
      init.mockRestore();
      useWorkspaceStore.setState({workspaces: originalWorkspaces});
      setBootstrapData(originalBootstrap);
    }
  });
});


describe('lightweight creator entry matches the canonical dashboard routes', () => {
  test.each([
    ['/dashboard/items/6/course/preview', 'dashboard/items/:productId/course/preview'],
    ['/dashboard/items/new/digital?price_cents=100', 'items/new/:creationType'],
    ['/dashboard/biolinks', 'dashboard/biolinks'],
    ['/dashboard/biolinks/9', 'dashboard/biolinks/:biolinkId'],
  ])('preserves %s', (path, expected) => {
    expect(matchRoutes(creatorDashboardEntryRoutes, path)?.at(-1)?.route.path).toBe(expected);
  });

  test('unknown creator path remains eligible for full-tree fallback', () => {
    expect(matchRoutes(creatorDashboardEntryRoutes, '/dashboard/unknown/route')).toBeNull();
  });
});
