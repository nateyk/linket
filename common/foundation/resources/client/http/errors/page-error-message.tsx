import {Button} from '@shadcn/button/button';
import {Empty} from '@shadcn/empty/empty';
import {Trans} from '@ui/i18n/trans';
import {CircleAlertIcon} from 'lucide-react';
import {useState} from 'react';

interface Props {
  onRetry?: () => Promise<unknown> | void;
  showReload?: boolean;
}

export function PageErrorMessage({onRetry, showReload = false}: Props = {}) {
  const [isRetrying, setIsRetrying] = useState(false);
  const handleRetry = async () => {
    if (isRetrying) return;
    setIsRetrying(true);
    if (!onRetry) {
      window.location.reload();
      return;
    }
    try {
      await onRetry();
    } catch {
      // The failed route or query remains visible and can be retried again.
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <Empty.Root>
      <Empty.Header>
        <Empty.Media>
          <CircleAlertIcon />
        </Empty.Media>
        <Empty.Title>
          <Trans message="There was an issue loading this page" />
        </Empty.Title>
        <Empty.Description>
          <Trans message="Please try again later" />
        </Empty.Description>
      </Empty.Header>
      <Empty.Content>
        <Button
          variant="outline"
          onClick={() => handleRetry()}
          disabled={isRetrying}
        >
          {isRetrying ? <Trans message="Retrying…" /> : <Trans message="Retry" />}
        </Button>
        {showReload && (
          <Button variant="ghost" disabled={isRetrying} onClick={() => window.location.reload()}>
            <Trans message="Reload page" />
          </Button>
        )}
      </Empty.Content>
    </Empty.Root>
  );
}
