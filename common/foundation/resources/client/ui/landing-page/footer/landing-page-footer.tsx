import {Footer} from '@common/ui/footer/footer';

export type LandingPageFooterConfig = {
  name: 'footer';
};
type Props = {
  config: LandingPageFooterConfig;
  showcase?: boolean;
};

export function LandingPageFooter({config: _config, showcase}: Props) {
  void _config;
  return (
    <Footer
      className="mx-auto max-w-7xl"
      padding="px-5 pt-8 pb-7 sm:px-6 lg:px-8 md:pb-12"
      showcase={showcase}
    />
  );
}
