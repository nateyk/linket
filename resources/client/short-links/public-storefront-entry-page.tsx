import {BiolinkRenderer} from '@app/short-links/renderers/biolink-renderer/biolink-renderer';
import {NotFoundPage} from '@common/ui/not-found-page/not-found-page';
import {HcLivechatWidgetLoader} from '@livechat/hc-livechat-widget-loader';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';

// Ordinary public stores use the same renderer and support widget, without
// loading unrelated link, product detail, service detail or preview renderers.
export function Component() {
  const page = getBootstrapData().loaders?.linkeablePage;
  if (!page || page.lockedDetail || page.data.password || page.data.model_type !== 'biolink') {
    return <NotFoundPage />;
  }
  return <><HcLivechatWidgetLoader /><BiolinkRenderer biolink={page.data} /></>;
}
