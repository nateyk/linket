import {apiClient} from '@common/http/query-client';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Alert} from '@shadcn/alert/alert';
import {AlertDialog} from '@shadcn/alert-dialog/alert-dialog';
import {Avatar} from '@shadcn/avatar/avatar';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Empty} from '@shadcn/empty/empty';
import {Select} from '@shadcn/forms/select/select';
import {Separator} from '@shadcn/separator';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Table} from '@shadcn/table/table';
import {Toggle} from '@shadcn/toggle';
import {ToggleGroup} from '@shadcn/toggle-group/toggle-group';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {toast} from '@ui/toast/toast';
import {
  ArrowLeftIcon,
  CalendarDaysIcon,
  CircleAlertIcon,
  EyeIcon,
  InboxIcon,
  MailIcon,
  PackageIcon,
  PhoneIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {Link, useSearchParams} from 'react-router';
import {
  buildInquiryQuery,
  inquiryStatusMessage,
  inquiryStatusVariant,
  type InquiryStatus,
} from './service-inquiry-filters';

type ServiceOption = {id: number; title: string};

type ServiceInquiry = {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  message: string;
  question_answers?: {question: string; answer: string}[];
  status: InquiryStatus;
  read_at?: string | null;
  created_at: string;
  service?: {id: number; title: string; slug: string} | null;
  package?: {id: number; name: string} | null;
};

type InquiriesResponse = {
  data?: ServiceInquiry[];
  meta?: {current_page: number; last_page: number; total: number};
};

const STATUSES: InquiryStatus[] = [
  'new',
  'contacted',
  'won',
  'lost',
  'archived',
];

export function Component() {
  const {trans} = useTrans();
  const [searchParams, setSearchParams] = useSearchParams();
  const [serviceId, setServiceId] = useState(
    searchParams.get('service_id') ?? '',
  );
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [inquiries, setInquiries] = useState<ServiceInquiry[]>([]);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [meta, setMeta] = useState<InquiriesResponse['meta']>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const inquiryParam = Number(searchParams.get('inquiry'));
  const selectedId = Number.isSafeInteger(inquiryParam) && inquiryParam > 0
    ? inquiryParam
    : undefined;
  const [detail, setSelected] = useState<ServiceInquiry>();
  const selected = detail?.id === selectedId ? detail : undefined;
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);

    try {
      const response = await apiClient.get(
        buildInquiryQuery({serviceId, status, page}),
      );
      const payload = response.data as InquiriesResponse;
      setInquiries(payload.data ?? []);
      setMeta(payload.meta);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : trans({message: 'Unable to load inquiries.'}),
      );
    } finally {
      setLoading(false);
    }
  }, [serviceId, status, page, trans]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    apiClient
      .get('/api/v1/services?per_page=100')
      .then(response => {
        setServices(
          ((response.data as {data?: ServiceOption[]}).data ?? []).map(
            service => ({id: service.id, title: service.title}),
          ),
        );
      })
      .catch(() => setServices([]));
  }, []);

  useEffect(() => {
    setSelected(undefined);
    if (!selectedId) {
      setDetailLoading(false);
      return;
    }

    let active = true;
    setDetailLoading(true);
    apiClient
      .get<{data: ServiceInquiry}>(`/api/v1/services/inquiries/${selectedId}`)
      .then(response => {
        if (!active) return;
        setSelected(response.data.data);
        void load();
      })
      .catch(() => {
        if (active) setSelected(undefined);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId, load]);

  const selectInquiry = (id?: number) => {
    const next = new URLSearchParams(searchParams);
    if (id) {
      next.set('inquiry', String(id));
    } else {
      next.delete('inquiry');
    }
    setSearchParams(next, {replace: true});
  };

  const updateStatus = async (nextStatus: InquiryStatus) => {
    if (!selected) return;
    setSaving(true);

    try {
      const response = await apiClient.patch(
        `/api/v1/services/inquiries/${selected.id}`,
        {status: nextStatus},
      );
      setSelected((response.data as {data: ServiceInquiry}).data);
      setInquiries(current =>
        current.map(inquiry =>
          inquiry.id === selected.id
            ? {...inquiry, status: nextStatus}
            : inquiry,
        ),
      );
      toast.positive(message('Inquiry updated'));
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : trans({message: 'Unable to update inquiry.'}),
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!selected) return;
    setSaving(true);

    try {
      await apiClient.delete(`/api/v1/services/inquiries/${selected.id}`);
      toast.positive(message('Inquiry deleted'));
      setSelected(undefined);
      selectInquiry();
      setDeleteOpen(false);
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : trans({message: 'Unable to delete inquiry.'}),
      );
    } finally {
      setSaving(false);
    }
  };

  const applyServiceFilter = (value: string) => {
    setServiceId(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set('service_id', value);
    } else {
      next.delete('service_id');
    }
    setSearchParams(next, {replace: true});
  };

  const clearFilters = () => {
    setStatus('');
    applyServiceFilter('');
  };

  const hasFilters = Boolean(serviceId || status);
  const totalCount = meta?.total ?? inquiries.length;

  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>
        <Trans message="Inquiries" />
      </StaticPageTitle>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="Inquiries" />
        </DashboardLayout.SectionTitle>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link to="/dashboard/services" />}
        >
          <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
          <Trans message="Back to services" />
        </Button>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent>
        <div className="flex w-full min-w-0 flex-col gap-5">
          {error && (
            <Alert.Root variant="destructive" fillStyle="subtleFill">
              <CircleAlertIcon aria-hidden="true" />
              <Alert.Title>
                <Trans message="Unable to load inquiries" />
              </Alert.Title>
              <Alert.Description>{error}</Alert.Description>
              <Alert.Action>
                <Button size="sm" variant="outline" onClick={() => void load()}>
                  <Trans message="Retry" />
                </Button>
              </Alert.Action>
            </Alert.Root>
          )}

          <DashboardLayout.SectionContentHeader className="justify-between">
            <ToggleGroup
              variant="segmented"
              buttonVariant="ghost"
              aria-label={trans({message: 'Filter by status'})}
              value={[status || 'all']}
              onValueChange={value => {
                const next = value[0] ? String(value[0]) : 'all';
                setStatus(next === 'all' ? '' : next);
                setPage(1);
              }}
              className="max-w-full flex-wrap"
            >
              <Toggle value="all">
                <Trans message="All" />
              </Toggle>
              {STATUSES.map(item => (
                <Toggle key={item} value={item}>
                  {inquiryStatusMessage(item).message}
                </Toggle>
              ))}
            </ToggleGroup>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Select.Root
                value={serviceId || 'all'}
                onValueChange={value =>
                  applyServiceFilter(value === 'all' ? '' : String(value))
                }
              >
                <Select.Trigger
                  id="inquiry-service-filter"
                  aria-label={trans(message('Filter by service'))}
                  className="h-9 w-full sm:w-60"
                >
                  <Select.Value>
                    {serviceId
                      ? (services.find(
                          service => String(service.id) === serviceId,
                        )?.title ?? trans(message('All services')))
                      : trans(message('All services'))}
                  </Select.Value>
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="all">
                    {trans(message('All services'))}
                  </Select.Item>
                  {services.map(service => (
                    <Select.Item key={service.id} value={String(service.id)}>
                      {service.title}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>

              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="shrink-0"
                >
                  <XIcon data-icon="inline-start" aria-hidden="true" />
                  <Trans message="Clear" />
                </Button>
              )}
            </div>
          </DashboardLayout.SectionContentHeader>

          <Card.Root size="sm" className="min-w-0">
            <Card.Header className="border-b border-border">
              <Card.Title>
                <Trans message="Client inquiries" />
              </Card.Title>
              <Card.Description>
                <Trans message="Messages and quote requests submitted through your service pages." />
              </Card.Description>
              {!loading && totalCount > 0 && (
                <Card.Action>
                  <Badge variant="secondary" className="tabular-nums">
                    <Trans
                      message=":count inquiries"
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
                        <Table.Head className="ps-4">
                          <Trans message="Client" />
                        </Table.Head>
                        <Table.Head>
                          <Trans message="Service & message" />
                        </Table.Head>
                        <Table.Head className="text-center">
                          <Trans message="Status" />
                        </Table.Head>
                        <Table.Head className="hidden sm:table-cell">
                          <Trans message="Received" />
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
                        <LoadingRows colSpan={5} />
                      ) : inquiries.length ? (
                        inquiries.map(inquiry => (
                          <Table.Row key={inquiry.id}>
                            <Table.Cell className="max-w-44 ps-4 whitespace-normal sm:max-w-56">
                              <div className="flex items-center gap-2">
                                {inquiry.read_at == null && (
                                  <span
                                    role="img"
                                    aria-label={trans({
                                      message: 'Unread inquiry',
                                    })}
                                    className="size-2 shrink-0 rounded-full bg-primary"
                                  />
                                )}
                                <span className="truncate font-medium text-foreground">
                                  {inquiry.name}
                                </span>
                              </div>
                              <span className="block truncate text-xs text-muted-foreground">
                                {inquiry.email}
                              </span>
                            </Table.Cell>
                            <Table.Cell className="max-w-48 whitespace-normal sm:max-w-xs lg:max-w-md">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-medium text-foreground">
                                  {inquiry.service?.title ?? '—'}
                                </span>
                                {inquiry.package && (
                                  <Badge
                                    variant="secondary"
                                    className="shrink-0"
                                  >
                                    {inquiry.package.name}
                                  </Badge>
                                )}
                              </div>
                              <span className="block truncate text-xs text-muted-foreground">
                                {inquiry.message}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground sm:hidden">
                                <FormattedDate
                                  date={inquiry.created_at}
                                  preset="short"
                                />
                              </span>
                            </Table.Cell>
                            <Table.Cell className="text-center">
                              <Badge variant={inquiryStatusVariant(inquiry.status)}>
                                {inquiryStatusMessage(inquiry.status).message}
                              </Badge>
                            </Table.Cell>
                            <Table.Cell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                              <FormattedDate
                                date={inquiry.created_at}
                                preset="short"
                              />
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
                                        message: 'View inquiry details',
                                      })}
                                      onClick={() => selectInquiry(inquiry.id)}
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
                          <Table.Cell colSpan={5} className="whitespace-normal">
                            <Empty.Root className="rounded-none border-none py-8">
                              <Empty.Header>
                                <Empty.Media variant="icon">
                                  <InboxIcon aria-hidden="true" />
                                </Empty.Media>
                                <Empty.Title>
                                  {hasFilters ? (
                                    <Trans message="No matching inquiries" />
                                  ) : (
                                    <Trans message="No inquiries yet" />
                                  )}
                                </Empty.Title>
                                <Empty.Description>
                                  {hasFilters ? (
                                    <Trans message="Try clearing your service or status filter." />
                                  ) : (
                                    <Trans message="When someone asks about a service, their message appears here." />
                                  )}
                                </Empty.Description>
                              </Empty.Header>
                              {hasFilters && (
                                <Empty.Content>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={clearFilters}
                                  >
                                    <Trans message="Clear filters" />
                                  </Button>
                                </Empty.Content>
                              )}
                            </Empty.Root>
                          </Table.Cell>
                        </Table.Row>
                      )}
                    </Table.Body>
                  </Table.Root>
                </div>
              </Tooltip.Provider>
            </Card.Content>

            {meta && meta.last_page > 1 && (
              <Card.Footer className="justify-between gap-3 border-t border-border">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(current => Math.max(1, current - 1))}
                >
                  <Trans message="Previous" />
                </Button>
                <span className="text-xs text-muted-foreground tabular-nums">
                  <Trans
                    message="Page :page of :last"
                    values={{page: meta.current_page, last: meta.last_page}}
                  />
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= meta.last_page}
                  onClick={() => setPage(current => current + 1)}
                >
                  <Trans message="Next" />
                </Button>
              </Card.Footer>
            )}
          </Card.Root>
        </div>
      </DashboardLayout.SectionContent>

      <Dialog.Root
        open={!!selectedId}
        onOpenChange={open => {
          if (!open) {
            selectInquiry();
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content className="sm:max-w-md">
            <Dialog.Header>
              <div className="flex items-center justify-between gap-3 pe-8">
                <Dialog.Title>
                  <MailIcon
                    className="text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Trans message="Client inquiry" />
                </Dialog.Title>
                {selected && !detailLoading && (
                  <Badge variant={inquiryStatusVariant(selected.status)}>
                    {inquiryStatusMessage(selected.status).message}
                  </Badge>
                )}
              </div>
              <Dialog.Description className="sr-only">
                {selected?.service?.title ?? (
                  <Trans message="Service inquiry details" />
                )}
              </Dialog.Description>
            </Dialog.Header>

            <Separator />

            <Dialog.Body className="flex flex-col gap-4 text-sm">
              {detailLoading ? (
                <Skeleton className="h-44 w-full" />
              ) : selected ? (
                <>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      <Trans message="Service" />
                    </span>
                    <h3 className="text-base leading-snug font-semibold tracking-tight text-foreground">
                      {selected.service?.title ?? (
                        <Trans message="Service inquiry" />
                      )}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <PackageIcon
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        {selected.package ? (
                          <Trans
                            message=":package package"
                            values={{package: selected.package.name}}
                          />
                        ) : (
                          <Trans message="Direct inquiry" />
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <CalendarDaysIcon
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <FormattedDate
                          date={selected.created_at}
                          preset="timestamp"
                        />
                      </span>
                    </div>
                  </div>

                  <Separator />

                  <div className="flex flex-col gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      <Trans message="Client" />
                    </span>
                    <div className="flex items-center gap-2.5">
                      <Avatar.Root size="sm">
                        <Avatar.ColorFallback>{selected.name}</Avatar.ColorFallback>
                      </Avatar.Root>
                      <p className="truncate font-medium text-foreground">
                        {selected.name}
                      </p>
                    </div>
                    <dl className="flex flex-col gap-2 text-sm">
                      <div className="flex items-center gap-2.5">
                        <MailIcon
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <dt className="sr-only">
                          <Trans message="Email" />
                        </dt>
                        <dd className="min-w-0">
                          <a
                            href={`mailto:${selected.email}`}
                            className="block truncate text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
                          >
                            {selected.email}
                          </a>
                        </dd>
                      </div>
                      {selected.phone && (
                        <div className="flex items-center gap-2.5">
                          <PhoneIcon
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <dt className="sr-only">
                            <Trans message="Phone" />
                          </dt>
                          <dd>
                            <a
                              href={`tel:${selected.phone}`}
                              className="text-foreground tabular-nums underline-offset-4 transition-colors hover:text-primary hover:underline"
                            >
                              {selected.phone}
                            </a>
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  <Separator />

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-muted-foreground">
                      <Trans message="Message" />
                    </span>
                    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground">
                      {selected.message}
                    </p>
                  </div>

                  {!!selected.question_answers?.length && (
                    <>
                      <Separator />
                      <section
                        className="flex min-w-0 flex-col gap-2.5"
                        aria-label={trans({message: 'Buyer answers'})}
                      >
                        <h4 className="text-xs font-medium text-muted-foreground">
                          <Trans message="Buyer answers" />
                        </h4>
                        <dl className="flex flex-col gap-2.5">
                          {selected.question_answers.map((item, index) => (
                            <div
                              key={index}
                              className="flex min-w-0 flex-col gap-0.5"
                            >
                              <dt className="break-words text-sm font-medium text-foreground">
                                {item.question}
                              </dt>
                              <dd className="break-words whitespace-pre-wrap text-sm text-muted-foreground">
                                {item.answer}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    </>
                  )}

                  <Separator />

                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-muted-foreground">
                        <Trans message="Status" />
                      </span>
                      <Select.Root
                        value={selected.status}
                        onValueChange={value =>
                          void updateStatus(value as InquiryStatus)
                        }
                      >
                        <Select.Trigger
                          aria-label={trans({message: 'Update inquiry status'})}
                          disabled={saving}
                          className="h-8 w-40"
                        >
                          <Select.Value>
                            {inquiryStatusMessage(selected.status).message}
                          </Select.Value>
                        </Select.Trigger>
                        <Select.Content>
                          {STATUSES.map(statusOption => (
                            <Select.Item key={statusOption} value={statusOption}>
                              {inquiryStatusMessage(statusOption).message}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select.Root>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <Button
                        nativeButton={false}
                        render={<a href={`mailto:${selected.email}`} />}
                        className="w-full"
                      >
                        <MailIcon
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        <Trans message="Reply by email" />
                      </Button>
                      <Button
                        variant="outline"
                        color="danger"
                        className="w-full"
                        onClick={() => setDeleteOpen(true)}
                      >
                        <Trash2Icon
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        <Trans message="Delete" />
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <p role="status"><Trans message="This inquiry is unavailable." /></p>
              )}
            </Dialog.Body>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <AlertDialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop />
          <AlertDialog.Content size="sm">
            <AlertDialog.Header>
              <AlertDialog.Media className="bg-destructive/10 text-destructive">
                <Trash2Icon />
              </AlertDialog.Media>
              <AlertDialog.Title>
                <Trans message="Delete this inquiry?" />
              </AlertDialog.Title>
              <AlertDialog.Description>
                <Trans message="This removes the message permanently." />
              </AlertDialog.Description>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <AlertDialog.Cancel disabled={saving}>
                <Trans message="Cancel" />
              </AlertDialog.Cancel>
              <AlertDialog.Action
                color="danger"
                disabled={saving}
                onClick={() => void remove()}
              >
                <Trans message="Delete inquiry" />
              </AlertDialog.Action>
            </AlertDialog.Footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </DashboardLayout.MainSection>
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
