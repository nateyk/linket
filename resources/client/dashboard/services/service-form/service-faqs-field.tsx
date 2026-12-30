import {Button} from '@shadcn/button/button';
import {Input} from '@shadcn/forms/input/input';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {PlusIcon, Trash2Icon} from 'lucide-react';
import {ServiceFormField} from './service-form-field';
import {useRepeaterFocus} from './use-repeater-focus';
import type {ServiceFormFaq} from '../service-form-state';

export const SERVICE_FAQS_MAX = 20;

/**
 * FAQ repeater. Empty rows remain optional, while a row with meaningful
 * creator input is kept visible and the page-level pre-save validation asks
 * the creator to complete or remove it instead of silently dropping the work.
 */
export function ServiceFaqsField({
  faqs,
  errors,
  onChange,
}: {
  faqs: ServiceFormFaq[];
  errors: Record<string, string>;
  onChange: (faqs: ServiceFormFaq[]) => void;
}) {
  const {trans} = useTrans();
  const atLimit = faqs.length >= SERVICE_FAQS_MAX;
  const {addButtonRef, focusNext} = useRepeaterFocus(faqs.length);

  const update = (index: number, patch: Partial<ServiceFormFaq>) => {
    onChange(
      faqs.map((item, itemIndex) =>
        itemIndex === index ? {...item, ...patch} : item,
      ),
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-xs leading-5 text-muted-foreground">
        <Trans message="Answer what you would otherwise answer by DM." />
      </p>
      {faqs.map((faq, index) => (
        <fieldset
          key={faq.id ?? `new-${index}`}
          className="min-w-0 space-y-3 border-b border-border pb-3"
        >
          <legend className="sr-only">
            <Trans message="Question :number" values={{number: index + 1}} />
          </legend>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">
              <Trans message="Question :number" values={{number: index + 1}} />
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 shrink-0 text-muted-foreground hover:text-destructive"
              aria-label={trans({
                message: 'Remove FAQ :number',
                values: {number: index + 1},
              })}
              onClick={() => {
                focusNext(
                  faqs.length > 1
                    ? `faqs.${Math.min(index, faqs.length - 2)}.question`
                    : '',
                );
                onChange(faqs.filter((_, itemIndex) => itemIndex !== index));
              }}
            >
              <Trash2Icon />
            </Button>
          </div>

          <ServiceFormField
            name={`faqs.${index}.question`}
            label={trans({message: 'Question'})}
            error={errors[`faqs.${index}.question`]}
          >
            <Input
              id={`faqs.${index}.question`}
              className="min-h-11"
              value={faq.question}
              maxLength={240}
              onChange={event => update(index, {question: event.target.value})}
              placeholder={trans({
                message: 'e.g. Delivery time?',
              })}
              aria-invalid={!!errors[`faqs.${index}.question`]}
            />
          </ServiceFormField>

          <ServiceFormField
            name={`faqs.${index}.answer`}
            label={trans({message: 'Answer'})}
            error={errors[`faqs.${index}.answer`]}
          >
            <Textarea
              id={`faqs.${index}.answer`}
              rows={3}
              maxLength={3000}
              value={faq.answer}
              onChange={event => update(index, {answer: event.target.value})}
              aria-invalid={!!errors[`faqs.${index}.answer`]}
            />
          </ServiceFormField>
        </fieldset>
      ))}

      <Button
        ref={addButtonRef}
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 self-start"
        disabled={atLimit}
        onClick={() => {
          if (faqs.length >= SERVICE_FAQS_MAX) return;
          focusNext(`faqs.${faqs.length}.question`);
          onChange([...faqs, {question: '', answer: ''}]);
        }}
      >
        <PlusIcon data-icon="inline-start" />
        <Trans message="Add FAQ" />
      </Button>
      {atLimit && (
        <p className="text-xs leading-5 text-muted-foreground">
          <Trans
            message="Maximum :count FAQs reached."
            values={{count: SERVICE_FAQS_MAX}}
          />
        </p>
      )}
    </div>
  );
}
