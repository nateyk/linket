/** @vitest-environment jsdom */
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';
import {AppDashboardSidebar} from './app-dashboard-sidebar';

const menu = vi.hoisted(() => ({hasMessages: false}));

vi.mock('@common/menus/use-custom-menu', () => ({
  useCustomMenu: (position: string) => ({
    items:
      position === 'dashboard-primary'
        ? [
            {id: 'overview', label: 'Overview', action: '/dashboard'},
            {id: 'items', label: 'My Products', action: '/dashboard/items'},
            {id: 'insights', label: 'Insights', action: '/dashboard/insights'},
            {
              id: 'pixels',
              label: 'Tracking pixels',
              action: '/dashboard/pixels',
            },
            ...(menu.hasMessages
              ? [
                  {
                    id: 'messages',
                    label: 'Messages',
                    action: '/dashboard/messages',
                  },
                ]
              : []),
          ]
        : [],
  }),
}));

vi.mock('./usage-meter', () => ({UsageMeter: () => null}));
vi.mock('./compact-usage-trigger', () => ({CompactUsageTrigger: () => null}));
vi.mock('@common/workspace/workspace-selector', () => ({
  WorkspaceSelector: () => null,
}));

test.each([false, true])(
  'Messages uses a matching navigation icon (configured: %s)',
  hasMessages => {
    menu.hasMessages = hasMessages;
    render(
      <MemoryRouter initialEntries={['/dashboard/messages/123']}>
        <DashboardLayout.Root name="creator-sidebar-icons">
          <DashboardLayout.Content>
            <AppDashboardSidebar />
          </DashboardLayout.Content>
        </DashboardLayout.Root>
      </MemoryRouter>,
    );

    const messages = screen.getByRole('link', {name: 'Messages'});
    const trackingPixels = screen.getByRole('link', {name: 'Tracking pixels'});
    const icon = messages.querySelector('svg')!;
    const insights = screen.getByRole('link', {name: 'Insights'});

    expect(icon.classList.contains('lucide-messages-square')).toBe(true);
    expect(icon.querySelectorAll('path')).toHaveLength(2);
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    for (const link of [insights, trackingPixels]) {
      const peer = link.querySelector('svg')!;
      for (const attr of [
        'viewBox',
        'stroke-width',
        'stroke-linecap',
        'stroke-linejoin',
      ]) {
        expect(icon.getAttribute(attr)).toBe(peer.getAttribute(attr));
      }
      expect(link.className).toContain("[&_svg:not([class*='size-'])]:size-4");
    }
    expect(messages.className).toContain(
      "[&_svg:not([class*='size-'])]:size-4",
    );
    expect(messages.getAttribute('aria-current')).toBe('page');
    expect(trackingPixels.getAttribute('aria-current')).toBeNull();
  },
);
