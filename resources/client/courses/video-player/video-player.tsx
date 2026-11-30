'use client';

import {
  MediaCaptionsButton,
  MediaController,
  MediaControlBar,
  MediaErrorDialog,
  MediaFullscreenButton,
  MediaLoadingIndicator,
  MediaPipButton,
  MediaPlaybackRateButton,
  MediaTimeRange,
  MediaTimeDisplay,
  MediaVolumeRange,
  MediaPlayButton,
  MediaSeekBackwardButton,
  MediaSeekForwardButton,
  MediaMuteButton,
} from 'media-chrome/react';
import {cn} from '@ui/utils/cn';
import type {ComponentProps, VideoHTMLAttributes} from 'react';
import './video-player.css';

export function VideoPlayer({
  className,
  ...props
}: ComponentProps<typeof MediaController>) {
  return (
    <MediaController
      className={cn('video-player-root', className)}
      {...props}
    />
  );
}

export function VideoPlayerContent({
  className,
  ...props
}: VideoHTMLAttributes<HTMLVideoElement>) {
  return (
    <video
      slot="media"
      className={cn(className)}
      playsInline
      {...props}
    />
  );
}

export function VideoPlayerControlBar(
  props: ComponentProps<typeof MediaControlBar>,
) {
  return <MediaControlBar {...props} />;
}

export function VideoPlayerPlayButton(
  props: ComponentProps<typeof MediaPlayButton>,
) {
  return <MediaPlayButton {...props} />;
}

export function VideoPlayerSeekBackwardButton(
  props: ComponentProps<typeof MediaSeekBackwardButton>,
) {
  return <MediaSeekBackwardButton seekOffset={10} {...props} />;
}

export function VideoPlayerSeekForwardButton(
  props: ComponentProps<typeof MediaSeekForwardButton>,
) {
  return <MediaSeekForwardButton seekOffset={10} {...props} />;
}

export function VideoPlayerTimeRange(
  props: ComponentProps<typeof MediaTimeRange>,
) {
  return <MediaTimeRange {...props} />;
}

export function VideoPlayerTimeDisplay(
  props: ComponentProps<typeof MediaTimeDisplay>,
) {
  return <MediaTimeDisplay {...props} />;
}

export function VideoPlayerMuteButton(
  props: ComponentProps<typeof MediaMuteButton>,
) {
  return <MediaMuteButton {...props} />;
}

export function VideoPlayerVolumeRange(
  props: ComponentProps<typeof MediaVolumeRange>,
) {
  return <MediaVolumeRange {...props} />;
}

export function VideoPlayerFullscreenButton(
  props: ComponentProps<typeof MediaFullscreenButton>,
) {
  return <MediaFullscreenButton {...props} />;
}

// Cycles through the `rates` list on click (media-chrome default
// behaviour); no settings menu is needed for this.
export function VideoPlayerPlaybackRateButton(
  props: ComponentProps<typeof MediaPlaybackRateButton>,
) {
  return <MediaPlaybackRateButton {...props} />;
}

export function VideoPlayerPipButton(
  props: ComponentProps<typeof MediaPipButton>,
) {
  return <MediaPipButton {...props} />;
}

// Shows / hides captions when the media carries caption or subtitle
// tracks. media-chrome marks the button `mediacaptionsunavailable`
// when there are none; video-player.css hides it in that case, so
// lessons without tracks do not show a dead button.
export function VideoPlayerCaptionsButton(
  props: ComponentProps<typeof MediaCaptionsButton>,
) {
  return <MediaCaptionsButton {...props} />;
}

// Shown while the media is loading / buffering. Render with
// slot="centered-chrome" and noautohide inside VideoPlayer.
export function VideoPlayerLoadingIndicator(
  props: ComponentProps<typeof MediaLoadingIndicator>,
) {
  return <MediaLoadingIndicator {...props} />;
}

// Opens automatically when the media element fires an `error` event
// and closes again on recovery. Render with slot="dialog" inside
// VideoPlayer. Default media-chrome titles / messages are used so no
// user-visible copy is hard-coded here.
export function VideoPlayerErrorDialog(
  props: ComponentProps<typeof MediaErrorDialog>,
) {
  return <MediaErrorDialog {...props} />;
}
