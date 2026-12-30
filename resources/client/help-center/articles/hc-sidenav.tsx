import {getArticleLink} from '@app/help-center/articles/article-link';
import {ArticlePageData} from '@app/help-center/articles/article-page/article-page-data';
import {DashboardLayoutContext} from '@common/ui/dashboard-layout/dashboard-layout-context';
import {Logo} from '@common/ui/navigation/navbar/logo';
import {IconButton} from '@ui/buttons/icon-button';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {CloseIcon} from '@ui/icons/material/Close';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import clsx from 'clsx';
import {Fragment, useContext, useEffect, useRef} from 'react';
import {Link, useParams} from 'react-router';

interface Props {
  categoryNav: ArticlePageData['categoryNav'];
  isCompact?: boolean;
}
export function HcSidenav({categoryNav, isCompact}: Props) {
  const {articleId} = useParams();
  const isDarkMode = useIsDarkMode();
  const {trans} = useTrans();
  const {setLeftSidenavStatus} = useContext(DashboardLayoutContext);
  const scrollContainer = useRef<HTMLDivElement>(null);
  const scrolledOnce = useRef(false);

  useEffect(() => {
    if (scrollContainer.current && articleId && !scrolledOnce.current) {
      const active = scrollContainer.current.querySelector(`[data-id="${articleId}"]`);
      if (active instanceof HTMLElement) {
        // Scroll only the sidebar, never the article document.
        const container = scrollContainer.current;
        container.scrollTop +=
          active.getBoundingClientRect().top -
          container.getBoundingClientRect().top -
          container.clientHeight / 2 +
          active.offsetHeight / 2;
      }
      scrolledOnce.current = true;
    }
  }, [articleId]);

  return (
    <Fragment>
      <div
        className="compact-scrollbar stable-scrollbar sticky top-0 h-[calc(100dvh-4rem)] w-full overflow-y-auto overflow-x-hidden bg-background px-4 py-6 min-[1025px]:top-32 min-[1025px]:h-[calc(100dvh-8rem)] min-[1025px]:py-10"
        id="article-sidenav"
        ref={scrollContainer}
      >
        <div className="mb-6 flex items-center justify-between gap-2 min-[1025px]:hidden">
          <Logo
            color={isDarkMode ? 'light' : 'dark'}
            logoType={isCompact ? 'compact' : 'wide'}
            size="h-9"
          />
          <IconButton aria-label={trans({message: 'Close Help Center navigation'})} onClick={() => setLeftSidenavStatus('closed')}>
            <CloseIcon />
          </IconButton>
        </div>
        <nav aria-label={trans({message: 'Help Center articles'})} className="text-base lg:text-sm">
          <ul role="list" className="space-y-6">
            {categoryNav.map(section => (
              <li key={section.id}>
                <h2 className="pl-3 font-semibold">
                  <Trans message={section.name} />
                </h2>
                <ul className="mt-2 space-y-1 lg:mt-4">
                  {section.articles?.map(article => {
                    const isActive = `${article.id}` === articleId;
                    return (
                      <li key={article.id} data-id={article.id}>
                        <Link
                          to={getArticleLink(article, {section})}
                          aria-current={isActive ? 'page' : undefined}
                          className={clsx(
                            'block w-full break-words rounded-panel px-3 py-2 leading-6 hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                            isActive
                              ? 'bg-selected font-semibold text-main'
                              : 'text-muted',
                          )}
                        >
                          {article.title}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </Fragment>
  );
}
