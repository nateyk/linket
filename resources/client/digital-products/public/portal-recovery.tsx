import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {
  MailCheckIcon,
  MailIcon,
  PackageOpenIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import {apiClient} from '@common/http/query-client';
import {parseApiError} from '@common/http/errors/parsed-api-error';
import {useEffect, useRef, useState} from 'react';
import {useLocation, useNavigate} from 'react-router';
import {PORTAL_EMAIL_KEY} from './portal-order-types';
import {AuthLayoutV2} from '@common/auth/ui/auth-layout/auth-layout-v2';

const RESEND_SECONDS = 30;

type RecoveryError = 'email' | 'code' | 'request' | 'expired' | 'verify' | 'throttled';

export function RecoveryRequest({onVerified}: {onVerified?: () => Promise<void>}) {
  const navigate = useNavigate();
  const {pathname, search, hash} = useLocation();
  const {trans} = useTrans();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const focusAfterRequest = useRef(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<RecoveryError>();

  useEffect(() => {
    if (!sent || seconds === 0) return;
    const timer = window.setTimeout(() => setSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds, sent]);

  useEffect(() => {
    if (submitting || !focusAfterRequest.current) return;
    focusAfterRequest.current = false;
    const input = fieldRef.current;
    input?.focus();
    if (error === 'expired' && input) input.select();
  }, [sent, submitting, error]);

  const requestCode = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('email');
      return;
    }

    setSubmitting(true);
    setError(undefined);
    try {
      await apiClient.post('/api/v1/public/my-portal/request-code', {
        email: email.trim(),
      });
      setCode('');
      focusAfterRequest.current = true;
      setSent(true);
      setSeconds(RESEND_SECONDS);
    } catch (reason) {
      setError(parseApiError(reason).status === 429 ? 'throttled' : 'request');
    } finally {
      setSubmitting(false);
    }
  };

  const verifyCode = async () => {
    if (!/^\d{6}$/.test(code)) {
      setError('code');
      return;
    }

    setSubmitting(true);
    setError(undefined);
    try {
      await apiClient.post('/api/v1/public/my-portal/verify-code', {
        email: email.trim(),
        code,
      });
      try {
        sessionStorage.setItem(PORTAL_EMAIL_KEY, email.trim());
      } catch {
        // ignore storage failures
      }
      if (onVerified) {
        await onVerified();
      } else {
        navigate(`${pathname}${search}${hash}`, {replace: true});
      }
    } catch (reason) {
      const {status} = parseApiError(reason);
      focusAfterRequest.current = status === 422;
      setError(status === 422 ? 'expired' : status === 429 ? 'throttled' : 'verify');
    } finally {
      setSubmitting(false);
    }
  };

  const changeEmail = () => {
    focusAfterRequest.current = true;
    setSent(false);
    setCode('');
    setSeconds(0);
    setError(undefined);
  };

  return (
    <AuthLayoutV2 audience="portal">
      <section className="w-full">
          <div className="mb-7 flex flex-col items-start gap-4 text-left">
            <span className="flex size-11 items-center justify-center rounded-lg border border-border bg-muted/60 text-primary">
              {sent ? (
                <MailCheckIcon className="size-6" aria-hidden="true" />
              ) : (
                <PackageOpenIcon className="size-6" aria-hidden="true" />
              )}
            </span>
            <div className="space-y-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {sent ? (
                  <Trans message="Check your inbox" />
                ) : (
                  <Trans message="Your purchases" />
                )}
              </h1>
              <p className="text-sm leading-6 text-muted-foreground">
                {sent ? (
                  <Trans message="If paid purchases match this email address, you'll receive a 6-digit sign-in code. Use the most recent code." />
                ) : (
                  <Trans message="Enter the email used at checkout to receive a 6-digit sign-in code." />
                )}
              </p>
            </div>
          </div>

          {sent ? (
            <div className="flex flex-col gap-5">
              <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                <span className="min-w-0 truncate text-sm font-medium" title={email.trim()}>
                  {email.trim()}
                </span>
                <button
                  type="button"
                  onClick={changeEmail}
                  disabled={submitting}
                  className="shrink-0 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-50"
                >
                  <Trans message="Change" />
                </button>
              </div>

              <form
                className="flex flex-col gap-4"
                onSubmit={event => {
                  event.preventDefault();
                  void verifyCode();
                }}
              >
                <Field.Root invalid={error === 'code' || error === 'expired'}>
                  <Field.Label htmlFor="purchase-code">
                    <Trans message="Sign-in code" />
                  </Field.Label>
                  <PurchaseCodeInput
                    inputRef={fieldRef}
                    code={code}
                    disabled={submitting}
                    invalid={error === 'code' || error === 'expired'}
                    onChange={value => {
                      setCode(value);
                      if (error && error !== 'email' && error !== 'request') {
                        setError(undefined);
                      }
                    }}
                    label={trans({message: 'Sign-in code'})}
                  />
                  {error === 'code' && (
                    <Field.Error id="purchase-code-error">
                      <Trans message="Enter the 6-digit code from your email." />
                    </Field.Error>
                  )}
                </Field.Root>

                <RecoveryProblem error={error} />

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={submitting || code.length !== 6}
                >
                  {submitting ? <Spinner /> : <ShieldCheckIcon />}
                  <Trans message="Verify code" />
                </Button>
              </form>

              <p className="text-center text-sm text-muted-foreground">
                {seconds > 0 ? (
                  <>
                    <Trans message="Resend code in" />{' '}
                    <span className="font-medium tabular-nums text-foreground">
                      0:{String(seconds).padStart(2, '0')}
                    </span>
                  </>
                ) : (
                  <>
                    <Trans message="Didn't get the code?" />{' '}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void requestCode()}
                      className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-50"
                    >
                      <Trans message="Resend code" />
                    </button>
                  </>
                )}
              </p>
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={event => {
                event.preventDefault();
                void requestCode();
              }}
            >
              <Field.Root invalid={error === 'email' ? true : undefined}>
                <Field.Label htmlFor="purchase-recovery-email">
                  <Trans message="Email address" />
                </Field.Label>
                <Input
                  ref={fieldRef}
                  id="purchase-recovery-email"
                  type="email"
                  autoComplete="email"
                  placeholder={trans({message: 'you@example.com'})}
                  value={email}
                  onChange={event => {
                    setEmail(event.target.value);
                    if (error === 'email') setError(undefined);
                  }}
                  disabled={submitting}
                  bindToHookForm={false}
                  aria-invalid={error === 'email' ? true : undefined}
                />
                {error === 'email' && (
                  <Field.Error>
                    <Trans message="Enter a valid email address." />
                  </Field.Error>
                )}
              </Field.Root>
              <RecoveryProblem error={error} />
              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? <Spinner /> : <MailIcon />}
                <Trans message="Email me a sign-in code" />
              </Button>
              <p className="text-center text-xs leading-5 text-muted-foreground">
                <Trans message="For your privacy, we show purchase details only after you verify your email code." />
              </p>
            </form>
          )}
      </section>
    </AuthLayoutV2>
  );
}

