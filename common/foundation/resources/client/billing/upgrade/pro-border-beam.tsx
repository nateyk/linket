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
        'pointer-events-none absolute inset-0 overflow-hidden [container-type:size] motion-reduce:hidden',
        card
          ? 'z-10 rounded-[inherit] p-px [mask-image:linear-gradient(#fff_0_0),linear-gradient(#fff_0_0)] [mask-clip:content-box,border-box] [mask-composite:exclude]'
          : 'rounded-button',
      )}
    >
      {/* A centered square larger than the frame diagonal keeps the beam
          visible throughout a rotation, including on very wide buttons. */}
      <span className="absolute top-1/2 left-1/2 aspect-square w-[max(150cqw,150cqh)] -translate-x-1/2 -translate-y-1/2">
        <span
          data-pro-beam-rotor
          className={cn(
            'absolute inset-0 animate-spin [animation-iteration-count:infinite] motion-reduce:animate-none bg-[conic-gradient(from_0deg,transparent_0deg,transparent_290deg,var(--color-primary)_335deg,transparent_360deg)]',
            card ? '[animation-duration:4.5s]' : '[animation-duration:4s]',
          )}
        />
      </span>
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
