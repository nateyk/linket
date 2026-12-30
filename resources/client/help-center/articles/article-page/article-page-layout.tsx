import {HcSearchBar} from '@app/help-center/search/hc-search-bar';
import {DashboardContent} from '@common/ui/dashboard-layout/dashboard-content';
import {DashboardLayout} from '@common/ui/dashboard-layout/dashboard-layout';
import {DashboardNavbar} from '@common/ui/dashboard-layout/dashboard-navbar';
import {
  DashboardSidenav,
  DashboardSidenavChildrenProps,
} from '@common/ui/dashboard-layout/dashboard-sidenav';
import {useTrans} from '@ui/i18n/use-trans';
import {ReactElement, ReactNode} from 'react';

interface Props {
  children: ReactNode;
  leftSidenav: ReactElement<DashboardSidenavChildrenProps>;
  rightSidenav?: ReactNode;
  categoryId?: number;
}
export function ArticlePageLayout({
  children,
  leftSidenav,
  rightSidenav,
  categoryId,
}: Props) {
  const {trans} = useTrans();
  return (
    <DashboardLayout
      height="h-auto"
      gridClassName="grid grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_1fr] [grid-template-areas:'navbar_navbar_navbar'_'sidenav-left_content_sidenav-right']"
      className="mx-auto max-w-[90rem]"
      name="hc-article"
      blockBodyOverflow={false}
    >
      <DashboardNavbar
        color="bg"
        menuPosition="header"
        toggleButtonLabel={trans({message: 'Help Center navigation'})}
        className="sticky top-16 z-10 flex-shrink-0 bg-background! h-16"
        size="md"
      >
        <HcSearchBar categoryId={categoryId} />
      </DashboardNavbar>
      <DashboardSidenav
        position="left"
        size="lg"
        overflow="overflow-initial"
        className="ml-auto max-w-[calc(100vw-2rem)] justify-end max-[1024px]:top-16"
      >
        {leftSidenav}
      </DashboardSidenav>
      <DashboardContent isScrollable={false}>
        <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6 sm:px-6 md:py-10 lg:px-8 xl:px-12">
          {children}
        </main>
      </DashboardContent>
      {rightSidenav}
    </DashboardLayout>
  );
}
