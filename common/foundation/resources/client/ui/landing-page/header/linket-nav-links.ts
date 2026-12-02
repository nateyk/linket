import featureLinks from '@app/landing/feature-page-links.json';
import {message} from '@ui/i18n/message';
import type {MessageDescriptor} from '@ui/i18n/message-descriptor';
import {
  BarChart3Icon,
  BookOpenIcon,
  BriefcaseBusinessIcon,
  CompassIcon,
  CreditCardIcon,
  DownloadIcon,
  LayersIcon,
  LifeBuoyIcon,
  type LucideIcon,
  MessageSquareIcon,
  NewspaperIcon,
  SparklesIcon,
  StoreIcon,
} from 'lucide-react';

export type HeaderSectionInput = {
  name: string;
  title?: string;
  badge?: string;
  presentation?: string;
  mediaVariant?: string;
};

export type HeaderSubItem = {
  id: string;
  label: MessageDescriptor;
  description?: MessageDescriptor;
  href: string;
  icon: LucideIcon;
  isRoute?: boolean;
};

export type HeaderMenuSection = {
  id: string;
  label?: MessageDescriptor;
  items: HeaderSubItem[];
};

export type HeaderNavGroup = {
  id: string;
  label: MessageDescriptor;
  href?: string;
  isRoute?: boolean;
  menu?: HeaderMenuSection[];
};

const featureIcons: Record<string, LucideIcon> = {
  downloads: DownloadIcon,
  courses: BookOpenIcon,
  services: BriefcaseBusinessIcon,
  'storefront-builder': StoreIcon,
  'creator-payments': CreditCardIcon,
  insights: BarChart3Icon,
};

function featureItems(group: keyof typeof featureLinks): HeaderSubItem[] {
  return featureLinks[group].map(({slug, label, description}) => ({
    id: slug,
    label: message(label),
    description: message(description),
    href: `/features/${slug}`,
    icon: featureIcons[slug] ?? LayersIcon,
  }));
}

export function buildHeaderNavItems(
  sections: HeaderSectionInput[] = [],
  anchors: (string | undefined)[] = [],
): HeaderNavGroup[] {
  const matchedIndices = new Set<number>();

  const findSection = (predicate: (section: HeaderSectionInput) => boolean) => {
    const index = sections.findIndex(
      (section, index) => Boolean(anchors[index]) && predicate(section),
    );
    if (index === -1) return;
    matchedIndices.add(index);
    return `#${anchors[index]}`;
  };

  findSection(
    s =>
      s.name === 'feature-with-screenshot' &&
      (s.mediaVariant === 'browser' ||
        Boolean(s.title?.toLowerCase().includes('storefront')) ||
        Boolean(s.title?.toLowerCase().includes('bio page'))),
  );
  findSection(s => s.name === 'features-grid' && s.presentation === 'catalog');
  findSection(
    s =>
      s.name === 'feature-with-screenshot' &&
      (s.mediaVariant === 'checkout' ||
        Boolean(s.title?.toLowerCase().includes('checkout'))),
  );
  findSection(
    s =>
      s.name === 'features-grid' &&
      s.presentation !== 'journey' &&
      s.presentation !== 'catalog',
  );
  const journeyHref =
    findSection(
      s => s.name === 'features-grid' && s.presentation === 'journey',
    ) ?? '/#from-your-first-idea-to-your-first-sale';
  const storiesHref =
    findSection(s => s.name === 'creator-stories') ??
    '/#real-creators-real-storefronts';

  const extraItems: HeaderSubItem[] = [];
  sections.forEach((section, index) => {
    if (matchedIndices.has(index) || !anchors[index]) return;
    if (
      !section.name.startsWith('feature-') &&
      section.name !== 'features-grid'
    ) {
      return;
    }
    extraItems.push({
      id: `section-${index}-${anchors[index]}`,
      label: message(section.title || section.badge || 'Feature'),
      href: `#${anchors[index]}`,
      icon: LayersIcon,
    });
  });

  const features: HeaderMenuSection[] = [
    {id: 'sell', label: message('Sell'), items: featureItems('sell')},
    {id: 'grow', label: message('Grow'), items: featureItems('grow')},
  ];

  if (extraItems.length) {
    features.push({id: 'more', label: message('More'), items: extraItems});
  }

  const resources: HeaderSubItem[] = [
    {
      id: 'how-it-works',
      label: message('How It Works'),
      description: message(
        'Go from your first idea to your first confirmed sale.',
      ),
      href: journeyHref,
      icon: CompassIcon,
    },
    {
      id: 'creator-stories',
      label: message('Creator Stories'),
      description: message('Explore real storefronts published on Linket.'),
      href: storiesHref,
      icon: SparklesIcon,
    },
    {
      id: 'help-center',
      label: message('Help Center'),
      description: message(
        'Setup guides, answers, and support for your storefront.',
      ),
      href: '/hc',
      icon: LifeBuoyIcon,
      isRoute: true,
    },
    {
      id: 'blog',
      label: message('Blog'),
      description: message('Product updates and creator growth guides.'),
      href: '/blog',
      icon: NewspaperIcon,
      isRoute: true,
    },
    {
      id: 'contact',
      label: message('Contact Us'),
      description: message('Reach our team with questions about Linket.'),
      href: '/contact',
      icon: MessageSquareIcon,
      isRoute: true,
    },
  ];

  const pricingOnLanding = sections.some(s => s.name === 'pricing');

  return [
    {id: 'product', label: message('Features'), menu: features},
    {
      id: 'resources',
      label: message('Resources'),
      menu: [{id: 'resources', items: resources}],
    },
    {
      id: 'pricing',
      label: message('Pricing'),
      href: pricingOnLanding ? '#pricing-section' : '/pricing',
      isRoute: !pricingOnLanding,
    },
    {
      id: 'contact',
      label: message('Contact'),
      href: '/contact',
      isRoute: true,
    },
  ];
}
