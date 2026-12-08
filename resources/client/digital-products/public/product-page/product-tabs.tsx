import {Tabs} from '@shadcn/tabs/tabs';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import type {ReactNode} from 'react';
import {
  biolinkLineTabClassName,
  biolinkLineTabsIndicatorClassName,
  biolinkLineTabsListClassName,
} from './surface';

export type ProductTabSection = {
  value: string;
  label: ReactNode;
  content: ReactNode;
};

export function ProductTabs({sections}: {sections: ProductTabSection[]}) {
  const {trans} = useTrans();

  if (sections.length === 0) return null;
  if (sections.length === 1) return sections[0].content;

  return (
    <Tabs.Root defaultValue={sections[0].value} className="min-w-0 gap-4">
      <div className="sticky top-0 z-20 min-w-0 rounded-card-xs bg-[var(--biolink-overlay-surface)] backdrop-filter-[var(--biolink-surface-filter,none)]">
        <div className="overflow-x-auto overscroll-x-contain">
          <Tabs.List
            aria-label={trans({message: 'Product information'})}
            variant="line"
            indicatorClass={biolinkLineTabsIndicatorClassName}
            className={cn(biolinkLineTabsListClassName, 'w-max min-w-full max-w-none')}
          >
            {sections.map(section => (
              <Tabs.Tab
                key={section.value}
                value={section.value}
                className={biolinkLineTabClassName}
              >
                {section.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </div>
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
