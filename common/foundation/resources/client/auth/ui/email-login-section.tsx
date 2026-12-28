import {
  emailLoginOptions,
  requestEmailLoginCodeOptions,
} from '@common/auth/auth-queries';
import {useHandleLoginSuccess} from '@common/auth/requests/use-login';
import {onFormQueryError} from '@common/http/errors/on-form-query-error';
import {Button} from '@shadcn/button/button';
import {Checkbox} from '@shadcn/forms/checkbox/checkbox';
import {Field} from '@shadcn/forms/field';
import {HookForm} from '@shadcn/forms/form/hook-form';
import {Input} from '@shadcn/forms/input/input';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useMutation} from '@tanstack/react-query';
import {useState} from 'react';
import {useForm} from 'react-hook-form';

interface EmailLoginValues {
  email: string;
  code: string;
  remember: boolean;
}

interface EmailLoginSectionProps {
  onUsePassword: () => void;
  onTwoFactorChallenge: () => void;
  email?: string;
}

export function EmailLoginSection({
  onUsePassword,
  onTwoFactorChallenge,
  email,
}: EmailLoginSectionProps) {
  const [codeRequested, setCodeRequested] = useState(false);
  const form = useForm<EmailLoginValues>({
    defaultValues: {email: email ?? '', code: '', remember: true},
  });
  const requestCode = useMutation(requestEmailLoginCodeOptions());
  const login = useMutation(emailLoginOptions());
  const handleLoginSuccess = useHandleLoginSuccess();

  const submit = (values: EmailLoginValues) => {
    if (!codeRequested) {
      requestCode.mutate(
        {email: values.email},
        {
          onSuccess: () => setCodeRequested(true),
          onError: error => onFormQueryError(error, form),
        },
      );
      return;
    }

    login.mutate(values, {
      onSuccess: response => {
        if (response.two_factor) {
          onTwoFactorChallenge();
        } else {
          void handleLoginSuccess(response);
        }
      },
      onError: error => onFormQueryError(error, form),
    });
  };

  return (
    <HookForm.Root form={form} onSubmit={submit}>
      <Field.Group className="gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">
            <Trans message="Continue with email" />
          </h2>
          <p className="text-sm text-muted-foreground">
            <Trans message="We’ll email you a one-time sign-in code." />
          </p>
        </div>

        <HookForm.Field
          name="email"
          className="gap-1.5"
          invalid={!!form.formState.errors.email || undefined}
          disabled={codeRequested}
        >
          <Field.Label htmlFor="email-login-email">
            <Trans message="Email Address" />
          </Field.Label>
          <Input
            id="email-login-email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
          <Field.Error />
        </HookForm.Field>

        {codeRequested ? (
          <HookForm.Field
            name="code"
            className="gap-1.5"
            invalid={!!form.formState.errors.code || undefined}
          >
            <Field.Label htmlFor="email-login-code">
              <Trans message="Sign-in code" />
            </Field.Label>
            <Input
              id="email-login-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              required
            />
            <Field.Description>
              <Trans message="Enter the 6-digit code from your email. It expires in 10 minutes." />
            </Field.Description>
            <Field.Error />
          </HookForm.Field>
        ) : null}

        <HookForm.Field name="remember">
          <Field.Root orientation="horizontal">
            <Checkbox id="email-login-remember" />
            <Field.Label
              htmlFor="email-login-remember"
              className="font-normal text-muted-foreground"
            >
              <Trans message="Remember me" />
            </Field.Label>
          </Field.Root>
        </HookForm.Field>

        <Button
          className="w-full"
          size="lg"
          type="submit"
          variant="default"
          color="primary"
          disabled={requestCode.isPending || login.isPending}
        >
          {(requestCode.isPending || login.isPending) && (
            <Spinner data-icon="inline-start" />
          )}
          <Trans
            message={codeRequested ? 'Continue' : 'Email me a sign-in code'}
          />
        </Button>

        <Button type="button" variant="ghost" onClick={onUsePassword}>
          <Trans message="Use password instead" />
        </Button>
      </Field.Group>
    </HookForm.Root>
  );
}
