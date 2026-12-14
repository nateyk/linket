import {helpdeskQueries} from '@app/dashboard/helpdesk-queries';
import {helpCenterQueries} from '@app/help-center/help-center-queries';
import {HcSearchBar} from '@app/help-center/search/hc-search-bar';
import searchImage from '@app/help-center/search/search.svg';
import {useTicketsPortalPaths} from '@app/help-center/tickets-portal/tickets-portal-paths';
import {ticketsTableColumns} from '@app/help-center/tickets-portal/ticklets-table/tickets-table-columns';
import {PortalSectionLayout} from '@app/digital-products/public/portal-section-layout';
import {
  TicketsTableSearchParams,
  validateTicketsTableSearch,
} from '@app/help-center/tickets-portal/ticklets-table/tickets-table-schema';
import {DataTablePaginationFooter} from '@common/datatable/data-table-pagination-footer';
import {useDatatableSearchParams} from '@common/datatable/filters/utils/use-datatable-search-params';
import {DataTableEmptyStateMessage} from '@common/datatable/page/data-table-emty-state-message';
import {useAuth} from '@common/auth/use-auth';
import {Navbar} from '@common/ui/navigation/navbar/navbar';
import {useNavigate} from '@common/ui/navigation/use-navigate';
import {Table} from '@common/ui/tables/table';
import {useSuspenseQuery} from '@tanstack/react-query';
import {Breadcrumb} from '@ui/breadcrumbs/breadcrumb';
import {BreadcrumbItem} from '@ui/breadcrumbs/breadcrumb-item';
import {LinkButton as PortalButton} from '@shadcn/button/button';
import {Empty} from '@shadcn/empty/empty';
import {Button} from '@ui/buttons/button';
import {TextField} from '@ui/forms/input-field/text-field/text-field';
import {Item} from '@ui/forms/listbox/item';
import {Select} from '@ui/forms/select/select';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {SearchIcon} from '@ui/icons/material/Search';
import {Fragment, useRef} from 'react';
import {Link} from 'react-router';

export function Component() {
  const navigate = useNavigate();
  const paths = useTicketsPortalPaths();

  if (paths.surface === 'portal') {
    return <TicketTable />;
  }

  return (
    <div>
      <Navbar menuPosition="header">
        <HcSearchBar />
      </Navbar>
      <main className="container mx-auto px-6 pb-12">
        <Breadcrumb size="sm" className="mt-8.5 mb-12">
          <BreadcrumbItem onSelected={() => navigate(paths.home)}>
            <Trans message="Help center" />
          </BreadcrumbItem>
          <BreadcrumbItem onSelected={() => navigate(paths.list)}>
            <Trans message="Tickets" />
          </BreadcrumbItem>
        </Breadcrumb>
        <div className="mb-8.5 flex items-start justify-between gap-3">
          <h1 className="text-3xl font-semibold">
            <Trans message="My tickets" />
          </h1>
          <Button
            elementType={Link}
            to={paths.newTicket}
            size="sm"
            variant="outline"
          >
            <Trans message="New ticket" />
          </Button>
        </div>
        <TicketTable />
      </main>
    </div>
  );
}

