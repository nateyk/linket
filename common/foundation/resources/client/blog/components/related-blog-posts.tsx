import {Trans} from '@ui/i18n/trans';
import {Link} from 'react-router';
import {BlogArticleListItem} from '../blog-queries';

interface Props {
  articles: BlogArticleListItem[];
  language?: 'en' | 'am';
}

export function RelatedBlogPosts({articles, language = 'en'}: Props) {
  if (!articles.length) {
    return null;
  }
  return (
    <section className="border-t pt-5">
      <h2 className="mb-3 text-xl font-semibold">
        {language === 'am' ? 'ተዛማጅ ጽሑፎች' : <Trans message="Related posts" />}
      </h2>
      <nav aria-label={language === 'am' ? 'ተዛማጅ ጽሑፎች' : 'Related posts'} className="divide-y">
        {articles.map(article => (
          <Link
            key={article.id}
            to={`/blog/${article.slug}`}
            lang={article.language ?? language}
            className="block py-3 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span className="min-w-0">
              <span className="block font-medium text-foreground underline underline-offset-4">{article.title}</span>
              {article.excerpt && <span className="mt-1 block">{article.excerpt}</span>}
            </span>
          </Link>
        ))}
      </nav>
    </section>
  );
}
