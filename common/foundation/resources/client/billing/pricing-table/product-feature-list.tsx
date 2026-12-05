import {Product} from '@app/gen/schemas/product';
import {Trans} from '@ui/i18n/trans';
import {CheckIcon} from 'lucide-react';

interface FeatureListProps {
  product: Product;
}

export function ProductFeatureList({product}: FeatureListProps) {
  const features = product.pricing_features?.length
    ? product.pricing_features
    : product.feature_list;

  const visibleFeatures = features.filter(feature => !/commission|workspace/i.test(feature));

  if (!visibleFeatures.length) {
    return null;
  }

  return (
    <div>
      <div className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <Trans message="What's included" />
      </div>
      <ul className="space-y-3">
        {visibleFeatures.map(feature => (
          <li key={feature} className="flex items-start gap-2.5 text-sm leading-5 text-foreground">
            <CheckIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span><Trans message={feature} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
