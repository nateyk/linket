/** @vitest-environment jsdom */
import {NotificationLine} from './notification-line';
import {notificationActionPath} from './safe-notification-content';
import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

describe('notification content', () => {
  it('renders legacy and encoded markup as text', () => {
    const content = '<strong>Creator</strong> &lt;review&gt; &amp; support';
    const {container} = render(
      <NotificationLine
        notification={{
          id: 'notice-1',
          type: 'review',
          created_at: new Date().toISOString(),
          updated_at: null,
          read_at: null,
          data: {image: '', lines: []},
        }}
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
    ]) {
      expect(notificationActionPath(action, origin)).toBeUndefined();
    }
  });
});
