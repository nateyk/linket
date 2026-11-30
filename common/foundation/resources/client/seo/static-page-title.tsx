import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import {MessageDescriptor} from '@ui/i18n/message-descriptor';
import {useSettings} from '@ui/settings/use-settings';
import {ReactElement} from 'react';
import {Helmet} from './helmet';

type TitleChild =
  | string
  | null
  | ReactElement<MessageDescriptor>
  | MessageDescriptor;
export type TitleMetaTagChildren = TitleChild | TitleChild[];

interface StaticPageTitleProps {
  children: TitleMetaTagChildren;
  page?: 'pricing' | 'contact';
}
export function StaticPageTitle({children, page}: StaticPageTitleProps) {
  const tags = useBootstrapDataStore(s =>
    page ? s.data?.static_public_meta_tags?.[page] : undefined,
  );
  const {
    branding: {site_name},
  } = useSettings();
  if (tags) {
    return <Helmet tags={tags} />;
  }
  return (
    <Helmet>
      {children ? (
        <title>
          {children as any} - {site_name}
        </title>
      ) : undefined}
    </Helmet>
  );
}
