import {Card} from '@shadcn/card/card';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {CheckIcon} from 'lucide-react';
import {useId, useState} from 'react';
import type {PublicDigitalProduct} from '../digital-product-public-pages';
import {plainTextDescription} from './product-description';
import {ProductFaq} from './product-faq';
import {biolinkSectionTitle, biolinkSurfaceCard} from './surface';

export function ProductOverview({product, previewOnly = false}: {product: PublicDigitalProduct; previewOnly?: boolean}) {
  const [showAllOutcomes, setShowAllOutcomes] = useState(false);
  const outcomesId = useId();
  const text = product.description
    ? plainTextDescription(product.description)
    : '';
  const outcomes =
    product.learning_outcomes?.filter(outcome => outcome.trim().length > 0) ??
    [];
  const visibleOutcomes = showAllOutcomes ? outcomes : outcomes.slice(0, 4);

  return (
    <Card.Root className={biolinkSurfaceCard}>
      <Card.Content className="flex min-w-0 flex-col gap-5 p-5 sm:p-6">
        {(text || !outcomes.length) && (
          <section className="flex min-w-0 flex-col gap-3">
            <h2 className={biolinkSectionTitle}>
              <Trans message="About this product" />
            </h2>
            {text ? (
              <p className="text-base leading-7 [overflow-wrap:anywhere] break-words whitespace-pre-line text-[var(--biolink-muted-text)]">
                {text}
              </p>
            ) : (
              <p className="text-base text-[var(--biolink-muted-text)]">
                <Trans message="No product details have been added yet." />
              </p>
            )}
          </section>
        )}

        {outcomes.length > 0 && (
          <section
            className={cn(
              'flex min-w-0 flex-col gap-3',
              text && 'border-t border-[var(--biolink-border)] pt-5',
            )}
          >
            <h3 className="text-sm font-semibold">
              <Trans message="What you'll learn" />
            </h3>
            <ul
              id={outcomesId}
              className="grid gap-x-5 gap-y-2.5 sm:grid-cols-2"
            >
              {visibleOutcomes.map((outcome, index) => (
                <li
                  key={index}
                  className="flex min-w-0 items-start gap-2 text-sm leading-5"
                >
                  <CheckIcon
                    className="mt-0.5 size-4 shrink-0 text-[var(--biolink-accent)]"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere] break-words text-[var(--biolink-muted-text)]">
                    {outcome}
                  </span>
                </li>
              ))}
            </ul>
            {outcomes.length > 4 && (
              <button
                type="button"
                aria-expanded={showAllOutcomes}
                aria-controls={outcomesId}
                onClick={() => setShowAllOutcomes(value => !value)}
                className="min-h-9 self-start rounded-button text-sm font-medium text-[var(--biolink-accent)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--biolink-focus)] pointer-coarse:min-h-11"
              >
                <Trans message={showAllOutcomes ? 'Show less' : 'Show all'} />
              </button>
            )}
          </section>
        )}

        <ProductFaq product={product} previewOnly={previewOnly} />
      </Card.Content>
    </Card.Root>
  );
}
