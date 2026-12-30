/** @vitest-environment jsdom */
import {cleanup, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, expect, test, vi} from 'vitest';
import {Component} from './contact-us-page';
import {ContactPageHydrationFallback} from './contact-page-hydration-fallback';

const submit = vi.hoisted(() => vi.fn());
vi.mock('@common/ui/landing-page/header/header', () => ({Header: () => null}));
vi.mock('@common/ui/footer/footer', () => ({Footer: () => null}));
vi.mock('@common/captcha/captcha-container', () => ({
  CaptchaContainer: () => null,
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => <>{message}</>,
}));
vi.mock('../seo/static-page-title', () => ({StaticPageTitle: () => null}));
vi.mock('../captcha/use-captcha', () => ({
  useCaptcha: () => ({
    captchaToken: 'synthetic-token',
    captchaEnabled: true,
    resetCaptcha: vi.fn(),
    captchaRef: null,
  }),
}));
vi.mock('./use-submit-contact-form', () => ({
  useSubmitContactForm: () => ({mutate: submit, isPending: false}),
}));

afterEach(() => {
  cleanup();
  submit.mockClear();
});

test('contact has one heading, labeled fields and submits through the existing handler', async () => {
  const user = userEvent.setup();
  render(<Component />);
  const main = within(screen.getByRole('main'));
  expect(
    main.getByRole('heading', {level: 1, name: 'Contact us'}),
  ).toBeTruthy();
  await user.type(main.getByRole('textbox', {name: 'Name'}), 'QA Creator');
  await user.type(
    main.getByRole('textbox', {name: 'Email'}),
    'qa@example.test',
  );
  await user.type(
    main.getByRole('textbox', {name: 'Message'}),
    'Synthetic contact message',
  );
  await user.click(main.getByRole('button', {name: 'Send message'}));
  expect(submit).toHaveBeenCalledWith(
    {
      name: 'QA Creator',
      email: 'qa@example.test',
      message: 'Synthetic contact message',
      captcha_token: 'synthetic-token',
    },
    expect.anything(),
  );
});

test('while loading, the same public heading remains and no placeholder can submit', () => {
  const {rerender} = render(<ContactPageHydrationFallback />);
  const heading = screen.getByRole('heading', {level: 1, name: 'Contact us'});
  expect(screen.getByRole('status').textContent).toContain('Loading contact form');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('button', {name: 'Send message'})).toBeNull();
  const headingStyles = heading.className;
  rerender(<Component />);
  expect(screen.getByRole('heading', {level: 1, name: 'Contact us'}).className).toBe(headingStyles);
  expect(screen.getByRole('textbox', {name: 'Message'})).toBeTruthy();
});
