import {purchaseActionBase} from './account-purchases-paths';
import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {
  RadioGroup,
  RadioGroupItem,
} from '@shadcn/forms/radio-group/radio-group';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Spinner} from '@shadcn/spinner/spinner';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {toast} from '@ui/toast/toast';
import {cn} from '@ui/utils/cn';
import {StarIcon} from 'lucide-react';
import {useRef, useState, type FormEvent} from 'react';
import type {PortalOrder, PortalOrderReview} from './portal-order-types';
import {portalCsrfHeaders} from './portal-pack-actions';

const ratingOptions = [1, 2, 3, 4, 5];

export function PortalReviewDialog({
  order,
  account = false,
  onClose,
  onSaved,
}: {
  order: PortalOrder;
  account?: boolean;
  onClose: () => void;
  onSaved: (review: PortalOrderReview) => void;
}) {
  const [stars, setStars] = useState(order.review?.stars ?? 0);
  const [title, setTitle] = useState(order.review?.title ?? '');
  const [review, setReview] = useState(order.review?.review ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const saving = useRef(false);
  const {trans} = useTrans();
  const hasRating = ratingOptions.includes(stars);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hasRating || saving.current) return;

    saving.current = true;
    setSubmitting(true);
    setError(undefined);
    let savedReview: PortalOrderReview;
    try {
      const headers = await portalCsrfHeaders();
      const response = await apiClient.post<{review: PortalOrderReview}>(
        `${purchaseActionBase(account)}/${order.id}/review`,
        {
          stars,
          title: title.trim() || null,
          review: review.trim() || null,
        },
        {headers},
      );
      savedReview = response.data.review;
    } catch (reason) {
      const apiMessage = getApiErrorMessage(reason);
      setError(
        apiMessage === 'An error occurred.'
          ? trans(message('We could not save your review. Please try again.'))
          : apiMessage,
      );
      return;
    } finally {
      saving.current = false;
      setSubmitting(false);
    }

    onSaved(savedReview);
    onClose();
    toast(message('Your review has been saved.'));
  };

  return (
    <Dialog.Root
      open
      onOpenChange={isOpen => !isOpen && !submitting && onClose()}
    >
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content
          className="gap-4 sm:max-w-sm"
          showCloseButton={!submitting}
        >
          <Dialog.Header className="px-5 text-center">
            <Dialog.Title className="justify-center text-base">
              {order.review ? (
                <Trans message="Edit your review" />
              ) : (
                <Trans message="Write a review" />
              )}
            </Dialog.Title>
            {order.product_title ? (
              <Dialog.Description className="break-words">
                {order.product_title}
              </Dialog.Description>
            ) : null}
          </Dialog.Header>
          <form
            className="flex min-h-0 flex-col gap-4"
            onSubmit={submit}
            aria-busy={submitting}
          >
            <Dialog.Body>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col items-center gap-1">
                  <RadioGroup
                    orientation="horizontal"
                    value={String(stars)}
                    onValueChange={next => setStars(Number(next))}
                    aria-label={trans(message('Star rating'))}
                    disabled={submitting}
                    className="w-auto gap-0"
                  >
                    {ratingOptions.map(value => (
                      <RadioGroupItem
                        key={value}
                        value={String(value)}
                        aria-label={trans({
                          message: '[one :value star|other :value stars]',
                          values: {value},
                        })}
                        className="size-11 cursor-pointer items-center justify-center rounded-button border-none bg-transparent after:hidden hover:bg-accent focus-visible:ring-offset-0 data-checked:bg-transparent"
                      >
                        <StarIcon
                          aria-hidden="true"
                          className={cn(
                            'size-6',
                            value <= stars
                              ? 'fill-current text-warning'
                              : 'text-muted-foreground',
                          )}
                        />
                      </RadioGroupItem>
                    ))}
                  </RadioGroup>
                  <p
                    className="min-h-5 text-center text-xs text-muted-foreground"
                    aria-live="polite"
                  >
                    {stars === 0 ? (
                      <Trans message="Select a rating" />
                    ) : stars <= 2 ? (
                      <Trans message="We're sorry to hear that." />
                    ) : stars === 3 ? (
                      <Trans message="Thanks for your feedback." />
                    ) : (
                      <Trans message="Glad you enjoyed it!" />
                    )}
                  </p>
                </div>
                <Field.Root>
                  <Field.Label>
                    <Trans message="Headline (optional)" />
                  </Field.Label>
                  <Input
                    value={title}
                    onChange={event => setTitle(event.target.value)}
                    bindToHookForm={false}
                    maxLength={120}
                    disabled={submitting}
                  />
                </Field.Root>
                <Field.Root>
                  <Field.Label>
                    <Trans message="Your review (optional)" />
                  </Field.Label>
                  <Textarea
                    rows={3}
                    value={review}
                    onChange={event => setReview(event.target.value)}
                    placeholder={trans(message('Tell us what you think…'))}
                    bindToHookForm={false}
                    maxLength={5000}
                    disabled={submitting}
                  />
                </Field.Root>
                {error ? (
                  <Alert variant="destructive" fillStyle="subtleFill">
                    <Alert.Description>{error}</Alert.Description>
                  </Alert>
                ) : null}
              </div>
            </Dialog.Body>
            <Dialog.Footer className="flex-col-reverse gap-2 sm:flex-col-reverse">
              <Button
                variant="ghost"
                disabled={submitting}
                onClick={onClose}
                type="button"
                className="w-full"
              >
                <Trans message="Cancel" />
              </Button>
              <Button
                type="submit"
                disabled={!hasRating || submitting}
                className="w-full"
              >
                {submitting && <Spinner />}
                {order.review ? (
                  <Trans message="Save changes" />
                ) : (
                  <Trans message="Submit review" />
                )}
              </Button>
            </Dialog.Footer>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
