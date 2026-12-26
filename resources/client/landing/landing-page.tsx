import {sharedDashboardIcons} from '@app/dashboard/layout/sidenav/dashboard-sidebar-icons';
import {LandingPageStats} from '@app/landing/landing-page-stats';
import {useLandingPageData} from '@app/landing/use-landing-page-data';
import {LandingPage as CommonLandingPage} from '@common/ui/landing-page/landing-page';
import {LandingPageContext} from '@common/ui/landing-page/landing-page-context';
import {buttonVariants, LinkButton} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {
  ALargeSmallIcon,
  BookOpenTextIcon,
  FileDownIcon,
  GraduationCapIcon,
  BriefcaseBusinessIcon,
  PaletteIcon,
  PanelsTopLeftIcon,
  SmartphoneIcon,
  CreditCardIcon,
  PackageCheckIcon,
  WalletIcon,
  LinkIcon,
  BellIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CalendarIcon,
  ChartColumnBigIcon,
  FastForwardIcon,
  GripVerticalIcon,
  KeyIcon,
  SettingsIcon,
  SwatchBookIcon,
} from 'lucide-react';
import {ComponentType} from 'react';

const defaultIcons = {
  ...sharedDashboardIcons,
  'ebook': <BookOpenTextIcon />,
  'download': <FileDownIcon />,
  'course': <GraduationCapIcon />,
  'service': <BriefcaseBusinessIcon />,
  'palette': <PaletteIcon />,
  'storefront': <PanelsTopLeftIcon />,
  'mobile': <SmartphoneIcon />,
  'payment': <CreditCardIcon />,
  'delivery': <PackageCheckIcon />,
  'wallet': <WalletIcon />,
  'share-link': <LinkIcon />,
  'notification': <BellIcon />,
  insights: <ChartColumnBigIcon />,
  back_half: <ALargeSmallIcon />,
  settings: <SettingsIcon />,
  retargeting: <ArrowLeftRightIcon />,
  api: <KeyIcon />,
  'drag-handle': <GripVerticalIcon />,
  brand: <SwatchBookIcon />,
  date: <CalendarIcon />,
  fast: <FastForwardIcon />,
};

const sectionRenderers: Record<
  string,
  ComponentType<{config: any; index: number}>
> = {
  stats: LandingPageStats,
};

function HeroCallToAction() {
  return (
    <div className="flex flex-wrap gap-3">
      <LinkButton
        to="/register"
        data-creator-cta="home"
        variant="default"
        color="primary"
        size="lg"
        className="h-12 p-3"
      >
        <Trans message="Create your storefront" />
        <ArrowRightIcon />
      </LinkButton>
      <a
        className={cn(
          buttonVariants({
            variant: 'outline',
            color: 'default',
            size: 'lg',
          }),
          // The hero CTA slot renders inside a forced `.light` island, which
          // pins light-scheme tokens even when the page ground is dark. Mirror
          // the dark-scheme outline colors so the label/border stay legible on
          // the dark ground (WCAG AA 4.5:1).
          'h-12 min-w-22 p-3 dark:text-white dark:hover:bg-white/10 dark:data-pressed:bg-white/10',
        )}
        href="#pricing-section"
        onClick={e => {
          e.preventDefault();
          const pricingSection = document.getElementById('pricing-section');
          if (pricingSection) {
            pricingSection.scrollIntoView({behavior: 'smooth'});
          }
        }}
      >
        <Trans message="Pricing" />
      </a>
    </div>
  );
}

export function Component() {
  const query = useLandingPageData();

  return (
    <LandingPageContext.Provider
      value={{
        defaultIcons,
        sections: query.data.sections ?? [],
        sectionRenderers,
        heroSearchBarSlot: HeroCallToAction,
        adSlotAfterHero: 'landing',
        afterSections: <CreatorDiscovery />,
      }}
    >
      <CommonLandingPage />
    </LandingPageContext.Provider>
  );
}

function CreatorDiscovery() {
  return (
    <section aria-labelledby="creator-discovery-title" className="mx-auto max-w-5xl space-y-4 px-5 py-12">
      <h2 id="creator-discovery-title" className="text-2xl font-semibold text-foreground">
        <Trans message="What would you like to sell?" />
      </h2>
      <p className="text-muted-foreground">
        <Trans message="Explore how Ethiopian creators can share an offer, set up a storefront and help customers find it." />
      </p>
      <nav aria-label="Explore creator tools" className="grid gap-3 sm:grid-cols-2">
        <a className="text-primary underline underline-offset-4" href="/features/downloads"><Trans message="Sell digital products and ebooks" /></a>
        <a className="text-primary underline underline-offset-4" href="/features/courses"><Trans message="Create and sell online courses" /></a>
        <a className="text-primary underline underline-offset-4" href="/features/link-in-bio"><Trans message="Build a link-in-bio storefront" /></a>
        <a className="text-primary underline underline-offset-4" href="/pricing"><Trans message="Compare creator pricing" /></a>
      </nav>
    </section>
  );
}
