import {cn} from '@ui/utils/cn';
import type {ReactNode} from 'react';

// Share the dashboard Get Pro treatment with the pricing CTA. The visual
// layer never captures pointer events or obscures keyboard focus.
export const proBeamButtonClassName =
  'relative z-10 w-full rounded-[inherit] border-0 bg-background text-foreground shadow-none hover:bg-accent focus-visible:outline-none';

export function ProBorderBeam({card = false}: {card?: boolean}) {
  return (
    <span
      aria-hidden="true"
      data-pro-beam={card ? 'card' : 'button'}
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden',
        card
          ? 'z-10 rounded-[inherit] p-px [mask-image:linear-gradient(#fff_0_0),linear-gradient(#fff_0_0)] [mask-clip:content-box,border-box] [mask-composite:exclude]'
          : 'rounded-button',
      )}
    >
      <span className={cn(
        'absolute -inset-full animate-spin motion-reduce:animate-none bg-[conic-gradient(from_0deg,transparent_0deg,transparent_290deg,var(--color-primary)_335deg,transparent_360deg)]',
        card ? '[animation-duration:4.5s] [animation-iteration-count:1]' : '[animation-duration:4s] [animation-iteration-count:1]',
      )} />
    </span>
  );
}

export function ProBeamFrame({children, className, active = true}: {
  children: ReactNode;
  className?: string;
  active?: boolean;
}) {
  return (
    <span className={cn(
      'relative inline-flex max-w-full rounded-button bg-border/60 p-px',
      'focus-within:ring-2 focus-within:ring-foreground focus-within:ring-offset-2 focus-within:ring-offset-background',
      className,
    )}>
      {active && <ProBorderBeam />}
      {children}
    </span>
  );
}
