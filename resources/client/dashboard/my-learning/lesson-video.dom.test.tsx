/** @vitest-environment jsdom */
import {fireEvent, render, screen} from '@testing-library/react';
import type {ReactNode} from 'react';
import {expect, test, vi} from 'vitest';
import {LessonVideo} from './lesson-video';

vi.mock('media-chrome/react', async importOriginal => ({
  ...(await importOriginal<typeof import('media-chrome/react')>()),
  MediaController: ({children}: {children?: ReactNode}) => (
    <section>{children}</section>
  ),
}));

test('waits for video metadata before showing controls and resets for another upload', () => {
  const {container, rerender} = render(
    <LessonVideo title="First lesson" fileUrl="/first.mp4" />,
  );
  expect(screen.getByText('Loading video')).toBeTruthy();
  expect(container.querySelector('media-control-bar')).toBeNull();

  const video = container.querySelector('video')!;
  fireEvent.error(video);
  expect(container.querySelector('media-error-dialog')).toBeNull();

  fireEvent.loadedMetadata(video);
  expect(screen.queryByText('Loading video')).toBeNull();
  expect(container.querySelector('media-control-bar')).toBeTruthy();

  rerender(<LessonVideo title="Second lesson" fileUrl="/second.mp4" />);
  expect(screen.getByText('Loading video')).toBeTruthy();
  expect(container.querySelector('media-control-bar')).toBeNull();
});

test('only displays a playback error after the browser reports a media error', () => {
  const {container} = render(
    <LessonVideo title="Lesson" fileUrl="/broken.mp4" />,
  );
  const video = container.querySelector('video')!;
  Object.defineProperty(video, 'error', {value: {code: 2}});
  fireEvent.error(video);

  expect(screen.queryByText('Loading video')).toBeNull();
  expect(container.querySelector('media-error-dialog')).toBeTruthy();
});
