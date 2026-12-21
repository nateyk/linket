import {ColorSchemeContext} from '@common/core/color-scheme-provider';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, test, vi} from 'vitest';
import {Footer} from './footer';

vi.mock('@common/menus/use-custom-menu', () => ({
  useCustomMenu: (position: string) => ({
    items:
      position === 'footer'
        ? []
        : [
            {id: 'generic', action: 'https://facebook.com', label: 'Generic'},
            {id: 'profile', action: 'https://x.com/linket', label: 'Profile'},
          ],
  }),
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
