import {useAuth} from '@common/auth/use-auth';
import {ProBeamFrame, proBeamButtonClassName} from '@common/billing/upgrade/pro-border-beam';
import {LinkButton} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {Gem} from 'lucide-react';
import {ComponentProps} from 'react';

export function UpgradeButton({
  children,
  className,
  color = 'primary',
  variant = 'outline',
  ...props
}: Partial<ComponentProps<typeof LinkButton>>) {
  const {isSubscribed} = useAuth();
  const destination = isSubscribed
    ? '/account-settings/billing/change-plan'
    : '/pricing';
  const label = children ?? (
    isSubscribed ? <Trans message="Manage plan" /> : <Trans message="Get Pro" />
  );

  // Preserve the solid CTA in usage dialogs; animate only outline buttons.
  if (variant !== 'outline') {
    return (
      <LinkButton
        to={destination}
        variant={variant}
        color={color}
        className={className}
        {...props}
      >
        {label}
      </LinkButton>
    );
  }

  return (
    <ProBeamFrame className={className}>
      <LinkButton
        to={destination}
        variant="outline"
        color={color}
        className={proBeamButtonClassName}
        {...props}
      >
        <Gem aria-hidden="true" className="size-4 text-primary" />
        {label}
      </LinkButton>
    </ProBeamFrame>
  );
}
