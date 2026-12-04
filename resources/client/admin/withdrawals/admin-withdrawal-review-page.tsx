import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Spinner} from '@shadcn/spinner/spinner';
import {Table} from '@shadcn/table/table';
import {Trans} from '@ui/i18n/trans';
import {formatMoney} from '@ui/i18n/format-money';
import {
  ArrowLeftIcon,
  BanIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  SendIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {Link, useParams} from 'react-router';
import {PayoutMonitoringCard, type PayoutMonitoring} from './payout-monitoring-card';
import {formatPayoutDate as formatDate, payoutActivityLabel, type SettlementAmounts} from '@app/dashboard/digital-products/payout-presentation';

export type PayoutStatus =
  | 'requested'
  | 'processing'
  | 'paid'
  | 'rejected'
  | 'cancelled';

export type PayoutIntent = {
  id: number;
  merchant_reference: string;
  status: string;
  provider_status?: string | null;
  chapa_reference?: string | null;
  verified_at?: string | null;
  last_error?: string | null;
};

export type Payout = {
  id: number;
  amount_cents: number;
  currency: string;
  status: PayoutStatus;
  account_holder_snapshot?: string | null;
  bank_code_snapshot?: string | null;
  masked_destination?: string | null;
  payout_method_label?: string | null;
  withdrawal_method_name?: string | null;
  payout_destination?: string | null;
  transfer_reference?: string | null;
  admin_notes?: string | null;
  rejection_reason?: string | null;
  created_at?: string;
  processing_at?: string | null;
  paid_at?: string | null;
  rejected_at?: string | null;
  cancelled_at?: string | null;
  creator?: {id: number; name: string; email: string};
  processor?: {id: number; name: string} | null;
  withdrawal_method?: {
    id?: number;
    name?: string;
    code?: string;
    destination_label?: string | null;
    instructions?: string | null;
    minimum_amount_cents?: number | null;
    maximum_amount_cents?: number | null;
  } | null;
  payoutMethod?: {
    id?: number;
    type?: string;
    account_holder?: string | null;
    display_label?: string | null;
  } | null;
  latest_payout_intent?: PayoutIntent | null;
  payout_monitoring?: PayoutMonitoring | null;
  settlement_amounts?: SettlementAmounts | null;
  admin_step_up_required?: boolean;
  payout_mode?: {
    mode: 'test' | 'live' | 'unconfigured';
    enabled: boolean;
    approval_configured: boolean;
    test_only: boolean;
  };
  activities?: {
    id: number | string;
    action: string;
    note?: string | null;
    created_at?: string;
    actor?: {name: string} | null;
  }[];
};

const statusLabels: Record<PayoutStatus, string> = {
  requested: 'Requested',
  processing: 'Processing',
  paid: 'Paid',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

function useAdminWithdrawalReview(withdrawalId?: string) {
  const [payout, setPayout] = useState<Payout | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState<string>();
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'pending' | 'failed'>('success');
  const [rejectOpen, setRejectOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(`/api/v1/admin/withdrawals/${withdrawalId}/review`);
      setPayout(res.data.data);
      setError(undefined);
    } catch {
      setError('Unable to load withdrawal request.');
    } finally {
      setLoading(false);
    }
  }, [withdrawalId]);

  useEffect(() => {
    void load();
  }, [load]);

  const mutate = async (fn: () => Promise<string | {message: string; tone: 'success' | 'pending' | 'failed'}>) => {
    setSaving(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      const result = await fn();
      setFeedbackTone(typeof result === 'string' ? 'success' : result.tone);
      setSuccess(typeof result === 'string' ? result : result.message);
      await load();
      return true;
    } catch (e: unknown) {
      setError(getApiErrorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = () =>
    mutate(async () => {
      await apiClient.post(`/api/v1/admin/withdrawals/${payout!.id}/review`, {status: 'processing'});
      return 'Withdrawal approved and moved to processing.';
    });

  const handleSubmitTransfer = (adminPassword?: string) =>
    mutate(async () => {
      const url = `/api/v1/admin/withdrawals/${payout!.id}/submit-transfer`;
      const body = adminPassword === undefined ? undefined : {
        admin_password: adminPassword,
        confirmation_id: payout!.id,
        confirmation_amount_cents: payout!.amount_cents,
        confirmation_currency: payout!.currency,
        confirmation_destination_label: payout!.payout_method_label ?? '',
      };
      const res = body ? await apiClient.post(url, body) : await apiClient.post(url);
      const status = res.data.data?.latest_payout_intent?.status;
      return {
        message: res.data.message || 'Transfer submission checked. Verify settlement before marking paid.',
        tone: status === 'failed' ? 'failed' : 'pending',
      };
    });

  const handleVerifySettlement = () =>
    mutate(async () => {
      const res = await apiClient.post(`/api/v1/admin/withdrawals/${payout!.id}/verify-settlement`);
      const status = res.data.intent_status;
      return {
        message: res.data.message || 'Settlement status checked.',
        tone: status === 'successful' ? 'success' : status === 'failed' ? 'failed' : 'pending',
      };
    });

  const handleManualPaid = (ref: string, note?: string) =>
    mutate(async () => {
      await apiClient.post(`/api/v1/admin/withdrawals/${payout!.id}/review`, {
        status: 'paid',
        transfer_reference: ref,
        note,
      });
      return 'Withdrawal marked as paid.';
    });

  const handleRejectConfirm = (reason: string, note?: string) =>
    mutate(async () => {
      await apiClient.post(`/api/v1/admin/withdrawals/${payout!.id}/review`, {
        status: 'rejected',
        reason,
        note,
      });
      setRejectOpen(false);
      return 'Withdrawal request rejected.';
    });

  return {
    payout,
    reload: load,
    loading,
    saving,
    error,
    success,
    feedbackTone,
    rejectOpen,
    setRejectOpen,
    handleApprove,
    handleSubmitTransfer,
    handleVerifySettlement,
    handleManualPaid,
    handleRejectConfirm,
  };
}

export function Component() {
  const {withdrawalId} = useParams();
  const state = useAdminWithdrawalReview(withdrawalId);
  const [stepUpOpen, setStepUpOpen] = useState(false);

  if (state.loading) {
    return (
      <DashboardLayout.MainSection>
        <div className="flex h-64 items-center justify-center">
          <Spinner className="size-8" />
        </div>
      </DashboardLayout.MainSection>
    );
  }

  if (!state.payout) {
    return (
      <DashboardLayout.MainSection>
        <DashboardLayout.SectionHeader>
          <DashboardLayout.SidebarToggle />
          <DashboardLayout.SectionTitle>
            <Trans message="Withdrawal review" />
          </DashboardLayout.SectionTitle>
          <Button variant="outline" nativeButton={false} render={<Link to="/admin/withdrawals" />}>
            <ArrowLeftIcon aria-hidden="true" />
            <Trans message="Withdrawals" />
          </Button>
        </DashboardLayout.SectionHeader>
        <DashboardLayout.SectionContent className="p-4">
          <div className="mx-auto flex max-w-3xl flex-col items-start gap-4 py-8">
            <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
              <CircleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
              {state.error ?? <Trans message="Withdrawal request was not found." />}
            </p>
            <Button variant="outline" onClick={() => void state.reload()}>
              <Trans message="Try again" />
            </Button>
          </div>
        </DashboardLayout.SectionContent>
      </DashboardLayout.MainSection>
    );
  }

  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <div className="flex-1 min-w-0">
          <DashboardLayout.SectionTitle><Trans message="Withdrawal review" /></DashboardLayout.SectionTitle>
          <p className="mt-0.5 text-sm text-muted-foreground">
            <Trans message="Withdrawal request #:id" values={{id: state.payout.id}} />
          </p>
        </div>
        <Button variant="outline" nativeButton={false} render={<Link to="/admin/withdrawals" />}>
          <ArrowLeftIcon />
          <Trans message="Withdrawals" />
        </Button>
      </DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl space-y-6 py-6">
          {state.error && (
            <div role="alert" className="flex items-center gap-2 rounded-input border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              <CircleAlertIcon className="size-4 shrink-0" />
              <span>{state.error}</span>
            </div>
          )}
          {state.success && (
            <div role={state.feedbackTone === 'failed' ? 'alert' : 'status'} className={`flex items-center gap-2 rounded-input border p-3 text-sm ${state.feedbackTone === 'failed' ? 'border-destructive/40 bg-destructive/5 text-destructive' : state.feedbackTone === 'success' ? 'border-positive/40 bg-positive/5 text-positive' : 'border-muted bg-muted/20 text-muted-foreground'}`}>
              {state.feedbackTone === 'success' ? <CheckCircle2Icon className="size-4 shrink-0" /> : <CircleAlertIcon className="size-4 shrink-0" />}
              <span>{state.success}</span>
            </div>
          )}
          <WithdrawalDetailsCard payout={state.payout} />
          <WithdrawalWorkflowCard
            payout={state.payout}
            saving={state.saving}
            onApprove={() => void state.handleApprove()}
            onSubmitTransfer={() => state.payout?.admin_step_up_required ? setStepUpOpen(true) : void state.handleSubmitTransfer()}
            onVerifySettlement={() => void state.handleVerifySettlement()}
            onOpenReject={() => state.setRejectOpen(true)}
            onManualPaid={(ref, note) => void state.handleManualPaid(ref, note)}
          />
          {state.payout.payout_monitoring && <PayoutMonitoringCard monitoring={state.payout.payout_monitoring} />}
          {state.payout.activities && state.payout.activities.length > 0 && (
            <WithdrawalActivityCard activities={state.payout.activities} />
          )}
          <RejectWithdrawalDialog
            open={state.rejectOpen}
            onOpenChange={state.setRejectOpen}
            onConfirm={async (reason, note) => { await state.handleRejectConfirm(reason, note); }}
            saving={state.saving}
          />
          <TransferStepUpDialog
            open={stepUpOpen}
            onOpenChange={setStepUpOpen}
            payout={state.payout}
            saving={state.saving}
            onConfirm={state.handleSubmitTransfer}
          />
        </div>
      </DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
}

function WithdrawalDetailsCard({payout}: {payout: Payout}) {
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title><Trans message="Withdrawal details" /></Card.Title>
        <Card.Description><StatusBadge status={payout.status} /></Card.Description>
      </Card.Header>
      <Card.Content>
        <Table.Root>
          <Table.Body>
            <Table.Row>
              <Table.Cell className="w-48 text-muted-foreground"><Trans message="ID" /></Table.Cell>
              <Table.Cell className="font-mono">#{payout.id}</Table.Cell>
            </Table.Row>
            <Table.Row>
              <Table.Cell className="text-muted-foreground"><Trans message="Creator" /></Table.Cell>
              <Table.Cell>
                {payout.creator?.name ?? '—'}
                {payout.creator?.email && (
                  <span className="ml-2 text-sm text-muted-foreground">({payout.creator.email})</span>
                )}
              </Table.Cell>
            </Table.Row>
            <Table.Row>
              <Table.Cell className="text-muted-foreground"><Trans message="Account holder" /></Table.Cell>
              <Table.Cell className="font-medium">
                {payout.account_holder_snapshot ?? payout.payoutMethod?.account_holder ?? '—'}
              </Table.Cell>
            </Table.Row>
            <Table.Row>
              <Table.Cell className="text-muted-foreground"><Trans message="Requested amount" /></Table.Cell>
              <Table.Cell className="font-semibold">{formatMoney(payout.amount_cents, payout.currency)}</Table.Cell>
            </Table.Row>
            {payout.settlement_amounts && (
              <>
                <Table.Row>
                  <Table.Cell className="text-muted-foreground"><Trans message="Chapa processing fee" /></Table.Cell>
                  <Table.Cell>{formatMoney(payout.settlement_amounts.charge_cents, payout.currency)}</Table.Cell>
                </Table.Row>
                <Table.Row>
                  <Table.Cell className="text-muted-foreground"><Trans message="Net amount paid" /></Table.Cell>
                  <Table.Cell className="font-semibold">{formatMoney(payout.settlement_amounts.net_amount_cents, payout.currency)}</Table.Cell>
                </Table.Row>
              </>
            )}
            <Table.Row>
              <Table.Cell className="text-muted-foreground"><Trans message="Withdrawal method" /></Table.Cell>
              <Table.Cell>
                {payout.payout_method_label ?? payout.withdrawal_method_name ?? <Trans message="Not specified" />}
                {payout.bank_code_snapshot && (
                  <span className="ml-2 font-mono text-xs uppercase text-muted-foreground">({payout.bank_code_snapshot})</span>
                )}
              </Table.Cell>
            </Table.Row>
            <Table.Row>
              <Table.Cell className="text-muted-foreground"><Trans message="Payout destination" /></Table.Cell>
              <Table.Cell className="font-mono text-sm break-all">
                {payout.payout_destination ?? payout.masked_destination ?? '—'}
              </Table.Cell>
            </Table.Row>
            <Table.Row>
              <Table.Cell className="text-muted-foreground"><Trans message="Requested at" /></Table.Cell>
              <Table.Cell>{formatDate(payout.created_at)}</Table.Cell>
            </Table.Row>
            {payout.processing_at && (
              <Table.Row>
                <Table.Cell className="text-muted-foreground"><Trans message="Processed at" /></Table.Cell>
                <Table.Cell>{formatDate(payout.processing_at)}</Table.Cell>
              </Table.Row>
            )}
            {payout.paid_at && (
              <Table.Row>
                <Table.Cell className="text-muted-foreground"><Trans message="Paid at" /></Table.Cell>
                <Table.Cell>{formatDate(payout.paid_at)}</Table.Cell>
              </Table.Row>
            )}
            {payout.transfer_reference && (
              <Table.Row>
                <Table.Cell className="text-muted-foreground"><Trans message="Transfer reference" /></Table.Cell>
                <Table.Cell className="font-mono">{payout.transfer_reference}</Table.Cell>
              </Table.Row>
            )}
            {payout.rejection_reason && (
              <Table.Row>
                <Table.Cell className="text-muted-foreground"><Trans message="Rejection reason" /></Table.Cell>
                <Table.Cell className="text-destructive">{payout.rejection_reason}</Table.Cell>
              </Table.Row>
            )}
            {payout.latest_payout_intent && (
              <Table.Row>
                <Table.Cell className="text-muted-foreground"><Trans message="Chapa payout intent" /></Table.Cell>
                <Table.Cell className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs">{payout.latest_payout_intent.merchant_reference}</span>
                    <Badge variant={payout.latest_payout_intent.status === 'success' || payout.latest_payout_intent.status === 'successful' ? 'positive' : payout.latest_payout_intent.status === 'failed' ? 'destructive' : 'outline'}>
                      {payout.latest_payout_intent.status}
                    </Badge>
                    {payout.latest_payout_intent.provider_status && (
                      <Badge variant="outline" className="font-mono text-[10px] uppercase">
                        Chapa: {payout.latest_payout_intent.provider_status}
                      </Badge>
                    )}
                  </div>
                  {payout.latest_payout_intent.chapa_reference && (
                    <p className="font-mono text-xs text-muted-foreground">Chapa ref: {payout.latest_payout_intent.chapa_reference}</p>
                  )}
                  {payout.latest_payout_intent.verified_at && (
                    <p className="text-xs text-muted-foreground"><Trans message="Last verified:" /> {formatDate(payout.latest_payout_intent.verified_at)}</p>
                  )}
                  {payout.latest_payout_intent.last_error && (
                    <p className="text-xs text-destructive">Error: {payout.latest_payout_intent.last_error}</p>
                  )}
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>
      </Card.Content>
    </Card.Root>
  );
}

function WithdrawalWorkflowCard({
  payout,
  saving,
  onApprove,
  onSubmitTransfer,
  onVerifySettlement,
  onOpenReject,
  onManualPaid,
}: {
  payout: Payout;
  saving: boolean;
  onApprove: () => void;
  onSubmitTransfer: () => void;
  onVerifySettlement: () => void;
  onOpenReject: () => void;
  onManualPaid: (ref: string, note?: string) => void;
}) {
  const isFinal = ['paid', 'rejected', 'cancelled'].includes(payout.status);

  if (isFinal) {
    return (
      <Card.Root>
        <Card.Header>
          <Card.Title><Trans message="Lifecycle status" /></Card.Title>
          <Card.Description>
            {payout.status === 'paid' && <Trans message="This withdrawal was settled and marked as paid." />}
            {payout.status === 'rejected' && <Trans message="This withdrawal was rejected and reserved funds returned to creator." />}
            {payout.status === 'cancelled' && <Trans message="This withdrawal was cancelled." />}
          </Card.Description>
        </Card.Header>
      </Card.Root>
    );
  }

  return (
    <Card.Root>
      <Card.Header>
        <Card.Title><Trans message="3-Stage Settlement Operations" /></Card.Title>
        <Card.Description><Trans message="Approve request, submit automated disbursement via Chapa, and verify settlement." /></Card.Description>
      </Card.Header>
      <Card.Content className="space-y-5">
        <Stage1Section payout={payout} saving={saving} onApprove={onApprove} onOpenReject={onOpenReject} />
        <Stage2Section payout={payout} saving={saving} onSubmitTransfer={onSubmitTransfer} />
        <Stage3Section payout={payout} saving={saving} onVerifySettlement={onVerifySettlement} onManualPaid={onManualPaid} />
      </Card.Content>
    </Card.Root>
  );
}

function Stage1Section({
  payout,
  saving,
  onApprove,
  onOpenReject,
}: {
  payout: Payout;
  saving: boolean;
  onApprove: () => void;
  onOpenReject: () => void;
}) {
  return (
    <div className="rounded-input border p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-semibold text-sm"><Trans message="Stage 1: Approval & Reservation" /></p>
          <p className="text-xs text-muted-foreground"><Trans message="Funds were reserved when the seller requested withdrawal. Approval moves it into Processing." /></p>
        </div>
        {payout.status === 'processing' && <Badge variant="positive"><Trans message="Approved" /></Badge>}
      </div>
      {payout.status === 'requested' && (
        <div className="flex flex-wrap gap-2 pt-2">
          <Button color="primary" disabled={saving} onClick={onApprove}>
            <CheckCircle2Icon />
            <Trans message="Approve & start processing" />
          </Button>
          <Button color="danger" variant="outline" disabled={saving} onClick={onOpenReject}>
            <BanIcon />
            <Trans message="Reject request" />
          </Button>
        </div>
      )}
    </div>
  );
}

function Stage2Section({
  payout,
  saving,
  onSubmitTransfer,
}: {
  payout: Payout;
  saving: boolean;
  onSubmitTransfer: () => void;
}) {
  const intent = payout.latest_payout_intent;
  const isManual = payout.withdrawal_method?.code === 'other';
  const mode = payout.payout_mode;
  const canSubmit = Boolean(mode?.enabled && mode?.approval_configured);
  const intentLabel: Record<string, string> = {
    prepared: 'Prepared',
    submitted: 'Submission unconfirmed',
    provider_pending: intent?.provider_status === 'processing'
      ? 'In progress with bank'
      : intent?.provider_status === 'pending'
      ? 'Queued with Chapa'
      : 'Queued — awaiting settlement',
    successful: 'Settled',
    failed: 'Transfer failed',
  };

  return (
    <div className="rounded-input border p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-sm"><Trans message="Stage 2: Submit Transfer (Chapa v1)" /></p>
          <p className="text-xs text-muted-foreground"><Trans message="Sends a transfer request through the Linket platform Chapa account." /></p>
        </div>
        {intent && (
          <Badge variant={intent.status === 'successful' ? 'positive' : intent.status === 'failed' ? 'destructive' : 'outline'}>
            {intentLabel[intent.status] ?? intent.status.replaceAll('_', ' ')}
          </Badge>
        )}
      </div>
      {mode?.test_only && (
        <p role="status" className="text-xs text-muted-foreground">
          <Trans message="Chapa test mode · simulated transfer, no real money" />
        </p>
      )}
      {mode && (!mode.enabled || !mode.approval_configured) && (
        <p role="alert" className="text-xs text-destructive">
          <Trans message="Chapa payout dispatch is unavailable. Configure test credentials and the transfer approval secret." />
        </p>
      )}
      {payout.status === 'processing' && !intent && !isManual && (
        <Button color="primary" disabled={saving || !canSubmit} onClick={onSubmitTransfer}>
          <SendIcon />
          <Trans message="Submit transfer to Chapa" />
        </Button>
      )}
      {intent?.status === 'submitted' && (
        <p role="status" className="text-xs text-muted-foreground">
          <Trans message="Transfer outcome is uncertain. Do not resubmit; verify the existing Chapa reference." />
        </p>
      )}
      {intent?.status === 'submitted' && intent.last_error && (
        <p className="text-xs text-muted-foreground">{intent.last_error}</p>
      )}
      {intent?.status === 'provider_pending' && (
        <p role="status" className="text-xs text-muted-foreground">
          {intent.provider_status === 'processing' ? (
            <Trans message="Dispatched by Chapa and currently in-flight with beneficiary bank. Verify settlement to confirm." />
          ) : (
            <Trans message="Queued with Chapa for automated disbursement. Verify settlement to check latest status." />
          )}
        </p>
      )}
    </div>
  );
}

function Stage3Section({
  payout,
  saving,
  onVerifySettlement,
  onManualPaid,
}: {
  payout: Payout;
  saving: boolean;
  onVerifySettlement: () => void;
  onManualPaid: (ref: string, note?: string) => void;
}) {
  const [manualRef, setManualRef] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [showManual, setShowManual] = useState(false);
  const status = payout.latest_payout_intent?.status;
  const canVerify = payout.status === 'processing' &&
    (status === 'submitted' || status === 'provider_pending');
  const canSettleManually = payout.status === 'processing' &&
    payout.withdrawal_method?.code === 'other' && !payout.latest_payout_intent;

  return (
    <div className="rounded-input border p-4 space-y-3">
      <div>
        <p className="font-semibold text-sm"><Trans message="Stage 3: Confirm Verified Settlement" /></p>
        <p className="text-xs text-muted-foreground"><Trans message="Only Chapa-confirmed settlement marks a wallet or bank payout paid." /></p>
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-2">
        {canVerify && (
          <Button color="primary" disabled={saving} onClick={onVerifySettlement}>
            <ShieldCheckIcon />
            <Trans message="Verify settlement with Chapa" />
          </Button>
        )}
        {canSettleManually && <Button variant="outline" onClick={() => setShowManual(!showManual)}>
          <Trans message="Record manual settlement" />
        </Button>}
      </div>

      {canVerify && (
        <p className="text-xs text-muted-foreground"><Trans message="Funds remain reserved while settlement is pending. You can recheck the same transfer; do not submit another payout." /></p>
      )}

      {showManual && canSettleManually && (
        <div className="mt-4 rounded-input border border-muted bg-muted/20 p-4 space-y-3">
          <Field.Root>
            <Field.Label><Trans message="Manual transfer reference" /></Field.Label>
            <Input
              value={manualRef}
              onChange={e => setManualRef(e.target.value)}
              placeholder="e.g. CBE-TX-998811 or Telebirr receipt number"
              required
            />
          </Field.Root>
          <Field.Root>
            <Field.Label><Trans message="Internal note (optional)" /></Field.Label>
            <Input
              value={manualNote}
              onChange={e => setManualNote(e.target.value)}
              placeholder="Manual payout notes..."
            />
          </Field.Root>
          <Button
            color="primary"
            disabled={saving || !manualRef.trim()}
            onClick={() => onManualPaid(manualRef.trim(), manualNote.trim() || undefined)}
          >
            <Trans message="Confirm manual settlement" />
          </Button>
        </div>
      )}
    </div>
  );
}

function TransferStepUpDialog({
  open, onOpenChange, payout, saving, onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payout: Payout;
  saving: boolean;
  onConfirm: (password: string) => Promise<boolean>;
}) {
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    if (await onConfirm(password)) {
      setPassword('');
      onOpenChange(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content className="gap-4 rounded-card-sm sm:max-w-md">
          <Dialog.Header>
            <Dialog.Title><Trans message="Confirm Chapa transfer" /></Dialog.Title>
            <Dialog.Description>
              <Trans message="Verify the exact withdrawal and enter your Linket admin password. Never enter a Chapa secret here." />
            </Dialog.Description>
          </Dialog.Header>
          <p className="text-sm font-medium">#{payout.id} · {formatMoney(payout.amount_cents, payout.currency)} · {payout.payout_method_label}</p>
          <form id="chapa-step-up-form" onSubmit={handleSubmit}>
            <Field.Root>
              <Field.Label htmlFor="admin-payout-step-up-password"><Trans message="Linket admin password" /></Field.Label>
              <Input id="admin-payout-step-up-password" type="password" autoComplete="current-password" value={password}
                onChange={e => setPassword(e.target.value)} required />
            </Field.Root>
          </form>
          <Dialog.Footer className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
              <Trans message="Cancel" />
            </Button>
            <Button type="submit" form="chapa-step-up-form" disabled={saving || !password}>
              <Trans message="Confirm and submit transfer" />
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RejectWithdrawalDialog({
  open,
  onOpenChange,
  onConfirm,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string, note?: string) => Promise<void>;
  saving: boolean;
}) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    await onConfirm(reason.trim(), note.trim() || undefined);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content className="gap-4 rounded-card-sm sm:max-w-md">
          <Dialog.Header>
            <Dialog.Title><Trans message="Reject withdrawal request" /></Dialog.Title>
            <Dialog.Description>
              <Trans message="The creator will be notified of this reason and reserved funds will be returned to their balance." />
            </Dialog.Description>
          </Dialog.Header>
          <form id="reject-withdrawal-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field.Root>
              <Field.Label><Trans message="Rejection reason (shown to creator)" /></Field.Label>
              <Textarea
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder="Reason for rejection..."
                rows={3}
                required
              />
            </Field.Root>
            <Field.Root>
              <Field.Label><Trans message="Internal admin note (optional)" /></Field.Label>
              <Textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Audit notes..."
                rows={2}
              />
            </Field.Root>
          </form>
          <Dialog.Footer className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
              <Trans message="Cancel" />
            </Button>
            <Button
              type="submit"
              form="reject-withdrawal-form"
              color="danger"
              disabled={saving || !reason.trim()}
            >
              {saving ? <Trans message="Rejecting..." /> : <Trans message="Confirm rejection" />}
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function WithdrawalActivityCard({
  activities,
}: {
  activities: NonNullable<Payout['activities']>;
}) {
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title><Trans message="Activity timeline" /></Card.Title>
      </Card.Header>
      <Card.Content>
        <div className="space-y-4 border-l pl-4">
          {activities.map(activity => (
            <div key={activity.id} className="relative">
              <div className="absolute top-1 -left-5 size-2 rounded-full bg-primary" />
              <p className="font-medium text-sm">
                <Trans message={payoutActivityLabel(activity.action)} />
                {activity.actor?.name && (
                  <span className="ml-2 text-xs text-muted-foreground">· {activity.actor.name}</span>
                )}
              </p>
              {activity.note && (
                <p className="mt-0.5 text-xs text-muted-foreground">{activity.note}</p>
              )}
              <p className="text-[11px] text-muted-foreground mt-0.5">{formatDate(activity.created_at)}</p>
            </div>
          ))}
        </div>
      </Card.Content>
    </Card.Root>
  );
}

function StatusBadge({status}: {status: PayoutStatus}) {
  const color =
    status === 'paid'
      ? 'positive'
      : status === 'rejected' || status === 'cancelled'
        ? 'destructive'
        : 'outline';
  return (
    <Badge variant={color}>
      <Trans message={statusLabels[status]} />
    </Badge>
  );
}

