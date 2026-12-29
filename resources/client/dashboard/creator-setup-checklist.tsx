import {dashboardReadQueryOptions} from '@app/dashboard/shared/dashboard-read-query-options';
import {useAuth} from '@common/auth/use-auth';
import {apiClient} from '@common/http/query-client';
import {Button, LinkButton} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Progress} from '@shadcn/progress/progress';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {
  CheckIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  ClipboardCheckIcon,
  PackageIcon,
  StoreIcon,
  WalletCardsIcon,
} from 'lucide-react';

type Store = {id: number};
type Product = {
  id: number;
  status: string;
  is_course?: boolean;
  course?: {published_at?: string | null} | null;
  files?: Array<{id: number}>;
  biolink_ids?: number[];
};
type ReceivingAccount = {
  is_active: boolean;
  status: string;
};
type ChecklistData = {
  stores: Store[];
  products: Product[];
  accounts: ReceivingAccount[];
};
type SetupResult = ChecklistData & {dismissed: boolean};

const dismissedResult: SetupResult = {dismissed: true, stores: [], products: [], accounts: []};

type SetupStep = {
  label: ReturnType<typeof message>;
  hint: ReturnType<typeof message>;
  action: ReturnType<typeof message>;
  icon: typeof StoreIcon;
  done: boolean;
  to?: string;
  state?: {openStoreCreation: true};
};

const unwrap = <T,>(response: {
  data: {data?: {data?: T[]} | T[]};
}): T[] => {
  const result = response.data.data;
  if (Array.isArray(result)) return result;
  return result?.data ?? [];
};

function getSetupSteps({stores, products, accounts}: ChecklistData): SetupStep[] {
  const store = stores[0];
  const activeProducts = products.filter(product => product.status !== 'archived');
  const productsWithContent = activeProducts.filter(product =>
    product.is_course ? Boolean(product.course) : Boolean(product.files?.length),
  );
  const publishableProducts = productsWithContent.filter(
    product =>
      product.status === 'approved' &&
      (!product.is_course || Boolean(product.course?.published_at)),
  );
  const storeIds = new Set(stores.map(item => item.id));
  const published = publishableProducts.some(
    product => product.biolink_ids?.some(id => storeIds.has(id)),
  );
  const incompleteProduct = activeProducts[0];
  const reviewProduct = productsWithContent[0];
  const canReview = Boolean(store && reviewProduct);
  const canPublish = publishableProducts.length > 0;
  let reviewRoute: string | undefined;
  if (store && reviewProduct) {
    reviewRoute = canPublish
      ? `/dashboard/stores/${store.id}`
      : productEditorRoute(reviewProduct);
  }

  return [
    {
      label: message('Create your storefront'),
      hint: message('Choose your store name and public link.'),
      action: message('Create storefront'),
      icon: StoreIcon,
      done: Boolean(store),
      to: '/dashboard/stores',
      state: {openStoreCreation: true},
    },
    {
      label: message('Add your first product'),
      hint: message('Set a price and add the content customers will receive.'),
      action: incompleteProduct
        ? message('Finish product')
        : message('Add product'),
      icon: PackageIcon,
      done: productsWithContent.length > 0,
      to: incompleteProduct
        ? productEditorRoute(incompleteProduct)
        : '/dashboard/items/new',
    },
    {
      label: message('Set up payouts'),
      hint: message('Choose where you want to receive withdrawals.'),
      action: message('Add payout account'),
      icon: WalletCardsIcon,
      done: accounts.some(
        account => account.is_active &&
          (account.status === 'pending_verification' || account.status === 'active'),
      ),
      to: '/account-settings/receiving-accounts',
    },
    {
      label: message('Review and publish'),
      hint: canReview
        ? message('Check approval and add your approved product to the storefront.')
        : message('Create a storefront and add a product to unlock this step.'),
      action: canPublish
        ? message('Review storefront')
        : message('Review product'),
      icon: ClipboardCheckIcon,
      done: published,
      to: reviewRoute,
    },
  ];
}

