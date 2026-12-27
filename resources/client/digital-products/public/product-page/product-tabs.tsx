import {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {resolveBiolinkSegmentedTabsAppearance} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Tabs} from '@shadcn/tabs/tabs';
import {useTrans} from '@ui/i18n/use-trans';
import type {ReactNode} from 'react';
import {biolinkTabPanelClassName} from './surface';

export type ProductTabSection = {
  value: string;
  label: ReactNode;
  content: ReactNode;
};

export function ProductTabs({sections, appearance}: {
  sections: ProductTabSection[];
  appearance?: BiolinkAppearanceConfig | null;
}) {
  const segmented = resolveBiolinkSegmentedTabsAppearance(appearance ?? null);
  const {trans} = useTrans();

  if (sections.length === 0) return null;
  if (sections.length === 1) return sections[0].content;

  return (
    <Tabs.Root defaultValue={sections[0].value} className="min-w-0 gap-4">
      <div className="sticky top-0 z-20 min-w-0">
        <div className="overflow-x-auto overscroll-x-contain p-1">
          <Tabs.List
            aria-label={trans({message: 'Product information'})}
            style={segmented.style}
            indicatorClass={segmented.indicatorClassName}
            className={segmented.listClassName + ' w-max max-w-none'}
          >
            {sections.map(section => (
              <Tabs.Tab
                key={section.value}
                value={section.value}
                className={segmented.tabClassName}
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
