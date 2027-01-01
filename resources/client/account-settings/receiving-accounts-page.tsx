import {AccountSettingsPageLayout} from '@app/account-settings/account-settings-page-layout';
import {apiClient} from '@common/http/query-client';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {Alert} from '@shadcn/alert/alert';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Empty} from '@shadcn/empty/empty';
import {Checkbox} from '@shadcn/forms/checkbox/checkbox';
import {Input} from '@shadcn/forms/input/input';
import {Select} from '@shadcn/forms/select/select';
import {Popover} from '@shadcn/popover/popover';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {
  CheckIcon,
  CircleAlertIcon,
  InfoIcon,
  LandmarkIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import awash from './bank-logos/awash.svg';
import boa from './bank-logos/boa.svg';
import cbe from './bank-logos/cbe.svg';
import cbebirr from './bank-logos/cbebirr.svg';
import dashen from './bank-logos/dashen.svg';
import telebirr from './bank-logos/telebirr.svg';

export type PayoutAccount = {
  id: number;
  type: string;
  withdrawal_method_id?: number | null;
  bank_code?: string | null;
  bank_enabled?: boolean;
  withdrawal_method?: {is_active: boolean} | null;
  bank_name?: string | null;
  account_holder: string;
  account_number_last_four?: string | null;
  masked_account_number?: string;
  display_label?: string;
  is_active: boolean;
  is_default: boolean;
  status: string;
  creator_rejection_reason?: string | null;
  approved_at?: string | null;
  created_at?: string;
};

export type BankOption = {
  code: string;
  name: string;
  type: string;
};

// Names are display fallbacks; seller availability is loaded from authenticated
// Chapa v1 /banks and filtered by Linket's enabled payout methods server-side.
export const ETHIOPIAN_BANKS: BankOption[] = [
  {code: 'awash', name: 'Awash Bank', type: 'bank_transfer'},
  {code: 'boa', name: 'Bank of Abyssinia', type: 'bank_transfer'},
  {code: 'cbebirr', name: 'CBEBirr', type: 'cbebirr'},
  {code: 'cbe', name: 'Commercial Bank of Ethiopia (CBE)', type: 'bank_transfer'},
  {code: 'dashen', name: 'Dashen Bank', type: 'bank_transfer'},
  {code: 'hibret', name: 'Hibret Bank', type: 'bank_transfer'},
  {code: 'mpesa', name: 'M-Pesa', type: 'mpesa'},
  {code: 'nib', name: 'Nib International Bank', type: 'bank_transfer'},
  {code: 'telebirr', name: 'telebirr', type: 'telebirr'},
  {code: 'yaya', name: 'YaYaWallet', type: 'yaya'},
  {code: 'zemen', name: 'Zemen Bank', type: 'bank_transfer'},
];

const logos: Record<string, string> = {awash, boa, cbe, cbebirr, dashen, telebirr};

function BankLogo({
  code,
  name,
  compact = false,
  decorative = false,
}: {
  code?: string | null;
  name?: string;
  compact?: boolean;
  decorative?: boolean;
}) {
  const normalized = (code ?? '').toLowerCase();
  const logo = logos[normalized];

  return (
    <span
      className={
        compact
          ? 'flex size-8 shrink-0 items-center justify-center rounded-input border border-border bg-background p-1'
          : 'flex size-11 shrink-0 items-center justify-center rounded-card-sm border border-border bg-background p-1.5'
      }
    >
      {logo ? (
        <img
          src={logo}
          alt={decorative ? '' : name ?? 'Bank'}
          className="size-full object-contain"
        />
      ) : (
        <LandmarkIcon
          className="size-5 text-muted-foreground"
          role={decorative ? undefined : 'img'}
          aria-label={decorative ? undefined : name ?? 'Bank'}
          aria-hidden={decorative ? true : undefined}
        />
      )}
    </span>
  );
}

function isValidAccountNumber(number: string, bankCode: string): boolean {
  const trimmed = number.trim();
  const normalized = trimmed.replace(/[\s-]+/g, '');
  if (!/^[0-9+ -]{8,100}$/.test(trimmed)) return false;
  if (['telebirr', 'cbebirr', 'mpesa'].includes(bankCode)) {
    return /^(?:0\d{9}|\+251\d{9})$/.test(normalized);
  }
  if (bankCode === 'yaya') return /^\d{12}$/.test(normalized);
  if (bankCode === 'cbe') return /^\d{13}$/.test(normalized);
  // Account-length conventions for banks vary; validate digits locally
  // and let provider-side account checks/approval enforce the final format.
  if (bankCode === 'boa') return /^\d{8,20}$/.test(normalized);
  return /^\d{8,20}$/.test(normalized);
}

function PayoutAccountsInfo() {
  const {trans} = useTrans();

  return (
    <Popover.Root>
      <Popover.Trigger
        render={<Button variant="ghost" size="icon-sm" color="default" />}
        className="shrink-0 text-muted-foreground"
        aria-label={trans(message('About payout accounts'))}
      >
        <InfoIcon />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" className="max-w-xs">
          <div className="space-y-2 text-sm">
            <p className="font-medium"><Trans message="About payout accounts" /></p>
            <p className="text-muted-foreground"><Trans message="Bank and mobile money accounts used to receive your Linket withdrawal payouts." /></p>
            <p className="text-muted-foreground"><Trans message="Admin approval is required before Linket can send earnings to this destination." /></p>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PayoutAccountCard({
  account,
  busy,
  availability,
  onEdit,
  onSetDefault,
  onDelete,
}: {
  account: PayoutAccount;
  busy: boolean;
  availability: 'Available' | 'Temporarily unavailable' | 'Availability unknown' | 'Disabled' | 'Checking availability';
  onEdit: (account: PayoutAccount) => void;
  onSetDefault: (account: PayoutAccount) => void;
  onDelete: (account: PayoutAccount) => void;
}) {
  const {trans} = useTrans();
  const bankOption = ETHIOPIAN_BANKS.find(
    b => b.code.toLowerCase() === (account.bank_code ?? account.type).toLowerCase()
  );
  const displayName = account.bank_name || bankOption?.name || account.display_label || 'Bank Account';
  const isSupported = !!bankOption;
  const isApproved = isSupported && account.is_active && account.status === 'active' && !!account.approved_at;
  const maskedNumber = account.masked_account_number || (account.account_number_last_four ? `•••• ${account.account_number_last_four}` : '••••');

  return (
    <Card.Root size="sm" className="min-w-0">
      <Card.Content className="flex min-w-0 items-start gap-3">
        <BankLogo code={account.bank_code ?? account.type} name={displayName} decorative />
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-sm font-semibold leading-5 text-foreground">
            {displayName}
          </h2>
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {account.account_holder}
          </p>
          <p className="mt-1 break-words text-xs tabular-nums text-muted-foreground">
            {maskedNumber}
          </p>
        </div>
          <Dropdown.Root>
            <Dropdown.Trigger
              render={<Button variant="ghost" size="icon-sm" />}
              className="shrink-0"
              aria-label={trans(message('Account actions'))}
              disabled={busy}
            >
              <MoreHorizontalIcon className="size-4" />
            </Dropdown.Trigger>
            <Dropdown.Content align="end">
              {isSupported && !account.is_default && (
                <Dropdown.Item disabled={busy} onClick={() => onSetDefault(account)}>
                  <StarIcon className="size-4" />
                  <Trans message="Set as default" />
                </Dropdown.Item>
              )}
              {isSupported && <Dropdown.Item disabled={busy} onClick={() => onEdit(account)}>
                <PencilIcon className="size-4" />
                <Trans message="Edit account" />
              </Dropdown.Item>}
              <Dropdown.Item disabled={busy} onClick={() => onDelete(account)} className="text-destructive">
                <Trash2Icon className="size-4" />
                <Trans message="Remove account" />
              </Dropdown.Item>
            </Dropdown.Content>
          </Dropdown.Root>
      </Card.Content>
      <Card.Footer className="flex min-w-0 flex-wrap items-center gap-2 border-t border-border">
        {!isSupported && (
          <Badge variant="outline"><Trans message="Unsupported for payouts" /></Badge>
        )}
        {isSupported && !isApproved && (
          <Badge variant={account.status === 'rejected' ? 'destructive' : 'warning'}>
            {account.status === 'pending_verification' ? (
              <Trans message="Awaiting approval" />
            ) : account.status === 'active' ? (
              <Trans message="Admin approval required" />
            ) : (
              <Trans message="Needs review" />
            )}
          </Badge>
        )}
        {isApproved && (
          <Badge variant="positive">
            <CheckIcon aria-hidden="true" />
            <Trans message="Approved" />
          </Badge>
        )}
        {isApproved && (
          <Badge variant={availability === 'Available' ? 'positive' : 'outline'}>
            <Trans message={availability} />
          </Badge>
        )}
        {account.is_default && (
          <Badge variant="secondary">
            <StarIcon aria-hidden="true" />
            <Trans message="Default" />
          </Badge>
        )}
        {account.status === 'rejected' && account.creator_rejection_reason && (
          <Popover.Root>
            <Popover.Trigger
              render={<Button variant="ghost" size="icon-sm" />}
              aria-label={trans(message('View rejection reason'))}
              className="ms-auto shrink-0 text-muted-foreground"
            >
              <InfoIcon />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" className="max-w-xs break-words text-sm">
                <p className="mb-1 font-medium"><Trans message="Rejection reason" /></p>
                <p className="text-muted-foreground">{account.creator_rejection_reason}</p>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </Card.Footer>
    </Card.Root>
  );
}

function PayoutAccountSkeleton() {
  return (
    <Card.Root size="sm" className="min-w-0" aria-hidden="true">
      <Card.Content className="flex min-w-0 items-start gap-3">
        <Skeleton className="size-11 shrink-0 motion-reduce:animate-none" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-5 w-2/3 motion-reduce:animate-none" />
          <Skeleton className="h-4 w-1/2 motion-reduce:animate-none" />
          <Skeleton className="h-3 w-20 motion-reduce:animate-none" />
        </div>
        <Skeleton className="size-8 shrink-0 motion-reduce:animate-none" />
      </Card.Content>
      <Card.Footer className="gap-2 border-t border-border">
        <Skeleton className="h-5 w-20 motion-reduce:animate-none" />
        <Skeleton className="h-5 w-16 motion-reduce:animate-none" />
      </Card.Footer>
    </Card.Root>
  );
}

export function Component() {
  const {trans} = useTrans();
  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [availableBanks, setAvailableBanks] = useState<BankOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [accountLoadError, setAccountLoadError] = useState(false);
  const [bankLoadError, setBankLoadError] = useState(false);
  const loadError = accountLoadError || bankLoadError;
  const [actionError, setActionError] = useState(false);
  const [formError, setFormError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<PayoutAccount | null>(null);

  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const selectedBank = availableBanks.find(b => b.code === bankCode)
    ?? ETHIOPIAN_BANKS.find(b => b.code === bankCode);
  const validNumber = isValidAccountNumber(accountNumber, bankCode);
  const invalidNumber = accountNumber.trim().length > 0 && !validNumber;
  const invalidName = accountHolder.trim().length > 0 && accountHolder.trim().length < 3;
  const providerAvailable = availableBanks.some(bank => bank.code === bankCode);
  const canSubmit = !loading && !loadError && providerAvailable && validNumber && accountHolder.trim().length >= 3 && !busy;

  const load = useCallback(async () => {
    setLoading(true);
    setAvailableBanks([]);
    setAccountLoadError(false);
    setBankLoadError(false);

    // A provider outage must not hide independently loaded saved accounts.
    // Never substitute a static catalog or allow changes with incomplete data.
    const loadBanks = async () => {
      try {
        const response = await apiClient.get('/api/v1/items/payout-banks');
        const methods = response.data?.data;
        if (!Array.isArray(methods)) throw new Error('Invalid bank response');
        setAvailableBanks(methods.flatMap((method: BankOption & {is_active?: boolean}) => {
          const fallback = ETHIOPIAN_BANKS.find(bank => bank.code === method.code);
          if (!fallback || method.is_active === false) return [];
          return [{...fallback, name: method.name || fallback.name, type: fallback.type}];
        }));
      } catch {
        setAvailableBanks([]);
        setBankLoadError(true);
      }
    };

    const loadAccounts = async () => {
      try {
        const response = await apiClient.get('/api/v1/items/payout-methods');
        const destinations = response.data?.data;
        if (!Array.isArray(destinations)) throw new Error('Invalid account response');
        setAccounts(destinations);
      } catch {
        setAccounts([]);
        setAccountLoadError(true);
      }
    };

    try {
      await Promise.all([loadBanks(), loadAccounts()]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setBankCode('');
    setAccountNumber('');
    setAccountHolder('');
    setIsDefault(false);
    setEditingAccount(null);
    setFormError(false);
  };

  const openNewAccount = () => {
    if (loading || loadError || busy || availableBanks.length === 0) return;
    resetForm();
    setIsDefault(accounts.length === 0);
    setOpen(true);
  };

  const openEditAccount = (account: PayoutAccount) => {
    if (loading || loadError || busy) return;
    resetForm();
    setEditingAccount(account);
    setBankCode(account.bank_code ?? account.type ?? '');
    setAccountHolder(account.account_holder);
    setAccountNumber('');
    setIsDefault(account.is_default);
    setOpen(true);
  };

  const submit = async () => {
    if (!canSubmit || !selectedBank) return;
    setBusy(true);
    setFormError(false);
    setSaved(false);

    try {
      const payload = {
        type: selectedBank.type,
        bank_code: bankCode,
        bank_name: selectedBank?.name,
        account_holder: accountHolder.trim(),
        destination: accountNumber.trim(),
        is_default: isDefault,
      };

      if (editingAccount) {
        await apiClient.put(`/api/v1/items/payout-methods/${editingAccount.id}`, payload);
      } else {
        await apiClient.post('/api/v1/items/payout-methods', payload);
      }

      setOpen(false);
      resetForm();
      setSaved(true);
      await load();
    } catch {
      setFormError(true);
    } finally {
      setBusy(false);
    }
  };

  const setDefault = async (account: PayoutAccount) => {
    if (busy || loading || loadError || account.is_default) return;
    setBusy(true);
    setActionError(false);
    try {
      await apiClient.post(`/api/v1/items/payout-methods/${account.id}/default`);
      await load();
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async (account: PayoutAccount) => {
    if (busy || loading || loadError) return;
    setBusy(true);
    setActionError(false);
    try {
      await apiClient.delete(`/api/v1/items/payout-methods/${account.id}`);
      await load();
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <StaticPageTitle>
        <Trans message="Payout accounts" />
      </StaticPageTitle>
      <AccountSettingsPageLayout
      title={
        <span className="flex min-w-0 items-center gap-1 font-semibold sm:gap-1.5">
          <Trans message="Payout accounts" />
          <PayoutAccountsInfo />
        </span>
      }
      headerRightContent={
        <Button
          disabled={loading || busy || loadError || availableBanks.length === 0}
          onClick={openNewAccount}
          className="h-10 shrink-0 gap-1 px-3 sm:h-9 sm:gap-1.5 sm:px-4"
          aria-label={trans({message: 'Add payout account'})}
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          <span className="sm:hidden"><Trans message="Add" /></span>
          <span className="hidden sm:inline"><Trans message="Add payout account" /></span>
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {loading && (
          <p role="status" className="sr-only">
            <Trans message="Loading payout accounts" />
          </p>
        )}
        {!loading && loadError && (
          <Alert.Root variant="destructive" fillStyle="subtleFill">
            <CircleAlertIcon aria-hidden="true" />
            <Alert.Title>{accountLoadError ? <Trans message="Unable to load payout accounts" /> : <Trans message="Payout destinations temporarily unavailable" />}</Alert.Title>
            <Alert.Description className="space-y-3">
              <p>{accountLoadError ? (
                <Trans message="Unable to load your saved payout accounts. Retry to continue." />
              ) : (
                <Trans message="Chapa payout destinations could not be verified. You can view saved accounts, but changes are temporarily disabled." />
              )}</p>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                <Trans message="Retry loading payout accounts" />
              </Button>
            </Alert.Description>
          </Alert.Root>
        )}
        {!loading && !loadError && availableBanks.length === 0 && (
          <Alert.Root role="status" variant="warning" fillStyle="subtleFill">
            <CircleAlertIcon aria-hidden="true" />
            <Alert.Description>
              <Trans message="No Chapa payout destinations are currently available. Please try again later." />
            </Alert.Description>
          </Alert.Root>
        )}
        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            <Trans message="Unable to update the account. Try again." />
          </p>
        )}
        {saved && (
          <p role="status" className="text-sm font-medium text-positive">
            <Trans message="Payout account submitted for admin review." />
          </p>
        )}

        {!loading && !accountLoadError && accounts.length === 0 && (
          <Empty.Root className="border border-border px-4 py-8 sm:py-12">
            <Empty.Header>
              <Empty.Media variant="icon"><LandmarkIcon className="size-5" aria-hidden="true" /></Empty.Media>
              <Empty.Title>
                <Trans message="No payout accounts yet" />
              </Empty.Title>
              <Empty.Description>
                {!loadError && availableBanks.length > 0 ? (
                  <Trans message="Add a bank or mobile money account to receive your Linket earnings." />
                ) : (
                  <Trans message="You can add an account when a payout provider becomes available." />
                )}
              </Empty.Description>
            </Empty.Header>
            {!loadError && availableBanks.length > 0 && (
              <Empty.Content>
                <Button disabled={busy} onClick={openNewAccount}>
                  <PlusIcon aria-hidden="true" />
                  <Trans message="Add your first payout account" />
                </Button>
              </Empty.Content>
            )}
          </Empty.Root>
        )}

        <div className="grid min-w-0 gap-4 md:grid-cols-2" aria-busy={loading}>
          {loading && accounts.length === 0 && <PayoutAccountSkeleton />}
          {accounts.map(account => (
            <PayoutAccountCard
              key={account.id}
              account={account}
              busy={busy || loading || loadError}
              availability={
                account.bank_enabled === false || account.withdrawal_method?.is_active === false
                  ? 'Disabled'
                  : loading ? 'Checking availability'
                  : bankLoadError ? 'Availability unknown'
                  : availableBanks.some(bank => bank.code === (account.bank_code ?? account.type)) ? 'Available'
                  : 'Temporarily unavailable'
              }
              onEdit={openEditAccount}
              onSetDefault={setDefault}
              onDelete={deleteAccount}
            />
          ))}
        </div>
      </div>

      <Dialog.Root
        open={open}
        onOpenChange={next => {
          if (busy && !next) return;
          setOpen(next);
          if (!next) resetForm();
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content showCloseButton={!busy} className="max-h-[calc(100dvh-3rem)] gap-4 rounded-card-sm sm:max-w-lg">
            <Dialog.Header>
              <Dialog.Title className="pe-8">
                {editingAccount ? (
                  <Trans message="Edit payout account" />
                ) : (
                  <Trans message="Add payout account" />
                )}
              </Dialog.Title>
              <Dialog.Description>
                <Trans message="Admin approval is required before Linket can send earnings to this destination." />
              </Dialog.Description>
            </Dialog.Header>

            <Dialog.Body>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="payout-bank" className="text-sm font-medium">
                    <Trans message="Bank or Wallet" />
                  </label>
                  <Select.Root
                    value={bankCode}
                    disabled={busy || availableBanks.length === 0}
                    onValueChange={value => {
                      setBankCode(value ?? '');
                      setAccountNumber('');
                      setFormError(false);
                    }}
                  >
                    <Select.Trigger id="payout-bank" className="h-11 w-full min-w-0">
                      <Select.Value
                        placeholder={<Trans message="Select bank or wallet" />}
                        className={selectedBank ? 'sr-only' : undefined}
                      />
                      {selectedBank && (
                        <span aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-2 text-start">
                          <BankLogo code={selectedBank.code} name={selectedBank.name} compact decorative />
                          <span className="truncate font-medium">{selectedBank.name}</span>
                        </span>
                      )}
                    </Select.Trigger>
                    {availableBanks.length > 0 && (
                      <Select.Content
                        align="start"
                        className="max-h-[min(17rem,42dvh)] min-w-[var(--anchor-width)] rounded-card-sm"
                      >
                        <Select.Group>
                          {availableBanks.map(bank => (
                            <Select.Item key={bank.code} value={bank.code} className="min-h-12">
                              <span className="flex min-w-0 items-center gap-2.5 py-1">
                                <BankLogo code={bank.code} name={bank.name} compact decorative />
                                <span className="min-w-0 whitespace-normal font-medium">{bank.name}</span>
                              </span>
                            </Select.Item>
                          ))}
                        </Select.Group>
                      </Select.Content>
                    )}
                  </Select.Root>
                  {bankCode && !providerAvailable && (
                    <p role="status" className="text-sm text-muted-foreground">
                      <Trans message="This payout provider is currently unavailable. Select an available bank or wallet to continue." />
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="payout-account-number" className="text-sm font-medium">
                    {['telebirr', 'cbebirr', 'mpesa'].includes(bankCode) ? (
                      <Trans message="Phone number (e.g. 0911223344)" />
                    ) : (
                      <Trans message="Account number" />
                    )}
                  </label>
                  <Input
                    bindToHookForm={false}
                    id="payout-account-number"
                    aria-label="Account or wallet number"
                    className="h-11 font-mono"
                    inputMode={['telebirr', 'cbebirr', 'mpesa', 'yaya'].includes(bankCode) ? 'tel' : 'numeric'}
                    autoComplete="off"
                    value={accountNumber}
                    disabled={busy}
                    aria-invalid={invalidNumber}
                    aria-describedby={invalidNumber ? 'payout-number-error' : undefined}
                    onChange={event => setAccountNumber(event.target.value)}
                  />
                  {editingAccount && !invalidNumber && (
                    <p className="text-xs text-muted-foreground">
                      <Trans message="For your security, enter the full account or wallet number again." />
                    </p>
                  )}
                  {invalidNumber && (
                    <p id="payout-number-error" role="alert" className="text-sm text-destructive">
                      <Trans message="Enter a valid account or phone number for this provider." />
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="payout-account-name" className="text-sm font-medium">
                    <Trans message="Account holder name" />
                  </label>
                  <Input
                    bindToHookForm={false}
                    id="payout-account-name"
                    aria-label="Account holder name"
                    className="h-11"
                    value={accountHolder}
                    disabled={busy}
                    autoComplete="name"
                    aria-invalid={invalidName}
                    aria-describedby={invalidName ? 'payout-name-error' : undefined}
                    onChange={event => setAccountHolder(event.target.value)}
                  />
                  {invalidName && (
                    <p id="payout-name-error" role="alert" className="text-sm text-destructive">
                      <Trans message="Account holder name must be at least 3 characters." />
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Checkbox
                    id="payout-is-default"
                    checked={isDefault}
                    disabled={busy}
                    bindToHookForm={false}
                    onCheckedChange={checked => setIsDefault(Boolean(checked))}
                  />
                  <label htmlFor="payout-is-default" className="cursor-pointer text-sm font-medium">
                    <Trans message="Set as default payout destination" />
                  </label>
                </div>

                {formError && (
                  <p role="alert" className="text-sm text-destructive">
                    <Trans message="Unable to save this payout account. Please check your details and try again." />
                  </p>
                )}
              </div>
            </Dialog.Body>

            <Dialog.Footer variant="muted">
              <Dialog.CloseButton disabled={busy}>
                <Trans message="Cancel" />
              </Dialog.CloseButton>
              <Button disabled={!canSubmit} onClick={() => void submit()}>
                {busy ? (
                  <Trans message="Saving…" />
                ) : (
                  <Trans message="Save payout account" />
                )}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </AccountSettingsPageLayout>
    </>
  );
}
