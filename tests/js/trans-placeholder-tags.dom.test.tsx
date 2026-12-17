/** @vitest-environment jsdom */

import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {Trans} from '@common/ui/library/i18n/trans';

vi.mock('@common/ui/library/i18n/selected-locale', () => ({
  useSelectedLocale: () => ({lines: {}, localeCode: 'en'}),
}));
vi.mock('@common/ui/library/i18n/handle-plural-message', () => ({
  handlePluralMessage: (
    _localeCode: string,
    {message}: {message: string},
  ) => message,
}));

afterEach(cleanup);

describe('Trans component placeholders', () => {
  it('renders multi-character tag names as links', () => {
    render(
      <Trans
        message="I agree to the <terms>Terms of Service</terms> and acknowledge the <privacy>Privacy Policy</privacy>."
        values={{
          terms: parts => <a href="/pages/terms-of-service">{parts}</a>,
          privacy: parts => <a href="/pages/privacy-policy">{parts}</a>,
        }}
      />,
    );

    expect(
      screen.getByRole('link', {name: 'Terms of Service'}).getAttribute('href'),
    ).toBe('/pages/terms-of-service');
    expect(
      screen.getByRole('link', {name: 'Privacy Policy'}).getAttribute('href'),
    ).toBe('/pages/privacy-policy');
  });
});
