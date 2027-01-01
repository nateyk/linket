import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {ArrowRightIcon} from 'lucide-react';
import {useState} from 'react';
import {useNavigate} from 'react-router';
import {productTypeCreateUrl} from './product-create-flow';
import {ProductTypePicker, type SelectableProductType} from './product-type-picker';

interface CreateProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateProductDialog({
  open,
  onOpenChange,
}: CreateProductDialogProps) {
  const navigate = useNavigate();
  const {trans} = useTrans();
  const [selectedType, setSelectedType] = useState<SelectableProductType | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setSelectedType(null);
    onOpenChange(nextOpen);
  };

  const handleContinue = () => {
    const destination = productTypeCreateUrl(selectedType);
    if (!destination) return;
    setSelectedType(null);
    onOpenChange(false);
    navigate(destination);
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content className="gap-3 p-4 sm:max-w-xl sm:gap-5 sm:p-6">
          <Dialog.Header>
            <div className="flex min-w-0 flex-col gap-1.5 pe-10">
              <Dialog.Title className="text-lg leading-6 font-semibold tracking-tight">
                <Trans message="What are you selling?" />
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                <Trans message="Choose a type to open its editor." />
              </Dialog.Description>
            </div>
          </Dialog.Header>
          <Dialog.Body className="-mx-4 min-h-0 overflow-y-auto px-4 py-1 sm:-mx-6 sm:px-6">
            <ProductTypePicker
              allowTelegramAccess
              value={selectedType}
              onValueChange={setSelectedType}
            />
          </Dialog.Body>
          <Dialog.Footer className="-mx-4 -mb-4 shrink-0 px-4 pt-1 pb-4 max-sm:flex-row max-sm:justify-between sm:-mx-6 sm:-mb-6 sm:justify-between sm:px-6 sm:pb-6">
            <Dialog.CloseButton
              render={<Button variant="outline" className="min-h-11 sm:min-h-10" />}
            >
              <Trans message="Cancel" />
            </Dialog.CloseButton>
            <Button
              disabled={!selectedType}
              className="min-h-11 sm:min-h-10"
              onClick={handleContinue}
              aria-label={trans({message: 'Continue'})}
            >
              <Trans message="Continue" />
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
