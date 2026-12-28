import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {ReactNode} from 'react';

type Props = {
  children: ReactNode;
  title: ReactNode;
  headerRightContent?: ReactNode;
};
export function AccountSettingsPageLayout({
  children,
  title,
  headerRightContent,
}: Props) {
  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle>
          <h1>{title}</h1>
        </DashboardLayout.SectionTitle>
        {headerRightContent}
      </DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent>
        <div className="mx-auto w-full max-w-6xl min-w-0">{children}</div>
      </DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
}
