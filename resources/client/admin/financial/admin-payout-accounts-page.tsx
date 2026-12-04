import {useSearchParams} from 'react-router';
import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Input} from '@shadcn/forms/input/input';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Spinner} from '@shadcn/spinner/spinner';
import {Table} from '@shadcn/table/table';
import {Trans} from '@ui/i18n/trans';
import {CheckIcon, RefreshCwIcon, XIcon} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';

type PayoutAccount = {
  id: number;
  account_holder: string;
  display_label?: string;
  masked_account_number?: string;
  bank_code?: string;
  status: string;
  review_version: number;
  creator?: {id: number; name: string; email: string};
};

type StatusFilter = 'all' | 'pending' | 'active' | 'rejected';

export function Component() {
  const [params, setParams] = useSearchParams();
  const account = params.get('account');
  const accountId = account && /^[1-9][0-9]*$/.test(account) ? account : undefined;
  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<PayoutAccount | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [error, setError] = useState<string>();
  const [query, setQuery] = useState(() => params.get('search') ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 300);
    return () => window.clearTimeout(handle);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiClient.get('/api/v1/admin/financial/payout-accounts', {
        params: accountId ? {account: accountId} : {
          page,
          status: filter === 'all' ? undefined : filter,
          search: debouncedQuery || undefined,
        },
      });
      setAccounts(response.data.data ?? []);
      setLastPage(response.data.meta?.last_page ?? 1);
      setError(undefined);
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [page, filter, debouncedQuery, accountId]);

  useEffect(() => { void load(); }, [load]);

  const review = async (account: PayoutAccount, decision: 'approve' | 'reject', reason?: string) => {
    if (busyId !== null) return;
    setBusyId(account.id);
    try {
      await apiClient.post(
        '/api/v1/admin/financial/payout-accounts/' + account.id + '/review',
        {
          decision,
          review_version: account.review_version,
          creator_rejection_reason: reason,
        },
      );
      setRejecting(null);
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle><Trans message="Payout accounts" /></DashboardLayout.SectionTitle>
      </DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5">
          <p className="text-sm text-muted-foreground">
            <Trans message="Review creator bank and mobile-wallet destinations before they can receive Chapa withdrawals. Edited accounts require approval again." />
          </p>
          {error && !rejecting && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Card.Root>
            <Card.Header className="gap-3">
              <Card.Title><Trans message="Creator payout accounts" /></Card.Title>
              <Card.Description>
                <Trans message="Account approval and withdrawal approval are separate. Review the account holder and masked destination before approving." />
              </Card.Description>
              {accountId && (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-fit"
                  onClick={() => {
                    setParams(current => {
                      const next = new URLSearchParams(current);
                      next.delete('account');
                      return next;
                    });
                    setPage(1);
                  }}
                >
                  <Trans message="Show all payout accounts" />
                </Button>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Input
                  className="min-w-44 flex-1"
                  aria-label="Search payout accounts"
                  placeholder="Search creator or account"
                  value={query}
                  onChange={event => { setQuery(event.target.value); setPage(1); }}
                />
                <div className="flex flex-wrap gap-1" role="group" aria-label="Filter account status">
                  {(['all', 'pending', 'active', 'rejected'] as const).map(status => (
                    <Button
                      key={status}
                      size="sm"
                      variant={filter === status ? 'default' : 'outline'}
                      onClick={() => { setFilter(status); setPage(1); }}
                    >
                      {status === 'all' ? <Trans message="All" /> :
                        status === 'pending' ? <Trans message="Pending" /> :
                        status === 'active' ? <Trans message="Approved" /> :
                        <Trans message="Rejected" />}
                    </Button>
                  ))}
                </div>
                <Button size="sm" variant="outline" disabled={loading} onClick={() => void load()}>
                  <RefreshCwIcon aria-hidden="true" /><Trans message="Refresh" />
                </Button>
              </div>
            </Card.Header>
            <Card.Content>
              {loading ? (
                <div className="flex justify-center py-10" role="status"><Spinner /></div>
              ) : (
                <div className="overflow-x-auto">
                  <Table.Root>
                    <Table.Header>
                      <Table.Row>
                        <Table.Head><Trans message="Creator" /></Table.Head>
                        <Table.Head><Trans message="Destination" /></Table.Head>
                        <Table.Head><Trans message="Status" /></Table.Head>
                        <Table.Head><Trans message="Actions" /></Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {accounts.map(account => (
                        <Table.Row key={account.id}>
                          <Table.Cell>
                            <p className="font-medium">{account.creator?.name ?? account.account_holder}</p>
                            {account.creator?.email && <p className="text-xs text-muted-foreground">{account.creator.email}</p>}
                          </Table.Cell>
                          <Table.Cell>
                            <p className="font-medium">{account.display_label ?? account.bank_code ?? 'Account'}</p>
                            <p className="text-xs text-muted-foreground">{account.account_holder}</p>
                            <p className="font-mono text-xs text-muted-foreground">{account.masked_account_number ?? '••••'}</p>
                          </Table.Cell>
                          <Table.Cell>
                            <Badge variant={account.status === 'active' ? 'positive' : 'outline'}>
                              {account.status.replaceAll('_', ' ')}
                            </Badge>
                          </Table.Cell>
                          <Table.Cell>
                            <div className="flex flex-wrap gap-2">
                              {account.status !== 'active' && (
                                <Button size="sm" disabled={busyId !== null} onClick={() => void review(account, 'approve')}>
                                  <CheckIcon aria-hidden="true" /><Trans message="Approve" />
                                </Button>
                              )}
                              {account.status !== 'rejected' && (
                                <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => {
                                  setError(undefined);
                                  setRejectionReason('');
                                  setRejecting(account);
                                }}>
                                  <XIcon aria-hidden="true" /><Trans message="Reject" />
                                </Button>
                              )}
                            </div>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                      {accounts.length === 0 && (
                        <Table.Row>
                          <Table.Cell colSpan={4} className="py-8 text-center text-muted-foreground">
                            <Trans message="No seller payout accounts to review." />
                          </Table.Cell>
                        </Table.Row>
                      )}
                    </Table.Body>
                  </Table.Root>
                  <div className="flex items-center justify-between gap-3 border-t pt-4 text-sm text-muted-foreground">
                    <span><Trans message="Page" /> {page} / {lastPage}</span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(current => current - 1)}><Trans message="Previous" /></Button>
                      <Button size="sm" variant="outline" disabled={page >= lastPage || loading} onClick={() => setPage(current => current + 1)}><Trans message="Next" /></Button>
                    </div>
                  </div>
                </div>
              )}
            </Card.Content>
          </Card.Root>
          <Dialog.Root open={rejecting !== null} onOpenChange={open => {
            if (!open && busyId === null) setRejecting(null);
          }}>
            <Dialog.Portal>
              <Dialog.Backdrop />
              <Dialog.Content className="gap-4 sm:max-w-md">
                <Dialog.Header>
                  <Dialog.Title><Trans message="Reject payout account" /></Dialog.Title>
                  <Dialog.Description>
                    <Trans message="Tell the creator what to update. The reason appears in their payout account settings." />
                  </Dialog.Description>
                </Dialog.Header>
                <label className="flex flex-col gap-2 text-sm">
                  <Trans message="Reason (optional)" />
                  <Textarea
                    value={rejectionReason}
                    onChange={event => setRejectionReason(event.target.value)}
                    disabled={busyId !== null}
                    maxLength={500}
                    rows={3}
                  />
                </label>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Dialog.Footer>
                  <Button variant="outline" disabled={busyId !== null} onClick={() => setRejecting(null)}>
                    <Trans message="Cancel" />
                  </Button>
                  <Button color="danger" disabled={busyId !== null} onClick={() => {
                    if (rejecting) void review(rejecting, 'reject', rejectionReason.trim() || undefined);
                  }}>
                    <Trans message="Reject account" />
                  </Button>
                </Dialog.Footer>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
}
