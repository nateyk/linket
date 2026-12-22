# Blog 522 investigation

## Findings

On 22 December 2026 the earlier public sample recorded a 522 for `/blog` and a 200 for `/blog?page=2`. The Cloudflare adaptive aggregate for the link.et host and blog path from 21 December 09:40 UTC to 22 December 09:40 UTC returned one 522 with origin response status 0 and five 200s with origin status 200. The failure group was in the 08:48 UTC minute. [Adaptive counts can be sampled](https://developers.cloudflare.com/analytics/faq/graphql-api-inconsistent-results/). They do not establish a reliable failure rate.

Two subsequent sequential public GETs returned 200 at 09:37 UTC, taking 0.922 and 0.766 seconds respectively. Both were Cloudflare dynamic responses. This confirms intermittent observed failures and recovery during the sample. The origin status of 0 means the aggregate had no origin HTTP response status. It does not identify the underlying cause.

## Application review

- The web route uses `BlogController::index`. The controller filters published, due articles, eager loads the category, orders by publication time and ID, and paginates at 20.
- The response path uses the existing shared client or crawler rendering. The index has no explicit application cache. HTML responses observed at the edge were private and not cached.
- The isolated kernel baseline recorded four queries per blog request. The earlier local samples took 20.5 and 11.6 ms after bootstrap. These measurements do not represent production database or origin latency.
- The repository has deployment health checks and CI tests. They do not establish continuous public blog availability. Sentry release routing is documented in the operations runbook. No Sentry project or origin log access was available for this assessment.
- Cloudflare's read-only aggregate was available. The request for the narrowly scoped edge log minute returned HTTP 403. No raw edge logs were retrieved.

## Follow-up

An authorized operator should correlate the 08:48 UTC failure minute with Cloudflare request logs, origin web/PHP worker logs, database slow-query data and Sentry release-tagged events. Check connection establishment and origin availability alongside application timings. Collect low-rate regional checks over an agreed observation window and record status, elapsed time and request correlation IDs. Use the operator's agreed targets before making a sustained-availability decision.

No application cause was confirmed. No caching, query, CDN, DNS or origin configuration change was made for the 522. If evidence identifies an application cause, reproduce it with synthetic data and submit a separate focused fix with a regression test. Infrastructure changes require separate authorization.
