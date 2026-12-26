import {ArrowUpRightIcon, LinkIcon, PanelsTopLeftIcon} from 'lucide-react';
import {Trans} from '@ui/i18n/trans';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';

const storefrontUrl = 'https://linket.agrigebeya.com/noavcth7';

// Photographs from the published Mela Studio storefront, sourced from Pexels.
// Cover 27454529, portrait 6479512, handbook 3747279, social 18786374, course 8837718.
const products = [
  {id: 36, title: 'Brand Design Handbook', image: 'linket-showcase-handbook.jpg', type: 'ebook'},
  {id: 37, title: 'Social Template Kit', image: 'linket-showcase-social.jpg', type: 'download'},
  {id: 38, title: 'Visual Identity Course', image: 'linket-showcase-course.jpg', type: 'course'},
] as const;

// The storefront is a visual example. Its links open the corresponding live pages.
export function CreatorStorefrontPreview({variant = 'hero'}: {variant?: 'hero' | 'grid'}) {
  return (
    <figure className="overflow-hidden rounded-card border border-border bg-card text-card-foreground shadow-xl">
      <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3 sm:px-5">
        <div aria-hidden="true" className="hidden items-center gap-1.5 sm:flex">
          <span className="size-2.5 rounded-full bg-muted-foreground/35" />
          <span className="size-2.5 rounded-full bg-muted-foreground/25" />
          <span className="size-2.5 rounded-full bg-muted-foreground/15" />
        </div>
        <a href={storefrontUrl} className="mx-auto flex min-w-0 items-center gap-2 rounded-full border border-border bg-background px-4 py-1 text-xs text-muted-foreground sm:min-w-64">
          <LinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span>linket.agrigebeya.com / noavcth7</span>
        </a>
        <PanelsTopLeftIcon aria-hidden="true" className="hidden size-4 text-muted-foreground sm:block" />
      </div>
      <div className="grid gap-5 p-4 sm:gap-6 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8 lg:p-8">
        <div className="min-w-0">
          <img
            src={getAssetUrl('linket-showcase-cover.jpg')}
            alt=""
            width={1400}
            height={470}
            className="h-20 w-full rounded-card-sm object-cover sm:h-24"
          />
          <div className="relative px-1">
            <img
              src={getAssetUrl('linket-showcase-portrait.jpg')}
              alt=""
              width={600}
              height={600}
              className="-mt-6 size-16 rounded-card-sm border-4 border-card object-cover"
            />
            <p className="mt-3 text-lg font-bold tracking-tight">Mela Studio</p>
            <p className="mt-0.5 text-xs font-medium text-primary"><Trans message="UI/UX designer" /></p>
            <p className="mt-3 text-sm/6 text-muted-foreground"><Trans message="Design resources and practical lessons for growing brands." /></p>
            <div className="mt-4 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              <span className="rounded-full bg-muted px-2.5 py-1"><Trans message="Branding" /></span>
              <span className="rounded-full bg-muted px-2.5 py-1">Figma</span>
              <span className="rounded-full bg-muted px-2.5 py-1"><Trans message="Design systems" /></span>
            </div>
            <a href={storefrontUrl} className="mt-4 flex items-center justify-center gap-2 rounded-card-sm border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted">
              <Trans message="View storefront" /> <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
            </a>
          </div>
        </div>
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-border text-xs font-medium">
            <span className="border-b-2 border-primary pb-2.5 text-foreground"><Trans message="Products" /></span>

          </div>
          <div className={variant === 'hero' ? 'mt-4 grid grid-cols-2 gap-3 sm:gap-4' : 'mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4'}>
            {products.map((product, index) => (
              <a
                key={product.id}
                href={`${storefrontUrl}/products/${product.id}`}
                className={`min-w-0 overflow-hidden rounded-card-sm border border-border bg-background transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary${variant === 'hero' && index === 0 ? ' col-span-2' : ''}`}
              >
                <img
                  src={getAssetUrl(product.image)}
                  alt=""
                  width={1200}
                  height={675}
                  className={`w-full object-cover ${variant === 'hero' && index === 0 ? 'aspect-[16/7]' : 'aspect-video'}`}
                />
                <div className="flex flex-col gap-1 p-3 sm:p-4">
                  <span className="text-sm font-semibold leading-snug">{product.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {product.type === 'ebook' ? <Trans message="Ebook" /> : product.type === 'course' ? <Trans message="Course" /> : <Trans message="Digital download" />}
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="border-t border-border bg-muted/40 px-4 py-2 text-center text-xs text-muted-foreground">
        <Trans message="Mela Studio on Linket" />
      </figcaption>
    </figure>
  );
}
