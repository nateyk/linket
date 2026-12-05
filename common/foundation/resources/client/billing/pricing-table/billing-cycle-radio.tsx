import {Product} from '@app/gen/schemas/product';
import {SegmentedRadio} from '@ui/forms/segmented-radio-group/segmented-radio';
import {SegmentedRadioGroup} from '@ui/forms/segmented-radio-group/segmented-radio-group';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {findBestPrice, UpsellBillingCycle} from './find-best-price';
import {UpsellLabel} from './upsell-label';

interface BillingCycleRadioProps {
  selectedCycle: UpsellBillingCycle;
  onChange: (value: UpsellBillingCycle) => void;
  products?: Product[];
  className?: string;
}

export function BillingCycleRadio({
  selectedCycle,
  onChange,
  products,
  className,
}: BillingCycleRadioProps) {
  const hasAnnualOption = products?.some(product => {
    if (!product.active || product.hidden || product.free || product.system_key === 'pro') return false;
    const prices = (product.prices ?? []).filter(price => price.currency.toUpperCase() === 'ETB');
    const monthly = findBestPrice('monthly', prices);
    const annual = findBestPrice('yearly', prices);
    return monthly != null && annual != null && monthly.id !== annual.id &&
      ((monthly.interval === 'month' && monthly.interval_count === 1) ||
        (monthly.interval === 'day' && monthly.interval_count >= 30)) &&
      ((annual.interval === 'month' && annual.interval_count >= 12) || annual.interval === 'year');
  });

  if (!hasAnnualOption) return null;

  return (
    <div className={cn('flex flex-wrap items-center justify-center gap-3', className)}>
      <SegmentedRadioGroup
        value={selectedCycle}
        onChange={value => onChange(value as UpsellBillingCycle)}
        variant="filled"
      >
        <SegmentedRadio value="monthly">
          <Trans message="Monthly" />
        </SegmentedRadio>
        <SegmentedRadio value="yearly">
          <Trans message="Annual" />
        </SegmentedRadio>
      </SegmentedRadioGroup>
      <div className="text-sm empty:hidden">
        <UpsellLabel products={products?.filter(product => product.active && product.system_key !== 'pro')} />
      </div>
    </div>
  );
}
