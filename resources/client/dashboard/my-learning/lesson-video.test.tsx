import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';
import {buildPrivacyEmbedUrl} from '@app/courses/video-player/privacy-embed-url';

describe('buildPrivacyEmbedUrl', () => {
  test('rewrites youtube embed to nocookie with privacy params', () => {
    const url = buildPrivacyEmbedUrl(
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    );
    expect(url).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(url).toContain('modestbranding=1');
    expect(url).toContain('rel=0');
  });
});

describe('LessonVideo module', () => {
  const source = fs.readFileSync(
    path.resolve('resources/client/dashboard/my-learning/lesson-video.tsx'),
    'utf8',
  );
  const playerSource = fs.readFileSync(
    path.resolve('resources/client/courses/video-player/video-player.tsx'),
    'utf8',
  );

  test('uses media-chrome VideoPlayer for files and privacy iframe for hosts', () => {
    expect(source).toContain('VideoPlayerContent');
    expect(source).toContain('buildPrivacyEmbedUrl');
    expect(source).toContain('outside Linket control');
    expect(source).not.toContain('Watch on YouTube');
    expect(source).not.toContain('youtu.be/');
  });

  test('shows a shadcn Empty state with only the overview action when there is no video', () => {
    // Fix #2 (D1): the sticky action bar is the one next action — the
    // Empty no longer has a "Continue to next lesson" button or an
    // "Up next" caption. It keeps "Read lesson overview".
    expect(source).toContain('Empty.Root');
    expect(source).toContain('Empty.Media');
    expect(source).toContain('No video for this lesson yet');
    expect(source).toContain('Read lesson overview');
    expect(source).not.toContain('nextLessonHref');
    expect(source).not.toContain('Continue to next lesson');
    expect(source).not.toContain('Up next: :title');
    expect(source).not.toContain('No video available for this lesson.');
  });

  test('adds thin media-chrome wrappers for the new player controls', () => {
    for (const name of [
      'VideoPlayerFullscreenButton',
      'VideoPlayerPlaybackRateButton',
      'VideoPlayerPipButton',
      'VideoPlayerCaptionsButton',
      'VideoPlayerLoadingIndicator',
      'VideoPlayerErrorDialog',
    ]) {
      expect(playerSource).toContain(name);
    }
    for (const name of [
      'MediaFullscreenButton',
      'MediaPlaybackRateButton',
      'MediaPipButton',
      'MediaCaptionsButton',
      'MediaLoadingIndicator',
      'MediaErrorDialog',
    ]) {
      expect(playerSource).toContain(name);
    }
    // Existing wrappers are untouched.
    expect(playerSource).toContain('VideoPlayerPlayButton');
    expect(playerSource).toContain('VideoPlayerTimeRange');
    expect(playerSource).toContain('VideoPlayerVolumeRange');
  });

  test('wires the new controls, loading/error slots and poster into the control bar', () => {
    expect(source).toContain('VideoPlayerFullscreenButton');
    expect(source).toContain('VideoPlayerPlaybackRateButton');
    expect(source).toContain('VideoPlayerPipButton');
    expect(source).toContain('VideoPlayerCaptionsButton');
    expect(source).toContain('VideoPlayerLoadingIndicator');
    expect(source).toContain('VideoPlayerErrorDialog');
    expect(source).toContain('rates={[0.5, 0.75, 1, 1.25, 1.5, 2]}');
    expect(source).toContain('slot="centered-chrome"');
    expect(source).toContain('slot="dialog"');
    // Trailing-edge controls come after the volume range.
    // (Search inside the control-bar JSX, not the import block — the
    // imports are alphabetical, so Fullscreen sorts before VolumeRange.)
    const controlBar = source.slice(source.indexOf('<VideoPlayerControlBar>'));
    expect(
      controlBar.indexOf('VideoPlayerVolumeRange'),
    ).toBeLessThan(controlBar.indexOf('VideoPlayerFullscreenButton'));
    // Course cover is the poster; there is no lesson-level poster field.
    expect(source).toContain('posterUrl');
    expect(source).toContain('poster={posterUrl ?? undefined}');
  });

  test('does not paste the generic custom player in', () => {
    for (const forbidden of [
      '@/lib/utils',
      'bg-black',
      'bg-white/',
      'DemoOne',
      'BigBuckBunny',
      'type="range"',
      '<input',
      'forwardRef',
    ]) {
      expect(source).not.toContain(forbidden);
      expect(playerSource).not.toContain(forbidden);
    }
  });
});
