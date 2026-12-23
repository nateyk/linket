import {appRouter} from '@app/app-router';
import {CommonProvider} from '@common/core/common-provider';

export function FullApplication() {
  return <CommonProvider router={appRouter} />;
}
