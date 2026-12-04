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

export const homepageNavigationAnchors = {
  journey: 'from-your-first-idea-to-your-first-sale',
  stories: 'real-creators-real-storefronts',
} as const;

// Public navigation is identical on React and server-rendered entry points.
export function buildHeaderNavItems(): HeaderNavGroup[] {
  const features: HeaderMenuSection[] = [
    {id: 'sell', label: message('Sell'), items: featureItems('sell')},
    {id: 'grow', label: message('Grow'), items: featureItems('grow')},
  ];

  const resources: HeaderSubItem[] = [
    {
      id: 'how-it-works',
      label: message('How It Works'),
      description: message(
        'Go from your first idea to your first confirmed sale.',
      ),
      href: `/#${homepageNavigationAnchors.journey}`,
      icon: CompassIcon,
    },
    {
      id: 'creator-stories',
      label: message('Creator Stories'),
      description: message('Explore real storefronts published on Linket.'),
      href: `/#${homepageNavigationAnchors.stories}`,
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
      href: '/pricing',
      isRoute: true,
    },
    {
      id: 'contact',
      label: message('Contact'),
      href: '/contact',
      isRoute: true,
    },
  ];
}
