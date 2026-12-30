/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {useState} from 'react';
import {afterEach, describe, expect, test, vi} from 'vitest';
import {ServiceBuyerQuestionsField} from './service-buyer-questions-field';
import {ServiceContactChannelsField} from './service-contact-channels-field';
import {ServiceFaqsField} from './service-faqs-field';
import {useRepeaterFocus} from './use-repeater-focus';
import type {
  ServiceFormContactChannel,
  ServiceFormFaq,
} from '../service-form-state';

afterEach(() => {
  cleanup();
  document
    .querySelectorAll('[data-focus-test]')
    .forEach(element => element.remove());
  vi.unstubAllGlobals();
});

function frameClock() {
  let nextId = 0;
  const frames = new Map<number, FrameRequestCallback>();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = ++nextId;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  return {
    frames,
    tick() {
      const current = [...frames.values()];
      frames.clear();
      current.forEach(callback => callback(performance.now()));
    },
  };
}

function addFocusControl(id: string) {
  const input = document.createElement('input');
  input.id = id;
  input.dataset.focusTest = '';
  document.body.append(input);
  return input;
}

function startFocusRequest(id: string) {
  const hook = renderHook(({length}) => useRepeaterFocus(length), {
    initialProps: {length: 0},
  });
  hook.result.current.focusNext(id);
  hook.rerender({length: 1});
  return hook;
}

describe('repeater focus when Base UI registers fields asynchronously', () => {
  test('re-queries the new input after it becomes available', () => {
    const clock = frameClock();
    startFocusRequest('late-field');
    expect(clock.frames.size).toBe(1);
    clock.tick();
    const input = addFocusControl('late-field');
    clock.tick();
    expect(document.activeElement).toBe(input);
    expect(clock.frames.size).toBe(0);
  });

  test('does not steal focus if the creator has moved to another control', () => {
    const clock = frameClock();
    const initial = addFocusControl('initial-control');
    initial.focus();
    startFocusRequest('late-field');
    const other = addFocusControl('other-control');
    const target = addFocusControl('late-field');
    other.focus();
    clock.tick();
    expect(document.activeElement).toBe(other);
    expect(document.activeElement).not.toBe(target);
    expect(clock.frames.size).toBe(0);
  });

  test('bounds attempts and cancels queued work when the editor unmounts', () => {
    const clock = frameClock();
    const first = startFocusRequest('missing-field');
    for (let i = 0; i < 4; i++) clock.tick();
    expect(clock.frames.size).toBe(0);
    first.unmount();
    const second = startFocusRequest('unmounted-field');
    expect(clock.frames.size).toBe(1);
    second.unmount();
    expect(clock.frames.size).toBe(0);
  });
});

function FaqRepeater() {
  const [faqs, setFaqs] = useState<ServiceFormFaq[]>([
    {question: 'Delivery?', answer: 'Five days'},
    {question: 'Revisions?', answer: 'Two'},
  ]);
  return <ServiceFaqsField faqs={faqs} errors={{}} onChange={setFaqs} />;
}

function BuyerRepeater() {
  const [questions, setQuestions] = useState(['When?']);
  return (
    <ServiceBuyerQuestionsField
      questions={questions}
      errors={{}}
      onChange={setQuestions}
    />
  );
}

function ContactRepeater() {
  const [channels, setChannels] = useState<ServiceFormContactChannel[]>([
    {type: 'whatsapp', value: '+251911234567', label: 'Chat'},
    {type: 'email', value: 'hello@example.test', label: 'Email us'},
  ]);
  return (
    <ServiceContactChannelsField
      channels={channels}
      errors={{}}
      onChange={setChannels}
    />
  );
}

describe('removing optional creator settings', () => {
  test('FAQ deletion focuses the surviving question, then the add control', async () => {
    render(<FaqRepeater />);
    fireEvent.click(screen.getByRole('button', {name: 'Remove FAQ 1'}));
    const remaining = screen.getByRole('textbox', {name: 'Question'});
    expect(remaining).toHaveProperty('value', 'Revisions?');
    await waitFor(() => expect(document.activeElement).toBe(remaining));
    fireEvent.click(screen.getByRole('button', {name: 'Remove FAQ 1'}));
    expect(screen.queryByRole('textbox', {name: 'Question'})).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', {name: 'Add FAQ'}),
      ),
    );
  });

  test('removing the final buyer question returns focus to add question', async () => {
    render(<BuyerRepeater />);
    fireEvent.click(screen.getByRole('button', {name: 'Remove question 1'}));
    expect(screen.queryByRole('textbox', {name: 'Question 1'})).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', {name: 'Add question'}),
      ),
    );
  });

  test('removing one contact button focuses the next channel without losing its value', async () => {
    render(<ContactRepeater />);
    fireEvent.click(
      screen.getByRole('button', {name: 'Remove contact button 1'}),
    );
    const remaining = screen.getByRole('group', {name: 'Contact button 1'});
    expect(
      within(remaining).getByRole('textbox', {name: 'Email address'}),
    ).toHaveProperty('value', 'hello@example.test');
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(remaining).getByRole('combobox', {name: 'Type'}),
      ),
    );
  });
  test('contact validation errors are linked without repeating the generic link warning', () => {
    render(
      <ServiceContactChannelsField
        channels={[{type: 'email', value: 'not-an-email', label: ''}]}
        errors={{
          'contact_channels.0.type': 'Choose a valid contact type.',
          'contact_channels.0.value': 'Enter a valid email address.',
        }}
        onChange={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('combobox', {name: 'Type'}).getAttribute('aria-invalid'),
    ).toBe('true');
    expect(
      screen
        .getByRole('textbox', {name: 'Email address'})
        .getAttribute('aria-invalid'),
    ).toBe('true');
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(
      screen.queryByText('This value will not produce a valid link yet.'),
    ).toBeNull();
  });
});
