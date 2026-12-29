# Account purchases: route and authorization contract

The account surface is not a creator workspace. It uses the same authenticated header, sidebar primitives and responsive drawer as account settings. The Purchases sidebar contains only Overview, Orders, Courses, Downloads and Audio, with a return to Dashboard; Account Settings, Following, Messages and Tickets remain in their existing account/navigation surfaces and are not duplicated here.

| Destination | Contract |
| --- | --- |
| `/account/purchases` | Overview, normal authenticated account |
| `?section=orders`, `courses`, `downloads`, `audio` | Account-scoped history and entitlements |
| `/account/purchases/courses/{id}/lessons/{id}` | Verified account and active enrollment; existing lesson locks and progress |
| `/account/purchases/downloads/{order}`, `/audio/{order}` | Account-authorized order and entitlement; existing signed delivery |
| `/account/purchases/orders/{uuid}/receipt` | Authenticated owner; paid receipts only |
| `/myportal`, `/myportal/purchases`, old course/download/audio URLs | Redirect to corresponding account destination; query intent preserved |
| `/my-portal`, `/my-order`, `/my-protal` | Legacy aliases still supported |
| `/myportal?recovery=1` | Explicit legacy email-code recovery; legacy signed delivery links preserved |
| Following, messages, tickets | Retain their existing routes, not purchase data |

The new `/api/v1/account/purchases/library` read and account course/download/review/dispute mutations use Sanctum authentication and account ID rather than workspace or guest-cookie ownership. A verified primary email can claim eligible, unassigned historical paid orders when confirmation is enabled or actual verification succeeded. Ambiguous email associations are not reassigned. A claimed order remains associated with the account after primary email changes. The guest recovery API remains distinct, limited to its verified email and eligible orders. Paid/free completion and active entitlements unlock content; pending, failed, cancelled or other unfulfilled orders show history without receipt/download actions.

Checkout success and receipt mail now link to account Purchases. An unauthenticated account route remembers only a validated same-origin purchase destination through ordinary login/registration/verification. Existing signed download signatures, expiration, limits, and recovery mail remain supported.

The repository has a web client and Sanctum mobile API, not an iOS/Android native UI project. Mobile clients can call the same account API using existing authenticated tokens; no native UI release is claimed.

Verification required before release: feature tests for verified/guest/unverified access, cross-account and email-change isolation, pending state, real empty state; frontend route and recovery regressions; isolated browser login/return, legacy redirect, account menu and desktop/mobile overflow. CI browser screenshots are collected as artifacts. Staging and production verification remain separate release gates.
