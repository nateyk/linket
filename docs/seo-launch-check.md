# Linket SEO launch check

## Platform hostname

When the configured platform origin is `https://link.et`, the application
permanently redirects GET and HEAD requests for the exact host `www.link.et`
to the same path and query on `https://link.et`. Other hosts, staging and
non-read requests are unchanged. This rule applies only when the request
reaches Linket. Verify TLS and the edge redirect separately before any
infrastructure change. No DNS change is part of this release.

## Staging search protection and preflight

The configured platform origin `linket.agrigebeya.com` is excluded from search by
the application. Its robots response disallows crawling, HTML and response
headers carry noindex, and sitemap endpoints return 404. The policy uses the
configured platform origin, including for custom domains served by that staging
application. Production and other platform origins retain their existing policy.
The production host is explicitly excluded even if it reaches the staging app.

Run **Staging read-only preflight** on `main` before a QA deployment. It uses the
existing QA SSH environment (named `production` in GitHub), checks the active
release over pinned SSH and reports only a revision and pass/fail values. It does
not deploy, send messages, process payments or write application data. The
workflow rejects the production URL and SSH host used by the production deploy.

The environment variable `QA_PREFLIGHT_REFERENCES` must be provisioned by an
authorized operator after independently verifying the production resource
identities and notification sinks. It is JSON with `database`, `storage`, `cache`
and `queue` arrays of SHA-256 identity hashes and a boolean
`notification_channels_confirmed`. Hash inputs are defined in
`scripts/release/staging-preflight.php`. Include every production upload backend
and the shared application storage directory. Unknown or missing references fail
closed. Reference hashes are not credentials. Keep the references current when
resources change. Do not enable the notification confirmation without verifying
all enabled notification channels. Redis and file cache identities must reflect
the actual infrastructure, including any host aliases.

The preflight supports MySQL, local and S3-compatible upload storage, array/file/
Redis caches, and synchronous/database/Redis queues. Unsupported configurations
require operator review. A passing preflight is required before using the QA
deployment target. Roll back code through the existing release symlink procedure
in the deployment script. Database rollback is a separate operator decision.

## Public navigation

The shared public header and landing HTML link to `/features/about-linket`.
Footer rendering omits generic social network homepages and retains configured
profile links. Check desktop and mobile navigation and compare the initial
landing HTML with the rendered page. Review configured profile ownership before
adding a new social destination.
## Contact semantics

The initial contact shell includes a main landmark and heading. The interactive
page retains the same form, labels, validation and captcha flow. Verify the
heading in anonymous HTML and the labeled form at desktop and mobile widths.
Use a mocked submission or local test handler for verification.

## Blog head and pagination

Blog index, category and article pages use the same server-rendered metadata
for crawler responses, the application shell and client navigation. Listing
pages use a self-canonical with `page` only after the first page. Internal
search results and empty listings are noindex. Pages beyond the last result
return 404. Published articles retain their canonical and BlogPosting schema
when navigating between pages. Sitemap eligibility continues to exclude draft
and future articles and categories without published articles.

Run the focused feature and browser checks against an isolated test database
with synthetic published, draft and future articles. The browser test uses
mocked blog responses to check navigation at mobile and desktop widths.
Verify real HTML and rendered heads again on QA once the staging preflight
passes. Production deployment remains a separate decision.

## Blog index sitemap eligibility

The generated static sitemap includes the blog index only when at least one
published article has reached its publication time. Empty and search listings
remain noindex. The scheduled sitemap generation runs daily, so publication or
unpublication can take until the next successful generation to appear in the
static sitemap. Verify the generated index and static shard after an authorized
refresh. Do not publish unreviewed content to make the index eligible.

## Help Center discovery

The public Help Center landing shell includes a heading and ordinary links to
guest-visible categories and articles. The directory uses the existing guest
visibility policy and bounded eager loading. Preview and guest-disabled pages
do not include the directory. The client replaces the initial content with the
interactive Help Center when it loads.

Verify `/hc` and `/help` with browser and crawler agents. Check the links in
initial HTML, follow public links, and confirm drafts and restricted placements
are absent. The focused feature test also checks the query count. Repeat the
checks on staging only after the read-only preflight passes.

Use the current test host to check a deployed test build before the production cutover.

```sh
python3 scripts/release/seo-smoke.py https://linket.agrigebeya.com
```

Point the same command at the primary domain after it serves Linket and its sitemap refresh completes.

```sh
python3 scripts/release/seo-smoke.py https://link.et
```

Use repeated `--page` arguments for actual public storefront, product, course or service paths. After the Amharic guides ship, add `--localized-guides` to check both language versions, reciprocal alternates and sitemap entries. Add `--noindex-page /my-portal` to verify that the anonymous portal shell sends a noindex directive.

Run the checker fixtures without network access.

```sh
python3 -m unittest discover -s scripts/release -p test_seo_smoke.py
```

The command checks anonymous HTML with browser, search and social user agents. It checks status, title, canonical, metadata parity, noindex, JSON-LD syntax the sitemap index, its static URL list, and the sitemap reference in robots.txt. Use public examples whose pages should be indexable. Run Search Console Rich Results and share-card checks separately. This command checks image URL format in the HTML. Fetch the actual image anonymously to verify its status, content type and dimensions.

Save the output with the origin, date and release SHA in the SEO tracker. An older test build can legitimately lack routes or assets added in a later release. Treat each missing item as a version or rollout check before opening a new code issue. Submit only the intended production sitemap to webmaster tools. A hosting placeholder or a failed check is a failed baseline. A pass is evidence of an HTTP check at the time of the run.

## Local public-page performance comparison

The comparison used production Vite builds and local PHP servers, Chrome 149, 10 cold contexts per route and viewport, reduced motion and a 1× device scale. External requests were blocked. Measurements were collected after page load and an additional 800 ms. These are lab measurements, with no network throttling or field-data claim. Interaction latency measures a trusted header-button click through two animation frames and is not INP.

Baseline was `222a73f972b0323b700e189b28cc92771c407363`. Each pair below is median/p75, with baseline followed by the candidate. Transfer and request counts were constant across the 10 samples for each case.

| Page | LCP ms | TTFB ms | CLS | JS bytes | Total bytes | Requests | Click ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home desktop | 990/1068 → 888/972 | 224/257 → 249/289 | 0 → 0 | 1743252 → 1290281 | 2212669 → 1751647 | 124 → 102 | 35.6/37.0 → 35.7/36.8 |
| Courses mobile | 422/504 → 392/540 | 225/259 → 234/328 | 0 → 0 | 1102501 → 911488 | 1554944 → 1355384 | 77 → 41 | 37.8/41.5 → 40.0/43.2 |
| Help mobile | 942/1056 → 748/816 | 181/212 → 220/237 | 0 → 0 | 1654411 → 1162149 | 2098323 → 1597990 | 118 → 81 | 37.2/37.5 → 37.2/37.6 |
| Help desktop | 934/972 → 742/792 | 172/250 → 189/233 | 0 → 0 | 1654411 → 1162149 | 2098323 → 1597990 | 118 → 81 | 36.6/37.1 → 36.6/36.7 |

The course p75 LCP and TTFB were higher in this run. All observed LCP elements were headings or text. The public routes now avoid the full application entry graph, Help Center headings render while the directory request is pending, and guide navigation loads after the initial paint. Use `node scripts/measure-public-performance.cjs <label> <loopback-base-url> 10` for repeat comparisons. Set `CHROME_PATH` to use an installed Chrome and `PERF_OUTPUT_DIR` to select the output directory.