function TicketTable() {
  const {trans} = useTrans();
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const paths = useTicketsPortalPaths();
  const {searchParams, mergeIntoSearchParams, setSearchQuery, sortDescriptor} =
    useDatatableSearchParams<TicketsTableSearchParams>(
      validateTicketsTableSearch,
    );

  const query = useSuspenseQuery(
    helpCenterQueries.customerConversations.index(searchParams),
  );
  const data = query.data.pagination.data;

  const isFiltering = !!searchParams.query || !!searchParams.statusId;

  const {hasPermission} = useAuth();
  const canCreate = hasPermission('conversations.create');
  const newTicketLink = canCreate ? (
    <PortalButton size="sm" to={paths.newTicket}>
      <Trans message="New ticket" />
    </PortalButton>
  ) : (
    <PortalButton size="sm" to="/myportal?section=orders">
      <Trans message="View order history" />
    </PortalButton>
  );

  if (
    paths.surface === 'portal' &&
    !data.length &&
    !isFiltering &&
    Number(searchParams.page ?? 1) <= 1
  ) {
    return (
      <PortalSectionLayout title={<Trans message="Tickets" />}>
        <Empty.Root className="border border-border bg-card">
          <Empty.Header>
            <Empty.Title>
              <Trans message="You have not created any tickets yet" />
            </Empty.Title>
            <Empty.Description>
              {canCreate ? (
                <Trans message="Create a ticket if you need help with a purchase." />
              ) : (
                <Trans message="This account cannot create tickets. For payment issues, choose Report in your order history." />
              )}
            </Empty.Description>
          </Empty.Header>
          <Empty.Content>{newTicketLink}</Empty.Content>
        </Empty.Root>
      </PortalSectionLayout>
    );
  }

  const content = !data.length ? (
    <StateMessage isFiltering={isFiltering} />
  ) : (
    <Fragment>
      <div className="overflow-x-auto">
        <Table
          className="min-w-[870px]"
          columns={ticketsTableColumns}
          data={data}
          sortDescriptor={sortDescriptor}
          onSortChange={value => mergeIntoSearchParams(value)}
          enableSelection={false}
          onAction={item => navigate(paths.ticket(item.id))}
          cellHeight="h-17.5"
        />
      </div>
      {(query.data?.pagination?.next_page ||
        query.data?.pagination?.prev_page) && (
        <DataTablePaginationFooter
          className="mt-12 w-full"
          query={query}
          onPageChange={page => mergeIntoSearchParams({page})}
        />
      )}
    </Fragment>
  );

  const table = (
    <Fragment>
      <form
        className="mb-8.5 items-end justify-between gap-6 md:flex"
        onSubmit={e => {
          e.preventDefault();
          setSearchQuery(inputRef.current?.value);
        }}
      >
        <TextField
          className="flex-auto max-md:mb-6"
          inputRef={inputRef}
          defaultValue={searchParams.query}
          onBlur={() => setSearchQuery()}
          placeholder={trans(message('Search tickets'))}
          startAdornment={<SearchIcon />}
        />
        <StatusSelect
          value={searchParams.statusId}
          onChange={newValue => mergeIntoSearchParams({statusId: newValue})}
        />
      </form>
      {content}
    </Fragment>
  );
  return paths.surface === 'portal' ? (
    <PortalSectionLayout
      title={<Trans message="Tickets" />}
      headerRightContent={newTicketLink}
    >
      {table}
    </PortalSectionLayout>
  ) : (
    table
  );
}

interface StateMessageProps {
  isFiltering: boolean;
}
function StateMessage({isFiltering}: StateMessageProps) {
  return (
    <DataTableEmptyStateMessage
      isFiltering={isFiltering}
      size="sm"
      className="mt-12"
      image={searchImage}
      title={<Trans message="You have not created any tickets yet" />}
      filteringTitle={
        <Trans message="No tickets match your search query or filters" />
      }
    />
  );
}

interface StatusSelectProps {
  value: string | null;
  onChange: (value: string) => void;
}
function StatusSelect({value = '', onChange}: StatusSelectProps) {
  const query = useSuspenseQuery(helpdeskQueries.statuses.dropdownList('user'));
  return (
    <Select
      className="flex-shrink-0 md:min-w-43"
      selectionMode="single"
      selectedValue={value ?? ''}
      onSelectionChange={newValue => onChange(newValue as string)}
    >
      <Item value="">
        <Trans message="All tickets" />
      </Item>
      {query.data.statuses.map(status => (
        <Item key={status.id} value={`${status.id}`}>
          <Trans message={status.label} />
        </Item>
      ))}
    </Select>
  );
}
