import {useRequiredParams} from '@common/ui/navigation/use-required-params';
import {removeFromLocalStorage} from '@ui/utils/hooks/local-storage';
import {useEffect} from 'react';
import {Navigate} from 'react-router';

// Compatibility for existing bookmarks and post-registration onboarding.
// Never initialize a payment merely by visiting a URL.
export function Component() {
  const {productId, priceId} = useRequiredParams(['productId', 'priceId']);

  useEffect(() => {
    removeFromLocalStorage('be.onboarding.selected');
  }, []);

  const params = new URLSearchParams({product: productId, price: priceId});
  return <Navigate to={'/pricing?' + params.toString()} replace />;
}
