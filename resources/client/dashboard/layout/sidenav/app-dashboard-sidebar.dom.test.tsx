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
    const peer = trackingPixels.querySelector('svg')!;

    expect(icon.classList.contains('lucide-message-square-text')).toBe(true);
    expect(icon.getAttribute('viewBox')).toBe(peer.getAttribute('viewBox'));
    expect(icon.getAttribute('stroke-width')).toBe(
      peer.getAttribute('stroke-width'),
    );
    expect(messages.className).toContain(
      "[&_svg:not([class*='size-'])]:size-4",
    );
    expect(messages.getAttribute('aria-current')).toBe('page');
    expect(trackingPixels.getAttribute('aria-current')).toBeNull();
  },
);
