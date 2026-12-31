import {PublicServicePage} from '@app/services/public/public-service-page';
import {NotFoundPage} from '@common/ui/not-found-page/not-found-page';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';

export function Component() {
  const page = getBootstrapData().loaders?.servicePage;
  return page ? <PublicServicePage data={page.data} /> : <NotFoundPage />;
}
