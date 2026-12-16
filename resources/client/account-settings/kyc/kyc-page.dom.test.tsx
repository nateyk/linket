/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {Component} from './kyc-page';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));

vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@common/seo/static-page-title', () => ({StaticPageTitle: () => null}));
vi.mock('@app/account-settings/account-settings-page-layout', () => ({
  AccountSettingsPageLayout: ({children}: {children: React.ReactNode}) => (
    <main>{children}</main>
  ),
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({kyc: {selfie_verification: false}}),
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => message,
}));
vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({
    trans: ({message, values}: {message: string; values?: {file: string}}) =>
      values ? message.replace(':file', values.file) : message,
  }),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('offers an accessible form when verification status is null and validates a passport upload', async () => {
  api.get.mockResolvedValue({data: {status: null}});
  render(<Component />);

  const form = await screen.findByRole('form', {name: 'Verify your identity'});
  const documentTypes = within(form).getByRole('radiogroup', {name: 'ID type'});
  const nationalId = within(documentTypes).getByRole('radio', {name: 'National ID'});
  const passport = within(documentTypes).getByRole('radio', {name: 'Passport'});
  expect(nationalId.getAttribute('aria-checked')).toBe('true');
  expect(within(form).getByRole('group', {name: 'Front of National ID'})).toBeTruthy();

  fireEvent.click(passport);
  expect(passport.getAttribute('aria-checked')).toBe('true');
  expect(within(form).queryByRole('group', {name: 'Front of National ID'})).toBeNull();
  expect(within(form).queryByRole('group', {name: 'Selfie'})).toBeNull();

  const passportUpload = within(form).getByRole('group', {name: 'Passport'});
  const fileInput = passportUpload.querySelector('input[type=file]')!;
  fireEvent.change(fileInput, {
    target: {files: [new File(['sample'], 'passport.pdf', {type: 'application/pdf'})]},
  });
  expect(within(passportUpload).getByRole('alert').textContent).toBe('Choose a JPG or PNG image.');

  fireEvent.change(fileInput, {
    target: {files: [new File(['sample'], 'passport.png', {type: 'image/png'})]},
  });
  expect(within(passportUpload).queryByRole('alert')).toBeNull();
  expect(within(passportUpload).getByText('passport.png')).toBeTruthy();
  expect(within(passportUpload).getByRole('button', {name: 'Remove passport.png'})).toBeTruthy();
  expect((within(form).getByRole('button', {name: 'Submit for review'}) as HTMLButtonElement).disabled).toBe(true);
});