function productEditorRoute(product: Product) {
  return product.is_course
    ? `/dashboard/items/${product.id}/course`
    : `/dashboard/items/${product.id}/edit`;
}

async function saveDismissal(): Promise<SetupResult> {
  await apiClient.post('/api/v1/creator-setup/dismiss');
  return dismissedResult;
}

function wasDismissedLocally(userId: number): boolean {
  try {
    return localStorage.getItem(`creator-setup-checklist-dismissed-v1:${userId}`) === 'true';
  } catch {
    return false;
  }
}

async function loadSetup(userId: number, signal: AbortSignal): Promise<SetupResult> {
  const preference = await apiClient.get<{dismissed: boolean}>('/api/v1/creator-setup/preference', {signal, timeout: 15000});
  if (preference.data.dismissed) return dismissedResult;

  // Migrate the old per-account browser preference into durable storage.
  if (wasDismissedLocally(userId)) return saveDismissal();

  const [stores, products, accounts] = await Promise.all([
    apiClient.get('/api/v1/stores', {params: {per_page: 100, fields_preset: 'dashboard-list'}, signal, timeout: 15000}),
    apiClient.get('/api/v1/storefront/products', {params: {per_page: 100}, signal, timeout: 15000}),
    apiClient.get('/api/v1/items/payout-methods', {signal, timeout: 15000}),
  ]);

  return {
    dismissed: false,
    stores: unwrap<Store>(stores),
    products: unwrap<Product>(products),
    accounts: unwrap<ReceivingAccount>(accounts),
  };
}

