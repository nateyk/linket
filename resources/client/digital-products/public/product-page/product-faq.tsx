import {Accordion} from '@shadcn/accordion/accordion';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {Trans} from '@ui/i18n/trans';
import type {ReactNode} from 'react';
import type {PublicDigitalProduct} from '../digital-product-public-pages';
import {
  biolinkAccordionContent,
  biolinkAccordionItem,
  biolinkAccordionRoot,
  biolinkAccordionTrigger,
} from './surface';

type FaqEntry = {
  question: ReactNode;
  answer: ReactNode;
};

/**
 * Pre-purchase FAQ rendered inside the overview card. Every question and
 * answer is system copy (<Trans>); the only product-specific value
 * interpolated is the server-published file-format hint for this product
 * type (App\Storefront\ProductFileFormats via bootstrap data).
 *
 * Only system-true questions are asked: receipt delivery, account Purchases
 * and guest recovery, file formats and guest checkout — plus the one refund
 * stance this repo can state as fact: delivery is instant, so refunds rest
 * with the creator. No window, guarantee, or support promise is offered
 * because none exists to state.
 */
export function ProductFaq({product, previewOnly = false}: {product: PublicDigitalProduct; previewOnly?: boolean}) {
  const isCourse = !!product.is_course;
  const isTelegram = product.type === 'telegram_access';
  const isFree = product.payment_mode === 'free';
  const formats = getBootstrapData()?.product_file_formats;
  const formatHint = formats
    ? isCourse || isTelegram
      ? undefined
      : formats[(product.type ?? 'digital') as keyof typeof formats]?.hint
    : undefined;

  const entries: FaqEntry[] = [
    {
      question: <Trans message="How do I receive my purchase?" />,
      answer: isTelegram ? (
        <Trans message="After payment is confirmed, sign in with your checkout email and open Purchases to connect Telegram and request to join the private group or channel." />
      ) : isFree ? (
        <Trans message="Complete the free checkout, then use your checkout email to access the product in Purchases." />
      ) : isCourse ? (
        <Trans message="As soon as your payment is confirmed, we email your receipt to the address you used at checkout." />
      ) : (
        <Trans message="As soon as your payment is confirmed, we email a receipt with your protected download links to the address you used at checkout." />
      ),
    },
    {
      question: <Trans message="How do I access my purchase later?" />,
      answer: (
        <Trans
          message="Sign in to :link with your checkout email. If you purchased as a guest, use :recovery to recover your purchase by email."
          values={{link: <PurchasesLink previewOnly={previewOnly} />, recovery: <PurchaseRecoveryLink previewOnly={previewOnly} />}}
        />
      ),
    },
  ];

  if (isTelegram) {
    entries.push({question: <Trans message="Does access renew automatically?" />, answer: <Trans message="No. This is a one-time payment for the stated access duration." />});
  } else if (isCourse) {
    entries.push({
      question: <Trans message="How do I start my course?" />,
      answer: (
        <Trans
          message="Course access is added to the account with your checkout email. Create or sign in to that account to find your course in :link."
          values={{link: <PurchasesLink courses previewOnly={previewOnly} />}}
        />
      ),
    });
  } else if (formatHint) {
    entries.push({
      question: <Trans message="Which file formats does this product use?" />,
      answer: (
        <Trans
          message="Files for this product type are provided as :hint."
          values={{hint: formatHint}}
        />
      ),
    });
  }

  entries.push({
    question: <Trans message="Do I need an account to buy?" />,
    answer: (
      <Trans message="No — checkout only asks for your name and email, and your purchases stay tied to that email address." />
    ),
  });

  if (!isFree) {
    entries.push({
      question: <Trans message="What is the refund policy?" />,
      answer: (
        <Trans message="Digital delivery is instant; refunds are at the creator's discretion. Contact the creator through their store if something is wrong with your purchase." />
      ),
    });
  }

  return (
    <section className="flex min-w-0 flex-col gap-3 border-t border-[var(--biolink-border)] pt-5">
      <h3 className="text-sm font-semibold">
        <Trans message="Frequently asked questions" />
      </h3>
      <Accordion.Root
        defaultValue={['0']}
        className={biolinkAccordionRoot}
      >
        {entries.map((entry, index) => (
          <Accordion.Item
            key={index}
            value={String(index)}
            className={biolinkAccordionItem}
          >
            <Accordion.Trigger
              headingRender={<h4 />}
              className={biolinkAccordionTrigger}
            >
              <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                {entry.question}
              </span>
            </Accordion.Trigger>
            <Accordion.Content className={biolinkAccordionContent}>
              {entry.answer}
            </Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </section>
  );
}

function PurchasesLink({courses = false, previewOnly = false}: {courses?: boolean; previewOnly?: boolean}) {
  if (previewOnly) return <Trans message="Purchases" />;
  return (
    <a
      href={courses ? "/account/purchases?section=courses" : "/account/purchases?section=orders"}
      className="font-medium text-[var(--biolink-text)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      <Trans message="Purchases" />
    </a>
  );
}

function PurchaseRecoveryLink({previewOnly = false}: {previewOnly?: boolean}) {
  if (previewOnly) return <Trans message="purchase recovery" />;
  return (
    <a
      href="/myportal?recovery=1"
      className="font-medium text-[var(--biolink-text)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      <Trans message="purchase recovery" />
    </a>
  );
}
