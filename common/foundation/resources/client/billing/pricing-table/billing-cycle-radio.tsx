import {Product} from '@app/gen/schemas/product';
import {SegmentedRadio} from '@ui/forms/segmented-radio-group/segmented-radio';
import {SegmentedRadioGroup} from '@ui/forms/segmented-radio-group/segmented-radio-group';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {hasBillingCycleChoice, UpsellBillingCycle} from './find-best-price';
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
  const hasAnnualOption = products?.some(hasBillingCycleChoice);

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
        <UpsellLabel products={products?.filter(hasBillingCycleChoice)} />
      </div>
    </div>
  );
}
