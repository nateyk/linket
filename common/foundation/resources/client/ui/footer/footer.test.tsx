import {ColorSchemeContext} from '@common/core/color-scheme-provider';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, test, vi} from 'vitest';
import {Footer} from './footer';

const menus = vi.hoisted(() => ({primary: false, empty: false, about: false}));
vi.mock('@common/menus/use-custom-menu', () => ({
  useCustomMenu: (position: string) => ({
    items:
      menus.empty ? [] :
      menus.about && position === 'footer-secondary'
        ? [{id: 'about', action: '/features/about-linket', label: 'About Linket'}]
        : position === 'footer'
        ? menus.primary ? [{id: 'privacy', action: '/privacy', label: 'Privacy'}] : []
        : [
            {id: 'generic', action: 'https://facebook.com', label: 'Generic'},
            {id: 'profile', action: 'https://x.com/linket', label: 'Profile'},
          ],
  }),
}));
vi.mock('@common/ui/navigation/navbar/logo', () => ({
  Logo: () => <span>Linket logo</span>,
}));
vi.mock('../../menus/custom-menu', () => ({
  UnstyledCustomMenuItem: ({item}: {item: {action: string; label: string}}) => (
    <a href={item.action}>{item.label}</a>
  ),
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    branding: {site_name: 'Linket'},
    themes: {user_change: false},
  }),
}));
vi.mock('@common/locale-switcher/locale-switcher', () => ({
  LocaleSwitcher: () => null,
}));

test('footer removes generic social destinations and retains profile links', () => {
  const html = renderToStaticMarkup(
    <ColorSchemeContext.Provider
      value={{colorScheme: 'light', setColorScheme: vi.fn()}}
    >
      <Footer />
    </ColorSchemeContext.Provider>,
  );
  expect(html).not.toContain('https://facebook.com');
  expect(html).toContain('https://x.com/linket');
});

test('showcase footer groups primary and secondary navigation', () => {
  menus.primary = true;
  try {
    const html = renderToStaticMarkup(
      <ColorSchemeContext.Provider value={{colorScheme: 'light', setColorScheme: vi.fn()}}>
        <Footer showcase />
      </ColorSchemeContext.Provider>,
    );
    expect(html).toContain('Linket logo');
    expect(html).toContain('Footer navigation');
    expect(html.match(/href="\/features\/about-linket"/g)).toHaveLength(1);
    expect(html).toContain('More links');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('https://x.com/linket');
  } finally {
    menus.primary = false;
  }
});

test.each([
  {empty: true, about: false, primary: false},
  {empty: false, about: true, primary: false},
  {empty: false, about: true, primary: true},
])('keeps exactly one About link in the showcase footer: %j', options => {
  Object.assign(menus, options);
  try {
    const html = renderToStaticMarkup(
      <ColorSchemeContext.Provider value={{colorScheme: 'light', setColorScheme: vi.fn()}}>
        <Footer showcase />
      </ColorSchemeContext.Provider>,
    );
    expect(html.match(/href="\/features\/about-linket"/g)).toHaveLength(1);
    expect(html).not.toContain('href="/myportal"');
    if (options.empty) {
      const standard = renderToStaticMarkup(
        <ColorSchemeContext.Provider value={{colorScheme: 'light', setColorScheme: vi.fn()}}>
          <Footer />
        </ColorSchemeContext.Provider>,
      );
      expect(standard).not.toContain('<nav');
    }
  } finally {
    Object.assign(menus, {primary: false, empty: false, about: false});
  }
});
