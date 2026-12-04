/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, expect, test, vi} from 'vitest';
import {LandingPageFaq} from './landing-page-faq';

vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => message,
}));

afterEach(cleanup);

test('keeps questions accessible and uses a compact readable FAQ layout', async () => {
  const user = userEvent.setup();
  render(
    <LandingPageFaq config={{
      name: 'faq',
      title: 'Questions before you get started',
      description: 'Learn how to start.',
      variant: 'bordered',
      questions: [{question: 'Can I start for free?', answer: 'Check the current Free plan.'}],
    }} />,
  );
  expect(screen.getByRole('heading', {level: 2, name: 'Questions before you get started'})).toBeTruthy();
  const trigger = screen.getByRole('button', {name: 'Can I start for free?'});
  expect(trigger.className).toContain('min-h-14');
  await user.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByText('Check the current Free plan.')).toBeTruthy();
});
