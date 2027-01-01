# Telegram Access: phased implementation

Telegram Access is a fifth first-class item type alongside digital files, e-books, audio and courses. It is not a service listing or a separate marketplace. One platform-managed access bot will manage private group/channel access, separate from the notification bot. Checkout remains on the independent Linket website. No checkout or purchase solicitation inside the bot or a Mini App; review current Telegram platform terms before launch.

## Phase 1 — foundation (this PR)
- Add isolated chat registry, per-product offer and per-order grant tables. No new public CRUD route, type-picker option or scheduled bot action.
- One Telegram chat ID can be registered to one workspace. A future verified admin-rights connection flow populates the registry, never a request-provided verification timestamp.
- Fixed durations 7, 30, 90, 365 days or one-time non-expiring access (explicit zero). Terms and connection identity are snapshotted before payment, not reconstructed later from editable product settings.
- Activate only from canonical positive paid order state with a paid timestamp, independent of Telegram availability. Duplicate deliveries do not extend the order window. Full refunds revoke the exact grant; partial refunds do not. A buyer can have overlapping grants; do not remove membership while another valid grant exists.
- Account ownership follows existing verified buyer purchases, including secure guest claims. No Telegram username-based authorization. No bot token, public invite link, live Telegram call or live money in this PR.
- Migration and models are additive. The existing product type whitelist, publishing, order delivery, payment and refund behavior are unchanged. Do not expose the new item until all phases are integrated.

## Phase 2A — internal native commerce (draft follow-up)
- The explicit Telegram item predicate and order fulfillment marker isolate paid access from file and course delivery. New sales are disabled by default in config; public listings, creator creation/submission and direct/free checkout remain closed. Existing order settlement and refunds do not depend on the new-sale switch.
- Chapa platform checkout captures immutable terms and sets the marker in the same pending-order transaction before contacting the provider. The verified Chapa settlement records the paid order and standard finance records, then schedules database grant delivery after commit. No Telegram network requests are made. Missing snapshots fail delivery without releasing files; refund revocation uses the existing full-refund calculation for exactly that order.
- An explicit type conversion guard protects the purchase snapshot, even while an order is pending. Public product rendering and the bot are still pending; no production enablement.

## Phase 2B — native management and public integration
- Audit all non-course=file assumptions in product validation, quota, review snapshot, private preview, listing, checkout, receipts, order history, reporting and refund/dispute handling.
- Add explicit Telegram access type and paid-only validation, moderation and private buyer-style preview; retain existing prices, commissions and ledger. Create snapshot in the same transaction as pending order, activate in the durable paid-order delivery path. Full refund must revoke entitlement atomically; dispute/chargeback policy must deny access and reconcile.
- Decide renewal semantics before exposing renewals: a new manually paid order must not shorten existing access. Serialize renewal allocation per buyer/chat and handle guest claims, overlapping grants and refund of a renewal. No automatic recurring charge without verified provider capability and explicit consent.
- Ensure live public or unpublished item URLs cannot bypass connection, authorization or review.

## Phase 3A — identity and private chat verification (draft)
- Access identities are independent from notification preference links. A hash-only, expiring bot start token yields a private one-time code. The authenticated Linket browser confirms it with at most five failed attempts; unique user and Telegram numeric IDs prevent cross-account replacement. No implicit disconnect or relink until managed membership cleanup exists.
- A dedicated, default-unconfigured bot reader exposes only getMe/getChat/getChatMember. Require exact private chat ID and no public username(s), actual Telegram owner with an independently linked identity, exact bot admin identity and invite/restrict rights. Check Linket workspace ownership before provider calls and recheck inside a short DB transaction before claiming a globally unique chat ID. No webhook or external bot mutation yet.
- Never include a token-bearing URL in exceptions, logs or responses. Before using real credentials, verify Sentry and host/network tracing redact credentials; the isolated Guzzle reader avoids ordinary Laravel HTTP request events. Add webhook secret/deduplication, pruning of expired challenges, deletion/reconciliation policy and membership fulfillment before opening routes.

## Phase 3B — membership fulfillment
- Dedicated bot credentials and webhook secret, replay/idempotency protection, separate queues and safe retries. Use Telegram's verified numeric chat/user IDs, not mutable usernames. Verify creator chat ownership/admin permissions and bot rights using official Bot API, and require private join-request links; never accept arbitrary chat ownership or shared reusable invites as proof.
- Bind verified account to numeric Telegram user ID through expiring, single-use, purpose-scoped token. Handle re-link/unlink without leaving orphaned access. Join request must match active order grant, exact chat and linked identity. Record membership separately from paid entitlement; only successful verified provider operations mark joined.
- Never remove manually added members not managed by Linket. Reconcile membership after expiry/refund only when no remaining grant. Serialize operations per exact chat/user and recheck desired state before remote side effects; verify and repair after timeouts or races. Failures must not become false successes.
- Store invite tokens/links privately, redact credentials and private chat IDs from logs, no broad member exports, handle bot revoked/blocked permissions honestly and support retry/dead-letter/reconciliation on cPanel.

## Phase 4 — user experience and launch
- Creator: create item, choose group/channel and duration, connect bot, configure offer, preview, submit, manage member status and history.
- Buyer: verified purchase receipt, connect Telegram, request to join, pending/joined/expired states, renew where allowed. Use existing Purchases and responsive storefront, no parallel dashboard.
- Admin: moderation, connection health, delivery failures, support/audit and clear access status without exposing secrets.
- QA with isolated synthetic orders, a dedicated non-production test bot and private test chat, no real funds. Verify duplicate payments, refunds, expiry, reconnect, owner switch, permissions lost, concurrent renewal, unauthorized chat, wrong buyer, signed-out flows and mobile accessibility. Verify supported Telegram terms and real bot permissions before controlled creator pilot. Production deployment only after complete CI, QA isolation, approval and live smoke; a separately approved pilot must not mutate real memberships or transfer money during QA.
