import {LinkIcon, MailIcon, PanelsTopLeftIcon} from 'lucide-react';
import {Trans} from '@ui/i18n/trans';
import {useId} from 'react';

// A clearly labelled example of the public storefront, rendered at every screen size.
export function CreatorStorefrontPreview({variant = 'hero'}: {variant?: 'hero' | 'grid'}) {
  return (
    <figure className="overflow-hidden rounded-card border border-border bg-card text-card-foreground shadow-xl">
      <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3 sm:px-5">
        <div aria-hidden="true" className="hidden items-center gap-1.5 sm:flex">
          <span className="size-2.5 rounded-full bg-muted-foreground/35" />
          <span className="size-2.5 rounded-full bg-muted-foreground/25" />
          <span className="size-2.5 rounded-full bg-muted-foreground/15" />
        </div>
        <div className="mx-auto flex min-w-0 items-center gap-2 rounded-full border border-border bg-background px-4 py-1 text-xs text-muted-foreground sm:min-w-64">
          <LinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span>link.et / mela-studio</span>
        </div>
        <span aria-hidden="true" className="hidden sm:block"><PanelsTopLeftIcon className="size-4 text-muted-foreground" /></span>
      </div>
      <div className="grid gap-5 p-4 sm:gap-6 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8 lg:p-8">
        <div className="min-w-0">
          <div aria-hidden="true" className="relative h-20 overflow-hidden rounded-card-sm bg-primary text-primary-foreground sm:h-24">
            <svg viewBox="0 0 320 100" preserveAspectRatio="xMidYMid slice" className="size-full fill-current">
              <path opacity=".18" d="M-20 80C55 0 98 118 182 35S293-5 352 19v100H-20Z" />
              <path opacity=".22" d="M-20 96C69 26 115 125 200 49S299 15 350 40v70H-20Z" />
              <path opacity=".3" d="M-20 109C78 58 132 131 215 69S309 43 350 59v52H-20Z" />
            </svg>
          </div>
          <div className="relative px-1">
            <div aria-hidden="true" className="-mt-6 flex size-14 items-center justify-center rounded-card-sm border-4 border-card bg-secondary text-xl font-extrabold text-secondary-foreground sm:size-16">M</div>
            <p className="mt-3 text-lg font-bold tracking-tight">Mela Studio</p>
            <p className="mt-0.5 text-xs font-medium text-primary"><Trans message="Creative studio" /></p>
            <p className="mt-3 text-sm/6 text-muted-foreground"><Trans message="Design resources and practical lessons for growing brands." /></p>
            <div className="mt-4 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              <span className="rounded-full bg-muted px-2.5 py-1"><Trans message="Design" /></span>
              <span className="rounded-full bg-muted px-2.5 py-1"><Trans message="Courses" /></span>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-card-sm border border-border px-3 py-2 text-xs font-medium text-foreground">
              <MailIcon aria-hidden="true" className="size-3.5" /> <Trans message="Contact studio" />
            </div>
          </div>
        </div>
        <div className="min-w-0">
          <div className="flex gap-5 border-b border-border text-xs font-medium text-muted-foreground">
            <span className="border-b-2 border-primary pb-2.5 text-foreground"><Trans message="Products" /></span>
            <span className="pb-2.5"><Trans message="Services" /></span>
            <span className="pb-2.5"><Trans message="About" /></span>
          </div>
          <div className={variant === 'hero' ? 'mt-4 grid grid-cols-2 gap-3 sm:gap-4' : 'mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4'}>
            <PreviewProduct kind="brand" featured={variant === 'hero'} />
            <PreviewProduct kind="course" />
            <PreviewProduct kind="template" />
            {variant === 'grid' ? <PreviewProduct kind="service" /> : null}
            {variant === 'grid' ? <PreviewProduct kind="workbook" /> : null}
            {variant === 'grid' ? <PreviewProduct kind="portfolio" /> : null}
          </div>
        </div>
      </div>
      <figcaption className="border-t border-border bg-muted/40 px-4 py-2 text-center text-xs text-muted-foreground">
        <Trans message="Illustrative Linket storefront" />
      </figcaption>
    </figure>
  );
}

type PreviewProductProps = {
  kind: 'brand' | 'course' | 'template' | 'service' | 'workbook' | 'portfolio';
  featured?: boolean;
};

