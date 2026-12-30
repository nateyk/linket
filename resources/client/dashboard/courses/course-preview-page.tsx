import {apiClient} from '@common/http/query-client';
import {Button, buttonVariants} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {ArrowLeftIcon, EyeIcon} from 'lucide-react';
import {useEffect, useState} from 'react';
import {Link, useParams} from 'react-router';
import {StorefrontProductPreview, type ProductPreviewDraft} from '../preview/storefront-preview';

type CoursePreview = {
  product: {
    id: number;
    title: string;
    description?: string | null;
    learning_outcomes?: string[] | null;
    price_cents: number;
    currency: string;
    cover?: {url: string} | null;
  };
  chapters: Array<{
    id: number;
    title: string;
    lessons: Array<{id: number; title: string; duration_seconds?: number | null}>;
  }>;
};

type PreviewState = {
  draft: ProductPreviewDraft;
  store?: {id: number; name: string};
};

export function Component() {
  const {productId} = useParams();
  // The API already enforces owner + active workspace before returning
  // creator data. Never use the public route (that would record a view).
  const [preview, setPreview] = useState<PreviewState>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setPreview(undefined);
    setFailed(false);
    void (async () => {
      try {
        const productResult = await apiClient.get('/api/v1/items/' + productId, {signal: controller.signal});
        const item = productResult.data.data;
        const courseId = item?.course?.id;
        if (!courseId || String(item.id) !== productId) throw new Error('Course not found');
        const result = await apiClient.get(`/api/v1/courses/${courseId}/preview?surface=storefront`, {signal: controller.signal});
        const course = result.data.data as CoursePreview;
        if (controller.signal.aborted) return;
        if (String(course.product.id) !== productId) throw new Error('Course not found');
        setPreview({
          draft: {
            type: 'course',
            title: course.product.title,
            description: course.product.description ?? '',
            coverUrl: course.product.cover?.url,
            outcomes: course.product.learning_outcomes ?? [],
            priceCents: course.product.price_cents,
            currency: course.product.currency,
            // API returns only the published lesson outline.
            curriculum: course.chapters.map(chapter => ({
              id: chapter.id,
              title: chapter.title,
              lessons: chapter.lessons.map(lesson => ({id: lesson.id, title: lesson.title, duration_seconds: lesson.duration_seconds})),
            })),
          },
          store: item.biolinks?.[0],
        });
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => controller.abort();
  }, [productId, retry]);

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold"><EyeIcon className="size-4" aria-hidden="true" /><Trans message="Customer preview" /></p>
          <p className="mt-1 text-xs text-muted-foreground"><Trans message="Preview only. Buying and downloading are unavailable here." /></p>
        </div>
        <Link className={buttonVariants({variant: 'outline', className: 'min-h-11 shrink-0'})} to={`/dashboard/items/${productId}/course`}>
          <ArrowLeftIcon aria-hidden="true" /> <Trans message="Back to builder" />
        </Link>
      </header>
      {failed ? (
        <div className="mx-auto flex max-w-lg flex-col items-center gap-3 px-4 py-12 text-center">
          <p role="alert"><Trans message="Unable to load your course preview." /></p>
          <Button variant="outline" onClick={() => setRetry(value => value + 1)}><Trans message="Retry" /></Button>
        </div>
      ) : preview ? (
        <StorefrontProductPreview draft={preview.draft} store={preview.store} />
      ) : (
        <div role="status" className="flex items-center justify-center gap-2 p-10"><Spinner /><Trans message="Loading preview..." /></div>
      )}
    </div>
  );
}
