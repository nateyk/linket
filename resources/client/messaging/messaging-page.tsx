import {auth, useAuth} from '@common/auth/use-auth';
import {queryClient} from '@common/http/query-client';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Avatar} from '@shadcn/avatar/avatar';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Empty} from '@shadcn/empty/empty';
import {Input} from '@shadcn/forms/input/input';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Item} from '@shadcn/item/item';
import {Separator} from '@shadcn/separator';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Spinner} from '@shadcn/spinner/spinner';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {
  ArrowLeftIcon,
  InfoIcon,
  MessageSquareIcon,
  SearchIcon,
  SendIcon,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {useNavigate, useParams} from 'react-router';
import {useMutation, useQuery} from '@tanstack/react-query';
import {
  createMessagingConversation,
  getMessagingConversation,
  listMessagingConversations,
  listMessagingMessages,
  markMessagingConversationRead,
  sendMessagingMessage,
} from './messaging-api';
import {clearMessagingDraft, readMessagingDraft} from './messaging-draft';
import type {MessagingConversation, MessagingMessage} from './messaging-types';
import {echoStore} from '@app/dashboard/websockets/echo-store';
import {PortalLibraryLayout} from '@app/digital-products/public/portal-library-layout';
import {PortalSidebar} from '@app/digital-products/public/my-portal-sidebar';
import type {PortalSection} from '@app/digital-products/public/portal-section';

export function Component() {
  return <MessagingWorkspace role="customer" />;
}
export function MessagingWorkspace({role}: {role: 'customer' | 'creator'}) {
  const isCustomer = role === 'customer';
  const {isLoggedIn} = useAuth();
  const navigate = useNavigate();
  const {conversationId: rawConversationId} = useParams();
  const conversationId = rawConversationId ? Number(rawConversationId) : null;
  const {trans} = useTrans();
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [draftStoreId, setDraftStoreId] = useState<number | null>(null);
  const [draftStoreName, setDraftStoreName] = useState<string>();
  const composerRef = useRef<HTMLInputElement>(null);
  const hasDraft = isCustomer && draftStoreId !== null && !conversationId;

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/login', {replace: true});
      return;
    }
    if (!isCustomer) return;
    const stored = readMessagingDraft();
    if (stored) {
      setDraft(stored.body);
      setDraftStoreId(stored.storeId);
      setDraftStoreName(stored.creatorName);
    }
  }, [isCustomer, isLoggedIn, navigate]);

  useEffect(() => {
    if (hasDraft) composerRef.current?.focus();
  }, [hasDraft]);

  const conversationsQuery = useQuery({
    queryKey: ['messaging', 'conversations', auth.user?.id, search],
    queryFn: () => listMessagingConversations(search),
    enabled: isLoggedIn,
    refetchInterval: 30_000,
  });
  const activeFromList = conversationsQuery.data?.data.find(
    item => item.id === conversationId,
  );
  const conversationQuery = useQuery({
    queryKey: ['messaging', 'conversation', conversationId],
    queryFn: () => getMessagingConversation(conversationId!),
    enabled: isLoggedIn && !!conversationId && !activeFromList,
  });
  const activeConversation = activeFromList ?? conversationQuery.data;
  const messagesQuery = useQuery({
    queryKey: ['messaging', 'messages', conversationId],
    queryFn: () => listMessagingMessages(conversationId!),
    enabled: isLoggedIn && !!conversationId,
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (!conversationId || !messagesQuery.isSuccess) return;
    void markMessagingConversationRead(conversationId).then(() => {
      queryClient.invalidateQueries({queryKey: ['messaging', 'conversations']});
    });
  }, [conversationId, messagesQuery.isSuccess]);

  useEffect(() => {
    if (!conversationId) return;
    return echoStore().listen({
      channel: `messaging.conversations.${conversationId}`,
      events: ['message.created'],
      callback: () => {
        void queryClient.invalidateQueries({
          queryKey: ['messaging', 'messages', conversationId],
        });
        void queryClient.invalidateQueries({
          queryKey: ['messaging', 'conversations'],
        });
      },
    });
  }, [conversationId]);

  const sendMutation = useMutation({
    mutationFn: async (body: string) => {
      let id = conversationId;
      if (isCustomer && !id && draftStoreId) {
        const conversation = await createMessagingConversation(draftStoreId);
        id = conversation.id;
      }
      if (!id) throw new Error('A conversation is required.');
      return {id, response: await sendMessagingMessage(id, body)};
    },
    onSuccess: ({id}) => {
      if (isCustomer) clearMessagingDraft();
      setDraft('');
      setDraftStoreId(null);
      setDraftStoreName(undefined);
      void queryClient.invalidateQueries({queryKey: ['messaging']});
      if (!conversationId) {
        navigate(
          (isCustomer ? '/myportal/messages/' : '/dashboard/messages/') + id,
          {replace: true},
        );
      }
    },
  });

  const messages = useMemo(
    () => [...(messagesQuery.data?.data ?? [])].reverse(),
    [messagesQuery.data],
  );
  if (!isLoggedIn) return null;

  const onPortalSectionChange = (section: PortalSection) => {
    navigate(
      section === 'overview' ? '/myportal' : `/myportal?section=${section}`,
    );
  };

  const conversationWorkspace = (
    <Card.Root className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden rounded-card-sm border border-border py-0 shadow-none ring-0 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <section
        className={cn(
          'flex min-h-0 min-w-0 flex-col border-border lg:border-e',
          conversationId && 'hidden lg:flex',
        )}
        aria-label={trans({message: 'Conversations'})}
      >
        {isCustomer && (
          <div className="border-b border-border p-3">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder={trans({message: 'Search conversations'})}
                className="ps-9"
                aria-label={trans({message: 'Search conversations'})}
              />
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {conversationsQuery.isError && (
            <MessagingLoadError
              message={<Trans message="Unable to load conversations" />}
              retrying={conversationsQuery.isFetching}
              retry={() => void conversationsQuery.refetch()}
            />
          )}
          {conversationsQuery.isLoading ? (
            <ConversationListSkeleton />
          ) : conversationsQuery.data?.data.length ? (
            <div className="flex flex-col gap-1 p-3">
              {conversationsQuery.data.data.map(conversation => (
                <ConversationListItem
                  key={conversation.id}
                  conversation={conversation}
                  role={role}
                  active={conversation.id === conversationId}
                  onClick={() =>
                    navigate(
                      (isCustomer
                        ? '/myportal/messages/'
                        : '/dashboard/messages/') + conversation.id,
                    )
                  }
                />
              ))}
            </div>
          ) : conversationsQuery.isSuccess ? (
            <Empty.Root className="min-h-64 rounded-none border-0 p-8">
              <Empty.Header>
                <Empty.Media variant="icon">
                  <MessageSquareIcon />
                </Empty.Media>
                <Empty.Title>
                  <Trans message="No conversations yet" />
                </Empty.Title>
                <Empty.Description>
                  <Trans message="Your conversations with customers will appear here." />
                </Empty.Description>
              </Empty.Header>
            </Empty.Root>
          ) : null}
        </div>
      </section>

      <section
        className={cn(
          'min-h-0 min-w-0 flex-col',
          conversationId || hasDraft ? 'flex' : 'hidden lg:flex',
        )}
      >
        {activeConversation || hasDraft ? (
          <>
            <header className="flex min-h-16 items-center gap-3 border-b border-border px-4 py-3 sm:px-6">
              <Button
                variant="ghost"
                size="icon-sm"
                className="lg:hidden"
                onClick={() =>
                  navigate(
                    isCustomer ? '/myportal/messages' : '/dashboard/messages',
                  )
                }
                aria-label={trans({message: 'Back to conversations'})}
              >
                <ArrowLeftIcon aria-hidden="true" />
              </Button>
              {activeConversation ? (
                <Avatar.Root className="size-9 shrink-0">
                  {(
                    isCustomer
                      ? activeConversation.creator.image
                      : activeConversation.customer.image
                  ) ? (
                    <Avatar.Image
                      src={
                        isCustomer
                          ? activeConversation.creator.image!
                          : activeConversation.customer.image!
                      }
                      alt=""
                    />
                  ) : null}
                  <Avatar.ColorFallback>
                    {(isCustomer
                      ? activeConversation.creator.name
                      : activeConversation.customer.name) ||
                      activeConversation.store.name}
                  </Avatar.ColorFallback>
                </Avatar.Root>
              ) : null}
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {(isCustomer
                    ? activeConversation?.creator.name
                    : activeConversation?.customer.name) ||
                    activeConversation?.store.name ||
                    draftStoreName ||
                    trans({message: 'New conversation'})}
                </p>
                {activeConversation ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {activeConversation.store.name}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    <Trans message="Write a message to start a new conversation." />
                  </p>
                )}
              </div>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              {activeConversation && messagesQuery.isError && (
                <MessagingLoadError
                  message={<Trans message="Unable to load messages" />}
                  retrying={messagesQuery.isFetching}
                  retry={() => void messagesQuery.refetch()}
                />
              )}
              {activeConversation ? (
                messagesQuery.isLoading ? (
                  <MessageListSkeleton />
                ) : messages.length ? (
                  <MessageList messages={messages} />
                ) : messagesQuery.isSuccess ? (
                  <Empty.Root className="h-full min-h-40 rounded-none border-0 p-8">
                    <Empty.Header>
                      <Empty.Media variant="icon">
                        <MessageSquareIcon />
                      </Empty.Media>
                      <Empty.Title>
                        <Trans message="Start the conversation" />
                      </Empty.Title>
                      <Empty.Description>
                        <Trans message="Send a message to begin the conversation." />
                      </Empty.Description>
                    </Empty.Header>
                  </Empty.Root>
                ) : null
              ) : (
                <Empty.Root className="h-full min-h-40 rounded-none border-0 p-8">
                  <Empty.Header>
                    <Empty.Media variant="icon">
                      <MessageSquareIcon />
                    </Empty.Media>
                    <Empty.Title>
                      <Trans message="Start a private conversation" />
                    </Empty.Title>
                    <Empty.Description>
                      <Trans message="Write a message below to contact this creator." />
                    </Empty.Description>
                  </Empty.Header>
                </Empty.Root>
              )}
            </div>
            <Separator />
            <form
              className="flex items-end gap-2 p-3 sm:p-4"
              onSubmit={event => {
                event.preventDefault();
                const value = draft.trim();
                if (value) sendMutation.mutate(value);
              }}
            >
              <Textarea
                ref={composerRef}
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onKeyDown={event => {
                  if (
                    event.key === 'Enter' &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    const value = draft.trim();
                    if (value) sendMutation.mutate(value);
                  }
                }}
                rows={2}
                maxLength={5000}
                placeholder={trans({message: 'Write a message...'})}
                aria-label={trans({message: 'Write a message'})}
                disabled={sendMutation.isPending}
                className="max-h-32 min-h-11 resize-y"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!draft.trim() || sendMutation.isPending}
                aria-label={trans({message: 'Send message'})}
              >
                {sendMutation.isPending ? (
                  <Spinner />
                ) : (
                  <SendIcon aria-hidden="true" />
                )}
              </Button>
            </form>
          </>
        ) : conversationId && conversationQuery.isError ? (
          <MessagingLoadError
            message={<Trans message="Unable to load conversation" />}
            retrying={conversationQuery.isFetching}
            retry={() => void conversationQuery.refetch()}
          />
        ) : conversationId && conversationQuery.isLoading ? (
          <MessageListSkeleton />
        ) : (
          <Empty.Root className="h-full min-h-0 overflow-auto rounded-none border-0 p-5">
            <Empty.Header>
              <Empty.Media variant="icon">
                <MessageSquareIcon />
              </Empty.Media>
              <Empty.Title>
                <Trans message="Select a conversation" />
              </Empty.Title>
              <Empty.Description>
                <Trans message="Choose a conversation to read messages and reply." />
              </Empty.Description>
            </Empty.Header>
          </Empty.Root>
        )}
      </section>
    </Card.Root>
  );

  const portalContent = (
    <main className="mx-auto flex h-[calc(100dvh-4rem)] min-h-80 w-full max-w-7xl flex-col gap-4 p-4 sm:p-6 lg:p-8">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={() => navigate('/myportal')}
          aria-label={trans({message: 'Back to portal'})}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            <Trans message="Messages" />
          </h1>
          <p className="text-sm text-muted-foreground">
            <Trans message="Private conversations with creators." />
          </p>
        </div>
      </div>
      {conversationWorkspace}
    </main>
  );

  if (!isCustomer) {
    return (
      <DashboardLayout.MainSection>
        <DashboardLayout.SectionHeader>
          <DashboardLayout.SidebarToggle />
          <DashboardLayout.SectionTitle render={<h1 />}>
            <Trans message="Messages" />
            <Tooltip.Root>
              <Tooltip.Trigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground"
                    aria-label={trans({message: 'Reply to customer conversations.'})}
                  />
                }
              >
                <InfoIcon className="size-4" />
              </Tooltip.Trigger>
              <Tooltip.Content>
                <Trans message="Reply to customer conversations." />
              </Tooltip.Content>
            </Tooltip.Root>
          </DashboardLayout.SectionTitle>
        </DashboardLayout.SectionHeader>
        <DashboardLayout.SectionContent className="min-h-0">
          <DashboardLayout.SectionContentHeader>
            <div className="relative w-full max-w-sm">
              <SearchIcon className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder={trans({message: 'Search conversations'})}
                className="ps-9"
                aria-label={trans({message: 'Search conversations'})}
              />
            </div>
          </DashboardLayout.SectionContentHeader>
          <DashboardLayout.SectionScrollContainer className="flex min-h-0 flex-col overflow-hidden py-px">
            {conversationWorkspace}
          </DashboardLayout.SectionScrollContainer>
        </DashboardLayout.SectionContent>
      </DashboardLayout.MainSection>
    );
  }

  return (
    <PortalLibraryLayout
      nav={{
        mode: 'auth',
        email: auth.user?.email || undefined,
        activeSection: 'overview',
        onSectionChange: onPortalSectionChange,
      }}
    >
      <PortalSidebar
        mode="auth"
        email={auth.user?.email || undefined}
        activeSection="overview"
        onSectionChange={onPortalSectionChange}
      />
      {portalContent}
    </PortalLibraryLayout>
  );
}

