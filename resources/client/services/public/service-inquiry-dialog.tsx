import {apiClient} from '@common/http/query-client';
import type {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {
  biolinkDialogCloseClassName,
  biolinkDialogSurfaceClassName,
  biolinkFormFieldClassName,
  resolveBiolinkButtonAppearance,
  resolveBiolinkPublicAppearanceStyle,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Input} from '@shadcn/forms/input/input';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Spinner} from '@shadcn/spinner/spinner';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {CheckCircle2Icon, CircleAlertIcon, XIcon} from 'lucide-react';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {
  buildInquiryPayload,
  emptyInquiryForm,
  validateInquiryForm,
  type InquiryErrors,
  type InquiryFormState,
} from './service-inquiry-form';

const EMPTY_BUYER_QUESTIONS: string[] = [];

export function ServiceInquiryDialog({
  open,
  onOpenChange,
  endpoint,
  packageId,
  packageName,
  buyerQuestions = EMPTY_BUYER_QUESTIONS,
  appearance,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  endpoint: string;
  packageId?: number;
  packageName?: string;
  buyerQuestions?: string[];
  appearance?: BiolinkAppearanceConfig | null;
}) {
  const {trans} = useTrans();
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState<InquiryFormState>(() =>
    emptyInquiryForm(packageId, buyerQuestions),
  );
  const [errors, setErrors] = useState<InquiryErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string>();

  useEffect(() => {
    if (open) {
      setForm(emptyInquiryForm(packageId, buyerQuestions));
      setErrors({});
      setSent(false);
      setServerError(undefined);
    }
  }, [open, packageId, buyerQuestions]);

  const update = (key: keyof InquiryFormState, value: string) => {
    setForm(current => ({...current, [key]: value}));
    setErrors(current => {
      if (!current[key as keyof InquiryErrors]) return current;
      const next = {...current};
      delete next[key as keyof InquiryErrors];
      return next;
    });
  };

  const updateAnswer = (index: number, value: string) => {
    setForm(current => ({
      ...current,
      answers: (current.answers ?? []).map((answer, position) =>
        position === index ? value : answer,
      ),
    }));
    setErrors(current => {
      if (!current.answers?.[index]) return current;
      const nextAnswers = {...current.answers};
      delete nextAnswers[index];
      return {...current, answers: nextAnswers};
    });
  };

  const submit = async () => {
    if (submitting) return;
    const nextErrors = validateInquiryForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    setServerError(undefined);

    try {
      await apiClient.post(endpoint, buildInquiryPayload(form));
      setSent(true);
    } catch (reason) {
      setServerError(
        reason instanceof Error
          ? reason.message
          : trans({message: 'Unable to send inquiry.'}),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={nextOpen => {
        if (!submitting || nextOpen) onOpenChange(nextOpen);
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content
          showCloseButton={false}
          className={cn(biolinkDialogSurfaceClassName, 'gap-4 p-4 sm:p-6')}
          style={resolveBiolinkPublicAppearanceStyle(appearance)}
          initialFocus={interaction =>
            interaction === 'touch' ||
            window.matchMedia?.('(pointer: coarse)').matches
              ? titleRef.current
              : nameInputRef.current
          }
        >
          <Dialog.CloseButton
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className={cn(
                  biolinkDialogCloseClassName,
                  'absolute inset-e-2 top-2 sm:inset-e-3 sm:top-3',
                )}
              />
            }
            disabled={submitting}
            aria-label={trans({message: 'Close dialog'})}
          >
            <XIcon aria-hidden="true" />
          </Dialog.CloseButton>
          <Dialog.Header className="pe-8">
            <Dialog.Title
              ref={titleRef}
              tabIndex={-1}
              className="text-xl leading-tight font-semibold tracking-tight outline-none"
            >
              <Trans message="Request a quote" />
            </Dialog.Title>
            <Dialog.Description className="leading-6 [overflow-wrap:anywhere] text-[var(--biolink-muted-text)]">
              {packageName ? (
                <Trans
                  message="Tell the creator about your project. They will reply with a quote for the :package package."
                  values={{package: packageName}}
                />
              ) : (
                <Trans message="Tell the creator about your project. They will reply with a quote." />
              )}
            </Dialog.Description>
          </Dialog.Header>

          {sent ? (
            <div className="flex flex-col gap-4">
              <div role="status" className="flex items-start gap-3">
                <CheckCircle2Icon
                  className="size-5 shrink-0 text-[var(--biolink-positive)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-base leading-tight font-semibold">
                    <Trans message="Inquiry sent" />
                  </p>
                  <p className="mt-1 text-sm text-[var(--biolink-muted-text)]">
                    <Trans message="The creator will contact you soon." />
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                className={cn('min-h-11 w-full', buttonAppearance.className)}
                style={buttonAppearance.style}
                onClick={() => onOpenChange(false)}
              >
                <Trans message="Done" />
              </Button>
            </div>
          ) : (
            <form
              noValidate
              className="flex flex-col gap-3"
              onSubmit={event => {
                event.preventDefault();
                void submit();
              }}
            >
              {serverError && (
                <Alert variant="destructive">
                  <CircleAlertIcon />
                  {serverError}
                </Alert>
              )}

              <InquiryField
                id="inquiry-name"
                label={<Trans message="Name" />}
                error={errors.name}
              >
                <Input
                  ref={nameInputRef}
                  id="inquiry-name"
                  className={biolinkFormFieldClassName}
                  autoComplete="name"
                  value={form.name}
                  onChange={event => update('name', event.target.value)}
                  aria-invalid={!!errors.name}
                  aria-describedby={
                    errors.name ? 'inquiry-name-error' : undefined
                  }
                />
              </InquiryField>

              <InquiryField
                id="inquiry-email"
                label={<Trans message="Email" />}
                error={errors.email}
              >
                <Input
                  id="inquiry-email"
                  className={biolinkFormFieldClassName}
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={event => update('email', event.target.value)}
                  aria-invalid={!!errors.email}
                  aria-describedby={
                    errors.email ? 'inquiry-email-error' : undefined
                  }
                />
              </InquiryField>

              <InquiryField
                id="inquiry-phone"
                label={<Trans message="Phone" />}
                optional
              >
                <Input
                  id="inquiry-phone"
                  className={biolinkFormFieldClassName}
                  type="tel"
                  autoComplete="tel"
                  dir="ltr"
                  value={form.phone}
                  onChange={event => update('phone', event.target.value)}
                />
              </InquiryField>

              <InquiryField
                id="inquiry-message"
                label={<Trans message="Message" />}
                error={errors.message}
              >
                <Textarea
                  id="inquiry-message"
                  className={cn(biolinkFormFieldClassName, 'h-auto')}
                  rows={3}
                  value={form.message}
                  onChange={event => update('message', event.target.value)}
                  aria-invalid={!!errors.message}
                  aria-describedby={
                    errors.message ? 'inquiry-message-error' : undefined
                  }
                  placeholder={trans(
                    message(
                      'I need a logo for my business. Here is what I have in mind...',
                    ),
                  )}
                />
              </InquiryField>

              {buyerQuestions.length > 0 && (
                <section
                  className="flex min-w-0 flex-col gap-3 border-t border-[color:var(--biolink-border)] pt-3"
                  aria-label={trans({message: 'Questions from the creator'})}
                >
                  <p className="text-sm font-semibold">
                    <Trans message="Questions from the creator" />
                  </p>
                  {buyerQuestions.map((question, index) => {
                    const id = `inquiry-answer-${index}`;
                    return (
                      <InquiryField
                        key={id}
                        id={id}
                        label={question}
                        optional
                        error={errors.answers?.[index]}
                      >
                        <Textarea
                          id={id}
                          className={cn(biolinkFormFieldClassName, 'h-auto')}
                          rows={2}
                          maxLength={500}
                          value={form.answers?.[index] ?? ''}
                          onChange={event =>
                            updateAnswer(index, event.target.value)
                          }
                          aria-invalid={!!errors.answers?.[index]}
                          aria-describedby={
                            errors.answers?.[index] ? `${id}-error` : undefined
                          }
                        />
                      </InquiryField>
                    );
                  })}
                </section>
              )}

              <Button
                type="submit"
                variant="ghost"
                className={cn('min-h-11 w-full', buttonAppearance.className)}
                style={buttonAppearance.style}
                disabled={submitting}
              >
                {submitting && <Spinner />}
                <Trans message="Send inquiry" />
              </Button>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function InquiryField({
  id,
  label,
  error,
  optional = false,
  children,
}: {
  id: string;
  label: ReactNode;
  error?: 'required' | 'invalid' | 'too_long';
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-sm font-medium [overflow-wrap:anywhere]"
      >
        {label}
        {optional && (
          <span className="ms-1 text-xs font-normal text-[var(--biolink-muted-text)]">
            <Trans message="(optional)" />
          </span>
        )}
      </label>
      {children}
      {error === 'required' && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          <Trans message="This field is required." />
        </p>
      )}
      {error === 'invalid' && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          <Trans message="Enter a valid email address." />
        </p>
      )}
      {error === 'too_long' && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          <Trans message="Keep your answer to 500 characters or fewer." />
        </p>
      )}
    </div>
  );
}
