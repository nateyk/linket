import {Accordion} from '@shadcn/accordion/accordion';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';

export type LandingPageFaqConfig = {
  name: 'faq';
  title?: string;
  badge?: string;
  description?: string;
  variant?: 'separated' | 'bordered' | 'default';
  mutedBg?: boolean;
  questions?: {
    question: string;
    answer: string;
  }[];
};

type LandingPageFaqProps = {
  config: LandingPageFaqConfig;
  showcase?: boolean;
};
// The showcase's split layout is adapted from Ruixen UI's Staggered FAQ Section (MIT).
// https://ruixen.com/docs/sections/staggered-faq-section
export function LandingPageFaq({config, showcase}: LandingPageFaqProps) {
  return (
    <div
      className={cn(
        'py-16 sm:py-20 lg:py-24',
        showcase && 'creator-showcase-faq',
        config.mutedBg && 'bg-muted/40 dark:bg-card',
      )}
    >
      <div className="mx-auto max-w-5xl px-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          {config.badge ? (
            <p className="text-sm font-semibold text-primary">
              <Trans message={config.badge} />
            </p>
          ) : null}
          {config.title ? (
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
              <Trans message={config.title} />
            </h2>
          ) : null}
          {config.description ? (
            <p className="mt-4 text-base/7 text-muted-foreground sm:text-lg">
              <Trans message={config.description} />
            </p>
          ) : null}
        </div>
        {config.questions?.length ? (
          <Accordion variant={showcase ? 'default' : config.variant} className="mx-auto mt-10 max-w-3xl sm:mt-12">
            {config.questions.map((item, index) => (
              <Accordion.Item key={item.question} value={`${index}`}>
                <Accordion.Trigger className="min-h-14 gap-3 px-4 py-4 text-start text-base/6 font-medium sm:px-5">
                  <Trans message={item.question} />
                </Accordion.Trigger>
                <Accordion.Content className="px-4 pb-5 text-base/7 text-muted-foreground sm:px-5">
                  <Trans message={item.answer} />
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion>
        ) : null}
      </div>
    </div>
  );
}
