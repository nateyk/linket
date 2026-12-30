/** @vitest-environment jsdom */
import {apiClient} from '@common/http/query-client';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {RecoveryRequest} from './portal-recovery';

const mockNavigate = vi.fn();

vi.mock('react-router', async importOriginal => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@common/http/query-client', () => ({
  apiClient: {post: vi.fn()},
}));

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    branding: {site_name: 'Linket', logo_light: '/light.svg', logo_dark: '/dark.svg'},
    registration: {disable: false},
    site: {demo: false},
    social: {},
  }),
}));

vi.mock('@common/locale-switcher/locale-switcher', () => ({
  LocaleSwitcher: () => <button type="button">Choose language</button>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RecoveryRequest and PurchaseCodeInput DOM', () => {
  test('validates email, renders 6 OTP slots, filters non-digits, and verifies code', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({data: {}});

    render(
      <MemoryRouter initialEntries={['/myportal?section=orders']}>
        <RecoveryRequest />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', {name: 'Your purchases, all in one place.'})).toBeTruthy();
    expect(screen.queryByText('For your privacy, we show purchase details only after you verify your email code.')).toBeNull();
    expect(screen.getByRole('button', {name: 'Email me a sign-in code'}).querySelector('svg')).toBeNull();
    expect(document.querySelectorAll('form')).toHaveLength(1);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: {value: 'invalid-email'},
    });
    fireEvent.submit(
      screen.getByRole('button', {name: 'Email me a sign-in code'}).closest('form')!,
    );
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: {value: 'buyer@example.com'},
    });
    fireEvent.submit(
      screen.getByRole('button', {name: 'Email me a sign-in code'}).closest('form')!,
    );

    expect(await screen.findByText('Check your inbox')).toBeTruthy();
    const slots = screen.getAllByTestId('purchase-otp-slot');
    expect(slots).toHaveLength(6);
    expect(document.activeElement).toBe(screen.getByLabelText('Sign-in code'));

    const codeInput = screen.getByLabelText('Sign-in code') as HTMLInputElement;
    expect(screen.getByRole('button', {name: 'Verify code'})).toHaveProperty(
      'disabled',
      true,
    );

    fireEvent.change(codeInput, {target: {value: '12a34b56c'}});
    expect(codeInput.value).toBe('123456');
    expect(slots[0].textContent).toBe('1');
    expect(slots[5].textContent).toBe('6');
    expect(screen.getByRole('button', {name: 'Verify code'})).toHaveProperty(
      'disabled',
      false,
    );

    fireEvent.click(screen.getByRole('button', {name: 'Verify code'}));
    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/v1/public/my-portal/verify-code',
        {email: 'buyer@example.com', code: '123456'},
      );
      expect(mockNavigate).toHaveBeenCalledWith('/myportal?section=orders', {
        replace: true,
      });
    });
  });

  test('shows error alert when verification fails and allows changing email', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({data: {}})
      .mockRejectedValueOnce({status: 422});

    render(
      <MemoryRouter>
        <RecoveryRequest />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: {value: 'buyer@example.com'},
    });
    fireEvent.click(screen.getByRole('button', {name: 'Email me a sign-in code'}));

    const codeInput = await screen.findByLabelText('Sign-in code');
    fireEvent.change(codeInput, {target: {value: '654321'}});
    fireEvent.click(screen.getByRole('button', {name: 'Verify code'}));

    expect(
      await screen.findByText('That sign-in code is invalid or has expired.'),
    ).toBeTruthy();
    expect(codeInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(codeInput);
    expect(document.getElementById(codeInput.getAttribute('aria-describedby')!)?.textContent)
      .toContain('That sign-in code is invalid or has expired.');

    fireEvent.click(screen.getByRole('button', {name: 'Change'}));
    // Focus is restored by the form's post-commit effect after the input remounts.
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Email address'));
    });
  });

  test('keeps the email form available when a code request is throttled', async () => {
    vi.mocked(apiClient.post)
      .mockRejectedValueOnce({status: 429})
      .mockResolvedValueOnce({data: {}});

    render(
      <MemoryRouter>
        <RecoveryRequest />
      </MemoryRouter>,
    );

    const emailInput = screen.getByLabelText('Email address');
    const send = screen.getByRole('button', {name: 'Email me a sign-in code'});
    fireEvent.change(emailInput, {target: {value: 'buyer@example.com'}});
    fireEvent.click(send);

    expect(
      await screen.findByText('Too many attempts. Wait a moment and try again.'),
    ).toBeTruthy();
    expect(emailInput).toHaveProperty('value', 'buyer@example.com');
    expect(send).toHaveProperty('disabled', false);

    fireEvent.click(send);
    expect(await screen.findByText('Check your inbox')).toBeTruthy();
  });

  test('reports a temporary verification failure and refreshes the library on retry', async () => {
    const onVerified = vi.fn().mockResolvedValue(undefined);
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({data: {}})
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({data: {}});

    render(
      <MemoryRouter>
        <RecoveryRequest onVerified={onVerified} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: {value: 'buyer@example.com'},
    });
    fireEvent.click(screen.getByRole('button', {name: 'Email me a sign-in code'}));
    const codeInput = await screen.findByLabelText('Sign-in code');
    fireEvent.change(codeInput, {target: {value: '123 456'}});
    fireEvent.click(screen.getByRole('button', {name: 'Verify code'}));

    expect(
      await screen.findByText('We could not verify your code. Please try again.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {name: 'Verify code'}));
    await waitFor(() => expect(onVerified).toHaveBeenCalledOnce());
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
