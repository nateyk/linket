/** @vitest-environment jsdom */
import {fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, test, vi} from 'vitest';
import {MessagingContactAction} from './messaging-contact-dialog';
import {clearMessagingDraft, readMessagingDraft} from './messaging-draft';

const authState = vi.hoisted(() => ({isLoggedIn: false}));

vi.mock('@common/auth/use-auth', () => ({
  auth: authState,
}));

vi.mock('react-router', () => ({
  Link: ({children, ...props}: {children: React.ReactNode}) => (
    <a {...props}>{children}</a>
  ),
}));

vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => <>{message}</>,
}));

describe('messaging contact action', () => {
  afterEach(() => {
    authState.isLoggedIn = false;
    clearMessagingDraft();
  });

  test('guests navigate to login without opening a composer and preserve the store intent', () => {
    render(<MessagingContactAction storeId={42} creatorName="Nathanael" />);

    const action = screen.getByText('Message me').closest('a')!;
    expect(action.getAttribute('to')).toBe('/login');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(action);

    expect(readMessagingDraft()).toEqual({
      storeId: 42,
      body: '',
      creatorName: 'Nathanael',
    });
  });

  test('authenticated customers go directly to the portal composer', () => {
    authState.isLoggedIn = true;
    render(<MessagingContactAction storeId={42} creatorName="Nathanael" />);

    const action = screen.getByText('Message me').closest('a')!;
    expect(action.getAttribute('to')).toBe('/myportal/messages');

    fireEvent.click(action);

    expect(readMessagingDraft()).toEqual({
      storeId: 42,
      body: '',
      creatorName: 'Nathanael',
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('supports an accessible icon-only message action', () => {
    render(<MessagingContactAction storeId={42} iconOnly />);

    const action = screen.getByLabelText('Message me');
    expect(action.tagName).toBe('A');
    expect(action.querySelector('svg')?.getAttribute('class')).toContain('size-4');
    expect(action.querySelector('svg')?.classList.contains('lucide-message-square')).toBe(true);
    expect(screen.queryByText('Message me')).toBeNull();
  });
});
