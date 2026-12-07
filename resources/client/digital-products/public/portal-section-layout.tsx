import {
  StaticPageTitle,
  type TitleMetaTagChildren,
} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import type {ReactNode} from 'react';

/** Main column chrome for My Portal — mirrors Account Settings layout pattern only. */
export function PortalSectionLayout({
  title,
  children,
  headerRightContent,
}: {
  // The title is both the tab title (StaticPageTitle) and the H1, so it
  // must be a valid child for both: a string or a <Trans> element. A bare
  // MessageDescriptor (valid for the tab title alone) cannot render as H1.
  title: TitleMetaTagChildren & ReactNode;
  children: ReactNode;
  headerRightContent?: ReactNode;
}) {
  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>{title}</StaticPageTitle>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle>
          <h1>{title}</h1>
        </DashboardLayout.SectionTitle>
        {headerRightContent}
      </DashboardLayout.SectionHeader>
      <div className="w-full flex-auto overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">{children}</div>
      </div>
    </DashboardLayout.MainSection>
  );
}
