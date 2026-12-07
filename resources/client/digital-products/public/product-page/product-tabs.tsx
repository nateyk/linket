import {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {resolveBiolinkSegmentedTabsAppearance} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Tabs} from '@shadcn/tabs/tabs';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import type {ReactNode} from 'react';

export type ProductTabSection = {
  value: string;
  label: ReactNode;
  content: ReactNode;
};

/**
 * Sticky section switcher for the product page. Shares Appearance-driven
 * segmented Tabs chrome with the storefront Products/About strip.
 */
export function ProductTabs({
  sections,
  appearance,
  variant = 'segmented',
}: {
  sections: ProductTabSection[];
  appearance?: BiolinkAppearanceConfig | null;
  variant?: 'segmented' | 'line';
}) {
  const {trans} = useTrans();
  const segmented =
    variant === 'segmented'
      ? resolveBiolinkSegmentedTabsAppearance(appearance)
      : undefined;

  if (sections.length === 0) return null;
  if (sections.length === 1) return sections[0].content;

  return (
    <Tabs.Root defaultValue={sections[0].value} className="min-w-0 gap-4">
      {/* Padding (not bare overflow-x) keeps soft-pop tab shadows inside the
          scrollport — overflow-x:auto forces y-clip that would shear Hard. */}
      <div
        className={cn(
          'sticky top-0 z-20 flex snap-x snap-mandatory scrollbar-none overflow-x-auto overscroll-x-contain',
          segmented
            ? '-mx-1 scroll-px-1 px-1 pt-1 pb-3'
            : 'rounded-card bg-[var(--biolink-surface-solid)] ring-1 ring-(color:--biolink-border)',
        )}
      >
        <Tabs.List
          aria-label={trans({message: 'Product information'})}
          variant={segmented ? 'default' : 'line'}
          style={segmented?.style}
          indicatorClass={
            segmented?.indicatorClassName ??
            'group-data-[variant=line]/tabs-list:bottom-0 [background:var(--biolink-accent)]!'
          }
          className={cn(
            'w-max shrink-0',
            segmented?.listClassName ??
              'min-h-11 gap-1 px-2 py-0 group-data-horizontal/tabs:h-auto',
          )}
        >
          {sections.map(section => (
            <Tabs.Tab
              key={section.value}
              value={section.value}
              className={cn(
                'snap-start',
                segmented?.tabClassName ??
                  'h-auto min-h-11 flex-none rounded-button px-3 text-[var(--biolink-muted-text)] hover:text-[var(--biolink-text)] data-active:text-[var(--biolink-accent)]!',
              )}
            >
              {section.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </div>
      {sections.map(section => (
        <Tabs.Panel
          key={section.value}
          value={section.value}
          keepMounted
          className="text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
        >
          {section.content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}
