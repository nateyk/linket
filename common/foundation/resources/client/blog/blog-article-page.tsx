import {Footer} from '@common/ui/footer/footer';
import {PageMetaTags} from '@common/http/page-meta-tags';
import {Header} from '@common/ui/landing-page/header/header';
import {Trans} from '@ui/i18n/trans';
import {MixedImage} from '@ui/images/mixed-image';
import {useSuspenseQuery} from '@tanstack/react-query';
import {Link, useLocation, useParams} from 'react-router';
import {useEffect, useMemo} from 'react';
import {BlogArticleBody} from './components/blog-article-body';
import {prepareBlogContent} from './components/blog-reading-content';
import {RelatedBlogPosts} from './components/related-blog-posts';
import {blogArticleOptions} from './blog-queries';

export function Component() {
  const {slug} = useParams();
  const {pathname, search} = useLocation();
  const query = useSuspenseQuery(blogArticleOptions(slug!));
  const {data} = query;
  const {article, relatedArticles} = data;
  const alternate = article.translations?.find(
    translation => translation.language !== article.language,
  );
  const language = article.language || 'en';
  const feature = article.call_to_action;
  const content = useMemo(
    () => prepareBlogContent(article.body ?? '', language, pathname + search),
    [article.body, language, pathname, search],
  );

  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = article.language || 'en';
    return () => {
      document.documentElement.lang = previous;
    };
  }, [article.language]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PageMetaTags query={query} />
      <Header />
      <article lang={language} className="blog-reading mx-auto w-full max-w-3xl flex-1 px-5 pt-8 sm:px-8 md:pt-12">
          <div>
            <nav aria-label={language === 'am' ? 'የገጽ መንገድ' : 'Breadcrumb'} className="mb-3 text-sm text-muted-foreground">
              <Link to="/blog" className="hover:underline">
                <Trans message="Blog" />
              </Link>
              {article.category && (
                <>
                  <span aria-hidden="true" className="mx-1">/</span>
                  <Link
                    to={`/blog/categories/${article.category.slug}`}
                    className="hover:underline"
                  >
                    {article.category.name}
                  </Link>
                </>
              )}
              <span aria-hidden="true" className="mx-1">/</span>
              <span aria-current="page">{article.title}</span>
            </nav>
            {alternate && (
              <nav aria-label={language === 'am' ? 'የጽሑፉ ቋንቋ' : 'Article language'} className="mb-5 text-sm">
                <Link
                  to={`/blog/${alternate.slug}`}
                  lang={alternate.language}
                  hrefLang={alternate.language}
                  className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
                >
                  {alternate.language === 'am' ? 'በአማርኛ ያንብቡ' : 'Read in English'}
                </Link>
              </nav>
            )}
            <h1 className="mb-4 wrap-break-word text-3xl font-bold leading-tight tracking-tight md:text-4xl md:leading-tight">
              {article.title}
            </h1>
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              {article.author && <span>{article.author.name}</span>}
              {article.published_at && (
                <time dateTime={article.published_at}>
                  {new Date(article.published_at).toLocaleDateString(language === 'am' ? 'am-ET' : 'en', {dateStyle: 'long'})}
                </time>
              )}
              <span>{language === 'am' ? `ለማንበብ ${content.minutes} ደቂቃ` : <Trans message=":count min read" values={{count: content.minutes}} />}</span>
            </div>
            {article.cover_image && (
              <div className="mb-8 aspect-video w-full overflow-hidden rounded-card bg-muted ring-1 ring-foreground/10">
                <MixedImage
                  src={article.cover_image}
                  className="size-full object-cover"
                />
              </div>
            )}
            {content.showContents && (
              <nav aria-label={language === 'am' ? 'የይዘት ማውጫ' : 'Table of contents'} className="mb-8 border-y py-5">
                <h2 className="mb-2 font-semibold">{language === 'am' ? 'የይዘት ማውጫ' : <Trans message="Table of contents" />}</h2>
                <ol className="space-y-2 text-sm">
                  {content.headings.map(heading => (
                    <li key={heading.id} className={heading.level === 3 ? 'pl-4' : undefined}>
                      <a href={`${pathname}${search}#${heading.id}`} className="text-primary underline underline-offset-4">{heading.text}</a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
            <BlogArticleBody html={content.html} />
            <section className="mt-10 border-y py-5">
              <h2 className="mb-2 text-xl font-semibold">{language === 'am' ? 'በሊንኬት ይጀምሩ' : <Trans message="Get started with Linket" />}</h2>
              <Link to={feature?.path ?? '/pricing'} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
                {feature?.label ?? (language === 'am' ? 'የዋጋ እቅዶችን ይመልከቱ' : <Trans message="View pricing" />)}
              </Link>
            </section>
            <div className="mt-10">
              <RelatedBlogPosts articles={relatedArticles} language={language} />
            </div>
          </div>
      </article>
      <Footer
        className="mx-auto w-full max-w-7xl"
        padding="px-6 lg:px-8 pb-7 pt-24 md:pb-13.5"
      />
    </div>
  );
}
