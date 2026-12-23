# Phase 02D editorial and analytics approvals

## Editorial

- [ ] Content owner confirms which original guides are useful and approves titles, descriptions, body, feature links and publication dates.
- [ ] Product owner verifies all pricing, payment, access and payout statements against current behavior.
- [ ] Native Amharic reviewer approves complete About Linket and storefront setup translations, including metadata and link text. Confirm audience demand before adding routes.
- [ ] After approval, add the matching language entries and test reciprocal alternates, self-canonicals, language attributes, sitemap eligibility and platform-host isolation. Preserve the existing course and download pairs.
- [ ] Publish only through the approved editorial workflow. Verify useful links and regenerate the sitemap on the established schedule. Keep empty and search listings noindex.

## Measurement

- [ ] Authorized analytics owner identifies the platform property and a separate test property. Confirm ownership and access through the approved account process.
- [ ] Privacy owner reviews consent, data minimization and retention. Check whether the framework loader and per-creator pixels can duplicate events. Keep creator properties isolated.
- [ ] In the test property, inspect loader requests and consent states. Confirm registration, publication and first-sale events against authoritative synthetic records, with one event per action and no personal data.
- [ ] Record attribution rules, deduplication identifiers and retry behavior. Propose narrowly scoped instrumentation only for a demonstrated gap, with consent and duplicate-delivery tests.
- [ ] Agree reporting cadence and baseline definitions for organic clicks, impressions, index coverage, referrals and conversions. Production property access and rollout require separate authorization.

No editorial content was published and no analytics account, consent configuration or live event was changed in this phase.

## First publication measurement

An explicit signed-in analytics choice binds a browser grant to the platform measurement ID. A submission from that browser can authorize a later first public listing, including administrator approval. Other browsers cannot reuse the grant. No event is created for a submission without a valid grant, and withdrawal cancels pending delivery and removes the grant. Existing approvals are conservatively treated as previously listed during migration.

The scheduled `analytics:drain-creator-conversions` command uses the existing platform measurement ID and requires `GOOGLE_ANALYTICS_MEASUREMENT_PROTOCOL_SECRET`. Without the secret, events remain pending until the 72-hour delivery window expires. The owner must configure the secret separately before delivery can operate. No live configuration was changed here. A claimed request with an uncertain outcome is marked unknown and is not resent, since resending could duplicate an event. Explicit failures are recorded for review. The payload contains a pseudonymous client ID and the event name, without an account ID or product details.
