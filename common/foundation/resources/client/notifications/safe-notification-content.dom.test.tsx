/** @vitest-environment jsdom */
import type {Notification} from '@app/gen/schemas/notification';
import {fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {describe, expect, it, vi} from 'vitest';
import {NotificationLine} from './notification-line';
import {NotificationListItem} from './notification-list';
import {notificationActionPath} from './safe-notification-content';

const {navigate, markAsRead} = vi.hoisted(() => ({
  navigate: vi.fn(),
  markAsRead: vi.fn(),
}));

vi.mock('@common/ui/navigation/use-navigate', () => ({
  useNavigate: () => navigate,
}));

vi.mock('./notifications-queries', () => ({
  markNotificationsAsReadOptions: () => ({}),
}));

vi.mock('@tanstack/react-query', () => ({
  useMutation: () => ({isPending: false, mutate: markAsRead}),
}));

vi.mock('@ui/i18n/formatted-relative-time', () => ({
  FormattedRelativeTime: () => 'just now',
}));

const notice: Notification = {
  id: 'notice-1',
  type: 'review',
  created_at: '2026-12-03T10:00:00Z',
  updated_at: null,
  read_at: null,
  data: {image: '', lines: []},
};

describe('notification content', () => {
  it('renders legacy and encoded markup as text', () => {
    const content = '<strong>Creator</strong> &lt;review&gt; &amp; support';
    const {container} = render(
      <NotificationLine
        notification={notice}
        line={{
          content,
          action: {label: 'Review', action: 'https://example.invalid/review'},
        }}
        index={1}
      />,
    );

    expect(
      screen.getByText('<strong>Creator</strong> <review> & support'),
    ).toBeTruthy();
    expect(container.querySelector('strong, review, a')).toBeNull();
  });

  it('keeps supported relative links and same-origin absolute links', () => {
    const origin = 'https://link.et';
    expect(notificationActionPath('/myportal/orders', origin)).toBe(
      '/myportal/orders',
    );
    expect(
      notificationActionPath(
        `${origin}/dashboard/items/24?tab=review#status`,
        origin,
      ),
    ).toBe('/dashboard/items/24?tab=review#status');
  });

  it('rejects external, unsupported and ambiguous destinations', () => {
    const origin = 'https://link.et';
    for (const action of [
      'mailto:someone@example.invalid',
      '//example.invalid/admin',
      'https://example.invalid/admin',
      'https://link.et.example.invalid/admin',
      '/unrelated',
      '/dashboard/%2fexample.invalid',
      '/dashboard/../unrelated',
      '/dashboard/spaced path',
      'https://[invalid-host]/dashboard',
      'https://user:password@link.et/dashboard',
    ]) {
      expect(notificationActionPath(action, origin)).toBeUndefined();
    }
  });

  it('marks a notification read when its accessible action is activated', () => {
    markAsRead.mockClear();
    render(
      <MemoryRouter>
        <NotificationListItem
          isLast
          notification={{
            ...notice,
            data: {
              image: '',
              lines: [{content: 'Review requested'}],
              mainAction: {label: 'Review', action: '/admin/kyc-verifications'},
            },
          }}
        />
      </MemoryRouter>,
    );

    const action = screen.getByRole('link', {name: 'Review'});
    expect(action.getAttribute('href')).toBe('/admin/kyc-verifications');
    fireEvent.click(action);
    expect(markAsRead).toHaveBeenCalledWith({ids: ['notice-1']});
    expect(screen.getByText('Unread')).toBeTruthy();
  });

  it('filters unsafe links and lets an allowed nested action handle its click', () => {
    navigate.mockClear();
    render(
      <MemoryRouter>
        <NotificationListItem
          isLast
          notification={{
            ...notice,
            data: {
              image: '',
              lines: [{content: 'Review requested'}],
              mainAction: {label: 'Review', action: '/admin/kyc-verifications'},
              buttonActions: [
                {label: 'External', action: 'https://example.invalid/admin'},
                {label: 'Open items', action: '/dashboard/items'},
              ],
            },
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', {name: 'External'})).toBeNull();
    const items = screen.getByRole('link', {name: 'Open items'});
    expect(items.getAttribute('href')).toBe('/dashboard/items');
    fireEvent.click(items);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps a stored external row action inert', () => {
    navigate.mockClear();
    render(
      <NotificationListItem
        isLast
        notification={{
          ...notice,
          data: {
            image: '',
            lines: [{content: 'Review requested'}],
            mainAction: {
              label: 'Review',
              action: 'https://example.invalid/admin',
            },
          },
        }}
      />,
    );

    fireEvent.click(screen.getByText('Review requested'));
    expect(navigate).not.toHaveBeenCalled();
  });
});
