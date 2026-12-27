# Community feed and deck discussions — held installed client

This extends the existing Community Decks candidate (Pages #787 / mirror #197),
not a second feed, identity service, public database, or publication workflow.
The shared client, selected-revision publication consent, guest/member generation
and verified device-session checks remain authoritative. Commander Discovery
#1060 and Social profile preview #1061 consume the same publication source;
do not duplicate their route, dial, search, artwork, public profile or filters.
No unconsented private deck or owner data was accessed or published.

## Current candidate behavior

- Scope-isolated feed controls stay mounted while bounded server pages append.
  Duplicate rows are ignored; repeated/cyclic cursors fail before changing the
  current list; errors have an explicit Retry action including first page.
  The host can pass the existing `bindProgressiveBrowse` and actual scrollport
  for near-end continuation, respecting Save-Data and keyboard/fallback access.
  A no-progress server page requires a deliberate continuation rather than an
  unbounded automatic request loop.
- From a feed detail back to the feed, use the current account generation,
  re-read up to eight previously fetched pages, and restore the selected deck
  offset/focus when it is still returned. If the publication is no longer
  available, do not restore a cached version; fall back to the bounded prior
  scroll position. The host owns the mounted scrollport.
- Likes/saves update the confirmed control in place. Displayed deck counts are
  re-read from the server rather than invented from a set-state receipt.
  Discussion rows are keyed by the public comment ID; refresh and paging
  preserve matching row DOM, composer text and expanded replies. New posts
  select the newest discussion only if the selected sort cannot show them.
  Replies remain one level per the existing server policy. Guest reads remain
  credentialless; actions require the verified member context.
- Comment, edit, removal and report submissions retain one immutable request
  ID on ambiguous failure and retry, guard concurrent submission, and do not
  create a second key when the original request may have reached the service.
  Drafts are memory-only for the active detail and account generation; nothing
  is persisted, uploaded automatically, or carried across account changes.
- Authorization/not-found rejection clears the mounted content, including
  previously visible discussion data, rather than leaving an unauthorized
  snapshot on screen. Scope change cancels pending requests and clears state.
  Actual server publication, profile and block policy remain mandatory.
- Uses EverCraft's existing `--ec-state-info` blue functional token with
  graphite surfaces, native fields, 44px actions and local reduced-motion
  support. No global palette, Deck Edit, auth, shell or active-route changes.

## Release boundary

Default-off and unmounted. The host must supply the verified account lifecycle
and account-change events, actual broker admission, existing exact-art resolver,
current scope scroll container, shared progressive-browse primitive, copy/share
and sign-in ports. No new provider, endpoint or schema is introduced by this
client checkpoint. A normal guest/member path and server authority for
canonical legal publication, block/profile visibility, transactional moderation,
withdrawal, rate limits and exact revision remain required. Reconcile existing
mirror #197 and #279 authority/projection, and existing #1060 and #1061 consumers
before activation. The owner must explicitly consent to publishing any example
deck; do not use personal decks as unapproved fixtures.

Tests: existing transport contracts, page/mutation state cases, and additive
mobile fixture for feed pagination/retry/back restoration, in-place reaction
and reply draft continuity, ambiguous post/report retry and authorization loss.
The fixture uses synthetic data only. A local Node pass is not evidence of
browser geometry, native 120 Hz, actual protected service acceptance or live
deployment. Run existing hosted Chromium and WebKit checks and the actual
protected signed-in/guest journeys before declaring release ready.

## Direct publication handoff to Commander Discovery (#1060)

The existing view now accepts `initialPublicationId`, `returnToCaller`,
`returnLabel`, the caller's already admitted `admission()` receipt, and its
abort `signal`. The same `mountCommunityDecks` opens only the selected
publication and its discussion; it never starts or returns to a second feed.
The caller owns the detail outlet and its actual scrollport and captures the
previous Commander route's scroll/focus before opening it. No auth or
admission is minted by this view. Existing standalone feed entry is unchanged.

- Call with the existing admitted client, verified `currentContext`, account
  event source, exact publication ID, the actual detail scrollport, and the
  existing art/name/copy/share/sign-in ports. Invalid or missing admission
  returns null without mounting anything.
- On Back, `returnToCaller({publicationId, reason: 'back'})` runs only after
  the detail DOM, pending requests, and drafts have been cleared. Restore the
  existing caller-owned route, selection, scroll offset, and focus, not a new
  feed. On `reason: 'scope-changed'`, revalidate the caller's scope instead of
  restoring stale public data.
- The capability owner's existing admission lifecycle calls `invalidate()`
  after changing the receipt; the same receipt preserves the current
  discussion, a rotated/revoked receipt clears it. Account events perform
  the same fence. Host abort or `dispose()` clears without navigating.
  Revoked/not-found reads clear selected content and leave only the caller's
  Back action. No polling, new identity, new endpoint, or shell change.
- The additive mobile regression uses the actual client and UI with isolated
  synthetic data on both engines at 320/390 CSS pixels. It verifies no
  duplicate feed read, guest/member admission, caller-owned exact scroll and
  focus restoration, delayed-request cancellation, clearing on scope/admission
  change, host abort, and 404 behavior. Existing full feed/publish/discussion
  browser coverage remains unchanged. All four direct-entry and all four
  existing journey runs passed locally, plus all 20 focused Node tests.
  Direct-entry tests also passed with #1060's current admitted/budget-aware
  client blob. Physical device and real production community acceptance
  remain gated by the consolidated #284 service.