function MessagingLoadError({
  message,
  retrying,
  retry,
}: {
  message: ReactNode;
  retrying: boolean;
  retry: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 border-b border-border p-4 text-sm">
      {message}
      <Button variant="outline" size="sm" disabled={retrying} onClick={retry}>
        <Trans message="Retry" />
      </Button>
    </div>
  );
}

function ConversationListItem({
  conversation,
  role,
  active,
  onClick,
}: {
  conversation: MessagingConversation;
  role: 'customer' | 'creator';
  active: boolean;
  onClick: () => void;
}) {
  const person =
    role === 'customer' ? conversation.creator : conversation.customer;
  const displayName = person.name || conversation.store.name;
  return (
    <Item.Root
      variant={active ? 'muted' : 'default'}
      size="sm"
      render={<button type="button" onClick={onClick} />}
      aria-pressed={active}
      className="cursor-pointer flex-nowrap rounded-card-xs text-start hover:bg-muted/60"
    >
      <Item.Media className="size-9">
        <Avatar.Root className="size-9 shrink-0">
          {person.image ? <Avatar.Image src={person.image} alt="" /> : null}
          <Avatar.ColorFallback>{displayName}</Avatar.ColorFallback>
        </Avatar.Root>
      </Item.Media>
      <Item.Content>
        <Item.Title className="flex items-center justify-between gap-2">
          <span className="truncate">{displayName}</span>
          {conversation.unread_count > 0 ? (
            <span className="shrink-0 rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
              {conversation.unread_count}
            </span>
          ) : null}
        </Item.Title>
        <Item.Description className="truncate">
          {conversation.last_message?.body || conversation.store.name}
        </Item.Description>
      </Item.Content>
    </Item.Root>
  );
}

