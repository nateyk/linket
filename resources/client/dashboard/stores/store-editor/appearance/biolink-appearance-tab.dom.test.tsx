/**
 * @vitest-environment jsdom
 */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen} from '@testing-library/react';
import {expect, test, vi} from 'vitest';

import {BiolinkEditorStoreProvider} from '../biolink-editor-store';
import {Component as AppearanceTab} from './biolink-appearance-tab';

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({biolink: null}),
}));

vi.mock('@ui/themes/use-is-dark-mode', () => ({
  useIsDarkMode: () => false,
}));

const BIOLINK = {
  id: 5,
  name: 'Nathanael Yitbarek',
  back_half: 'nate',
  builder_mode: 'creator_profile',
  content: [],
  appearance: null,
  profile_config: {},
} as any;

function renderAppearanceTab() {
  const queryClient = new QueryClient({
    defaultOptions: {queries: {retry: false}},
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <BiolinkEditorStoreProvider data={BIOLINK}>
        <AppearanceTab />
      </BiolinkEditorStoreProvider>
    </QueryClientProvider>,
  );
}

const trigger = (name: string) => screen.getByRole('button', {name});

test('appearance sections use compact, theme-aware collapsible cards', () => {
  renderAppearanceTab();
  expect(screen.queryByText('Customize your public storefront, products, and services.')).toBeNull();
  expect(screen.getByText('Finish, corners, and shadow.')).toBeTruthy();
  const sections = document.querySelectorAll('[data-slot="collapsible"]');
  // Branding is disabled for this test fixture, leaving three editing sections.
  expect(sections).toHaveLength(3);
  for (const section of sections) {
    expect(section.classList.contains('rounded-card-sm')).toBe(true);
    expect(section.classList.contains('border-border')).toBe(true);
    expect(section.classList.contains('bg-card')).toBe(true);
    expect(section.classList.contains('data-open:shadow-bottom')).toBe(true);
    expect(section.classList.contains('data-open:shadow')).toBe(false);
  }
});

test('appearance sections start collapsed (single-open default is closed)', () => {
  renderAppearanceTab();
  expect(trigger('Background').getAttribute('aria-expanded')).toBe('false');
  expect(trigger('Style').getAttribute('aria-expanded')).toBe('false');
  expect(trigger('Text').getAttribute('aria-expanded')).toBe('false');
});

test('opening one appearance section closes the one already open', () => {
  renderAppearanceTab();
  fireEvent.click(trigger('Background'));
  expect(trigger('Background').getAttribute('aria-expanded')).toBe('true');

  fireEvent.click(trigger('Style'));
  expect(trigger('Background').getAttribute('aria-expanded')).toBe('false');
  expect(trigger('Style').getAttribute('aria-expanded')).toBe('true');
});

test('appearance collapsible controls can each open and close on repeated activation', () => {
  renderAppearanceTab();
  for (const name of ['Background', 'Style', 'Text']) {
    const button = trigger(name);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  }
});

test('appearance rows keep their accessible title and allow it to wrap', () => {
  renderAppearanceTab();
  const backgroundTrigger = trigger('Background');
  const titleId = backgroundTrigger.getAttribute('aria-labelledby');
  const title = titleId ? document.getElementById(titleId) : null;
  expect(title?.textContent).toBe('Background');
  expect(title?.className).not.toContain('truncate');
});


test('background choices fit a narrow editor and expose their active state', () => {
  renderAppearanceTab();
  fireEvent.click(trigger('Background'));

  const options = ['Solid', 'Gradient', 'Pattern', 'Image'].map(trigger);
  expect(options[0].parentElement?.className).toContain('grid-cols-4');
  for (const option of options) {
    expect(option.getAttribute('type')).toBe('button');
  }
  expect(trigger('Solid').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(trigger('Image'));
  expect(trigger('Image').getAttribute('aria-pressed')).toBe('true');
  expect(trigger('Solid').getAttribute('aria-pressed')).toBe('false');

  // Effect options keep unique label IDs and expose aria-pressed.
  const mono = trigger('Mono');
  expect(mono.getAttribute('aria-pressed')).toBe('false');
  expect(mono.getAttribute('aria-labelledby')).not.toBe(mono.getAttribute('id'));
});

test('global finish options expose aria-pressed and semantic selection chrome', () => {
  renderAppearanceTab();
  fireEvent.click(trigger('Style'));

  const solid = trigger('Solid');
  const glass = trigger('Glass');
  const outline = trigger('Outline');
  expect(solid.getAttribute('aria-pressed')).toBe('true');
  expect(glass.getAttribute('aria-pressed')).toBe('false');
  expect(solid.className).toContain('focus-visible:outline-ring');
  fireEvent.click(glass);
  expect(glass.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(outline);
  expect(outline.getAttribute('aria-pressed')).toBe('true');
  expect(glass.getAttribute('aria-pressed')).toBe('false');
});

test('style captions activate the associated finish and roundness controls', () => {
  renderAppearanceTab();
  fireEvent.click(trigger('Style'));
  fireEvent.click(screen.getByText('Outline'));
  expect(trigger('Outline').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText('Square'));
  expect(trigger('Square').getAttribute('aria-pressed')).toBe('true');
  expect(trigger('Outline').getAttribute('aria-pressed')).toBe('true');
});
