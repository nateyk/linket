'use client';

import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import type {MouseEvent} from 'react';
import {Link} from 'react-router';
import type {HeaderMenuSection} from './linket-nav-links';

type MegaMenuProps = {
  sections: HeaderMenuSection[];
  ariaLabel?: string;
  mobile?: boolean;
  onDismiss?: () => void;
  onItemNavigate?: (href: string, e: MouseEvent<HTMLAnchorElement>) => void;
};

export function MegaMenu({
  sections,
  ariaLabel,
  mobile,
  onDismiss,
  onItemNavigate,
}: MegaMenuProps) {
  const grouped = sections.length > 1;

  return (
    <div
      aria-label={ariaLabel}
      className={cn(
        'grid gap-2',
        mobile
          ? 'p-1'
          : [
              'max-w-[calc(100vw-2rem)] p-2',
              grouped ? 'w-[560px] grid-cols-2' : 'w-[340px]',
            ],
      )}
    >
      {sections.map((section, index) => (
        <div
          key={section.id}
          className={cn(
            'min-w-0',
            !mobile && index > 1 && 'col-span-2 border-t border-border pt-2',
          )}
        >
          {section.label && (
            <p
              id={`feature-menu-${mobile ? 'mobile' : 'desktop'}-${section.id}`}
              className="px-3 py-2 text-xs font-semibold text-muted-foreground"
            >
              <Trans {...section.label} />
            </p>
          )}
          <ul
            aria-labelledby={
              section.label
                ? `feature-menu-${mobile ? 'mobile' : 'desktop'}-${section.id}`
                : undefined
            }
            className="grid gap-1"
          >
            {section.items.map(item => {
              const Icon = item.icon;
              const cardClassName = cn(
                'group/item flex items-start gap-3 rounded-card-sm text-start no-underline transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-solid',
                mobile ? 'min-h-11 p-2' : 'p-3',
              );

              const content = (
                <>
                  <span
                    className={cn(
                      'flex shrink-0 items-center justify-center rounded-card-sm bg-muted text-foreground transition-colors group-hover/item:bg-primary/10 group-hover/item:text-primary',
                      mobile ? 'size-8' : 'size-9',
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm leading-snug font-medium text-foreground">
                      <Trans {...item.label} />
                    </span>
                    {item.description && (
                      <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                        <Trans {...item.description} />
                      </span>
                    )}
                  </span>
                </>
              );

              return (
                <li key={item.id}>
                  {item.isRoute ? (
                    <Link
                      to={item.href}
                      className={cardClassName}
                      onClick={() => {
                        onDismiss?.();
                        if (
                          !mobile &&
                          document.activeElement instanceof HTMLElement
                        ) {
                          document.activeElement.blur();
                        }
                      }}
                    >
                      {content}
                    </Link>
                  ) : (
                    <a
                      href={item.href}
                      className={cardClassName}
                      onClick={e => {
                        onDismiss?.();
                        onItemNavigate?.(item.href, e);
                      }}
                    >
                      {content}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
