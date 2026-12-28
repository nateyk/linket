import {apiClient} from '@common/http/query-client';
import {Button, LinkButton} from '@shadcn/button/button';
import {Avatar} from '@shadcn/avatar/avatar';
import {Card} from '@shadcn/card/card';
import {Empty} from '@shadcn/empty/empty';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useQuery} from '@tanstack/react-query';
import {ChevronLeftIcon, ChevronRightIcon, HeartIcon} from 'lucide-react';
import {useState} from 'react';
import {Link} from 'react-router';
import type {FollowedCreator} from '@app/creator-follows/creator-follow-api';

type FollowingResponse = {
  pagination?: {
    data?: FollowedCreator[];
    current_page?: number;
    last_page?: number;
    total?: number;
  };
  data?: {
    pagination?: FollowingResponse['pagination'];
  };
};

export function MyPortalFollowing({mode}: {mode: 'auth' | 'guest'}) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['creator-following', page],
    enabled: mode === 'auth',
    queryFn: async () => {
      const response = await apiClient.get<FollowingResponse>(
        `me/following?page=${page}&per_page=20`,
      );
      const payload = response.data;
      return payload.pagination ?? payload.data?.pagination ?? {};
    },
  });

  if (mode === 'guest') {
    return (
      <Empty.Root className="border border-border bg-card px-4 py-10">
        <Empty.Header>
          <Empty.Media variant="icon"><HeartIcon /></Empty.Media>
          <Empty.Title><Trans message="Sign in to see your following" /></Empty.Title>
          <Empty.Description>
            <Trans message="Followed creator storefronts will appear here." />
          </Empty.Description>
        </Empty.Header>
        <Empty.Content>
          <LinkButton to="/login"><Trans message="Login" /></LinkButton>
        </Empty.Content>
      </Empty.Root>
    );
  }

  if (query.isLoading) {
    return <div className="flex min-h-40 items-center justify-center"><Spinner /></div>;
  }

  if (query.isError) {
    return (
      <Empty.Root className="border border-border bg-card px-4 py-10">
        <Empty.Header>
          <Empty.Media variant="icon"><HeartIcon /></Empty.Media>
          <Empty.Title><Trans message="Following is unavailable" /></Empty.Title>
          <Empty.Description>
            <Trans message="We could not load your followed creators." />
          </Empty.Description>
        </Empty.Header>
        <Empty.Content>
          <Button variant="outline" onClick={() => void query.refetch()}>
            <Trans message="Try again" />
          </Button>
        </Empty.Content>
      </Empty.Root>
    );
  }

  const pagination = query.data ?? {};
  const creators = pagination.data ?? [];
  const currentPage = pagination.current_page ?? page;
  const lastPage = pagination.last_page ?? currentPage;

  return (
    <section className="flex flex-col gap-4" aria-label="Followed creators">
      {creators.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {creators.map(creator => {
            const displayName =
              creator.profile_config.display_name || creator.user?.name || creator.name;
            const avatar =
              creator.profile_config.avatar_url || creator.user?.image || null;
            return (
              <Card.Root key={creator.id} size="sm" className="gap-0">
                <Card.Content className="flex min-w-0 items-center gap-3 p-4">
                  <Avatar.Root size="lg">
                    {avatar ? <Avatar.Image src={avatar} alt="" /> : null}
                    <Avatar.ColorFallback>{displayName}</Avatar.ColorFallback>
                  </Avatar.Root>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/${creator.back_half}`}
                      className="block truncate font-medium hover:underline"
                    >
                      {displayName}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      <Trans
                        message=":count followers"
                        values={{count: creator.followers_count}}
                      />
                    </p>
                  </div>
                  <LinkButton
                    to={`/${creator.back_half}`}
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                  >
                    <Trans message="View" />
                  </LinkButton>
                </Card.Content>
              </Card.Root>
            );
          })}
        </div>
      ) : (
        <Empty.Root className="border border-border bg-card px-4 py-10">
          <Empty.Header>
            <Empty.Media variant="icon"><HeartIcon /></Empty.Media>
            <Empty.Title><Trans message="You are not following anyone yet" /></Empty.Title>
            <Empty.Description>
              <Trans message="Follow a creator to keep their storefront close at hand." />
            </Empty.Description>
          </Empty.Header>
        </Empty.Root>
      )}

      {lastPage > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            <Trans message="Page :page of :lastPage" values={{page: currentPage, lastPage}} />
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeftIcon data-icon="inline-start" aria-hidden="true" />
              <Trans message="Previous" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= lastPage}
              onClick={() => setPage(currentPage + 1)}
            >
              <Trans message="Next" />
              <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

