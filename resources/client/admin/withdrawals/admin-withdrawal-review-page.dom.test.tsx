/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {Component as AdminWithdrawalReviewPage} from './admin-withdrawal-review-page';

const mockApiClient = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@common/http/query-client', () => ({
  apiClient: mockApiClient,
}));

vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message, values}: {message: string; values?: Record<string, string | number>}) => {
    let result = message;
    if (values) {
      for (const [k, v] of Object.entries(values)) {
        result = result.replace(`:${k}`, String(v));
      }
    }
    return <span>{result}</span>;
  },
}));

vi.mock('@ui/i18n/format-money', () => ({
  formatMoney: (amountCents: number, currency: string) =>
    `${(amountCents / 100).toFixed(2)} ${currency}`,
}));

vi.mock('react-router', () => ({
  Link: ({to, children, ...props}: any) => <a href={to} {...props}>{children}</a>,
  useParams: () => ({withdrawalId: '123'}),
}));

describe('AdminWithdrawalReviewPage', () => {
  const basePayout = {
    id: 123,
    amount_cents: 50000,
    currency: 'ETB',
    status: 'requested',
    account_holder_snapshot: 'Abebe Bikila Snapshot',
    bank_code_snapshot: 'telebirr',
    masked_destination: '•••• 3344',
    payout_method_label: 'Telebirr (•••• 4321)',
    withdrawal_method_name: 'Telebirr',
    payout_mode: {mode: 'test', enabled: true, approval_configured: true, test_only: true},
    payout_destination: '+251911223344',
    created_at: '2026-11-15T10:00:00Z',
    creator: {id: 42, name: 'Abebe Bikila', email: 'abebe@example.test'},
    activities: [
      {id: 1, action: 'requested', note: 'Creator requested withdrawal', created_at: '2026-11-15T10:00:00Z'},
    ],
  };

  beforeEach(() => {
    mockApiClient.get.mockResolvedValue({data: {data: basePayout}});
    mockApiClient.post.mockResolvedValue({data: {message: 'Action completed successfully.'}});
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const renderPage = () =>
    render(
      <DashboardLayoutContextProvider name="test">
        {() => <AdminWithdrawalReviewPage />}
      </DashboardLayoutContextProvider>,
    );

  it('shows a recoverable error and retry when withdrawal details cannot load', async () => {
    mockApiClient.get.mockRejectedValueOnce(new Error('temporary failure'));
    renderPage();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Try again'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Try again'}));

    await waitFor(() => expect(mockApiClient.get).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Withdrawal request #123')).toBeTruthy();
  });

  it('renders withdrawal request details, creator info, and activity log', async () => {
    renderPage();

    expect(await screen.findByText('Withdrawal request #123')).toBeTruthy();
    expect(screen.getByText('500.00 ETB')).toBeTruthy();
    expect(screen.getByText('Abebe Bikila')).toBeTruthy();
    expect(screen.getByText('Abebe Bikila Snapshot')).toBeTruthy();
    expect(screen.getByText('(telebirr)')).toBeTruthy();
    expect(screen.getByText('+251911223344')).toBeTruthy();
    expect(screen.getByText('Telebirr (•••• 4321)')).toBeTruthy();
    expect(screen.getByText('Activity timeline')).toBeTruthy();
    expect(screen.getByText('Creator requested withdrawal')).toBeTruthy();
  });

  it('renders independently verified fee and net amounts with a readable final timeline', async () => {
    mockApiClient.get.mockResolvedValueOnce({data: {data: {
      ...basePayout,
      status: 'paid',
      amount_cents: 100,
      settlement_amounts: {net_amount_cents: 98, charge_cents: 2},
      activities: [
        {id: 2, action: 'chapa_transfer_submitted', created_at: '2026-11-15T10:00:00Z'},
        {id: 'terminal-paid', action: 'paid', created_at: '2026-11-15T10:01:00Z'},
      ],
    }}});
    renderPage();
    expect(await screen.findByText('Net amount paid')).toBeTruthy();
    expect(screen.getByText('0.98 ETB')).toBeTruthy();
    expect(screen.getByText('0.02 ETB')).toBeTruthy();
    expect(screen.getByText('Transfer submitted')).toBeTruthy();
    expect(screen.getByText('Payment settled')).toBeTruthy();
  });

  it('falls back to payoutMethod account_holder and masked_destination when snapshot or full destination is missing', async () => {
    mockApiClient.get.mockResolvedValueOnce({
      data: {
        data: {
          ...basePayout,
          account_holder_snapshot: null,
          bank_code_snapshot: null,
          payout_destination: null,
          masked_destination: '•••• 9988',
          payoutMethod: {
            account_holder: 'Fallback Method Holder',
          },
        },
      },
    });

    renderPage();

    expect(await screen.findByText('Fallback Method Holder')).toBeTruthy();
    expect(screen.getByText('•••• 9988')).toBeTruthy();
    expect(screen.queryByText('(telebirr)')).toBeNull();
  });

  it('renders dashes when both snapshots and fallback methods or destinations are empty', async () => {
    mockApiClient.get.mockResolvedValueOnce({
      data: {
        data: {
          ...basePayout,
          account_holder_snapshot: null,
          bank_code_snapshot: null,
          payoutMethod: null,
          payout_destination: null,
          masked_destination: null,
        },
      },
    });

    renderPage();

    const dashes = await screen.findAllByText('—');
    expect(dashes.length).toBeGreaterThanOrEqual(2);
  });

  it('renders provider monitoring returned by the protected review endpoint', async () => {
    mockApiClient.get.mockResolvedValueOnce({data: {data: {
      ...basePayout,
      status: 'processing',
      latest_payout_intent: {id: 88, merchant_reference: 'lk-po-monitor', status: 'provider_pending'},
      payout_monitoring: {health: 'needs_review', merchant_mode: 'live', verification_failures: 3, events: []},
    }}});
    renderPage();
    expect(await screen.findByText('Provider monitoring')).toBeTruthy();
    expect(screen.getByText(/Needs investigation. Keep funds reserved/)).toBeTruthy();
    expect(screen.getByRole('button', {name: /Verify settlement with Chapa/i})).toBeTruthy();
    expect(screen.queryByRole('button', {name: /Submit transfer to Chapa/i})).toBeNull();
  });

  it('approves a requested withdrawal (Stage 1)', async () => {
    renderPage();

    const approveBtn = await screen.findByRole('button', {name: /Approve & start processing/i});
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/admin/withdrawals/123/review', {
        status: 'processing',
      });
    });
  });

  it('submits an automated transfer to Chapa (Stage 2)', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {
        data: {
          ...basePayout,
          status: 'processing',
        },
      },
    });

    renderPage();

    const submitBtn = await screen.findByRole('button', {name: /Submit transfer to Chapa/i});
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/admin/withdrawals/123/submit-transfer');
    });
  });

  it('requires Linket admin password for configured step-up before sending the exact transfer', async () => {
    mockApiClient.get.mockResolvedValue({data: {data: {
      ...basePayout,
      status: 'processing',
      admin_step_up_required: true,
    }}});
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Submit transfer to Chapa/i}));
    expect(mockApiClient.post).not.toHaveBeenCalled();
    expect(await screen.findByText('Confirm Chapa transfer')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Linket admin password'), {target: {value: 'correct-admin-password'}});
    fireEvent.click(screen.getByRole('button', {name: /Confirm and submit transfer/i}));
    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/admin/withdrawals/123/submit-transfer', {
        admin_password: 'correct-admin-password',
        confirmation_id: 123,
        confirmation_amount_cents: 50000,
        confirmation_currency: 'ETB',
        confirmation_destination_label: 'Telebirr (•••• 4321)',
      });
    });
  });

  it('blocks test transfer until the approval secret is configured', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {data: {
        ...basePayout,
        status: 'processing',
        payout_mode: {mode: 'test', enabled: true, approval_configured: false, test_only: true},
      }},
    });
    renderPage();

    const submit = await screen.findByRole('button', {name: /Submit transfer to Chapa/i});
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Configure test credentials and the transfer approval secret/)).toBeTruthy();
    expect(screen.getByText(/Chapa test mode/)).toBeTruthy();
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('does not activate live disbursements with sandbox-only toggle', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {data: {
        ...basePayout,
        status: 'processing',
        payout_mode: {mode: 'live', enabled: false, approval_configured: true, test_only: false},
      }},
    });
    renderPage();
    expect((await screen.findByRole('button', {name: /Submit transfer to Chapa/i}) as HTMLButtonElement).disabled).toBe(true);
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('verifies settlement with Chapa (Stage 3)', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {
        data: {
          ...basePayout,
          status: 'processing',
          latest_payout_intent: {
            id: 88,
            merchant_reference: 'payout-intent-88',
            status: 'provider_pending',
            chapa_reference: 'CHP-8899',
          },
        },
      },
    });

    renderPage();

    expect(await screen.findByText('payout-intent-88')).toBeTruthy();
    const verifyBtn = screen.getByRole('button', {name: /Verify settlement with Chapa/i});
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/admin/withdrawals/123/verify-settlement');
    });
  });

  it.each([
    {status: 'provider_pending', payoutStatus: 'processing', message: 'Transfer is still processing with Chapa/bank.', role: 'status', color: 'text-muted-foreground'},
    {status: 'failed', payoutStatus: 'rejected', message: 'Payout transfer failed with provider.', role: 'alert', color: 'text-destructive'},
    {status: 'successful', payoutStatus: 'paid', message: 'Payout transfer settled and marked as paid.', role: 'status', color: 'text-positive'},
  ])('renders $status settlement feedback according to the actual provider outcome', async ({status, payoutStatus, message, role, color}) => {
    const intent = {id: 88, merchant_reference: 'lk-po-feedback', status: 'provider_pending'};
    mockApiClient.get.mockResolvedValueOnce({data: {data: {...basePayout, status: 'processing', latest_payout_intent: intent}}});
    mockApiClient.get.mockResolvedValue({data: {data: {...basePayout, status: payoutStatus, latest_payout_intent: {...intent, status}}}});
    mockApiClient.post.mockResolvedValueOnce({data: {message, intent_status: status}});
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Verify settlement with Chapa/i}));
    const feedback = (await screen.findByText(message)).closest('[role]');
    expect(feedback?.getAttribute('role')).toBe(role);
    expect(feedback?.classList.contains(color)).toBe(true);
    expect(screen.queryByRole('button', {name: /Submit transfer to Chapa/i})).toBeNull();
    if (status === 'provider_pending') {
      expect(screen.getByRole('button', {name: /Verify settlement with Chapa/i})).toBeTruthy();
    } else {
      expect(screen.queryByRole('button', {name: /Verify settlement with Chapa/i})).toBeNull();
    }
  });

  it('keeps an uncertain Chapa submission available for verification but never resends it', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {data: {
        ...basePayout,
        status: 'processing',
        withdrawal_method: {name: 'Telebirr', code: 'telebirr'},
        latest_payout_intent: {
          id: 99,
          merchant_reference: 'lk-po-uncertain',
          status: 'submitted',
          last_error: 'Submission not confirmed. Verify this reference with Chapa.',
        },
      }},
    });

    renderPage();

    expect(await screen.findByText('Submission unconfirmed')).toBeTruthy();
    expect(screen.getByText(/Transfer outcome is uncertain/)).toBeTruthy();
    expect(screen.queryByRole('button', {name: /Submit transfer to Chapa/i})).toBeNull();
    expect(screen.getByRole('button', {name: /Verify settlement with Chapa/i})).toBeTruthy();
  });

  it('does not permit a repeat verification or transfer after confirmed settlement', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {data: {
        ...basePayout,
        status: 'paid',
        withdrawal_method: {name: 'Telebirr', code: 'telebirr'},
        latest_payout_intent: {
          id: 100,
          merchant_reference: 'lk-po-settled',
          status: 'successful',
        },
      }},
    });

    renderPage();

    expect(await screen.findByText('This withdrawal was settled and marked as paid.')).toBeTruthy();
    expect(screen.queryByRole('button', {name: /Verify settlement with Chapa/i})).toBeNull();
    expect(screen.queryByRole('button', {name: /Submit transfer to Chapa/i})).toBeNull();
  });

  it('keeps legacy manual payouts separate from Chapa submission', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {data: {
        ...basePayout,
        status: 'processing',
        withdrawal_method: {name: 'Custom manual transfer', code: 'other'},
      }},
    });

    renderPage();

    expect(await screen.findByRole('button', {name: /Record manual settlement/i})).toBeTruthy();
    expect(screen.queryByRole('button', {name: /Submit transfer to Chapa/i})).toBeNull();
  });

  it('records manual settlement with transfer reference (Stage 3 manual)', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {
        data: {
          ...basePayout,
          status: 'processing',
          withdrawal_method: {name: 'Custom manual transfer', code: 'other'},
        },
      },
    });

    renderPage();

    const recordBtn = await screen.findByRole('button', {name: /Record manual settlement/i});
    fireEvent.click(recordBtn);

    const refInput = screen.getByLabelText(/Manual transfer reference/i);
    fireEvent.change(refInput, {target: {value: 'CBE-TX-12345678'}});

    const confirmBtn = screen.getByRole('button', {name: /Confirm manual settlement/i});
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/admin/withdrawals/123/review', {
        status: 'paid',
        transfer_reference: 'CBE-TX-12345678',
        note: undefined,
      });
    });
  });

  it('opens rejection dialog and submits rejection reason', async () => {
    renderPage();

    const rejectBtn = await screen.findByRole('button', {name: /Reject request/i});
    fireEvent.click(rejectBtn);

    expect(await screen.findByText('Reject withdrawal request')).toBeTruthy();

    const reasonInput = screen.getByLabelText(/Rejection reason/i);
    fireEvent.change(reasonInput, {target: {value: 'Account holder name does not match Telebirr KYC.'}});

    const confirmRejectBtn = screen.getByRole('button', {name: /Confirm rejection/i});
    fireEvent.click(confirmRejectBtn);

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/admin/withdrawals/123/review', {
        status: 'rejected',
        reason: 'Account holder name does not match Telebirr KYC.',
        note: undefined,
      });
    });
  });

  it('renders provider status badges for in-flight Chapa transfer', async () => {
    mockApiClient.get.mockResolvedValue({
      data: {
        data: {
          ...basePayout,
          status: 'processing',
          latest_payout_intent: {
            id: 88,
            merchant_reference: 'lk-po-aLphip8Ah0jK',
            status: 'provider_pending',
            provider_status: 'processing',
            chapa_reference: 'CTaG6D70gioaTd',
          },
        },
      },
    });

    renderPage();

    expect(await screen.findByText('lk-po-aLphip8Ah0jK')).toBeTruthy();
    expect(screen.getByText('Chapa: processing')).toBeTruthy();
    expect(screen.getByText('In progress with bank')).toBeTruthy();
    expect(screen.getByText('Chapa ref: CTaG6D70gioaTd')).toBeTruthy();
  });

  it.each([
    {providerStatus: 'pending', label: 'Queued with Chapa'},
    {providerStatus: null, label: 'Queued — awaiting settlement'},
  ])('renders queued settlement guidance for $providerStatus without permitting resubmission', async ({providerStatus, label}) => {
    mockApiClient.get.mockResolvedValue({data: {data: {
      ...basePayout,
      status: 'processing',
      latest_payout_intent: {
        id: 88,
        merchant_reference: 'lk-po-queued',
        status: 'provider_pending',
        provider_status: providerStatus,
      },
    }}});

    renderPage();
    expect(await screen.findByText(label)).toBeTruthy();
    expect(screen.getByText('Queued with Chapa for automated disbursement. Verify settlement to check latest status.')).toBeTruthy();
    expect(screen.getByRole('button', {name: /Verify settlement with Chapa/i})).toBeTruthy();
    expect(screen.queryByRole('button', {name: /Submit transfer to Chapa/i})).toBeNull();
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('renders a failed transfer without exposing a repeat submission or settlement action', async () => {
    mockApiClient.get.mockResolvedValue({data: {data: {
      ...basePayout,
      status: 'processing',
      latest_payout_intent: {
        id: 89,
        merchant_reference: 'lk-po-failed',
        status: 'failed',
        provider_status: 'failed',
      },
    }}});

    renderPage();
    expect(await screen.findByText('Transfer failed')).toBeTruthy();
    expect(screen.getByText('Chapa: failed')).toBeTruthy();
    expect(screen.queryByRole('button', {name: /Submit transfer to Chapa/i})).toBeNull();
    expect(screen.queryByRole('button', {name: /Verify settlement with Chapa/i})).toBeNull();
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });
});
