import {Button} from '@shadcn/button/button';
import {Input} from '@shadcn/forms/input/input';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {PlusIcon, Trash2Icon} from 'lucide-react';
import {ServiceFormField} from './service-form-field';
import {useRepeaterFocus} from './use-repeater-focus';

export const SERVICE_BUYER_QUESTIONS_MAX = 3;
export const SERVICE_BUYER_QUESTION_LENGTH = 160;

/**
 * Three optional, plain-text prompts. No arbitrary field schema or required
 * answer toggle; services without prompts retain the existing inquiry form.
 */
export function ServiceBuyerQuestionsField({
  questions,
  errors,
  onChange,
}: {
  questions: string[];
  errors: Record<string, string>;
  onChange: (questions: string[]) => void;
}) {
  const {trans} = useTrans();
  const atLimit = questions.length >= SERVICE_BUYER_QUESTIONS_MAX;
  const {addButtonRef, focusNext} = useRepeaterFocus(questions.length);

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-xs leading-5 text-muted-foreground">
        <Trans message="Optional. Ask up to three short questions with each service inquiry." />
      </p>
      {questions.map((question, index) => {
        const id = `buyer_questions.${index}`;
        return (
          <div key={index} className="min-w-0 border-b border-border pb-3">
            <ServiceFormField
              name={id}
              label={trans({
                message: 'Question :number',
                values: {number: index + 1},
              })}
              error={errors[id]}
              trailing={
                <span className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {question.length}/{SERVICE_BUYER_QUESTION_LENGTH}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={trans({
                      message: 'Remove question :number',
                      values: {number: index + 1},
                    })}
                    onClick={() => {
                      focusNext(
                        questions.length > 1
                          ? `buyer_questions.${Math.min(index, questions.length - 2)}`
                          : '',
                      );
                      onChange(
                        questions.filter((_, itemIndex) => itemIndex !== index),
                      );
                    }}
                  >
                    <Trash2Icon />
                  </Button>
                </span>
              }
            >
              <Input
                id={id}
                className="min-h-11"
                value={question}
                maxLength={SERVICE_BUYER_QUESTION_LENGTH}
                aria-invalid={!!errors[id]}
                placeholder={trans({message: 'e.g. What is your deadline?'})}
                onChange={event =>
                  onChange(
                    questions.map((value, itemIndex) =>
                      itemIndex === index ? event.target.value : value,
                    ),
                  )
                }
              />
            </ServiceFormField>
          </div>
        );
      })}
      <Button
        ref={addButtonRef}
        type="button"
        size="sm"
        variant="outline"
        className="min-h-11"
        disabled={atLimit}
        onClick={() => {
          if (atLimit) return;
          focusNext(`buyer_questions.${questions.length}`);
          onChange([...questions, '']);
        }}
      >
        <PlusIcon data-icon="inline-start" />
        <Trans message="Add question" />
      </Button>
      {atLimit && (
        <p className="text-xs text-muted-foreground">
          <Trans message="Maximum 3 buyer questions reached." />
        </p>
      )}
    </div>
  );
}
