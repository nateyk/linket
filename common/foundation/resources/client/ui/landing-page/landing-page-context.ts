import {BaseHeroConfig} from '@common/ui/landing-page/hero/base-hero-config';
import {SectionConfig} from '@common/ui/landing-page/landing-page-config';
import {Settings} from '@ui/settings/settings';
import {ComponentType, createContext, ReactElement, ReactNode} from 'react';

export type LandingPageContextValue = {
  defaultIcons: Record<string, ReactElement>;
  sections: SectionConfig[];
  afterSections?: ReactNode;
  sectionRenderers?: Record<
    string,
    ComponentType<{config: any; index: number}>
  >;
  heroSearchBarSlot?: ComponentType<{
    background?: string;
    config: BaseHeroConfig;
  }>;
  adSlotAfterHero?: keyof Omit<NonNullable<Settings['ads']>, 'disable'>;
};

export const LandingPageContext = createContext<LandingPageContextValue>(null!);
