import {Product} from '@app/gen/schemas/product';
import {useAuth} from '@common/auth/use-auth';
import {ProBeamFrame, ProBorderBeam, proBeamButtonClassName} from '@common/billing/upgrade/pro-border-beam';
import {Gem} from 'lucide-react';
import {ChapaCheckoutForm} from '@common/billing/checkout/chapa/chapa-checkout-form';
import {FormattedPrice} from '@common/billing/formatted-price';
import {
  findPlanPrice,
  isOneYearPrice,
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
  const alignAnnualNote = layout === 'landing' && selectedPeriod === 'yearly';

  return (
    <Fragment>
      {filteredPlans.map(plan => {
        const price = findPlanPrice(selectedPeriod, plan);
        // Free plans have no price record. Keep their price display consistent
        // with paid plans without inventing a backend subscription price.
        const displayPrice = price && isOneYearPrice(price) ? {...price, interval: 'year', interval_count: 1} : price ?? {
          amount: 0,
          currency: getSiteCurrency(),
          interval: 'month',
          interval_count: 1,
        };

        const isPro = !plan.free && (plan.system_key === 'pro' || plan.recommended);
        const isLanding = layout === 'landing';
        const PlanHeading = isLanding ? 'h3' : 'h2';
        let upgradeRoute: string | undefined;
        if (!isLoggedIn && (plan.free || price)) {
          upgradeRoute = '/register?redirectFrom=pricing';
        } else if (!plan.free && price && isSubscribed) {
          upgradeRoute = '/change-plan/' + plan.id + '/' + price.id + '/confirm';
        }

        const billedAnnually = price != null && isOneYearPrice(price);

        const navigationAction = (
          <Button
            variant="outline"
            color={plan.recommended ? 'primary' : 'default'}
            size="lg"
            className={cn('min-h-11 w-full', isPro && proBeamButtonClassName)}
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
            {isPro && <Gem aria-hidden="true" className="size-4 text-primary" />}
            <SubscribeButtonLabel plan={plan} isPro={isPro} />
          </Button>
        );

        const action = isLoggedIn && !isSubscribed && !plan.free && price ? (
          <PricingCheckoutAction plan={plan} price={price} isPro={isPro} />
        ) : isPro ? (
          <ProBeamFrame className="w-full" active={Boolean(upgradeRoute)}>{navigationAction}</ProBeamFrame>
        ) : navigationAction;

        const description = plan.description ? (
          <Trans message={plan.description} />
        ) : (
          <Trans message={plan.free ? 'Start selling online for free.' : 'More room to grow your business.'} />
        );

        return (
          <Card.Root
            key={plan.id}
            data-landing-tier={isLanding ? (plan.free ? 'free' : isPro ? 'pro' : undefined) : undefined}
            className={cn(
              'relative isolate flex h-full min-w-0 flex-col gap-0 overflow-hidden rounded-card border border-border bg-card py-0 shadow-none ring-0',
              isPro && 'border-primary/60',
            )}
          >
            {isPro && <ProBorderBeam card />}
            <Card.Header className={cn(
              'flex flex-col gap-0 px-5 pt-6 pb-5 sm:px-7 sm:pt-7',
              plan.recommended && 'bg-primary/5',
            )}>
              <div className="flex w-full min-h-6 flex-wrap items-center justify-between gap-2">
                <PlanHeading className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  {isPro && <Gem aria-hidden="true" className="size-4 text-primary" />}
                  <Trans message={plan.name} />
                </PlanHeading>
                {plan.recommended && (
                  <Badge variant="secondary">
                    <Trans message="Most popular" />
                  </Badge>
                )}
              </div>
              <Card.Description className={cn('mt-2 text-sm leading-5', isLanding && 'md:min-h-10')}>
                {description}
              </Card.Description>
              <div className={cn('mt-5', isLanding && 'md:min-h-12')}>
                {!plan.free && !price ? (
                  <p className="text-base font-medium text-muted-foreground">
                    <Trans message="Price unavailable" />
                  </p>
                ) : (
                  <FormattedPrice
                    className="flex-wrap items-baseline"
                    priceClassName="text-4xl font-semibold tracking-tight tabular-nums text-foreground"
                    periodClassName="text-sm text-muted-foreground"
                    variant="slash"
                    price={displayPrice}
                  />
                )}
                {billedAnnually ? (
                  <p className="mt-1 text-xs/5 text-muted-foreground">
                    <Trans message="Billed annually" />
                  </p>
                ) : alignAnnualNote ? (
                  <span aria-hidden="true" className="mt-1 hidden h-5 md:block" />
                ) : null}
              </div>
              <div className="mt-5 w-full">{action}</div>
            </Card.Header>

            <Card.Content className="flex flex-1 flex-col border-t border-border px-5 py-5 sm:px-7 sm:py-6">
              <ProductFeatureList product={plan} />
              {isLoggedIn && !isSubscribed && !plan.free && price && (
                <p className="mt-auto pt-5 text-xs/5 text-muted-foreground">
                  <Trans message="Your subscription starts after payment is confirmed. Renew when your next payment is due. Manage or cancel your plan in Billing. Previous payments are not refunded on cancellation unless legally required." />
                </p>
              )}
            </Card.Content>
          </Card.Root>
        );
      })}
    </Fragment>
  );
}

type SubscribeButtonLabelProps = {
  plan: Product;
  isPro: boolean;
};

function SubscribeButtonLabel({plan, isPro}: SubscribeButtonLabelProps) {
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
    return <Trans message={isPro ? 'Get Pro' : 'Get started'} />;
  }
  return <Trans message={isPro ? isSubscribed ? 'Manage plan' : 'Get Pro' : 'Upgrade'} />;
}

function PricingCheckoutAction({
  plan,
  price,
  isPro,
}: {
  plan: Product;
  isPro: boolean;
  price: NonNullable<Product['prices']>[number];
}) {
  const {billing} = useSettings();
  const supported = plan.active && price.currency.toUpperCase() === 'ETB' && price.amount > 0;
  const unavailableReason = !supported
    ? 'This plan price is not supported. Select an available plan.'
    : billing?.chapa?.checkout_available !== true
      ? 'Payments are temporarily unavailable. Please try again later.'
      : undefined;

  return (
    <ChapaCheckoutForm
      productId={String(plan.id)}
      priceId={String(price.id)}
      label={isPro ? 'Get Pro' : 'Upgrade'}
      proBeam={isPro}
      variant={plan.recommended ? 'default' : 'outline'}
      unavailableReason={unavailableReason}
    />
  );
}
