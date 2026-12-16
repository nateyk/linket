import {AccountSettingsPageLayout} from '@app/account-settings/account-settings-page-layout';
import {AccountSettingsPanel} from '@common/auth/ui/account-settings/account-settings-panel';
import {apiClient} from '@common/http/query-client';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Checkbox} from '@shadcn/forms/checkbox/checkbox';
import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {
  RadioGroup,
  RadioGroupItem,
} from '@shadcn/forms/radio-group/radio-group';
import {Spinner} from '@shadcn/spinner/spinner';
import {useTrans} from '@ui/i18n/use-trans';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {toast} from '@ui/toast/toast';
import {cn} from '@ui/utils/cn';
import {
  BadgeCheckIcon,
  FileImageIcon,
  FileClockIcon,
  FileX2Icon,
  UploadIcon,
  UserRoundIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  FormEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

type KycStatus = 'pending' | 'approved' | 'rejected';

type KycDocumentType = 'national_id' | 'passport';

type KycVerification = {
  id: number;
  document_type: KycDocumentType;
  document_number: string;
  status: KycStatus;
  rejection_reason?: string | null;
  created_at?: string;
  reviewed_at?: string | null;
  documents?: Record<string, string>;
};

type StatusResponse = {
  status: 'unsubmitted' | 'pending' | 'approved' | 'rejected' | null;
  verification?: KycVerification;
};

export function Component() {
  const {kyc} = useSettings();
  const selfieRequired = kyc?.selfie_verification ?? true;
  const [status, setStatus] = useState<StatusResponse>();
  const [loading, setLoading] = useState(true);
  const [documentType, setDocumentType] =
    useState<KycDocumentType>('national_id');
  const [documentNumber, setDocumentNumber] = useState('');
  const [frontOfIdFile, setFrontOfIdFile] = useState<File>();
  const [backOfIdFile, setBackOfIdFile] = useState<File>();
  const [passportFile, setPassportFile] = useState<File>();
  const [selfieFile, setSelfieFile] = useState<File>();
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const response =
        await apiClient.get<StatusResponse>('/api/v1/kyc/status');
      setStatus(response.data);
    } catch {
      setStatus(undefined);
      toast.danger(
        'Unable to load verification status. Please try again later.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.set('document_type', documentType);
      formData.set('document_number', documentNumber);
      if (documentType === 'passport') {
        if (passportFile) formData.set('passport_file', passportFile);
      } else {
        if (frontOfIdFile) formData.set('front_of_id_file', frontOfIdFile);
        if (backOfIdFile) formData.set('back_of_id_file', backOfIdFile);
      }
      if (selfieRequired && selfieFile) {
        formData.set('selfie_file', selfieFile);
      }
      await apiClient.post('/api/v1/kyc', formData);
      toast.positive('Verification request submitted.');
      setDocumentNumber('');
      setFrontOfIdFile(undefined);
      setBackOfIdFile(undefined);
      setPassportFile(undefined);
      setSelfieFile(undefined);
      setTermsAccepted(false);
      await loadStatus();
    } catch (err: any) {
      const message =
        err?.response?.data?.errors?.status?.[0] ||
        err?.response?.data?.message ||
        'Unable to submit verification request.';
      toast.danger(message);
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = useMemo(
    () =>
      !loading &&
      !!status &&
      status.status !== 'pending' &&
      status.status !== 'approved' &&
      !!documentNumber.trim() &&
      termsAccepted &&
      (documentType === 'passport'
        ? !!passportFile
        : !!frontOfIdFile && !!backOfIdFile) &&
      (!selfieRequired || !!selfieFile),
    [
      backOfIdFile,
      documentNumber,
      documentType,
      frontOfIdFile,
      loading,
      passportFile,
      selfieFile,
      selfieRequired,
      status,
      termsAccepted,
    ],
  );

  return (
    <>
      <StaticPageTitle>
        <Trans message="Verification" />
      </StaticPageTitle>
      <AccountSettingsPageLayout title={<Trans message="Verification" />}>
        {loading && (
          <div
            role="status"
            className="flex items-center gap-2 py-4 text-sm text-muted-foreground"
          >
            <Spinner />
            <Trans message="Loading verification…" />
          </div>
        )}
        {!loading && !status && (
          <Button variant="outline" onClick={() => void loadStatus()}>
            <Trans message="Retry loading verification" />
          </Button>
        )}
        {!loading && status?.status === 'approved' && (
          <ApprovedCard verification={status.verification} />
        )}
        {!loading && status?.status === 'pending' && (
          <PendingCard verification={status.verification} />
        )}
        {!loading && status?.status === 'rejected' && (
          <RejectedCard verification={status.verification} />
        )}
        {!loading &&
          status &&
          (status.status === null ||
            status.status === 'unsubmitted' ||
            status.status === 'rejected') && (
            <SubmissionForm
              documentType={documentType}
              setDocumentType={setDocumentType}
              documentNumber={documentNumber}
              setDocumentNumber={setDocumentNumber}
              frontOfIdFile={frontOfIdFile}
              setFrontOfIdFile={setFrontOfIdFile}
              backOfIdFile={backOfIdFile}
              setBackOfIdFile={setBackOfIdFile}
              passportFile={passportFile}
              setPassportFile={setPassportFile}
              selfieFile={selfieFile}
              setSelfieFile={setSelfieFile}
              selfieRequired={selfieRequired}
              termsAccepted={termsAccepted}
              setTermsAccepted={setTermsAccepted}
              submitting={submitting}
              canSubmit={canSubmit}
              onSubmit={submit}
            />
          )}
      </AccountSettingsPageLayout>
    </>
  );
}

function StatusBadge({status}: {status: KycStatus}) {
  if (status === 'approved') {
    return (
      <Badge variant="positive">
        <BadgeCheckIcon />
        <Trans message="Approved" />
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge variant="destructive">
        <FileX2Icon />
        <Trans message="Rejected" />
      </Badge>
    );
  }
  return (
    <Badge variant="outline">
      <FileClockIcon />
      <Trans message="Pending" />
    </Badge>
  );
}

function ApprovedCard({verification}: {verification?: KycVerification}) {
  return (
    <AccountSettingsPanel
      id="kyc-approved"
      title={<Trans message="You are verified" />}
      titleSuffix={<StatusBadge status="approved" />}
    >
      <p className="text-sm text-muted-foreground">
        <Trans message="Your identity is verified for payouts and public creator verification." />
      </p>
      {verification && <VerificationDetails verification={verification} />}
    </AccountSettingsPanel>
  );
}

function PendingCard({verification}: {verification?: KycVerification}) {
  return (
    <AccountSettingsPanel
      id="kyc-pending"
      title={<Trans message="Verification in progress" />}
      titleSuffix={<StatusBadge status="pending" />}
    >
      <p className="text-sm text-muted-foreground">
        <Trans message="Your request is under review. We’ll notify you when it’s complete." />
      </p>
      {verification && <VerificationDetails verification={verification} />}
    </AccountSettingsPanel>
  );
}

function RejectedCard({verification}: {verification?: KycVerification}) {
  return (
    <AccountSettingsPanel
      id="kyc-rejected"
      title={<Trans message="Verification rejected" />}
      titleSuffix={<StatusBadge status="rejected" />}
    >
      <p className="text-sm text-muted-foreground">
        {verification?.rejection_reason ? (
          <Trans
            message="Reason: :reason"
            values={{reason: verification.rejection_reason}}
          />
        ) : (
          <Trans message="Your verification request was rejected. You can submit a new request below." />
        )}
      </p>
      {verification && <VerificationDetails verification={verification} />}
    </AccountSettingsPanel>
  );
}

function documentTypeLabel(type: KycDocumentType) {
  return type === 'passport' ? (
    <Trans message="Passport" />
  ) : (
    <Trans message="National ID" />
  );
}

function VerificationDetails({verification}: {verification: KycVerification}) {
  return (
    <dl className="mt-4 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-muted-foreground">
          <Trans message="Document type" />
        </dt>
        <dd className="font-medium">
          {documentTypeLabel(verification.document_type)}
        </dd>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-muted-foreground">
          <Trans message="Document number" />
        </dt>
        <dd className="font-medium tabular-nums">
          {verification.document_number.length > 4
            ? `•••• ${verification.document_number.slice(-4)}`
            : '••••'}
        </dd>
      </div>
    </dl>
  );
}

interface SubmissionFormProps {
  documentType: KycDocumentType;
  setDocumentType: (value: KycDocumentType) => void;
  documentNumber: string;
  setDocumentNumber: (value: string) => void;
  frontOfIdFile?: File;
  setFrontOfIdFile: (value?: File) => void;
  backOfIdFile?: File;
  setBackOfIdFile: (value?: File) => void;
  passportFile?: File;
  setPassportFile: (value?: File) => void;
  selfieFile?: File;
  setSelfieFile: (value?: File) => void;
  selfieRequired: boolean;
  termsAccepted: boolean;
  setTermsAccepted: (value: boolean) => void;
  submitting: boolean;
  canSubmit: boolean;
  onSubmit: (e: FormEvent) => void;
}

function SubmissionForm({
  documentType,
  setDocumentType,
  documentNumber,
  setDocumentNumber,
  frontOfIdFile,
  setFrontOfIdFile,
  backOfIdFile,
  setBackOfIdFile,
  passportFile,
  setPassportFile,
  selfieFile,
  setSelfieFile,
  selfieRequired,
  termsAccepted,
  setTermsAccepted,
  submitting,
  canSubmit,
  onSubmit,
}: SubmissionFormProps) {
  const headingId = useId();
  const typeLabelId = useId();
  const {trans} = useTrans();

  return (
    <form onSubmit={onSubmit} aria-labelledby={headingId}>
      <Card.Root size="sm">
        <Card.Header>
          <Card.Title>
            <h2 id={headingId}>
              <Trans message="Verify your identity" />
            </h2>
          </Card.Title>
          <Card.Description>
            <Trans message="Submit a government ID to verify your identity for payouts." />
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <Field.Group className="gap-4">
            <div className="flex flex-col gap-2">
              <span id={typeLabelId} className="font-medium">
                <Trans message="ID type" />
              </span>
              <RadioGroup
                aria-labelledby={typeLabelId}
                name="document_type"
                value={documentType}
                onValueChange={value =>
                  setDocumentType(value as KycDocumentType)
                }
                orientation="horizontal"
                className="grid grid-cols-2 gap-2"
              >
                {(['national_id', 'passport'] as const).map(type => (
                  <label
                    key={type}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-input border px-3 py-2 text-sm has-data-checked:border-primary has-data-checked:bg-primary/5"
                  >
                    <RadioGroupItem value={type} />
                    {documentTypeLabel(type)}
                  </label>
                ))}
              </RadioGroup>
            </div>
            <Field.Root name="document_number">
              <Field.Label>
                <Trans message="Document number" />
              </Field.Label>
              <Input
                value={documentNumber}
                onChange={e => setDocumentNumber(e.target.value)}
                placeholder={trans({message: 'e.g. 123456789'})}
                autoComplete="off"
                maxLength={64}
                required
              />
            </Field.Root>
            <div className="flex flex-col gap-3">
              <p className="text-xs text-muted-foreground">
                <Trans message="JPG or PNG, up to 4 MB per image." />
              </p>
              {documentType === 'passport' ? (
                <FileDropzone
                  key="passport"
                  label={<Trans message="Passport" />}
                  uploadLabel="Upload passport"
                  file={passportFile}
                  setFile={setPassportFile}
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FileDropzone
                    label={<Trans message="Front of National ID" />}
                    uploadLabel="Upload front of National ID"
                    file={frontOfIdFile}
                    setFile={setFrontOfIdFile}
                  />
                  <FileDropzone
                    label={<Trans message="Back of National ID" />}
                    uploadLabel="Upload back of National ID"
                    file={backOfIdFile}
                    setFile={setBackOfIdFile}
                  />
                </div>
              )}
              {selfieRequired && (
                <FileDropzone
                  label={<Trans message="Selfie" />}
                  description={
                    <Trans message="A clear photo of your face, matching the document above." />
                  }
                  uploadLabel="Upload selfie"
                  icon={UserRoundIcon}
                  file={selfieFile}
                  setFile={setSelfieFile}
                />
              )}
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground">
              <Checkbox
                className="mt-0.5"
                checked={termsAccepted}
                onCheckedChange={next => setTermsAccepted(next === true)}
                bindToHookForm={false}
              />
              <span>
                <Trans message="I confirm the submitted information is accurate and I consent to identity verification." />
              </span>
            </label>
          </Field.Group>
        </Card.Content>
        <Card.Footer className="justify-end border-t">
          <Button
            type="submit"
            className="w-full sm:w-auto"
            disabled={!canSubmit || submitting}
          >
            {submitting && <Spinner data-icon="inline-start" />}
            {submitting ? (
              <Trans message="Submitting…" />
            ) : (
              <Trans message="Submit for review" />
            )}
          </Button>
        </Card.Footer>
      </Card.Root>
    </form>
  );
}

interface FileDropzoneProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  uploadLabel: string;
  icon?: LucideIcon;
  file?: File;
  setFile: (value?: File) => void;
}

function FileDropzone({
  label,
  description,
  uploadLabel,
  icon: Icon = UploadIcon,
  file,
  setFile,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const {trans} = useTrans();
  const labelId = useId();
  const errorId = useId();
  const [dragOver, setDragOver] = useState(false);
  const [fileError, setFileError] = useState<'format' | 'size'>();

  const selectFile = (next?: File) => {
    if (!next) return;
    if (!['image/jpeg', 'image/png'].includes(next.type)) {
      setFileError('format');
      return;
    }
    if (next.size > 4 * 1024 * 1024) {
      setFileError('size');
      return;
    }
    setFileError(undefined);
    setFile(next);
  };

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-input border p-3',
        dragOver && 'border-primary bg-primary/5',
      )}
      onDragOver={event => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragOver(false);
        }
      }}
      onDrop={event => {
        event.preventDefault();
        setDragOver(false);
        selectFile(event.dataTransfer.files[0]);
      }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex min-w-32 flex-1 items-start gap-2">
          {file ? (
            <FileImageIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <Icon
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
          )}
          <div className="min-w-0">
            <p id={labelId} className="text-sm font-medium">
              {label}
            </p>
            {file ? (
              <p className="text-xs break-all text-muted-foreground">
                {file.name}
              </p>
            ) : description ? (
              <p className="text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={trans({message: uploadLabel})}
            aria-describedby={fileError ? errorId : undefined}
            onClick={() => inputRef.current?.click()}
          >
            {file ? (
              <Trans message="Replace" />
            ) : (
              <Trans message="Choose file" />
            )}
          </Button>
          {file && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={trans({
                message: 'Remove :file',
                values: {file: file.name},
              })}
              onClick={() => {
                setFile(undefined);
                setFileError(undefined);
              }}
            >
              <XIcon />
            </Button>
          )}
        </div>
      </div>
      {fileError && (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {fileError === 'format' ? (
            <Trans message="Choose a JPG or PNG image." />
          ) : (
            <Trans message="Choose an image up to 4 MB." />
          )}
        </p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        hidden
        onChange={event => {
          selectFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
}
