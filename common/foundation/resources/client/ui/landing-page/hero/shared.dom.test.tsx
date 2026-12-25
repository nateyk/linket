/** @vitest-environment jsdom */
import {Buttons} from './shared';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';

vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));
vi.mock('@shadcn/button/button', () => ({
  LinkButton: ({to, children, onClick}: React.ComponentProps<'a'> & {to: string}) =>
    <a href={to} onClick={onClick}>{children}</a>,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const journeyButton = {id: 'journey', order: 0, label: 'Explore', action: '#journey', type: 'route' as const, variant: 'default' as const, color: 'primary' as const};

test.each([false, true])('scrolls to an existing section with reduced motion %s', reduced => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({matches: reduced})));
  render(<>
    <Buttons buttons={[journeyButton]} />
    <div id="journey">Journey</div>
  </>);
  const scroll = vi.fn();
  Object.defineProperty(screen.getByText('Journey'), 'scrollIntoView', {value: scroll});
  fireEvent.click(screen.getByRole('link', {name: 'Explore'}));
  expect(scroll).toHaveBeenCalledWith({behavior: reduced ? 'auto' : 'smooth', block: 'start'});
});

test('leaves modified clicks and missing section links alone', () => {
  const {rerender} = render(<>
    <Buttons buttons={[journeyButton]} />
    <div id="journey">Journey</div>
  </>);
  const scroll = vi.fn();
  Object.defineProperty(screen.getByText('Journey'), 'scrollIntoView', {value: scroll});
  fireEvent.click(screen.getByRole('link', {name: 'Explore'}), {ctrlKey: true});
  expect(scroll).not.toHaveBeenCalled();
  rerender(<Buttons buttons={[journeyButton]} />);
  expect(fireEvent.click(screen.getByRole('link', {name: 'Explore'}))).toBe(true);
});
