import {type PaginatedResource} from '@common/http/backend-response/pagination-response';
import {apiClient} from '@common/http/query-client';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Alert} from '@shadcn/alert/alert';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Empty} from '@shadcn/empty/empty';
import {Rating} from '@shadcn/rating';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Table} from '@shadcn/table/table';
import {BackendPagination} from '@shadcn/table/utils/table-pagination';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {
  ArrowLeftIcon,
  CircleAlertIcon,
  EyeIcon,
  EyeOffIcon,
  StarIcon,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {Link, useParams} from 'react-router';

type Review = {
  id: number;
  stars: number | string | null;
  title: string | null;
  review: string | null;
  buyer_name: string | null;
  created_at: string | null;
  hidden_at: string | null;
  hidden_reason: string | null;
};

type ReviewsResponse = PaginatedResource<Review> & {
  meta?: {total?: number};
};

const PER_PAGE = 15;

export function Component() {
  const {productId} = useParams();
  const {trans} = useTrans();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [pagination, setPagination] = useState<PaginatedResource>();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const response = await apiClient.get<ReviewsResponse>(
        `/api/v1/items/${productId}/reviews`,
        {params: {page, per_page: PER_PAGE}},
      );
      setReviews(response.data.data ?? []);
      setPagination(response.data);
    } catch {
      setError(trans({message: 'Unable to load reviews.'}));
    } finally {
      setLoading(false);
    }
  }, [page, productId, trans]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalCount =
    (pagination as ReviewsResponse | undefined)?.meta?.total ?? reviews.length;

  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>
        <Trans message="Product Reviews" />
      </StaticPageTitle>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="Product Reviews" />
        </DashboardLayout.SectionTitle>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link to="/dashboard/items" />}
        >
          <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
          <Trans message="Back to products" />
        </Button>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent>
        <div className="flex w-full min-w-0 flex-col gap-5">
          {error && (
            <Alert.Root variant="destructive" fillStyle="subtleFill">
              <CircleAlertIcon aria-hidden="true" />
              <Alert.Title>
                <Trans message="Unable to load reviews" />
              </Alert.Title>
              <Alert.Description>{error}</Alert.Description>
              <Alert.Action>
                <Button size="sm" variant="outline" onClick={() => void load()}>
                  <Trans message="Retry" />
                </Button>
              </Alert.Action>
            </Alert.Root>
          )}

          <Card.Root size="sm" className="min-w-0">
            <Card.Header className="border-b border-border">
              <Card.Title>
                <Trans message="Customer reviews" />
              </Card.Title>
              <Card.Description>
                <Trans message="Ratings and buyer feedback submitted for this product." />
              </Card.Description>
              {!loading && totalCount > 0 && (
                <Card.Action>
                  <Badge variant="secondary" className="tabular-nums">
                    <Trans
                      message=":count reviews"
                      values={{count: totalCount}}
                    />
                  </Badge>
                </Card.Action>
              )}
            </Card.Header>
            <Card.Content className="px-0">
              <Tooltip.Provider>
                <div className="overflow-x-auto">
                  <Table.Root>
                    <Table.Header>
                      <Table.Row className="hover:bg-transparent">
                        <Table.Head className="w-28 ps-4">
                          <Trans message="Rating" />
                        </Table.Head>
                        <Table.Head>
                          <Trans message="Review" />
                        </Table.Head>
                        <Table.Head className="hidden md:table-cell">
                          <Trans message="Buyer" />
                        </Table.Head>
                        <Table.Head className="text-center">
                          <Trans message="Status" />
                        </Table.Head>
                        <Table.Head className="hidden sm:table-cell">
                          <Trans message="Date" />
                        </Table.Head>
                        <Table.Head className="w-16 pe-4 text-end">
                          <span className="sr-only">
                            <Trans message="Actions" />
                          </span>
                        </Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {loading ? (
                        <LoadingRows colSpan={6} />
                      ) : reviews.length ? (
                        reviews.map(review => (
                          <Table.Row key={review.id}>
                            <Table.Cell className="w-28 ps-4">
                              <Rating
                                rating={Number(review.stars ?? 0)}
                                size="sm"
                              />
                            </Table.Cell>
                            <Table.Cell className="max-w-44 whitespace-normal sm:max-w-xs lg:max-w-md">
                              <span className="block truncate font-medium text-foreground">
                                {review.title || '—'}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {review.review || '—'}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground md:hidden">
                                {review.buyer_name ?? (
                                  <Trans message="Verified buyer" />
                                )}
                                {review.created_at ? (
                                  <>
                                    {' · '}
                                    <FormattedDate
                                      date={review.created_at}
                                      preset="short"
                                    />
                                  </>
                                ) : null}
                              </span>
                            </Table.Cell>
                            <Table.Cell className="hidden md:table-cell">
                              <span className="block max-w-36 truncate text-muted-foreground">
                                {review.buyer_name ?? (
                                  <Trans message="Verified buyer" />
                                )}
                              </span>
                            </Table.Cell>
                            <Table.Cell className="text-center">
                              <ReviewStatusBadge hidden={Boolean(review.hidden_at)} />
                            </Table.Cell>
                            <Table.Cell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                              {review.created_at ? (
                                <FormattedDate
                                  date={review.created_at}
                                  preset="short"
                                />
                              ) : (
                                '—'
                              )}
                            </Table.Cell>
                            <Table.Cell className="pe-4 text-end">
                              <Tooltip.Root>
                                <Tooltip.Trigger
                                  render={
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={trans({
                                        message: 'View review details',
                                      })}
                                      onClick={() => setSelectedReview(review)}
                                    />
                                  }
                                >
                                  <EyeIcon aria-hidden="true" />
                                </Tooltip.Trigger>
                                <Tooltip.Content>
                                  <Trans message="View details" />
                                </Tooltip.Content>
                              </Tooltip.Root>
                            </Table.Cell>
                          </Table.Row>
                        ))
                      ) : (
                        <Table.Row>
                          <Table.Cell colSpan={6} className="whitespace-normal">
                            <Empty.Root className="rounded-none border-none py-8">
                              <Empty.Header>
                                <Empty.Media variant="icon">
                                  <StarIcon aria-hidden="true" />
                                </Empty.Media>
                                <Empty.Title>
                                  <Trans message="No reviews yet" />
                                </Empty.Title>
                                <Empty.Description>
                                  <Trans message="Verified buyer ratings and feedback for this product will appear here." />
                                </Empty.Description>
                              </Empty.Header>
                            </Empty.Root>
                          </Table.Cell>
                        </Table.Row>
                      )}
                    </Table.Body>
                  </Table.Root>
                </div>
              </Tooltip.Provider>
            </Card.Content>
            {pagination &&
              (pagination.links?.next != null ||
                pagination.links?.prev != null) && (
                <Card.Footer className="justify-end border-t border-border">
                  <BackendPagination
                    response={pagination}
                    onPageChange={setPage}
                  />
                </Card.Footer>
              )}
          </Card.Root>
        </div>
      </DashboardLayout.SectionContent>

      <ReviewDetailsDialog
        review={selectedReview}
        onClose={() => setSelectedReview(null)}
      />
    </DashboardLayout.MainSection>
  );
}

