import {Component as PricingPage} from '@common/billing/pricing-table/pricing-page';
import {Trans} from '@ui/i18n/trans';

export function Component() {
  return <PricingPage afterPlans={
    <nav aria-label="Explore creator tools" className="space-y-3 border-t border-border py-8">
      <h2 className="text-xl font-semibold"><Trans message="Explore creator tools" /></h2>
      <div className="flex flex-wrap gap-4 text-primary underline underline-offset-4">
        <a href="/features/downloads"><Trans message="Digital downloads" /></a>
        <a href="/features/courses"><Trans message="Online courses" /></a>
        <a href="/features/storefront-builder"><Trans message="Storefront builder" /></a>
      </div>
    </nav>
  } />;
}
