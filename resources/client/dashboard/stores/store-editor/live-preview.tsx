import {useBiolinkEditorStore} from '@app/dashboard/stores/store-editor/biolink-editor-store';
import {PhonePreview} from '@app/dashboard/stores/store-editor/phone-preview';
import {
  PHONE_FRAME_ASPECT_RATIO,
  PHONE_GEOMETRY,
} from '@app/dashboard/stores/store-editor/phone-preview.constants';
import {
  PREVIEW_TAB_MESSAGE,
  StorePreviewEditorTab,
  StorePreviewSection,
} from '@app/dashboard/stores/store-editor/store-preview-protocol';
import {Button} from '@shadcn/button/button';
import {Drawer} from '@shadcn/drawer/drawer';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {useMediaQuery} from '@ui/utils/hooks/use-media-query';
import {SmartphoneIcon, XIcon} from 'lucide-react';
import {
  Activity,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {useLocation} from 'react-router';

const PREVIEW_MESSAGE = 'linket:store-preview';
const PREVIEW_READY_MESSAGE = 'linket:store-preview-ready';

/**
 * Edits arrive one keystroke at a time; the frame only needs the latest
 * snapshot. Waiting a short beat keeps a paste or slider drag responsive
 * without queueing a message per character.
 */
const SYNC_DEBOUNCE_MS = 80;

/**
 * The phone frame and its postMessage protocol. The desktop panel and the
 * mobile drawer each render their own instance; every instance streams the
 * same store snapshot into its own frame, so two frames never disagree.
 */
function PreviewDevice() {
  const {trans} = useTrans();
  const biolink = useBiolinkEditorStore(s => s.biolink);
  const appearance = useBiolinkEditorStore(s => s.appearance);
  const content = useBiolinkEditorStore(s => s.content);
  const profileConfig = useBiolinkEditorStore(s => s.profileConfig);
  const openSection = useBiolinkEditorStore(s => s.openSection);

  const {pathname} = useLocation();
  const hidePreview = isNonPreviewPath(pathname);

  // Which editor tab is mounted: the base path is Content, then /about and
  // /appearance. Insights has no preview mapping and posts nothing, so the
  // frame keeps whatever section it showed (A-06).
  const editorTab: StorePreviewEditorTab | null = useMemo(() => {
    if (hidePreview) return null;
    const last = pathname.split('/').pop() ?? '';
    if (last === 'about') return 'about';
    if (last === 'appearance') return 'appearance';
    return 'content';
  }, [pathname, hidePreview]);

  // Content = the preview's Profile section (unless the Products accordion
  // is open), About = About, Appearance = Profile.
  const previewSection: StorePreviewSection | null = useMemo(() => {
    if (editorTab === null) return null;
    if (editorTab === 'about') return 'about';
    if (editorTab === 'appearance') return 'profile';
    return openSection === 'products' ? 'products' : 'profile';
  }, [editorTab, openSection]);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [frameReady, setFrameReady] = useState(false);

  const previewPayload = useMemo(
    () => ({biolink, appearance, content, profileConfig}),
    [biolink, appearance, content, profileConfig],
  );
  const latestPayloadRef = useRef(previewPayload);
  latestPayloadRef.current = previewPayload;
  const lastPostedPayloadRef = useRef<typeof previewPayload | null>(null);

  // The frame is the real public route; drafts stream in over postMessage so
  // edits appear without reloading or flickering.
  const postPayload = useCallback((force = false) => {
    const payload = latestPayloadRef.current;
    if (!force && lastPostedPayloadRef.current === payload) return;
    lastPostedPayloadRef.current = payload;
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: PREVIEW_MESSAGE,
        payload,
      },
      window.location.origin,
    );
  }, []);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => postPayload(), SYNC_DEBOUNCE_MS);
    return () => clearTimeout(debounceRef.current);
  }, [previewPayload, postPayload]);

  // Posted whenever the tab mapping changes — never on data syncs, so a
  // section tapped manually inside the preview survives edits (A-06).
  const tabMessage = useMemo(
    () =>
      editorTab && previewSection
        ? {
            type: PREVIEW_TAB_MESSAGE,
            activeTab: editorTab,
            section: previewSection,
          }
        : null,
    [editorTab, previewSection],
  );
  const latestTabMessageRef = useRef(tabMessage);
  latestTabMessageRef.current = tabMessage;

  useEffect(() => {
    if (!tabMessage) return;
    iframeRef.current?.contentWindow?.postMessage(
      tabMessage,
      window.location.origin,
    );
  }, [tabMessage]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if ((event.data as {type?: string})?.type === PREVIEW_READY_MESSAGE) {
        setFrameReady(true);
        // The frame just (re)loaded and has no draft yet: this one goes
        // straight through, or the preview would sit empty for the debounce.
        postPayload(true);
        // Initial load must also land on the section of the current tab.
        if (latestTabMessageRef.current) {
          iframeRef.current?.contentWindow?.postMessage(
            latestTabMessageRef.current,
            window.location.origin,
          );
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [postPayload]);

  const backHalf = biolink.back_half;

  useEffect(() => {
    setFrameReady(false);
    lastPostedPayloadRef.current = null;
  }, [backHalf]);

  return (
    // Fit the whole device inside whatever space is on offer.
    // `container-type: size` on this wrapper makes its height available
    // as `100cqh`, so the frame's width becomes whichever is smaller:
    // the container's width, or the width that fits the height on offer.
    // `aspect-ratio` then gives the height. Nothing scrolls and the
    // device is never cropped — the same rules in the panel and the sheet.
    <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
      <PhonePreview
        style={{
          width: `min(100cqw, calc(100cqh * ${PHONE_FRAME_ASPECT_RATIO}))`,
        }}
      >
        {backHalf ? (
          <>
            {!frameReady && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-3 bg-background p-4 pt-16"
              >
                <Skeleton className="h-24 w-full rounded-card-sm" />
                <div className="flex items-center gap-3">
                  <Skeleton className="size-16 shrink-0 rounded-full" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-4 w-3/4 rounded-button" />
                    <Skeleton className="h-3 w-1/2 rounded-button" />
                  </div>
                </div>
                <Skeleton className="h-10 w-full rounded-button" />
                <Skeleton className="h-16 w-full rounded-card-sm" />
              </div>
            )}
            <iframe
              ref={iframeRef}
              key={backHalf}
              src={`/${backHalf}?preview=1`}
              title={trans({
                message: 'Live preview of the store page on an iPhone 14 Pro',
              })}
              width={PHONE_GEOMETRY.viewport.width}
              height={PHONE_GEOMETRY.viewport.height}
              loading="eager"
              scrolling="auto"
              onLoad={() => setFrameReady(true)}
              className="block h-full w-full border-0 bg-background"
            />
          </>
        ) : null}
      </PhonePreview>
    </div>
  );
}