function ReviewStatusBadge({hidden}: {hidden: boolean}) {
  if (hidden) {
    return (
      <Badge variant="outline">
        <EyeOffIcon data-icon="inline-start" aria-hidden="true" />
        <Trans message="Hidden" />
      </Badge>
    );
  }

  return (
    <Badge variant="positive">
      <Trans message="Visible" />
    </Badge>
  );
}

function LoadingRows({colSpan}: {colSpan: number}) {
  return (
    <>
      {Array.from({length: 4}, (_, index) => (
        <Table.Row key={index}>
          <Table.Cell colSpan={colSpan}>
            <Skeleton className="h-6 w-full" />
          </Table.Cell>
        </Table.Row>
      ))}
    </>
  );
}

function ReviewDetailsDialog({
  review,
  onClose,
}: {
  review: Review | null;
  onClose: () => void;
}) {
  if (!review) return null;

  const numericStars = Number(review.stars ?? 0);

  return (
    <Dialog.Root open={!!review} onOpenChange={open => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content className="sm:max-w-lg">
          <Dialog.Header>
            <Dialog.Title>
              <Trans message="Review details" />
            </Dialog.Title>
            <Dialog.Description>
              <Trans message="Full feedback and visibility status for this purchase." />
            </Dialog.Description>
          </Dialog.Header>
          <Dialog.Body className="flex flex-col gap-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-input border border-border bg-muted/30 p-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">
                  <Trans message="Rating" />
                </span>
                <div className="flex items-center gap-2">
                  <Rating rating={numericStars} size="sm" />
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {numericStars}/5
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">
                  <Trans message="Status" />
                </span>
                <div>
                  <ReviewStatusBadge hidden={Boolean(review.hidden_at)} />
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">
                  <Trans message="Buyer" />
                </span>
                <p className="font-medium text-foreground">
                  {review.buyer_name ?? <Trans message="Verified buyer" />}
                </p>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">
                  <Trans message="Date" />
                </span>
                <p className="font-medium text-foreground tabular-nums">
                  {review.created_at ? (
                    <FormattedDate date={review.created_at} preset="short" />
                  ) : (
                    '—'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 rounded-input border border-border p-3">
              <p className="font-semibold text-foreground">
                {review.title || <Trans message="Untitled review" />}
              </p>
              <p className="text-sm leading-relaxed break-words whitespace-pre-line text-muted-foreground">
                {review.review || <Trans message="No written comment provided." />}
              </p>
            </div>

            {review.hidden_at && (
              <Alert.Root variant="warning" fillStyle="subtleFill">
                <EyeOffIcon aria-hidden="true" />
                <Alert.Title>
                  <Trans message="Hidden from storefront" />
                </Alert.Title>
                <Alert.Description>
                  {review.hidden_reason ? (
                    review.hidden_reason
                  ) : (
                    <Trans message="This review is currently hidden from public view." />
                  )}
                </Alert.Description>
              </Alert.Root>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="outline" onClick={onClose}>
              <Trans message="Close" />
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