function PurchaseCodeInput({
  inputRef,
  code,
  disabled,
  invalid,
  label,
  onChange,
}: {
  inputRef: React.Ref<HTMLInputElement>;
  code: string;
  disabled: boolean;
  invalid: boolean;
  label: string;
  onChange: (code: string) => void;
}) {
  const activeSlot = Math.min(code.length, 5);

  return (
    <div className="group relative w-full">
      <input
        ref={inputRef}
        id="purchase-code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        value={code}
        onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? 'purchase-code-error' : undefined}
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0 outline-none disabled:cursor-not-allowed"
      />
      <div className="flex gap-2" aria-hidden="true">
        {Array.from({length: 6}, (_, index) => {
          const isActive = index === activeSlot;
          return (
            <span
              key={index}
              data-testid="purchase-otp-slot"
              className={cn(
                'flex h-12 min-w-0 flex-1 items-center justify-center rounded-input border border-input bg-background text-lg font-semibold tabular-nums transition-colors',
                isActive &&
                  !invalid &&
                  'group-focus-within:border-primary group-focus-within:bg-primary/5 group-focus-within:ring-2 group-focus-within:ring-primary/25 group-has-[:focus-visible]:outline-2 group-has-[:focus-visible]:outline-offset-2 group-has-[:focus-visible]:outline-primary',
                invalid && 'border-destructive',
                isActive &&
                  invalid &&
                  'group-focus-within:ring-2 group-focus-within:ring-destructive/25 group-has-[:focus-visible]:outline-2 group-has-[:focus-visible]:outline-offset-2 group-has-[:focus-visible]:outline-destructive',
                disabled && 'opacity-60',
              )}
            >
              {code[index] ? (
                code[index]
              ) : isActive && !disabled ? (
                <span className="hidden h-5 w-px animate-pulse bg-foreground group-focus-within:block" />
              ) : (
                ''
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function RecoveryProblem({error}: {error?: RecoveryError}) {
  if (!error || error === 'email' || error === 'code') return null;

  return (
    <Alert variant="destructive" fillStyle="subtleFill">
      <MailIcon />
      <Alert.Title>
        <Trans message="Unable to continue" />
      </Alert.Title>
      <Alert.Description>
        {error === 'request' && (
          <Trans message="We could not submit your request. Please try again." />
        )}
        {error === 'expired' && (
          <span id="purchase-code-error">
            <Trans message="That sign-in code is invalid or has expired." />
          </span>
        )}
        {error === 'verify' && (
          <Trans message="We could not verify your code. Please try again." />
        )}
        {error === 'throttled' && (
          <Trans message="Too many attempts. Wait a moment and try again." />
        )}
      </Alert.Description>
    </Alert>
  );
}