function MessageList({messages}: {messages: MessagingMessage[]}) {
  return (
    <div className="flex flex-col gap-3">
      {messages.map(item => {
        const mine = item.sender.id === auth.user?.id;
        return (
          <div
            key={item.id}
            className={cn('flex', mine ? 'justify-end' : 'justify-start')}
          >
            <div
              className={cn(
                'min-w-0 [overflow-wrap:anywhere] max-w-[min(80%,38rem)] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap',
                mine
                  ? 'rounded-ee-md bg-primary text-primary-foreground'
                  : 'rounded-es-md bg-muted text-foreground',
              )}
            >
              {item.body}
              <time
                dateTime={item.created_at}
                className={cn(
                  'mt-1 block text-[11px]',
                  mine ? 'text-primary-foreground/70' : 'text-muted-foreground',
                )}
              >
                {new Intl.DateTimeFormat(undefined, {
                  hour: 'numeric',
                  minute: '2-digit',
                }).format(new Date(item.created_at))}
              </time>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ConversationListSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4">
      {Array.from({length: 5}).map((_, index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function MessageListSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-14 w-3/5 self-start rounded-2xl" />
      <Skeleton className="h-20 w-2/3 self-end rounded-2xl" />
      <Skeleton className="h-12 w-1/2 self-start rounded-2xl" />
    </div>
  );
}
