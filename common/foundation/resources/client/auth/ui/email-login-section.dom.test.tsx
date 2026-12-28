/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {EmailLoginSection} from './email-login-section';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  handleLoginSuccess: vi.fn(),
  onFormQueryError: vi.fn(),
  onTwoFactorChallenge: vi.fn(),
  onUsePassword: vi.fn(),
}));

vi.mock('@common/http/query-client', () => ({
  apiClient: {post: mocks.post},
  queryClient: {},
}));

vi.mock('@common/auth/requests/use-login', () => ({
  useHandleLoginSuccess: () => mocks.handleLoginSuccess,
}));

vi.mock('@common/http/errors/on-form-query-error', () => ({
  onFormQueryError: mocks.onFormQueryError,
}));

beforeEach(() => {
  mocks.post.mockReset();
  mocks.handleLoginSuccess.mockReset();
  mocks.onFormQueryError.mockReset();
  mocks.onTwoFactorChallenge.mockReset();
  mocks.onUsePassword.mockReset();
});

afterEach(() => cleanup());

function renderSection() {
  const client = new QueryClient({
    defaultOptions: {queries: {retry: false}, mutations: {retry: false}},
  });

  return render(
    <QueryClientProvider client={client}>
      <EmailLoginSection
        onTwoFactorChallenge={mocks.onTwoFactorChallenge}
        onUsePassword={mocks.onUsePassword}
      />
    </QueryClientProvider>,
  );
}

async function requestCode() {
  fireEvent.change(screen.getByLabelText('Email Address'), {
    target: {value: 'buyer@example.com'},
  });
  fireEvent.click(
    screen.getByRole('button', {name: 'Email me a sign-in code'}),
  );
  await waitFor(() =>
    expect(mocks.post).toHaveBeenCalledWith('/auth/email/login-code', {
      email: 'buyer@example.com',
    }),
  );
}

test('requests a code and completes a normal email login', async () => {
  mocks.post
    .mockResolvedValueOnce({data: {message: 'sent'}})
    .mockResolvedValueOnce({
      data: {bootstrapData: 'encoded', two_factor: false},
    });

  renderSection();
  await requestCode();

  fireEvent.change(screen.getByLabelText('Sign-in code'), {
    target: {value: '123456'},
  });
  fireEvent.click(screen.getByRole('button', {name: 'Continue'}));

  await waitFor(() =>
    expect(mocks.post).toHaveBeenCalledWith('/auth/email/login', {
      email: 'buyer@example.com',
      code: '123456',
      remember: true,
    }),
  );
  expect(mocks.handleLoginSuccess).toHaveBeenCalledWith({
    bootstrapData: 'encoded',
    two_factor: false,
  });
});

test('continues to the existing two-factor challenge', async () => {
  mocks.post
    .mockResolvedValueOnce({data: {message: 'sent'}})
    .mockResolvedValueOnce({data: {two_factor: true}});

  renderSection();
  await requestCode();

  fireEvent.change(screen.getByLabelText('Sign-in code'), {
    target: {value: '654321'},
  });
  fireEvent.click(screen.getByRole('button', {name: 'Continue'}));

  await waitFor(() => expect(mocks.onTwoFactorChallenge).toHaveBeenCalled());
  expect(mocks.handleLoginSuccess).not.toHaveBeenCalled();
});

test('reports request and verification failures through the form handler', async () => {
  const requestError = new Error('request failed');
  mocks.post.mockRejectedValueOnce(requestError);

  renderSection();
  fireEvent.change(screen.getByLabelText('Email Address'), {
    target: {value: 'buyer@example.com'},
  });
  fireEvent.click(
    screen.getByRole('button', {name: 'Email me a sign-in code'}),
  );
  await waitFor(() =>
    expect(mocks.onFormQueryError).toHaveBeenCalledWith(
      requestError,
      expect.anything(),
    ),
  );

  mocks.post.mockResolvedValueOnce({data: {message: 'sent'}});
  await requestCode();
  const verifyError = new Error('verify failed');
  mocks.post.mockRejectedValueOnce(verifyError);

  fireEvent.change(screen.getByLabelText('Sign-in code'), {
    target: {value: '123456'},
  });
  fireEvent.click(screen.getByRole('button', {name: 'Continue'}));
  await waitFor(() =>
    expect(mocks.onFormQueryError).toHaveBeenCalledWith(
      verifyError,
      expect.anything(),
    ),
  );
});

test('supports returning to password login', () => {
  renderSection();
  fireEvent.click(screen.getByRole('button', {name: 'Use password instead'}));
  expect(mocks.onUsePassword).toHaveBeenCalled();
});