export function CreatorSetupChecklist() {
  const {user} = useAuth();
  const {trans} = useTrans();
  const client = useQueryClient();
  const userId = user?.id;
  const queryKey = ['creator-setup-checklist', userId] as const;
  const query = useQuery<SetupResult>({
    ...dashboardReadQueryOptions,
    queryKey,
    enabled: userId != null,
    refetchOnMount: 'always',
    refetchInterval: query => query.state.data?.dismissed ? false : 30000,
    queryFn: ({signal}) => loadSetup(userId!, signal),
  });
  const dismissal = useMutation({
    mutationFn: (accountId: number) => {
      // The captured account ID is used by onSuccess to update its cache.
      void accountId;
      return saveDismissal();
    },
    onSuccess: async (result, accountId) => {
      const accountKey = ['creator-setup-checklist', accountId] as const;
      await client.cancelQueries({queryKey: accountKey, exact: true});
      client.setQueryData(accountKey, result);
    },
  });

  if (userId == null || query.data?.dismissed) return null;

  if (query.isPending && !query.data) {
    return (
      <section aria-labelledby="setup-title">
        <Card size="sm">
          <Card.Header>
            <Card.Title id="setup-title">
              <Trans message="Get your storefront ready to sell" />
            </Card.Title>
            <Card.Description>
              <Trans message="Loading setup progress…" />
            </Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-col gap-3">
            <Skeleton className="h-2 w-full" />
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3].map(index => <Skeleton key={index} className="h-14 w-full" />)}
            </div>
          </Card.Content>
        </Card>
      </section>
    );
  }

  if (!query.data) {
    return (
      <section aria-labelledby="setup-error-title">
        <Card size="sm">
          <Card.Header>
            <Card.Title id="setup-error-title">
              <Trans message="Storefront setup" />
            </Card.Title>
            <Card.Description className="text-destructive">
              <Trans message="Creator setup progress could not be loaded." />
            </Card.Description>
            <Card.Action>
              <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
                <Trans message="Retry" />
              </Button>
            </Card.Action>
          </Card.Header>
        </Card>
      </section>
    );
  }

  const steps = getSetupSteps(query.data);
  const completed = steps.filter(step => step.done).length;
  const percent = Math.round((completed / steps.length) * 100);
  const nextIndex = steps.findIndex(step => !step.done);
  const progressLabel = message(':completed of :total setup steps complete', {
    values: {completed, total: steps.length},
  });

  if (nextIndex === -1) {
    return (
      <section aria-labelledby="setup-title">
        <Card size="sm">
          <Card.Content className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <CheckCircle2Icon aria-hidden="true" className="size-7 shrink-0 text-positive" />
            <div className="min-w-0 flex-1">
              <h2 id="setup-title" className="font-semibold"><Trans message="Storefront setup complete" /></h2>
              <p className="mt-1 text-sm text-muted-foreground"><Trans {...progressLabel} /> · <Trans message="Your setup guide is finished." /></p>
              {dismissal.isError && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  <Trans message="Could not save your preference. Please try again." />
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 shrink-0 sm:min-h-8"
              aria-label={trans(message('Remove setup checklist from dashboard'))}
              disabled={dismissal.isPending}
              onClick={() => dismissal.mutate(userId)}
            >
              <Trans message={dismissal.isPending ? 'Saving…' : 'Done'} />
            </Button>
          </Card.Content>
        </Card>
      </section>
    );
  }

  return (
    <section aria-labelledby="setup-title">
      <Card size="sm" className="min-w-0">
        <Card.Header>
          <Card.Title id="setup-title" role="heading" aria-level={2} className="text-lg">
            <Trans message="Get your storefront ready to sell" />
          </Card.Title>
          <Card.Description>
            <Trans message="Complete the steps to start selling." />
          </Card.Description>
        </Card.Header>
        <Card.Content className="flex min-w-0 flex-col gap-4">
          <Progress.Root value={percent} aria-valuetext={trans(progressLabel)}>
            <Progress.Label className="text-sm text-muted-foreground" aria-live="polite">
              <Trans {...progressLabel} />
            </Progress.Label>
            <Progress.Value className="font-medium tabular-nums" />
            <Progress.Track className="h-1.5">
              <Progress.Indicator className="motion-reduce:transition-none" />
            </Progress.Track>
          </Progress.Root>

          <ol className="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-card-sm border border-border" aria-label={trans(message('Setup steps'))}>
            {steps.map((step, index) => (
              <SetupTile key={step.label.message} step={step} active={index === nextIndex} />
            ))}
          </ol>
        </Card.Content>
      </Card>
    </section>
  );
}

function SetupTile({step, active}: {step: SetupStep; active: boolean}) {
  const Icon = step.icon;

  return (
    <li
      aria-current={active ? 'step' : undefined}
      className={cn(
        'grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-3 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:px-4',
        active && 'bg-primary/5',
      )}
    >
      <span className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-card-xs',
        active ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
      )}>
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-sm font-semibold leading-5">
            <Trans {...step.label} />
          </h3>
          {active ? (
            <span className="text-xs font-medium text-primary">
              <Trans message="Next step" />
            </span>
          ) : null}
        </div>
        {!step.done ? (
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            <Trans {...step.hint} />
          </p>
        ) : null}
      </div>
      <div className="col-start-2 min-w-0 sm:col-start-3 sm:row-start-1 sm:justify-self-end">
        {step.done ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-positive">
            <CheckIcon aria-hidden="true" className="size-4" />
            <Trans message="Complete" />
          </span>
        ) : step.to ? (
          <LinkButton
            to={step.to}
            state={step.state}
            variant={active ? 'default' : 'ghost'}
            color={active ? 'primary' : 'default'}
            size="sm"
            className="h-auto min-h-11 max-w-full justify-start py-2 text-start whitespace-normal sm:min-h-9"
          >
            <Trans {...step.action} />
            <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
          </LinkButton>
        ) : (
          <span className="text-xs text-muted-foreground">
            <Trans message="Waiting" />
          </span>
        )}
      </div>
    </li>
  );
}
