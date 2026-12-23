import {Trans} from '@ui/i18n/trans';
import {MixedImage} from '@ui/images/mixed-image';
import {Link} from 'react-router';
import {BlogArticleListItem} from '../blog-queries';
import {readingMinutes} from './blog-reading-content';

interface Props {
  article: BlogArticleListItem;
}

export function BlogFeaturedSidebarItem({article}: Props) {
  return (
    <Link
      to={`/blog/${article.slug}`}
      lang={article.language ?? 'en'}
      className="group flex items-center gap-4 py-2 focus-visible:outline-2"
    >
      {article.cover_image && (
        <div className="relative size-16 shrink-0 overflow-hidden rounded-card-sm bg-muted">
          <MixedImage
            src={article.cover_image}
            className="size-full object-cover"
          />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-sm font-medium group-hover:underline">
          {article.title}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Trans
            message=":count min read"
            values={{count: readingMinutes(article.body_text ?? '')}}
          />
        </span>
      </div>
    </Link>
  );
}
