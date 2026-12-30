/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {HcSidenav} from '@app/help-center/articles/hc-sidenav';
import {DashboardLayoutContext} from '@common/ui/dashboard-layout/dashboard-layout-context';
import {MemoryRouter, Route, Routes} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@common/ui/navigation/navbar/logo', () => ({Logo: () => <span>Linket</span>}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => false}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => <>{message}</>}));
vi.mock('@ui/i18n/use-trans', () => ({useTrans: () => ({trans: ({message}: {message: string}) => message})}));

afterEach(cleanup);

describe('Help Center article sidebar', () => {
  it('identifies the current direct article, links section articles correctly, and closes the mobile navigation', () => {
    const close = vi.fn();
    render(
      <DashboardLayoutContext.Provider value={{
        leftSidenavStatus: 'open',
        setLeftSidenavStatus: close,
        rightSidenavStatus: 'closed',
        setRightSidenavStatus: vi.fn(),
        isMobileMode: true,
        name: 'hc-article',
      }}>
        <MemoryRouter initialEntries={['/hc/articles/30/root-guide']}>
          <Routes>
            <Route path="/hc/articles/:articleId/:slug" element={
              <HcSidenav categoryNav={[
                {id: 1, name: 'Billing', parent_id: null, articles: [{id: 30, title: 'Root guide', slug: 'root-guide'}]},
                {id: 2, name: 'Receipts', parent_id: 1, articles: [{id: 40, title: 'Download receipt', slug: 'receipt'}]},
              ]} />
            } />
          </Routes>
        </MemoryRouter>
      </DashboardLayoutContext.Provider>,
    );

    expect(screen.getByRole('navigation', {name: 'Help Center articles'})).toBeTruthy();
    const current = screen.getByRole('link', {name: 'Root guide'});
    expect(current.getAttribute('aria-current')).toBe('page');
    expect(current.getAttribute('href')).toBe('/hc/articles/30/root-guide');
    const other = screen.getByRole('link', {name: 'Download receipt'});
    expect(other.getAttribute('aria-current')).toBeNull();
    expect(other.getAttribute('href')).toBe('/hc/articles/1/2/40/receipt');
    fireEvent.click(screen.getByRole('button', {name: 'Close Help Center navigation'}));
    expect(close).toHaveBeenCalledWith('closed');
  });
});
