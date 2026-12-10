import {getArticleLink} from '@app/help-center/articles/article-link';
import {ArticlePath} from '@app/help-center/articles/article-path';
import {helpCenterQueries} from '@app/help-center/help-center-queries';
import {LandingPagePattern} from '@app/help-center/homepage/landing-page-pattern';
import {useLandingPageHeaderBackground} from '@app/help-center/homepage/use-landing-page-header-background';
import {useSearchTermLogger} from '@app/help-center/search/use-search-term-logger';
import {useNavigate} from '@common/ui/navigation/use-navigate';
import {Card} from '@shadcn/card/card';
import {useQuery} from '@tanstack/react-query';
import {ComboBox} from '@ui/forms/combobox/combobox';
import {Item} from '@ui/forms/listbox/item';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {SearchIcon} from '@ui/icons/material/Search';
import {useSettings} from '@ui/settings/use-settings';
import {useState} from 'react';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';

const DEFAULT_HC_PATTERN = 'images/hc-header-pattern.svg';

export function ColorfulHeader() {
  const {hcLanding} = useSettings();
  const config = hcLanding?.header;
  const {trans} = useTrans();
  const customBackground = useLandingPageHeaderBackground();

  const usesDefaultPattern = !customBackground?.backgroundImage ||
    customBackground.backgroundImage === `url(${DEFAULT_HC_PATTERN})`;

  return (
    <section data-slot="help-center-hero" className="relative isolate overflow-hidden border-b border-border bg-background pb-12 text-foreground md:pb-16">
      <LandingPagePattern />
      {usesDefaultPattern ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-foreground/60"
          style={{
            maskImage: `url(${getAssetUrl(DEFAULT_HC_PATTERN)})`,
            maskSize: 'cover',
            maskPosition: 'center top',
            maskRepeat: 'no-repeat',
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={customBackground}
        />
      )}
      <div className="relative z-10 mx-auto max-w-3xl px-5 pt-10 text-center sm:px-6 md:pt-14 lg:max-w-4xl">
        <h1 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">
          {config?.title ? (
            <Trans message={config.title} />
          ) : (
            <Trans message="How can we help you?" />
          )}
        </h1>
        <p className="mt-3 text-base text-muted-foreground md:mt-4 md:text-xl">
          {config?.subtitle ? (
            <Trans message={config.subtitle} />
          ) : (
            <Trans message="Ask Questions. Browse Articles. Find Answers." />
          )}
        </p>
        <div className="mx-auto mt-7 max-w-2xl text-start text-foreground">
          <Card className="gap-0 py-0 ring-border focus-within:ring-2 focus-within:ring-primary">
            <SearchField
              placeholder={
                config?.placeholder
                  ? trans(message(config.placeholder))
                  : undefined
              }
            />
          </Card>
        </div>
      </div>
    </section>
  );
}

interface SearchFieldProps {
  placeholder?: string;
}
function SearchField({placeholder}: SearchFieldProps) {
  const [query, setQuery] = useState('');
  const {trans} = useTrans();
  const searchLogger = useSearchTermLogger();
  const {data, isLoading} = useQuery(
    helpCenterQueries.articles.search({query}, r => {
      searchLogger.log({
        term: r.query,
        results: r.pagination.data,
        categoryId: r.categoryIds?.[0],
      });
    }),
  );
  const navigate = useNavigate();

  return (
    <ComboBox
      inputValue={query}
      onInputValueChange={setQuery}
      isAsync
      isLoading={isLoading}
      items={data?.pagination.data ?? []}
      clearInputOnItemSelection
      hideEndAdornment
      placeholder={
        placeholder ?? trans(message('Enter your question or keyword here'))
      }
      startAdornment={
        <SearchIcon className="ml-2 size-5 text-muted-foreground" />
      }
      className="relative w-full"
      inputClassName="min-h-15 border-0 bg-card shadow-none ring-0"
      inputRing="ring-0"
      inputRadius="rounded-card"
      size="lg"
      selectionMode="none"
    >
      {result => (
        <Item
          padding="py-8 px-12"
          radius="rounded"
          key={result.id}
          value={result.id}
          onSelected={() => {
            searchLogger.updateLastSearch({clickedArticle: true});
            navigate(getArticleLink(result));
          }}
          description={<ArticlePath path={result.path} />}
          textLabel={result.title}
        >
          {result.title}
        </Item>
      )}
    </ComboBox>
  );
}
