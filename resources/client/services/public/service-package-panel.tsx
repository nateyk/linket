import {
  biolinkLineTabClassName,
  biolinkLineTabsScrollClassName,
  biolinkTabPanelClassName,
  biolinkLineTabsListClassName,
  biolinkSurfaceCard,
  biolinkSurfaceContent,
} from '@app/digital-products/public/product-page/surface';
import type {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {resolveBiolinkButtonAppearance} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Tabs} from '@shadcn/tabs/tabs';
import {formatMoney} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {CheckIcon, ClockIcon, RefreshCwIcon} from 'lucide-react';
import type {Ref} from 'react';
import type {PublicServicePackage} from './service-types';

const offerContentClassName = cn(biolinkSurfaceContent, 'gap-4 p-4 sm:p-5');

export function ServicePackagePanel({
  packages,
  appearance,
  selectedPackageId,
  onRequest,
  onSelect,
  requestButtonRef,
  previewOnly = false,
}: {
  previewOnly?: boolean;
  packages: PublicServicePackage[];
  appearance?: BiolinkAppearanceConfig | null;
  selectedPackageId?: number;
  onRequest: (packageId?: number) => void;
  onSelect: (packageId: number) => void;
  requestButtonRef: Ref<HTMLButtonElement>;
}) {
  const {trans} = useTrans();
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);

  if (!packages.length) {
    return (
      <Card.Root className={biolinkSurfaceCard}>
        <Card.Content className={offerContentClassName}>
          <h2 className="text-xl font-semibold tracking-tight">
            <Trans message="Request a quote" />
          </h2>
          <p className="text-sm leading-6 text-[var(--biolink-muted-text)]">
            <Trans message="Tell the creator what you need and they will send you a quote." />
          </p>
          <Button
            ref={requestButtonRef}
            variant="ghost"
            className={cn('min-h-11 w-full', buttonAppearance.className)}
            style={buttonAppearance.style}
            disabled={previewOnly}
            onClick={() => onRequest()}
          >
            <Trans message="Send inquiry" />
          </Button>
        </Card.Content>
      </Card.Root>
    );
  }

  if (packages.length === 1) {
    return (
      <Card.Root className={biolinkSurfaceCard}>
        <PackageContent
          previewOnly={previewOnly}
          packageItem={packages[0]}
          buttonAppearance={buttonAppearance}
          onRequest={() => onRequest(packages[0].id)}
          requestButtonRef={requestButtonRef}
        />
      </Card.Root>
    );
  }

  return (
    <Card.Root className={cn(biolinkSurfaceCard, 'overflow-visible')}>
      <Tabs.Root
        value={String(selectedPackageId)}
        className="min-w-0 gap-0"
        onValueChange={value => onSelect(Number(value))}
      >
        <div className="sticky top-0 z-10 min-w-0 rounded-t-card bg-[var(--biolink-overlay-surface)] backdrop-filter-[var(--biolink-surface-filter,none)] lg:static lg:bg-transparent lg:backdrop-filter-none">
          <div className={biolinkLineTabsScrollClassName}>
            <Tabs.List
              variant="line"
              aria-label={trans({message: 'Packages'})}
              indicatorClass="hidden"
              className={cn(
                biolinkLineTabsListClassName,
                'grid w-full grid-flow-col auto-cols-fr',
              )}
              style={{minWidth: `max(100%, ${packages.length * 5.5}rem)`}}
            >
              {packages.map(packageItem => (
                <Tabs.Tab
                  key={packageItem.id}
                  value={String(packageItem.id)}
                  title={packageItem.name}
                  className={cn(
                    biolinkLineTabClassName,
                    'min-w-0 [overflow-wrap:anywhere] whitespace-normal',
                  )}
                >
                  <span className="line-clamp-2 min-w-0">
                    {packageItem.name}
                  </span>
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </div>
        </div>
        {packages.map(packageItem => (
          <Tabs.Panel
            key={packageItem.id}
            value={String(packageItem.id)}
            className={biolinkTabPanelClassName}
          >
            <PackageContent
              previewOnly={previewOnly}
              packageItem={packageItem}
              buttonAppearance={buttonAppearance}
              onRequest={() => onRequest(packageItem.id)}
              requestButtonRef={
                packageItem.id === selectedPackageId
                  ? requestButtonRef
                  : undefined
              }
            />
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </Card.Root>
  );
}

function PackageContent({
  packageItem,
  buttonAppearance,
  onRequest,
  requestButtonRef,
  previewOnly = false,
}: {
  previewOnly?: boolean;
  packageItem: PublicServicePackage;
  buttonAppearance: ReturnType<typeof resolveBiolinkButtonAppearance>;
  onRequest: () => void;
  requestButtonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <Card.Content className={offerContentClassName}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className="text-sm leading-snug font-semibold [overflow-wrap:anywhere] text-[var(--biolink-muted-text)]">
          {packageItem.name}
        </h2>
        <p className="text-2xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] tabular-nums sm:text-3xl">
          {packageItem.price_cents === null ? (
            <Trans message="Quote only" />
          ) : (
            formatMoney(packageItem.price_cents, packageItem.currency)
          )}
        </p>
      </div>

      {packageItem.description && (
        <p className="text-sm leading-6 [overflow-wrap:anywhere] text-[var(--biolink-muted-text)]">
          {packageItem.description}
        </p>
      )}

      <Button
        ref={requestButtonRef}
        variant="ghost"
        className={cn(
          'h-auto min-h-11 w-full whitespace-normal',
          buttonAppearance.className,
        )}
        style={buttonAppearance.style}
        disabled={previewOnly}
        onClick={onRequest}
      >
        <Trans message="Request this package" />
      </Button>

      {(packageItem.delivery_days !== null ||
        packageItem.revisions !== null ||
        !!packageItem.features.length) && (
        <div className="flex flex-col gap-3">
          {(packageItem.delivery_days !== null ||
            packageItem.revisions !== null) && (
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--biolink-muted-text)]">
              {packageItem.delivery_days !== null && (
                <li className="inline-flex items-center gap-1.5">
                  <ClockIcon className="size-4 shrink-0" aria-hidden="true" />
                  <Trans
                    message="[one :count day delivery|other :count days delivery]"
                    values={{count: packageItem.delivery_days}}
                  />
                </li>
              )}
              {packageItem.revisions !== null && (
                <li className="inline-flex items-center gap-1.5">
                  <RefreshCwIcon
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <Trans
                    message="[one :count revision|other :count revisions]"
                    values={{count: packageItem.revisions}}
                  />
                </li>
              )}
            </ul>
          )}
          {!!packageItem.features.length && (
            <ul className="flex flex-col gap-2 text-sm text-[var(--biolink-text)]">
              {packageItem.features.map((feature, index) => (
                <li key={index} className="flex min-w-0 items-start gap-2.5">
                  <CheckIcon
                    className="mt-0.5 size-4 shrink-0 text-[var(--biolink-muted-text)]"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 leading-5 [overflow-wrap:anywhere]">
                    {feature}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="border-t border-[color:var(--biolink-border)] pt-3 text-xs leading-5 text-[var(--biolink-muted-text)]">
        <Trans message="You agree the details and payment directly with the creator." />
      </p>
    </Card.Content>
  );
}
