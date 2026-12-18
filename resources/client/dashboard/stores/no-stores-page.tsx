import {CreateBiolinkDialog} from '@app/dashboard/stores/store-editor/create-biolink-dialog';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Empty} from '@shadcn/empty/empty';
import {Trans} from '@ui/i18n/trans';
import {LayoutPanelTop, PlusIcon} from 'lucide-react';

export function Component() {
  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="Stores" />
        </DashboardLayout.SectionTitle>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent>
        <Empty.Root>
          <Empty.Header className="max-w-md">
            <Empty.Media variant="icon">
              <LayoutPanelTop />
            </Empty.Media>
            <Empty.Title>
              <Trans message="No stores yet" />
            </Empty.Title>
            <Empty.Description>
              <Trans message="This workspace has no stores yet. Create one to get started." />
            </Empty.Description>
          </Empty.Header>
          <Empty.Content>
            <CreateBiolinkDialog>
              <Dialog.Trigger
                render={<Button variant="default" color="primary" />}
              >
                <PlusIcon />
                <Trans message="Create store" />
              </Dialog.Trigger>
            </CreateBiolinkDialog>
          </Empty.Content>
        </Empty.Root>
      </DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
}
