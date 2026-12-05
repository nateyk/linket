import {LocaleSwitcher} from '@common/locale-switcher/locale-switcher';
import {UnstyledCustomMenuItem} from '@common/menus/custom-menu';
import {useCustomMenu} from '@common/menus/use-custom-menu';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {Header} from '@common/ui/landing-page/header/header';
import {Trans} from '@ui/i18n/trans';
import {removeFromLocalStorage} from '@ui/utils/hooks/local-storage';
import {Fragment, ReactElement, useEffect} from 'react';

interface CheckoutLayoutProps {
  children: [ReactElement, ReactElement] | ReactElement;
}

export function CheckoutLayout({children}: CheckoutLayoutProps) {
  const [payment, summary] = Array.isArray(children) ? children : [children, null];
  const footerMenu = useCustomMenu('checkout-page-footer');

  useEffect(() => {
    removeFromLocalStorage('be.onboarding.selected');
  }, []);

  return (
    <Fragment>
      <StaticPageTitle><Trans message="Checkout" /></StaticPageTitle>
      <Header />
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
        {summary ? (
          <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start lg:gap-10">
            <div className="order-2 min-w-0 lg:order-1">{payment}</div>
            <aside className="order-1 min-w-0 lg:sticky lg:top-24 lg:order-2">{summary}</aside>
          </div>
        ) : (
          <div className="mx-auto max-w-lg">{payment}</div>
        )}
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5 text-xs text-muted-foreground">
          {footerMenu && (
            <div className="flex flex-wrap items-center gap-4" data-menu-id={footerMenu.id}>
              {footerMenu.items.map(item => (
                <UnstyledCustomMenuItem key={item.id} item={item} className="hover:underline" />
              ))}
            </div>
          )}
          <LocaleSwitcher />
        </footer>
      </main>
    </Fragment>
  );
}