function PreviewProduct({kind, featured}: PreviewProductProps) {
  return (
    <div className={`min-w-0 overflow-hidden rounded-card-sm border border-border bg-background${featured ? ' col-span-2' : ''}`}>
      <div aria-hidden="true" className={`overflow-hidden ${featured ? 'aspect-[16/7]' : 'aspect-[16/10]'} ${kind === 'brand' ? 'bg-primary text-primary-foreground' : kind === 'course' ? 'bg-accent text-accent-foreground' : 'bg-secondary text-secondary-foreground'}`}>
        {featured ? <FeaturedBrandArtwork /> : kind === 'brand' ? (
          <svg viewBox="0 0 320 200" className="size-full fill-current" preserveAspectRatio="xMidYMid slice">
            <path d="M155-20 315 0 254 220 94 200Z" fill="color-mix(in srgb, var(--be-primary) 45%, #f6bb75)" />
            <path d="M195-20 288 0 242 220 149 200Z" fill="color-mix(in srgb, var(--be-primary) 55%, #7de0c7)" />
            <path opacity=".14" d="M170 0h150v200H96Z" />
            <circle cx="264" cy="45" r="49" opacity=".25" />
            <path opacity=".2" d="m187 200 94-200h39v200Z" />
            <text x="22" y="79" fontSize="32" fontWeight="800" letterSpacing="-2">BRAND</text>
            <text x="22" y="111" fontSize="32" fontWeight="800" letterSpacing="-2">DESIGN</text>
            <text x="24" y="138" fontSize="12" fontWeight="600" letterSpacing="2">HANDBOOK</text>
          </svg>
        ) : kind === 'course' ? (
          <svg viewBox="0 0 320 200" className="size-full fill-current" preserveAspectRatio="xMidYMid slice">
            <path d="M208-12c-71 47-85 103-34 155 20 20 42 40 52 68h94V0Z" opacity=".12" />
            <circle cx="259" cy="73" r="58" opacity=".18" />
            <path d="m190 200 130-90v90Z" opacity=".22" />
            <text x="22" y="79" fontSize="29" fontWeight="800" letterSpacing="-1.5">VISUAL</text>
            <text x="22" y="110" fontSize="29" fontWeight="800" letterSpacing="-1.5">IDENTITY</text>
            <text x="24" y="137" fontSize="12" fontWeight="600" letterSpacing="2">COURSE</text>
          </svg>
        ) : (
          <svg viewBox="0 0 320 200" className="size-full fill-current" preserveAspectRatio="xMidYMid slice">
            <circle cx="245" cy="95" r="76" opacity=".2" />
            <path d="m190 0 130 105v95H93Z" opacity=".12" />
            <text x="22" y="91" fontSize="28" fontWeight="800" letterSpacing="-1">{kind === 'template' ? 'SOCIAL' : kind === 'workbook' ? 'CREATIVE' : kind === 'portfolio' ? 'DESIGN' : 'STUDIO'}</text>
            <text x="22" y="121" fontSize="17" fontWeight="650" letterSpacing="1">{kind === 'template' ? 'TEMPLATE KIT' : kind === 'workbook' ? 'WORKBOOK' : kind === 'portfolio' ? 'PORTFOLIO' : 'SERVICES'}</text>
          </svg>
        )}
      </div>
      <div className="flex flex-col gap-1 p-3 sm:p-4">
        <p className="text-sm font-semibold leading-snug">{kind === 'brand' ? <Trans message="Brand Design Handbook" /> : kind === 'course' ? <Trans message="Visual Identity Course" /> : kind === 'template' ? <Trans message="Social Template Kit" /> : kind === 'workbook' ? <Trans message="Creative Workbook" /> : kind === 'portfolio' ? <Trans message="Design Portfolio" /> : <Trans message="Studio Services" />}</p>
        <p className="text-xs text-muted-foreground">{kind === 'brand' || kind === 'workbook' ? <Trans message="Ebook" /> : kind === 'course' ? <Trans message="Course" /> : kind === 'template' ? <Trans message="Digital download" /> : kind === 'portfolio' ? <Trans message="Portfolio" /> : <Trans message="Service" />}</p>
      </div>
    </div>
  );
}

function FeaturedBrandArtwork() {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 640 280" className="size-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${id}-back`} x2="1" y2="1">
          <stop stopColor="#252a30" /><stop offset="1" stopColor="#101114" />
        </linearGradient>
        <filter id={`${id}-shadow`} x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="8" dy="12" stdDeviation="10" floodOpacity=".45" />
        </filter>
        <pattern id={`${id}-lines`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0v8" stroke="#fff" strokeOpacity=".22" strokeWidth="2" />
        </pattern>
      </defs>
      <rect width="640" height="280" fill={`url(#${id}-back)`} />
      <g filter={`url(#${id}-shadow)`}>
        <g transform="translate(112 39) rotate(-17 60 95)">
          <path d="M112 0l16 12v188l-16-10Z" fill="#a74829" />
          <path d="M0 0l16-10h112l-16 10Z" fill="#ffae78" />
          <rect width="112" height="190" rx="2" fill="#f67846" />
          <circle cx="56" cy="84" r="38" fill="#ffc88d" />
          <path d="M18 84q38-58 76 0-38 58-76 0Z" fill="#e95735" />
          <text x="12" y="154" fill="#582b23" fontSize="17" fontWeight="900">FORM 01</text>
          <text x="12" y="172" fill="#582b23" fontSize="8" letterSpacing="2">MELA STUDIO</text>
        </g>
        <g transform="translate(250 24) rotate(9 60 100)">
          <path d="M120 0l17 10v204l-17-12Z" fill="#2044aa" />
          <path d="M0 0l17-10h120l-17 10Z" fill="#91b4ff" />
          <rect width="120" height="202" rx="2" fill="#3168ef" />
          <rect width="120" height="202" fill={`url(#${id}-lines)`} />
          <path d="M18 124 60 41l42 83Z" fill="#a8c8ff" />
          <path d="M38 124 60 79l23 45Z" fill="#3168ef" />
          <text x="12" y="155" fill="#fff" fontSize="17" fontWeight="900">COLOR 02</text>
          <text x="12" y="176" fill="#dce9ff" fontSize="8" letterSpacing="2">MELA STUDIO</text>
        </g>
        <g transform="translate(407 53) rotate(20 58 90)">
          <path d="M110 0l15 11v173l-15-10Z" fill="#568d73" />
          <path d="M0 0l15-10h110l-15 10Z" fill="#d1f8c8" />
          <rect width="110" height="174" rx="2" fill="#9de4ad" />
          <path d="M15 102q20-60 40 0t40 0" fill="none" stroke="#367f66" strokeWidth="12" />
          <text x="12" y="137" fill="#214c3e" fontSize="16" fontWeight="900">SPACE 03</text>
          <text x="12" y="154" fill="#214c3e" fontSize="8" letterSpacing="2">MELA STUDIO</text>
        </g>
      </g>
    </svg>
  );
}
