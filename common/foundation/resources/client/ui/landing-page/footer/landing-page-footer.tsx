import {Footer} from '@common/ui/footer/footer';

import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';

export type LandingPageFooterConfig = {
  name: 'footer';
};

type Props = {
  config: LandingPageFooterConfig;
};

export function LandingPageFooter({config: _config}: Props) {
  void _config;
  const landing = getBootstrapData().loaders?.landingPage as
    | {guideLinks?: {href: string; label: string}[]}
    | undefined;
  const guides = landing?.guideLinks ?? [];

  return (
    <>
      {guides.length > 0 && (
        <nav
          aria-label="Creator guides"
          className="mx-auto max-w-7xl border-t border-border px-5 pt-8 sm:px-6 sm:pt-10 lg:px-8"
        >
          <h2 className="text-base/6 font-semibold text-foreground">Creator guides</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-1 sm:grid-cols-2 lg:grid-cols-4">
            <li>
              <a href="/features/about-linket" className="flex min-h-11 items-center text-sm/6 text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:underline">
                About Linket
              </a>
            </li>
            {guides.map(guide => (
              <li key={guide.href}>
                <a
                  href={guide.href}
                  className="flex min-h-11 items-center text-sm/6 text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:underline"
                >
                  {guide.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <Footer
        className="mx-auto max-w-7xl"
        padding="px-5 pt-8 pb-7 sm:px-6 lg:px-8 md:pb-12"
      />
    </>
  );
}
