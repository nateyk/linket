# Linket landing page UI resources

The creator homepage uses Linket's existing theme tokens and Base UI wrappers. The
following resources informed the reusable sections.

| Resource | Use in Linket |
| --- | --- |
| [Ruixen Structured Hero](https://ruixen.com/docs/components/structured-hero-section) | Adapted the announcement, heading, actions and showcase composition in `CreatorMarketingHero`. Linket's own storefront preview supplies the visual. |
| [Ruixen Staggered FAQ](https://ruixen.com/docs/sections/staggered-faq-section) | Adapted the split heading and accordion layout in `LandingPageFaq`, using Linket's existing accordion and editable answers. |
| [Base UI Tabs](https://base-ui.com/react/components/tabs) | The journey uses Linket's existing Base UI tabs wrapper for keyboard interaction and panels. |
| [shadcn/ui](https://ui.shadcn.com/) | Component conventions used by the existing Linket wrappers. |
| [coss ui](https://coss.com/ui/docs/components/button) | MIT-licensed Base UI and Tailwind components reviewed as an alternative for buttons and controls. Linket's existing button wrappers remain in use. |
| [StyleUI](https://github.com/heyfabrika/styleui) | MIT-licensed Base UI landing templates reviewed for future section layouts. The templates target Next.js, so they are not installed into Linket's Vite app. |

The Ruixen free catalog is MIT licensed. Its notice is included in
`third-party-notices/ruixen-ui.txt`. Ruixen Pro assets are not included.

The downloaded Ruixen examples contain sample copy and optional effects. The
adaptations use Linket's configured content and do not include sample prices,
trust logos, sound effects or extra animation dependencies.
