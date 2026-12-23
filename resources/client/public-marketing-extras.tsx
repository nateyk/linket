import {SettingsPreviewListener} from '@common/admin/settings/preview/settings-preview-listener';
import {CookieNotice} from '@common/ui/cookie-notice/cookie-notice';
import {Toaster} from '@shadcn/toast/toast';
import {DialogStoreOutlet} from '@ui/overlays/store/dialog-store-outlet';
import {ToastContainer} from '@ui/toast/toast-container';
import {ScrollRestoration} from 'react-router';

export default function PublicMarketingExtras() {
  return <><SettingsPreviewListener /><CookieNotice /><ToastContainer /><Toaster />
    <DialogStoreOutlet /><ScrollRestoration /></>;
}
