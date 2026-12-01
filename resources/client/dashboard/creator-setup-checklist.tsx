import {useAuth} from '@common/auth/use-auth';
import {apiClient} from '@common/http/query-client';
import {Button, LinkButton} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@shadcn/collapsible/collapsible';
import {Progress} from '@shadcn/progress/progress';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {useLocalStorage} from '@ui/utils/hooks/local-storage';
import {useQuery} from '@tanstack/react-query';
import {
  CheckIcon,
  ChevronDownIcon,
  ClipboardCheckIcon,
  PackageIcon,
  StoreIcon,
  WalletCardsIcon,
  XIcon,
} from 'lucide-react';
import {useState} from 'react';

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

export function CreatorSetupChecklist() {
  const {user} = useAuth();
  const {trans} = useTrans();
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const dismissalKey = `creator-setup-checklist-dismissed-v1:${user?.id ?? 'unknown'}`;
  const [dismissed, setDismissed] = useLocalStorage<boolean>(
    dismissalKey,
    false,
  );
  const query = useQuery({
    queryKey: ['creator-setup-checklist', user?.id],
    refetchOnMount: 'always',
    refetchInterval: 30000,
    queryFn: async (): Promise<ChecklistData> => {
      const [stores, products, accounts] = await Promise.all([
        apiClient.get('/api/v1/stores', {params: {per_page: 100}}),
        apiClient.get('/api/v1/storefront/products', {
          params: {per_page: 100},
        }),
        apiClient.get('/api/v1/items/payout-methods'),
      ]);
      return {
        stores: unwrap<Store>(stores),
        products: unwrap<Product>(products),
        accounts: unwrap<ReceivingAccount>(accounts),
      };
    },
  });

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
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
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
          </Card.Header>
        </Card>
      </section>
    );
  }

  const steps = getSetupSteps(query.data);
  const completed = steps.filter(step => step.done).length;
  const percent = Math.round((completed / steps.length) * 100);
  const nextIndex = steps.findIndex(step => !step.done);
  const isComplete = nextIndex === -1;

  if (isComplete && dismissed) {
    return null;
  }

  const open = expanded ?? !isComplete;
  const toggleLabel = open
    ? message('Hide setup steps')
    : message('View setup steps');
  const progressLabel = message(':completed of :total setup steps complete', {
    values: {completed, total: steps.length},
  });

  return (
    <section aria-labelledby="setup-title">
      <Card size="sm" className="data-[size=sm]:gap-3">
        <Collapsible open={open} onOpenChange={setExpanded}>
          <Card.Header>
            <Card.Title id="setup-title" role="heading" aria-level={2}>
              {isComplete ? (
                <Trans message="Storefront setup complete" />
              ) : (
                <Trans message="Get your storefront ready to sell" />
              )}
            </Card.Title>
            <Card.Description>
              {isComplete ? (
                <Trans message="Your storefront and first product are ready for customers." />
              ) : (
                <Trans message="Create your store, add a product and get ready to launch." />
              )}
            </Card.Description>
            <Card.Action className="flex items-center gap-1">
              <CollapsibleTrigger
                render={
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={trans(toggleLabel)}
                    className="size-10"
                  >
                    <ChevronDownIcon
                      aria-hidden="true"
                      className={cn('transition-transform motion-reduce:transition-none', open && 'rotate-180')}
                    />
                  </Button>
                }
              />
              {isComplete && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={trans(message('Remove setup checklist from dashboard'))}
                  className="size-10"
                  onClick={() => setDismissed(true)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              )}
            </Card.Action>
          </Card.Header>

          <Card.Content className="pt-3">
            <Progress.Root value={percent} aria-valuetext={trans(progressLabel)}>
              <Progress.Label
                className="text-sm text-muted-foreground"
                aria-live="polite"
              >
                <Trans {...progressLabel} />
              </Progress.Label>
              <Progress.Value className={cn('font-medium tabular-nums', isComplete && 'text-positive')} />
              <Progress.Track className="h-1.5">
                <Progress.Indicator className={cn('motion-reduce:transition-none', isComplete && 'bg-positive')} />
              </Progress.Track>
            </Progress.Root>

            <CollapsibleContent inert={!open} aria-hidden={!open} className="motion-reduce:transition-none">
              <ol className="mt-4 divide-y divide-border border-t border-border" aria-label={trans(message('Setup steps'))}>
                {steps.map((step, index) => (
                  <SetupRow key={step.label.message} step={step} active={index === nextIndex} />
                ))}
              </ol>
            </CollapsibleContent>
          </Card.Content>
        </Collapsible>
      </Card>
    </section>
  );
}

function SetupRow({step, active}: {step: SetupStep; active: boolean}) {
  const Icon = step.icon;

  return (
    <li
      aria-current={active ? 'step' : undefined}
      className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-2 sm:gap-3"
    >
      <Icon aria-hidden="true" className={cn('size-4', active ? 'text-primary' : 'text-muted-foreground')} />
      <div className="min-w-0">
        <p className="text-sm font-medium"><Trans {...step.label} /></p>
        {!step.done && (
          <p className={cn('text-sm text-muted-foreground', !active && step.to && 'hidden sm:block')}>
            <Trans {...step.hint} />
          </p>
        )}
      </div>
      {step.done ? (
        <span className="flex items-center gap-1 text-xs font-medium text-positive">
          <CheckIcon className="size-4" aria-hidden="true" />
          <Trans message="Complete" />
        </span>
      ) : step.to ? (
        <LinkButton
          to={step.to}
          state={step.state}
          variant={active ? 'default' : 'link'}
          color="primary"
          size="sm"
          className="h-auto min-h-11 max-w-32 py-1.5 text-center whitespace-normal sm:min-h-8 sm:max-w-none"
        >
          <Trans {...step.action} />
        </LinkButton>
      ) : (
        <span className="text-xs text-muted-foreground"><Trans message="Waiting" /></span>
      )}
    </li>
  );
}
