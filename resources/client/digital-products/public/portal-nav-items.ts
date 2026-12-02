import {
  DownloadIcon,
  GraduationCapIcon,
  HeadphonesIcon,
  LayoutGridIcon,
  ReceiptIcon,
} from 'lucide-react';
import type {ComponentType, SVGProps} from 'react';
import type {PortalSection} from './portal-section';

export type PortalNavCounts = {
  courses?: number;
  downloads?: number;
  audio?: number;
};

export type PortalLibraryNavItem = {
  section: PortalSection;
  label: string;
  /** Compact bottom-nav label — a true shortening of `label`. */
  shortLabel: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  count?: number;
};

/**
 * The single source of truth for the buyer-library destinations, shared by
 * `PortalSidebar` and `PortalBottomNavbar` so the two can never drift
 * apart. The section key stays internal; the label is what the buyer sees.
 * Tickets is a route (`/myportal/tickets`), not a section, so it is not
 * listed here — the sidebar renders it as a route link.
 */
export function portalLibraryItems(
  counts?: PortalNavCounts,
): PortalLibraryNavItem[] {
  return [
    {
      section: 'overview',
      label: 'My Portal',
      shortLabel: 'My Portal',
      icon: LayoutGridIcon,
    },
    {
      section: 'courses',
      label: 'My courses',
      shortLabel: 'My courses',
      icon: GraduationCapIcon,
      count: counts?.courses,
    },
    {
      section: 'downloads',
      label: 'Downloads',
      shortLabel: 'Downloads',
      icon: DownloadIcon,
      count: counts?.downloads,
    },
    {
      section: 'audio',
      label: 'Audio library',
      shortLabel: 'Audio',
      icon: HeadphonesIcon,
      count: counts?.audio,
    },
    {
      section: 'orders',
      label: 'Orders',
      shortLabel: 'Orders',
      icon: ReceiptIcon,
    },
  ];
}
