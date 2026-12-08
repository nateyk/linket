import {
  biolinkLineTabClassName,
  biolinkLineTabsIndicatorClassName,
  biolinkLineTabsListClassName,
  biolinkSectionTitle,
  biolinkSurfaceCard,
  biolinkSurfaceContent,
} from '@app/digital-products/public/product-page/surface';
import {PasswordPage} from '@app/short-links/password-page';
import {
  biolinkActionBarSurfaceClassName,
  biolinkBackLinkClassName,
  resolveBiolinkButtonAppearance,
  resolveBiolinkContainerRadius,
  resolveBiolinkPublicAppearanceStyle,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Background} from '@app/short-links/renderers/biolink-renderer/biolink-background';
import {Accordion} from '@shadcn/accordion/accordion';
import {Avatar} from '@shadcn/avatar/avatar';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Tabs} from '@shadcn/tabs/tabs';
import {loadFonts} from '@ui/fonts/font-picker/load-fonts';
import {formatMoney} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {MotionConfig} from 'framer-motion';
import {
  ArrowLeftIcon,
  ExternalLinkIcon,
  LinkIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  SendIcon,
  VideoIcon,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {contactChannelHref} from './service-contact-links';
import {ServiceGallery} from './service-gallery';
import {ServiceInquiryDialog} from './service-inquiry-dialog';
import {ServicePackagePanel} from './service-package-panel';
import type {PublicServicePageData} from './service-types';

const secondaryLinkClassName =
  'inline-flex min-h-11 min-w-0 items-center gap-2 rounded-button text-sm leading-snug font-medium text-[var(--biolink-text)] no-underline underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--biolink-focus)]';

export function PublicServicePage({data}: {data: PublicServicePageData}) {
  const {store, appearance, service, inquiry_endpoint, back_url} = data;
  const {trans} = useTrans();
  const profile = store.profile_config ?? {};
  const displayName = profile.display_name || store.name;
  const avatarUrl = profile.avatar_url || store.user?.image;
  const shortDescription = service.short_description?.trim();
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [packageId, setPackageId] = useState<number>();
  const [selectedOfferPackageId, setSelectedOfferPackageId] =
    useState<number>();
  const activeOffer =
    service.packages.find(
      packageItem => packageItem.id === selectedOfferPackageId,
    ) ?? service.packages[0];
  const selectedPackage = service.packages.find(
    packageItem => packageItem.id === packageId,
  );
  // Contact methods are secondary to the package-specific inquiry. Never
  // repeat the same destination as separate focusable actions.
  const seenContactHrefs = new Set<string>();
  const contactChannels = service.contact_channels
    .map(channel => ({channel, href: contactChannelHref(channel)}))
    .filter(
      (
        item,
      ): item is {
        channel: (typeof service.contact_channels)[number];
        href: string;
      } => !!item.href,
    )
    .filter(({href}) => {
      if (seenContactHrefs.has(href)) return false;
      seenContactHrefs.add(href);
      return true;
    });

  const [passwordValid, setPasswordValid] = useState(!store.password);
  const [railAction, setRailAction] = useState<HTMLButtonElement | null>(null);
  const [railInView, setRailInView] = useState(false);

  // The compact bar steps aside once the rail's action clears the bar itself.
  useEffect(() => {
    if (!railAction || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setRailInView(entry.intersectionRatio >= 1),
      {rootMargin: '-48px 0px -96px', threshold: 1},
    );
    observer.observe(railAction);
    return () => observer.disconnect();
  }, [railAction]);

  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);
  const containerRadius = resolveBiolinkContainerRadius(appearance);

  useEffect(() => {
    if (!appearance?.fontConfig) return;
    loadFonts([appearance.fontConfig], {
      id: 'creator-services-fonts',
      weights: [400, 500, 600, 700],
    });
  }, [appearance?.fontConfig]);

  if (store.password && !passwordValid) {
    return (
      <PasswordPage
        linkeable={store}
        onPasswordValid={() => setPasswordValid(true)}
      />
    );
  }

  const requestQuote = (nextPackageId?: number) => {
    setPackageId(nextPackageId);
    setInquiryOpen(true);
  };

  const activePrice =
    activeOffer?.price_cents == null
      ? null
      : formatMoney(activeOffer.price_cents, activeOffer.currency);
  const showStartingPrice =
    selectedOfferPackageId === undefined &&
    activeOffer?.price_cents === service.starting_price_cents;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="relative isolate min-h-screen px-4 py-3 text-[var(--biolink-text)] sm:px-6 sm:py-8"
        style={resolveBiolinkPublicAppearanceStyle(appearance)}
      >
        <div className="fixed inset-0 z-0">
          <Background appearance={appearance} />
        </div>

        <main className="relative z-1 mx-auto flex w-full max-w-5xl flex-col gap-3 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:gap-4 lg:pb-0">
          <a
            href={back_url}
            className={cn(
              biolinkBackLinkClassName,
              'bg-[var(--biolink-surface-strong)] shadow-none',
            )}
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            <Trans message="Back to services" />
          </a>

          <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-6">
            <div className="flex min-w-0 flex-col gap-5">
              <Card.Root className={biolinkSurfaceCard}>
                <ServiceGallery
                  cover={service.cover}
                  images={service.gallery ?? []}
                  title={service.title}
                />

                <Card.Content
                  className={cn(biolinkSurfaceContent, 'gap-4 p-4 sm:p-6')}
                >
                  <h1 className="max-w-3xl text-2xl leading-tight font-semibold tracking-tight text-balance [overflow-wrap:anywhere] sm:text-3xl lg:text-4xl">
                    {service.title}
                  </h1>

                  {shortDescription &&
                    shortDescription !== service.title.trim() && (
                      <p className="max-w-prose text-sm leading-6 [overflow-wrap:anywhere] text-[var(--biolink-muted-text)] sm:text-base">
                        {shortDescription}
                      </p>
                    )}

                  {(!!service.category || !!service.skills.length) && (
                    <ul className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs leading-5 text-[var(--biolink-muted-text)]">
                      {service.category && (
                        <li className="font-semibold [overflow-wrap:anywhere] text-[var(--biolink-text)]">
                          {service.category}
                        </li>
                      )}
                      {service.skills.map(skill => (
                        <li
                          key={skill}
                          className="min-w-0 [overflow-wrap:anywhere]"
                        >
                          {skill}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[color:var(--biolink-border)] pt-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar.Root
                        size="sm"
                        className={cn(
                          'overflow-hidden bg-[var(--biolink-surface-muted)] after:rounded-[inherit] after:border-[var(--biolink-border)]',
                          containerRadius.avatarClassName,
                        )}
                      >
                        <Avatar.Image
                          src={avatarUrl}
                          alt=""
                          className={containerRadius.avatarClassName}
                        />
                        <Avatar.ColorFallback
                          className={containerRadius.avatarClassName}
                        >
                          {displayName}
                        </Avatar.ColorFallback>
                      </Avatar.Root>
                      <span className="text-sm font-medium [overflow-wrap:anywhere]">
                        {displayName}
                      </span>
                    </div>

                    {(service.video_url || service.live_demo_url) && (
                      <div className="flex min-w-0 flex-wrap gap-x-4">
                        {service.video_url && (
                          <a
                            href={service.video_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={secondaryLinkClassName}
                          >
                            <VideoIcon
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <Trans message="Video preview" />
                          </a>
                        )}
                        {service.live_demo_url && (
                          <a
                            href={service.live_demo_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={secondaryLinkClassName}
                          >
                            <ExternalLinkIcon
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <Trans message="Live demo" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </Card.Content>
              </Card.Root>

              <Card.Root className={biolinkSurfaceCard}>
                <Card.Content
                  className={cn(biolinkSurfaceContent, 'gap-3 p-4 sm:p-6')}
                >
                  {service.faqs.length ? (
                    <Tabs.Root
                      defaultValue="description"
                      className="min-w-0 gap-3"
                    >
                      <Tabs.List
                        variant="line"
                        aria-label={trans({message: 'Service information'})}
                        indicatorClass={biolinkLineTabsIndicatorClassName}
                        className={cn(
                          biolinkLineTabsListClassName,
                          'w-full flex-wrap',
                        )}
                      >
                        <Tabs.Tab
                          value="description"
                          className={biolinkLineTabClassName}
                        >
                          <Trans message="Description" />
                        </Tabs.Tab>
                        <Tabs.Tab
                          value="faq"
                          className={biolinkLineTabClassName}
                        >
                          <Trans message="FAQ" />
                        </Tabs.Tab>
                      </Tabs.List>
                      <Tabs.Panel value="description">
                        <ServiceDescription html={service.description} />
                      </Tabs.Panel>
                      <Tabs.Panel value="faq">
                        <Accordion.Root>
                          {service.faqs.map(faq => (
                            <Accordion.Item
                              key={faq.id}
                              className="border-[color:var(--biolink-border)]"
                            >
                              <Accordion.Trigger
                                headingRender={<h2 />}
                                className="min-h-11 min-w-0 px-0 text-start [overflow-wrap:anywhere] text-[var(--biolink-text)] focus-visible:outline-[var(--biolink-focus)]"
                              >
                                {faq.question}
                              </Accordion.Trigger>
                              <Accordion.Content className="px-0 pb-3">
                                <p className="text-sm leading-relaxed [overflow-wrap:anywhere] text-[var(--biolink-muted-text)]">
                                  {faq.answer}
                                </p>
                              </Accordion.Content>
                            </Accordion.Item>
                          ))}
                        </Accordion.Root>
                      </Tabs.Panel>
                    </Tabs.Root>
                  ) : (
                    <ServiceDescription html={service.description} />
                  )}
                </Card.Content>
              </Card.Root>
            </div>

            <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
              <ServicePackagePanel
                packages={service.packages}
                appearance={appearance}
                selectedPackageId={activeOffer?.id}
                onRequest={requestQuote}
                onSelect={setSelectedOfferPackageId}
                requestButtonRef={setRailAction}
              />

              <Card.Root className={biolinkSurfaceCard}>
                <Card.Content
                  className={cn(biolinkSurfaceContent, 'gap-3 p-4 sm:p-5')}
                >
                  <h2 className={biolinkSectionTitle}>
                    <Trans message="About the seller" />
                  </h2>

                  <div className="flex items-center gap-3">
                    <Avatar.Root
                      className={cn(
                        'overflow-hidden bg-[var(--biolink-surface-muted)] after:border-[var(--biolink-border)]',
                        containerRadius.avatarClassName,
                      )}
                    >
                      <Avatar.Image
                        src={avatarUrl}
                        alt=""
                        className={containerRadius.avatarClassName}
                      />
                      <Avatar.ColorFallback
                        className={containerRadius.avatarClassName}
                      >
                        {displayName}
                      </Avatar.ColorFallback>
                    </Avatar.Root>
                    <div className="flex min-w-0 flex-col">
                      <p className="text-base font-medium [overflow-wrap:anywhere] break-words">
                        {displayName}
                      </p>
                      {profile.profile_title && (
                        <p className="text-sm [overflow-wrap:anywhere] break-words text-[var(--biolink-muted-text)]">
                          {profile.profile_title}
                        </p>
                      )}
                    </div>
                  </div>

                  {!!contactChannels.length && (
                    <ul className="flex min-w-0 flex-col divide-y divide-[color:var(--biolink-border)] border-t border-[color:var(--biolink-border)]">
                      {contactChannels.map(({channel, href}) => (
                        <li key={href} className="min-w-0">
                          <a
                            href={href}
                            target={
                              /^https?:/.test(href) ? '_blank' : undefined
                            }
                            rel={
                              /^https?:/.test(href)
                                ? 'noopener noreferrer'
                                : undefined
                            }
                            className={cn(
                              secondaryLinkClassName,
                              'w-full text-start',
                            )}
                          >
                            <span
                              className="shrink-0 text-[var(--biolink-muted-text)] [&>svg]:size-4"
                              aria-hidden="true"
                            >
                              <ContactIcon type={channel.type} />
                            </span>
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                              {channel.label || channel.value}
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card.Content>
              </Card.Root>
            </aside>
          </div>
        </main>

        {/* On a phone the rail is below the fold, so the same action gets a
            bar the visitor can reach at any scroll position. */}
        <div
          data-testid="service-mobile-action"
          className={cn(
            biolinkActionBarSurfaceClassName,
            'fixed inset-x-0 bottom-0 z-30 px-4 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-none transition-[transform,visibility] duration-150 ease-in-out motion-reduce:transition-none lg:hidden',
            railInView ? 'invisible translate-y-full' : 'visible translate-y-0',
          )}
        >
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <span className="min-w-0 text-sm leading-snug font-semibold [overflow-wrap:anywhere] tabular-nums sm:text-base">
              {activePrice === null ? (
                <Trans message="Custom pricing" />
              ) : showStartingPrice ? (
                <Trans message="From :price" values={{price: activePrice}} />
              ) : (
                activePrice
              )}
            </span>
            <Button
              variant="ghost"
              className={cn(
                'h-auto min-h-11 max-w-[60%] whitespace-normal',
                buttonAppearance.className,
              )}
              style={buttonAppearance.style}
              onClick={() => requestQuote(activeOffer?.id)}
            >
              <Trans message="Request a quote" />
            </Button>
          </div>
        </div>

        <ServiceInquiryDialog
          open={inquiryOpen}
          onOpenChange={setInquiryOpen}
          endpoint={inquiry_endpoint}
          packageId={packageId}
          packageName={selectedPackage?.name}
          buyerQuestions={service.buyer_questions}
          appearance={appearance}
        />
      </div>
    </MotionConfig>
  );
}

function ServiceDescription({html}: {html?: string | null}) {
  if (!html) {
    return (
      <p className="text-sm text-[var(--biolink-muted-text)]">
        <Trans message="The creator has not added a description yet." />
      </p>
    );
  }

  return (
    <div
      className="prose prose-sm max-w-none [overflow-wrap:anywhere] break-words text-[var(--biolink-text)] prose-headings:text-[var(--biolink-text)] prose-p:text-[var(--biolink-muted-text)] prose-strong:text-[var(--biolink-text)] prose-li:text-[var(--biolink-muted-text)]"
      dangerouslySetInnerHTML={{__html: html}}
    />
  );
}

function ContactIcon({
  type,
}: {
  type: 'whatsapp' | 'telegram' | 'email' | 'phone' | 'link';
}) {
  switch (type) {
    case 'whatsapp':
      return <MessageCircleIcon data-icon="inline-start" />;
    case 'telegram':
      return <SendIcon data-icon="inline-start" />;
    case 'email':
      return <MailIcon data-icon="inline-start" />;
    case 'phone':
      return <PhoneIcon data-icon="inline-start" />;
    default:
      return <LinkIcon data-icon="inline-start" />;
  }
}
