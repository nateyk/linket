import {Product} from '@app/gen/schemas/product';
import {useAuth} from '@common/auth/use-auth';
import {ChapaCheckoutForm} from '@common/billing/checkout/chapa/chapa-checkout-form';
import {FormattedPrice} from '@common/billing/formatted-price';
import {
  findBestPrice,
  UpsellBillingCycle,
} from '@common/billing/pricing-table/find-best-price';
import {ProductFeatureList} from '@common/billing/pricing-table/product-feature-list';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {cn} from '@ui/utils/cn';
import {getSiteCurrency} from '@ui/i18n/format-money';
import {setInLocalStorage} from '@ui/utils/hooks/local-storage';
import {Fragment} from 'react';
import {useNavigate} from 'react-router';

interface PricingTableProps {
  selectedCycle: UpsellBillingCycle;
  className?: string;
  products: Product[];
  layout?: 'standard' | 'landing';
}

export function PricingTable({
  selectedCycle,
  className,
  products,
  layout = 'standard',
}: PricingTableProps) {
  return (
    <div
      data-pricing-layout={layout}
      className={cn(
        'mx-auto grid w-full grid-cols-1 items-stretch md:grid-cols-2',
        layout === 'landing'
          ? 'max-w-5xl gap-4 lg:gap-6'
          : 'max-w-5xl gap-5 pb-5',
        className,
      )}
    >
      <PlanList plans={products} selectedPeriod={selectedCycle} layout={layout} />
    </div>
  );
}

interface PlanListProps {
  plans: Product[];
  selectedPeriod: UpsellBillingCycle;
  layout: 'standard' | 'landing';
}

function PlanList({plans, selectedPeriod, layout}: PlanListProps) {
  const navigate = useNavigate();
  const {isLoggedIn, isSubscribed} = useAuth();
  const filteredPlans = plans.filter(plan => !plan.hidden);

  return (
    <Fragment>
      {filteredPlans.map(plan => {
        const price = findBestPrice(selectedPeriod, plan.prices ?? []);
        // Free plans have no price record. Keep their price display consistent
        // with paid plans without inventing a backend subscription price.
        const displayPrice = price ?? {
          amount: 0,
          currency: getSiteCurrency(),
          interval: 'month',
          interval_count: 1,
        };

        const isLanding = layout === 'landing';
        const PlanHeading = isLanding ? 'h3' : 'h2';
        let upgradeRoute: string | undefined;
        if (!isLoggedIn && (!isLanding || plan.free || price)) {
          upgradeRoute = '/register?redirectFrom=pricing';
        } else if (!plan.free && price && isSubscribed) {
          upgradeRoute = '/change-plan/' + plan.id + '/' + price.id + '/confirm';
        }

        const billedAnnually =
          selectedPeriod === 'yearly' &&
          price != null &&
          ((price.interval === 'month' && price.interval_count >= 12) ||
            price.interval === 'year');

        const action = isLoggedIn && !isSubscribed && !plan.free && price ? (
          <PricingCheckoutAction plan={plan} price={price} />
        ) : (
          <Button
            variant={plan.recommended ? 'default' : 'outline'}
            color="primary"
            size="lg"
            className="w-full"
            disabled={!upgradeRoute}
            onClick={() => {
              if (!isLoggedIn && price) {
                setInLocalStorage('be.onboarding.selected', {
                  productId: plan.id,
                  priceId: price.id,
                });
              }
              if (upgradeRoute) {
                navigate(upgradeRoute);
              }
            }}
          >
            <SubscribeButtonLabel plan={plan} />
          </Button>
        );

        const description = plan.description ? (
          <Trans message={plan.description} />
        ) : (
          <Trans message="Secure digital product payments via Chapa." />
        );

        return (
          <Card.Root
            key={plan.id}
            className={cn(
              'flex h-full min-w-0 flex-col gap-0 py-0 shadow-none',
              isLanding
                ? 'rounded-card border border-border bg-card ring-0'
                : 'overflow-visible rounded-card bg-card ring-1 ring-border',
              isLanding && plan.recommended && 'border-primary/50 bg-primary/5 dark:bg-primary/10',
              !isLanding && plan.recommended && 'ring-2 ring-primary',
            )}
          >
            <Card.Header className={cn(
              'gap-0 px-6 pt-7 pb-0 sm:px-8 sm:pt-8',
              isLanding && 'pt-6 sm:pt-8',
            )}>
              <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
                <PlanHeading className="text-lg font-semibold text-foreground">
                  <Trans message={plan.name} />
                </PlanHeading>
                {plan.recommended ? (
                  <Badge variant="secondary">
                    <Trans message="Most popular" />
                  </Badge>
                ) : null}
              </div>
              {!isLanding && (
                <Card.Description className="mt-3 min-h-10 leading-5">
                  {description}
                </Card.Description>
              )}
            </Card.Header>

            <Card.Content className={cn(
              'flex-1 px-6 pt-7 pb-0 sm:px-8',
              isLanding && 'pt-5 pb-7 sm:pb-8',
            )}>
              {isLanding && !plan.free && !price ? (
                <p className="text-base font-medium text-muted-foreground">
                  <Trans message="Price unavailable" />
                </p>
              ) : (
                <FormattedPrice
                  className="flex-wrap items-baseline"
                  priceClassName={cn(
                    'font-semibold tracking-tight text-foreground',
                    isLanding ? 'text-4xl tabular-nums sm:text-5xl' : 'text-4xl',
                  )}
                  periodClassName="text-sm text-muted-foreground"
                  variant="slash"
                  price={displayPrice}
                />
              )}
              {isLanding ? (
                <p className="mt-2 min-h-5 text-xs text-muted-foreground">
                  {billedAnnually ? <Trans message="Billed annually" /> : null}
                </p>
              ) : billedAnnually ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  <Trans message="Billed annually" />
                </p>
              ) : null}
              {isLanding ? (
                <>
                  <Card.Description className="mt-4 min-h-10 text-sm leading-6 sm:min-h-12">
                    {description}
                  </Card.Description>
                  <div className="mt-6">{action}</div>
                </>
              ) : null}
              <ProductFeatureList product={plan} />
            </Card.Content>

            {!isLanding ? (
              <Card.Footer className="mt-6 px-6 pt-0 pb-7 sm:px-8 sm:pb-8">
                {action}
              </Card.Footer>
            ) : null}
          </Card.Root>
        );
      })}
    </Fragment>
  );
}

