import {DatatableRouteType} from '@app/dashboard/use-datatable-route-type';
import {dashboardReadQueryOptions} from '@app/dashboard/shared/dashboard-read-query-options';
import {trackCreatorEventOnce} from '@common/analytics/creator-conversions';
import {
  changeStoreContentOrder,
  createStore,
  createStoreLink,
  deleteStore,
  detachStoreLink,
  listStores,
  retrieveStore,
  updateStore,
  updateStoreLink,
} from '@app/gen/stores';
import {
  createStoreWidget,
  deleteStoreWidget,
  updateStoreWidget,
} from '@app/gen/store-widgets';
import {updateStoreAppearance} from '@app/gen/store-appearance';
import {queryClient} from '@common/http/query-client';
import {useWorkspaceStore} from '@common/workspace/workspace-store';
import {mutationOptions, queryOptions} from '@tanstack/react-query';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {removeEmptyValuesFromObject} from '@ui/utils/objects/remove-empty-values-from-object';
import {FirstParam, SecondParam, ThirdParam} from '@ui/utils/ts/extract-params';

// canonical key — MUST stay ['stores'] verbatim per spec (Task 3 preflight ruling)
export const storesBaseKey = ['stores'] as const;
// compat alias — old code still imports biolinksBaseKey
export const biolinksBaseKey = storesBaseKey;

export const listCurrentUserStoresOptions = () => {
  const workspaceId = useWorkspaceStore.getState().activeWorkspace?.id;
  return queryOptions({
    ...dashboardReadQueryOptions,
    queryKey: [...storesBaseKey, 'current-user', workspaceId ?? null],
    queryFn: ({signal}) => listStores({fields_preset: 'dashboard-list', workspace_id: workspaceId == null ? undefined : String(workspaceId)}, {signal, timeout: 15000}),
    initialData: () => {
      const bootstrapStores =
        ((getBootstrapData() as any).stores as any) ??
        ((getBootstrapData() as any).biolinks as any);
      if (!Array.isArray(bootstrapStores)) return undefined;
      const filtered = bootstrapStores.filter(
        b =>
          b.workspace_id === workspaceId,
      );
      if (filtered) {
        return {data: filtered} as any;
      }
    },
  });
};

export const listStoresOptions = (
  routeType: DatatableRouteType,
  search?: FirstParam<typeof listStores>,
) => {
  const params = removeEmptyValuesFromObject({...search});
  const workspaceId = useWorkspaceStore.getState().activeWorkspace?.id;
  if (routeType === 'admin') {
    params.workspace_id = 'all';
  } else if (workspaceId != null) {
    // A retry must use the originating workspace, not a newly selected cookie.
    params.workspace_id = String(workspaceId);
  } else {
    delete params.workspace_id;
  }
  return queryOptions({
    ...(routeType === 'dashboard' ? dashboardReadQueryOptions : {}),
    queryKey: routeType === 'dashboard'
      ? [...storesBaseKey, params, workspaceId ?? null]
      : [...storesBaseKey, params],
    queryFn: ({signal}) => listStores(params as any, {signal, timeout: routeType === 'dashboard' ? 10000 : 15000}),
    // A single fresh request is shared by route prefetch and the page.
    // Stale entries are refreshed on mount/focus rather than every transition.
    staleTime: routeType === 'dashboard' ? 15000 : 30000,
    refetchOnMount: routeType === 'dashboard' ? true : 'always',
    refetchOnWindowFocus: routeType === 'dashboard' ? true : 'always',
    retryOnMount: routeType !== 'dashboard',
  });
};

/** Match route prefetch and mounted list, including defaults and workspace. */
export const dashboardStoresListOptions = (
  search: Record<string, string | string[]> = {},
) => listStoresOptions('dashboard', {
  ...search,
  fields_preset: 'dashboard-list',
});

export const retrieveStoreOptions = (
  id: FirstParam<typeof retrieveStore>,
) => {
  return queryOptions({
    ...dashboardReadQueryOptions,
    queryKey: [...storesBaseKey, `${id}`],
    queryFn: ({signal}) => retrieveStore(id, {signal, timeout: 15000}),
  });
};

export const createStoreOptions = () => {
  return mutationOptions({
    mutationFn: (body: FirstParam<typeof createStore>) => createStore(body as any),
    onSuccess: response => {
      if (response.data?.id) trackCreatorEventOnce('storefront_created', String(response.data.id));
      queryClient.invalidateQueries({
        queryKey: storesBaseKey as unknown as string[],
      });
    },
  });
};

export const updateStoreOptions = (
  storeId: FirstParam<typeof updateStore>,
) => {
  return mutationOptions({
    mutationFn: (body: SecondParam<typeof updateStore>) =>
      updateStore(storeId, body as any),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: storesBaseKey as unknown as string[],
      });
    },
  });
};

