import {
  VideoPlayer,
  VideoPlayerContent,
  VideoPlayerControlBar,
  VideoPlayerMuteButton,
  VideoPlayerPlayButton,
  VideoPlayerSeekBackwardButton,
  VideoPlayerSeekForwardButton,
  VideoPlayerTimeDisplay,
  VideoPlayerTimeRange,
  VideoPlayerVolumeRange,
} from '@app/courses/video-player/video-player';
import {buildPrivacyEmbedUrl} from '@app/courses/video-player/privacy-embed-url';
import {Button} from '@shadcn/button/button';
import {Empty} from '@shadcn/empty/empty';
import {Trans} from '@ui/i18n/trans';
import {ChevronRightIcon, VideoOffIcon} from 'lucide-react';
import {Link} from 'react-router';

export function LessonVideo({
  title,
  videoUrl,
  fileUrl,
  nextLessonHref,
  nextLessonTitle,
  onShowOverview,
}: {
  title: string;
  videoUrl?: string | null;
  fileUrl?: string | null;
  nextLessonHref?: string | null;
  nextLessonTitle?: string | null;
  onShowOverview?: () => void;
}) {
  if (fileUrl) {
    return (
      <VideoPlayer>
        <VideoPlayerContent src={fileUrl} preload="metadata" />
        <VideoPlayerControlBar>
          <VideoPlayerPlayButton />
          <VideoPlayerSeekBackwardButton />
          <VideoPlayerSeekForwardButton />
          <VideoPlayerTimeRange />
          <VideoPlayerTimeDisplay showDuration={true} />
          <VideoPlayerMuteButton />
          <VideoPlayerVolumeRange />
        </VideoPlayerControlBar>
      </VideoPlayer>
    );
  }

  if (videoUrl) {
    // Host iframe chrome (Share / host watch UI) is outside Linket control.
    const src = buildPrivacyEmbedUrl(videoUrl);
    return (
      <div className="aspect-video overflow-hidden rounded-card border border-border bg-muted">
        <iframe
          src={src}
          className="size-full"
          allowFullScreen
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  return (
    <Empty.Root className="aspect-video border border-border bg-card p-6">
      <Empty.Header>
        <Empty.Media variant="icon">
          <VideoOffIcon aria-hidden="true" />
        </Empty.Media>
        <Empty.Title>
          <Trans message="No video for this lesson yet" />
        </Empty.Title>
        <Empty.Description>
          <Trans message="This lesson has no video attached. Read the overview below, or continue to the next lesson." />
        </Empty.Description>
      </Empty.Header>
      <Empty.Content>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {nextLessonHref ? (
            <Button render={<Link to={nextLessonHref} />}>
              <Trans message="Continue to next lesson" />
              <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
            </Button>
          ) : null}
          {onShowOverview ? (
            <Button variant="outline" onClick={onShowOverview}>
              <Trans message="Read lesson overview" />
            </Button>
          ) : null}
        </div>
        {nextLessonTitle ? (
          <p className="text-xs text-muted-foreground">
            <Trans
              message="Up next: :title"
              values={{title: nextLessonTitle}}
            />
          </p>
        ) : null}
      </Empty.Content>
    </Empty.Root>
  );
}
