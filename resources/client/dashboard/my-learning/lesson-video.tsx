import {
  VideoPlayer,
  VideoPlayerCaptionsButton,
  VideoPlayerContent,
  VideoPlayerControlBar,
  VideoPlayerErrorDialog,
  VideoPlayerFullscreenButton,
  VideoPlayerLoadingIndicator,
  VideoPlayerMuteButton,
  VideoPlayerPipButton,
  VideoPlayerPlaybackRateButton,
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
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {VideoOffIcon} from 'lucide-react';
import {useState} from 'react';

export function LessonVideo({
  title,
  videoUrl,
  fileUrl,
  posterUrl,
  onShowOverview,
}: {
  title: string;
  videoUrl?: string | null;
  fileUrl?: string | null;
  // Course cover from the same fetchPortalCourseLearn response that
  // the lesson page already loads (course.product.cover.url, as used
  // on the course overview page). There is no lesson-level poster
  // field in LessonData, so the course cover is the poster — when
  // the course has no cover this is null and no poster is shown.
  posterUrl?: string | null;
  onShowOverview?: () => void;
}) {
  if (fileUrl) {
    return (
      <UploadedLessonVideo
        key={fileUrl}
        fileUrl={fileUrl}
        posterUrl={posterUrl}
      />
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
          {onShowOverview ? (
            <Button variant="outline" onClick={onShowOverview}>
              <Trans message="Read lesson overview" />
            </Button>
          ) : null}
        </div>
      </Empty.Content>
    </Empty.Root>
  );
}

function UploadedLessonVideo({
  fileUrl,
  posterUrl,
}: {
  fileUrl: string;
  posterUrl?: string | null;
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  return (
    <VideoPlayer>
      <VideoPlayerContent
        src={fileUrl}
        poster={posterUrl ?? undefined}
        preload="metadata"
        onLoadedMetadata={() => setState('ready')}
        onError={event => {
          if (event.currentTarget.error) setState('error');
        }}
      />
      {state === 'loading' ? (
        <div
          slot="centered-chrome"
          role="status"
          className="flex items-center gap-2 rounded-button bg-background px-3 py-2 text-sm text-foreground"
        >
          <Spinner />
          <Trans message="Loading video" />
        </div>
      ) : null}
      {state === 'error' ? <VideoPlayerErrorDialog slot="dialog" /> : null}
      {state === 'ready' ? (
        <VideoPlayerLoadingIndicator slot="centered-chrome" noAutohide />
      ) : null}
      {state === 'ready' ? (
        <VideoPlayerControlBar>
          <VideoPlayerPlayButton />
          <VideoPlayerSeekBackwardButton />
          <VideoPlayerSeekForwardButton />
          <VideoPlayerTimeRange />
          <VideoPlayerTimeDisplay showDuration={true} />
          <VideoPlayerMuteButton />
          <VideoPlayerVolumeRange />
          <VideoPlayerCaptionsButton />
          <VideoPlayerPlaybackRateButton rates={[0.5, 0.75, 1, 1.25, 1.5, 2]} />
          <VideoPlayerPipButton />
          <VideoPlayerFullscreenButton />
        </VideoPlayerControlBar>
      ) : null}
    </VideoPlayer>
  );
}