export const deleteStoreOptions = () =>
  mutationOptions({
    mutationFn: (id: FirstParam<typeof deleteStore>) => deleteStore(id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: storesBaseKey as unknown as string[],
      });
    },
  });

const syncStoreContentCache = (storeId: string | number) => {
  queryClient.invalidateQueries({
    queryKey: [...storesBaseKey, `${storeId}`] as unknown as string[],
  });
};

export const createStoreLinkOptions = (
  storeId: FirstParam<typeof createStoreLink>,
) => {
  return mutationOptions({
    mutationFn: (body: SecondParam<typeof createStoreLink>) =>
      createStoreLink(storeId, body as any),
    onSuccess: () => syncStoreContentCache(storeId),
  });
};

export const updateStoreLinkOptions = (
  storeId: FirstParam<typeof updateStoreLink>,
  linkId: FirstParam<typeof updateStoreLink>,
) => {
  // second param is actually biolinkLinkId but keep signature compat
  return mutationOptions({
    mutationFn: (body: ThirdParam<typeof updateStoreLink>) =>
      updateStoreLink(storeId, linkId as any, body as any),
    onSuccess: () => syncStoreContentCache(storeId),
  });
};

export const detachStoreLinkOptions = (
  storeId: FirstParam<typeof detachStoreLink>,
  linkId: FirstParam<typeof detachStoreLink>,
) => {
  return mutationOptions({
    mutationFn: () => detachStoreLink(storeId, linkId as any),
    onSuccess: () => syncStoreContentCache(storeId),
  });
};

export const changeStoreContentOrderOptions = (
  storeId: FirstParam<typeof changeStoreContentOrder>,
) => {
  return mutationOptions({
    mutationFn: (body: SecondParam<typeof changeStoreContentOrder>) =>
      changeStoreContentOrder(storeId, body as any),
    onSuccess: () => syncStoreContentCache(storeId),
  });
};

export const createStoreWidgetOptions = (
  storeId: FirstParam<typeof createStoreWidget>,
) => {
  return mutationOptions({
    mutationFn: (body: SecondParam<typeof createStoreWidget>) =>
      createStoreWidget(storeId, body as any),
    onSuccess: () => syncStoreContentCache(storeId),
  });
};

export const updateStoreWidgetOptions = (
  storeId: FirstParam<typeof updateStoreWidget>,
  widgetId: FirstParam<typeof updateStoreWidget>,
) => {
  return mutationOptions({
    mutationFn: (body: ThirdParam<typeof updateStoreWidget>) =>
      updateStoreWidget(storeId, widgetId as any, body as any),
    onSuccess: () => syncStoreContentCache(storeId),
  });
};

export const deleteStoreWidgetOptions = (
  storeId: FirstParam<typeof deleteStoreWidget>,
  widgetId: SecondParam<typeof deleteStoreWidget>,
) => {
  return mutationOptions({
    mutationFn: () => deleteStoreWidget(storeId, widgetId as any),
    onSuccess: () => syncStoreContentCache(storeId),
  });
};

export const updateStoreAppearanceOptions = (
  storeId: FirstParam<typeof updateStoreAppearance>,
) => {
  return mutationOptions({
    mutationFn: (body: SecondParam<typeof updateStoreAppearance>) =>
      updateStoreAppearance(storeId, body as any),
    onSuccess: response => {
      queryClient.setQueryData([...storesBaseKey, `${storeId}`] as unknown as string[], response);
      queryClient.invalidateQueries({
        queryKey: [...storesBaseKey, 'current-user'] as unknown as string[],
      });
    },
  });
};

// ——— Legacy compat aliases (biolinks → stores) ———
export const listCurrentUserBiolinksOptions = listCurrentUserStoresOptions;
export const listBiolinksOptions = listStoresOptions;
export const retrieveBiolinkOptions = retrieveStoreOptions;
export const createBiolinkOptions = createStoreOptions;
export const updateBiolinkOptions = updateStoreOptions;
export const deleteBiolinkOptions = deleteStoreOptions;
export const createBiolinkLinkOptions = createStoreLinkOptions;
export const updateBiolinkLinkOptions = updateStoreLinkOptions;
export const detachBiolinkLinkOptions = detachStoreLinkOptions;
export const changeBiolinkContentOrderOptions = changeStoreContentOrderOptions;
export const createBiolinkWidgetOptions = createStoreWidgetOptions;
export const updateBiolinkWidgetOptions = updateStoreWidgetOptions;
export const deleteBiolinkWidgetOptions = deleteStoreWidgetOptions;
export const updateBiolinkAppearanceOptions = updateStoreAppearanceOptions;
