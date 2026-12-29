import {LocaleSwitcher} from '@common/locale-switcher/locale-switcher';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {type ReactNode} from 'react';
import {Starfield} from './auth-starfield';

interface AuthLayoutV2Props {
  children: ReactNode;
  topAction?: ReactNode;
  /** Buyer recovery uses the same layout with purchase-specific messaging. */
  audience?: 'creator' | 'portal';
}

/**
 * Theme-native auth layout shared by login, registration, and buyer recovery.
 * Brand identity comes from app colors and copy, not duplicate logos.
 */
export function AuthLayoutV2({
  children,
  topAction,
  audience = 'creator',
}: AuthLayoutV2Props) {
  const {branding} = useSettings();
  const isPortal = audience === 'portal';

  return (
    <main className="min-h-svh bg-background text-foreground">
      <div className="grid min-h-svh grid-cols-1 lg:grid-cols-2">
        <section className="flex min-h-svh min-w-0 flex-col">
          {topAction ? (
            <div className="mx-auto flex w-full max-w-xl justify-end px-5 pt-5 text-sm text-muted-foreground sm:px-10">
              {topAction}
            </div>
          ) : null}
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-6 sm:px-10 sm:py-8">
            <div
              data-slot="auth-form-content"
              className="flex min-w-0 flex-col gap-5"
            >
              {children}
            </div>
          </div>
          <footer className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-between gap-3 px-5 pb-5 text-xs text-muted-foreground sm:px-10 sm:pb-6">
            <span>
              © {new Date().getFullYear()} {branding.site_name}
            </span>
            <LocaleSwitcher />
          </footer>
        </section>

        <aside
          aria-label={isPortal ? 'Purchase access' : 'About Linket'}
          className="sticky top-0 hidden h-svh min-w-0 self-start overflow-hidden border-l border-border bg-muted/35 text-foreground lg:flex"
        >
          <Starfield
            className="pointer-events-none absolute inset-0"
            density={1.03}
            depth={0.7}
            glow={0.47}
            haze={0.43}
            intensity={1.04}
            size={1.1}
            twinkle={0.18}
            warmth={0.45}
            warp={0.08}
            quality={0.7}
            interactive
          />
          <div className="relative z-10 mx-auto flex w-full max-w-xl flex-col px-10 py-10 xl:px-14 xl:py-14">
            <div className="flex flex-1 items-center">
              <div className="max-w-lg" data-slot="auth-panel-copy">
                <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance xl:text-4xl 2xl:text-5xl">
                  {isPortal ? (
                    <Trans message="Your purchases, all in one place." />
                  ) : (
                    <Trans message="A simpler way to sell what you create." />
                  )}
                </h2>
                <p className="mt-4 max-w-md text-base leading-relaxed text-pretty text-muted-foreground">
                  {isPortal ? (
                    <Trans message="Access your courses, downloads and receipts using the email you used at checkout." />
                  ) : (
                    <Trans message="Create your storefront, share your links and manage your digital products in one place." />
                  )}
                </p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {isPortal ? (
                <Trans message="Your purchases are protected by email verification." />
              ) : (
                <Trans message="Your brand. Your storefront. Your business." />
              )}
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