// Match Tailwind's lg breakpoint. CSS display:none does not stop an eager
// iframe from downloading the public storefront on a mobile editor.
const DESKTOP_PREVIEW_QUERY = '(min-width: 1024px)';

export function LivePreview() {
  const isDesktop = useMediaQuery(DESKTOP_PREVIEW_QUERY);
  return isDesktop ? <DesktopLivePreview /> : null;
}

function DesktopLivePreview() {
  const {pathname} = useLocation();
  const hidden = isNonPreviewPath(pathname);
  const [visited, setVisited] = useState(!hidden);

  useEffect(() => {
    if (!hidden) setVisited(true);
  }, [hidden]);

  // Direct Insights/SEO visits don't need the storefront document. Keep an
  // already visible desktop preview across tab switches to retain scroll.
  if (hidden && !visited) return null;

  return (
    <Activity>
      <div
        className={cn(
          'flex h-full w-full min-w-0 shrink-0 flex-col overflow-hidden border-t bg-muted/35 px-2 py-3 lg:h-full lg:w-[min(36vw,28rem)] lg:min-w-88 lg:border-t-0 lg:border-l lg:border-border/60 lg:px-3 lg:py-4',
          'max-lg:hidden',
          hidden && 'hidden',
        )}
      >
        <h2 className="sr-only">
          <Trans message="Live preview" />
        </h2>
        <PreviewDevice />
      </div>
    </Activity>
  );
}

function isNonPreviewPath(pathname: string) {
  return /\/(insights|seo)\/?$/.test(pathname);
}

export function MobileLivePreview() {
  const {pathname} = useLocation();
  const isDesktop = useMediaQuery(DESKTOP_PREVIEW_QUERY);
  return isDesktop || isNonPreviewPath(pathname) ? null : <MobilePreviewDrawer />;
}

function MobilePreviewDrawer() {
  const {trans} = useTrans();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Preserve the iframe's scroll position across drawer openings.
  const [drawerVisited, setDrawerVisited] = useState(false);

  return (
    <Drawer.Root
      modal
      position="bottom"
      open={drawerOpen}
      onOpenChange={open => {
        setDrawerOpen(open);
        if (open) setDrawerVisited(true);
      }}
    >
      <Drawer.Trigger
        render={
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-11 lg:hidden"
            aria-label={trans({message: 'Preview'})}
          />
        }
      >
        <SmartphoneIcon aria-hidden="true" />
      </Drawer.Trigger>

      <Drawer.Portal keepMounted={drawerVisited}>
        <Drawer.Backdrop />
        <Drawer.Content
          popupClassName="mt-0 flex h-[min(78dvh,44rem)] min-h-0 max-h-[calc(100dvh-env(safe-area-inset-top,0px))] flex-col p-0 [&>div:first-child]:mt-2 [&>div:first-child]:mb-0 [&>div:first-child]:h-1 [&>div:first-child]:w-9"
          className="h-auto min-h-0 flex-1 gap-0 overflow-hidden"
        >
          <Drawer.Header className="flex shrink-0 flex-row items-center justify-between gap-2 border-b px-4 text-start">
            <Drawer.Title>
              <Trans message="Live preview" />
            </Drawer.Title>
            <Drawer.Close
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-11"
                  aria-label={trans({message: 'Close preview'})}
                />
              }
            >
              <XIcon aria-hidden="true" />
            </Drawer.Close>
          </Drawer.Header>
          <div className="flex min-h-0 flex-1 flex-col px-3 pt-2 pb-[calc(.5rem+env(safe-area-inset-bottom,0px))]">
            <PreviewDevice />
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
