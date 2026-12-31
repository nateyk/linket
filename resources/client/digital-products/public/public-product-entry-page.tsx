import {PublicDigitalProductPage} from '@app/digital-products/public/digital-product-public-pages';
import {NotFoundPage} from '@common/ui/not-found-page/not-found-page';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';

export function Component() {
  const page = getBootstrapData().loaders?.digitalProductPage;
  return page ? <PublicDigitalProductPage data={page.data} /> : <NotFoundPage />;
}
