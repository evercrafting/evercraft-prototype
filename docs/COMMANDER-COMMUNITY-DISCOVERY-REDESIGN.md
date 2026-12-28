# Commander Discovery community redesign — working checkpoint

Target: ordinary installed Pages route `#/cards/commanders`. Current starting main:
`ded6e772829fd30f78c4cd459980df37be6c2769` (#1051). Preserve exact art, shortlist
printing references, official catalog, pairing rules and account-owned deck
creation; no changes to Deck Edit or other routes.

## Candidate scope

- One persistent radial identity control above the result area, with canonical WUBRG ordering, mutually exclusive colorless, contains/exact selection and reset. No second active Commander color chooser in the filter sheet. The same device preference and catalog query/filter guard remain authoritative.
- General cinematic catalog fallback, diverse card-text evidence instead of auto-selected mono-white Tokens, confirmed first releases, dynamic category explorer, existing shortlist and detail-to-private-builder actions. Name/ability search sends literal provider terms and checks actual card names/text including both faces.
- Public-community query projection (`commander-intelligence/community-discovery.mjs`) accepts the **existing** #787 client's verified public feed/detail only, with explicit current admission generation. Contains is the existing broker's server filter; exact is additionally verified locally, including the empty identity. Pair configurations canonicalize by Oracle IDs; comparisons require two different 100-card public projections of the same configuration. No rank/sample is derived from loaded pages. An unavailable/revoked source is null, not a fabricated empty population. This adapter is **unmounted** and does not establish consent or authorization.
- No private deck or saved library data was uploaded, published, or included in community data; only synthetic offline tests were used. The owner's actual completed saved deck fixtures still require an authorized private account QA route.

## Release hold — one coordinated release only

**Do not mark ready or deploy this candidate yet.** There is no admitted public
community service on current main. Existing Pages #787 and mirror #197/#279 own
publication consent, transactional projection, canonical account broker and
aggregate authority. Their isolated fixtures passed; their current PR records
explicitly require verified broker mounting, privacy/moderation, legal
classification and ordinary guest/member acceptance. No parallel service,
schema, publication process, or telemetry is introduced here. The draft UI
currently displays an honest unavailable message in the Community section; that
is a checkpoint, **not** the requested completed community experience.

Integrate the existing #787 client/UI after its actual service admission:
- Parent dial/search and shared strategy/bracket preferences must feed that
  client, not a second set of filters. Resolve literal ability searches to
  public catalog Oracle IDs; use public publication IDs for detail and same
  configuration comparison. Respect server continuation even if local exact
  filtering empties a page. Use the server-authoritative current publication
  revision and actual exact-print pricing/analysis; budget and bracket are
  unknown without sufficient evidence.
- Only explicitly published complete, legally verified lists are discoverable;
  test selected-revision publication/withdrawal and ordinary public read with the
  established account QA route. No raw private list fixtures in this public repo.
  Actual complete owner decks may be validated privately without changing
  visibility. Keep analytics consent independent; no popularity until admitted.
- Existing protected browser assertions for the former default Tokens landing
  and native exact identity dropdown intentionally describe the replaced visual
  and must be reconciled with the owner's scoped redesign through existing
  native review, retaining their eligibility, filtering, shortlist, and motion
  coverage. Do not weaken or silently bypass them. New independent dial case
  is additive. Local Chromium could not launch (missing executable), and no
  WebKit executable is installed. Real mobile screenshots, 60/120Hz and
  authenticated or normal-origin verification are not claimed.

Local proof: targeted Node suites 66/66 including new identity/search/community
reader tests and existing rules, strategy, shortlist, shell pins. Exact shell
integrity regenerated; browser fixture syntax checked but no browser result.
No production or schema mutations.

## Parent-controlled community experience checkpoint

Reconciled exact current Pages main `b22f1dcf96cab0fcaed25386b1676defd08da3db`
(#1053 Synergy). The merge retains its app, styles, exact Synergy import and
existing test changes; only the overlapping generated shell pins were
regenerated against the combined assets.

The new `community-route.mjs` composes the existing #787 admitted client and
explicit guest/member context. One parent-owned filter selection (including
case-normalized identity, exact/contains, canonical strategy ID and assessed
bracket) drives all community queries. Literal ability/name searches are
resolved through the verified public catalog's exact Oracle IDs; incomplete
or unavailable resolution is explicit. It neither queries private inventories
nor creates popularity from an observed page. Pagination retains continuation
through locally filtered empty pages, prevents repeated cursors and revision
mixing, and limits retained rows. Exact canonical commander pairs are grouped;
a focused build view uses the existing server commander filter plus same-
configuration guard. Detail and comparisons reread the actual complete
public list and exact selected publication revision. Comparison expresses
actual shared and differing mainboard quantities, not a power or legality
estimate. Account and admission changes clear the resolved content and abort
late reads; no requests occur without explicit verified guest/member scope and
generation.

`community-view.mjs` is an **unmounted**, responsive shelf composition for the
existing Commander route, not an alternate feed, consent UI or authentication
path. It exposes `update(parentSelection)`, `invalidate()` and `dispose()`;
uses the existing Journey two-card/large-art controls; and takes the existing
exact-print artwork/name, reviewed strategy-label and publication detail/
discussion callbacks. The selected context opens real builds with the same
commander configuration, supports two-build comparisons, and avoids duplicate
search/color/bracket controls. The same host must invalidate it on capability
withdrawal; the existing account event invalidates it immediately. It must
replace the placeholder across the actual discovery, search and filter result
views after admitted host composition, preserving route focus and scroll
state. Do not add a fabricated admission or a URL/storage/window flag to make
a preview appear available.

The #787 public response does not include a proven complete-list valuation;
budget status remains explicitly unavailable. Obtain exact finish-aware
pricing through the existing verified analysis/catalog contract before adding
a budget filter. Never derive budget from hero artwork or a partial list.

Tests: additive route unit tests exercise parent filter and search authority,
same-configuration grouping/100-card comparison, exact revision readback,
account/service revocation, stale requests, cyclic continuation and unknown
budget. An independent mobile fixture mounts the actual shelf at 320, 390 and
430 CSS px with synthetic guest transport on loopback; it tests selection,
comparison, empty/revoked states, touch target size and absence of duplicate
controls. Browser test is syntax-checked but cannot execute locally without
the existing Chromium/WebKit binaries. The actual broker and normal signed-in
journey remain unverified. No private or production writes. The release hold
above remains in force.

## Installed route and exact client integration checkpoint

The actual `#/cards/commanders` route now owns one stable, narrowly scoped
community slot outside `#cres`. This preserves its selected builds and
comparison while existing catalog results update; shortlist/pair-only
alternate views and illegal previews do not mount it. The current inactive
catalog fallback is honest and no duplicate shelf or filters appear.

`community-installed-host.mjs` connects that slot to the existing verified
account lifecycle and exact #787 client. It accepts **only** the account
service owner's actual current capability receipt, explicit verified
guest/member scope, and approved presentation ports. It is not invoked by
the ordinary production bootstrap yet: the service has not been admitted.
No URL, storage, DOM value, user preference, device-mode or local flag grants
capability. The parent event transports public selection, not authorization.
The host observes top-level route mounts, not scrolling or catalog subtree
mutations; scope/receipt change and route teardown abort the pending public
search and clear the resolved deck content.

The exact existing #787 client and its 16 tests were ported byte-for-byte
from 938749f07523a666c0b80f0714284167ad897374, using the same existing source
path (not a second service or protocol). The existing Pages client supplies
its private renewable-session and current-device closures only to that
default-off client factory. No bearer or device grant is exposed to the
Commander app. Current bootstrap import and integrity pins use a new exact
revision alias; historical aliases and existing account functionality remain.
The protected activation caller must invoke
`connectAdmittedInstalledCommanderCommunity` with the real scoped receipt,
the actual account/pagesClient, and the approved card/artwork/discussion ports
after verified broker acceptance. #787's complete publishing/discussion flow
remains in its existing draft; no automatic publication, copy or alternate
consent UI is enabled by this change.

The public search resolver uses the existing official catalog query without
individual identity constraints, then projects verified Oracle IDs. This
allows a legal combined WB pair to match a monocolor commander's name or
ability while the public deck itself obeys WB Exact. No local saved-card
pool is queried, no invented results, and catalog requests are bounded,
cancellable and partial when additional provider pages remain. The parent
advanced sheet now supports exact assessed Community bracket and actual
one/two-commander setup when mounted; unknown strategy mappings explicitly
withhold results rather than silently dropping that filter. Catalog card
price is labeled accurately, not misrepresented as full-deck budget.
Complete-deck budget filtering is still blocked on a verified valuation
port; the existing #787 projection lacks it.

Added route/source, exact client, real Pages client factory, capability
revocation and filter tests. Added the ordinary-route mobile regression with
the exact #787 transport, synthetic public scope and official catalog fixtures;
it exercises stable slot, paired identity+ability search, comparison across
catalog updates, withdrawal and neighboring Card Directory. This is an
isolated test, not the real protected authenticated service. Local browser
binaries remain absent; do not claim real rendered mobile or live proof.
Retain the no-partial-release hold, ordinary authenticated guest/member and
private owner-fixture acceptance. Mirror #197 and #279 remain draft,
#282 unmerged (native build/CI passed; its existing production switch admission
is closed per owner evidence). No production data, publish/withdraw, settings,
credentials, workflow, or other agent's branch has been touched.

## Exact selected public deck market value

The admitted Commander shelf now provides an explicit, on-demand market-value
check on a complete selected public revision or same-commander comparison.
The existing installed paper price cache/queue is the sole pricing source:
verified printing ID, matching Oracle ID, paper finish and current USD quote.
One hundred copies, including commanders, must all have valid exact-current
quotes. Missing, stale, foreign, saved or comparable prices never result in a
partial/misleading total or comparison delta. A detail or compare click does
not preload the entire community feed; only an express value check queues
public printing IDs through the existing bounded service. Price completion
updates the small value panel in place; scope invalidation clears it, and late
events cannot restore a previously withdrawn detail. Offline requests fail
honestly rather than perpetually queueing.

This is a selected-build budget comparison, not a population-wide range
filter: the existing publication feed still lacks a server-authoritative
complete-deck price projection, so an exhaustive budget filter remains
unavailable rather than downloading every public deck or using incomplete
prices. No new pricing transport, persistent deck valuation, publication
permission, analytics, or live activation is introduced. Continue to hold
until the shared backend and protected mobile/production QA are admitted.

## Contextual catalog categories and release-test reconciliation

The existing verified public Commander Intelligence category index now exposes
a bounded released-Oracle membership for the selected creature type, mechanic,
or strategy. This is independent of the visible 24-card catalog page; previews,
unknown or revoked membership cannot broaden the community query. Partial or
stale catalog coverage remains explicit. The public projection intersects that
membership with literal catalog search (if supplied), combined commander color
identity and existing publication filters. It never treats a printed mechanic
as proof of a deck's strategy. Picking a category preserves the existing mana
selection, and updating the mana dial preserves the selected category and
returns catalog pagination to page one. The existing account admission and
publication authority still govern every community read.

The owner explicitly replaced the original default Token journey and native
exact-identity dropdown. Reconciled the three existing protected mobile cases
(`commander-journey`, `commander-public-identity`, `commander-category-explorer`)
rather than leave tests seeking controls that no longer exist. Retained all
eligibility/local exact-filter, shortlist persistence, contextual Token role,
cinematic artwork aspect and dock clearance, category query identity, focus,
neighboring Card Directory and touch-target checks; now navigate through the
single radial control, consolidated strategy picker, and new landing. Added
category/dial retention assertions. Existing native exact-run sensitive review
is mandatory for these changed contracts; no gate, registry, required test
execution or owner-protection setting was modified. Browser binaries are absent
locally, so all revised mobile cases still require actual hosted execution and
visual review. No claim of rendered or production acceptance.

## Current-base reconciliation

Reconciled Pages main `942ba3292b6f5b4409712bc0b69999edb3bb356f` (#1055 popup
first-paint and #1054 release reliability). The actual app/styles merge retains
the new sheet/action/font-priority changes and all protected main release
files, with combined exact shell pins regenerated. No shared release gate
settings were changed by this assignment. Community publication authority,
population-wide validated budgets, private owner fixtures and actual protected
mobile/production checks remain outstanding; no partial deployment.

## Consolidated service connection (December 27)
The preceding dark-candidate notes describe earlier checkpoints. The ordinary
verified account bootstrap now requests the actual scoped admission receipt on
Commander route entry and real account/foreground/network changes. Unknown
account state, failed admission and late responses cannot mount the community
shelf. No local or private decks are read by the guest discovery projection.
The public response carries a verified complete-list exact USD budget and
source date when the selected budget is active; incomplete quotes are excluded.
Bracket labels are explicitly verified rules floors, not player-stated intent.
Catalog names and art use exact public printing and Oracle IDs. Commander details
can enter the existing search and the account deck options use the existing
verified publication handle with a distinct explicit confirmation and withdrawal.
The current policy receipt refreshes the mounted catalog rather than replacing
its dial, artwork shelf or selected comparison. A private saved deck with absent
exact printing identity must be rejected rather than auto-publicized or guessed.

Local Playwright Chromium and WebKit phone-width checks passed at 320, 390 and
430 for the radial dial, contains/exact color, literal ability search, shortlist
and the stable public comparison route. The catalog category, art crop and
neighboring directory tests also passed on both engines after correcting the
policy-refresh redraw. These are isolated synthetic tests, not production or
physical high-refresh-rate acceptance. Reconciled the exact published Synergy
combos changes from main 6c06befad0066b99eab6761d8cb00c1c99f8879c, preserving
its source and test bytes. Existing protected migration, worker rollout,
integrated staging and exact-head release/production verification remain
required. No real user deck is automatically published.

## Continuation — December 27 (CT), same #1060 assignment

Reconciled the exact existing draft (`3d7f86f1566f2520c54a24b61a1b1612fcb2ad9b`)
with protected main `2c22ea7899480edd3fcde18ecbffb57e4223e870` (#1082). The
application and stylesheet three-way merge cleanly; only derived shell pins
and independent installed Social asset references needed resolution. Keep the
latest main's dock sizing, EverCraft Blue, native card motion and Social player
results, with the existing Discovery bootstrap alias. Both parent manifests'
unchanged cached entries are preserved; regenerated merged app, styles and
index SHA-256 values and exact aliases. Existing cached changed module hashes
were recomputed from the fetched exact bytes. All 45 focused Commander community
reader, route, budget, admission, installed-host and client tests pass on the
combined source. App and SW syntax pass. This checkout contains the verified
changed paths and unit dependencies, not the full repository; full integrity
script, broad suite and exact-head hosted mobile tests remain required. The
three previous owner-requested protected Commander browser test modifications
remain subject to the existing native review, after mandatory readiness.

Backend #279 is merged and the shared hosted and broker releases at
`16e220fb7640c985628d64a5e9a8bb8455e80d2e` passed. Existing exact hosted
compatibility evidence run 52208407536 is queued; the shared backend owner
must renew the exact policy and complete genuine ordinary guest/member
publication, privacy, and zero-residue acceptance. Prior acceptance reached
admission and genuine account/save/privacy/illegal-deck checks, then lawfully
rejected an unreleased QA Plains; #279 corrects the fixture. No admission or
ranking activation is inferred from the service deployment alone. Preserve
#787 discussion/publishing owner, #1061 player-profile owner, and separate
Intelligence analytics consent/rankings; do not launch a competing pilot or
private data fixture. Keep this PR draft until matched admission, full
protected checks, and production verification. No partial Pages release.

## Actual installed direct discussion integration (December 27 CT)

The previous route had the shared transport but omitted its direct discussion
callback on the ordinary admission-mounted shelf. Reuse the exact reviewed
#787 discussion outlet, UI, state, CSS and tests at
`ab4402324c4978de971dd68192c1d2b83963e5f5`; retain that transport byte-for-byte.
No second feed, mutation controller, provider, auth, scroll container, template
or duplicate Social PR. The existing stable Commander slot mounts the outlet
only from a selected, current admitted publication; existing exact-print
resolver and `main.screen` scrollport are passed to that outlet. Back restores
the retained shelf, scroll and focus. Filter, account, policy-generation and
route changes close or retire it, with immediate stale-public-data clearing
and existing parent revalidation. The installed browse guard checks only the
narrow private outlet control predicate before generic route allowances; guest
sign-in opens the existing sign-in screen only from the verified active slot.
Profile discovery, share/copy service ports and Intelligence aggregate/statistics
remain separately owned; no unverified public-deck import or share URL created.

Reconciled from existing head `11a254925bf36ae0cdff7e38a10c19014a69fa95` and
main `7f3980e1dc3029a90dc9308bbb4acddf40837d02` (#1080 visual-target policy;
no source or cache overlap). Full exact shell-integrity generator PASS with
220 entries; 158/158 focused and adjacent local tests pass, including the new
real installed guard regression and shared discussion mutation-state tests.
Ten changed/ported script/browser syntax checks PASS. Added independent actual
Commander-route mobile case with canonical outlet and isolated synthetic
transport: guest/member, no duplicate feed, actual native scroll/focus and
revocation. The executor cannot launch real Chromium/WebKit, so the existing
protected mobile jobs must run this and ported #787 cases. Keep the draft hold
until genuine backend receipt, authorized review and protected release.

Backend quota correction #294 merged; latest genuine attempt 52211898805
stopped at exact policy admission with zero residue before completing required
coverage. Existing Intelligence/Social owner retains this dependency: wait
for actual hosted/broker release revision and exact official rules renewal,
then one genuine 53/53 required receipt. No competing pilot or activation.

## Genuine shared acceptance and final Pages reconciliation

The service owner's genuine staging acceptance run 52213343252 succeeded at
exact hosted/broker revision `32b12fda1363a5ea0113b45687f475a1ff5a0eaf`.
The official rules seal at rules-data commit
`88ea9b9dfda04acf5a8ea0663273721014094871` verifies that exact hosted
revision. Independently inspected actual job 161462150507: exact expected and
deployed revisions, scoped Community acceptance, completed feature checks,
successful overall receipt and independently verified zero residue. All 53
required checks passed, including the formerly unexecuted private-profile
feed/detail/comment and withdrawal build/discussion cases. No additional
pilot or independent service rollout was launched.

Reconciled existing integrated Pages head `f7e2ede66cc5b5aaac3516c8531c09606d496516`
with live main `cf630fd0729265c9ddf226acf757c975a4b81539`; the Score fire
route-resume source change merged without conflict, both original Score
tests are retained exactly, and only generated shell pins conflict.
Regenerated all 220 integrity entries using the existing official script,
and verified 159/159 local focused/adjacent tests including the new main
Score test. Current gate classification is sensitive due solely to the
three existing Commander mobile contracts changed by the authorized UX
redesign; the exact-run native owner review and all mandatory mobile
engines remain required. This readiness is not a live Pages result or
physical mobile verification. The backend owner retains actual production
admission and #787 remains integrated, not independently released.

Before branch admission the existing protected #1080 gate completed and
main advanced to `ee4caa4d54a22412e83283d9a8f1c5ab4ac26e66`. A second
three-way reconciliation retains its Synergy Deck Edit presentation and
no-feathering source changes, exact typography document and additive native
mobile test without edits. Generated CSS, app and shell revision pins were
renewed together. All 159 local tests and 220 shell entries pass again.

The preceding #1083 protected gate 52215928315 completed successfully while
#1060 was ready. Reconciled exact current main
`f83ce34f6fb2aa5cdcd5597fdf8d6befd3730872` before its own gate, preserving
the Overview clearance CSS, the owner instruction update and the exact new
mobile test; regenerated the shared shell/CSS pins only. 159/159 local
tests and all 220 shell entries pass again. No other branch or release
was changed.

## Protected browser round one: preserve established discovery entries

Actual protected gate 52217594511 on exact head 6430c0771… and main
f83ce34f… passed its full unit lane, rules, role and score checks, and
both engines' registry shard 2. The Chromium and WebKit registry shards
0/1 and standard social/viewer journeys failed on the same omitted
ordinary landing actions: the existing `Browse all commanders` / 
`data-commander-tab="all"` navigation contract and
`data-commander-strategy="Tokens"` curated strategy entry. These were real
functional compatibility regressions, not browser flakiness. Restore the
single existing browse action with the original visible label and
navigation attribute while retaining the current all-results journey
handler; its two-line-capable touch target remains at least 44px. Restore
the complete original Commander-specific real-card strategy module
(seven role paths and artwork credits), without reinstating the old
default landing, duplicating browse controls or changing protected
tests. A new actual-markup unit assertion verifies exactly one all-entry
and each existing strategy plus the category entry and credits, including
offline catalog state. 160/160 local tests and 220/220 regenerated
integrity entries pass; the next exact protected browser run must verify
all journeys, including those after the previously first failing case.

## Protected browser round two: canonical member admission

Gate 52218857516 passed both engines' registry shards 1/2, the WebKit
standard Social/viewer journey, full unit lane, rule/role/score and both
sign-out/recovery checks. The restored all-catalog and strategy entries
now passed the paths that previously failed. Chromium and WebKit shard 0
then reproduced the canonical signed-in subject issue in the actual
Commander discussion route: member context was rejected after the guest
discussion because the UUID expression required extra hyphens. Incorporate
the existing backend owner's exact reviewed checkpoint
`c8651372210c3dde02c1939de49d502e5e4bc3b5` (not an independent rewrite);
the canonical subject and three additional positive/negative admissions
tests pass with all 164 local tests and the 220 official shell integrity
entries. Retain scoped receipt, generation, guest and revocation checks.
No protected browser test changes.

The second run also found independent shared Card Directory cold-raster
drift in Chromium job 161479876401 during an interrupted card sheet
(changed bounds y0–62 / exact y0–112 beyond header bottom 55; WebKit
same journey passed). Exact evidence routed to the existing shared
discovery/card first-paint owner #1088 and Overview header owner #1087.
Do not alter shared card-viewer paint, crop thresholds or header policy
in parallel; all existing strict controls remain required. Ranking and
consent transport/presentation remains separately owned; do not delay
ordinary Community browse on dormant rankings or independently activate
the backend.

## Reconciliation after Score/Overview compositor release

The existing sensitive #1087 gate 52220857575 passed Chromium and WebKit
mandatory browser journeys, received its native review and merged
`0ce213e22ce1c8a2a20a0e6e96ffc16fcf580da0`. Reconciled the Commander
candidate against that exact main before its next gate; the new detached
Score renderer, Overview header restoration, owner instructions and all
four corresponding existing test changes are retained byte-for-byte from
main wherever unchanged by Commander. Only generated shell revisions
conflicted. Rebuilt the app/CSS/shell pins with the existing script.
164/164 local focused and adjacent tests, all 220 integrity entries and
syntax checks of the three retained native/browser cases passed.
Previous main must be live-verified by its existing normal production
verification before the sweep admits the next exact gate. The shared
Card Directory cold raster issue remains under separate ownership;
#1060 must prove its own exact browser receipt, not infer it from #1087.
