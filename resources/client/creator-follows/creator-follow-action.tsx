import {auth} from '@common/auth/use-auth';
import {saveCreatorFollowIntent} from '@common/auth/creator-follow-intent';
import {showHttpErrorToast} from '@common/http/errors/show-http-error-toast';
import {Button} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {message} from '@ui/i18n/message';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {CheckIcon, PlusIcon} from 'lucide-react';
import type {CSSProperties} from 'react';
import {useNavigate} from 'react-router';
import {
  creatorFollowStatusKey,
  followCreator,
  type CreatorFollowStatus,
  unfollowCreator,
  useCreatorFollowStatus,
} from './creator-follow-api';

export function CreatorFollowAction({
  storeId,
  creatorName,
  creatorUserId,
  followersCount = 0,
  isFollowing = false,
  className,
  style,
}: {
  storeId: number;
  creatorName?: string;
  creatorUserId?: number;
  followersCount?: number;
  isFollowing?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const {trans} = useTrans();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const statusQuery = useCreatorFollowStatus(storeId, {
    followers_count: followersCount,
    following: isFollowing,
  });
  const followMutation = useMutation({
    mutationFn: () => followCreator(storeId),
    onMutate: () => setOptimisticStatus(queryClient, storeId, true),
    onSuccess: status => queryClient.setQueryData(creatorFollowStatusKey(storeId), status),
    onError: (error, _variables, context) => {
      if (context) queryClient.setQueryData(creatorFollowStatusKey(storeId), context);
      showHttpErrorToast(error);
    },
    onSettled: () =>
      queryClient.invalidateQueries({queryKey: creatorFollowStatusKey(storeId)}),
  });
  const unfollowMutation = useMutation({
    mutationFn: () => unfollowCreator(storeId),
    onMutate: () => setOptimisticStatus(queryClient, storeId, false),
    onSuccess: status => queryClient.setQueryData(creatorFollowStatusKey(storeId), status),
    onError: (error, _variables, context) => {
      if (context) queryClient.setQueryData(creatorFollowStatusKey(storeId), context);
      showHttpErrorToast(error);
    },
    onSettled: () =>
      queryClient.invalidateQueries({queryKey: creatorFollowStatusKey(storeId)}),
  });

  const status = statusQuery.data;
  const following = status?.following ?? isFollowing;
  const count = status?.followers_count ?? followersCount;
  const isBusy =
    statusQuery.isLoading || followMutation.isPending || unfollowMutation.isPending;
  const isSelf = !!creatorUserId && creatorUserId === getCurrentUserId();
  const error = followMutation.error || unfollowMutation.error;
  const label = following ? 'Following' : 'Follow';
  const ariaLabel = trans(
    message(following ? 'Unfollow :name' : 'Follow :name', {
      values: {name: creatorName || 'creator'},
    }),
  );

  const handleClick = () => {
    if (!auth.isLoggedIn) {
      saveCreatorFollowIntent({storeId});
      navigate('/login');
      return;
    }
    if (isSelf || isBusy) return;
    if (following) {
      unfollowMutation.mutate();
    } else {
      followMutation.mutate();
    }
  };

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        className={cn('min-h-9 min-w-28', className)}
        style={style}
        aria-label={ariaLabel}
        aria-pressed={following}
        aria-busy={isBusy}
        disabled={isBusy || isSelf}
        onClick={handleClick}
      >
        {isBusy ? (
          <Spinner data-icon="inline-start" className="size-4" />
        ) : following ? (
          <CheckIcon data-icon="inline-start" aria-hidden="true" />
        ) : (
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
        )}
        <span>{label}</span>
        <span className="text-xs tabular-nums opacity-80" aria-hidden="true">
          {formatFollowerCount(count)}
        </span>
        <span className="sr-only">
          <Trans
            message=":count followers"
            values={{count: formatFollowerCount(count)}}
          />
        </span>
      </Button>
      {error ? (
        <p role="alert" className="max-w-56 text-xs text-destructive">
          <Trans message="Unable to update your follow. Please try again." />
        </p>
      ) : null}
    </div>
  );
}

function setOptimisticStatus(
  queryClient: ReturnType<typeof useQueryClient>,
  storeId: number,
  following: boolean,
): CreatorFollowStatus | undefined {
  const previous = queryClient.getQueryData<CreatorFollowStatus>(
    creatorFollowStatusKey(storeId),
  );
  if (!previous) return previous;
  const delta = following === previous.following ? 0 : following ? 1 : -1;
  queryClient.setQueryData(creatorFollowStatusKey(storeId), {
    ...previous,
    following,
    followers_count: Math.max(0, previous.followers_count + delta),
  });
  return previous;
}

function formatFollowerCount(count: number): string {
  return new Intl.NumberFormat().format(Math.max(0, count));
}

function getCurrentUserId(): number | undefined {
  try {
    return auth.user?.id;
  } catch {
    return undefined;
  }
}

