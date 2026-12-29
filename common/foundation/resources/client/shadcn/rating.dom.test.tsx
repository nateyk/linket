/** @vitest-environment jsdom */

import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {expect, test, vi} from 'vitest';
import {Rating} from './rating';

test('preserves the fractional read-only rating display', () => {
  render(<Rating rating={4.2} />);
  const display = screen.getByRole('img', {name: '4.2 / 5'});
  expect(display.getAttribute('data-slot')).toBe('rating');
  expect(display.children).toHaveLength(5);
  expect(
    parseFloat(display.children[4].querySelector('span')?.style.width ?? '0'),
  ).toBeCloseTo(20);
  expect(
    display.children[4]
      .querySelector(':scope > span > svg')
      ?.classList.contains(
        'text-[var(--biolink-warning,var(--color-warning))]',
      ),
  ).toBe(true);
  expect(screen.queryByRole('radiogroup')).toBeNull();
});

test('editable rating supports keyboard selection and accurate accessible labels', async () => {
  const user = userEvent.setup();
  function Example() {
    const [rating, setRating] = useState(2);
    return (
      <Rating
        editable
        rating={rating}
        onRatingChange={setRating}
        aria-label="Your rating"
      />
    );
  }

  render(<Example />);
  const group = screen.getByRole('radiogroup', {name: 'Your rating'});
  const radios = within(group).getAllByRole('radio');
  expect(radios).toHaveLength(5);
  expect(radios[1].getAttribute('aria-checked')).toBe('true');
  expect(within(group).getByRole('radio', {name: '1 star'})).toBe(radios[0]);
  expect(within(group).getByRole('radio', {name: '5 stars'})).toBe(radios[4]);
  await user.tab();
  expect(document.activeElement).toBe(radios[1]);
  await user.keyboard('{ArrowRight}');
  expect(radios[2].getAttribute('aria-checked')).toBe('true');
  expect(
    radios[2].querySelector('svg')?.classList.contains('fill-current'),
  ).toBe(true);
  expect(
    radios[3].querySelector('svg')?.classList.contains('fill-current'),
  ).toBe(false);
});

test('disabled editable rating cannot change the selection', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <Rating
      editable
      rating={2}
      disabled
      onRatingChange={onChange}
      aria-label="Your rating"
    />,
  );
  await user.click(screen.getByRole('radio', {name: '5 stars'}));
  expect(onChange).not.toHaveBeenCalled();
  expect(
    screen.getByRole('radio', {name: '2 stars'}).getAttribute('aria-checked'),
  ).toBe('true');
});