type SubscribeButtonLabelProps = {
  plan: Product;
};

function SubscribeButtonLabel({plan}: SubscribeButtonLabelProps) {
  const {isLoggedIn, isSubscribed} = useAuth();
  if (plan.free) {
    if (isSubscribed) {
      return <Trans message="Free plan" />;
    }
    return <Trans message={isLoggedIn ? 'Current plan' : 'Get started'} />;
  }
  if (!isLoggedIn) {
    if (plan.trial_period_days > 0) {
      return (
        <Trans
          message="Free :days day trial"
          values={{days: plan.trial_period_days}}
        />
      );
    }
    return <Trans message="Get started" />;
  }
  return <Trans message="Upgrade" />;
}

function PricingCheckoutAction({
  plan,
  price,
}: {
  plan: Product;
  price: NonNullable<Product['prices']>[number];
}) {
  const {billing} = useSettings();
  const supported = plan.active && price.currency.toUpperCase() === 'ETB' &&
    (plan.system_key !== 'pro' || (price.interval === 'month' && price.interval_count === 1));
  const unavailableReason = !supported
    ? 'This plan price is not supported. Select an available plan.'
    : billing?.chapa?.checkout_available !== true
      ? 'Payments are temporarily unavailable. Please try again later.'
      : undefined;

  return (
    <div className="w-full space-y-2">
      <ChapaCheckoutForm
        productId={String(plan.id)}
        priceId={String(price.id)}
        label="Upgrade"
        variant={plan.recommended ? 'default' : 'outline'}
        unavailableReason={unavailableReason}
      />
      <p className="text-xs/5 text-muted-foreground">
        <Trans message="Your subscription starts after payment is confirmed. Renew when your next payment is due. Manage or cancel your plan in Billing. Previous payments are not refunded on cancellation unless legally required." />
      </p>
    </div>
  );
}
