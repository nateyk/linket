import {Tabs} from '@shadcn/tabs/tabs';
import {useTrans} from '@ui/i18n/use-trans';
import type {ReactNode} from 'react';
import {
  biolinkLineTabClassName,
  biolinkLineTabsScrollClassName,
  biolinkTabPanelClassName,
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
        <div className={biolinkLineTabsScrollClassName}>
          <Tabs.List
            aria-label={trans({message: 'Product information'})}
            variant="line"
            indicatorClass="hidden"
            className={biolinkLineTabsListClassName}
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
          className={biolinkTabPanelClassName}
        >
          {section.content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}
