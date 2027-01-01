import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Separator} from '@shadcn/separator';
import type {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {resolveBiolinkButtonAppearance} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {formatMoney as formatPrice} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import type {Ref} from 'react';
import {
  BookOpenIcon,
  GraduationCapIcon,
  LockKeyholeIcon,
  ReceiptIcon,
  RefreshCwIcon,
  ShoppingBagIcon,
  TimerIcon,
  type LucideIcon,
} from 'lucide-react';
import type {PublicDigitalProduct} from '../digital-product-public-pages';
import {productTypeIcon} from './product-type';
import {biolinkSurfaceCard, biolinkSurfaceContent} from './surface';

export function ProductPricingCard({
  product,
  appearance,
  checkoutCancelled,
  checkoutFailed,
  submitting,
  completed = false,
  previewOnly = false,
  onBuy,
  actionRef,
}: {
  product: PublicDigitalProduct;
  appearance?: BiolinkAppearanceConfig | null;
  checkoutCancelled: boolean;
  checkoutFailed: boolean;
  submitting: boolean;
  completed?: boolean;
  previewOnly?: boolean;
  onBuy: () => void;
  actionRef?: Ref<HTMLDivElement>;
}) {
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);
  const isCourse = !!product.is_course;
  const isTelegram = product.type === 'telegram_access';
  const isFree = product.payment_mode === 'free';
  const lessons = product.lessons_count ?? 0;
  const chapters = product.chapters_count ?? 0;
  const files = product.files_count ?? 0;

  return (
    <Card.Root className={biolinkSurfaceCard}>
      <Card.Content className={cn(biolinkSurfaceContent, 'gap-4')}>
        <p
          className={cn(
            'min-w-0 text-3xl leading-none font-semibold tracking-tight tabular-nums break-words [overflow-wrap:anywhere]',
            !isCourse && 'sm:text-4xl',
          )}
        >
          {isFree ? (
            <Trans message="Free" />
          ) : (
            formatPrice(product.price_cents, product.currency)
          )}
        </p>

        {/* The Buy action stays pinned directly under the price so a
            cancelled/failed return never pushes the only recovery CTA below
            the fold — the alerts below it carry their own Try again. */}
        <div ref={actionRef}>
          <Button
            variant="ghost"
            className={cn('w-full', buttonAppearance.className)}
            style={buttonAppearance.style}
            size="lg"
            disabled={previewOnly || submitting || product.can_buy === false || completed}
            onClick={onBuy}
          >
            {isFree ? (
              <ShoppingBagIcon aria-hidden="true" />
            ) : (
              <LockKeyholeIcon aria-hidden="true" />
            )}
            {completed && isFree ? (
              <Trans message="Free order complete" />
            ) : product.can_buy === false ? (
              <Trans message="Temporarily unavailable" />
            ) : isFree ? (
              <Trans message="Get for free" />
            ) : (
              <Trans message="Buy now" />
            )}
          </Button>
        </div>

        {checkoutCancelled && !completed && (
          <Alert
            variant="warning"
            fillStyle="subtleFill"
            className="border-[var(--biolink-border,var(--color-border))]!"
          >
            <RefreshCwIcon className="text-[var(--biolink-muted-text,var(--color-muted-foreground))]!" />
            <Alert.Title>
              <Trans message="Checkout cancelled" />
            </Alert.Title>
            <Alert.Description className="text-[var(--biolink-muted-text,var(--color-muted-foreground))]!">
              <Trans message="Your product is still available when you are ready." />
            </Alert.Description>
            <Button
              variant="ghost"
              size="sm"
              className={cn('mt-3 w-fit', buttonAppearance.className)}
              style={buttonAppearance.style}
              disabled={submitting}
              onClick={onBuy}
            >
              <RefreshCwIcon />
              <Trans message="Try again" />
            </Button>
          </Alert>
        )}
        {checkoutFailed && !completed && (
          <Alert
            variant="destructive"
            fillStyle="subtleFill"
            className="border-[var(--biolink-border,var(--color-border))]!"
          >
            <RefreshCwIcon className="text-[var(--biolink-muted-text,var(--color-muted-foreground))]!" />
            <Alert.Title>
              <Trans message="Unable to start checkout" />
            </Alert.Title>
            <Alert.Description className="text-[var(--biolink-muted-text,var(--color-muted-foreground))]!">
              <Trans message="Please try again in a moment." />
            </Alert.Description>
            <Button
              variant="ghost"
              size="sm"
              className={cn('mt-3 w-fit', buttonAppearance.className)}
              style={buttonAppearance.style}
              disabled={submitting}
              onClick={onBuy}
            >
              <RefreshCwIcon />
              <Trans message="Try again" />
            </Button>
          </Alert>
        )}

        <Separator className="bg-[var(--biolink-border)]" />

        <ul className="flex flex-col gap-2 text-sm text-[var(--biolink-muted-text)]">
          {isCourse && lessons > 0 && (
            <IncludesItem icon={GraduationCapIcon}>
              <Trans
                message="[one :count lesson|other :count lessons]"
                values={{count: lessons}}
              />
            </IncludesItem>
          )}
          {isCourse && chapters > 0 && (
            <IncludesItem icon={BookOpenIcon}>
              <Trans
                message="[one :count chapter|other :count chapters]"
                values={{count: chapters}}
              />
            </IncludesItem>
          )}
          {isTelegram && <IncludesItem icon={productTypeIcon(product.type)}>
            {product.telegram_duration_days === 0 ? <Trans message="Private Telegram access with no set expiry" /> :
              <Trans message=":count days of private Telegram access" values={{count: product.telegram_duration_days ?? 0}} />}
          </IncludesItem>}
          {!isTelegram && (isCourse ? files > 0 : typeof product.files_count === 'number') && (
            <IncludesItem icon={productTypeIcon(product.type)}>
              <Trans
                message="[one :count file included|other :count files included]"
                values={{count: files}}
              />
            </IncludesItem>
          )}
          <IncludesItem icon={ShoppingBagIcon}>
            {isTelegram ? <Trans message="Connect and join from Purchases" /> : <Trans message="Access anytime from Purchases" />}
          </IncludesItem>
          <IncludesItem icon={TimerIcon}>
            {isFree ? (
              <Trans message="Free access, no payment required" />
            ) : (
              <Trans message="One-time payment, no subscription" />
            )}
          </IncludesItem>
          {!isFree && (
            <IncludesItem icon={ReceiptIcon}>
              {isTelegram ? <Trans message="Receipt by email" /> : <Trans message="Receipt and download links by email" />}
            </IncludesItem>
          )}
        </ul>
      </Card.Content>
    </Card.Root>
  );
}

function IncludesItem({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon
        className="mt-0.5 size-4 shrink-0 text-[var(--biolink-muted-text)]"
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 leading-5 [overflow-wrap:anywhere]">{children}</span>
    </li>
  );
}
