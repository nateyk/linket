import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {ArrowLeftIcon, ArrowRightIcon} from 'lucide-react';
import {Link, useNavigate} from 'react-router';
import {useState} from 'react';
import {productTypeCreateUrl} from './product-create-flow';
import {ProductTypePicker, type SelectableProductType} from './product-type-picker';

export function Component() {
  const navigate = useNavigate();
  const [selectedType, setSelectedType] = useState<SelectableProductType | null>(null);

  const handleContinue = () => {
    const destination = productTypeCreateUrl(selectedType);
    if (destination) navigate(destination);
  };

  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="Create product" />
        </DashboardLayout.SectionTitle>
      </DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 py-4 sm:gap-5">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2 className="text-lg leading-6 font-semibold tracking-tight">
              <Trans message="What are you selling?" />
            </h2>
            <p className="text-sm text-muted-foreground">
              <Trans message="Choose a type to open its editor." />
            </p>
          </div>
          <ProductTypePicker allowTelegramAccess value={selectedType} onValueChange={setSelectedType} />
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <Button variant="ghost" className="min-h-11 sm:min-h-10" render={<Link to="/dashboard/items" />}>
              <ArrowLeftIcon data-icon="inline-start" />
              <Trans message="All products" />
            </Button>
            <Button className="min-h-11 sm:min-h-10" disabled={!selectedType} onClick={handleContinue}>
              <Trans message="Continue" />
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
}
