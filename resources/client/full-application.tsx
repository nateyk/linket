import {createAppRouter} from '@app/app-router';
import {CommonProvider} from '@common/core/common-provider';

const appRouter = createAppRouter();

export function FullApplication() {
  return <CommonProvider router={appRouter} />;
}
