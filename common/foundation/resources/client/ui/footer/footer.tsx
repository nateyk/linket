import {ColorSchemeContext} from '@common/core/color-scheme-provider';
import {Logo} from '@common/ui/navigation/navbar/logo';
import {LocaleSwitcher} from '@common/locale-switcher/locale-switcher';
import {useCustomMenu} from '@common/menus/use-custom-menu';
import {
  SiFacebook,
  SiInstagram,
  SiX,
  SiYoutube,
} from '@icons-pack/react-simple-icons';
import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import clsx from 'clsx';
import {MoonIcon, SunIcon} from 'lucide-react';
import {use} from 'react';
import {UnstyledCustomMenuItem} from '../../menus/custom-menu';
import {isGenericSocialHomepage} from './social-link';

interface Props {
  className?: string;
  padding?: string;
  showcase?: boolean;
}

export function Footer({className, padding, showcase}: Props) {
  const year = new Date().getFullYear();
  const {branding} = useSettings();
  return (
    <footer
      className={clsx(
        'text-sm',
        padding ? padding : 'pt-13.5 pb-7 md:pb-13.5',
        className,
      )}
    >
      {showcase ? <div className="grid gap-8 border-b border-border pb-8 sm:grid-cols-[1.5fr_1fr_1fr]">
        <Logo color="light" url="/" className="h-8" />
        <Menus showcase />
      </div> : <Menus />}
      <div className="items-center justify-between gap-7.5 text-center text-muted-foreground md:flex md:text-left">
        <Trans
          message="Copyright © :year :name, All Rights Reserved"
          values={{year, name: branding.site_name}}
        />
        <div>
          <ThemeSwitcher />
          <LocaleSwitcher />
        </div>
      </div>
    </footer>
  );
}

function Menus({showcase}: {showcase?: boolean}) {
  const primaryMenu = useCustomMenu('footer');
  const secondaryMenu = useCustomMenu('footer-secondary');
  const primaryItems =
    primaryMenu?.items.filter(item => !isGenericSocialHomepage(item.action)) ??
    [];
  const secondaryItems =
    secondaryMenu?.items.filter(
      item => !isGenericSocialHomepage(item.action),
    ) ?? [];

  const showAbout = ![...primaryItems, ...secondaryItems].some(
    item => item.action === '/features/about-linket',
  );
  if (!showcase && !primaryItems.length && !secondaryItems.length) return null;

  if (showcase) {
    return <>
      {primaryItems.length > 0 || showAbout ? <nav aria-label="Footer navigation" className="space-y-2">
        <p className="font-semibold text-foreground"><Trans message="Explore" /></p>
        {showAbout && (
          <a href="/features/about-linket" className="block text-muted-foreground hover:text-foreground">
            <Trans message="About Linket" />
          </a>
        )}
        {primaryItems.map(item => <UnstyledCustomMenuItem key={item.id} item={item} className="block text-muted-foreground hover:text-foreground" />)}
      </nav> : <div />}
      {secondaryItems.length > 0 ? <nav aria-label="More links" className="space-y-2">
        <p className="font-semibold text-foreground"><Trans message="Connect" /></p>
        {secondaryItems.map(item => <UnstyledCustomMenuItem key={item.id} item={item} className="block text-muted-foreground hover:text-foreground" />)}
      </nav> : null}
    </>;
  }

  return (
    <div className="mb-3.5 items-center justify-between gap-7.5 overflow-x-auto border-b pb-3.5 md:flex">
      {primaryItems.length > 0 && (
        <div className="flex items-center gap-3 text-primary">
          {primaryItems.map(item => (
            <UnstyledCustomMenuItem
              key={item.id}
              item={item}
              className="flex min-h-11 items-center px-0.5 hover:underline"
            />
          ))}
        </div>
      )}
      {secondaryItems.length > 0 && (
        <div className="flex items-center gap-5 text-muted-foreground [&_svg:not([class*='size-'])]:size-4">
          {secondaryItems.map(item => {
            const icon =
              typeof item.icon === 'string' ? (
                <SocialIcon icon={item.icon} />
              ) : null;
            return (
              <UnstyledCustomMenuItem
                key={item.id}
                item={item}
                icon={icon}
                className="flex size-11 items-center justify-center"
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function SocialIcon({icon}: {icon: string}) {
  switch (icon) {
    case 'facebook':
      return <SiFacebook />;
    case 'twitter':
      return <SiX />;
    case 'instagram':
      return <SiInstagram />;
    case 'youtube':
      return <SiYoutube />;
    default:
      return null;
  }
}

function ThemeSwitcher() {
  const {themes} = useSettings();
  const {colorScheme, setColorScheme} = use(ColorSchemeContext);
  if (!themes?.user_change) return null;

  return (
    <Button
      variant="ghost"
      onClick={() => {
        setColorScheme(colorScheme === 'light' ? 'dark' : 'light');
      }}
    >
      {colorScheme === 'dark' ? (
        <>
          <SunIcon />
          <Trans message="Light mode" />
        </>
      ) : (
        <>
          <MoonIcon />
          <Trans message="Dark mode" />
        </>
      )}
    </Button>
  );
}
